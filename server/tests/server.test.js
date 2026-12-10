import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createServer } from 'node:http';
import test from 'node:test';
import { startServer } from '../src/server.js';

const config = { mongoUri: 'mongodb://localhost:27017/incidenthub', port: 0, corsOrigins: [] };

test('waits for the database before listening and closes HTTP before disconnecting', async (t) => {
  const { promise, resolve } = Promise.withResolvers();
  const events = [];
  let server;
  const startup = startServer(config, {
    connect(uri) {
      assert.equal(uri, config.mongoUri);
      events.push('connect');
      return promise;
    },
    makeServer(handler) {
      events.push('create HTTP server');
      server = createServer(handler);
      return server;
    },
    disconnect() {
      assert.equal(server.listening, false);
      events.push('disconnect');
    },
    readiness: () => true,
  });
  assert.deepEqual(events, ['connect']);
  resolve();
  const running = await startup;
  t.after(() => running.close());
  assert.deepEqual(events, ['connect', 'create HTTP server']);
  assert.ok(running.server.listening);
  await Promise.all([running.close(), running.close()]);
  assert.deepEqual(events, ['connect', 'create HTTP server', 'disconnect']);
});

test('cleans up the database when opening the HTTP port fails', async (t) => {
  const occupied = createServer().listen(0);
  await once(occupied, 'listening');
  t.after(() => new Promise((resolve) => occupied.close(resolve)));

  const events = [];
  await assert.rejects(startServer({ ...config, port: occupied.address().port }, {
    connect: () => events.push('connect'),
    disconnect: () => events.push('disconnect'),
  }), { code: 'EADDRINUSE' });
  assert.deepEqual(events, ['connect', 'disconnect']);
});

test('cleans up a failed database connection without attempting to listen', async () => {
  const failure = new Error('Database unavailable');
  let cleanedUp = false;
  await assert.rejects(startServer(config, {
    connect: () => Promise.reject(failure),
    disconnect: () => { cleanedUp = true; },
    makeServer: () => assert.fail('HTTP server created after database connection failed'),
  }), failure);
  assert.equal(cleanedUp, true);
});
