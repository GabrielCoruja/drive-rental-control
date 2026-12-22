/*
  Encontros simulado. Mesmas rotas, regras e mensagens de garagem-encontros/backend.
*/
import { Refusal, newId } from './broker.js';

const DAY = 86_400_000;
const CATEGORIES = [[1, 'Track day'], [2, 'Arrancada'], [3, 'Encontro'], [4, 'Passeio'], [5, 'Exposição']];

// [nome, descrição, dias a partir de hoje, hora, lugar, vagas, inscritos, categorias]
const EVENTS = [
  ['Track day de verão', 'Pista livre em baterias de 20 minutos, com instrutor na primeira volta. Capacete obrigatório, e temos para emprestar.', 11, 8, 'Autódromo da Serra', 40, 31, [1]],
  ['Domingo dos clássicos', 'Café na praça e carros de todas as épocas. Quem converteu para elétrico mostra como fez.', 19, 9, 'Praça da Estação Velha', 120, 64, [3]],
  ['Arrancada silenciosa', '201 metros, dois carros por vez e nenhum ronco. Só o pneu e o cronômetro.', 33, 19, 'Pista do Aeroclube', 24, 22, [2]],
  ['Subida da serra', '118 km de curva com parada para recarga e almoço. Vence quem chega perto do tempo ideal.', 47, 7, 'Largada no Mirante Norte', 60, 18, [4]],
  ['Noite dos cupês', 'Volta rápida contra o relógio, com a pista iluminada só pelos faróis.', 61, 20, 'Autódromo da Serra', 30, 12, [1, 2]],
  ['Salão da conversão', 'Oficinas abertas, baterias em corte e palestras sobre trocar o motor sem perder a alma do carro.', 82, 10, 'Galpão 9 da Ferroviária', 300, 87, [5]],
];

const day = (iso) => iso.slice(0, 10);
const findEvent = (own, id) => {
  const event = own.events.find((item) => item.id === Number(id));
  if (!event) throw new Refusal(404, 'Event not found');
  return event;
};
const findRegistration = (own, id) => {
  const registration = own.registrations.find((item) => item.id === id);
  if (!registration) throw new Refusal(404, 'Registration not found');
  return registration;
};
const viewEvent = (own, { categoryIds, ...event }) => ({ ...event, categories: own.categories.filter(({ id }) => categoryIds.includes(id)) });
const viewRegistration = (own, registration) => ({ ...registration, event: viewEvent(own, findEvent(own, registration.eventId)) });

function readEvent(own, body, now, registrations = 0) {
  const errors = {};
  if (!body?.name || body.name.trim().length < 3) errors.name = 'Name must have at least 3 characters';
  if (!body?.location?.trim()) errors.location = 'Location is required';
  if (!body?.eventDate || Date.parse(body.eventDate) <= now) errors.eventDate = 'Event date must be in the future';
  if (!Number.isInteger(body?.capacity) || body.capacity < 1) errors.capacity = 'Capacity must be at least 1';
  else if (body.capacity < registrations) errors.capacity = `Capacity must cover the ${registrations} people already registered`;
  const categoryIds = [...new Set((body?.categoryIds ?? []).map(Number))];
  if (!categoryIds.length) errors.categoryIds = 'At least one category must be provided';
  else if (!categoryIds.every((id) => own.categories.some((item) => item.id === id))) errors.categoryIds = 'Unknown category';
  if (Object.keys(errors).length) throw new Refusal(400, 'Validation failed', { errors });
  return { name: body.name.trim(), description: body.description?.trim() ?? '', eventDate: body.eventDate, location: body.location.trim(), capacity: body.capacity, categoryIds };
}

function register({ own, now, publish }, { params, body }) {
  const event = findEvent(own, params.id);
  const errors = {};
  if (!body?.attendeeName || body.attendeeName.trim().length < 3) errors.attendeeName = 'Name must have at least 3 characters';
  if (!/^\S+@\S+\.\S+$/.test(body?.email ?? '')) errors.email = 'Email must be valid';
  if (Object.keys(errors).length) throw new Refusal(400, 'Validation failed', { errors });
  if (Date.parse(event.eventDate) <= now) throw new Refusal(409, 'Event already happened');
  if (event.registrations >= event.capacity) throw new Refusal(409, 'Event is full');
  const email = body.email.trim().toLowerCase();
  if (own.registrations.some((item) => item.eventId === event.id && item.email === email && item.status !== 'CANCELLED')) throw new Refusal(409, 'Email already registered for this event');
  const needsCar = Boolean(body.needsCar);
  const registration = {
    id: newId(),
    eventId: event.id,
    attendeeName: body.attendeeName.trim(),
    email,
    needsCar,
    preferredCategory: needsCar ? body.preferredCategory || null : null,
    status: needsCar ? 'WAITING_CAR' : 'CONFIRMED',
    car: null,
    reason: null,
    createdAt: new Date(now).toISOString(),
  };
  own.registrations.unshift(registration);
  own.registrations = own.registrations.slice(0, 40);
  event.registrations += 1;
  announce(event, registration, publish);
  return [201, viewRegistration(own, registration)];
}

