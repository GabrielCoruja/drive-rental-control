import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import type { QueryInterface } from 'sequelize';
import db from '../../infraestructure/persistence/database/models';

type Step = { up: (queryInterface: QueryInterface) => Promise<unknown> };

const folder = join(__dirname, '../../infraestructure/persistence/database');
const filesOf = (kind: string) => readdirSync(join(folder, kind)).sort();
const load = async (kind: string, file: string): Promise<Step> => (
  (await import(join(folder, kind, file))).default
);

/** Roda as migrações de verdade, até a que for pedida. */
export const migrate = async (from = 0, to = Infinity) => {
  for (const file of filesOf('migrations').slice(from, to)) {
    await (await load('migrations', file)).up(db.getQueryInterface());
  }
};

export const seed = async () => {
  for (const file of filesOf('seeders')) await (await load('seeders', file)).up(db.getQueryInterface());
};

/** Banco limpo com os dados de exemplo. */
export const resetDatabase = async () => {
  await db.getQueryInterface().dropAllTables();
  await migrate();
  await seed();
};

export default db;
