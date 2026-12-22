/* A central ligada no RabbitMQ: escuta tudo, pergunta o tamanho das filas e cuida da fila de erros. */
import { randomUUID } from 'node:crypto';
import amqp from 'amqplib';
import { CONSUMERS, DEAD, declareGarage, EVENTS, RETRY } from './topologia.mjs';

const wait = (ms) => new Promise((resolve) => { setTimeout(resolve, ms); });
const attemptsOf = ({ headers = {} }, name) => headers['x-death']?.find(({ queue }) => queue === `${name}.inbox`)?.count ?? 0;

export class Mail {
  constructor(url, journal, onChange) {
    Object.assign(this, { url, journal, onChange, channel: null });
  }

  /** Conecta, e volta a conectar sempre que o RabbitMQ cair. */
  async run() {
    for (;;) {
      try {
        const connection = await amqp.connect(this.url);
        const closed = new Promise((resolve) => { connection.on('close', resolve); connection.on('error', () => undefined); });
        this.channel = await connection.createChannel();
        this.channel.on('error', () => connection.close().catch(() => undefined));
        await this.open();
        console.log('Central ligada no RabbitMQ');
        await Promise.race([closed, this.watch()]);
      } catch (error) {
        console.warn('RabbitMQ fora do ar, tentando de novo:', error.message);
      }
      this.channel = null;
      await wait(2000);
    }
  }

  async open() {
    await declareGarage(this.channel);
    for (const name of Object.keys(CONSUMERS)) await this.readDead(name);
    const { queue } = await this.channel.assertQueue('', { exclusive: true, autoDelete: true });
    await this.channel.bindQueue(queue, EVENTS, '#');
    for (const name of Object.keys(CONSUMERS)) {
      await this.channel.bindQueue(queue, RETRY, name);
      await this.channel.bindQueue(queue, DEAD, name);
    }
    await this.channel.consume(queue, (message) => message && this.receive(message), { noAck: true });
  }

  receive({ content, fields: { exchange, routingKey }, properties }) {
    let envelope;
    try { envelope = JSON.parse(content.toString()); } catch { return; }
    if (exchange === EVENTS) this.journal.publish(envelope);
    if (exchange === RETRY) this.journal.reject(routingKey, envelope.id, attemptsOf(properties, routingKey));
    if (exchange === DEAD) this.journal.bury(routingKey, envelope, attemptsOf(properties, routingKey) + 1, properties.headers?.['x-error']);
    this.onChange();
  }

  /** Olha a fila de erros sem tirar nada de lá. Usado ao ligar, para lembrar do que já estava nela. */
  async readDead(name) {
    let last = null;
    for (let message = await this.channel.get(`${name}.dead`); message; message = await this.channel.get(`${name}.dead`)) {
      last = message;
      this.receive({ ...message, fields: { exchange: DEAD, routingKey: name } });
    }
    if (last) this.channel.nack(last, true, true);
  }

  /** Pergunta o tamanho de cada fila. É assim que se descobre quem já leu e quem está fora do ar. */
  async watch() {
    for (;;) {
      const before = JSON.stringify(this.journal.snapshot());
      for (const name of Object.keys(CONSUMERS)) {
        const askedAt = Date.now() - 30;
        const { messageCount, consumerCount } = await this.channel.checkQueue(`${name}.inbox`);
        this.journal.depth(name, { ready: messageCount, consumers: consumerCount, askedAt });
      }
      if (JSON.stringify(this.journal.snapshot()) !== before) this.onChange();
      await wait(this.journal.busy ? 250 : 1000);
    }
  }

  async retryDead(name) {
    this.journal.retry(name);
    for (let message = await this.channel.get(`${name}.dead`); message; message = await this.channel.get(`${name}.dead`)) {
      const { headers: { 'x-death': deaths, 'x-error': error, ...headers } = {}, ...properties } = message.properties;
      this.channel.sendToQueue(`${name}.inbox`, message.content, { ...properties, headers, persistent: true });
      this.channel.ack(message);
    }
    this.onChange();
  }

  async dropDead(name) {
    await this.channel.purgeQueue(`${name}.dead`);
    this.journal.drop(name);
    this.onChange();
  }

  /** Um pedido sem a lista de peças, para mostrar o que acontece com um recado que ninguém consegue ler. */
  sendBroken() {
    const id = randomUUID();
    const envelope = { specversion: '1.0', id, source: '/garagem/store', type: 'order.created', time: new Date().toISOString(), datacontenttype: 'application/json', correlationid: id, data: { orderId: 'pedido-estragado' } };
    this.channel.publish(EVENTS, envelope.type, Buffer.from(JSON.stringify(envelope)), { contentType: 'application/cloudevents+json', messageId: id, type: envelope.type, persistent: true });
  }
}
