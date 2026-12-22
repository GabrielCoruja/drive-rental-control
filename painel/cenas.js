/*
  As histórias que os botões da central contam. Cada uma usa as mesmas rotas que as telas usam:
  nenhum recado é inventado aqui, ele nasce no sistema que atendeu o pedido.
*/
import { partName, theCar } from '../ui/describe.js';

const PEOPLE = ['Marina Duarte', 'Tomás Rocha', 'Joana Prado', 'Leonardo Alves', 'Beatriz Nunes', 'Caio Moraes', 'Helena Prates', 'Rafael Couto'];
const pick = (list) => list[Math.floor(Math.random() * list.length)];
const first = (name) => name.split(' ')[0];
const plain = (text) => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

export class Impossible extends Error {}

/** Conversa com a API de um sistema e devolve o corpo da resposta. */
export function createAsk(request) {
  return async (system, path, body, method = body ? 'POST' : 'GET') => {
    const options = body ? { method, headers: { 'Content-Type': 'application/json', 'Idempotency-Key': crypto.randomUUID() }, body: JSON.stringify(body) } : { method };
    const response = await request(system, path, options);
    const answer = response.status === 204 ? null : await response.json();
    if (!response.ok) throw Object.assign(new Error(answer?.message ?? ''), { status: response.status, system });
    return answer;
  };
}

export const SCENES = {
  async sell(ask) {
    const available = (await ask('store', '/products')).filter((product) => product.available > 0);
    if (!available.length) throw new Impossible('A Loja vendeu tudo. Reponha as gavetas na Oficina.');
    const { sku } = pick(available);
    const name = pick(PEOPLE);
    await ask('store', '/orders', { items: [{ sku, quantity: 1 }], couponCode: null, customer: { name, email: `${plain(first(name))}@exemplo.com`, cep: '30130-000', address: 'Rua Exemplo, 100', city: 'Belo Horizonte', payment: 'pix' } });
    return `${first(name)} comprou ${sku === 'WHL-15' ? 'uma' : 'um'} ${partName(sku)}. A Loja aceitou na hora e agora espera a Oficina separar.`;
  },

  async return(ask) {
    const [cars, drivers] = await Promise.all([ask('rental', '/cars'), ask('rental', '/drivers')]);
    const busy = new Set(cars.map((car) => car.currentRental?.driverId));
    const left = (car) => car.nextMaintenanceKm - car.odometerKm;
    const [car] = cars.filter((item) => item.status === 'available').sort((a, b) => left(a) - left(b));
    const driver = drivers.find(({ id }) => !busy.has(id));
    if (!car || !driver) throw new Impossible('Nenhum carro ou motorista livre. Libere um na Locadora ou na Oficina.');
    await ask('rental', '/rentals', { licensePlateId: car.licensePlateId, driverId: driver.id, description: 'job' });
    const distanceKm = Math.min(5000, Math.max(120, left(car) + 60));
    await ask('rental', `/rentals/${driver.id}`, { distanceKm }, 'PUT');
    const due = distanceKm >= left(car);
    return `${first(driver.fullname)} levou ${theCar(car.name)} e devolveu com mais ${distanceKm.toLocaleString('pt-BR')} km. ${due ? 'Passou da revisão: a Oficina vai chamar o carro.' : 'A Oficina anota a quilometragem.'}`;
  },

  async join(ask) {
    const now = new Date().toISOString();
    const open = (await ask('meets', '/events')).filter((meet) => meet.registrations < meet.capacity && meet.eventDate > now);
    if (!open.length) throw new Impossible('Todos os encontros lotaram.');
    const [meet, name] = [pick(open), pick(PEOPLE)];
    await ask('meets', `/events/${meet.id}/registrations`, { attendeeName: name, email: `${plain(first(name))}.${Math.random().toString(36).slice(2, 7)}@exemplo.com`, needsCar: true, preferredCategory: null });
    return `${first(name)} se inscreveu em ${meet.name} e pediu um carro. A vaga está garantida, e o carro depende da Locadora.`;
  },
};
