import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import test from 'node:test';
import { SignJWT } from 'jose';
import { createSessions } from '../src/auth/sessions.js';
import { createAccessTokens, newRefreshToken, refreshDigest } from '../src/auth/tokens.js';
import { authenticate } from '../src/middleware/authenticate.js';
import { authorize } from '../src/middleware/authorize.js';
import { maxSessionRotations, RefreshSession, refreshSessionRepository } from '../src/models/refresh-session.js';

const userId = '123456789012345678901234';
const sessionId = 'abcdefabcdefabcdefabcdef';
const otherId = '000000000000000000000000';
const config = { accessSecret: randomBytes(64), accessIssuer: 'test', accessAudience: 'test-api', accessTtlSeconds: 60 };

function fixture() {
  let time = Date.UTC(2026, 0, 1);
  const now = () => new Date(time);
  const user = { _id: userId, role: 'Reporter', active: true };
  const users = { async findActiveById(id) { return String(id) === userId && user.active ? user : null; } };
  let session;
  const live = (date) => session && !session.revokedAt && session.expiresAt > date;
  const matches = (digest) => session.currentDigest === digest || session.consumedDigests.includes(digest);
  const repository = {
    async create(fields) {
      session = { ...fields, _id: sessionId, consumedDigests: [], revokedAt: null };
      return session;
    },
    async findCurrent(digest, date) {
      return live(date) && session.currentDigest === digest ? session : null;
    },
    async findLive(id, subject, date) {
      return live(date) && id === sessionId && subject === session.userId ? session : null;
    },
    async rotate(id, digest, replacement, date) {
      if (!live(date) || id !== sessionId || session.currentDigest !== digest ||
          session.consumedDigests.length >= maxSessionRotations) return null;
      session.currentDigest = replacement;
      session.consumedDigests.push(digest);
      return session;
    },
    async revokeReplayOrExhausted(digest, date) {
      if (live(date) && (session.consumedDigests.includes(digest) ||
          (session.currentDigest === digest && session.consumedDigests.length >= maxSessionRotations))) {
        session.revokedAt = date;
      }
    },
    async revoke(digest, date) {
      if (live(date) && matches(digest)) session.revokedAt = date;
    },
  };
  const accessTokens = createAccessTokens(config, now);
  const sessions = createSessions({ users, repository, accessTokens, refreshTtlSeconds: 3600, now });
  const guard = authenticate({ users, sessions: repository, accessTokens, now });
  return { user, users, repository, get session() { return session; }, accessTokens, sessions, guard, now,
    advance(seconds) { time += seconds * 1000; } };
}

async function run(middleware, req) {
  const calls = [];
  await middleware(req, {}, (error) => calls.push(error));
  assert.equal(calls.length, 1);
  return calls[0]?.type;
}

function request(token) {
  return { get: () => token && `Bearer ${token}` };
}

test('access JWTs verify required claims, algorithm, key, issuer, audience and expiration', async () => {
  const { accessTokens, advance, now } = fixture();
  const token = await accessTokens.sign(userId, sessionId);
  assert.deepEqual(await accessTokens.verify(token), { userId, sessionId });
  assert.equal(await accessTokens.verify('invalid'), null);
  const issuedAt = now().getTime() / 1000;
  const claims = { sub: userId, sid: sessionId, iss: config.accessIssuer, aud: config.accessAudience,
    iat: issuedAt, exp: issuedAt + 60 };
  for (const [override, algorithm, key] of [
    [{ iss: 'other' }], [{ aud: ['test-api'] }], [{ aud: 'other' }], [{ sid: 123 }],
    [{ sub: 'invalid' }], [{ iat: issuedAt + 1 }], [{ iat: issuedAt - 61 }],
    [{ exp: issuedAt + 61 }], [{ sid: undefined }], [{}, 'HS512'], [{}, 'HS256', randomBytes(64)],
  ]) {
    const invalid = await new SignJWT({ ...claims, ...override })
      .setProtectedHeader({ alg: algorithm ?? 'HS256', typ: 'JWT' }).sign(key ?? config.accessSecret);
    assert.equal(await accessTokens.verify(invalid), null);
  }
  advance(60);
  assert.equal(await accessTokens.verify(token), null);
});

