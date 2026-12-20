'use strict';

const express = require('express');
const bcrypt = require('bcryptjs');
const config = require('../config');
const db = require('../db');
const logger = require('../logger');
const HttpError = require('../utils/httpError');
const { validate } = require('../utils/validate');
const { signToken, requireAuth } = require('../middleware/auth');
const { usersRegisteredTotal } = require('../metrics');
const { toPublicUser } = require('./users');

const router = express.Router();

// FR-01 Register
router.post('/register', async (req, res) => {
  const errors = validate(req.body, ['name', 'email', 'password', 'phone']);
  if (errors.length) throw new HttpError(400, errors[0], errors);

  const email = req.body.email.trim().toLowerCase();
  const existing = await db.query('SELECT id FROM users WHERE email = $1', [email]);
  if (existing.rows.length) throw new HttpError(409, 'An account with this email already exists');

  // NFR-05: passwords are stored as bcrypt hashes only.
  const passwordHash = await bcrypt.hash(req.body.password, config.auth.bcryptRounds);
  const result = await db.query(
    `INSERT INTO users (name, email, phone, password_hash)
     VALUES ($1, $2, $3, $4)
     RETURNING id, name, email, phone, created_at`,
    [req.body.name.trim(), email, (req.body.phone || '').trim() || null, passwordHash],
  );
  const user = result.rows[0];
  usersRegisteredTotal.inc();
  logger.info('User registered', { userId: user.id });
  res.status(201).json({ token: signToken(user), user: toPublicUser(user) });
});

// FR-02 Login
router.post('/login', async (req, res) => {
  const { email, password } = req.body || {};
  if (typeof email !== 'string' || typeof password !== 'string' || !email || !password) {
    throw new HttpError(400, 'Email and password are required');
  }
  const result = await db.query(
    'SELECT id, name, email, phone, password_hash, created_at FROM users WHERE email = $1',
    [email.trim().toLowerCase()],
  );
  const user = result.rows[0];
  const valid = user ? await bcrypt.compare(password, user.password_hash) : false;
  if (!valid) {
    logger.warn('Failed login attempt', { email: email.trim().toLowerCase() });
    throw new HttpError(401, 'Invalid email or password');
  }
  logger.info('User logged in', { userId: user.id });
  res.json({ token: signToken(user), user: toPublicUser(user) });
});

// FR-03 Logout: the token id is revoked server-side so it cannot be reused.
router.post('/logout', requireAuth, async (req, res) => {
  await db.query('DELETE FROM revoked_tokens WHERE expires_at < NOW()');
  await db.query('INSERT INTO revoked_tokens (jti, expires_at) VALUES ($1, $2)', [
    req.token.jti,
    new Date(req.token.exp * 1000).toISOString(),
  ]);
  logger.info('User logged out', { userId: req.user.id });
  res.json({ message: 'Logged out successfully' });
});

module.exports = router;
