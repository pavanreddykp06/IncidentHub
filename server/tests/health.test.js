import assert from 'node:assert/strict';
import { once } from 'node:events';
import test from 'node:test';
import { createApp } from '../src/app.js';

const allowedOrigin = 'http://localhost:5173';

async function startApp(t, isDatabaseReady = () => true) {
  const app = createApp({ config: { corsOrigins: [allowedOrigin] }, isDatabaseReady });
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise((resolve) => server.close(resolve)));
  const base = `http://127.0.0.1:${server.address().port}`;
  return (path = '/api/health', options) => fetch(`${base}${path}`, options);
}

test('reports readiness changes without caching or requiring an Origin header', async (t) => {
  let ready = true;
  const request = await startApp(t, () => ready);
  const connected = await request();
  assert.equal(connected.status, 200);
  assert.equal(connected.headers.get('cache-control'), 'no-store');
  assert.equal(connected.headers.get('access-control-allow-origin'), null);
  assert.deepEqual(await connected.json(), { status: 'ok' });

  ready = false;
  const disconnected = await request();
  assert.equal(disconnected.status, 503);
  assert.equal(disconnected.headers.get('cache-control'), 'no-store');
  assert.deepEqual(await disconnected.json(), { status: 'unavailable' });
});

test('allows configured origins and their preflights without credentials', async (t) => {
  const request = await startApp(t);
  const headers = { Origin: allowedOrigin };
  const response = await request('/api/health', { headers });
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('access-control-allow-origin'), allowedOrigin);
  assert.equal(response.headers.get('access-control-allow-credentials'), null);
  await response.text();

  const preflight = await request('/api/health', {
    method: 'OPTIONS',
    headers: { ...headers, 'Access-Control-Request-Method': 'GET' },
  });
  assert.equal(preflight.status, 204);
  assert.equal(preflight.headers.get('access-control-allow-origin'), allowedOrigin);
  assert.equal(preflight.headers.get('access-control-allow-credentials'), null);
  assert.match(preflight.headers.get('access-control-allow-methods'), /\bGET\b/);
});

test('rejects disallowed origins on normal and preflight requests', async (t) => {
  const request = await startApp(t);
  for (const method of ['GET', 'OPTIONS']) {
    const response = await request('/api/health', {
      method,
      headers: { Origin: 'https://unlisted.example', 'Access-Control-Request-Method': 'GET' },
    });
    assert.equal(response.status, 403);
    assert.equal(response.headers.get('access-control-allow-origin'), null);
    assert.deepEqual(await response.json(), {
      error: { code: 'ORIGIN_DENIED', message: 'Request origin is not allowed.' },
    });
  }
});

test('uses consistent JSON errors for unknown routes, malformed JSON, and oversized bodies', async (t) => {
  const request = await startApp(t);
  const cases = [
    [undefined, 404, 'NOT_FOUND', 'Route not found.'],
    ['{', 400, 'INVALID_JSON', 'Request body contains invalid JSON.'],
    [JSON.stringify({ data: 'x'.repeat(102_400) }), 413, 'PAYLOAD_TOO_LARGE', 'Request body is too large.'],
  ];
  for (const [body, status, code, message] of cases) {
    const response = await request('/api/missing', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body,
    });
    assert.equal(response.status, status);
    assert.deepEqual(await response.json(), { error: { code, message } });
  }
});

test('returns a sanitized 500 when readiness throws', async (t) => {
  const request = await startApp(t, () => {
    throw new Error('Internal database diagnostic');
  });
  const response = await request();
  assert.equal(response.status, 500);
  assert.deepEqual(await response.json(), {
    error: { code: 'INTERNAL_ERROR', message: 'An unexpected error occurred.' },
  });
});
