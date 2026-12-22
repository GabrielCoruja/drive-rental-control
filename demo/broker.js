/*
  A coruja da demonstração: um RabbitMQ em miniatura que vive no navegador.

  O estado dos quatro sistemas fica no localStorage, então abas diferentes veem a mesma garagem.
  Cada passo acontece dentro de um Web Lock, e por isso duas abas nunca processam a mesma mensagem.
  No sistema de verdade este papel é do RabbitMQ, e cada sistema tem o próprio banco.
*/

export const SYSTEMS = ['rental', 'workshop', 'store', 'meets'];
export const MAX_ATTEMPTS = 3;

const STORAGE_KEY = 'garagem-coruja:1';
const LOCK = 'garagem-coruja';
const TRAVEL_MS = 1100; // tempo de voo de uma mensagem, para dar para ver
const HISTORY = 80;
const MAX_AGE_MS = 6 * 24 * 60 * 60 * 1000; // depois disso as datas dos encontros ficariam no passado

export class Refusal extends Error {
  constructor(status, message, extra = {}) {
    super(message);
    this.status = status;
    this.extra = extra;
  }
}

export const newId = () => (globalThis.crypto?.randomUUID
  ? crypto.randomUUID()
  : 'xxxxxxxx-xxxx-4xxx-8xxx-xxxxxxxxxxxx'.replace(/x/g, () => Math.floor(Math.random() * 16).toString(16)));

