import mongoose from 'mongoose';

export const maxSessionRotations = 512;
const lastHistoryEntry = `consumedDigests.${maxSessionRotations - 1}`;

const refreshSessionSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, required: true, ref: 'User' },
  sessionGeneration: { type: Number, default: 0 },
  currentDigest: { type: String, required: true },
  consumedDigests: { type: [String], default: [] },
  expiresAt: { type: Date, required: true },
  revokedAt: { type: Date, default: null },
});

refreshSessionSchema.index({ currentDigest: 1 }, { unique: true });
refreshSessionSchema.index({ consumedDigests: 1 });
refreshSessionSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export const RefreshSession = mongoose.model('RefreshSession', refreshSessionSchema);

function liveAt(now) {
  return { revokedAt: null, expiresAt: { $gt: now } };
}

export const refreshSessionRepository = {
  create: (fields) => RefreshSession.create(fields),

  findCurrent: (digest, now) => RefreshSession.findOne({ currentDigest: digest, ...liveAt(now) })
    .select('userId sessionGeneration').lean().exec(),

  findLive: (sessionId, userId, now) => RefreshSession.findOne({ _id: sessionId, userId, ...liveAt(now) })
    .select('expiresAt sessionGeneration').lean().exec(),

  rotate: (sessionId, digest, nextDigest, now) => RefreshSession.findOneAndUpdate({
    _id: sessionId,
    currentDigest: digest,
    ...liveAt(now),
    [lastHistoryEntry]: { $exists: false },
  }, {
    $set: { currentDigest: nextDigest },
    $push: { consumedDigests: digest },
  }, { returnDocument: 'after' }).select('expiresAt').lean().exec(),

  revokeReplayOrExhausted: (digest, now) => RefreshSession.updateOne({
    ...liveAt(now),
    $or: [{ consumedDigests: digest }, { currentDigest: digest, [lastHistoryEntry]: { $exists: true } }],
  }, { $set: { revokedAt: now } }).exec(),

  revoke: (digest, now) => RefreshSession.updateOne({
    ...liveAt(now),
    $or: [{ currentDigest: digest }, { consumedDigests: digest }],
  }, { $set: { revokedAt: now } }).exec(),
};
