import assert from 'node:assert/strict';
import { createHash, randomBytes } from 'node:crypto';
import { once } from 'node:events';
import test from 'node:test';
import { createApp } from '../src/app.js';

const origin = 'https://frontend.example.test';
const config = { corsOrigins: [origin], auth: {
  accessSecret: randomBytes(32), accessIssuer: 'guest-test', accessAudience: 'guest-api',
  accessTtlSeconds: 600, refreshTtlSeconds: 3600,
} };
const report = { name: ' Guest ', email: ' GUEST@example.test ', title: 'Printer offline',
  description: 'Private report details', category: ' HARDWARE ' };

async function fixture(t) {
  const rows = [];
  let serial = 0;
  const incidents = {
    async create(data) {
      const row = { createdAt: new Date(0), updatedAt: new Date(0), archivedAt: null, ...data };
      rows.push(row);
      return row;
    },
    async findOne(filter) {
      assert.deepEqual(filter.guestContact, { $ne: null });
      assert.equal(filter.reporterId, null);
      return rows.find((row) => row.guestContact && !row.reporterId && row.reference === filter.reference &&
        row.trackingDigest === filter.trackingDigest && row.archivedAt === filter.archivedAt);
    },
  };
  const app = createApp({ config, isDatabaseReady: () => true,
    incidentDependencies: { incidents, generateReference: () => 'INC-' + String(++serial).padStart(16, '0') } });
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise((resolve) => server.close(resolve)));
  const post = async (path, body, status, mediaType = 'application/json') => {
    const response = await fetch('http://127.0.0.1:' + server.address().port + '/api/public/incidents' + path, {
      method: 'POST', headers: { Origin: origin, 'Content-Type': mediaType },
      body: typeof body === 'string' ? body : JSON.stringify(body),
    });
    const data = await response.json();
    assert.equal(response.status, status, JSON.stringify(data));
    assert.equal(response.headers.get('cache-control'), 'no-store');
    assert.equal(response.headers.get('access-control-allow-origin'), origin);
    return data;
  };
  return { post, rows };
}

test('guest submission discloses the token once and tracking requires the matching active pair', async (t) => {
  const { post, rows } = await fixture(t);
  await post('', { ...report, status: 'Resolved' }, 400);
  await post('', { ...report, email: 'bad address' }, 400);
  await post('', report, 415, 'text/plain');
  const first = await post('', report, 201);
  const second = await post('', report, 201);
  assert.deepEqual(Object.keys(first).sort(), ['reference', 'trackingToken']);
  assert.equal(Buffer.from(first.trackingToken, 'base64url').length, 32);
  assert.equal(rows[0].trackingDigest, createHash('sha256').update(Buffer.from(first.trackingToken, 'base64url')).digest('hex'));
  assert.equal(JSON.stringify(rows).includes(first.trackingToken), false);
  assert.deepEqual(rows[0].guestContact, { name: 'Guest', email: 'guest@example.test' });
  const tracked = await post('/track', first, 200);
  assert.deepEqual(tracked, { title: report.title, category: 'hardware', status: 'Open',
    createdAt: new Date(0).toISOString(), updatedAt: new Date(0).toISOString() });
  await post(`/${first.reference}/comments`, { content: 'Guest comment' }, 404);
  await post('/track', { reference: first.reference }, 400);
  await post('/track?' + new URLSearchParams(first), {}, 400);
  const wrong = await post('/track', { ...first, trackingToken: randomBytes(32).toString('base64url') }, 404);
  assert.deepEqual(await post('/track', { ...first, trackingToken: second.trackingToken }, 404), wrong);
  assert.deepEqual(await post('/track', { ...first, reference: 'INC-ABCDEF1234567890' }, 404), wrong);
  rows[0].archivedAt = new Date();
  assert.deepEqual(await post('/track', first, 404), wrong);
});

test('guest routes enforce separate per-IP quotas before JSON parsing', async (t) => {
  const { post, rows } = await fixture(t);
  for (let i = 0; i < 10; i++) await post('', '{', 400);
  assert.equal((await post('', '{', 429)).error.code, 'RATE_LIMIT_EXCEEDED');
  for (let i = 0; i < 30; i++) await post('/track', '{', 400);
  assert.equal((await post('/track', '{', 429)).error.code, 'RATE_LIMIT_EXCEEDED');
  assert.equal(rows.length, 0);
});
