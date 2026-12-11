import { createHash, randomBytes } from 'node:crypto';
import { errors, jwtVerify, SignJWT } from 'jose';

const algorithm = 'HS256';
const objectId = /^[a-f0-9]{24}$/;

export function createAccessTokens(config, now = () => new Date()) {
  return {
    sign(userId, sessionId) {
      const issuedAt = Math.floor(now().getTime() / 1000);
      return new SignJWT({ sid: String(sessionId) })
        .setProtectedHeader({ alg: algorithm, typ: 'JWT' })
        .setIssuer(config.accessIssuer)
        .setAudience(config.accessAudience)
        .setSubject(String(userId))
        .setIssuedAt(issuedAt)
        .setExpirationTime(issuedAt + config.accessTtlSeconds)
        .sign(config.accessSecret);
    },

    async verify(token) {
      const currentDate = now();
      let payload;
      try {
        ({ payload } = await jwtVerify(token, config.accessSecret, {
          algorithms: [algorithm],
          issuer: config.accessIssuer,
          audience: config.accessAudience,
          typ: 'JWT',
          requiredClaims: ['sub', 'sid', 'iat', 'exp'],
          maxTokenAge: config.accessTtlSeconds,
          currentDate,
        }));
      } catch (error) {
        if (error instanceof errors.JOSEError) return null;
        throw error;
      }

      if (typeof payload.sub !== 'string' || !objectId.test(payload.sub) ||
          typeof payload.sid !== 'string' || !objectId.test(payload.sid) ||
          payload.aud !== config.accessAudience || !Number.isSafeInteger(payload.iat) ||
          !Number.isSafeInteger(payload.exp) || payload.exp <= payload.iat ||
          payload.exp - payload.iat > config.accessTtlSeconds) return null;
      return { userId: payload.sub, sessionId: payload.sid };
    },
  };
}

export function newRefreshToken() {
  return randomBytes(32).toString('base64url');
}

export function refreshDigest(token) {
  if (typeof token !== 'string' || !/^[A-Za-z0-9_-]{43}$/.test(token)) return null;
  const bytes = Buffer.from(token, 'base64url');
  if (bytes.toString('base64url') !== token) return null;
  return createHash('sha256').update(bytes).digest('hex');
}
