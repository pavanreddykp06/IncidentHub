import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { once } from 'node:events';
import test from 'node:test';
import { createApp } from '../src/app.js';
import { createAccessTokens, newRefreshToken, refreshDigest } from '../src/auth/tokens.js';
import { createUserManagementRepository } from '../src/models/user.js';

const admin = '1'.repeat(24);
const secondAdmin = '2'.repeat(24);
const engineer = '3'.repeat(24);
const inactiveEngineer = '4'.repeat(24);
const reporter = '5'.repeat(24);
const sessionId = 'a'.repeat(24);
const origin = 'https://frontend.example.test';
const config = { corsOrigins: [origin], auth: {
  accessSecret: randomBytes(32), accessIssuer: 'admin-test', accessAudience: 'incident-api',
  accessTtlSeconds: 600, refreshTtlSeconds: 3600,
} };

function repositoryFixture() {
  const accounts = new Map([
    [admin, { name: 'Admin One', role: 'Admin' }],
    [secondAdmin, { name: 'Admin Two', role: 'Admin' }],
    [engineer, { name: 'Engineer [first]', role: 'Engineer' }],
    [inactiveEngineer, { name: 'Engineer Two', role: 'Engineer', active: false }],
    [reporter, { name: 'Reporter', role: 'Reporter' }],
  ].map(([id, fields]) => [id, { _id: id, active: true, email: `${id[0]}@example.test`,
    passwordHash: 'private', recoveryChallenge: 'private', recoveryGrant: 'private', recoveryResendAt: 'private', ...fields }]));
  const calls = [];
  const matches = (user, filter) => Object.entries(filter).every(([key, value]) => {
    if (key === '$or') return value.some((alternative) => matches(user, alternative));
    if (value instanceof RegExp) return value.test(user[key]);
    if (value && typeof value === 'object' && '$exists' in value) return (key in user) === value.$exists;
    return user[key] === value;
  });
  const query = (execute) => {
    let skip = 0;
    let limit;
    return {
      select(fields) { calls.push(['projection', fields]); return this; },
      sort(sort) { assert.deepEqual(sort, { name: 1, _id: 1 }); return this; },
      session(session) { assert.equal(session, activeSession); return this; },
      skip(value) { skip = value; return this; },
      limit(value) { limit = value; return this; },
      lean() { return this; },
      async exec() {
        const data = execute();
        return Array.isArray(data) ? data.sort((a, b) => a.name.localeCompare(b.name)).slice(skip, limit && skip + limit) : data;
      },
    };
  };
  let queue = Promise.resolve();
  let activeSession;
  const transaction = (work) => {
    const result = queue.then(async () => {
      activeSession = {};
      try { return await work(activeSession); } finally { activeSession = undefined; }
    });
    queue = result.catch(() => {});
    return result;
  };
  const find = (filter) => [...accounts.values()].filter((account) => matches(account, filter));
  const repository = createUserManagementRepository({ transaction, model: {
    find: (filter) => query(() => find(filter)),
    countDocuments: (filter) => query(() => find(filter).length),
    findById: (id) => query(() => accounts.get(id)),
    updateOne(filter, update, options) {
      assert.equal(options.session, activeSession);
      assert.equal(options.timestamps, false);
      assert.deepEqual(update, { $inc: { managementRevision: 1 } });
      calls.push(['actor', filter]);
      return query(() => ({ matchedCount: find(filter).length }));
    },
    findOneAndUpdate(filter, update, options) {
      assert.equal(options.session, activeSession);
      assert.equal(options.returnDocument, 'after');
      calls.push(['target', filter, update]);
      return query(() => {
        const [target] = find(filter);
        if (!target) return null;
        Object.assign(target, update.$set);
        for (const [key, increment] of Object.entries(update.$inc ?? {})) target[key] = (target[key] ?? 0) + increment;
        for (const key of Object.keys(update.$unset ?? {})) delete target[key];
        return { ...target };
      });
    },
  } });
  return { accounts, repository, calls };
}

