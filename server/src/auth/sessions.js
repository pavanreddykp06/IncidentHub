import { newRefreshToken, refreshDigest } from './tokens.js';

export function createSessions({ users, repository, accessTokens, refreshTtlSeconds, now = () => new Date() }) {
  async function isCurrentGeneration(userId, generation) {
    const user = await users.findActiveById(userId, { includeGeneration: true });
    return user && (user.sessionGeneration ?? 0) === generation;
  }

  return {
    async open(userId, sessionGeneration = 0) {
      if (!await isCurrentGeneration(userId, sessionGeneration)) return null;
      const refreshToken = newRefreshToken();
      const expiresAt = new Date(now().getTime() + refreshTtlSeconds * 1000);
      const session = await repository.create({
        userId, sessionGeneration, currentDigest: refreshDigest(refreshToken), expiresAt,
      });
      const accessToken = await accessTokens.sign(userId, session._id);
      if (!await isCurrentGeneration(userId, sessionGeneration)) return null;
      return { accessToken, refreshToken, expiresAt };
    },

    async refresh(token) {
      const digest = refreshDigest(token);
      if (!digest) return null;
      const session = await repository.findCurrent(digest, now());
      if (!session) {
        await repository.revokeReplayOrExhausted(digest, now());
        return null;
      }

      const { _id, userId, sessionGeneration = 0 } = session;
      if (!await isCurrentGeneration(userId, sessionGeneration)) {
        await repository.revoke(digest, now());
        return null;
      }

      const refreshToken = newRefreshToken();
      const rotated = await repository.rotate(_id, digest, refreshDigest(refreshToken), now());
      if (!rotated) {
        await repository.revokeReplayOrExhausted(digest, now());
        return null;
      }

      const accessToken = await accessTokens.sign(userId, _id);
      if (!await repository.findLive(_id, userId, now())) return null;
      if (!await isCurrentGeneration(userId, sessionGeneration)) {
        await repository.revoke(digest, now());
        return null;
      }
      return { accessToken, refreshToken, expiresAt: rotated.expiresAt };
    },

    async logout(token) {
      const digest = refreshDigest(token);
      if (digest) await repository.revoke(digest, now());
    },
  };
}
