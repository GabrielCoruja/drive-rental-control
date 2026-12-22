/* O diário da central: em que pé está cada recado, só pelo que o RabbitMQ conta. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { Journal } from '../servidor/diario.mjs';
import { CONSUMERS } from '../servidor/topologia.mjs';
import rental from '../demo/rental.js';
import workshop from '../demo/workshop.js';
import store from '../demo/store.js';
import meets from '../demo/meets.js';

function open() {
  let now = Date.UTC(2026, 11, 22, 15);
  const journal = new Journal({ keep: 5, clock: () => now });
  const send = (id, type = 'order.created') => { now += 10; journal.publish({ id, type, source: '/garagem/store', time: new Date(now).toISOString(), data: {} }); };
  const look = (name, ready, consumers = 1) => { now += 10; journal.depth(name, { ready, consumers, askedAt: now }); };
  const status = (id) => journal.messages.find((message) => message.id === id).to.map((target) => target.status).join();
  return { journal, send, look, status, advance: (ms) => { now += ms; } };
}

test('as ligações do servidor são as mesmas da demonstração', () => {
  Object.entries({ rental, workshop, store, meets }).forEach(([name, service]) => {
    assert.deepEqual([...CONSUMERS[name]].sort(), Object.keys(service.consumes).sort());
  });
});

test('quem está desligado acumula, e ao voltar lê em ordem', () => {
  const { journal, send, look, status } = open();
  ['a', 'b', 'c'].forEach((id) => send(id));
  look('workshop', 3, 0);
  assert.equal(journal.snapshot().power.workshop, false);
  assert.equal(journal.snapshot().queues.workshop.length, 3);
  look('workshop', 1);
  assert.deepEqual(['a', 'b', 'c'].map(status), ['done', 'done', 'flying']);
  look('workshop', 0);
  assert.equal(status('c'), 'done');
});

test('recado recusado espera antes de contar como entregue', () => {
  const { journal, send, look, status, advance } = open();
  send('a');
  journal.reject('workshop', 'a', 1);
  look('workshop', 0);
  assert.equal(status('a'), 'retrying');
  advance(5_100);
  look('workshop', 0);
  assert.equal(status('a'), 'done');
});

test('três falhas levam à fila de erros, e dá para mandar de volta ou descartar', () => {
  const { journal, send, look, status } = open();
  send('a');
  journal.bury('workshop', { id: 'a', type: 'order.created', source: '/garagem/store', data: {} }, 3, 'Pedido sem itens');
  assert.equal(journal.snapshot().dead.workshop.length, 1);
  assert.equal(journal.messages[0].to[0].error, 'Pedido sem itens');
  journal.retry('workshop');
  assert.equal(status('a'), 'flying');
  look('workshop', 0);
  assert.equal(status('a'), 'done');
});

test('guarda os últimos recados sem esquecer os que ainda não terminaram', () => {
  const { journal, send, look } = open();
  send('preso');
  look('workshop', 1, 0);
  Array.from({ length: 9 }, (_, i) => send(`x${i}`, 'rental.started'));
  assert.equal(journal.messages.length, 5);
  assert.ok(journal.messages.some(({ id }) => id === 'preso'));
});

test('conta também os recados de antes da central ligar', () => {
  const { journal, look } = open();
  look('store', 4, 0);
  assert.equal(journal.snapshot().queues.store.length, 4);
});
