'use strict';

const express = require('express');
const helmet = require('helmet');
const { rateLimit } = require('express-rate-limit');
const config = require('./config');
const { register, metricsMiddleware } = require('./metrics');
const requestLogger = require('./middleware/requestLogger');
const { notFound, errorHandler } = require('./middleware/errors');

function createApp() {
  const app = express();
  app.disable('x-powered-by');
  // Requests arrive through the Nginx reverse proxy (frontend tier).
  app.set('trust proxy', 1);

  app.use(helmet());
  app.use(express.json({ limit: '10kb' }));
  app.use(metricsMiddleware);
  app.use(requestLogger);

  // Prometheus scrape endpoint (not exposed publicly by Nginx).
  app.get('/metrics', async (req, res) => {
    res.set('Content-Type', register.contentType);
    res.send(await register.metrics());
  });

  const authLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: config.auth.rateLimitPerWindow,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    message: { error: 'Too many attempts, please try again later' },
  });

  app.use('/api/health', require('./routes/health'));
  app.use('/api/auth', authLimiter, require('./routes/auth'));
  app.use('/api/users', require('./routes/users'));
  app.use('/api/slots', require('./routes/slots'));
  app.use('/api/appointments', require('./routes/appointments'));

  app.use(notFound);
  app.use(errorHandler);
  return app;
}

module.exports = { createApp };
