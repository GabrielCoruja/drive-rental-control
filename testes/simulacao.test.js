/* Regras da demonstração. Rodar com: node --test testes */
import test from 'node:test';
import assert from 'node:assert/strict';
import { createBroker, MAX_ATTEMPTS } from '../demo/broker.js';
import rental from '../demo/rental.js';
import workshop from '../demo/workshop.js';
import store from '../demo/store.js';
import meets from '../demo/meets.js';

const CUSTOMER = { name: 'Bia Rocha', email: 'bia@email.com', cep: '30110-000', address: 'Rua A, 10', city: 'Belo Horizonte', payment: 'pix' };

function garage() {
  let now = Date.UTC(2026, 11, 22, 15);
  const data = new Map();
  const storage = { getItem: (key) => data.get(key) ?? null, setItem: (key, value) => data.set(key, value) };
  const broker = createBroker({ rental, workshop, store, meets }, { storage, travel: 1000, clock: () => now });
  const call = async (system, path, options = {}) => {
    const response = await broker.request(system, path, { ...options, body: options.json && JSON.stringify(options.json) });
    return { status: response.status, body: response.status === 204 ? null : await response.json() };
  };
  /** Anda no tempo até as filas esvaziarem. */
  const settle = async (seconds = 12) => {
    for (let i = 0; i < seconds * 2; i += 1) { now += 500; await broker.pump(); }
  };
  const login = async (username) => (await call('workshop', '/auth/login', { method: 'POST', json: { username, password: 'password' } })).body.token;
  const as = (token, options = {}) => ({ ...options, headers: { Authorization: `Bearer ${token}` } });
  const advance = (ms) => { now += ms; };
  return { broker, call, settle, login, as, advance };
}

const stockOf = (state, sku) => state.workshop.parts.find((part) => part.sku === sku).stock;
const buy = (g, items, extra = {}) => g.call('store', '/orders', { method: 'POST', json: { items, customer: CUSTOMER, ...extra.json }, headers: extra.headers });

test('compra: a Oficina separa a peça e o pedido é confirmado', async () => {
  const g = garage();
  const order = await buy(g, [{ sku: 'BRK-PAD', quantity: 2 }]);
  assert.equal(order.status, 202);
  assert.equal(order.body.status, 'PENDING');
  assert.equal(order.body.totalCents, 43_980);
  await g.settle();
  assert.equal((await g.call('store', `/orders/${order.body.id}`)).body.status, 'CONFIRMED');
  assert.equal(stockOf(g.broker.snapshot(), 'BRK-PAD'), 4);
  assert.equal(g.broker.snapshot().store.products.find((p) => p.sku === 'BRK-PAD').available, 4);
});

test('duas pessoas querem o último motor: uma leva, a outra recebe a recusa', async () => {
  const g = garage();
  const [first, second] = [await buy(g, [{ sku: 'MOT-120', quantity: 1 }]), await buy(g, [{ sku: 'MOT-120', quantity: 1 }])];
  await g.settle();
  assert.equal((await g.call('store', `/orders/${first.body.id}`)).body.status, 'CONFIRMED');
  const refused = (await g.call('store', `/orders/${second.body.id}`)).body;
  assert.equal(refused.status, 'REJECTED');
  assert.deepEqual(refused.missing, [{ sku: 'MOT-120', requested: 1, available: 0, name: 'Motor elétrico 120 cv' }]);
  assert.equal(stockOf(g.broker.snapshot(), 'MOT-120'), 0);
});

test('Oficina desligada: o pedido espera na fila e anda quando ela volta', async () => {
  const g = garage();
  await g.broker.setPower('workshop', false);
  const order = await buy(g, [{ sku: 'KEY-OWL', quantity: 1 }]);
  await g.settle();
  assert.equal((await g.call('store', `/orders/${order.body.id}`)).body.status, 'PENDING');
  assert.equal(g.broker.snapshot().queues.workshop.length, 1);
  assert.equal((await g.call('workshop', '/parts')).status, 503);
  await g.broker.setPower('workshop', true);
  await g.settle();
  assert.equal((await g.call('store', `/orders/${order.body.id}`)).body.status, 'CONFIRMED');
});

test('pedido sem resposta vence, e a Oficina devolve a peça quando volta', async () => {
  const g = garage();
  await g.broker.setPower('workshop', false);
  const order = await buy(g, [{ sku: 'STW-35', quantity: 2 }]);
  g.advance(11 * 60_000);
  await g.settle();
  const cancelled = (await g.call('store', `/orders/${order.body.id}`)).body;
  assert.deepEqual([cancelled.status, cancelled.cancelReason], ['CANCELLED', 'timeout']);
  await g.broker.setPower('workshop', true);
  await g.settle();
  assert.equal(stockOf(g.broker.snapshot(), 'STW-35'), 3);
  assert.equal((await g.call('store', `/orders/${order.body.id}`)).body.status, 'CANCELLED');
});

