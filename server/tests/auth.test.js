import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { once } from 'node:events';
import { createServer } from 'node:http';
import test from 'node:test';
import { createApp } from '../src/app.js';
import { newRefreshToken } from '../src/auth/tokens.js';
import { RefreshSession } from '../src/models/refresh-session.js';
import { User } from '../src/models/user.js';
import { startServer } from '../src/server.js';

const origin = 'https://frontend.example.test';
const auth = {
  accessSecret: randomBytes(32), accessIssuer: 'http-test', accessAudience: 'http-tests',
  accessTtlSeconds: 600, refreshTtlSeconds: 3600, cookieSameSite: 'lax', cookieSecure: false,
};
const config = { auth, corsOrigins: [origin], host: '127.0.0.1', port: 0, mongoUri: 'mongodb://127.0.0.1/unused' };
const userId = '123456789012345678901234';
const sessionId = 'abcdefabcdefabcdefabcdef';
const credentials = { email: ' REPORTER@example.com ', password: 'An exact test password!2' };

async function fixture(t, { limits, secure = false } = {}) {
  const state = { ready: true };
  const live = (now) => state.session && !state.session.revokedAt && state.session.expiresAt > now;
  const app = createApp({
    config: { ...config, auth: { ...auth, cookieSecure: secure, cookieSameSite: secure ? 'none' : 'lax' } },
    isDatabaseReady: () => state.ready,
    authDependencies: {
      limits,
      now: () => new Date('2030-01-01T12:00:00.000Z'),
      users: {
        async create(fields) {
          if (state.user) throw Object.assign(new Error('duplicate private email'), { code: 11000, keyPattern: { email: 1 } });
          state.user = { ...fields, _id: userId, active: true };
          return state.user;
        },
        async findForSignIn(email) {
          if (state.lookupError) throw state.lookupError;
          return email === state.user?.email ? state.user : null;
        },
        async findActiveById(id) { return id === userId && state.user?.active ? state.user : null; },
      },
      sessions: {
        async create(fields) {
          state.session = { ...fields, _id: sessionId, consumedDigests: [] };
          return state.session;
        },
        async findCurrent(digest, now) { return live(now) && state.session.currentDigest === digest ? state.session : null; },
        async findLive(id, subject, now) { return live(now) && id === sessionId && subject === userId ? state.session : null; },
        async rotate(id, digest, replacement, now) {
          if (!live(now) || id !== sessionId || state.session.currentDigest !== digest) return null;
          state.session.currentDigest = replacement;
          state.session.consumedDigests.push(digest);
          return state.session;
        },
        async revokeReplayOrExhausted(digest, now) {
          if (live(now) && state.session.consumedDigests.includes(digest)) state.session.revokedAt = now;
        },
        async revoke(digest, now) {
          if (live(now) && (state.session.currentDigest === digest || state.session.consumedDigests.includes(digest))) {
            state.session.revokedAt = now;
          }
        },
      },
    },
  });
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise((resolve) => server.close(resolve)));
  const request = (path, options) => fetch(`http://127.0.0.1:${server.address().port}/api/${path}`, options);
  const post = (route, body, headers) => request(`auth/${route}`, {
    method: 'POST', headers: { Origin: origin, 'X-CSRF-Protection': '1', 'Content-Type': 'application/json', ...headers },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return { state, request, post };
}

async function expectError(response, status, code) {
  assert.equal(response.status, status);
  assert.equal(response.headers.get('cache-control'), 'no-store');
  const payload = await response.json();
  assert.deepEqual(Object.keys(payload.error).sort(), ['code', 'message']);
  assert.equal(payload.error.code, code);
  return payload.error.message;
}

test('auth HTTP lifecycle registers, logs in, rotates and revokes the Bearer session', async (t) => {
  const { post, request, state } = await fixture(t);
  const registration = await post('register', { ...credentials, name: '  Test Reporter  ' });
  assert.equal(registration.status, 201);
  assert.equal(registration.headers.get('cache-control'), 'no-store');
  assert.equal(registration.headers.get('x-content-type-options'), 'nosniff');
  assert.equal(registration.headers.get('access-control-allow-credentials'), 'true');
  const profile = { id: userId, name: 'Test Reporter', email: 'reporter@example.com', role: 'Reporter' };
  assert.deepEqual(await registration.json(), { profile });
  const duplicate = await expectError(await post('register', { ...credentials, name: 'Test' }), 409, 'EMAIL_ALREADY_REGISTERED');
  assert.doesNotMatch(duplicate, /@|private/);

  const login = await post('login', credentials);
  assert.equal(login.status, 200);
  const { accessToken, ...body } = await login.json();
  assert.deepEqual(body, { profile });
  const cookie = login.headers.get('set-cookie');
  assert.match(cookie, /^incidenthub_refresh=[\w-]{43};/);
  assert.match(cookie, /Path=\/api\/auth;.*Expires=Tue, 01 Jan 2030 13:00:00 GMT;.*HttpOnly;.*SameSite=Lax/i);
  assert.doesNotMatch(cookie, /(?:Secure|Domain=)/i);
  const me = (token) => request('auth/me', { headers: { Authorization: `Bearer ${token}` } });
  assert.deepEqual(await (await me(accessToken)).json(), { profile });
  const refresh = await post('refresh', undefined, { Cookie: cookie.split(';')[0] });
  assert.equal(refresh.status, 200);
  const refreshedBody = await refresh.json();
  assert.deepEqual(Object.keys(refreshedBody), ['accessToken']);
  const rotated = refresh.headers.get('set-cookie').split(';')[0];
  assert.notEqual(rotated, cookie.split(';')[0]);
  const refreshedProfile = await me(refreshedBody.accessToken);
  assert.equal(refreshedProfile.status, 200);
  assert.deepEqual(await refreshedProfile.json(), { profile });

  const logout = await post('logout', undefined, { Cookie: rotated });
  assert.equal(logout.status, 204);
  assert.match(logout.headers.get('set-cookie'), /^incidenthub_refresh=; Path=\/api\/auth;.*Expires=Thu, 01 Jan 1970.*HttpOnly;.*SameSite=Lax/i);
  assert.equal(await logout.text(), '');
  assert.ok(state.session.revokedAt);
  await expectError(await me(refreshedBody.accessToken), 401, 'INVALID_SESSION');
  await expectError(await post('refresh', undefined, { Cookie: rotated }), 401, 'INVALID_SESSION');
  assert.equal((await post('logout')).status, 204);
  assert.equal((await post('logout', undefined, { Cookie: `incidenthub_refresh=${newRefreshToken()}` })).status, 204);
});

test('production-style credential cookies are Secure and clear with the same scope', async (t) => {
  const { post } = await fixture(t, { secure: true });
  const registration = await post('register', { ...credentials, name: 'Test' });
  assert.equal(registration.status, 201);
  await registration.text();
  const login = await post('login', credentials);
  assert.equal(login.status, 200);
  await login.text();
  const cookie = login.headers.get('set-cookie');
  assert.match(cookie, /HttpOnly; Secure; SameSite=None/i);
  const logout = await post('logout', undefined, { Cookie: cookie.split(';')[0] });
  assert.equal(logout.status, 204);
  assert.match(logout.headers.get('set-cookie'), /Path=\/api\/auth;.*HttpOnly; Secure; SameSite=None/i);
});

test('HTTP replay revokes a rotated session and deactivation blocks a later sign-in session', async (t) => {
  const { request, post, state } = await fixture(t);
  const registration = await post('register', { ...credentials, name: 'Test' });
  assert.equal(registration.status, 201);
  await registration.text();
  const signIn = async () => {
    const response = await post('login', credentials);
    assert.equal(response.status, 200);
    return { access: (await response.json()).accessToken, cookie: response.headers.get('set-cookie').split(';')[0] };
  };
  const me = (access) => request('auth/me', { headers: { Authorization: `Bearer ${access}` } });
  const first = await signIn();
  const rotated = await post('refresh', undefined, { Cookie: first.cookie });
  assert.equal(rotated.status, 200);
  const rotatedAccess = (await rotated.json()).accessToken;
  const rotatedCookie = rotated.headers.get('set-cookie').split(';')[0];
  await expectError(await post('refresh', undefined, { Cookie: first.cookie }), 401, 'INVALID_SESSION');
  await expectError(await me(rotatedAccess), 401, 'INVALID_SESSION');
  await expectError(await post('refresh', undefined, { Cookie: rotatedCookie }), 401, 'INVALID_SESSION');

  const next = await signIn();
  state.user.role = 'Engineer';
  const current = await me(next.access);
  assert.equal((await current.json()).profile.role, 'Engineer');
  state.user.active = false;
  await expectError(await me(next.access), 401, 'INVALID_SESSION');
  await expectError(await post('refresh', undefined, { Cookie: next.cookie }), 401, 'INVALID_SESSION');
  await expectError(await post('login', credentials), 401, 'INVALID_CREDENTIALS');
});

test('auth CORS and CSRF enforce exact origins while health remains non-credentialed', async (t) => {
  const { request, post } = await fixture(t);
  const preflight = (headers) => request('auth/login', { method: 'OPTIONS', headers: {
    Origin: origin, 'Access-Control-Request-Method': 'POST',
    'Access-Control-Request-Headers': 'Content-Type, X-CSRF-Protection', ...headers,
  } });
  const allowed = await preflight();
  assert.equal(allowed.status, 204);
  assert.equal(allowed.headers.get('access-control-allow-origin'), origin);
  assert.equal(allowed.headers.get('access-control-allow-credentials'), 'true');
  assert.match(allowed.headers.get('vary'), /\bOrigin\b/i);
  assert.equal(allowed.headers.get('access-control-allow-methods'), 'GET,POST');
  for (const headers of [{ Origin: 'null' }, { Origin: `${origin}.invalid` },
    { 'Access-Control-Request-Method': 'PUT' }, { 'Access-Control-Request-Headers': 'X-Unapproved' }]) {
    const denied = await preflight(headers);
    assert.equal(denied.headers.get('access-control-allow-origin'), null);
    await expectError(denied, 403, 'ORIGIN_DENIED');
  }
  for (const route of ['register', 'login', 'refresh', 'logout']) {
    await expectError(await post(route, undefined, { Origin: 'null' }), 403, 'ORIGIN_DENIED');
    await expectError(await post(route, undefined, { 'X-CSRF-Protection': '0' }), 403, 'CSRF_DENIED');
    await expectError(await request(`auth/${route}`, { method: 'POST', headers: { 'X-CSRF-Protection': '1' } }), 403, 'ORIGIN_DENIED');
  }
  const health = await request('health', { headers: { Origin: origin } });
  assert.equal(health.status, 200);
  assert.equal(health.headers.get('access-control-allow-origin'), origin);
  assert.equal(health.headers.get('access-control-allow-credentials'), null);
  await health.text();
});

test('auth rejects invalid media, input and unavailable persistence with sanitized errors', async (t) => {
  const { post, request, state } = await fixture(t);
  await expectError(await post('register', {}, { 'Content-Type': 'text/plain' }), 415, 'UNSUPPORTED_MEDIA_TYPE');
  await expectError(await post('login', {}, { 'Content-Type': 'application/json; charset=latin1' }), 415, 'UNSUPPORTED_MEDIA_TYPE');
  await expectError(await request('auth/login', { method: 'POST', headers: {
    Origin: origin, 'X-CSRF-Protection': '1', 'Content-Type': 'application/json',
  }, body: '{' }), 400, 'INVALID_JSON');
  await expectError(await post('register', { ...credentials, role: 'Admin', name: 'Test' }), 400, 'INVALID_INPUT');
  await expectError(await post('register', { name: 'x'.repeat(102_400) }), 413, 'PAYLOAD_TOO_LARGE');
  assert.equal(state.user, undefined);
  await expectError(await request('auth/me'), 401, 'INVALID_SESSION');
  await expectError(await post('login', credentials), 401, 'INVALID_CREDENTIALS');
  state.lookupError = new Error('private persistence detail');
  const message = await expectError(await post('login', credentials), 500, 'INTERNAL_ERROR');
  assert.doesNotMatch(message, /private/);
  state.ready = false;
  await expectError(await post('login', credentials), 503, 'AUTH_UNAVAILABLE');
});

test('auth limits normalized email plus IP separately from the per-IP limit', async (t) => {
  const { post } = await fixture(t, { limits: { perLogin: 1, perIp: 3 } });
  await expectError(await post('login', credentials), 401, 'INVALID_CREDENTIALS');
  const limited = await post('login', { ...credentials, email: 'reporter@example.com' });
  assert.ok(limited.headers.get('retry-after'));
  await expectError(limited, 429, 'RATE_LIMIT_EXCEEDED');
  await expectError(await post('login', { ...credentials, email: 'other@example.com' }), 401, 'INVALID_CREDENTIALS');
  await expectError(await post('logout'), 429, 'RATE_LIMIT_EXCEEDED');
});

test('auth startup awaits explicit index creation for both models before opening HTTP', async (t) => {
  const events = [];
  const userIndexStarted = Promise.withResolvers();
  const userIndexGate = Promise.withResolvers();
  const sessionIndexStarted = Promise.withResolvers();
  const sessionIndexGate = Promise.withResolvers();
  t.mock.method(User, 'createIndexes', () => {
    events.push('user indexes');
    userIndexStarted.resolve();
    return userIndexGate.promise;
  });
  t.mock.method(RefreshSession, 'createIndexes', () => {
    events.push('session indexes');
    sessionIndexStarted.resolve();
    return sessionIndexGate.promise;
  });
  const starting = startServer(config, {
    connect: () => events.push('connected'), disconnect: () => events.push('disconnected'), readiness: () => true,
    createIncidentIndexes: async () => {},
    makeServer: (app) => { events.push('HTTP server'); return createServer(app); },
  });
  await Promise.race([userIndexStarted.promise, starting]);
  assert.deepEqual(events, ['connected', 'user indexes']);
  userIndexGate.resolve();
  await Promise.race([sessionIndexStarted.promise, starting]);
  assert.deepEqual(events, ['connected', 'user indexes', 'session indexes']);
  sessionIndexGate.resolve();
  const running = await starting;
  t.after(() => running.close());
  assert.equal(events.at(-1), 'HTTP server');
  assert.ok(running.server.listening);
  assert.equal(running.server.address().address, '127.0.0.1');
});

test('auth index failure disconnects without creating the HTTP server', async (t) => {
  const failure = new Error('index failure');
  const events = [];
  t.mock.method(User, 'createIndexes', async () => { events.push('user indexes'); });
  t.mock.method(RefreshSession, 'createIndexes', async () => { throw failure; });
  await assert.rejects(startServer(config, {
    connect: () => events.push('connected'), disconnect: () => events.push('disconnected'),
    makeServer: () => assert.fail('HTTP started with missing authentication indexes'),
  }), failure);
  assert.deepEqual(events, ['connected', 'user indexes', 'disconnected']);
});
