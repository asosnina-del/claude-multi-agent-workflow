const test = require('node:test');
const assert = require('node:assert');
const request = require('supertest');
const app = require('../server');
const store = require('../db/store');

test.beforeEach(() => store.reset());

test('GET /users returns the seeded list', async () => {
  const res = await request(app).get('/users');
  assert.equal(res.status, 200);
  assert.ok(Array.isArray(res.body));
  assert.equal(res.body.length, 2);
});

test('GET /users/:id returns 404 for a missing user', async () => {
  const res = await request(app).get('/users/999');
  assert.equal(res.status, 404);
});

test('POST /users creates a user', async () => {
  const res = await request(app)
    .post('/users')
    .send({ name: 'Grace Hopper', email: 'grace@example.com' });
  assert.equal(res.status, 201);
  assert.equal(res.body.name, 'Grace Hopper');
  assert.ok(res.body.id);
});

test('PUT /users/:id updates an existing user', async () => {
  const res = await request(app).put('/users/1').send({ name: 'Ada L.' });
  assert.equal(res.status, 200);
  assert.equal(res.body.name, 'Ada L.');
});

test('PUT /users/:id returns 404 for a missing user', async () => {
  const res = await request(app).put('/users/999').send({ name: 'Nobody' });
  assert.equal(res.status, 404);
});

// --- GET /users ---

test('GET /users returns each seeded user with id, name, and email', async () => {
  const res = await request(app).get('/users');
  assert.equal(res.status, 200);
  assert.deepEqual(res.body, [
    { id: 1, name: 'Ada Lovelace', email: 'ada@example.com' },
    { id: 2, name: 'Alan Turing', email: 'alan@example.com' },
  ]);
});

test('GET /users includes a user created with POST', async () => {
  await request(app)
    .post('/users')
    .send({ name: 'Grace Hopper', email: 'grace@example.com' });
  const res = await request(app).get('/users');
  assert.equal(res.status, 200);
  assert.equal(res.body.length, 3);
  assert.equal(res.body[2].name, 'Grace Hopper');
});

// --- GET /users/:id ---

test('GET /users/:id returns the matching user', async () => {
  const res = await request(app).get('/users/2');
  assert.equal(res.status, 200);
  assert.deepEqual(res.body, { id: 2, name: 'Alan Turing', email: 'alan@example.com' });
});

test('GET /users/:id 404 response uses the { error } shape', async () => {
  const res = await request(app).get('/users/999');
  assert.equal(res.status, 404);
  assert.deepEqual(res.body, { error: 'User not found' });
});

test('GET /users/:id returns 404 for a non-numeric id', async () => {
  const res = await request(app).get('/users/abc');
  assert.equal(res.status, 404);
  assert.deepEqual(res.body, { error: 'User not found' });
});

// --- POST /users ---

test('POST /users responds with the created user including a numeric id', async () => {
  const res = await request(app)
    .post('/users')
    .send({ name: 'Grace Hopper', email: 'grace@example.com' });
  assert.equal(res.status, 201);
  assert.deepEqual(res.body, { id: 3, name: 'Grace Hopper', email: 'grace@example.com' });
});

test('POST /users assigns ids in increasing order', async () => {
  const first = await request(app)
    .post('/users')
    .send({ name: 'Grace Hopper', email: 'grace@example.com' });
  const second = await request(app)
    .post('/users')
    .send({ name: 'Linus', email: 'linus@example.com' });
  assert.equal(first.body.id, 3);
  assert.equal(second.body.id, 4);
});

test('POST /users makes the new user retrievable by id', async () => {
  const created = await request(app)
    .post('/users')
    .send({ name: 'Grace Hopper', email: 'grace@example.com' });
  const res = await request(app).get(`/users/${created.body.id}`);
  assert.equal(res.status, 200);
  assert.deepEqual(res.body, created.body);
});

test('POST /users returns 400 with the { error } shape when name is missing', async () => {
  const res = await request(app).post('/users').send({ email: 'grace@example.com' });
  assert.equal(res.status, 400);
  assert.deepEqual(res.body, { error: 'name and email are required' });
});

