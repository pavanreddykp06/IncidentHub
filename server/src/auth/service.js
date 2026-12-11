import { createAccounts, publicProfile } from './accounts.js';
import { createSessions } from './sessions.js';
import { createAccessTokens } from './tokens.js';
import { authenticate } from '../middleware/authenticate.js';
import { refreshSessionRepository } from '../models/refresh-session.js';
import { userRepository } from '../models/user.js';

export function createAuthService(config, {
  users = userRepository, sessions = refreshSessionRepository, now = () => new Date(),
} = {}) {
  const accessTokens = createAccessTokens(config, now);
  const accounts = createAccounts(users);
  const sessionService = createSessions({ users, repository: sessions, accessTokens,
    refreshTtlSeconds: config.refreshTtlSeconds, now });

  return {
    authenticate: authenticate({ accessTokens, sessions, users, now }),
    register: accounts.register,
    async login(body) {
      const profile = await accounts.signIn(body);
      const credentials = await sessionService.open(profile.id);
      if (!credentials) throw Object.assign(new Error(), { type: 'auth.credentials.invalid' });
      return { profile, ...credentials };
    },
    refresh: sessionService.refresh,
    logout: sessionService.logout,
    async profile(id) {
      const user = await users.findActiveById(id);
      if (!user) throw Object.assign(new Error(), { type: 'auth.session.invalid' });
      return publicProfile(user);
    },
  };
}
