import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { once } from 'node:events';
import { createServer } from 'node:http';
import test from 'node:test';
import { createApp } from '../src/app.js';
import { createAccessTokens } from '../src/auth/tokens.js';
import { createWithReference } from '../src/incidents/persistence.js';
import { Incident } from '../src/models/incident.js';
import { RefreshSession } from '../src/models/refresh-session.js';
import { User } from '../src/models/user.js';
import { startServer } from '../src/server.js';

const auth = {
  accessSecret: randomBytes(32), accessIssuer: 'incident-test', accessAudience: 'incident-api',
  accessTtlSeconds: 600, refreshTtlSeconds: 3600, cookieSameSite: 'lax', cookieSecure: false,
};
const admin = '1'.repeat(24);
const reporter = '2'.repeat(24);
const engineer = '3'.repeat(24);
const other = '4'.repeat(24);
const inactive = '5'.repeat(24);
const sessionId = 'a'.repeat(24);
const fields = { title: ' Printer [down] ', description: ' Offline ', category: ' HARDWARE ' };
const reference = 'INC-ABCDEF1234567890';
const config = { auth, corsOrigins: [], host: '127.0.0.1', port: 0 };

function matches(row, filter) {
  return Object.entries(filter).every(([key, value]) => {
    if (key === '$and') return value.every((item) => matches(row, item));
    if (key === '$or') return value.some((item) => matches(row, item));
    if (value instanceof RegExp) return value.test(row[key]);
    if (value && '$ne' in Object(value)) return (row[key] ?? null) !== value.$ne;
    return (row[key] ?? null) === value;
  });
}

async function fixture(t) {
  const roles = new Map([[admin, 'Admin'], [reporter, 'Reporter'], [engineer, 'Engineer'], [other, 'Reporter']]);
  const users = { findActiveById: async (id) => roles.has(id) ? { _id: id, role: roles.get(id) } : null };
  const sessions = { findLive: async (id) => id === sessionId ? {} : null };
  const rows = [];
  let stale = false;
  let serial = 0;
  const incidents = {
    async create(data) {
      const row = { archivedAt: null, engineerId: null, _id: rows.length + 1,
        createdAt: new Date(0), updatedAt: new Date(0), ...data };
      rows.push(row);
      return row;
    },
    async findOne(filter) { return rows.find((row) => matches(row, filter)); },
    async update(filter, changes) {
      if (stale) {
        rows[0].engineerId = null;
        stale = false;
      }
      const row = rows.find((candidate) => matches(candidate, filter));
      if (row) Object.assign(row, changes);
      return row;
    },
    async list(filter, { sort, skip, limit }) {
      const found = rows.filter((row) => matches(row, filter));
      found.sort((a, b) => Object.entries(sort).reduce((order, [key, direction]) => (
        order || direction * (a[key] - b[key])
      ), 0));
      return { items: found.slice(skip, skip + limit), total: found.length };
    },
  };
  const tokens = createAccessTokens(auth);
  const app = createApp({ config, isDatabaseReady: () => true, authDependencies: { users, sessions },
    incidentDependencies: { incidents, generateReference: () => 'INC-' + String(++serial).padStart(16, '0') } });
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise((resolve) => server.close(resolve)));
  const request = async (id, path = '', method = 'GET', body, status = 200) => {
    const headers = {};
    if (id) headers.Authorization = 'Bearer ' + await tokens.sign(id, sessionId);
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    const response = await fetch('http://127.0.0.1:' + server.address().port + '/api/incidents' + path, {
      method, headers, body: body === undefined ? undefined : JSON.stringify(body),
    });
    const data = await response.json();
    assert.equal(response.status, status, JSON.stringify(data));
    return data;
  };
  return { request, reassignBeforeWrite: () => { stale = true; } };
}

test('incident model enforces creation constraints and declares private fields and indexes', async () => {
  const data = { ...fields, reference, reporterId: reporter };
  const incident = new Incident(data);
  await incident.validate();
  assert.equal(incident.category, 'hardware');
  assert.equal(incident.status, 'Open');
  assert.equal(incident.severity, 'Low');
  for (const override of [{ reporterId: null }, { title: ' ' }, { title: 'x'.repeat(161) },
    { description: 'x'.repeat(5001) }, { category: 'x'.repeat(81) }, { severity: 'Unknown' },
    { status: 'Closed' }, { guestContact: { name: 'Guest', email: 'guest@example.test' } }]) {
    await assert.rejects(new Incident({ ...data, ...override }).validate(), { name: 'ValidationError' });
  }
  const guest = new Incident({ ...fields, reference, guestContact: { name: 'Guest', email: 'guest@example.test' },
    trackingDigest: 'a'.repeat(64) });
  await guest.validate();
  assert.equal(guest.toJSON().trackingDigest, undefined);
  assert.equal(guest.toObject().guestContact, undefined);
  assert.equal(Incident.schema.path('trackingDigest').options.select, false);
  const indexes = Incident.schema.indexes();
  assert.ok(indexes.some(([keys, options]) => keys.reference === 1 && options.unique));
  assert.ok(indexes.some(([keys]) => keys.reporterId && keys.archivedAt && keys.createdAt));
  assert.ok(indexes.some(([keys]) => keys.engineerId && keys.archivedAt && keys.updatedAt));
});

