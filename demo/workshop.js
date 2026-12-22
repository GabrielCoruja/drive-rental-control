/*
  Oficina simulada. Mesmas rotas, regras e mensagens de garagem-oficina/backend.
*/
import { Refusal } from './broker.js';

const HOUR = 3_600_000;
export const MAINTENANCE_INTERVAL = 10_000;
const KIT = ['BRK-PAD', 'CLN-FLD', 'CAB-FLT'];

const PARTS = [
  ['BAT-MOD', 'Módulo de bateria 5 kWh', 'eletrica', 'A1', 489_000, 4, 2],
  ['MOT-120', 'Motor elétrico 120 cv', 'eletrica', 'A2', 1_290_000, 1, 1],
  ['CHG-CBL', 'Cabo de recarga 5 m', 'eletrica', 'A3', 89_900, 9, 3],
  ['LGT-LED', 'Farol redondo de LED', 'acessorios', 'A4', 64_900, 5, 2],
  ['BRK-PAD', 'Pastilhas de freio', 'freios', 'B1', 21_990, 6, 4],
  ['BRK-DSC', 'Disco de freio ventilado', 'freios', 'B2', 38_900, 5, 2],
  ['CLN-FLD', 'Fluido de arrefecimento 1 L', 'revisao', 'B3', 5_990, 14, 6],
  ['CAB-FLT', 'Filtro de cabine', 'revisao', 'B4', 4_590, 3, 4],
  ['WHL-15', 'Roda de liga aro 15', 'rodagem', 'C1', 74_900, 8, 4],
  ['SUS-KIT', 'Par de amortecedores', 'rodagem', 'C2', 189_900, 2, 2],
  ['STW-35', 'Volante de três raios', 'acessorios', 'C3', 45_900, 3, 1],
  ['KEY-OWL', 'Chaveiro da coruja', 'acessorios', 'C4', 2_990, 40, 10],
];

const FLEET = [
  ['ABC-1234', 'Corsa', 48_210, 40_000], ['DEF-5678', 'Opala', 71_640, 70_000], ['GHI-9012', 'Chevette', 96_480, 90_000],
  ['JKL-3456', 'Monza', 63_905, 60_000], ['MNO-7890', 'Fusca', 118_730, 110_000], ['PQR-1234', 'Brasilia', 84_020, 80_000],
  ['STU-5678', 'Kombi', 150_240, 140_000], ['VWX-9012', 'Corcel', 57_415, 50_000], ['YZA-3456', 'Maverick', 39_560, 30_000],
  ['BCD-7890', 'Fiesta', 22_180, 20_000],
];

const USERS = [[1, 'coruja', 'ADMIN'], [2, 'ana', 'MANAGER'], [3, 'beto', 'USER']];
const DENIED = 'Seu crachá não libera esta ação';

const findPart = (own, test) => {
  const part = own.parts.find(test);
  if (!part) throw new Refusal(404, 'Peça não encontrada');
  return part;
};
const bySku = (own, sku) => findPart(own, (part) => part.sku === sku);

// Na demonstração o crachá é só o nome do usuário. No sistema de verdade é um token JWT assinado.
function userOf(own, headers) {
  const username = /^Bearer demo\.(.+)$/.exec(headers.authorization ?? '')?.[1];
  const user = own.users.find((item) => item.username === username);
  if (!user) throw new Refusal(401, 'Passe o crachá para continuar');
  return user;
}

const guard = (roles, handler) => (context, input) => {
  const user = userOf(context.own, input.headers);
  if (!roles.includes(user.role)) throw new Refusal(403, DENIED);
  return handler(context, { ...input, user });
};
const ANYONE = ['USER', 'MANAGER', 'ADMIN'];
const LEADERS = ['MANAGER', 'ADMIN'];

