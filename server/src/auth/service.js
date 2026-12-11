import { createAccounts, publicProfile } from './accounts.js';
import { createSessions } from './sessions.js';
import { createRecovery } from './recovery.js';
import { createAccessTokens } from './tokens.js';
import { authenticate } from '../middleware/authenticate.js';
import { refreshSessionRepository } from '../models/refresh-session.js';
import { userRepository } from '../models/user.js';

export function createAuthService(config, {
  users = userRepository, sessions = refreshSessionRepository, now = () => new Date(), sendEmail, generateOtp,
} = {}) {
  const accessTokens = createAccessTokens(config, now);
  const accounts = createAccounts(users);
  const sessionService = createSessions({ users, repository: sessions, accessTokens,
    refreshTtlSeconds: config.refreshTtlSeconds, now });

  return {
    recovery: createRecovery(config.recovery, { users, now, sendEmail, generateOtp }),
    authenticate: authenticate({ accessTokens, sessions, users, now }),
    register: accounts.register,
    async login(body) {
      const { profile, sessionGeneration } = await accounts.verifySignIn(body);
      const credentials = await sessionService.open(profile.id, sessionGeneration);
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