test('incident reference allocation retries only reference collisions and stops after five attempts', async () => {
  const collision = Object.assign(new Error(), { code: 11000, keyPattern: { reference: 1 } });
  let attempts = 0;
  const repository = { async create(data) { if (++attempts === 1) throw collision; return data; } };
  const created = await createWithReference(repository, fields, () => reference);
  assert.equal(created.reference, reference);
  assert.equal(created.status, 'Open');
  attempts = 0;
  repository.create = async () => { attempts++; throw collision; };
  await assert.rejects(createWithReference(repository, fields), { type: 'incident.unavailable' });
  assert.equal(attempts, 5);
});

test('startup waits for incident indexes and cleans up after index failure', async (t) => {
  t.mock.method(User, 'createIndexes', async () => {});
  t.mock.method(RefreshSession, 'createIndexes', async () => {});
  const gate = Promise.withResolvers();
  const started = Promise.withResolvers();
  const events = [];
  t.mock.method(Incident, 'createIndexes', () => { started.resolve(); return gate.promise; });
  const starting = startServer(config, {
    connect: async () => {}, disconnect: async () => events.push('disconnect'),
    makeServer: (app) => { events.push('HTTP server'); return createServer(app); },
  });
  await Promise.race([started.promise, starting]);
  assert.deepEqual(events, []);
  gate.resolve();
  const server = await starting;
  assert.ok(server.server.listening);
  await server.close();
  const failure = new Error('incident index failure');
  t.mock.method(Incident, 'createIndexes', async () => { throw failure; });
  await assert.rejects(startServer(config, {
    connect: async () => {}, disconnect: async () => events.push('disconnect'),
    makeServer: () => assert.fail('HTTP started despite the incident index failure'),
  }), failure);
  assert.deepEqual(events, ['HTTP server', 'disconnect', 'disconnect']);
});

test('protected incident creation, ownership, assignment, workflow, archive and restore', async (t) => {
  const { request, reassignBeforeWrite } = await fixture(t);
  await request(null, '', 'GET', undefined, 401);
  await request(reporter, '', 'POST', { ...fields, severity: 'Critical' }, 400);
  const incident = await request(reporter, '', 'POST', fields, 201);
  const path = '/' + incident.reference;
  assert.equal(incident.reporterId, reporter);
  assert.equal(incident.category, 'hardware');
  assert.equal(incident.status, 'Open');
  assert.equal(incident.severity, 'Low');
  assert.deepEqual(await request(other, path, 'GET', undefined, 404),
    await request(other, '/' + reference, 'GET', undefined, 404));
  await request(reporter, path, 'PATCH', { description: 'Extra details' });
  await request(reporter, path, 'PATCH', { title: 'Private edit' }, 400);
  await request(reporter, path + '/assignment', 'PATCH', { engineerId: engineer }, 403);
  await request(admin, path + '/assignment', 'PATCH', { engineerId: inactive }, 400);
  await request(admin, path + '/assignment', 'PATCH', { engineerId: other }, 400);
  const own = await request(engineer, '', 'POST', fields, 201);
  await request(engineer, '/' + own.reference);
  await request(engineer, '/' + own.reference + '/status', 'PATCH', { status: 'Investigating' }, 404);
  await request(admin, path + '/assignment', 'PATCH', { engineerId: engineer });
  await request(engineer, path);
  await request(engineer, path + '/status', 'PATCH', { status: 'Closed' }, 409);
  reassignBeforeWrite();
  await request(engineer, path + '/status', 'PATCH', { status: 'Investigating' }, 409);
  await request(admin, path + '/assignment', 'PATCH', { engineerId: engineer });
  for (const status of ['Investigating', 'In Progress', 'Resolved', 'Closed']) {
    assert.equal((await request(engineer, path + '/status', 'PATCH', { status })).status, status);
  }
  await request(engineer, path + '/status', 'PATCH', { status: 'Open' }, 409);
  await request(admin, path + '/status', 'PATCH', { status: 'Open' });
  await request(admin, path, 'PATCH', { severity: 'High' });
  await request(admin, path + '/archive', 'POST');
  await request(admin, path, 'GET', undefined, 404);
  await request(admin, path, 'PATCH', { severity: 'Low' }, 404);
  assert.ok((await request(admin, path + '?archived=true')).archivedAt);
  assert.equal((await request(admin, '?archived=true')).total, 1);
  const restored = await request(admin, path + '/restore', 'POST');
  assert.equal(restored.status, 'Open');
  assert.equal(restored.engineerId, engineer);
  assert.equal(restored.archivedAt, null);
});

test('incident listings paginate stable scoped results with literal search and validated filters', async (t) => {
  const { request } = await fixture(t);
  const first = await request(reporter, '', 'POST', fields, 201);
  const second = await request(reporter, '', 'POST', { ...fields, title: 'Another [down]' }, 201);
  await request(other, '', 'POST', fields, 201);
  await request(admin, '/' + first.reference + '/assignment', 'PATCH', { engineerId: engineer });
  await request(admin, '/' + first.reference, 'PATCH', { severity: 'High' });
  const page = await request(reporter, '?search=%5Bdown%5D&category=HARDWARE&limit=1&sort=updatedAt&direction=asc&page=2');
  assert.equal(page.total, 2);
  assert.equal(page.items[0].reference, second.reference);
  assert.equal((await request(engineer)).total, 1);
  assert.equal((await request(admin, '?severity=High&status=Open&engineerId=' + engineer)).total, 1);
  assert.equal((await request(admin, '?unassigned=true')).total, 2);
  await request(reporter, '?unassigned=true', 'GET', undefined, 403);
  for (const query of ['page=1001', 'limit=101', 'limit=1&limit=2', 'sort=title', 'unknown=true']) {
    await request(admin, '?' + query, 'GET', undefined, 400);
  }
});
