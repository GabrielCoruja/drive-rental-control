/*
  Prova de ponta a ponta, com os quatro sistemas, os bancos e o RabbitMQ de verdade no Docker.
  Rodar com a garagem no ar: npm run test:ponta-a-ponta
*/
import { execFileSync } from 'node:child_process';
import assert from 'node:assert/strict';

const API = { rental: 'http://localhost:3001', workshop: 'http://localhost:3002', store: 'http://localhost:3003', meets: 'http://localhost:3004', central: 'http://localhost:3000' };
const files = process.env.COMPOSE_FILE ? [] : ['-f', 'docker-compose.yml'];
const compose = (...args) => execFileSync('docker', ['compose', ...files, ...args], { stdio: ['ignore', 'ignore', 'inherit'] });

async function call(system, path, { method = 'GET', json, token } = {}) {
  const response = await fetch(API[system] + path, {
    method: json && method === 'GET' ? 'POST' : method,
    headers: { ...(json && { 'Content-Type': 'application/json' }), ...(token && { Authorization: `Bearer ${token}` }) },
    body: json && JSON.stringify(json),
  });
  const text = await response.text();
  if (!response.ok) throw Object.assign(new Error(`${method} ${system}${path} respondeu ${response.status}: ${text}`), { status: response.status });
  return text ? JSON.parse(text) : null;
}

async function until(what, test, seconds = 60) {
  const limit = Date.now() + seconds * 1000;
  let last;
  while (Date.now() < limit) {
    try { const answer = await test(); if (answer) return answer; } catch (error) { last = error; }
    await new Promise((resolve) => { setTimeout(resolve, 400); });
  }
  throw new Error(`Não aconteceu em ${seconds} s: ${what}${last ? ` (${last.message})` : ''}`);
}

const state = () => call('central', '/api/state');
const customer = { name: 'Bia Rocha', email: 'bia@email.com', cep: '30110-000', address: 'Rua A, 10', city: 'Belo Horizonte', payment: 'pix' };
const buy = (sku, quantity = 1) => call('store', '/orders', { json: { items: [{ sku, quantity }], couponCode: null, customer } });
const orderIs = (id, status) => async () => (await call('store', `/orders/${id}`)).status === status;
const stockOf = async (sku) => (await call('store', '/products')).find((product) => product.sku === sku).available;
const story = async (id) => (await state()).messages.filter((message) => message.data?.orderId === id || message.data?.registrationId === id);

