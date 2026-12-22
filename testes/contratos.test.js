/* Toda mensagem que a demonstração publica precisa caber no contrato. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import Ajv from 'ajv/dist/2020.js';
import addFormats from 'ajv-formats';
import { createBroker } from '../demo/broker.js';
import rental from '../demo/rental.js';
import workshop from '../demo/workshop.js';
import store from '../demo/store.js';
import meets from '../demo/meets.js';

const schema = JSON.parse(readFileSync(new URL('../contratos/eventos.schema.json', import.meta.url), 'utf8'));
const ajv = new Ajv({ allErrors: true, strict: false });
addFormats(ajv);
const validate = ajv.compile(schema);

test('os treze tipos de mensagem respeitam o contrato', async () => {
  let now = Date.UTC(2026, 11, 22, 15);
  const broker = createBroker({ rental, workshop, store, meets }, { storage: null, travel: 1000, clock: () => now });
  const send = (system, path, method, json, headers) => broker.request(system, path, { method, headers, body: JSON.stringify(json) });
  const settle = async () => { for (let i = 0; i < 24; i += 1) { now += 500; await broker.pump(); } };
  const customer = { name: 'Bia', email: 'bia@email.com', cep: '30110-000', address: 'Rua A, 10', city: 'BH', payment: 'pix' };
  const token = { Authorization: 'Bearer demo.beto' };

  const order = await (await send('store', '/orders', 'POST', { items: [{ sku: 'MOT-120', quantity: 1 }], customer })).json();
  await send('store', '/orders', 'POST', { items: [{ sku: 'MOT-120', quantity: 1 }], customer });
  await send('rental', '/rentals', 'POST', { licensePlateId: 'YZA-3456', driverId: 3 });
  await send('rental', '/rentals/3', 'PUT', { distanceKm: 700 });
  await settle();
  await send('store', `/orders/${order.id}/cancel`, 'POST');
  await send('workshop', '/service-orders/2/start', 'POST', {}, token);
  await send('workshop', '/service-orders/2/finish', 'POST', {}, token);
  const people = ['ana@email.com', 'leo@email.com'].map((email) => send('meets', '/events/1/registrations', 'POST', { attendeeName: 'Pessoa', email, needsCar: true, preferredCategory: 'van' }));
  const [first] = await Promise.all(people.map(async (response) => (await response).json()));
  await settle();
  await send('meets', `/registrations/${first.id}`, 'DELETE');
  await settle();

  const published = broker.snapshot().messages;
  assert.deepEqual([...new Set(published.map((message) => message.type))].sort(), [...schema.properties.type.enum].sort());
  published.forEach(({ from, to, ...envelope }) => assert.ok(validate(envelope), `${envelope.type}: ${JSON.stringify(validate.errors)}`));
});

test('o contrato recusa mensagem incompleta', () => {
  const envelope = { specversion: '1.0', id: '1', source: '/garagem/store', type: 'order.created', time: '2026-12-22T15:00:00.000Z', datacontenttype: 'application/json', correlationid: '1', data: { orderId: 'x' } };
  assert.equal(validate(envelope), false);
});
