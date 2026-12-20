'use strict';

const express = require('express');
const db = require('../db');

const router = express.Router();

// Liveness: the process is running.
router.get('/live', (req, res) => res.json({ status: 'ok' }));

// Readiness / health: the API can reach the database.
router.get('/', async (req, res) => {
  try {
    await db.query('SELECT 1');
    res.json({ status: 'ok', database: 'up', uptimeSeconds: Math.round(process.uptime()) });
  } catch {
    res.status(503).json({ status: 'error', database: 'down' });
  }
});

module.exports = router;