test('POST /users returns 400 when email is missing', async () => {
  const res = await request(app).post('/users').send({ name: 'Grace Hopper' });
  assert.equal(res.status, 400);
  assert.deepEqual(res.body, { error: 'name and email are required' });
});

test('POST /users returns 400 when the body is empty', async () => {
  const res = await request(app).post('/users').send({});
  assert.equal(res.status, 400);
  assert.deepEqual(res.body, { error: 'name and email are required' });
});

test('POST /users returns 400 when name is an empty string', async () => {
  const res = await request(app)
    .post('/users')
    .send({ name: '', email: 'grace@example.com' });
  assert.equal(res.status, 400);
  assert.deepEqual(res.body, { error: 'name and email are required' });
});

test('POST /users does not add a user when validation fails', async () => {
  await request(app).post('/users').send({ name: 'Grace Hopper' });
  const res = await request(app).get('/users');
  assert.equal(res.body.length, 2);
});

test('POST /users currently accepts a duplicate email', async () => {
  const res = await request(app)
    .post('/users')
    .send({ name: 'Ada Clone', email: 'ada@example.com' });
  assert.equal(res.status, 201);
  assert.equal(res.body.email, 'ada@example.com');
});

// --- PUT /users/:id ---

test('PUT /users/:id changes only the fields sent', async () => {
  const res = await request(app).put('/users/1').send({ email: 'new@example.com' });
  assert.equal(res.status, 200);
  assert.deepEqual(res.body, { id: 1, name: 'Ada Lovelace', email: 'new@example.com' });
});

test('PUT /users/:id updates both name and email together', async () => {
  const res = await request(app)
    .put('/users/2')
    .send({ name: 'A. Turing', email: 'turing@example.com' });
  assert.equal(res.status, 200);
  assert.deepEqual(res.body, { id: 2, name: 'A. Turing', email: 'turing@example.com' });
});

test('PUT /users/:id persists the change for later GET requests', async () => {
  await request(app).put('/users/1').send({ name: 'Ada L.' });
  const res = await request(app).get('/users/1');
  assert.equal(res.body.name, 'Ada L.');
});

test('PUT /users/:id returns 400 with the { error } shape when neither field is sent', async () => {
  const res = await request(app).put('/users/1').send({});
  assert.equal(res.status, 400);
  assert.deepEqual(res.body, { error: 'name or email is required' });
});

test('PUT /users/:id does not change the user when validation fails', async () => {
  await request(app).put('/users/1').send({});
  const res = await request(app).get('/users/1');
  assert.deepEqual(res.body, { id: 1, name: 'Ada Lovelace', email: 'ada@example.com' });
});

test('PUT /users/:id 404 response uses the { error } shape', async () => {
  const res = await request(app).put('/users/999').send({ name: 'Nobody' });
  assert.equal(res.status, 404);
  assert.deepEqual(res.body, { error: 'User not found' });
});

test('PUT /users/:id returns 404 for a non-numeric id', async () => {
  const res = await request(app).put('/users/abc').send({ name: 'Nobody' });
  assert.equal(res.status, 404);
  assert.deepEqual(res.body, { error: 'User not found' });
});

test('PUT /users/:id returns 400 before 404 when the body is invalid and the user is missing', async () => {
  // Current behavior: body validation runs before the lookup, so this is 400, not 404.
  const res = await request(app).put('/users/999').send({});
  assert.equal(res.status, 400);
  assert.deepEqual(res.body, { error: 'name or email is required' });
});

test('PUT /users/:id rejects an empty-string name with 400 and leaves the user unchanged', async () => {
  const res = await request(app).put('/users/1').send({ name: '' });
  assert.equal(res.status, 400);
  assert.equal(typeof res.body.error, 'string');
  const after = await request(app).get('/users/1');
  assert.equal(after.body.name, 'Ada Lovelace');
});

// --- Regression tests for Must-fix review findings ---

// Finding 1 (guard): a missing body or non-JSON Content-Type must give a JSON 400,
// never a 500. On the installed Express 4 / body-parser this already passes.
test('POST /users with no body returns 400 with the { error } shape', async () => {
  const res = await request(app).post('/users');
  assert.equal(res.status, 400);
  assert.match(res.headers['content-type'], /application\/json/);
  assert.deepEqual(res.body, { error: 'name and email are required' });
});

