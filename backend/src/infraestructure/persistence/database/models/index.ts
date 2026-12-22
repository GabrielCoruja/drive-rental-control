import { AsyncLocalStorage } from 'node:async_hooks';
import { Sequelize } from 'sequelize';
import * as config from '../config/config';

// Toda consulta feita dentro de db.transaction() entra na transação sozinha,
// sem passar o objeto de mão em mão pelos repositórios.
const context = new AsyncLocalStorage<Map<string, unknown>>();

Sequelize.useCLS({
  run: (work: (store: unknown) => unknown) => {
    const store = new Map(context.getStore());
    return context.run(store, () => work(store));
  },
  get: (key: string) => context.getStore()?.get(key),
  set: (key: string, value: unknown) => context.getStore()?.set(key, value),
  bind: (work: (...args: unknown[]) => unknown) => AsyncLocalStorage.bind(work),
});

const db = new Sequelize(config);

export default db;
