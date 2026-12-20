const slots = require('../src/utils/slots');
const { validate } = require('../src/utils/validate');

const cfg = { dayStart: '09:00', dayEnd: '11:00', durationMinutes: 30, workingDays: [1, 2, 3, 4, 5], bookingWindowDays: 14 };

describe('slot utilities', () => {
  test('generates slot times for a working day', () => {
    expect(slots.generateTimes(cfg)).toEqual(['09:00', '09:30', '10:00', '10:30']);
  });

  test('upcoming dates skip non-working days', () => {
    const monday = new Date(2026, 0, 5, 8, 0); // Monday 5 Jan 2026
    const dates = slots.upcomingDates(cfg, monday);
    expect(dates[0]).toBe('2026-01-05');
    expect(dates).not.toContain('2026-01-10'); // Saturday
    expect(dates).toHaveLength(10);
  });

  test('detects past slots and hours until a slot', () => {
    const now = new Date(2026, 0, 5, 10, 0);
    expect(slots.isPast('2026-01-05', '09:30', now)).toBe(true);
    expect(slots.isPast('2026-01-05', '10:30', now)).toBe(false);
    expect(slots.hoursUntil('2026-01-05', '12:00', now)).toBe(2);
  });

  test('checkBookable validates date, time and past slots', () => {
    const now = new Date(2026, 0, 5, 10, 0);
    expect(slots.checkBookable('2026-01-06', '09:00', cfg, now)).toBeNull();
    expect(slots.checkBookable('2026-01-10', '09:00', cfg, now)).toMatch(/date/);
    expect(slots.checkBookable('2026-01-06', '09:15', cfg, now)).toMatch(/time/);
    expect(slots.checkBookable('2026-01-05', '09:00', cfg, now)).toMatch(/past/);
  });
});

describe('validation', () => {
  test('accepts valid input', () => {
    expect(validate({ name: 'Ali Khan', email: 'ali@example.com', password: 'abc12345' }, ['name', 'email', 'password'])).toEqual([]);
  });

  test('rejects malicious or malformed input', () => {
    expect(validate({ name: '<script>' }, ['name'])).toHaveLength(1);
    expect(validate({ email: 'x@y' }, ['email'])).toHaveLength(1);
    expect(validate({ password: 'onlyletters' }, ['password'])).toHaveLength(1);
    expect(validate({ phone: 'abc' }, ['phone'])).toHaveLength(1);
    expect(validate({ date: '2026/01/01', time: '25:00' }, ['date', 'time'])).toHaveLength(2);
  });
});