test('POST /users with a non-JSON Content-Type returns 400 with the { error } shape', async () => {
  const res = await request(app)
    .post('/users')
    .set('Content-Type', 'text/plain')
    .send('name=Grace&email=grace@example.com');
  assert.equal(res.status, 400);
  assert.match(res.headers['content-type'], /application\/json/);
  assert.deepEqual(res.body, { error: 'name and email are required' });
});

test('PUT /users/:id with no body returns 400 with the { error } shape', async () => {
  const res = await request(app).put('/users/1');
  assert.equal(res.status, 400);
  assert.match(res.headers['content-type'], /application\/json/);
  assert.deepEqual(res.body, { error: 'name or email is required' });
});

test('PUT /users/:id with a non-JSON Content-Type returns 400 with the { error } shape', async () => {
  const res = await request(app)
    .put('/users/1')
    .set('Content-Type', 'text/plain')
    .send('name=Ada');
  assert.equal(res.status, 400);
  assert.match(res.headers['content-type'], /application\/json/);
  assert.deepEqual(res.body, { error: 'name or email is required' });
});

// Finding 2: a malformed JSON body must produce a JSON { error } response, not Express's HTML page.
test('POST /users with malformed JSON returns a JSON { error } response', async () => {
  const res = await request(app)
    .post('/users')
    .set('Content-Type', 'application/json')
    .send('{"name": "Grace",');
  assert.equal(res.status, 400);
  assert.match(res.headers['content-type'], /application\/json/);
  assert.equal(typeof res.body.error, 'string');
});

test('PUT /users/:id with malformed JSON returns a JSON { error } response', async () => {
  const res = await request(app)
    .put('/users/1')
    .set('Content-Type', 'application/json')
    .send('{"name": "Ada",');
  assert.equal(res.status, 400);
  assert.match(res.headers['content-type'], /application\/json/);
  assert.equal(typeof res.body.error, 'string');
});

// Finding 3: PUT must reject invalid field values with 400.
const invalidUpdates = [
  ['name is null', { name: null }],
  ['name is an empty string', { name: '' }],
  ['name is a number', { name: 123 }],
  ['email is an object', { email: {} }],
  ['email is not an email address', { email: 'notanemail' }],
];

for (const [label, body] of invalidUpdates) {
  test(`PUT /users/:id returns 400 with the { error } shape when ${label}`, async () => {
    const res = await request(app).put('/users/1').send(body);
    assert.equal(res.status, 400);
    assert.equal(typeof res.body.error, 'string');
  });
}

test('PUT /users/:id leaves the user unchanged when name is null', async () => {
  await request(app).put('/users/1').send({ name: null });
  const res = await request(app).get('/users/1');
  assert.deepEqual(res.body, { id: 1, name: 'Ada Lovelace', email: 'ada@example.com' });
});

// Finding 4: store helpers must return copies, so callers cannot mutate internal state.
test('store.listUsers() returns a copy: pushing onto it does not add a user', () => {
  store.listUsers().push({ id: 99, name: 'Injected', email: 'x@example.com' });
  assert.equal(store.listUsers().length, 2);
});

test('store.listUsers() returns copies: mutating a returned user does not change the store', () => {
  store.listUsers()[0].name = 'Mutated';
  assert.equal(store.getUser(1).name, 'Ada Lovelace');
});

test('store.getUser() returns a copy: mutating it does not change the store', () => {
  store.getUser(1).email = 'hacked@example.com';
  assert.equal(store.getUser(1).email, 'ada@example.com');
});

test('store.createUser() returns a copy: mutating it does not change the store', () => {
  const created = store.createUser({ name: 'Grace Hopper', email: 'grace@example.com' });
  created.name = 'Mutated';
  assert.equal(store.getUser(created.id).name, 'Grace Hopper');
});

test('store.updateUser() returns a copy: mutating it does not change the store', () => {
  const updated = store.updateUser(1, { name: 'Ada L.' });
  updated.name = 'Mutated';
  assert.equal(store.getUser(1).name, 'Ada L.');
});

