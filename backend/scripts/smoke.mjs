/*
  Prova rápida com a API de pé e o RabbitMQ de verdade:
  uma chave entregue vira mensagem, uma revisão aberta tira o carro da frota
  e uma mensagem estragada termina na fila de erros depois de três tentativas.
*/
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { connect } from 'amqplib';

const API = process.env.API_URL ?? 'http://localhost:3001';
const connection = await connect(process.env.RABBITMQ_URL ?? 'amqp://guest:guest@localhost:5672');
const channel = await connection.createChannel();

const until = async (what, test, seconds = 30) => {
  for (let i = 0; i < seconds * 5; i += 1) {
    if (await test()) return console.log(`ok: ${what}`);
    await new Promise((resolve) => { setTimeout(resolve, 200); });
  }
  throw new Error(`não aconteceu: ${what}`);
};
const car = async (plate) => (await fetch(`${API}/cars/${plate}`)).json();
const publish = (type, data) => channel.publish('garage.events', type, Buffer.from(JSON.stringify({
  specversion: '1.0', id: randomUUID(), source: '/garagem/workshop', type, time: new Date().toISOString(),
  datacontenttype: 'application/json', correlationid: randomUUID(), data,
})));

await until('a API está ligada no RabbitMQ', async () => (await (await fetch(`${API}/health`)).json()).messaging === 'online');

const received = [];
const { queue } = await channel.assertQueue('', { exclusive: true });
await channel.bindQueue(queue, 'garage.events', 'rental.*');
await channel.consume(queue, (message) => received.push(JSON.parse(message.content)), { noAck: true });

const rental = await fetch(`${API}/rentals`, {
  method: 'POST', headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ licensePlateId: 'ABC-1234', driverId: 3, description: 'job' }),
});
assert.equal(rental.status, 201);
await until('a chave entregue virou mensagem', () => received.some((message) => message.type === 'rental.started'));

publish('maintenance.opened', { serviceOrderId: 90, licensePlateId: 'GHI-9012', carName: 'Chevette', odometerKm: 100100 });
await until('a revisão tirou o carro da frota', async () => (await car('GHI-9012')).status === 'maintenance');

channel.publish('garage.events', 'maintenance.opened', Buffer.from('isto não é uma mensagem'));
await until('a mensagem estragada foi para a fila de erros', async () => (await channel.checkQueue('rental.dead')).messageCount === 1);
assert.equal((await channel.checkQueue('rental.inbox')).messageCount, 0);

await connection.close();
console.log('Tudo certo.');
process.exit(0);
