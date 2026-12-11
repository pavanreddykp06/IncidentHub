import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import test from 'node:test';
import { parseAuthEnv } from '../src/config/env.js';

const secret = randomBytes(32);
const env = {
  MONGODB_URI: 'mongodb://localhost:27017/incidenthub_test',
  JWT_ACCESS_SECRET: secret.toString('base64url'),
  JWT_ACCESS_ISSUER: 'incidenthub-test',
  JWT_ACCESS_AUDIENCE: 'incidenthub-test-api',
};

test('parses the signing key and defaults the auth lifetimes and cookie policy', () => {
  assert.deepEqual(parseAuthEnv(env), {
    accessSecret: secret,
    accessIssuer: env.JWT_ACCESS_ISSUER,
    accessAudience: env.JWT_ACCESS_AUDIENCE,
    accessTtlSeconds: 600,
    refreshTtlSeconds: 604800,
    cookieSameSite: 'lax',
    cookieSecure: false,
  });
});

test('rejects missing, short, padded and placeholder signing keys with the same error', () => {
  const values = [undefined, '', secret.subarray(0, 31).toString('base64url'),
    `${env.JWT_ACCESS_SECRET}=`, Buffer.alloc(32).toString('base64url'),
    Buffer.from('change-me-to-a-real-signing-secret').toString('base64url')];
  for (const value of values) {
    assert.throws(() => parseAuthEnv({ ...env, JWT_ACCESS_SECRET: value }), {
      message: 'JWT_ACCESS_SECRET must be a canonical base64url signing key of at least 32 bytes and cannot be a placeholder.',
    });
  }
});

test('requires bounded JWT issuer and audience strings', () => {
  for (const name of ['JWT_ACCESS_ISSUER', 'JWT_ACCESS_AUDIENCE']) {
    for (const value of [undefined, '  ', 'a'.repeat(256)]) {
      assert.throws(() => parseAuthEnv({ ...env, [name]: value }), new RegExp(`^Error: ${name} must`));
    }
  }
});

test('enforces inclusive integer lifetime bounds', () => {
  for (const [name, property, min, max] of [
    ['JWT_ACCESS_TTL_SECONDS', 'accessTtlSeconds', 60, 900],
    ['REFRESH_SESSION_TTL_SECONDS', 'refreshTtlSeconds', 3600, 2592000],
  ]) {
    for (const value of [min, max]) {
      assert.equal(parseAuthEnv({ ...env, [name]: String(value) })[property], value);
    }
    for (const value of [String(min - 1), String(max + 1), '600.5', '1e3', '']) {
      assert.throws(() => parseAuthEnv({ ...env, [name]: value }), new RegExp(`^Error: ${name} must`));
    }
  }
});

test('requires production Secure cookies for SameSite=None and HTTPS production origins', () => {
  const production = { ...env, NODE_ENV: 'production', AUTH_COOKIE_SAME_SITE: 'none' };
  assert.throws(() => parseAuthEnv({ ...env, AUTH_COOKIE_SAME_SITE: 'none' }), /AUTH_COOKIE_SAME_SITE must/);
  assert.throws(() => parseAuthEnv({ ...env, AUTH_COOKIE_SAME_SITE: 'invalid' }), /AUTH_COOKIE_SAME_SITE must/);
  assert.throws(() => parseAuthEnv({ ...production, CORS_ORIGINS: 'http://example.test' }), /CORS_ORIGINS must use HTTPS/);
  const config = parseAuthEnv({ ...production, CORS_ORIGINS: 'https://example.test' });
  assert.equal(config.cookieSecure, true);
  assert.equal(config.cookieSameSite, 'none');
});