// --- Additional coverage: responses, ids, and extra fields ---

test('GET /users responds with a JSON content type', async () => {
  const res = await request(app).get('/users');
  assert.equal(res.status, 200);
  assert.match(res.headers['content-type'], /application\/json/);
});

test('GET /users/:id responds with a JSON content type', async () => {
  const res = await request(app).get('/users/1');
  assert.equal(res.status, 200);
  assert.match(res.headers['content-type'], /application\/json/);
});

test('GET /users/:id 404 has a JSON content type', async () => {
  const res = await request(app).get('/users/999');
  assert.equal(res.status, 404);
  assert.match(res.headers['content-type'], /application\/json/);
});

test('GET /users/:id returns 404 for id 0', async () => {
  const res = await request(app).get('/users/0');
  assert.equal(res.status, 404);
  assert.deepEqual(res.body, { error: 'User not found' });
});

test('GET /users/:id returns 404 for a negative id', async () => {
  const res = await request(app).get('/users/-1');
  assert.equal(res.status, 404);
  assert.deepEqual(res.body, { error: 'User not found' });
});

test('GET /users/:id returns 404 for a fractional id', async () => {
  const res = await request(app).get('/users/1.5');
  assert.equal(res.status, 404);
  assert.deepEqual(res.body, { error: 'User not found' });
});

test('POST /users responds with a JSON content type', async () => {
  const res = await request(app)
    .post('/users')
    .send({ name: 'Grace Hopper', email: 'grace@example.com' });
  assert.equal(res.status, 201);
  assert.match(res.headers['content-type'], /application\/json/);
});

test('POST /users ignores a client-supplied id and assigns the next id', async () => {
  const res = await request(app)
    .post('/users')
    .send({ id: 99, name: 'Grace Hopper', email: 'grace@example.com' });
  assert.equal(res.status, 201);
  assert.equal(res.body.id, 3);
});

test('POST /users ignores extra fields that are not name or email', async () => {
  const res = await request(app)
    .post('/users')
    .send({ name: 'Grace Hopper', email: 'grace@example.com', role: 'admin' });
  assert.equal(res.status, 201);
  assert.deepEqual(res.body, { id: 3, name: 'Grace Hopper', email: 'grace@example.com' });
});

test('POST /users currently accepts a non-string name', async () => {
  const res = await request(app)
    .post('/users')
    .send({ name: 123, email: 'grace@example.com' });
  assert.equal(res.status, 201);
  assert.equal(res.body.name, 123);
});

test('POST /users currently accepts a string that is not an email address', async () => {
  const res = await request(app)
    .post('/users')
    .send({ name: 'Grace Hopper', email: 'notanemail' });
  assert.equal(res.status, 201);
  assert.equal(res.body.email, 'notanemail');
});

test('PUT /users/:id returns 404 when only email is sent for a missing user', async () => {
  const res = await request(app).put('/users/999').send({ email: 'nobody@example.com' });
  assert.equal(res.status, 404);
  assert.deepEqual(res.body, { error: 'User not found' });
});

test('PUT /users/:id returns 400 for a non-numeric id when the body is empty', async () => {
  const res = await request(app).put('/users/abc').send({});
  assert.equal(res.status, 400);
  assert.deepEqual(res.body, { error: 'name or email is required' });
});

test('PUT /users/:id ignores a client-supplied id in the body', async () => {
  const res = await request(app).put('/users/1').send({ id: 50, name: 'Ada L.' });
  assert.equal(res.status, 200);
  assert.deepEqual(res.body, { id: 1, name: 'Ada L.', email: 'ada@example.com' });
});

test('PUT /users/:id responds with a JSON content type', async () => {
  const res = await request(app).put('/users/1').send({ name: 'Ada L.' });
  assert.equal(res.status, 200);
  assert.match(res.headers['content-type'], /application\/json/);
});

test('PUT /users/:id 404 has a JSON content type', async () => {
  const res = await request(app).put('/users/999').send({ name: 'Nobody' });
  assert.equal(res.status, 404);
  assert.match(res.headers['content-type'], /application\/json/);
});
