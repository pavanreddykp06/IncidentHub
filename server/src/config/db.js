import mongoose from 'mongoose';

const serverSelectionTimeoutMS = 5_000;

export async function connectDatabase(uri) {
  await mongoose.connect(uri, { serverSelectionTimeoutMS });
}

export function isDatabaseReady() {
  return mongoose.connection.readyState === mongoose.ConnectionStates.connected;
}

export function disconnectDatabase() {
  return mongoose.disconnect();
}
