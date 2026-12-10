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
