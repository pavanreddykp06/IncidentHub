import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { once } from 'node:events';
import { setImmediate } from 'node:timers/promises';
import test from 'node:test';
import { createApp } from '../src/app.js';
import { hashPassword } from '../src/auth/passwords.js';
import { createRecoveryEmail, newOtp } from '../src/auth/recovery-email.js';
import { User, userRepository } from '../src/models/user.js';

const origin = 'https://frontend.example.test';
const email = 'reporter@example.test';
const userId = '123456789012345678901234';
const otp = '012345';
const oldPassword = 'the old password';
const password = 'A new private password!2';
const result = (modifiedCount) => ({ modifiedCount });

async function fixture(t, { enabled = true } = {}) {
  let time = Date.UTC(2030, 0, 1);
  const state = {
    active: true, ready: true, deliveries: [], sessions: new Map(),
    passwordHash: await hashPassword(oldPassword),
  };
  const account = () => ({
    _id: userId, email, name: 'Reporter', role: 'Reporter', active: state.active,
    passwordHash: state.passwordHash, sessionGeneration: state.sessionGeneration,
  });
  const validChallenge = (id, challengeId, now) => state.active && id === userId &&
    state.challenge?.id === challengeId && state.challenge.expiresAt > now && state.challenge.attemptsRemaining > 0;
  const validGrant = (id, digest, now) => state.active && id === userId &&
    state.grant?.digest === digest && state.grant.expiresAt > now;
  const users = {
    async findRecoveryAccount(address) {
      if (state.active && address === email) return { _id: userId, email, recoveryChallenge: state.challenge };
      return null;
    },
    async reserveRecoveryChallenge(id, challenge, resendAt, now) {
      if (!state.active || id !== userId || state.resendAt > now) return result(0);
      Object.assign(state, { challenge, resendAt });
      return result(1);
    },
    async consumeRecoveryAttempt(id, challengeId, digest, now) {
      if (!validChallenge(id, challengeId, now) || state.challenge.digest === digest) return result(0);
      state.challenge.attemptsRemaining -= 1;
      return result(1);
    },
    async exchangeRecoveryChallenge(id, challengeId, digest, grant, now) {
      if (!validChallenge(id, challengeId, now) || state.challenge.digest !== digest) return result(0);
      state.grant = grant;
      delete state.challenge;
      return result(1);
    },
    async findRecoveryGrant(id, digest, now) { return validGrant(id, digest, now); },
    async resetPassword(id, digest, hash, now) {
      if (!validGrant(id, digest, now)) return result(0);
      state.passwordHash = hash;
      state.sessionGeneration = (state.sessionGeneration ?? 0) + 1;
      delete state.grant;
      delete state.challenge;
      delete state.resendAt;
      return result(1);
    },
    async findForSignIn(address) { return address === email ? account() : null; },
    async findActiveById(id) { return id === userId && state.active ? account() : null; },
  };
  const live = (session, now) => session && !session.revokedAt && session.expiresAt > now;
  const sessions = {
    async create(fields) {
      const id = randomBytes(12).toString('hex');
      const session = { ...fields, _id: id, consumedDigests: [] };
      state.sessions.set(id, session);
      return session;
    },
    async findCurrent(digest, now) {
      return [...state.sessions.values()].find((session) => live(session, now) && session.currentDigest === digest);
    },
    async findLive(id, subject, now) {
      const session = state.sessions.get(id);
      return live(session, now) && session.userId === subject ? session : null;
    },
    async rotate(id, digest, nextDigest, now) {
      const session = await this.findLive(id, userId, now);
      if (!session || session.currentDigest !== digest) return null;
      session.consumedDigests.push(digest);
      session.currentDigest = nextDigest;
      return session;
    },
    async revoke(digest, now) {
      for (const session of state.sessions.values()) {
        if (live(session, now) && (session.currentDigest === digest || session.consumedDigests.includes(digest))) {
          session.revokedAt = now;
        }
      }
    },
    async revokeReplayOrExhausted(digest, now) {
      const replay = [...state.sessions.values()].some((session) => session.consumedDigests.includes(digest));
      if (replay) await this.revoke(digest, now);
    },
  };
  const app = createApp({
    config: { corsOrigins: [origin], auth: {
      accessSecret: randomBytes(32), accessIssuer: 'recovery-test', accessAudience: 'recovery-api',
      accessTtlSeconds: 600, refreshTtlSeconds: 3600, cookieSameSite: 'lax', cookieSecure: false,
      recovery: enabled ? { secret: randomBytes(32) } : undefined,
    } },
    isDatabaseReady: () => state.ready,
    authDependencies: {
      users, sessions, now: () => new Date(time), generateOtp: () => otp,
      async sendEmail(to, code) {
        state.deliveries.push({ to, code });
        await state.deliveryGate;
        if (state.failDelivery) throw new Error('private SMTP details');
      },
    },
  });
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise((resolve) => server.close(resolve)));
  const request = (path, options) => fetch(`http://127.0.0.1:${server.address().port}/api/auth/${path}`, options);
  const post = (route, body, headers) => request(route, {
    method: 'POST', headers: { Origin: origin, 'X-CSRF-Protection': '1', 'Content-Type': 'application/json', ...headers },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const forgot = (address = email) => post('forgot-password', { email: address });
  const verify = (code = otp) => post('verify-otp', { email, otp: code });
  const reset = (resetToken, newPassword = password) => post('reset-password', { resetToken, password: newPassword });
  const login = (candidate = oldPassword) => post('login', { email, password: candidate });
  const me = (token) => request('me', { headers: { Authorization: `Bearer ${token}` } });
  const refresh = (cookie) => post('refresh', undefined, { Cookie: cookie });
  return { state, users, sessions, post, forgot, verify, reset, login, me, refresh,
    advance(seconds) { time += seconds * 1_000; } };
}

async function accepted(response) {
  assert.equal(response.status, 202);
  assert.equal(response.headers.get('cache-control'), 'no-store');
  assert.equal(response.headers.get('x-content-type-options'), 'nosniff');
  const body = await response.json();
  await setImmediate();
  return body;
}

async function error(response, status, code) {
  assert.equal(response.status, status);
  assert.equal((await response.json()).error.code, code);
}

async function token(response) {
  assert.equal(response.status, 200);
  return (await response.json()).resetToken;
}

async function session(response) {
  assert.equal(response.status, 200);
  return { accessToken: (await response.json()).accessToken, cookie: response.headers.get('set-cookie').split(';')[0] };
}

test('recovery is single-use and invalidates all prior access and refresh sessions', async (t) => {
  const f = await fixture(t);
  const first = await session(await f.login());
  const second = await session(await f.login());
  await accepted(await f.forgot(' REPORTER@example.test '));
  assert.deepEqual(f.state.deliveries, [{ to: email, code: otp }]);
  assert.match(f.state.challenge.digest, /^[a-f0-9]{64}$/);
  assert.equal(f.state.challenge.otp, undefined);

  const verified = await Promise.all([f.verify(), f.verify()]);
  assert.deepEqual(verified.map(({ status }) => status).sort(), [200, 401]);
  const resetToken = await token(verified.find(({ status }) => status === 200));
  const [selector, secret] = resetToken.split('.');
  assert.equal(selector, userId);
  assert.equal(Buffer.from(secret, 'base64url').length, 32);
  assert.deepEqual(Object.keys(f.state.grant).sort(), ['digest', 'expiresAt']);
  assert.match(f.state.grant.digest, /^[a-f0-9]{64}$/);
  const grant = f.state.grant;
  await error(await f.reset(resetToken, oldPassword), 400, 'INVALID_INPUT');
  assert.equal(f.state.grant, grant);
  f.advance(60);
  await accepted(await f.forgot());
  assert.equal(f.state.grant, grant);

  const resets = await Promise.all([f.reset(resetToken), f.reset(resetToken)]);
  assert.deepEqual(resets.map(({ status }) => status).sort(), [204, 401]);
  assert.match(resets.find(({ status }) => status === 204).headers.get('set-cookie'), /^incidenthub_refresh=;/);
  assert.equal(f.state.sessionGeneration, 1);
  assert.equal(f.state.challenge, undefined);
  assert.equal(f.state.grant, undefined);
  assert.equal(f.state.resendAt, undefined);
  for (const { accessToken, cookie } of [first, second]) {
    await error(await f.me(accessToken), 401, 'INVALID_SESSION');
    await error(await f.refresh(cookie), 401, 'INVALID_SESSION');
  }
  await error(await f.reset(resetToken), 401, 'INVALID_RECOVERY');
  await error(await f.login(), 401, 'INVALID_CREDENTIALS');
  const updated = await session(await f.login(password));
  assert.equal((await f.me(updated.accessToken)).status, 200);
  assert.equal((await f.refresh(updated.cookie)).status, 200);
});

test('forgot responses match for unknown, inactive, cooldown, failed SMTP and full delivery capacity', async (t) => {
  const f = await fixture(t);
  const expected = await accepted(await f.forgot('unknown@example.test'));
  f.state.active = false;
  assert.deepEqual(await accepted(await f.forgot()), expected);
  assert.equal(f.state.deliveries.length, 0);
  f.state.active = true;
  f.state.failDelivery = true;
  assert.deepEqual(await accepted(await f.forgot()), expected);
  f.advance(59);
  assert.deepEqual(await accepted(await f.forgot()), expected);
  assert.equal(f.state.deliveries.length, 1);
  f.advance(1);
  assert.deepEqual(await accepted(await f.forgot()), expected);
  assert.equal(f.state.deliveries.length, 2);

  const full = await fixture(t);
  const pending = Promise.withResolvers();
  t.after(pending.resolve);
  full.state.deliveryGate = pending.promise;
  for (let index = 0; index < 4; index += 1) {
    await accepted(await full.forgot());
    full.advance(60);
  }
  assert.deepEqual(await accepted(await full.forgot()), expected);
  assert.equal(full.state.deliveries.length, 4);
  pending.resolve();
});

test('OTP expiry and attempt budget are enforced and expired or malformed grants fail uniformly', async (t) => {
  const f = await fixture(t);
  await accepted(await f.forgot());
  for (let index = 0; index < 5; index += 1) {
    await error(await f.verify('999999'), 401, 'INVALID_RECOVERY');
  }
  assert.equal(f.state.challenge.attemptsRemaining, 0);
  await error(await f.verify(), 401, 'INVALID_RECOVERY');
  f.advance(60);
  await accepted(await f.forgot());
  f.advance(300);
  await error(await f.verify(), 401, 'INVALID_RECOVERY');
  await accepted(await f.forgot());
  const resetToken = await token(await f.verify());
  await error(await f.reset('invalid'), 401, 'INVALID_RECOVERY');
  f.advance(300);
  await error(await f.reset(resetToken), 401, 'INVALID_RECOVERY');
});

test('recovery retains request security and applies independent route limits', async (t) => {
  const f = await fixture(t);
  await error(await f.post('forgot-password', { email }, { Origin: 'https://other.example.test' }), 403, 'ORIGIN_DENIED');
  await error(await f.post('forgot-password', { email }, { 'X-CSRF-Protection': '0' }), 403, 'CSRF_DENIED');
  await error(await f.post('forgot-password', { email }, { 'Content-Type': 'text/plain' }), 415, 'UNSUPPORTED_MEDIA_TYPE');
  await error(await f.post('forgot-password', { email, extra: true }), 400, 'INVALID_INPUT');
  await error(await f.verify(123456), 400, 'INVALID_INPUT');
  await error(await f.verify('123456\n'), 400, 'INVALID_INPUT');
  await error(await f.reset('invalid', 'short'), 400, 'INVALID_INPUT');
  await error(await f.reset('invalid', 'é'.repeat(37)), 400, 'INVALID_INPUT');
  f.state.ready = false;
  await error(await f.forgot(), 503, 'AUTH_UNAVAILABLE');
  f.state.ready = true;
  const limited = await fixture(t);
  for (let index = 0; index < 10; index += 1) {
    await accepted(await limited.forgot());
    await error(await limited.reset('invalid'), 401, 'INVALID_RECOVERY');
  }
  await error(await limited.forgot(), 429, 'RATE_LIMIT_EXCEEDED');
  await error(await limited.reset('invalid'), 429, 'RATE_LIMIT_EXCEEDED');
  for (let index = 0; index < 30; index += 1) {
    await error(await limited.verify('999999'), 401, 'INVALID_RECOVERY');
  }
  await error(await limited.verify(), 429, 'RATE_LIMIT_EXCEEDED');
  const disabled = await fixture(t, { enabled: false });
  for (const response of [await disabled.forgot(), await disabled.verify(), await disabled.reset('invalid')]) {
    await error(response, 503, 'AUTH_UNAVAILABLE');
  }
});

test('login using the old password and refresh racing a recovery reset cannot return usable credentials', async (t) => {
  const f = await fixture(t);
  const existing = await session(await f.login());
  await accepted(await f.forgot());
  const resetToken = await token(await f.verify());
  const loginRead = Promise.withResolvers();
  const refreshRotated = Promise.withResolvers();
  const resume = Promise.withResolvers();
  const read = f.users.findForSignIn;
  f.users.findForSignIn = async (address) => {
    const snapshot = await read(address);
    loginRead.resolve();
    await resume.promise;
    return snapshot;
  };
  const rotate = f.sessions.rotate.bind(f.sessions);
  f.sessions.rotate = async (...args) => {
    const updated = await rotate(...args);
    refreshRotated.resolve();
    await resume.promise;
    return updated;
  };
  const login = f.login();
  const refresh = f.refresh(existing.cookie);
  try {
    await Promise.all([loginRead.promise, refreshRotated.promise]);
    assert.equal((await f.reset(resetToken)).status, 204);
  } finally {
    resume.resolve();
  }
  await error(await login, 401, 'INVALID_CREDENTIALS');
  await error(await refresh, 401, 'INVALID_SESSION');
});

test('user updates couple recovery predicates and writes in the same document operation', async (t) => {
  const calls = [];
  const original = User.updateOne;
  t.mock.method(User, 'updateOne', function (...args) {
    const query = original.apply(this, args);
    t.mock.method(query, 'exec', async () => {
      calls.push({ filter: query.cast(User), update: query.getUpdate() });
      return result(1);
    });
    return query;
  });
  const now = new Date('2030-01-01T00:00:00Z');
  const expiresAt = new Date(now.getTime() + 300_000);
  const resendAt = new Date(now.getTime() + 60_000);
  const challenge = { id: 'challenge', digest: 'otp-digest', expiresAt, attemptsRemaining: 5 };
  const grant = { digest: 'reset-digest', expiresAt };
  await userRepository.reserveRecoveryChallenge(userId, challenge, resendAt, now);
  await userRepository.consumeRecoveryAttempt(userId, challenge.id, 'wrong-digest', now);
  await userRepository.exchangeRecoveryChallenge(userId, challenge.id, challenge.digest, grant, now);
  await userRepository.resetPassword(userId, grant.digest, 'new-hash', now);
  const [reserve, attempt, exchange, reset] = calls;
  for (const { filter } of calls) {
    assert.equal(String(filter._id), userId);
    assert.equal(filter.active, true);
  }
  assert.deepEqual(reserve.filter.$or, [{ recoveryResendAt: { $exists: false } }, { recoveryResendAt: { $lte: now } }]);
  assert.deepEqual(reserve.update, { $set: { recoveryChallenge: challenge, recoveryResendAt: resendAt } });
  for (const { filter } of [attempt, exchange]) {
    assert.equal(filter['recoveryChallenge.id'], challenge.id);
    assert.deepEqual(filter['recoveryChallenge.expiresAt'], { $gt: now });
    assert.deepEqual(filter['recoveryChallenge.attemptsRemaining'], { $gt: 0 });
  }
  assert.deepEqual(attempt.filter['recoveryChallenge.digest'], { $ne: 'wrong-digest' });
  assert.deepEqual(attempt.update, { $inc: { 'recoveryChallenge.attemptsRemaining': -1 } });
  assert.equal(exchange.filter['recoveryChallenge.digest'], challenge.digest);
  assert.deepEqual(exchange.update, { $set: { recoveryGrant: grant }, $unset: { recoveryChallenge: '' } });
  assert.equal(reset.filter['recoveryGrant.digest'], grant.digest);
  assert.deepEqual(reset.filter['recoveryGrant.expiresAt'], { $gt: now });
  assert.deepEqual(reset.update, {
    $set: { passwordHash: 'new-hash' },
    $unset: { recoveryChallenge: '', recoveryGrant: '', recoveryResendAt: '' },
    $inc: { sessionGeneration: 1 },
  });
  const user = new User({ email, passwordHash: 'hash', sessionGeneration: 2,
    recoveryChallenge: challenge, recoveryGrant: grant, recoveryResendAt: resendAt });
  for (const output of [user.toObject(), user.toJSON()]) {
    for (const field of ['passwordHash', 'sessionGeneration', 'recoveryChallenge', 'recoveryGrant', 'recoveryResendAt']) {
      assert.equal(User.schema.path(field).options.select, false);
      assert.equal(Object.hasOwn(output, field), false);
    }
  }
});

test('mocked SMTP transport requires TLS, preserves the OTP string and sanitizes transport errors', async () => {
  for (const secure of [false, true]) {
    const config = { secure, host: 'smtp.example.test', port: secure ? 465 : 587, from: email };
    const send = createRecoveryEmail(config, (options) => {
      assert.equal(options.secure, secure);
      assert.equal(options.requireTLS, !secure);
      assert.equal(options.tls.rejectUnauthorized, true);
      for (const name of ['dnsTimeout', 'connectionTimeout', 'greetingTimeout', 'socketTimeout']) {
        assert.ok(options[name] > 0 && options[name] <= 10_000);
      }
      return {
        async sendMail(message) {
          assert.equal(message.to, email);
          assert.match(message.text, /012345/);
          throw new Error('private failure');
        },
      };
    });
    await assert.rejects(send(email, otp), { message: 'Password recovery email delivery failed.' });
  }
  assert.match(newOtp(), /^\d{6}$/);
});
