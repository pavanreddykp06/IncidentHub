import { once } from 'node:events';
import { createServer } from 'node:http';
import { fileURLToPath, pathToFileURL } from 'node:url';
import dotenv from 'dotenv';
import { createApp } from './app.js';
import { connectDatabase, disconnectDatabase, isDatabaseReady } from './config/db.js';
import { parseAuthEnv, parseEnv } from './config/env.js';
import { Incident } from './models/incident.js';
import { IncidentActivity } from './models/incident-activity.js';
import { IncidentComment } from './models/incident-comment.js';
import { RefreshSession } from './models/refresh-session.js';
import { User } from './models/user.js';

const envPath = fileURLToPath(new URL('../.env', import.meta.url));

async function createAuthIndexes() {
  // Explicit index creation also runs when Mongoose auto-indexing is disabled.
  await User.createIndexes();
  await RefreshSession.createIndexes();
}

async function closeHttpServer(server) {
  const timer = setTimeout(() => server.closeAllConnections(), 10_000);
  timer.unref();
  try {
    await new Promise((resolve, reject) => {
      server.close((error) => error ? reject(error) : resolve());
    });
  } finally {
    clearTimeout(timer);
  }
}

export async function startServer(config, {
  connect = connectDatabase,
  disconnect = disconnectDatabase,
  readiness = isDatabaseReady,
  makeServer = createServer,
  createIncidentIndexes = async () => {
    await Incident.createIndexes();
    await IncidentActivity.createIndexes();
    await IncidentComment.createIndexes();
  },
  authDependencies,
  incidentDependencies,
} = {}) {
  let server;
  try {
    await connect(config.mongoUri);
    if (config.auth) {
      await createAuthIndexes();
      await createIncidentIndexes();
    }
    server = makeServer(createApp({ config, isDatabaseReady: readiness, authDependencies, incidentDependencies }));
    await once(server.listen(config.port, config.host), 'listening');
  } catch (error) {
    try {
      await disconnect();
    } catch (cleanupError) {
      throw new AggregateError([error, cleanupError], 'Backend startup and database cleanup failed.');
    }
    throw error;
  }

  let closing;
  return {
    server,
    close() {
      closing ??= closeHttpServer(server).finally(disconnect);
      return closing;
    },
  };
}

async function main() {
  const { error } = dotenv.config({ path: envPath, override: false, quiet: true });
  if (error && error.code !== 'ENOENT') {
    console.error('Backend startup failed while loading environment configuration.');
    process.exitCode = 1;
    return;
  }

  let config;
  try {
    config = parseEnv();
    config.auth = parseAuthEnv(process.env, config);
  } catch (error) {
    console.error(`Backend configuration is invalid. ${error.message}`);
    process.exitCode = 1;
    return;
  }

  const startup = startServer(config);
  let stopping = false;
  const shutdown = async () => {
    if (stopping) return;
    stopping = true;
    try {
      const running = await startup;
      await running.close();
    } catch {
      console.error('Backend shutdown failed.');
      process.exitCode = 1;
    }
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
  try {
    await startup;
    if (!stopping) console.log(`Backend listening on port ${config.port}.`);
  } catch {
    process.off('SIGINT', shutdown);
    process.off('SIGTERM', shutdown);
    console.error('Backend startup failed. Check MongoDB connectivity, database indexes, and HTTP port availability.');
    process.exitCode = 1;
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await main();
}
