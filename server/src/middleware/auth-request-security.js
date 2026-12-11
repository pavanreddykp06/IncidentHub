import cors from 'cors';
import { ipKeyGenerator, rateLimit } from 'express-rate-limit';
import { loginSchema } from '../auth/validation.js';

const allowedMethods = ['GET', 'POST'];
const allowedHeaders = ['Authorization', 'Content-Type', 'X-CSRF-Protection'];
const allowedRequestHeaders = new Set(allowedHeaders.map((header) => header.toLowerCase()));

export function authCors(origins) {
  const allowedOrigins = new Set(origins);
  const corsMiddleware = cors({ origin: origins, credentials: true, methods: allowedMethods, allowedHeaders });
  return (req, res, next) => {
    res.vary('Origin');
    const origin = req.get('Origin');
    if ((origin !== undefined || req.method === 'OPTIONS') && !allowedOrigins.has(origin)) {
      return next(Object.assign(new Error(), { type: 'cors.origin.denied' }));
    }
    if (req.method === 'OPTIONS') {
      res.vary('Access-Control-Request-Method');
      res.vary('Access-Control-Request-Headers');
      const method = req.get('Access-Control-Request-Method');
      const headers = req.get('Access-Control-Request-Headers')?.split(',') ?? [];
      if (!allowedMethods.includes(method) || headers.some((header) => !allowedRequestHeaders.has(header.trim().toLowerCase()))) {
        return next(Object.assign(new Error(), { type: 'cors.origin.denied' }));
      }
    }
    return corsMiddleware(req, res, next);
  };
}

export function requireAuthCsrf(req, _res, next) {
  if (req.method === 'POST') {
    // authCors already checks every supplied Origin against the exact allowlist.
    if (!req.get('Origin')) return next(Object.assign(new Error(), { type: 'cors.origin.denied' }));
    if (req.get('X-CSRF-Protection') !== '1') {
      return next(Object.assign(new Error(), { type: 'auth.csrf.denied' }));
    }
  }
  return next();
}

export function requireJson(req, _res, next) {
  const mediaType = req.get('Content-Type')?.split(';', 1)[0].trim().toLowerCase();
  if (mediaType !== 'application/json') {
    return next(Object.assign(new Error(), { type: 'auth.media.unsupported' }));
  }
  return next();
}

export function createRequestLimiter({ windowMs = 15 * 60 * 1000, ...options }) {
  return rateLimit({
    windowMs,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    handler: (_req, _res, next) => next(Object.assign(new Error(), { type: 'auth.rate.exceeded' })),
    ...options,
  });
}

export function createAuthLimits({ perIp = 60, perLogin = 10, windowMs } = {}) {
  const login = createRequestLimiter({
    windowMs,
    identifier: 'auth-login',
    limit: perLogin,
    keyGenerator: (req) => `${ipKeyGenerator(req.ip)}:${req.authLogin.email}`,
  });
  return {
    perIp: createRequestLimiter({ windowMs, identifier: 'auth-ip', limit: perIp }),
    forgotPassword: createRequestLimiter({ windowMs, identifier: 'auth-forgot-password', limit: 10 }),
    verifyOtp: createRequestLimiter({ windowMs, identifier: 'auth-verify-otp', limit: 30 }),
    resetPassword: createRequestLimiter({ windowMs, identifier: 'auth-reset-password', limit: 10 }),
    login(req, res, next) {
      const result = loginSchema.safeParse(req.body);
      if (!result.success) return next(Object.assign(new Error(), { type: 'auth.input.invalid' }));
      req.authLogin = result.data;
      return login(req, res, next);
    },
  };
}
