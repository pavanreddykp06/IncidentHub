import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { once } from 'node:events';
import { createServer } from 'node:http';
import test from 'node:test';
import { createApp } from '../src/app.js';
import { createAccessTokens } from '../src/auth/tokens.js';
import { createWithReference } from '../src/incidents/persistence.js';
import { createIncidentRepository, Incident } from '../src/models/incident.js';
import { IncidentActivity } from '../src/models/incident-activity.js';
import { createCommentRepository, IncidentComment } from '../src/models/incident-comment.js';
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
const emptyReporter = '6'.repeat(24);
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

async function fixture(t, dependencies) {
  const roles = new Map([[admin, 'Admin'], [reporter, 'Reporter'], [engineer, 'Engineer'], [other, 'Reporter'],
    [emptyReporter, 'Reporter']]);
  const users = { findActiveById: async (id) => roles.has(id) ? { _id: id, role: roles.get(id) } : null };
  const sessions = { findLive: async (id) => id === sessionId ? {} : null };
  const rows = [];
  const commentRows = [];
  const comments = {
    async create(filter, content, actor) {
      if (!rows.some((row) => matches(row, filter))) return null;
      const item = { _id: commentRows.length + 1, reference: filter.reference, content, createdAt: new Date(0),
        author: { _id: actor.actorId, name: 'Account', email: 'private' } };
      commentRows.unshift(item);
      return item;
    },
    async list(reference, { skip, limit }) {
      const found = commentRows.filter((row) => row.reference === reference);
      return { items: found.slice(skip, skip + limit), total: found.length };
    },
  };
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
    incidentDependencies: { incidents, comments, generateReference: () => 'INC-' + String(++serial).padStart(16, '0'),
      ...dependencies } });
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise((resolve) => server.close(resolve)));
  const request = async (id, path = '', method = 'GET', body, status = 200) => {
    const headers = {};
    if (id) headers.Authorization = 'Bearer ' + await tokens.sign(id, sessionId);
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    const route = path.startsWith('/api/') ? path : '/api/incidents' + path;
    const response = await fetch('http://127.0.0.1:' + server.address().port + route, {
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
  t.mock.method(IncidentActivity, 'createIndexes', async () => events.push('activity indexes'));
  t.mock.method(IncidentComment, 'createIndexes', async () => events.push('comment indexes'));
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
  assert.deepEqual(events, ['activity indexes', 'comment indexes', 'HTTP server', 'disconnect', 'disconnect']);
});

test('activity endpoint is scoped, paginated, and strips private event fields', async (t) => {
  const listings = [];
  const event = { _id: 'event', action: 'created', actorType: 'guest', actorId: other,
    next: { status: 'Open', guestContact: 'private', trackingDigest: 'private', content: 'private' } };
  const { request } = await fixture(t, { activities: {
    async list(reference, options) {
      listings.push({ reference, ...options });
      return options.skip ? { items: [event], total: 1 } : { items: [], total: 0 };
    },
  } });
  const incident = await request(reporter, '', 'POST', fields, 201);
  const path = '/' + incident.reference;
  assert.deepEqual(await request(reporter, path + '/activity'), { items: [], total: 0, page: 1, limit: 20 });
  await request(other, path + '/activity', 'GET', undefined, 404);
  await request(reporter, path + '/activity?limit=101', 'GET', undefined, 400);
  await request(admin, path + '/archive', 'POST');
  await request(reporter, path + '/activity?archived=true', 'GET', undefined, 403);
  assert.deepEqual(await request(admin, path + '/activity?archived=true&page=2&limit=1'), {
    items: [{ id: 'event', action: 'created', actorType: 'guest', actorId: null, next: { status: 'Open' } }],
    total: 1, page: 2, limit: 1,
  });
  assert.deepEqual(listings, [{ reference: incident.reference, skip: 0, limit: 20 },
    { reference: incident.reference, skip: 1, limit: 1 }]);
});

test('comments enforce incident visibility, validate content, and paginate archived reads for Admins', async (t) => {
  const { request } = await fixture(t);
  const incident = await request(reporter, '', 'POST', fields, 201);
  const path = '/' + incident.reference;
  const comments = path + '/comments';
  await request(null, comments, 'GET', undefined, 401);
  await request(other, comments, 'GET', undefined, 404);
  await request(engineer, comments, 'POST', { content: 'Unassigned' }, 404);
  for (const body of [{ content: ' ' }, { content: 'x'.repeat(2001) }, { content: 'Valid', authorId: admin }]) {
    await request(reporter, comments, 'POST', body, 400);
  }
  const first = await request(reporter, comments, 'POST', { content: ' First ' }, 201);
  assert.equal(first.content, 'First');
  assert.deepEqual(first.author, { id: reporter, name: 'Account' });
  await request(admin, path + '/assignment', 'PATCH', { engineerId: engineer });
  const second = await request(engineer, comments, 'POST', { content: 'Second' }, 201);
  assert.deepEqual(await request(engineer, comments + '?limit=1'), { items: [second], total: 2, page: 1, limit: 1 });
  assert.deepEqual(await request(engineer, comments + '?page=2&limit=1'), { items: [first], total: 2, page: 2, limit: 1 });
  await request(admin, path + '/archive', 'POST');
  await request(admin, comments, 'POST', { content: 'Archived' }, 404);
  await request(reporter, comments + '?archived=true', 'GET', undefined, 403);
  assert.deepEqual((await request(admin, comments + '?archived=true')).items, [second, first]);
});

test('dashboard scopes every facet, casts account IDs, and returns stable UTC and empty buckets', async (t) => {
  const date = new Date('2026-01-01T00:00:00Z');
  const rows = [
    { reference: 'visible', title: 'One', reporterId: reporter, engineerId: engineer, status: 'Open',
      category: 'hardware', severity: 'Critical', createdAt: date, trackingDigest: 'private' },
    { reference: 'unassigned', reporterId: other, status: 'Closed', category: 'software', severity: 'Low' },
    { reference: 'archived', reporterId: reporter, archivedAt: date, status: 'Open', severity: 'Critical' },
  ];
  const { request } = await fixture(t, { now: () => date, incidents: {
    async aggregate(pipeline) {
      const [{ $match: scope }, { $facet: facets }] = pipeline;
      assert.equal(scope.archivedAt, null);
      function normalize(filter) {
        return Object.fromEntries(Object.entries(filter).map(([key, value]) => {
          if (key === '$or') return [key, value.map(normalize)];
          if (key === 'reporterId' || key === 'engineerId') {
            assert.equal(value._bsontype, 'ObjectId');
            return [key, value.toString()];
          }
          return [key, value];
        }));
      }
      const visible = rows.filter((row) => matches(row, normalize(scope)));
      assert.equal(facets.recent[1].$limit, 10);
      assert.equal(facets.recent[2].$project.trackingDigest, undefined);
      assert.deepEqual(facets.trend[0].$match.createdAt,
        { $gte: new Date('2025-12-03T00:00:00Z'), $lt: new Date('2026-01-02T00:00:00Z') });
      const group = (key) => Array.from(new Set(visible.map((item) => item[key])), (_id) => ({
        _id, count: visible.filter((item) => item[key] === _id).length,
      }));
      return [{ total: [{ count: visible.length }], statuses: group('status'), severities: group('severity'),
        categories: group('category'), recent: visible, trend: visible.some((item) => item.createdAt === date)
          ? [{ _id: '2026-01-01', count: 1 }] : [],
        unassigned: [{ count: visible.filter((item) => !item.engineerId).length }] }];
    },
  } });
  const route = '/api/dashboard/summary';
  await request(null, route, 'GET', undefined, 401);
  const owned = await request(reporter, route);
  assert.deepEqual(owned, await request(engineer, route));
  assert.equal(owned.total, 1);
  assert.equal(owned.critical, 1);
  assert.equal(owned.status.Closed, 0);
  assert.equal(Object.hasOwn(owned, 'unassigned'), false);
  assert.equal(Object.hasOwn(owned.recent[0], 'trackingDigest'), false);
  assert.equal(owned.trend.length, 30);
  assert.deepEqual(owned.trend[0], { date: '2025-12-03', count: 0 });
  assert.deepEqual(owned.trend.at(-1), { date: '2026-01-01', count: 1 });
  const global = await request(admin, route);
  assert.equal(global.total, 2);
  assert.equal(global.unassigned, 1);
  assert.equal(global.status.Closed, 1);
  const empty = await request(emptyReporter, route);
  assert.equal(empty.total, 0);
  assert.deepEqual(empty.recent, []);
  assert.deepEqual(empty.distributions.category, []);
  assert.deepEqual(empty.status, { Open: 0, Investigating: 0, 'In Progress': 0, Resolved: 0, Closed: 0 });
  assert.deepEqual(empty.distributions.severity, { Low: 0, Medium: 0, High: 0, Critical: 0 });
  assert.equal(empty.trend.length, 30);
  assert.ok(empty.trend.every(({ count }) => count === 0));
});

test('comment persistence guards the incident first and passes a shared session to both inserts', async () => {
  const session = {};
  const filter = { reference, archivedAt: null, reporterId: reporter };
  const actor = { actorType: 'account', actorId: reporter };
  const calls = [];
  let matchedCount = 0;
  const repository = createCommentRepository({
    transaction: (work) => work(session),
    incidents: { updateOne(scope, update, options) {
      assert.deepEqual(scope, filter);
      assert.deepEqual(update, { $inc: { commentRevision: 1 } });
      assert.deepEqual(options, { session, timestamps: false });
      calls.push('guard');
      return { exec: async () => ({ matchedCount }) };
    } },
    users: { findById: () => ({ select() { return this; }, session() { return this; }, lean() { return this; },
      exec: async () => ({ _id: reporter, name: 'Reporter' }) }) },
    comments: { async create([data], options) {
      assert.equal(options.session, session);
      calls.push('comment');
      return [{ _id: 'comment', toObject: () => ({ _id: 'comment', ...data }) }];
    } },
    activities: { async insertMany(events, options) {
      assert.equal(options.session, session);
      assert.deepEqual(events, [{ reference, ...actor, action: 'comment_created', next: { commentId: 'comment' } }]);
      calls.push('activity');
    } },
  });
  assert.equal(await repository.create(filter, 'private comment text', actor), null);
  assert.deepEqual(calls, ['guard']);
  matchedCount = 1;
  assert.equal((await repository.create(filter, 'private comment text', actor)).content, 'private comment text');
  assert.deepEqual(calls, ['guard', 'guard', 'comment', 'activity']);
});

test('incident repository writes allowlisted events in the mutation transaction and rolls back on failure', async () => {
  const session = {};
  let row;
  let failWrite = false;
  const events = [];
  const query = (exec) => ({ lean() { return this; }, session(value) { assert.equal(value, session); return this; }, exec });
  const repository = createIncidentRepository({
    transaction: async (work) => {
      const previous = row;
      try { return await work(session); } catch (error) { row = previous; throw error; }
    },
    model: {
      async create([data], options) {
        assert.equal(options.session, session);
        row = { _id: reference, ...data };
        return [row];
      },
      findOne: () => query(() => row),
      findOneAndUpdate(filter, { $set }, options) {
        assert.equal(filter._id, reference);
        assert.equal(options.session, session);
        return query(() => { row = { ...row, ...$set }; return row; });
      },
    },
    activities: { async insertMany(batch, options) {
      assert.equal(options.session, session);
      if (failWrite) throw new Error('private database error');
      events.push(...batch);
    } },
  });
  await repository.create({ reference, status: 'Open', guestContact: 'private' }, { actorType: 'guest' });
  await repository.update({ reference }, { engineerId: engineer, severity: 'Critical' }, { actorType: 'account', actorId: admin });
  assert.deepEqual(events.map(({ action }) => action), ['created', 'severity_changed', 'assigned']);
  assert.equal(Object.hasOwn(events[0].next, 'guestContact'), false);
  assert.equal(events[2].actorId, admin);
  assert.deepEqual(events[2].previous, { engineerId: null });
  assert.deepEqual(events[2].next, { engineerId: engineer });
  failWrite = true;
  await assert.rejects(repository.update({ reference }, { status: 'Investigating' }), { type: 'incident.unavailable' });
  assert.equal(row.status, 'Open');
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
