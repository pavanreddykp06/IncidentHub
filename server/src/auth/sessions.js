import { newRefreshToken, refreshDigest } from './tokens.js';

export function createSessions({ users, repository, accessTokens, refreshTtlSeconds, now = () => new Date() }) {
  return {
    async open(userId) {
      if (!await users.findActiveById(userId)) return null;
      const refreshToken = newRefreshToken();
      const expiresAt = new Date(now().getTime() + refreshTtlSeconds * 1000);
      const session = await repository.create({ userId, currentDigest: refreshDigest(refreshToken), expiresAt });
      const accessToken = await accessTokens.sign(userId, session._id);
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

      const { _id, userId } = session;
      if (!await users.findActiveById(userId)) {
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
      if (!await users.findActiveById(userId)) {
        await repository.revoke(digest, now());
        return null;
      }
      if (!await repository.findLive(_id, userId, now())) return null;
      return { accessToken, refreshToken, expiresAt: rotated.expiresAt };
    },

    async logout(token) {
      const digest = refreshDigest(token);
      if (digest) await repository.revoke(digest, now());
    },
  };
}
