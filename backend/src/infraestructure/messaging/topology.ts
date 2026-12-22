import type { Channel } from 'amqplib';

export const SERVICE = 'rental';
export const EVENTS_EXCHANGE = 'garage.events';
export const RETRY_EXCHANGE = 'garage.retry';
export const DEAD_EXCHANGE = 'garage.dead';
export const INBOX_QUEUE = `${SERVICE}.inbox`;
export const RETRY_QUEUE = `${SERVICE}.retry`;
export const DEAD_QUEUE = `${SERVICE}.dead`;
export const RETRY_DELAY_MS = 5000;
export const MAX_ATTEMPTS = 3;

/** Mensagens de outros sistemas que interessam à Locadora. */
export const LISTENS_TO = [
  'maintenance.opened', 'maintenance.finished', 'registration.created', 'registration.cancelled',
];

/**
 * Cria filas e exchanges. Rodar de novo não muda nada, então todo sistema declara os seus ao subir.
 * Recusada, a mensagem passa por `rental.retry`, espera e volta para `rental.inbox`.
 */
export async function declareTopology(channel: Channel): Promise<void> {
  const durable = { durable: true };
  await channel.assertExchange(EVENTS_EXCHANGE, 'topic', durable);
  await channel.assertExchange(RETRY_EXCHANGE, 'direct', durable);
  await channel.assertExchange(DEAD_EXCHANGE, 'direct', durable);

  await channel.assertQueue(INBOX_QUEUE, {
    ...durable, deadLetterExchange: RETRY_EXCHANGE, deadLetterRoutingKey: SERVICE,
  });
  await channel.assertQueue(RETRY_QUEUE, {
    ...durable,
    messageTtl: RETRY_DELAY_MS,
    deadLetterExchange: '',
    deadLetterRoutingKey: INBOX_QUEUE,
  });
  await channel.assertQueue(DEAD_QUEUE, durable);

  await channel.bindQueue(RETRY_QUEUE, RETRY_EXCHANGE, SERVICE);
  await channel.bindQueue(DEAD_QUEUE, DEAD_EXCHANGE, SERVICE);
  for (const type of LISTENS_TO) await channel.bindQueue(INBOX_QUEUE, EVENTS_EXCHANGE, type);
}