const scenes = {
  async 'os quatro sistemas no ar, e a central vendo todos'() {
    for (const [name, path] of [['rental', '/health'], ['workshop', '/actuator/health/readiness'], ['store', '/actuator/health/readiness'], ['meets', '/actuator/health/readiness'], ['central', '/health']]) await until(name, () => call(name, path), 240);
    await until('a central enxergar os quatro', async () => Object.values((await state()).power).every(Boolean));
  },

  async 'a Loja vende, a Oficina separa a peça e a vitrine mostra o estoque novo'() {
    const before = await stockOf('KEY-OWL');
    const order = await buy('KEY-OWL', 2);
    assert.equal(order.status, 'PENDING');
    await until('o pedido ser confirmado', orderIs(order.id, 'CONFIRMED'));
    await until('o estoque baixar na vitrine', async () => (await stockOf('KEY-OWL')) === before - 2);
    const told = await until('a central anotar a conversa entregue', async () => { const all = await story(order.id); return all.length === 2 && all.every(({ to }) => to[0].status === 'done') && all; });
    assert.deepEqual(told.map(({ type }) => type), ['order.created', 'stock.reserved']);
    assert.equal(new Set(told.map(({ correlationid }) => correlationid)).size, 1);
  },

  async 'faltou peça: o pedido é recusado e nada sai da gaveta'() {
    const before = await stockOf('MOT-120');
    const order = await buy('MOT-120', 90);
    await until('o pedido ser recusado', orderIs(order.id, 'REJECTED'));
    assert.equal((await call('store', `/orders/${order.id}`)).missing[0].sku, 'MOT-120');
    assert.equal(await stockOf('MOT-120'), before);
  },

  async 'um carro devolvido passa da revisão, vai para a Oficina e volta liberado'() {
    const { token } = await call('workshop', '/auth/login', { json: { username: 'ana', password: 'password' } });
    const cars = await call('rental', '/cars');
    const left = (car) => car.nextMaintenanceKm - car.odometerKm;
    const car = cars.filter((item) => item.status === 'available' && left(item) < 5000).sort((a, b) => left(a) - left(b))[0];
    const busy = new Set(cars.map((item) => item.currentRental?.driverId));
    const driver = (await call('rental', '/drivers')).find(({ id }) => !busy.has(id));
    await call('rental', '/rentals', { json: { licensePlateId: car.licensePlateId, driverId: driver.id, description: 'job' } });
    await call('rental', `/rentals/${driver.id}`, { method: 'PUT', json: { distanceKm: left(car) + 10 } });
    await until('o carro entrar em revisão', async () => (await call('rental', `/cars/${car.licensePlateId}`)).status === 'maintenance');
    const revision = (await call('workshop', '/service-orders', { token })).find((item) => item.licensePlateId === car.licensePlateId && item.status === 'OPEN');
    await call('workshop', `/service-orders/${revision.id}/start`, { method: 'POST', token });
    await call('workshop', `/service-orders/${revision.id}/finish`, { method: 'POST', token });
    const back = await until('o carro voltar', async () => { const now = await call('rental', `/cars/${car.licensePlateId}`); return now.status === 'available' && now; });
    assert.ok(back.nextMaintenanceKm > back.odometerKm + 9000);
  },

  async 'quem se inscreve em um encontro recebe um carro, e ao desistir o carro fica livre'() {
    const [meet] = await call('meets', '/events');
    const ticket = await call('meets', `/events/${meet.id}/registrations`, { json: { attendeeName: 'Marina Duarte', email: `marina.${Date.now()}@email.com`, needsCar: true, preferredCategory: 'coupe' } });
    const ready = await until('a Locadora separar um carro', async () => { const now = await call('meets', `/registrations/${ticket.id}`); return now.car && now; });
    const mine = async () => (await call('rental', '/reservations')).some((item) => item.licensePlateId === ready.car.licensePlateId && item.date === meet.eventDate.slice(0, 10));
    assert.ok(await mine());
    await call('meets', `/registrations/${ticket.id}`, { method: 'DELETE' });
    await until('a reserva cair', async () => !(await mine()));
  },

  async 'Oficina desligada: a Loja continua vendendo e o pedido anda quando ela volta'() {
    compose('stop', 'oficina-api');
    const order = await buy('CLN-FLD');
    await until('a central mostrar o recado parado', async () => { const now = await state(); return !now.power.workshop && now.queues.workshop.length === 1; });
    assert.equal((await call('store', `/orders/${order.id}`)).status, 'PENDING');
    compose('start', 'oficina-api');
    await until('o pedido ser confirmado', orderIs(order.id, 'CONFIRMED'), 120);
  },

  async 'RabbitMQ desligado: o pedido espera no banco da Loja e segue quando ele volta'() {
    compose('stop', 'rabbitmq');
    const order = await buy('CLN-FLD');
    assert.equal(order.status, 'PENDING');
    compose('start', 'rabbitmq');
    await until('o pedido ser confirmado', orderIs(order.id, 'CONFIRMED'), 180);
    await until('a central voltar a ouvir', () => call('central', '/health'), 60);
  },

  async 'recado estragado: três tentativas, fila de erros, e os outros não esperam por ele'() {
    await call('central', '/api/broken', { method: 'POST' });
    const order = await buy('KEY-OWL');
    await until('o pedido bom passar na frente', orderIs(order.id, 'CONFIRMED'), 8);
    const dead = await until('o recado ir para a fila de erros', async () => { const now = await state(); return now.dead.workshop.length === 1 && now; }, 40);
    const target = dead.messages.find(({ id }) => id === dead.dead.workshop[0].id).to[0];
    assert.equal(target.attempts, 3);
    assert.ok(target.error);
    await call('central', '/api/dead/workshop/retry', { method: 'POST' });
    await until('ele sair e voltar para a fila de erros', async () => (await state()).dead.workshop.length === 0, 5);
    await until('falhar de novo', async () => (await state()).dead.workshop.length === 1, 40);
    await call('central', '/api/dead/workshop/drop', { method: 'POST' });
    assert.equal((await state()).dead.workshop.length, 0);
  },

  async 'as telas abrem com o endereço da API de verdade'() {
    for (const port of [8081, 8082, 8083, 8084]) {
      const config = await (await fetch(`http://localhost:${port}/config.js`)).text();
      assert.match(config, new RegExp(`"api":"http://localhost:${port - 5080}"`));
      assert.match(await (await fetch(`http://localhost:${port}/`)).text(), /garage-bar/);
    }
    assert.match(await (await fetch(`${API.central}/`)).text(), /recado a recado/);
    assert.match((await fetch(`${API.central}/garagem-loja/`)).url, /:8083/);
  },
};

for (const [name, scene] of Object.entries(scenes)) {
  const start = Date.now();
  await scene();
  console.log(`ok, ${((Date.now() - start) / 1000).toFixed(1)} s: ${name}`);
}
console.log('Tudo certo de ponta a ponta.');
