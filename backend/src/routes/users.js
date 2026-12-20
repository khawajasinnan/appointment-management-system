'use strict';

const express = require('express');
const bcrypt = require('bcryptjs');
const config = require('../config');
const db = require('../db');
const HttpError = require('../utils/httpError');
const { validators } = require('../utils/validate');
const { requireAuth } = require('../middleware/auth');

const router = express.Router();

function toPublicUser(row) {
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    phone: row.phone || '',
    createdAt: row.created_at,
  };
}

async function findUser(id) {
  const result = await db.query(
    'SELECT id, name, email, phone, password_hash, created_at FROM users WHERE id = $1',
    [id],
  );
  if (!result.rows.length) throw new HttpError(404, 'User not found');
  return result.rows[0];
}

// FR-04 View profile
router.get('/me', requireAuth, async (req, res) => {
  res.json({ user: toPublicUser(await findUser(req.user.id)) });
});

// FR-04 Update profile (name, phone and optionally password)
router.put('/me', requireAuth, async (req, res) => {
  const body = req.body || {};
  const user = await findUser(req.user.id);

  const name = body.name !== undefined ? body.name : user.name;
  const phone = body.phone !== undefined ? body.phone : user.phone;
  const errors = [validators.name(name), validators.phone(phone)].filter(Boolean);

  let passwordHash = user.password_hash;
  if (body.newPassword) {
    const pwError = validators.password(body.newPassword);
    if (pwError) errors.push(pwError);
    const currentOk = typeof body.currentPassword === 'string'
      && (await bcrypt.compare(body.currentPassword, user.password_hash));
    if (!currentOk) errors.push('Current password is incorrect');
    if (!errors.length) passwordHash = await bcrypt.hash(body.newPassword, config.auth.bcryptRounds);
  }
  if (errors.length) throw new HttpError(400, errors[0], errors);

  const result = await db.query(
    `UPDATE users SET name = $1, phone = $2, password_hash = $3, updated_at = NOW()
     WHERE id = $4
     RETURNING id, name, email, phone, created_at`,
    [name.trim(), (phone || '').trim() || null, passwordHash, user.id],
  );
  res.json({ message: 'Profile updated successfully', user: toPublicUser(result.rows[0]) });
});

module.exports = router;
module.exports.toPublicUser = toPublicUser;