test('Admin routes protect accounts, project safe fields, and apply live permissions and session invalidation', async (t) => {
  const { accounts, repository, calls } = repositoryFixture();
  const refreshTokens = [newRefreshToken(), newRefreshToken()];
  const digests = new Set(refreshTokens.map(refreshDigest));
  const users = { findActiveById: async (id) => accounts.get(id)?.active ? accounts.get(id) : null };
  const sessions = {
    findLive: async (id) => id === sessionId ? { sessionGeneration: 0 } : null,
    findCurrent: async (digest) => digests.has(digest) ? { _id: sessionId, userId: engineer, sessionGeneration: 0 } : null,
    revoke: async (digest) => digests.delete(digest),
  };
  const app = createApp({ config, isDatabaseReady: () => true, authDependencies: { users, sessions, userManagement: repository } });
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise((resolve) => server.close(resolve)));
  const tokens = createAccessTokens(config.auth);
  const engineerToken = await tokens.sign(engineer, sessionId);
  async function request(id, route = '', method = 'GET', body, status = 200, extra = {}) {
    const headers = { ...extra };
    if (id) headers.Authorization = 'Bearer ' + (id === engineer ? engineerToken : await tokens.sign(id, sessionId));
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    const path = route.startsWith('/api/') ? route : '/api/admin/users' + route;
    const response = await fetch(`http://127.0.0.1:${server.address().port}${path}`, {
      method, headers, body: body === undefined ? undefined : JSON.stringify(body),
    });
    const payload = await response.json();
    assert.equal(response.status, status, JSON.stringify(payload));
    return payload;
  }

  await request(null, '', 'GET', undefined, 401);
  await request(reporter, '/engineers', 'GET', undefined, 403);
  await request(engineer, '/' + admin, 'PATCH', { active: false }, 403);
  const list = await request(admin, '?role=Engineer&active=true&search=%5Bfirst%5D&limit=1');
  assert.deepEqual(list, { items: [{ id: engineer, name: 'Engineer [first]', email: '3@example.test',
    role: 'Engineer', active: true }], page: 1, limit: 1, total: 1 });
  assert.equal((await request(admin, '?search=4%40example.test&active=false')).items[0].id, inactiveEngineer);
  assert.equal((await request(admin, '?page=2&limit=1')).items[0].id, secondAdmin);
  assert.deepEqual(await request(admin, '/engineers'), { items: [{ id: engineer, name: 'Engineer [first]' }] });
  await request(admin, '?active=1', 'GET', undefined, 400);
  await request(admin, '?limit=101', 'GET', undefined, 400);
  await request(admin, '/invalid', 'PATCH', { active: false }, 400);
  await request(admin, '/' + 'f'.repeat(24), 'PATCH', { active: false }, 404);
  for (const changes of [{ role: 'Owner' }, { active: 'false' }, { active: true, passwordHash: 'private' }, {}]) {
    await request(admin, '/' + engineer, 'PATCH', changes, 400);
  }
  await request(admin, '/' + admin, 'PATCH', { role: 'Reporter' }, 409);
  await request(admin, '/' + admin, 'PATCH', { active: false }, 409);

  await request(admin, '/' + engineer, 'PATCH', { role: 'Admin' });
  await request(engineer);
  await request(admin, '/' + engineer, 'PATCH', { role: 'Engineer' });
  await request(engineer, '', 'GET', undefined, 403);
  const disabled = await request(admin, '/' + engineer, 'PATCH', { active: false });
  assert.deepEqual(disabled, { id: engineer, name: 'Engineer [first]', email: '3@example.test', role: 'Engineer', active: false });
  assert.equal(accounts.get(engineer).sessionGeneration, 1);
  assert.equal(Object.hasOwn(accounts.get(engineer), 'recoveryChallenge'), false);
  assert.equal(Object.hasOwn(accounts.get(engineer), 'recoveryGrant'), false);
  assert.equal(Object.hasOwn(accounts.get(engineer), 'recoveryResendAt'), false);
  assert.deepEqual(await request(admin, '/engineers'), { items: [] });
  const refresh = (token) => request(null, '/api/auth/refresh', 'POST', undefined, 401,
    { Origin: origin, 'X-CSRF-Protection': '1', Cookie: 'incidenthub_refresh=' + token });
  await request(engineer, '/api/auth/me', 'GET', undefined, 401);
  await refresh(refreshTokens[0]);
  await request(admin, '/' + engineer, 'PATCH', { active: true });
  assert.equal(accounts.get(engineer).sessionGeneration, 1);
  await request(engineer, '/api/auth/me', 'GET', undefined, 401);
  await refresh(refreshTokens[1]);
  assert.equal(digests.size, 0);
  assert.ok(calls.some(([operation, projection]) => operation === 'projection' && projection === '_id name'));
});

test('competing removals guard both Admin accounts and a stale actor cannot write', async () => {
  const { accounts, repository, calls } = repositoryFixture();
  const outcomes = await Promise.allSettled([
    repository.updateManaged({ userId: admin, sessionGeneration: 0 }, secondAdmin, { role: 'Reporter' }),
    repository.updateManaged({ userId: secondAdmin, sessionGeneration: 0 }, admin, { active: false }),
  ]);
  assert.equal(outcomes[0].status, 'fulfilled');
  assert.equal(outcomes[1].reason.type, 'auth.permission.denied');
  assert.deepEqual([...accounts.values()].filter(({ role, active }) => role === 'Admin' && active).map(({ _id }) => _id), [admin]);
  assert.deepEqual(calls.filter(([operation]) => operation !== 'projection').map(([operation, filter]) => [operation, filter._id]),
    [['actor', admin], ['target', secondAdmin], ['actor', secondAdmin]]);
  accounts.get(admin).sessionGeneration = 1;
  await assert.rejects(repository.updateManaged({ userId: admin, sessionGeneration: 0 }, engineer, { active: false }),
    { type: 'auth.permission.denied' });
  assert.equal(accounts.get(engineer).active, true);
});
