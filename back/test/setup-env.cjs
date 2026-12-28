// Isolated test configuration: never connect to or inherit a real database.
Object.assign(process.env, {
  API_KEY: 'test-key', PORT: '3001',
  DATABASE_HOST: '127.0.0.1', DATABASE_PORT: '1',
  DATABASE_USER: 'test', DATABASE_PASSWORD: 'test', DATABASE_NAME: 'test',
  DATABASE_SSL: 'false',
});
