'use strict';

const logger = require('../logger');

const QUIET_PATHS = new Set(['/metrics', '/api/health']);

function requestLogger(req, res, next) {
  if (QUIET_PATHS.has(req.path)) return next();
  const started = process.hrtime.bigint();
  res.on('finish', () => {
    const durationMs = Number(process.hrtime.bigint() - started) / 1e6;
    const level = res.statusCode >= 500 ? 'error' : 'info';
    logger[level]('request', {
      method: req.method,
      path: req.originalUrl,
      status: res.statusCode,
      durationMs: Math.round(durationMs * 10) / 10,
      userId: req.user ? req.user.id : undefined,
    });
  });
  return next();
}

module.exports = requestLogger;
