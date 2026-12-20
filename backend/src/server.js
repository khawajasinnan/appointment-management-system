'use strict';

const config = require('./config');
const logger = require('./logger');
const db = require('./db');
const { createApp } = require('./app');

async function start() {
  await db.waitForDatabase();
  await db.migrate();

  const server = createApp().listen(config.port, () => {
    logger.info('Appointment API listening', { port: config.port, env: config.env });
  });

  // Graceful shutdown so Kubernetes rolling updates do not drop requests.
  const shutdown = (signal) => {
    logger.info('Shutting down', { signal });
    server.close(async () => {
      await db.close();
      process.exit(0);
    });
    setTimeout(() => process.exit(1), 10000).unref();
  };
  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
}

process.on('unhandledRejection', (error) => logger.error('Unhandled promise rejection', { error }));
process.on('uncaughtException', (error) => {
  logger.error('Uncaught exception', { error });
  process.exit(1);
});

start().catch((error) => {
  logger.error('Failed to start API', { error });
  process.exit(1);
});
