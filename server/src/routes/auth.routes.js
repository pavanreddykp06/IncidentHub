import { parseCookie } from 'cookie';
import express from 'express';
import helmet from 'helmet';
import { createAuthService } from '../auth/service.js';
import { authCors, createAuthLimits, requireAuthCsrf, requireJson } from '../middleware/auth-request-security.js';
import { notFound } from '../middleware/not-found.js';

const refreshCookieName = 'incidenthub_refresh';

export function createAuthRouter({ config, isDatabaseReady, dependencies, jsonBody }) {
  const router = express.Router();
  const auth = createAuthService(config.auth, dependencies);
  const limits = createAuthLimits(dependencies?.limits);
  const cookieOptions = {
    httpOnly: true, secure: config.auth.cookieSecure, sameSite: config.auth.cookieSameSite, path: '/api/auth',
  };
  const readRefresh = (req) => parseCookie(req.get('Cookie') ?? '')[refreshCookieName];

  router.use((_req, res, next) => {
    res.set('Cache-Control', 'no-store');
    next();
  });
  router.use(helmet());
  router.use(authCors(config.corsOrigins));
  router.use(requireAuthCsrf, limits.perIp);
  router.use(async (_req, _res, next) => {
    if (!await isDatabaseReady()) return next(Object.assign(new Error(), { type: 'auth.unavailable' }));
    return next();
  });

  router.post('/register', requireJson, jsonBody, async (req, res) => {
    res.status(201).json({ profile: await auth.register(req.body) });
  });
  router.post('/login', requireJson, jsonBody, limits.login, async (req, res) => {
    const { profile, accessToken, refreshToken, expiresAt } = await auth.login(req.authLogin);
    res.cookie(refreshCookieName, refreshToken, { ...cookieOptions, expires: expiresAt });
    res.json({ profile, accessToken });
  });
  router.post('/refresh', async (req, res, next) => {
    const credentials = await auth.refresh(readRefresh(req));
    if (!credentials) return next(Object.assign(new Error(), { type: 'auth.session.invalid' }));
    const { accessToken, refreshToken, expiresAt } = credentials;
    res.cookie(refreshCookieName, refreshToken, { ...cookieOptions, expires: expiresAt });
    return res.json({ accessToken });
  });
  router.post('/logout', async (req, res) => {
    await auth.logout(readRefresh(req));
    res.clearCookie(refreshCookieName, cookieOptions);
    res.status(204).end();
  });
  router.post('/forgot-password', limits.forgotPassword, requireJson, jsonBody, (req, res) => {
    auth.recovery.forgotPassword(req.body);
    res.status(202).json({ message: 'If the account is eligible, a recovery code will be sent.' });
  });
  router.post('/verify-otp', limits.verifyOtp, requireJson, jsonBody, async (req, res) => {
    res.json(await auth.recovery.verifyOtp(req.body));
  });
  router.post('/reset-password', limits.resetPassword, requireJson, jsonBody, async (req, res) => {
    await auth.recovery.resetPassword(req.body);
    res.clearCookie(refreshCookieName, cookieOptions);
    res.status(204).end();
  });
  router.get('/me', auth.authenticate, async (req, res) => {
    res.json({ profile: await auth.profile(req.principal.userId) });
  });
  router.use(notFound);
  router.use((error, _req, _res, next) => {
    if (error.type === 'charset.unsupported' || error.type === 'encoding.unsupported') {
      return next(Object.assign(new Error(), { type: 'auth.media.unsupported' }));
    }
    return next(error);
  });
  return router;
}
