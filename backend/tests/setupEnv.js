process.env.NODE_ENV = 'test';
// Uses a real PostgreSQL when DB_HOST is set (CI service container, local server);
// otherwise falls back to the in-memory PostgreSQL emulator (pg-mem).
if (!process.env.DB_HOST) process.env.DB_IN_MEMORY = 'true';
process.env.JWT_SECRET = 'test-secret';
process.env.BCRYPT_ROUNDS = '4';
// Every day of the week is a working day so tests do not depend on today's weekday.
process.env.SLOT_WORKING_DAYS = '0,1,2,3,4,5,6';
