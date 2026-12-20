'use strict';

/**
 * Central configuration. Every value can be overridden with an environment
 * variable so the same image runs in docker-compose, Kubernetes, EC2 and ECS.
 */
const toNumber = (value, fallback) => {
  if (value === undefined || value === null || value === '') return fallback;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
};

const toList = (value, fallback) =>
  value ? value.split(',').map((v) => Number(v.trim())).filter((n) => Number.isInteger(n)) : fallback;

const env = process.env.NODE_ENV || 'development';
const DEV_SECRET = 'dev-only-insecure-secret-change-me';

const config = {
  env,
  port: toNumber(process.env.PORT, 5000),
  logLevel: process.env.LOG_LEVEL || (env === 'test' ? 'silent' : 'info'),
  db: {
    host: process.env.DB_HOST || 'localhost',
    port: toNumber(process.env.DB_PORT, 5432),
    user: process.env.DB_USER || 'appointment',
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME || 'appointments',
    max: toNumber(process.env.DB_POOL_MAX, 10),
    connectRetries: toNumber(process.env.DB_CONNECT_RETRIES, 30),
    connectRetryDelayMs: toNumber(process.env.DB_CONNECT_RETRY_DELAY_MS, 2000),
  },
  // In-memory PostgreSQL emulation (pg-mem) for unit tests and quick local demos.
  dbInMemory: process.env.DB_IN_MEMORY === 'true',
  auth: {
    jwtSecret: process.env.JWT_SECRET || DEV_SECRET,
    jwtExpiresIn: process.env.JWT_EXPIRES_IN || '8h',
    bcryptRounds: toNumber(process.env.BCRYPT_ROUNDS, 10),
    rateLimitPerWindow: toNumber(process.env.AUTH_RATE_LIMIT, 100),
  },
  slots: {
    dayStart: process.env.SLOT_DAY_START || '09:00',
    dayEnd: process.env.SLOT_DAY_END || '17:00',
    durationMinutes: toNumber(process.env.SLOT_DURATION_MINUTES, 30),
    // 0 = Sunday ... 6 = Saturday
    workingDays: toList(process.env.SLOT_WORKING_DAYS, [1, 2, 3, 4, 5]),
    bookingWindowDays: toNumber(process.env.BOOKING_WINDOW_DAYS, 30),
    cancellationCutoffHours: toNumber(process.env.CANCELLATION_CUTOFF_HOURS, 2),
  },
};

if (env === 'production' && config.auth.jwtSecret === DEV_SECRET) {
  throw new Error('JWT_SECRET must be set in production');
}

module.exports = config;
