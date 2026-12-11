import mongoose from 'mongoose';
import { severities, statuses } from '../incidents/workflow.js';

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

export const incidentRepository = {
  create: (fields) => Incident.create(fields),
  findOne: (filter) => Incident.findOne(filter).lean().exec(),
  update: (filter, changes) => Incident.findOneAndUpdate(filter, { $set: changes }, {
    returnDocument: 'after', runValidators: true,
  }).lean().exec(),
  async list(filter, { sort, skip, limit }) {
    const [items, total] = await Promise.all([
      Incident.find(filter).sort(sort).skip(skip).limit(limit).lean().exec(),
      Incident.countDocuments(filter).exec(),
    ]);
    return { items, total };
  },
};
