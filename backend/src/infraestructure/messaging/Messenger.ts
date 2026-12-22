import type { ChannelModel, ConfirmChannel, ConsumeMessage } from 'amqplib';
import type { Envelope } from './Envelope';
import type Inbox from './Inbox';
import type Outbox from './Outbox';
import {
  DEAD_EXCHANGE, declareTopology, EVENTS_EXCHANGE, INBOX_QUEUE, MAX_ATTEMPTS, SERVICE,
} from './topology';

const RECONNECT_MS = 3000;
const POLL_MS = 1000;

type Connect = () => Promise<ChannelModel>;

/** Quantas vezes a mensagem já foi recusada. O próprio RabbitMQ conta, no cabeçalho x-death. */
const failuresOf = (message: ConsumeMessage): number => (
  message.properties.headers?.['x-death']?.find(({ queue }) => queue === INBOX_QUEUE)?.count ?? 0
);

/**
 * Liga a Locadora ao RabbitMQ. Se ele cair, a API continua: as mensagens esperam na caixa de saída
 * e seguem quando a conexão voltar.
 */
class Messenger {
  private connection: ChannelModel | null = null;
  private channel: ConfirmChannel | null = null;
  private timer: NodeJS.Timeout | null = null;
  private sending: Promise<void> | null = null;
  private stopped = false;

  constructor(private connect: Connect, private outbox: Outbox, private inbox: Inbox) { }

  get online(): boolean {
    return this.channel !== null;
  }

  async start(): Promise<void> {
    this.stopped = false;
    this.timer ??= setInterval(() => this.kick(), POLL_MS);
    try {
      await this.open();
      console.log('RabbitMQ conectado');
    } catch (error) {
      console.error('RabbitMQ fora do ar, vou tentar de novo:', (error as Error).message);
      this.reconnectLater();
    }
  }

  async stop(): Promise<void> {
    this.stopped = true;
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    await this.sending;
    await this.connection?.close().catch(() => undefined);
    this.channel = null;
  }

  /** Envia já o que está na caixa de saída, sem esperar o próximo ciclo. */
  kick(): void {
    if (!this.channel || this.sending) return;
    this.sending = this.outbox.flush((envelope) => this.send(envelope))
      .then(() => undefined)
      .catch((error) => console.error('Falha ao enviar mensagens:', error.message))
      .finally(() => { this.sending = null; });
  }

  private async open(): Promise<void> {
    this.connection = await this.connect();
    this.connection.on('error', () => undefined); // o evento close vem em seguida e cuida da volta
    this.connection.on('close', () => {
      this.channel = null;
      this.reconnectLater();
    });
    const channel = await this.connection.createConfirmChannel();
    await declareTopology(channel);
    await channel.prefetch(1); // uma por vez, para respeitar a ordem de chegada
    await channel.consume(INBOX_QUEUE, (message) => {
      this.receive(channel, message).catch((error) => console.error('Falha ao recusar:', error));
    });
    this.channel = channel;
    this.kick();
  }

  private reconnectLater(): void {
    if (!this.stopped) setTimeout(() => this.start(), RECONNECT_MS).unref();
  }

  private send(envelope: Envelope): Promise<void> {
    return this.publish(EVENTS_EXCHANGE, envelope.type, Buffer.from(JSON.stringify(envelope)), {
      messageId: envelope.id,
      type: envelope.type,
      correlationId: envelope.correlationid,
      contentType: 'application/cloudevents+json',
    });
  }

  private publish(exchange: string, key: string, body: Buffer, options: object): Promise<void> {
    return new Promise((resolve, reject) => {
      if (!this.channel) { reject(new Error('RabbitMQ fora do ar')); return; }
      this.channel.publish(exchange, key, body, { persistent: true, ...options }, (error) => {
        if (error) reject(error); else resolve();
      });
    });
  }

  private async receive(channel: ConfirmChannel, message: ConsumeMessage | null): Promise<void> {
    if (!message) return;
    try {
      await this.inbox.receive(JSON.parse(message.content.toString()));
      channel.ack(message);
    } catch (error) {
      await this.refuse(channel, message, error as Error);
    }
  }

  /** Nas primeiras falhas a mensagem espera e volta. Na última, vai para a fila de erros. */
  private async refuse(
    channel: ConfirmChannel, message: ConsumeMessage, error: Error,
  ): Promise<void> {
    const attempt = failuresOf(message) + 1;
    console.error(`${message.fields.routingKey}, tentativa ${attempt}: ${error.message}`);
    if (attempt < MAX_ATTEMPTS) { channel.nack(message, false, false); return; }

    const headers = { ...message.properties.headers, 'x-error': error.message };
    await this.publish(DEAD_EXCHANGE, SERVICE, message.content, { ...message.properties, headers });
    channel.ack(message);
  }
}

export default Messenger;