/** Tira as peças da prateleira, todas ou nenhuma. */
function withdraw({ own, now, publish }, reason, reference, items) {
  const missing = items
    .map(({ sku, quantity }) => ({ sku, requested: quantity, available: own.parts.find((part) => part.sku === sku)?.stock ?? 0 }))
    .filter(({ requested, available }) => requested > available);
  if (missing.length) return { missing };
  items.forEach(({ sku, quantity }) => { bySku(own, sku).stock -= quantity; });
  own.nextWithdrawal += 1;
  const withdrawal = { id: own.nextWithdrawal, reason, reference, status: 'ACTIVE', createdAt: new Date(now).toISOString(), items: items.map(({ sku, quantity }) => ({ sku, quantity })) };
  own.withdrawals.unshift(withdrawal);
  own.withdrawals = own.withdrawals.slice(0, 40);
  announce(own, publish, items);
  return { withdrawal };
}

function announce(own, publish, items) {
  publish('stock.changed', { items: items.map(({ sku }) => ({ sku, available: bySku(own, sku).stock })) });
}

const names = (own, items) => items.map((item) => ({ ...item, name: bySku(own, item.sku).name }));
const viewOrder = (own, order) => ({ ...order, parts: names(own, order.parts) });

function onOrderCreated(context, { orderId, items }) {
  if (!Array.isArray(items) || !items.length) throw new Error('Pedido sem itens');
  if (context.own.withdrawals.some((item) => item.reason === 'ORDER' && item.reference === orderId)) return;
  const { missing } = withdraw(context, 'ORDER', orderId, items);
  if (missing) context.publish('stock.rejected', { orderId, missing });
  else context.publish('stock.reserved', { orderId, items });
}

function onOrderCancelled({ own, publish }, { orderId }) {
  const withdrawal = own.withdrawals.find((item) => item.reason === 'ORDER' && item.reference === orderId && item.status === 'ACTIVE');
  if (!withdrawal) return;
  withdrawal.status = 'RETURNED';
  withdrawal.items.forEach(({ sku, quantity }) => { bySku(own, sku).stock += quantity; });
  announce(own, publish, withdrawal.items);
}

function onRentalFinished({ own, now, publish }, { licensePlateId, carName, distanceKm, odometerKm }) {
  let car = own.fleet.find((item) => item.licensePlateId === licensePlateId);
  if (!car) {
    const before = odometerKm - distanceKm; // carro novo na frota: conta a partir da última marca de 10.000 km
    car = { licensePlateId, carName, odometerKm, lastMaintenanceKm: Math.floor(before / MAINTENANCE_INTERVAL) * MAINTENANCE_INTERVAL };
    own.fleet.push(car);
  }
  car.odometerKm = Math.max(car.odometerKm, odometerKm);
  const due = car.odometerKm - car.lastMaintenanceKm >= MAINTENANCE_INTERVAL;
  const open = own.serviceOrders.some((order) => order.licensePlateId === licensePlateId && order.status !== 'DONE');
  if (!due || open) return;
  own.nextOrder += 1;
  const order = { id: own.nextOrder, licensePlateId, carName, odometerKm: car.odometerKm, status: 'OPEN', openedAt: new Date(now).toISOString(), startedAt: null, finishedAt: null, mechanic: null, parts: KIT.map((sku) => ({ sku, quantity: 1 })) };
  own.serviceOrders.unshift(order);
  publish('maintenance.opened', { serviceOrderId: order.id, licensePlateId, carName, odometerKm: car.odometerKm });
}

const findOrder = (own, id) => {
  const order = own.serviceOrders.find((item) => item.id === Number(id));
  if (!order) throw new Refusal(404, 'Revisão não encontrada');
  return order;
};

function startOrder({ own, now }, { params, user }) {
  const order = findOrder(own, params.id);
  if (order.status !== 'OPEN') throw new Refusal(409, 'Esta revisão já começou');
  Object.assign(order, { status: 'IN_PROGRESS', startedAt: new Date(now).toISOString(), mechanic: user.username });
  return [200, viewOrder(own, order)];
}

