import { Dialect, Options } from 'sequelize';

// O sequelize-cli guarda quais seeds já rodaram. Assim a base não é recriada a cada partida.
type CliOptions = Options & { seederStorage: 'sequelize' };

// Config to use MySQL in project
const configMySQL: CliOptions = {
  username: process.env.DB_USER || 'root',
  password: process.env.DB_PASSWORD || 'password',
  database: process.env.DB_NAME || 'rental_car_db',
  host: process.env.DB_HOST || 'localhost',
  port: Number(process.env.DB_PORT) || 3306,
  dialect: process.env.DIALECT as Dialect || 'mysql',
  logging: false,
  seederStorage: 'sequelize',
};

// Config to use SQLite in project
const configSQLite: CliOptions = {
  dialect: 'sqlite',
  storage: process.env.DB_STORAGE || './sqlite-database.db',
  transactionType: 'IMMEDIATE' as Options['transactionType'],
  logging: false,
  seederStorage: 'sequelize',
};

const config = process.env.NODE_ENV === 'test' ? configSQLite : configMySQL;

export = config;
