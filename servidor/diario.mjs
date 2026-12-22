/*
  Diário da central: junta o que passa pelo RabbitMQ e descobre em que pé está cada recado.

  A central recebe uma cópia de tudo o que é publicado, recusado e abandonado. Só a entrega que deu certo
  não gera aviso, e por isso é deduzida: a fila é por ordem de chegada, então, se ainda há N recados
  nela, são os N mais novos, e os anteriores já foram entregues.
*/
import { CONSUMERS, RETRY_DELAY_MS } from './topologia.mjs';

const OPEN = new Set(['flying', 'retrying']);

export class Journal {
  constructor({ keep = 80, clock = Date.now } = {}) {
    this.keep = keep;
    this.clock = clock;
    this.messages = [];
    this.power = Object.fromEntries(Object.keys(CONSUMERS).map((name) => [name, false]));
    this.ready = Object.fromEntries(Object.keys(CONSUMERS).map((name) => [name, 0]));
  }

  /** Recado novo na exchange de eventos. */
  publish(envelope) {
    if (this.messages.some(({ id }) => id === envelope.id)) return;
    const readers = Object.keys(CONSUMERS).filter((name) => CONSUMERS[name].includes(envelope.type));
    this.messages.push({
      ...envelope,
      correlationid: envelope.correlationid ?? envelope.id,
      from: envelope.source?.split('/').at(-1),
      to: readers.map((name) => ({ name, status: 'flying', attempts: 0, at: null, queuedAt: this.clock() })),
    });
    while (this.messages.length > this.keep) {
      const old = this.messages.findIndex(({ to }) => !to.some(({ status }) => OPEN.has(status) || status === 'dead'));
      if (old < 0) break;
      this.messages.splice(old, 1);
    }
  }

  target(name, id) { return this.messages.find((message) => message.id === id)?.to.find((target) => target.name === name); }

  /** O sistema recusou: o recado espera e volta para a fila dele. */
  reject(name, id, attempts) {
    const target = this.target(name, id);
    if (target) Object.assign(target, { status: 'retrying', attempts, at: this.now(), queuedAt: this.clock() + RETRY_DELAY_MS });
  }

  /** O sistema desistiu: o recado está na fila de erros. */
  bury(name, envelope, attempts, error) {
    this.publish(envelope);
    const target = this.target(name, envelope.id);
    if (target) Object.assign(target, { status: 'dead', attempts, error, at: this.now() });
  }

  /** Resposta do RabbitMQ sobre uma fila. `askedAt` é quando a pergunta saiu: o que chegou depois não conta. */
  depth(name, { ready, consumers, askedAt }) {
    this.power[name] = consumers > 0;
    this.ready[name] = ready;
    const waiting = this.messages.flatMap(({ to }) => to.filter((target) => target.name === name && OPEN.has(target.status) && target.queuedAt <= askedAt))
      .sort((a, b) => a.queuedAt - b.queuedAt);
    waiting.slice(0, Math.max(0, waiting.length - ready)).forEach((target) => {
      Object.assign(target, { status: 'done', attempts: target.attempts + 1, at: this.now() });
      delete target.error;
    });
  }

  retry(name) { this.dead(name).forEach((target) => Object.assign(target, { status: 'flying', attempts: 0, queuedAt: this.clock() })); }
  drop(name) { this.dead(name).forEach((target) => { target.status = 'dropped'; }); }
  dead(name) { return this.messages.flatMap(({ to }) => to.filter((target) => target.name === name && target.status === 'dead')); }

  /** Enquanto houver recado no caminho vale perguntar mais vezes. */
  get busy() { return this.messages.some(({ to }) => to.some(({ status }) => OPEN.has(status))); }

  now() { return new Date(this.clock()).toISOString(); }

  /** Mesma forma do estado da demonstração: o painel não sabe qual dos dois está olhando. */
  snapshot() {
    const ids = (name, statuses) => this.messages.filter(({ to }) => to.some((target) => target.name === name && statuses.includes(target.status))).map(({ id }) => ({ id }));
    const names = Object.keys(CONSUMERS);
    return {
      power: this.power,
      queues: Object.fromEntries(names.map((name) => {
        const known = ids(name, [...OPEN]);
        // Recados de antes da central ligar também contam, mesmo sem sabermos quais são.
        return [name, [...known, ...Array.from({ length: Math.max(0, this.ready[name] - known.length) }, () => ({ id: null }))]];
      })),
      dead: Object.fromEntries(names.map((name) => [name, ids(name, ['dead'])])),
      messages: this.messages.map((message) => ({ ...message, to: message.to.map(({ queuedAt, ...target }) => target) })),
    };
  }
}