test('cancelar um pedido confirmado devolve a peça ao estoque', async () => {
  const g = garage();
  const order = await buy(g, [{ sku: 'SUS-KIT', quantity: 2 }]);
  await g.settle();
  assert.equal(stockOf(g.broker.snapshot(), 'SUS-KIT'), 0);
  assert.equal((await g.call('store', `/orders/${order.body.id}/cancel`, { method: 'POST' })).body.status, 'CANCELLED');
  await g.settle();
  assert.equal(stockOf(g.broker.snapshot(), 'SUS-KIT'), 2);
  assert.equal((await g.call('store', `/orders/${order.body.id}/cancel`, { method: 'POST' })).status, 409);
});

test('o mesmo pedido enviado duas vezes vira um só', async () => {
  const g = garage();
  const headers = { 'Idempotency-Key': 'abc' };
  const first = await buy(g, [{ sku: 'KEY-OWL', quantity: 1 }], { headers });
  const second = await buy(g, [{ sku: 'KEY-OWL', quantity: 1 }], { headers });
  assert.equal(first.body.id, second.body.id);
  assert.equal(first.body.code, `GC-${first.body.id.slice(0, 5).toUpperCase()}`);
  assert.equal((await buy(g, [{ sku: 'KEY-OWL', quantity: 2 }], { headers })).status, 409);
  await g.settle();
  assert.equal(stockOf(g.broker.snapshot(), 'KEY-OWL'), 39);
});

test('o preço e o cupom são calculados no servidor', async () => {
  const g = garage();
  const order = await buy(g, [{ sku: 'KEY-OWL', quantity: 1, unitPriceCents: 1 }], { json: { couponCode: 'coruja10' } });
  assert.deepEqual([order.body.subtotalCents, order.body.discountCents, order.body.shippingCents, order.body.totalCents], [2_990, 299, 1_990, 4_681]);
  assert.equal((await buy(g, [{ sku: 'KEY-OWL', quantity: 1 }], { json: { couponCode: 'NADA' } })).status, 400);
});

test('fim do aluguel com 10.000 km abre revisão, e o carro só volta quando ela termina', async () => {
  const g = garage();
  const car = async () => (await g.call('rental', '/cars/YZA-3456')).body;
  await g.call('rental', '/rentals', { method: 'POST', json: { licensePlateId: 'YZA-3456', driverId: 3 } });
  assert.equal((await car()).status, 'rented');
  await g.call('rental', '/rentals/3', { method: 'PUT', json: { distanceKm: 500 } });
  await g.settle();
  assert.equal((await car()).status, 'maintenance');
  assert.equal((await g.call('rental', '/rentals', { method: 'POST', json: { licensePlateId: 'YZA-3456', driverId: 3 } })).body.message, 'Car is in maintenance');

  const token = await g.login('ana');
  const order = (await g.call('workshop', '/service-orders', g.as(token))).body[0];
  assert.equal(order.carName, 'Maverick');
  assert.equal((await g.call('workshop', `/service-orders/${order.id}/finish`, g.as(token, { method: 'POST' }))).status, 409);
  await g.call('workshop', `/service-orders/${order.id}/start`, g.as(token, { method: 'POST' }));
  assert.equal((await g.call('workshop', `/service-orders/${order.id}/finish`, g.as(token, { method: 'POST' }))).body.status, 'DONE');
  await g.settle();
  assert.equal((await car()).status, 'available');
  assert.equal((await car()).nextMaintenanceKm, 50_060);
  assert.equal(g.broker.snapshot().store.products.find((p) => p.sku === 'CAB-FLT').available, 2);
});

test('sem peça a revisão não termina, e repor resolve', async () => {
  const g = garage();
  const [apprentice, leader] = [await g.login('beto'), await g.login('ana')];
  await buy(g, [{ sku: 'CAB-FLT', quantity: 3 }]);
  await g.settle();
  await g.call('workshop', '/service-orders/2/start', g.as(leader, { method: 'POST' }));
  const blocked = await g.call('workshop', '/service-orders/2/finish', g.as(leader, { method: 'POST' }));
  assert.equal(blocked.status, 409);
  assert.equal(blocked.body.message, 'Falta peça: Filtro de cabine');
  assert.equal((await g.call('workshop', '/parts/8/restock', g.as(apprentice, { method: 'POST', json: { quantity: 5 } }))).status, 403);
  assert.equal((await g.call('workshop', '/parts/8/restock', g.as(leader, { method: 'POST', json: { quantity: 5 } }))).body.stock, 5);
  assert.equal((await g.call('workshop', '/service-orders/2/finish', g.as(leader, { method: 'POST' }))).status, 200);
});

