#!/usr/bin/env node
/*
 * Runs the whole 3-tier app WITHOUT Docker (only Node.js needed):
 *
 *   cd backend && npm install && cd ..
 *   node scripts/local-dev.js
 *
 *   Data tier        : real PostgreSQL 16 server (embedded-postgres binaries),
 *                      data kept in .local-postgres/ so it survives restarts
 *   Application tier : backend API on :5000
 *   Presentation tier: frontend on :8080, /api proxied to the backend (like Nginx)
 *
 * Open http://localhost:8080. Ctrl+C stops everything (PostgreSQL included).
 * Options (environment variables):
 *   DB_HOST=...        use an existing PostgreSQL server instead of starting one
 *   PG_PORT=5433       port of the local PostgreSQL server
 *   RESET_DB=true      delete the local database and start from scratch
 */
'use strict';

const { spawn } = require('child_process');
const fs = require('fs');
const http = require('http');
const path = require('path');
const { pathToFileURL } = require('url');

const ROOT = path.resolve(__dirname, '..');
const PUBLIC_DIR = path.join(ROOT, 'frontend', 'public');
const BACKEND_DIR = path.join(ROOT, 'backend');
const PG_DATA_DIR = path.join(ROOT, '.local-postgres');
const FRONTEND_PORT = Number(process.env.FRONTEND_PORT || 8080);
const BACKEND_PORT = Number(process.env.BACKEND_PORT || 5000);
const PG_PORT = Number(process.env.PG_PORT || 5433);
const DB = { name: 'appointments', user: 'appointment', password: 'appointment' };
const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
};

let postgres;
let backend;

if (!fs.existsSync(path.join(BACKEND_DIR, 'node_modules', 'embedded-postgres'))) {
  console.error('Backend dependencies are missing. Run first:  cd backend && npm install');
  process.exit(1);
}

// ---------------- data tier: PostgreSQL ----------------
async function startPostgres() {
  if (process.env.DB_HOST) {
    console.log(`Using existing PostgreSQL at ${process.env.DB_HOST}`);
    return {
      DB_HOST: process.env.DB_HOST,
      DB_PORT: process.env.DB_PORT || '5432',
      DB_NAME: process.env.DB_NAME || DB.name,
      DB_USER: process.env.DB_USER || DB.user,
      DB_PASSWORD: process.env.DB_PASSWORD || DB.password,
    };
  }
  if (process.env.RESET_DB === 'true') fs.rmSync(PG_DATA_DIR, { recursive: true, force: true });

  // embedded-postgres is an ES module installed as a backend dev dependency.
  const modulePath = path.join(BACKEND_DIR, 'node_modules', 'embedded-postgres', 'dist', 'index.js');
  const { default: EmbeddedPostgres } = await import(pathToFileURL(modulePath).href);
  postgres = new EmbeddedPostgres({
    databaseDir: PG_DATA_DIR,
    port: PG_PORT,
    user: DB.user,
    password: DB.password,
    persistent: true,
    onLog: () => {},
    onError: (e) => process.stderr.write(`[postgres] ${e}\n`),
  });

  const firstRun = !fs.existsSync(path.join(PG_DATA_DIR, 'PG_VERSION'));
  if (firstRun) {
    console.log('Initialising a new PostgreSQL 16 cluster in .local-postgres/ ...');
    await postgres.initialise();
  }
  await postgres.start();
  if (firstRun) await postgres.createDatabase(DB.name);
  console.log(`PostgreSQL 16 running on localhost:${PG_PORT} (database "${DB.name}")`);
  return {
    DB_HOST: 'localhost',
    DB_PORT: String(PG_PORT),
    DB_NAME: DB.name,
    DB_USER: DB.user,
    DB_PASSWORD: DB.password,
  };
}

// ---------------- application tier: backend ----------------
function startBackend(dbEnv) {
  backend = spawn(process.execPath, ['src/server.js'], {
    cwd: BACKEND_DIR,
    env: { ...process.env, ...dbEnv, PORT: String(BACKEND_PORT), NODE_ENV: 'development', DB_IN_MEMORY: 'false' },
    stdio: 'inherit',
  });
  backend.on('exit', (code) => {
    if (stopping) return;
    console.error(`Backend stopped (exit code ${code}).`);
    shutdown(code || 1);
  });
}

// ---------------- presentation tier: static files + /api proxy ----------------
function serveStatic(req, res) {
  const urlPath = decodeURIComponent(req.url.split('?')[0]);
  let file = path.join(PUBLIC_DIR, urlPath);
  const insidePublic = !path.relative(PUBLIC_DIR, file).startsWith('..');
  if (!insidePublic || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
    file = path.join(PUBLIC_DIR, 'index.html'); // single page app fallback
  }
  res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream' });
  fs.createReadStream(file).pipe(res);
}

function proxyApi(req, res) {
  const upstream = http.request(
    { host: '127.0.0.1', port: BACKEND_PORT, path: req.url, method: req.method, headers: req.headers },
    (upRes) => {
      res.writeHead(upRes.statusCode, upRes.headers);
      upRes.pipe(res);
    },
  );
  upstream.on('error', () => {
    res.writeHead(502, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ error: 'Backend is not reachable yet, try again in a moment' }));
  });
  req.pipe(upstream);
}

function startFrontend() {
  http
    .createServer((req, res) => (req.url.startsWith('/api/') ? proxyApi(req, res) : serveStatic(req, res)))
    .listen(FRONTEND_PORT, () => {
      console.log(`\n  App running:  http://localhost:${FRONTEND_PORT}`);
      console.log(`  API health:   http://localhost:${BACKEND_PORT}/api/health`);
      console.log('  Press Ctrl+C to stop.\n');
    });
}

let stopping = false;
async function shutdown(code = 0) {
  if (stopping) return;
  stopping = true;
  if (backend) backend.kill();
  if (postgres) {
    try {
      await postgres.stop();
    } catch {
      /* already stopped */
    }
  }
  process.exit(code);
}
process.on('SIGINT', () => shutdown(0));
process.on('SIGTERM', () => shutdown(0));

(async () => {
  try {
    const dbEnv = await startPostgres();
    startBackend(dbEnv);
    startFrontend();
  } catch (error) {
    console.error('Failed to start:', error);
    await shutdown(1);
  }
})();
