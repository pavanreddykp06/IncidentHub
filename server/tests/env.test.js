import assert from 'node:assert/strict';
import test from 'node:test';
import { parseEnv } from '../src/config/env.js';

const mongoUri = 'mongodb://localhost:27017/incidenthub';

test('parses a production environment and normalizes the origin list', () => {
  const srvUri = 'mongodb+srv://user:placeholder@cluster.example.com/incidenthub';
  assert.deepEqual(parseEnv({
    NODE_ENV: 'production',
    PORT: '65535',
    MONGODB_URI: srvUri,
    CORS_ORIGINS: 'https://EXAMPLE.com:443, http://localhost:5173, https://example.com',
  }), {
    nodeEnv: 'production',
    port: 65535,
    mongoUri: srvUri,
    corsOrigins: ['https://example.com', 'http://localhost:5173'],
  });
});

test('defaults to development, port 5000, and an empty CORS allowlist', () => {
  assert.deepEqual(parseEnv({ MONGODB_URI: mongoUri }), {
    nodeEnv: 'development', port: 5000, mongoUri, corsOrigins: [],
  });
});

test('rejects missing and invalid MongoDB URIs with a fixed message', () => {
  for (const value of [undefined, '', 'https://localhost', 'mongodb://',
    'mongodb://user:placeholder@localhost:invalid']) {
    assert.throws(() => parseEnv({ MONGODB_URI: value }), {
      message: 'MONGODB_URI must be a valid mongodb:// or mongodb+srv:// URI.',
    });
  }
});

test('validates the port and NODE_ENV', () => {
  assert.equal(parseEnv({ MONGODB_URI: mongoUri, PORT: '1' }).port, 1);
  for (const value of ['', '0', '65536', '1.5', '1e3', '0x50', ' 50']) {
    assert.throws(() => parseEnv({ MONGODB_URI: mongoUri, PORT: value }), /PORT must/);
  }
  assert.throws(() => parseEnv({ MONGODB_URI: mongoUri, NODE_ENV: 'staging' }), /NODE_ENV must/);
});

test('rejects wildcard origins, credentials, paths, queries, and fragments', () => {
  for (const value of ['*', 'https://*.example.com', 'https://user:placeholder@example.com',
    'https://example.com/', 'https://example.com/path', 'https://example.com?',
    'https://example.com#', 'https://example.com,', 'ftp://example.com', 'null']) {
    assert.throws(() => parseEnv({ MONGODB_URI: mongoUri, CORS_ORIGINS: value }), {
      message: 'CORS_ORIGINS must contain comma-separated HTTP or HTTPS origins.',
    });
  }
});
