#!/usr/bin/env node
/*
 * Runs the whole app WITHOUT Docker (only Node.js needed):
 *   node scripts/local-dev.js
 * - starts the backend API on :5000 (in-memory PostgreSQL unless DB_HOST is set)
 * - serves the frontend on :8080 and proxies /api to the backend (like Nginx does)
 * Open http://localhost:8080. Ctrl+C stops everything.
 * Data is lost on restart in in-memory mode. To use a real PostgreSQL, set
 * DB_HOST, DB_USER, DB_PASSWORD, DB_NAME before starting.
 */
'use strict';

const { spawn } = require('child_process');
const fs = require('fs');
const http = require('http');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const PUBLIC_DIR = path.join(ROOT, 'frontend', 'public');
const BACKEND_DIR = path.join(ROOT, 'backend');
const FRONTEND_PORT = Number(process.env.FRONTEND_PORT || 8080);
const BACKEND_PORT = Number(process.env.BACKEND_PORT || 5000);
const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
};

if (!fs.existsSync(path.join(BACKEND_DIR, 'node_modules'))) {
  console.error('Backend dependencies are missing. Run first:  cd backend && npm install');
  process.exit(1);
}

// ---------------- backend ----------------
const backendEnv = {
  ...process.env,
  PORT: String(BACKEND_PORT),
  NODE_ENV: 'development',
  LOG_LEVEL: process.env.LOG_LEVEL || 'info',
};
if (!process.env.DB_HOST) backendEnv.DB_IN_MEMORY = 'true';

const backend = spawn(process.execPath, ['src/server.js'], {
  cwd: BACKEND_DIR,
  env: backendEnv,
  stdio: 'inherit',
});
backend.on('exit', (code) => {
  console.error(`Backend stopped (exit code ${code}).`);
  process.exit(code || 1);
});

// ---------------- frontend + /api proxy ----------------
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

http
  .createServer((req, res) => (req.url.startsWith('/api/') ? proxyApi(req, res) : serveStatic(req, res)))
  .listen(FRONTEND_PORT, () => {
    console.log(`\n  App running:  http://localhost:${FRONTEND_PORT}`);
    console.log(`  API:          http://localhost:${BACKEND_PORT}/api/health`);
    console.log(`  Database:     ${process.env.DB_HOST ? `PostgreSQL at ${process.env.DB_HOST}` : 'in-memory (data resets on restart)'}`);
    console.log('  Press Ctrl+C to stop.\n');
  });

const stop = () => {
  backend.kill();
  process.exit(0);
};
process.on('SIGINT', stop);
process.on('SIGTERM', stop);
