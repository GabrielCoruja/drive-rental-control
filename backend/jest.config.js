module.exports = {
  preset: 'ts-jest',
  testEnvironment: 'node',
  roots: ['<rootDir>/src'],
  setupFiles: ['<rootDir>/src/tests/support/env.ts'],
  collectCoverageFrom: ['src/**/*.ts', '!src/tests/**', '!src/application/server.ts'],
  testRegex: './*\\.test\\.ts$',
  testTimeout: 20000,
  maxWorkers: 1,
};
