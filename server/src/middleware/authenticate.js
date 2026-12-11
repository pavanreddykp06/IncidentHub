export function authenticate({ accessTokens, sessions, users, now = () => new Date() }) {
  return async (req, _res, next) => {
    const authorization = req.get('Authorization') ?? '';
    const bearer = /^Bearer +([A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+)$/i.exec(authorization);
    const claims = bearer && await accessTokens.verify(bearer[1]);
    const session = claims && await sessions.findLive(claims.sessionId, claims.userId, now());
    if (session) {
      const user = await users.findActiveById(claims.userId, { includeGeneration: true });
      if (user && (user.sessionGeneration ?? 0) === (session.sessionGeneration ?? 0)) {
        req.principal = Object.freeze({ userId: String(user._id), role: user.role, sessionId: claims.sessionId,
          sessionGeneration: user.sessionGeneration ?? 0 });
        return next();
      }
    }
    return next(Object.assign(new Error(), { type: 'auth.session.invalid' }));
  };
}
