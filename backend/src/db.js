'use strict';

const fs = require('fs');
const path = require('path');
const config = require('./config');
const logger = require('./logger');

let pool;

function createPool() {
  if (config.dbInMemory) {
    // pg-mem is a dev dependency: only used for tests and local demos.
     
    const { newDb } = require('pg-mem');
    const memDb = newDb();
    const { Pool } = memDb.adapters.createPg();
    logger.warn('Using in-memory database (DB_IN_MEMORY=true) - data is not persisted');
    return new Pool();
  }
   
  const { Pool } = require('pg');
  const pgPool = new Pool({
    host: config.db.host,
    port: config.db.port,
    user: config.db.user,
    password: config.db.password,
    database: config.db.database,
    max: config.db.max,
    idleTimeoutMillis: 30000,
    connectionTimeoutMillis: 5000,
  });
  pgPool.on('error', (error) => logger.error('Unexpected database pool error', { error }));
  return pgPool;
}

function getPool() {
  if (!pool) pool = createPool();
  return pool;
}

async function query(text, params = []) {
  return getPool().query(text, params);
}

async function migrate() {
  const sql = fs.readFileSync(path.join(__dirname, 'schema.sql'), 'utf8');
  const statements = sql
    .split(';')
    .map((s) => s.replace(/--.*$/gm, '').trim())
    .filter(Boolean);
  for (const statement of statements) {
     
    await query(statement);
  }
  logger.info('Database schema is up to date');
}

const sleep = (ms) => new Promise((resolve) => { setTimeout(resolve, ms); });

/** Waits until the database accepts connections (the DB container may start slower). */
async function waitForDatabase() {
  const { connectRetries, connectRetryDelayMs } = config.db;
  for (let attempt = 1; attempt <= connectRetries; attempt += 1) {
    try {
       
      await query('SELECT 1');
      return;
    } catch (error) {
      logger.warn('Database not ready, retrying', { attempt, error: error.message });
      if (attempt === connectRetries) throw error;
       
      await sleep(connectRetryDelayMs);
    }
  }
}

async function close() {
  if (pool) {
    await pool.end();
    pool = undefined;
  }
}

module.exports = { query, migrate, waitForDatabase, close };