export function createBroker(services, { storage = safeStorage(), travel = TRAVEL_MS, clock = Date.now } = {}) {
  let memory = null; // cópia em texto, usada quando o navegador não deixa guardar nada
  const listeners = new Set();
  const channel = openChannel(() => notify(false));

  // ---------- Estado ----------
  function fresh() {
    const now = clock();
    const state = {
      createdAt: now,
      power: Object.fromEntries(SYSTEMS.map((name) => [name, true])),
      queues: Object.fromEntries(SYSTEMS.map((name) => [name, []])),
      dead: Object.fromEntries(SYSTEMS.map((name) => [name, []])),
      messages: [],
    };
    SYSTEMS.forEach((name) => { state[name] = services[name].seed(now); });
    return state;
  }

  function load() {
    let state = null;
    try {
      const raw = storage ? storage.getItem(STORAGE_KEY) : memory;
      if (raw) state = JSON.parse(raw);
    } catch { /* texto estragado: começa de novo */ }
    if (!state || clock() - state.createdAt > MAX_AGE_MS) state = fresh();
    return state;
  }

  function save(state) {
    memory = JSON.stringify(state);
    try {
      storage?.setItem(STORAGE_KEY, memory);
    } catch {
      storage = null; // sem espaço ou sem permissão: segue só nesta aba
    }
  }

  function notify(broadcast = true) {
    if (broadcast) channel?.postMessage('changed');
    listeners.forEach((listener) => listener());
  }

  /** Lê, muda e grava sem que outra aba entre no meio. */
  async function transaction(work) {
    const turn = () => {
      const state = load();
      const result = work(state);
      save(state);
      return result;
    };
    const result = await withLock(turn);
    notify();
    return result;
  }

  function withLock(turn) {
    if (!storage || !globalThis.navigator?.locks) return turn();
    // Em função async, uma recusa solta a trava em qualquer ambiente. No Node 24, um erro em função comum a deixa presa.
    return navigator.locks.request(LOCK, async () => turn());
  }

  // ---------- Mensagens ----------
  function publish(state, source, type, data, correlationid) {
    const id = newId();
    const now = clock();
    const targets = SYSTEMS.filter((name) => services[name].consumes[type]);
    state.messages.push({
      specversion: '1.0',
      id,
      source: `/garagem/${source}`,
      type,
      time: new Date(now).toISOString(),
      datacontenttype: 'application/json',
      correlationid: correlationid || id,
      data,
      from: source,
      to: targets.map((name) => ({ name, status: 'flying', attempts: 0, at: null })),
    });
    targets.forEach((name) => state.queues[name].push({ id, readyAt: now + travel, attempts: 0 }));
    trim(state);
    return id;
  }

  function trim(state) {
    const waiting = new Set(SYSTEMS.flatMap((name) => [...state.queues[name], ...state.dead[name]].map((entry) => entry.id)));
    while (state.messages.length > HISTORY) {
      const index = state.messages.findIndex((message) => !waiting.has(message.id));
      if (index < 0) break;
      state.messages.splice(index, 1);
    }
  }

  /**
   * Roda uma regra de um sistema. As mensagens esperam em uma caixa de saída e só vão para a fila
   * se a regra terminar bem, como a tabela outbox faz no sistema de verdade.
   */
  function run(state, name, work, correlationid) {
    const outbox = [];
    const result = work({ now: clock(), own: state[name], publish: (type, data) => outbox.push([type, data]) });
    outbox.forEach(([type, data]) => publish(state, name, type, data, correlationid));
    return result;
  }

  /** Entrega no máximo uma mensagem por sistema, na ordem de chegada. */
  function step(state) {
    const now = clock();
    SYSTEMS.filter((name) => state.power[name]).forEach((name) => {
      const service = services[name];
      if (service.pending?.(state[name], now)) run(state, name, service.tick);
      const position = state.queues[name].findIndex((item) => item.readyAt <= now);
      if (position < 0) return;
      const [entry] = state.queues[name].splice(position, 1);
      const message = state.messages.find((item) => item.id === entry.id);
      const target = message?.to.find((item) => item.name === name);
      if (!message) return;
      const backup = JSON.stringify(state[name]);
      entry.attempts += 1;
      target.attempts = entry.attempts;
      target.at = new Date(now).toISOString();
      try {
        run(state, name, (context) => service.consumes[message.type](context, message.data), message.correlationid);
        target.status = 'done';
        delete target.error;
      } catch (error) {
        state[name] = JSON.parse(backup); // a transação do sistema volta atrás
        target.error = error.message;
        if (entry.attempts >= MAX_ATTEMPTS) {
          state.dead[name].push({ id: entry.id });
          target.status = 'dead';
        } else {
          // Vai para o fim da fila e espera um pouco. As outras mensagens não ficam presas atrás dela.
          state.queues[name].push({ ...entry, readyAt: now + travel * 2 });
          target.status = 'retrying';
        }
      }
    });
  }

  const hasWork = (state) => {
    const now = clock();
    return SYSTEMS.some((name) => state.power[name]
      && (state.queues[name].some((entry) => entry.readyAt <= now) || services[name].pending?.(state[name], now)));
  };

  /** Um passo da fila. Não faz nada, nem trava as outras abas, quando não há o que entregar. */
  async function pump() {
    if (hasWork(load())) await transaction(step);
  }

  // ---------- Pedidos HTTP ----------
  async function request(name, path, { method = 'GET', headers = {}, body } = {}) {
    const url = new URL(path, 'http://garagem');
    const lowered = Object.fromEntries(Object.entries(headers).map(([key, value]) => [key.toLowerCase(), value]));
    const input = { query: Object.fromEntries(url.searchParams), headers: lowered, body: body ? JSON.parse(body) : undefined };
    try {
      const [status, answer] = await transaction((state) => {
        if (!state.power[name]) throw new Refusal(503, 'Service Unavailable');
        for (const [verb, pattern, handler] of services[name].routes) {
          const params = verb === method && match(pattern, url.pathname);
          if (params) return structuredClone(run(state, name, (context) => handler(context, { ...input, params })));
        }
        throw new Refusal(404, 'Route Not Found');
      });
      return reply(status, answer);
    } catch (error) {
      if (!(error instanceof Refusal)) throw error;
      return reply(error.status, { message: error.message, ...error.extra });
    }
  }

  return {
    request,
    pump,
    snapshot: () => load(),
    subscribe(listener) { listeners.add(listener); return () => listeners.delete(listener); },
    setPower: (name, on) => transaction((state) => { state.power[name] = on; }),
    publishAs: (name, type, data) => transaction((state) => publish(state, name, type, data)),
    retryDead: (name) => transaction((state) => {
      state.dead[name].splice(0).forEach(({ id }) => {
        state.queues[name].push({ id, readyAt: clock() + travel, attempts: 0 });
        const target = state.messages.find((item) => item.id === id)?.to.find((item) => item.name === name);
        if (target) target.status = 'flying';
      });
    }),
    dropDead: (name) => transaction((state) => {
      state.dead[name].splice(0).forEach(({ id }) => {
        const target = state.messages.find((item) => item.id === id)?.to.find((item) => item.name === name);
        if (target) target.status = 'dropped';
      });
    }),
    reset: () => transaction((state) => { Object.assign(state, fresh()); }),
  };
}

function match(pattern, path) {
  const names = [];
  const source = pattern.replace(/:([a-zA-Z]+)/g, (_, name) => { names.push(name); return '([^/]+)'; });
  const found = new RegExp(`^${source}/?$`).exec(path);
  return found && Object.fromEntries(names.map((name, i) => [name, decodeURIComponent(found[i + 1])]));
}

function reply(status, body) {
  const empty = status === 204 || body === undefined;
  return new Response(empty ? null : JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
}

function safeStorage() {
  try {
    const store = globalThis.localStorage;
    store?.setItem('garagem-coruja:teste', '1');
    store?.removeItem('garagem-coruja:teste');
    return store ?? null;
  } catch {
    return null;
  }
}

function openChannel(onMessage) {
  try {
    const channel = new BroadcastChannel('garagem-coruja');
    channel.onmessage = onMessage;
    channel.unref?.(); // no Node, não segura o processo aberto
    return channel;
  } catch {
    globalThis.addEventListener?.('storage', (event) => event.key === STORAGE_KEY && onMessage());
    return null;
  }
}
