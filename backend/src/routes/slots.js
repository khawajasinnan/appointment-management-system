'use strict';

const express = require('express');
const config = require('../config');
const db = require('../db');
const HttpError = require('../utils/httpError');
const { validators } = require('../utils/validate');
const { requireAuth } = require('../middleware/auth');
const slots = require('../utils/slots');

const router = express.Router();
const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

async function bookedTimes(date) {
  const result = await db.query(
    'SELECT slot_time FROM appointments WHERE slot_date = $1 AND active = TRUE',
    [date],
  );
  return new Set(result.rows.map((r) => r.slot_time));
}

// FR-05 Available appointment dates (with number of free slots per date)
router.get('/dates', requireAuth, async (req, res) => {
  const now = new Date();
  const dates = slots.upcomingDates(config.slots, now);
  const times = slots.generateTimes(config.slots);
  const result = dates.length
    ? await db.query(
      `SELECT slot_date, slot_time FROM appointments
       WHERE active = TRUE AND slot_date >= $1 AND slot_date <= $2`,
      [dates[0], dates[dates.length - 1]],
    )
    : { rows: [] };
  const booked = new Set(result.rows.map((r) => `${r.slot_date} ${r.slot_time}`));

  const payload = dates.map((date) => {
    const available = times.filter(
      (time) => !booked.has(`${date} ${time}`) && !slots.isPast(date, time, now),
    ).length;
    const [y, m, d] = date.split('-').map(Number);
    return { date, weekday: WEEKDAYS[new Date(y, m - 1, d).getDay()], available };
  });
  res.json({
    dates: payload,
    slotDurationMinutes: config.slots.durationMinutes,
    cancellationCutoffHours: config.slots.cancellationCutoffHours,
  });
});

// FR-06 Time slots for a selected date
router.get('/', requireAuth, async (req, res) => {
  const { date } = req.query;
  const dateError = validators.date(date);
  if (dateError) throw new HttpError(400, dateError);

  const now = new Date();
  if (!slots.upcomingDates(config.slots, now).includes(date)) {
    return res.json({ date, slots: [] });
  }
  const booked = await bookedTimes(date);
  const payload = slots.generateTimes(config.slots).map((time) => {
    let status = 'available';
    if (booked.has(time)) status = 'booked';
    else if (slots.isPast(date, time, now)) status = 'past';
    return { time, available: status === 'available', status };
  });
  return res.json({ date, slots: payload });
});

module.exports = router;
