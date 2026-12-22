// Cada arquivo de teste usa um banco novo, que vive só na memória.
process.env.NODE_ENV = 'test';
process.env.DB_STORAGE = ':memory:';
