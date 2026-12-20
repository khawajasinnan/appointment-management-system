const { app, db, request, setup, registerUser } = require('./helpers');

beforeAll(setup);
afterAll(() => db.close());

describe('User management', () => {
  test('FR-01 registers a user and returns a token', async () => {
    const { res, body } = await registerUser();
    expect(res.status).toBe(201);
    expect(res.body.token).toBeDefined();
    expect(res.body.user.email).toBe(body.email);
    expect(res.body.user.password_hash).toBeUndefined();
  });

  test('rejects invalid registration input', async () => {
    const res = await request(app).post('/api/auth/register').send({ name: 'A', email: 'bad', password: 'short' });
    expect(res.status).toBe(400);
    expect(res.body.details.length).toBeGreaterThanOrEqual(3);
  });

  test('rejects a duplicate email', async () => {
    const { body } = await registerUser();
    const res = await request(app).post('/api/auth/register').send(body);
    expect(res.status).toBe(409);
  });

  test('NFR-05 stores only a bcrypt hash of the password', async () => {
    const { body } = await registerUser();
    const result = await db.query('SELECT password_hash FROM users WHERE email = $1', [body.email]);
    expect(result.rows[0].password_hash).not.toBe(body.password);
    expect(result.rows[0].password_hash).toMatch(/^\$2[aby]\$/);
  });

  test('FR-02 logs in with email and password', async () => {
    const { body } = await registerUser();
    const res = await request(app).post('/api/auth/login').send({ email: body.email.toUpperCase(), password: body.password });
    expect(res.status).toBe(200);
    expect(res.body.token).toBeDefined();
  });

  test('rejects a wrong password', async () => {
    const { body } = await registerUser();
    const res = await request(app).post('/api/auth/login').send({ email: body.email, password: 'Wrong123' });
    expect(res.status).toBe(401);
    expect(res.body.error).toBe('Invalid email or password');
  });

  test('FR-03 logout revokes the token', async () => {
    const { token } = await registerUser();
    const out = await request(app).post('/api/auth/logout').set('Authorization', `Bearer ${token}`);
    expect(out.status).toBe(200);
    const me = await request(app).get('/api/users/me').set('Authorization', `Bearer ${token}`);
    expect(me.status).toBe(401);
  });

  test('NFR-07 protected endpoints require authentication', async () => {
    expect((await request(app).get('/api/users/me')).status).toBe(401);
    expect((await request(app).get('/api/appointments')).status).toBe(401);
    const bad = await request(app).get('/api/users/me').set('Authorization', 'Bearer not-a-token');
    expect(bad.status).toBe(401);
  });

  test('FR-04 views and updates the profile', async () => {
    const { token } = await registerUser();
    const auth = { Authorization: `Bearer ${token}` };
    const me = await request(app).get('/api/users/me').set(auth);
    expect(me.body.user.name).toBe('Test User');

    const upd = await request(app).put('/api/users/me').set(auth).send({ name: 'Updated Name', phone: '03001112223' });
    expect(upd.status).toBe(200);
    expect(upd.body.user.name).toBe('Updated Name');
    expect(upd.body.user.phone).toBe('03001112223');
  });

  test('changes the password only with the current password', async () => {
    const { token, body } = await registerUser();
    const auth = { Authorization: `Bearer ${token}` };
    const wrong = await request(app).put('/api/users/me').set(auth).send({ currentPassword: 'nope', newPassword: 'NewPass123' });
    expect(wrong.status).toBe(400);
    const ok = await request(app).put('/api/users/me').set(auth).send({ currentPassword: body.password, newPassword: 'NewPass123' });
    expect(ok.status).toBe(200);
    const login = await request(app).post('/api/auth/login').send({ email: body.email, password: 'NewPass123' });
    expect(login.status).toBe(200);
  });
});
