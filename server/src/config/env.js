import mongoose from 'mongoose';

function parseMongoUri(value) {
  if (typeof value === 'string' && /^mongodb(?:\+srv)?:\/\//.test(value)) {
    try {
      // The driver validates the URI here without connecting to MongoDB.
      new mongoose.mongo.MongoClient(value);
      return value;
    } catch {
      // Driver errors can contain parts of the connection string.
    }
  }

  throw new Error('MONGODB_URI must be a valid mongodb:// or mongodb+srv:// URI.');
}

function parseOrigins(value) {
  if (value.trim() === '') return [];

  const origins = value.split(',').map((entry) => {
    const origin = entry.trim();
    if (/^https?:\/\/[^\s/\\@?#*%]+$/i.test(origin)) {
      const url = URL.parse(origin);
      if (url) return url.origin;
    }

    throw new Error('CORS_ORIGINS must contain comma-separated HTTP or HTTPS origins.');
  });

  return [...new Set(origins)];
}

export function parseEnv(env = process.env) {
  const nodeEnv = env.NODE_ENV ?? 'development';
  if (!['development', 'test', 'production'].includes(nodeEnv)) {
    throw new Error('NODE_ENV must be development, test, or production.');
  }

  const portValue = env.PORT ?? '5000';
  const port = Number(portValue);
  if (!/^\d+$/.test(portValue) || port < 1 || port > 65535) {
    throw new Error('PORT must be an integer between 1 and 65535.');
  }

  return {
    nodeEnv,
    port,
    mongoUri: parseMongoUri(env.MONGODB_URI),
    corsOrigins: parseOrigins(env.CORS_ORIGINS ?? ''),
  };
}

function parseLifetime(env, name, defaultValue, min, max) {
  const raw = env[name] ?? String(defaultValue);
  const seconds = Number(raw);
  if (!/^\d+$/.test(raw) || seconds < min || seconds > max) {
    throw new Error(`${name} must be an integer between ${min} and ${max}.`);
  }
  return seconds;
}

function parseJwtIdentifier(value, name) {
  if (typeof value !== 'string' || !value.trim() || value.length > 255) {
    throw new Error(`${name} must be a nonempty string of at most 255 characters.`);
  }
  return value;
}

export function parseAuthEnv(env = process.env, config = parseEnv(env)) {
  const rawSecret = env.JWT_ACCESS_SECRET;
  const secret = typeof rawSecret === 'string' && /^[A-Za-z0-9_-]+$/.test(rawSecret)
    ? Buffer.from(rawSecret, 'base64url')
    : Buffer.alloc(0);
  const decoded = secret.toString('utf8');
  if (secret.length < 32 || secret.toString('base64url') !== rawSecret ||
      secret.every((byte) => byte === secret[0]) ||
      /^(change[-_ ]?me|replace[-_ ]?me|your[-_ ]|example|placeholder)/i.test(decoded) ||
      /^(change[-_]?me|replace[-_]?me|your[-_]|example|placeholder)/i.test(rawSecret)) {
    throw new Error('JWT_ACCESS_SECRET must be a canonical base64url signing key of at least 32 bytes and cannot be a placeholder.');
  }

  const accessTtlSeconds = parseLifetime(env, 'JWT_ACCESS_TTL_SECONDS', 600, 60, 900);
  const refreshTtlSeconds = parseLifetime(env, 'REFRESH_SESSION_TTL_SECONDS', 604800, 3600, 2592000);
  if (refreshTtlSeconds <= accessTtlSeconds) {
    throw new Error('REFRESH_SESSION_TTL_SECONDS must exceed JWT_ACCESS_TTL_SECONDS.');
  }

  const cookieSameSite = env.AUTH_COOKIE_SAME_SITE ?? 'lax';
  const cookieSecure = config.nodeEnv === 'production';
  if (!['lax', 'strict', 'none'].includes(cookieSameSite) || (cookieSameSite === 'none' && !cookieSecure)) {
    throw new Error('AUTH_COOKIE_SAME_SITE must be lax, strict, or none. The none setting requires production Secure cookies.');
  }
  if (cookieSecure && config.corsOrigins.some((origin) => !origin.startsWith('https://'))) {
    throw new Error('CORS_ORIGINS must use HTTPS in production.');
  }

  return {
    accessSecret: secret,
    accessIssuer: parseJwtIdentifier(env.JWT_ACCESS_ISSUER, 'JWT_ACCESS_ISSUER'),
    accessAudience: parseJwtIdentifier(env.JWT_ACCESS_AUDIENCE, 'JWT_ACCESS_AUDIENCE'),
    accessTtlSeconds,
    refreshTtlSeconds,
    cookieSameSite,
    cookieSecure,
  };
}
