'use strict';

const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const config = require('../config');
const db = require('../db');
const HttpError = require('../utils/httpError');

function signToken(user) {
  const jti = crypto.randomUUID();
  return jwt.sign({ sub: String(user.id), email: user.email, jti }, config.auth.jwtSecret, {
    expiresIn: config.auth.jwtExpiresIn,
  });
}

/** Requires a valid, non-revoked Bearer token and attaches req.user. */
async function requireAuth(req, res, next) {
  const header = req.headers.authorization || '';
  const [scheme, token] = header.split(' ');
  if (scheme !== 'Bearer' || !token) {
    throw new HttpError(401, 'Authentication required');
  }
  let payload;
  try {
    payload = jwt.verify(token, config.auth.jwtSecret);
  } catch {
    throw new HttpError(401, 'Session expired or invalid, please log in again');
  }
  const revoked = await db.query('SELECT 1 FROM revoked_tokens WHERE jti = $1', [payload.jti]);
  if (revoked.rows.length > 0) {
    throw new HttpError(401, 'Session has been logged out, please log in again');
  }
  req.user = { id: Number(payload.sub), email: payload.email };
  req.token = { jti: payload.jti, exp: payload.exp };
  next();
}

module.exports = { signToken, requireAuth };
