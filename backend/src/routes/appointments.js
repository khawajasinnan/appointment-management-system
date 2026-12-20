'use strict';

const crypto = require('crypto');
const express = require('express');
const config = require('../config');
const db = require('../db');
const logger = require('../logger');
const HttpError = require('../utils/httpError');
const { validate } = require('../utils/validate');
const { requireAuth } = require('../middleware/auth');
const { appointmentsTotal } = require('../metrics');
const slots = require('../utils/slots');

const router = express.Router();
router.use(requireAuth);

const ACTIVE_STATUSES = ['pending', 'approved'];
const UNIQUE_VIOLATION = '23505';
const COLUMNS = 'appointment_code, slot_date, slot_time, reason, status, created_at, updated_at';

/** FR-09 Unique, human-friendly appointment id, e.g. APT-20261221-9F3A1C2B */
function newAppointmentCode(date) {
  return `APT-${date.replace(/-/g, '')}-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
}

function canModify(row, now = new Date()) {
  return ACTIVE_STATUSES.includes(row.status)
    && slots.hoursUntil(row.slot_date, row.slot_time, now) >= config.slots.cancellationCutoffHours;
}

function toDto(row) {
  return {
    id: row.appointment_code,
    date: row.slot_date,
    time: row.slot_time,
    reason: row.reason,
    status: row.status,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    canCancel: canModify(row),
    canReschedule: canModify(row),
    canConfirm: row.status === 'pending' && !slots.isPast(row.slot_date, row.slot_time),
  };
}

async function findOwnAppointment(code, userId) {
  const result = await db.query(
    `SELECT ${COLUMNS} FROM appointments WHERE appointment_code = $1 AND user_id = $2`,
    [String(code), userId],
  );
  // Users can only see their own appointments: other ids behave as "not found".
  if (!result.rows.length) throw new HttpError(404, 'Appointment not found');
  return result.rows[0];
}

async function isSlotTaken(date, time) {
  const result = await db.query(
    'SELECT 1 FROM appointments WHERE slot_date = $1 AND slot_time = $2 AND active = TRUE',
    [date, time],
  );
  return result.rows.length > 0;
}

function assertBookable(body) {
  const errors = validate(body, ['date', 'time']);
  if (errors.length) throw new HttpError(400, errors[0], errors);
  const slotError = slots.checkBookable(body.date, body.time, config.slots);
  if (slotError) throw new HttpError(400, slotError);
}

const SLOT_TAKEN = 'This time slot has already been booked. Please choose another slot.';

// FR-07, FR-08, FR-10, FR-11 Book an appointment
router.post('/', async (req, res) => {
  assertBookable(req.body);
  const reasonErrors = validate(req.body, ['reason']);
  if (reasonErrors.length) throw new HttpError(400, reasonErrors[0], reasonErrors);

  const { date, time } = req.body;
  if (await isSlotTaken(date, time)) throw new HttpError(409, SLOT_TAKEN);

  try {
    const result = await db.query(
      `INSERT INTO appointments (appointment_code, user_id, slot_date, slot_time, reason, status, active)
       VALUES ($1, $2, $3, $4, $5, 'pending', TRUE)
       RETURNING ${COLUMNS}`,
      [newAppointmentCode(date), req.user.id, date, time, req.body.reason.trim()],
    );
    const appointment = toDto(result.rows[0]);
    appointmentsTotal.inc({ event: 'booked' });
    logger.info('Appointment booked', { userId: req.user.id, appointmentId: appointment.id, date, time });
    res.status(201).json({ message: 'Appointment booked successfully', appointment });
  } catch (error) {
    // NFR-10: the UNIQUE constraint wins any race between two simultaneous bookings.
    if (error.code === UNIQUE_VIOLATION) throw new HttpError(409, SLOT_TAKEN);
    throw error;
  }
});

// FR-12 Appointment history (optionally filtered by status)
router.get('/', async (req, res) => {
  const { status } = req.query;
  const params = [req.user.id];
  let sql = `SELECT ${COLUMNS} FROM appointments WHERE user_id = $1`;
  if (status) {
    if (![...ACTIVE_STATUSES, 'cancelled'].includes(status)) throw new HttpError(400, 'Invalid status filter');
    params.push(status);
    sql += ' AND status = $2';
  }
  sql += ' ORDER BY slot_date DESC, slot_time DESC';
  const result = await db.query(sql, params);
  res.json({ appointments: result.rows.map(toDto) });
});

// FR-13 Appointment details and status
router.get('/:id', async (req, res) => {
  res.json({ appointment: toDto(await findOwnAppointment(req.params.id, req.user.id)) });
});

// FR-14 Cancel (pending or approved, not later than the cancellation cut-off)
router.patch('/:id/cancel', async (req, res) => {
  const row = await findOwnAppointment(req.params.id, req.user.id);
  if (!canModify(row)) {
    throw new HttpError(400, row.status === 'cancelled'
      ? 'Appointment is already cancelled'
      : `Appointments can only be cancelled at least ${config.slots.cancellationCutoffHours} hours in advance`);
  }
  const result = await db.query(
    `UPDATE appointments SET status = 'cancelled', active = NULL, updated_at = NOW()
     WHERE appointment_code = $1 AND user_id = $2
     RETURNING ${COLUMNS}`,
    [row.appointment_code, req.user.id],
  );
  appointmentsTotal.inc({ event: 'cancelled' });
  logger.info('Appointment cancelled', { userId: req.user.id, appointmentId: row.appointment_code });
  res.json({ message: 'Appointment cancelled successfully', appointment: toDto(result.rows[0]) });
});

// FR-15 Reschedule to another available slot
router.patch('/:id/reschedule', async (req, res) => {
  const row = await findOwnAppointment(req.params.id, req.user.id);
  if (!canModify(row)) {
    throw new HttpError(400, row.status === 'cancelled'
      ? 'Cancelled appointments cannot be rescheduled'
      : `Appointments can only be rescheduled at least ${config.slots.cancellationCutoffHours} hours in advance`);
  }
  assertBookable(req.body);
  const { date, time } = req.body;
  if (date === row.slot_date && time === row.slot_time) {
    throw new HttpError(400, 'Please choose a different time slot');
  }
  if (await isSlotTaken(date, time)) throw new HttpError(409, SLOT_TAKEN);

  try {
    const result = await db.query(
      `UPDATE appointments SET slot_date = $1, slot_time = $2, status = 'pending', updated_at = NOW()
       WHERE appointment_code = $3 AND user_id = $4
       RETURNING ${COLUMNS}`,
      [date, time, row.appointment_code, req.user.id],
    );
    appointmentsTotal.inc({ event: 'rescheduled' });
    logger.info('Appointment rescheduled', { userId: req.user.id, appointmentId: row.appointment_code, date, time });
    res.json({ message: 'Appointment rescheduled successfully', appointment: toDto(result.rows[0]) });
  } catch (error) {
    if (error.code === UNIQUE_VIOLATION) throw new HttpError(409, SLOT_TAKEN);
    throw error;
  }
});

// Approve (confirm) a pending booking
router.patch('/:id/confirm', async (req, res) => {
  const row = await findOwnAppointment(req.params.id, req.user.id);
  if (row.status !== 'pending' || slots.isPast(row.slot_date, row.slot_time)) {
    throw new HttpError(400, 'Only upcoming pending appointments can be approved');
  }
  const result = await db.query(
    `UPDATE appointments SET status = 'approved', updated_at = NOW()
     WHERE appointment_code = $1 AND user_id = $2
     RETURNING ${COLUMNS}`,
    [row.appointment_code, req.user.id],
  );
  appointmentsTotal.inc({ event: 'approved' });
  logger.info('Appointment approved', { userId: req.user.id, appointmentId: row.appointment_code });
  res.json({ message: 'Appointment approved successfully', appointment: toDto(result.rows[0]) });
});

module.exports = router;