test('refresh storage declares digest and TTL indexes and never receives the opaque token', async () => {
  const indexes = RefreshSession.schema.indexes();
  assert.ok(indexes.some(([keys, options]) => keys.currentDigest === 1 && options.unique === true));
  assert.ok(indexes.some(([keys]) => keys.consumedDigests === 1));
  assert.ok(indexes.some(([keys, options]) => keys.expiresAt === 1 && options.expireAfterSeconds === 0));
  const f = fixture();
  const opened = await f.sessions.open(userId);
  assert.equal(Buffer.from(opened.refreshToken, 'base64url').length, 32);
  assert.equal(f.session.currentDigest, refreshDigest(opened.refreshToken));
  assert.equal(f.session.refreshToken, undefined);
  assert.match(f.session.currentDigest, /^[a-f0-9]{64}$/);
});

test('MongoDB query construction binds rotation and revocation to the presented digest', async (t) => {
  const calls = [];
  for (const method of ['findOneAndUpdate', 'updateOne']) {
    const original = RefreshSession[method];
    t.mock.method(RefreshSession, method, function (...args) {
      const query = original.apply(this, args);
      t.mock.method(query, 'exec', async () => {
        const filter = query.cast(RefreshSession);
        calls.push({ method, filter, update: query.getUpdate(), options: query.getOptions() });
      });
      return query;
    });
  }
  const now = new Date('2030-01-01T00:00:00.000Z');
  const oldDigest = '1'.repeat(64);
  const nextDigest = '2'.repeat(64);
  const historyLimit = 'consumedDigests.511';
  const liveFilter = { revokedAt: null, expiresAt: { $gt: now } };

  await refreshSessionRepository.rotate(sessionId, oldDigest, nextDigest, now);
  await refreshSessionRepository.revokeReplayOrExhausted(oldDigest, now);
  await refreshSessionRepository.revoke(oldDigest, now);

  assert.equal(calls.length, 3);
  const [rotation, replay, logout] = calls;
  assert.equal(rotation.method, 'findOneAndUpdate');
  assert.equal(String(rotation.filter._id), sessionId);
  assert.deepEqual({ ...rotation.filter, _id: String(rotation.filter._id) }, {
    _id: sessionId, currentDigest: oldDigest, ...liveFilter, [historyLimit]: { $exists: false },
  });
  assert.deepEqual(rotation.update, { $set: { currentDigest: nextDigest }, $push: { consumedDigests: oldDigest } });
  assert.equal(rotation.options.returnDocument, 'after');
  assert.equal(replay.method, 'updateOne');
  assert.deepEqual(replay.filter, { ...liveFilter, $or: [
    { consumedDigests: oldDigest }, { currentDigest: oldDigest, [historyLimit]: { $exists: true } },
  ] });
  assert.deepEqual(replay.update, { $set: { revokedAt: now } });
  assert.equal(logout.method, 'updateOne');
  assert.deepEqual(logout.filter, { ...liveFilter, $or: [{ currentDigest: oldDigest }, { consumedDigests: oldDigest }] });
  assert.deepEqual(logout.update, { $set: { revokedAt: now } });
});

test('rotation preserves absolute expiry and replay revokes the session and its access JWT', async () => {
  const f = fixture();
  const first = await f.sessions.open(userId);
  f.advance(1);
  const rotated = await f.sessions.refresh(first.refreshToken);
  assert.notEqual(rotated.refreshToken, first.refreshToken);
  assert.equal(rotated.expiresAt.getTime(), first.expiresAt.getTime());
  assert.deepEqual(f.session.consumedDigests, [refreshDigest(first.refreshToken)]);
  for (const unknown of [newRefreshToken(), '', undefined, `${rotated.refreshToken}=`]) {
    assert.equal(await f.sessions.refresh(unknown), null);
    await f.sessions.logout(unknown);
    assert.equal(f.session.revokedAt, null);
  }
  assert.equal(await run(f.guard, request(rotated.accessToken)), undefined);
  assert.equal(await f.sessions.refresh(first.refreshToken), null);
  assert.ok(f.session.revokedAt);
  assert.equal(await f.sessions.refresh(rotated.refreshToken), null);
  assert.equal(await run(f.guard, request(rotated.accessToken)), 'auth.session.invalid');
});

