'use strict';

/**
 * Minimal structured (JSON) logger. One line per event on stdout/stderr so
 * Docker, Kubernetes and CloudWatch can collect the logs without extra agents.
 */
const config = require('./config');

const LEVELS = { debug: 10, info: 20, warn: 30, error: 40, silent: 100 };
const threshold = LEVELS[config.logLevel] ?? LEVELS.info;

function write(level, message, meta = {}) {
  if (LEVELS[level] < threshold) return;
  const entry = { time: new Date().toISOString(), level, message, ...meta };
  if (meta.error instanceof Error) {
    entry.error = { message: meta.error.message, stack: meta.error.stack };
  }
  const line = JSON.stringify(entry);
  if (level === 'error' || level === 'warn') process.stderr.write(`${line}\n`);
  else process.stdout.write(`${line}\n`);
}

module.exports = {
  debug: (msg, meta) => write('debug', msg, meta),
  info: (msg, meta) => write('info', msg, meta),
  warn: (msg, meta) => write('warn', msg, meta),
  error: (msg, meta) => write('error', msg, meta),
};