// O e-mail fica só aqui. A Locadora recebe apenas o que precisa para separar o carro.
const announce = (event, { id, attendeeName, needsCar, preferredCategory }, publish) =>
  publish('registration.created', { registrationId: id, eventId: event.id, eventName: event.name, date: day(event.eventDate), attendeeName, needsCar, preferredCategory });

/** O encontro mudou de dia: a reserva antiga cai e a Locadora procura um carro para o dia novo. */
function askAgain(own, event, publish) {
  own.registrations.filter((item) => item.eventId === event.id && item.needsCar && item.status !== 'CANCELLED').forEach((registration) => {
    Object.assign(registration, { status: 'WAITING_CAR', car: null, reason: null });
    publish('registration.cancelled', { registrationId: registration.id });
    announce(event, registration, publish);
  });
}

function unregister({ own, publish }, { params }) {
  const registration = findRegistration(own, params.id);
  if (registration.status === 'CANCELLED') return [204];
  registration.status = 'CANCELLED';
  findEvent(own, registration.eventId).registrations -= 1;
  publish('registration.cancelled', { registrationId: registration.id });
  return [204];
}

const answerCar = (change) => ({ own, publish }, data) => {
  const registration = own.registrations.find((item) => item.id === data.registrationId);
  // O carro chegou depois da desistência: avisa de novo, para a reserva cair.
  if (registration?.status === 'CANCELLED' && data.licensePlateId) publish('registration.cancelled', { registrationId: registration.id });
  if (registration?.status !== 'WAITING_CAR') return;
  // Resposta sobre um dia antigo: o encontro já mudou de data, e a resposta certa ainda vem.
  if (data.date !== day(findEvent(own, registration.eventId).eventDate)) return;
  Object.assign(registration, change(data));
};

export default {
  consumes: {
    'car.reserved': answerCar(({ licensePlateId, carName }) => ({ status: 'CONFIRMED', car: { licensePlateId, name: carName } })),
    'car.unavailable': answerCar(({ reason }) => ({ status: 'WITHOUT_CAR', reason })),
  },

  routes: [
    ['GET', '/categories', ({ own }) => [200, own.categories]],
    ['GET', '/events', ({ own }) => [200, own.events.map((event) => viewEvent(own, event)).sort((a, b) => a.eventDate.localeCompare(b.eventDate))]],
    ['GET', '/events/:id', ({ own }, { params }) => [200, viewEvent(own, findEvent(own, params.id))]],
    ['POST', '/events', ({ own, now }, { body }) => {
      const event = { id: Math.max(0, ...own.events.map((item) => item.id)) + 1, ...readEvent(own, body, now), registrations: 0 };
      own.events.push(event);
      return [201, viewEvent(own, event)];
    }],
    ['PUT', '/events/:id', ({ own, now, publish }, { params, body }) => {
      const event = findEvent(own, params.id);
      const before = day(event.eventDate);
      Object.assign(event, readEvent(own, body, now, event.registrations));
      if (day(event.eventDate) !== before) askAgain(own, event, publish);
      return [200, viewEvent(own, event)];
    }],
    ['DELETE', '/events/:id', ({ own, publish }, { params }) => {
      const event = findEvent(own, params.id);
      own.registrations.filter((item) => item.eventId === event.id && item.status !== 'CANCELLED').forEach((item) => {
        item.status = 'CANCELLED';
        publish('registration.cancelled', { registrationId: item.id });
      });
      own.registrations = own.registrations.filter((item) => item.eventId !== event.id);
      own.events = own.events.filter((item) => item !== event);
      return [204];
    }],
    ['POST', '/events/:id/registrations', register],
    ['GET', '/registrations/:id', ({ own }, { params }) => [200, viewRegistration(own, findRegistration(own, params.id))]],
    ['DELETE', '/registrations/:id', unregister],
  ],

  seed(now) {
    const local = (days, hour) => {
      const date = new Date(now + days * DAY);
      const pad = (value) => String(value).padStart(2, '0');
      return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(hour)}:00:00`;
    };
    return {
      categories: CATEGORIES.map(([id, name]) => ({ id, name })),
      events: EVENTS.map(([name, description, days, hour, location, capacity, registrations, categoryIds], i) => ({ id: i + 1, name, description, eventDate: local(days, hour), location, capacity, registrations, categoryIds })),
      registrations: [],
    };
  },
};
