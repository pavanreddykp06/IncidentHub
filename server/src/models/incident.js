import mongoose from 'mongoose';
import { incidentEvents, persistActivity } from '../incidents/activity.js';
import { severities, statuses } from '../incidents/workflow.js';
import { IncidentActivity } from './incident-activity.js';

const guestContactSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true, maxlength: 100 },
  email: { type: String, required: true, trim: true, lowercase: true, maxlength: 254 },
}, { _id: false });

function removePrivateFields(_document, result) {
  delete result.guestContact;
  delete result.trackingDigest;
  return result;
}

const incidentSchema = new mongoose.Schema({
  reference: { type: String, required: true, immutable: true, match: /^INC-[A-F0-9]{16}$/ },
  title: { type: String, required: true, trim: true, maxlength: 160 },
  description: { type: String, required: true, trim: true, maxlength: 5000 },
  category: { type: String, required: true, trim: true, lowercase: true, maxlength: 80 },
  severity: { type: String, required: true, enum: severities, default: 'Low' },
  status: { type: String, required: true, enum: statuses, default: 'Open' },
  reporterId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', immutable: true },
  guestContact: { type: guestContactSchema, select: false, immutable: true },
  trackingDigest: { type: String, select: false, immutable: true, match: /^[a-f0-9]{64}$/ },
  engineerId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  archivedAt: { type: Date, default: null },
  commentRevision: { type: Number, select: false },
}, {
  timestamps: true,
  toJSON: { transform: removePrivateFields },
  toObject: { transform: removePrivateFields },
});

incidentSchema.path('reporterId').required(function () { return !this.guestContact; });
incidentSchema.path('guestContact').validate(function (contact) { return !contact || !this.reporterId; });
incidentSchema.path('trackingDigest').required(function () { return Boolean(this.guestContact); });
incidentSchema.path('trackingDigest').validate(function (digest) { return !digest || Boolean(this.guestContact); });
incidentSchema.path('status').validate(function (status) { return !this.isNew || status === 'Open'; });

incidentSchema.index({ reference: 1 }, { unique: true });
for (const scope of [{}, { reporterId: 1 }, { engineerId: 1 }]) {
  for (const sortField of ['createdAt', 'updatedAt']) {
    incidentSchema.index({ ...scope, archivedAt: 1, [sortField]: -1, _id: -1 });
  }
}

export const Incident = mongoose.model('Incident', incidentSchema);

export function createIncidentRepository({ model = Incident, activities = IncidentActivity,
  transaction = (work) => model.db.transaction(work) } = {}) {
  const system = { actorType: 'system' };
  return {
    create: (fields, actor = system) => transaction(async (session) => {
      const [created] = await model.create([fields], { session });
      await persistActivity(activities, incidentEvents(null, created, actor), session);
      return created;
    }),
    findOne: (filter) => model.findOne(filter).lean().exec(),
    aggregate: (pipeline) => model.aggregate(pipeline).exec(),
    update: (filter, changes, actor = system) => transaction(async (session) => {
      const before = await model.findOne(filter).session(session).lean().exec();
      if (!before) return null;
      const after = await model.findOneAndUpdate({ ...filter, _id: before._id }, { $set: changes }, {
        returnDocument: 'after', runValidators: true, session,
      }).lean().exec();
      if (after) await persistActivity(activities, incidentEvents(before, after, actor), session);
      return after;
    }),
    async list(filter, { sort, skip, limit }) {
      const [items, total] = await Promise.all([
        model.find(filter).sort(sort).skip(skip).limit(limit).lean().exec(),
        model.countDocuments(filter).exec(),
      ]);
      return { items, total };
    },
  };
}

export const incidentRepository = createIncidentRepository();
