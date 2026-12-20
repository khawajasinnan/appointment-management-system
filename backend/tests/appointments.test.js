const { app, db, request, setup, registerUser, freeSlot } = require('./helpers');

beforeAll(setup);
afterAll(() => db.close());

const auth = (token) => ({ Authorization: `Bearer ${token}` });

describe('Slots', () => {
  test('FR-05 lists available dates', async () => {
    const { token } = await registerUser();
    const res = await request(app).get('/api/slots/dates').set(auth(token));
    expect(res.status).toBe(200);
    expect(res.body.dates.length).toBeGreaterThan(0);
    expect(res.body.dates[0]).toEqual(expect.objectContaining({ date: expect.any(String), available: expect.any(Number) }));
  });

  test('FR-06 lists time slots for a date', async () => {
    const { token } = await registerUser();
    const { body } = await request(app).get('/api/slots/dates').set(auth(token));
    const { date } = body.dates[body.dates.length - 1];
    const res = await request(app).get(`/api/slots?date=${date}`).set(auth(token));
    expect(res.status).toBe(200);
    expect(res.body.slots[0]).toEqual({ time: '09:00', available: true, status: 'available' });
  });

  test('rejects a malformed date', async () => {
    const { token } = await registerUser();
    const res = await request(app).get('/api/slots?date=tomorrow').set(auth(token));
    expect(res.status).toBe(400);
  });
});

describe('Appointment booking and management', () => {
  test('FR-08/FR-09/FR-11 books an appointment with a unique id and reason', async () => {
    const { token } = await registerUser();
    const slot = await freeSlot(token, 0);
    const res = await request(app).post('/api/appointments').set(auth(token)).send({ ...slot, reason: 'General check-up' });
    expect(res.status).toBe(201);
    expect(res.body.appointment.id).toMatch(/^APT-\d{8}-[0-9A-F]{8}$/);
    expect(res.body.appointment.status).toBe('pending');
    expect(res.body.appointment.reason).toBe('General check-up');
  });

  test('FR-10/NFR-10 prevents double booking of the same slot', async () => {
    const a = await registerUser();
    const b = await registerUser();
    const slot = await freeSlot(a.token, 1);
    const first = await request(app).post('/api/appointments').set(auth(a.token)).send({ ...slot, reason: 'First booking' });
    expect(first.status).toBe(201);
    const second = await request(app).post('/api/appointments').set(auth(b.token)).send({ ...slot, reason: 'Second booking' });
    expect(second.status).toBe(409);

    const slotsRes = await request(app).get(`/api/slots?date=${slot.date}`).set(auth(b.token));
    expect(slotsRes.body.slots.find((s) => s.time === slot.time).status).toBe('booked');
  });

  test('rejects invalid booking input', async () => {
    const { token } = await registerUser();
    const slot = await freeSlot(token, 2);
    expect((await request(app).post('/api/appointments').set(auth(token)).send({ ...slot, reason: '' })).status).toBe(400);
    expect((await request(app).post('/api/appointments').set(auth(token)).send({ ...slot, time: '09:07', reason: 'Valid reason' })).status).toBe(400);
    expect((await request(app).post('/api/appointments').set(auth(token)).send({ date: '2000-01-01', time: '09:00', reason: 'Old date' })).status).toBe(400);
  });

  test('FR-12/FR-13 lists history and shows details only to the owner', async () => {
    const owner = await registerUser();
    const other = await registerUser();
    const slot = await freeSlot(owner.token, 3);
    const booked = await request(app).post('/api/appointments').set(auth(owner.token)).send({ ...slot, reason: 'Consultation' });
    const { id } = booked.body.appointment;

    const list = await request(app).get('/api/appointments').set(auth(owner.token));
    expect(list.body.appointments.map((a) => a.id)).toContain(id);

    const details = await request(app).get(`/api/appointments/${id}`).set(auth(owner.token));
    expect(details.status).toBe(200);
    expect(details.body.appointment.date).toBe(slot.date);

    const foreign = await request(app).get(`/api/appointments/${id}`).set(auth(other.token));
    expect(foreign.status).toBe(404);
  });

  test('approves a pending appointment', async () => {
    const { token } = await registerUser();
    const slot = await freeSlot(token, 4);
    const { body } = await request(app).post('/api/appointments').set(auth(token)).send({ ...slot, reason: 'Approve me' });
    const res = await request(app).patch(`/api/appointments/${body.appointment.id}/confirm`).set(auth(token));
    expect(res.status).toBe(200);
    expect(res.body.appointment.status).toBe('approved');
    const again = await request(app).patch(`/api/appointments/${body.appointment.id}/confirm`).set(auth(token));
    expect(again.status).toBe(400);
  });

  test('FR-14 cancels an appointment and frees the slot', async () => {
    const { token } = await registerUser();
    const slot = await freeSlot(token, 5);
    const { body } = await request(app).post('/api/appointments').set(auth(token)).send({ ...slot, reason: 'Cancel me' });
    const res = await request(app).patch(`/api/appointments/${body.appointment.id}/cancel`).set(auth(token));
    expect(res.status).toBe(200);
    expect(res.body.appointment.status).toBe('cancelled');

    const again = await request(app).patch(`/api/appointments/${body.appointment.id}/cancel`).set(auth(token));
    expect(again.status).toBe(400);

    // The slot can be booked again after cancellation.
    const rebook = await request(app).post('/api/appointments').set(auth(token)).send({ ...slot, reason: 'Booked again' });
    expect(rebook.status).toBe(201);

    const cancelled = await request(app).get('/api/appointments?status=cancelled').set(auth(token));
    expect(cancelled.body.appointments).toHaveLength(1);
  });

  test('FR-15 reschedules to another free slot', async () => {
    const { token } = await registerUser();
    const slot = await freeSlot(token, 6);
    const target = await freeSlot(token, 7);
    const { body } = await request(app).post('/api/appointments').set(auth(token)).send({ ...slot, reason: 'Move me' });
    await request(app).patch(`/api/appointments/${body.appointment.id}/confirm`).set(auth(token));

    const res = await request(app).patch(`/api/appointments/${body.appointment.id}/reschedule`).set(auth(token)).send(target);
    expect(res.status).toBe(200);
    expect(res.body.appointment.time).toBe(target.time);
    expect(res.body.appointment.status).toBe('pending');

    const slotsRes = await request(app).get(`/api/slots?date=${slot.date}`).set(auth(token));
    expect(slotsRes.body.slots.find((s) => s.time === slot.time).available).toBe(true);
  });

  test('cannot reschedule onto a booked slot', async () => {
    const a = await registerUser();
    const b = await registerUser();
    const slotA = await freeSlot(a.token, 8);
    const slotB = await freeSlot(a.token, 9);
    await request(app).post('/api/appointments').set(auth(a.token)).send({ ...slotA, reason: 'Booking A' });
    const { body } = await request(app).post('/api/appointments').set(auth(b.token)).send({ ...slotB, reason: 'Booking B' });
    const res = await request(app).patch(`/api/appointments/${body.appointment.id}/reschedule`).set(auth(b.token)).send(slotA);
    expect(res.status).toBe(409);
  });
});