test('simultaneous refresh calls can rotate only once and revoke on replay', async () => {
  const f = fixture();
  const first = await f.sessions.open(userId);
  const outcomes = await Promise.all([f.sessions.refresh(first.refreshToken), f.sessions.refresh(first.refreshToken)]);
  assert.ok(outcomes.filter(Boolean).length <= 1);
  assert.deepEqual(f.session.consumedDigests, [refreshDigest(first.refreshToken)]);
  assert.ok(f.session.revokedAt);
  assert.equal(await f.sessions.refresh(first.refreshToken), null);
  assert.equal(await run(f.guard, request(first.accessToken)), 'auth.session.invalid');
});

test('expired sessions, budget exhaustion and logout reject later refreshes', async () => {
  const expired = fixture();
  const first = await expired.sessions.open(userId);
  expired.advance(3600);
  assert.equal(await expired.sessions.refresh(first.refreshToken), null);
  const lateAccess = await expired.accessTokens.sign(userId, sessionId);
  assert.equal(await run(expired.guard, request(lateAccess)), 'auth.session.invalid');

  const capped = fixture();
  const beforeCap = await capped.sessions.open(userId);
  capped.session.consumedDigests = Array.from({ length: maxSessionRotations - 1 }, (_, i) => String(i));
  const last = await capped.sessions.refresh(beforeCap.refreshToken);
  assert.equal(capped.session.consumedDigests.length, 512);
  assert.equal(await capped.sessions.refresh(last.refreshToken), null);
  assert.ok(capped.session.revokedAt);

  const logout = fixture();
  const original = await logout.sessions.open(userId);
  const rotated = await logout.sessions.refresh(original.refreshToken);
  await logout.sessions.logout(original.refreshToken);
  await logout.sessions.logout(rotated.refreshToken);
  assert.equal(await logout.sessions.refresh(rotated.refreshToken), null);
  assert.equal(await run(logout.guard, request(rotated.accessToken)), 'auth.session.invalid');
});

test('auth middleware binds session ownership, uses current roles and denies by default', async () => {
  const f = fixture();
  const opened = await f.sessions.open(userId);
  assert.equal(await run(f.guard, request(await f.accessTokens.sign(otherId, sessionId))), 'auth.session.invalid');
  assert.equal(await run(f.guard, request()), 'auth.session.invalid');
  const req = request(opened.accessToken);
  assert.equal(await run(f.guard, req), undefined);
  assert.deepEqual(req.principal, { userId, role: 'Reporter', sessionId, sessionGeneration: 0 });
  const adminOnly = authorize({ roles: ['Admin'] });
  assert.equal(await run(adminOnly, req), 'auth.permission.denied');
  assert.equal(await run(adminOnly, {}), 'auth.session.invalid');
  f.user.role = 'Admin';
  assert.equal(await run(f.guard, req), undefined);
  assert.equal(await run(adminOnly, req), undefined);
  assert.equal(await run(authorize(), req), 'auth.permission.denied');
  assert.equal(await run(authorize({ policy: async (principal) => principal.userId === userId }), req), undefined);
  f.user.active = false;
  assert.equal(await run(f.guard, request(opened.accessToken)), 'auth.session.invalid');
  assert.equal(await f.sessions.refresh(opened.refreshToken), null);
});

test('refresh rechecks the account and session after rotation', async () => {
  for (const invalidate of [(f) => { f.user.active = false; }, (f) => { f.session.revokedAt = f.now(); }]) {
    const f = fixture();
    const opened = await f.sessions.open(userId);
    const rotate = f.repository.rotate;
    f.repository.rotate = async (...args) => {
      const result = await rotate(...args);
      invalidate(f);
      return result;
    };
    assert.equal(await f.sessions.refresh(opened.refreshToken), null);
    assert.ok(f.session.revokedAt);
  }
});

test('legacy sessions work at generation zero and cannot survive a generation change', async () => {
  const f = fixture();
  const opened = await f.sessions.open(userId);
  delete f.session.sessionGeneration;
  assert.equal(await run(f.guard, request(opened.accessToken)), undefined);
  const rotated = await f.sessions.refresh(opened.refreshToken);
  assert.ok(rotated);
  f.user.sessionGeneration = 1;
  assert.equal(await run(f.guard, request(rotated.accessToken)), 'auth.session.invalid');
  assert.equal(await f.sessions.refresh(rotated.refreshToken), null);
  const next = await f.sessions.open(userId, 1);
  assert.equal(f.session.sessionGeneration, 1);
  assert.equal(await run(f.guard, request(next.accessToken)), undefined);
  assert.ok(await f.sessions.refresh(next.refreshToken));
});
