'use strict';

/**
 * Time-slot helpers. Slots are generated from configuration (working days,
 * opening hours, slot length) instead of being stored, so "managing available
 * slots" is a matter of changing the ConfigMap / environment variables.
 * All dates are handled as local 'YYYY-MM-DD' strings and times as 'HH:MM'
 * (the server timezone is controlled with the TZ variable).
 */

const pad = (n) => String(n).padStart(2, '0');

function toDateString(date) {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

function toTimeString(date) {
  return `${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function parseDate(dateStr) {
  const [y, m, d] = dateStr.split('-').map(Number);
  return new Date(y, m - 1, d);
}

function toMinutes(time) {
  const [h, m] = time.split(':').map(Number);
  return h * 60 + m;
}

/** All slot start times of a working day, e.g. ['09:00', '09:30', ...]. */
function generateTimes({ dayStart, dayEnd, durationMinutes }) {
  const times = [];
  const end = toMinutes(dayEnd);
  for (let t = toMinutes(dayStart); t + durationMinutes <= end; t += durationMinutes) {
    times.push(`${pad(Math.floor(t / 60))}:${pad(t % 60)}`);
  }
  return times;
}

function isWorkingDay(dateStr, workingDays) {
  return workingDays.includes(parseDate(dateStr).getDay());
}

/** Working dates inside the booking window, starting today. */
function upcomingDates({ workingDays, bookingWindowDays }, now = new Date()) {
  const dates = [];
  const day = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  for (let i = 0; i < bookingWindowDays; i += 1) {
    const candidate = new Date(day.getFullYear(), day.getMonth(), day.getDate() + i);
    if (workingDays.includes(candidate.getDay())) dates.push(toDateString(candidate));
  }
  return dates;
}

function slotDateTime(dateStr, time) {
  const date = parseDate(dateStr);
  const [h, m] = time.split(':').map(Number);
  date.setHours(h, m, 0, 0);
  return date;
}

function hoursUntil(dateStr, time, now = new Date()) {
  return (slotDateTime(dateStr, time).getTime() - now.getTime()) / 3600000;
}

function isPast(dateStr, time, now = new Date()) {
  return hoursUntil(dateStr, time, now) <= 0;
}

/** Validates that date+time is a real, bookable, future slot. Returns an error message or null. */
function checkBookable(dateStr, time, slotConfig, now = new Date()) {
  if (!upcomingDates(slotConfig, now).includes(dateStr)) {
    return 'Selected date is not available for booking';
  }
  if (!generateTimes(slotConfig).includes(time)) {
    return 'Selected time is not a valid time slot';
  }
  if (isPast(dateStr, time, now)) {
    return 'Selected time slot is in the past';
  }
  return null;
}

module.exports = {
  toDateString,
  toTimeString,
  generateTimes,
  isWorkingDay,
  upcomingDates,
  hoursUntil,
  isPast,
  checkBookable,
};
