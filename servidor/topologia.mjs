/*
  Filas e ligações da garagem inteira. Cada sistema declara a própria fila ao subir; a central declara
  todas antes, para nenhum recado se perder enquanto alguém ainda está subindo pela primeira vez.
  Os argumentos precisam ser iguais aos de cada sistema, ou o RabbitMQ recusa.
*/
export const CONSUMERS = {
  rental: ['maintenance.opened', 'maintenance.finished', 'registration.created', 'registration.cancelled'],
  workshop: ['rental.finished', 'order.created', 'order.cancelled'],
  store: ['stock.reserved', 'stock.rejected', 'stock.changed'],
  meets: ['car.reserved', 'car.unavailable'],
};
export const EVENTS = 'garage.events';
export const RETRY = 'garage.retry';
export const DEAD = 'garage.dead';
export const RETRY_DELAY_MS = 5000;

export async function declareGarage(channel) {
  const durable = { durable: true };
  await channel.assertExchange(EVENTS, 'topic', durable);
  await channel.assertExchange(RETRY, 'direct', durable);
  await channel.assertExchange(DEAD, 'direct', durable);
  for (const [name, types] of Object.entries(CONSUMERS)) {
    await channel.assertQueue(`${name}.inbox`, { ...durable, deadLetterExchange: RETRY, deadLetterRoutingKey: name });
    await channel.assertQueue(`${name}.retry`, { ...durable, messageTtl: RETRY_DELAY_MS, deadLetterExchange: '', deadLetterRoutingKey: `${name}.inbox` });
    await channel.assertQueue(`${name}.dead`, durable);
    await channel.bindQueue(`${name}.retry`, RETRY, name);
    await channel.bindQueue(`${name}.dead`, DEAD, name);
    for (const type of types) await channel.bindQueue(`${name}.inbox`, EVENTS, type);
  }
}
