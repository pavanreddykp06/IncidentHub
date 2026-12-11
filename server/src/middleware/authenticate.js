export function authenticate({ accessTokens, sessions, users, now = () => new Date() }) {
  return async (req, _res, next) => {
    const authorization = req.get('Authorization') ?? '';
    const bearer = /^Bearer +([A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+)$/i.exec(authorization);
    const claims = bearer && await accessTokens.verify(bearer[1]);
    if (claims && await sessions.findLive(claims.sessionId, claims.userId, now())) {
      const user = await users.findActiveById(claims.userId);
      if (user) {
        req.principal = Object.freeze({ userId: String(user._id), role: user.role, sessionId: claims.sessionId });
        return next();
      }
    }
    return next(Object.assign(new Error(), { type: 'auth.session.invalid' }));
  };
}