function finishOrder(context, { params }) {
  const { own, now, publish } = context;
  const order = findOrder(own, params.id);
  if (order.status !== 'IN_PROGRESS') throw new Refusal(409, order.status === 'DONE' ? 'Esta revisão já terminou' : 'Comece a revisão antes de terminar');
  const { missing } = withdraw(context, 'MAINTENANCE', String(order.id), order.parts);
  if (missing) throw new Refusal(409, `Falta peça: ${missing.map(({ sku }) => bySku(own, sku).name).join(', ')}`, { missing });
  Object.assign(order, { status: 'DONE', finishedAt: new Date(now).toISOString() });
  const car = own.fleet.find((item) => item.licensePlateId === order.licensePlateId);
  car.lastMaintenanceKm = order.odometerKm;
  publish('maintenance.finished', { serviceOrderId: order.id, licensePlateId: order.licensePlateId, odometerKm: order.odometerKm, nextAtKm: order.odometerKm + MAINTENANCE_INTERVAL, finishedAt: order.finishedAt });
  return [200, viewOrder(own, order)];
}

function restock({ own, publish }, { params, body }) {
  const part = findPart(own, (item) => item.id === Number(params.id));
  const quantity = Number(body?.quantity);
  if (!Number.isInteger(quantity) || quantity < 1 || quantity > 999) throw new Refusal(400, 'Informe de 1 a 999 unidades');
  part.stock += quantity;
  announce(own, publish, [part]);
  return [200, part];
}

export default {
  consumes: {
    'order.created': onOrderCreated,
    'order.cancelled': onOrderCancelled,
    'rental.finished': onRentalFinished,
  },

  routes: [
    ['POST', '/auth/login', ({ own }, { body }) => {
      const user = own.users.find((item) => item.username === body?.username);
      if (!user || body.password !== 'password') throw new Refusal(401, 'Usuário ou senha incorretos');
      return [200, { token: `demo.${user.username}`, username: user.username, role: user.role }];
    }],
    ['GET', '/users', guard(['ADMIN'], ({ own }) => [200, own.users])],
    ['GET', '/parts', guard(ANYONE, ({ own }) => [200, own.parts])],
    ['POST', '/parts/:id/restock', guard(LEADERS, restock)],
    ['GET', '/service-orders', guard(ANYONE, ({ own }) => [200, own.serviceOrders.map((order) => viewOrder(own, order))])],
    ['POST', '/service-orders/:id/start', guard(LEADERS, startOrder)],
    ['POST', '/service-orders/:id/finish', guard(LEADERS, finishOrder)],
    ['GET', '/withdrawals', guard(ANYONE, ({ own }) => [200, own.withdrawals.map((item) => ({ ...item, items: names(own, item.items) }))])],
    ['POST', '/withdrawals', guard(LEADERS, (context, { body }) => {
      const { missing, withdrawal } = withdraw(context, 'COUNTER', null, body?.items ?? []);
      if (missing) throw new Refusal(409, 'Não há peças suficientes', { missing });
      return [201, { ...withdrawal, items: names(context.own, withdrawal.items) }];
    })],
    ['GET', '/fleet', guard(ANYONE, ({ own }) => [200, own.fleet.map((car) => ({ ...car, nextAtKm: car.lastMaintenanceKm + MAINTENANCE_INTERVAL }))])],
  ],

  seed(now) {
    const at = (hours) => new Date(now - hours * HOUR).toISOString();
    const parts = KIT.map((sku) => ({ sku, quantity: 1 }));
    return {
      nextOrder: 2,
      nextWithdrawal: 1,
      users: USERS.map(([id, username, role]) => ({ id, username, role })),
      parts: PARTS.map(([sku, name, category, shelf, priceCents, stock, minimumStock], i) => ({ id: i + 1, sku, name, category, shelf, priceCents, stock, minimumStock })),
      fleet: FLEET.map(([licensePlateId, carName, odometerKm, lastMaintenanceKm]) => ({ licensePlateId, carName, odometerKm, lastMaintenanceKm })),
      serviceOrders: [
        { id: 2, licensePlateId: 'STU-5678', carName: 'Kombi', odometerKm: 150_240, status: 'OPEN', openedAt: at(27), startedAt: null, finishedAt: null, mechanic: null, parts },
        { id: 1, licensePlateId: 'DEF-5678', carName: 'Opala', odometerKm: 70_000, status: 'DONE', openedAt: at(200), startedAt: at(198), finishedAt: at(195), mechanic: 'ana', parts },
      ],
      withdrawals: [
        { id: 1, reason: 'MAINTENANCE', reference: '1', status: 'ACTIVE', createdAt: at(195), items: parts },
      ],
    };
  },
};
