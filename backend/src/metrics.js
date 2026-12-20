'use strict';

const client = require('prom-client');

const register = new client.Registry();
register.setDefaultLabels({ app: 'appointment-backend' });
// CPU, memory, event loop lag, GC, open handles ...
client.collectDefaultMetrics({ register });

const httpRequestsTotal = new client.Counter({
  name: 'http_requests_total',
  help: 'Total number of HTTP requests',
  labelNames: ['method', 'route', 'status'],
  registers: [register],
});

const httpRequestDuration = new client.Histogram({
  name: 'http_request_duration_seconds',
  help: 'HTTP request duration in seconds',
  labelNames: ['method', 'route', 'status'],
  buckets: [0.01, 0.05, 0.1, 0.25, 0.5, 1, 2, 3, 5],
  registers: [register],
});

const appointmentsTotal = new client.Counter({
  name: 'appointments_events_total',
  help: 'Appointment lifecycle events',
  labelNames: ['event'],
  registers: [register],
});

const usersRegisteredTotal = new client.Counter({
  name: 'users_registered_total',
  help: 'Number of user registrations',
  registers: [register],
});

/** Express middleware recording request count and latency per route. */
function metricsMiddleware(req, res, next) {
  if (req.path === '/metrics') return next();
  const end = httpRequestDuration.startTimer();
  res.on('finish', () => {
    // Use the route pattern (e.g. /api/appointments/:id) to keep label cardinality low.
    const route = req.route ? `${req.baseUrl}${req.route.path}` : 'unmatched';
    const labels = { method: req.method, route, status: String(res.statusCode) };
    httpRequestsTotal.inc(labels);
    end(labels);
  });
  return next();
}

module.exports = {
  register,
  metricsMiddleware,
  appointmentsTotal,
  usersRegisteredTotal,
};
