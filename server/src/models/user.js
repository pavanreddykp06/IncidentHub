import mongoose from 'mongoose';

export const roles = Object.freeze(['Admin', 'Engineer', 'Reporter']);

function removePrivateFields(_document, result) {
  delete result.passwordHash;
  delete result.sessionGeneration;
  delete result.managementRevision;
  delete result.recoveryChallenge;
  delete result.recoveryGrant;
  delete result.recoveryResendAt;
  return result;
}

const recoveryChallengeSchema = new mongoose.Schema({
  id: String,
  digest: String,
  expiresAt: Date,
  attemptsRemaining: Number,
}, { _id: false });

const recoveryGrantSchema = new mongoose.Schema({
  digest: String,
  expiresAt: Date,
}, { _id: false });

const userSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true, maxlength: 100 },
  email: { type: String, required: true, trim: true, lowercase: true, maxlength: 254 },
  passwordHash: { type: String, required: true, select: false },
  role: { type: String, required: true, enum: roles },
  active: { type: Boolean, required: true, default: true },
  sessionGeneration: { type: Number, default: 0, select: false },
  managementRevision: { type: Number, select: false },
  recoveryChallenge: { type: recoveryChallengeSchema, select: false },
  recoveryGrant: { type: recoveryGrantSchema, select: false },
  recoveryResendAt: { type: Date, select: false },
}, {
  timestamps: true,
  toJSON: { transform: removePrivateFields },
  toObject: { transform: removePrivateFields },
});

userSchema.index({ email: 1 }, { unique: true });
userSchema.index({ name: 1, _id: 1 });
userSchema.index({ role: 1, name: 1, _id: 1 });
userSchema.index({ active: 1, name: 1, _id: 1 });
userSchema.index({ role: 1, active: 1, name: 1, _id: 1 });

export const User = mongoose.model('User', userSchema);

const managedFields = '_id name email role active createdAt updatedAt';
const byName = { name: 1, _id: 1 };

export function createUserManagementRepository({ model = User, transaction = (work) => model.db.transaction(work) } = {}) {
  return {
    async listManaged(filter, { skip, limit }) {
      const [items, total] = await Promise.all([
        model.find(filter).select(managedFields).sort(byName).skip(skip).limit(limit).lean().exec(),
        model.countDocuments(filter).exec(),
      ]);
      return { items, total };
    },
    listActiveEngineers: () => model.find({ role: 'Engineer', active: true }).select('_id name')
      .sort(byName).lean().exec(),
    updateManaged(principal, id, changes) {
      return transaction(async (session) => {
        const generation = principal.sessionGeneration;
        const actorFilter = { _id: principal.userId, role: 'Admin', active: true, sessionGeneration: generation };
        if (generation === 0) {
          delete actorFilter.sessionGeneration;
          actorFilter.$or = [{ sessionGeneration: 0 }, { sessionGeneration: { $exists: false } }];
        }
        // Writing both records forces competing changes by two Admins to serialize on retry.
        const actor = await model.updateOne(actorFilter, { $inc: { managementRevision: 1 } },
          { session, timestamps: false }).exec();
        if (actor.matchedCount === 0) throw Object.assign(new Error(), { type: 'auth.permission.denied' });

        const target = await model.findById(id).select('active').session(session).lean().exec();
        if (!target) return null;
        const update = { $set: changes };
        if (changes.active === false && target.active) {
          update.$inc = { sessionGeneration: 1 };
          update.$unset = { recoveryChallenge: '', recoveryGrant: '', recoveryResendAt: '' };
        }
        return model.findOneAndUpdate({ _id: id, active: target.active }, update,
          { session, returnDocument: 'after', runValidators: true }).select(managedFields).lean().exec();
      });
    },
  };
}

export const userManagementRepository = createUserManagementRepository();

function activeChallenge(id, challengeId, now) {
  return {
    _id: id,
    active: true,
    'recoveryChallenge.id': challengeId,
    'recoveryChallenge.expiresAt': { $gt: now },
    'recoveryChallenge.attemptsRemaining': { $gt: 0 },
  };
}

function activeGrant(id, digest, now) {
  return {
    _id: id,
    active: true,
    'recoveryGrant.digest': digest,
    'recoveryGrant.expiresAt': { $gt: now },
  };
}

export const userRepository = {
  create: (fields) => User.create(fields),
  findForSignIn: (email) => User.findOne({ email }).select('+passwordHash +sessionGeneration').lean().exec(),
  findActiveById: (id, { includeGeneration = false } = {}) => {
    const query = User.findOne({ _id: id, active: true });
    if (includeGeneration) query.select('+sessionGeneration');
    return query.lean().exec();
  },
  findRecoveryAccount: (email) => User.findOne({ email, active: true })
    .select('_id email +recoveryChallenge').lean().exec(),

  reserveRecoveryChallenge: (id, challenge, resendAt, now) => User.updateOne({
    _id: id,
    active: true,
    $or: [{ recoveryResendAt: { $exists: false } }, { recoveryResendAt: { $lte: now } }],
  }, { $set: { recoveryChallenge: challenge, recoveryResendAt: resendAt } }).exec(),

  consumeRecoveryAttempt: (id, challengeId, digest, now) => User.updateOne({
    ...activeChallenge(id, challengeId, now),
    'recoveryChallenge.digest': { $ne: digest },
  }, { $inc: { 'recoveryChallenge.attemptsRemaining': -1 } }).exec(),

  exchangeRecoveryChallenge: (id, challengeId, digest, grant, now) => User.updateOne({
    ...activeChallenge(id, challengeId, now),
    'recoveryChallenge.digest': digest,
  }, { $set: { recoveryGrant: grant }, $unset: { recoveryChallenge: '' } }).exec(),

  findRecoveryGrant: (id, digest, now) => User.exists(activeGrant(id, digest, now)).exec(),

  resetPassword: (id, digest, passwordHash, now) => User.updateOne(activeGrant(id, digest, now), {
    $set: { passwordHash },
    $unset: { recoveryChallenge: '', recoveryGrant: '', recoveryResendAt: '' },
    $inc: { sessionGeneration: 1 },
  }).exec(),
};