test('inscrição com carro: a Locadora reserva, e na falta avisa', async () => {
  const g = garage();
  const join = (attendeeName, preferredCategory) => g.call('meets', '/events/1/registrations', { method: 'POST', json: { attendeeName, email: `${attendeeName.toLowerCase()}@email.com`, needsCar: true, preferredCategory } });
  const people = [await join('Marina', 'coupe'), await join('Otávio', 'coupe'), await join('Rafael', 'coupe')];
  assert.equal(people[0].body.status, 'WAITING_CAR');
  await g.settle();
  const status = await Promise.all(people.map(async ({ body }) => (await g.call('meets', `/registrations/${body.id}`)).body));
  assert.deepEqual(status.map((item) => item.status), ['CONFIRMED', 'CONFIRMED', 'WITHOUT_CAR']);
  assert.deepEqual(status.map((item) => item.car?.name ?? null).sort(), ['Maverick', 'Opala', null]);
  assert.equal(status[2].reason, 'Nenhum cupê livre nessa data');

  await g.call('meets', `/registrations/${people[0].body.id}`, { method: 'DELETE' });
  await g.settle();
  assert.equal((await g.call('rental', '/reservations')).body.length, 1);
});

test('mensagem estragada: três tentativas, fila de erros, e o sistema continua atendendo', async () => {
  const g = garage();
  await g.broker.publishAs('store', 'order.created', { orderId: 'x' });
  const order = await buy(g, [{ sku: 'KEY-OWL', quantity: 1 }]);
  await g.settle(20);
  const state = g.broker.snapshot();
  assert.equal(state.dead.workshop.length, 1);
  assert.equal(state.messages[0].to[0].attempts, MAX_ATTEMPTS);
  assert.equal(state.messages[0].to[0].error, 'Pedido sem itens');
  assert.equal((await g.call('store', `/orders/${order.body.id}`)).body.status, 'CONFIRMED');
  await g.broker.dropDead('workshop');
  assert.equal(g.broker.snapshot().dead.workshop.length, 0);
});

test('regras da Locadora: um carro por motorista, e devolver sem carro é avisado', async () => {
  const g = garage();
  const rent = (licensePlateId, driverId) => g.call('rental', '/rentals', { method: 'POST', json: { licensePlateId, driverId } });
  assert.deepEqual(await rent('DEF-5678', 3), { status: 400, body: { message: 'Car or Driver already in use' } });
  assert.deepEqual(await rent('ABC-1234', 99), { status: 404, body: { message: 'Driver not found' } });
  assert.deepEqual(await rent('AAA-0000', 3), { status: 404, body: { message: 'Car not found' } });
  assert.deepEqual(await g.call('rental', '/rentals/4', { method: 'PUT', json: {} }), { status: 404, body: { message: 'Driver has no car in use' } });
  assert.equal((await rent('STU-5678', 4)).body.message, 'Car is in maintenance');
});

test('as mensagens seguem o formato CloudEvents e guardam a origem da conversa', async () => {
  const g = garage();
  await buy(g, [{ sku: 'KEY-OWL', quantity: 1 }]);
  await g.settle();
  const messages = g.broker.snapshot().messages;
  assert.deepEqual(messages.map((item) => item.type), ['order.created', 'stock.changed', 'stock.reserved']);
  assert.ok(messages.every((item) => item.specversion === '1.0' && item.correlationid === messages[0].id));
});

test('desistir antes da resposta não deixa peça nem carro presos', async () => {
  const g = garage();
  const order = await buy(g, [{ sku: 'STW-35', quantity: 1 }]);
  const join = await g.call('meets', '/events/1/registrations', { method: 'POST', json: { attendeeName: 'Marina', email: 'm@email.com', needsCar: true } });
  await g.call('store', `/orders/${order.body.id}/cancel`, { method: 'POST' });
  await g.call('meets', `/registrations/${join.body.id}`, { method: 'DELETE' });
  await g.settle(20);
  assert.equal(stockOf(g.broker.snapshot(), 'STW-35'), 3);
  assert.deepEqual((await g.call('rental', '/reservations')).body, []);
});

test('o encontro muda de dia: a reserva antiga cai e a Locadora separa um carro para o dia novo', async () => {
  const g = garage();
  const event = (await g.call('meets', '/events/2')).body;
  const { body: ticket } = await g.call('meets', '/events/2/registrations', { method: 'POST', json: { attendeeName: 'Marina', email: 'm@email.com', needsCar: true, preferredCategory: 'van' } });
  await g.settle();
  assert.equal((await g.call('meets', `/registrations/${ticket.id}`)).body.car.name, 'Kombi');

  const change = (json) => g.call('meets', '/events/2', { method: 'PUT', json: { ...event, categoryIds: [3], ...json } });
  assert.deepEqual((await change({ capacity: 10 })).body.errors, { capacity: 'Capacity must cover the 65 people already registered' });
  const later = `${new Date(Date.parse(event.eventDate) + 7 * 86_400_000).toISOString().slice(0, 10)}T09:00:00`;
  assert.equal((await change({ eventDate: later })).status, 200);
  assert.equal((await g.call('meets', `/registrations/${ticket.id}`)).body.status, 'WAITING_CAR');
  await g.settle();
  assert.equal((await g.call('meets', `/registrations/${ticket.id}`)).body.car.name, 'Kombi');
  const reservations = (await g.call('rental', '/reservations')).body;
  assert.deepEqual(reservations.map(({ date }) => date), [later.slice(0, 10)]);
});
