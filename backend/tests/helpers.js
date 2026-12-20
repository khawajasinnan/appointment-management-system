const request = require('supertest');
const { createApp } = require('../src/app');
const db = require('../src/db');

const app = createApp();
let counter = 0;

async function setup() {
  await db.migrate();
}

async function registerUser(overrides = {}) {
  counter += 1;
  const body = {
    name: 'Test User',
    email: `user${counter}-${Date.now()}@example.com`,
    password: 'Passw0rd!',
    phone: '+92 300 1234567',
    ...overrides,
  };
  const res = await request(app).post('/api/auth/register').send(body);
  return { res, token: res.body.token, body };
}

/** A future date/time that is guaranteed bookable: the last date of the booking window. */
async function freeSlot(token, offset = 0) {
  const datesRes = await request(app).get('/api/slots/dates').set('Authorization', `Bearer ${token}`);
  const { dates } = datesRes.body;
  const { date } = dates[dates.length - 1 - Math.floor(offset / 10)];
  const slotsRes = await request(app).get(`/api/slots?date=${date}`).set('Authorization', `Bearer ${token}`);
  const free = slotsRes.body.slots.filter((s) => s.available);
  return { date, time: free[offset % 10].time };
}

module.exports = { app, db, request, setup, registerUser, freeSlot };
