import mongoose from 'mongoose';

const valuesSchema = new mongoose.Schema({
  title: String,
  description: String,
  category: String,
  severity: String,
  status: String,
  engineerId: mongoose.Schema.Types.ObjectId,
  archivedAt: Date,
  commentId: mongoose.Schema.Types.ObjectId,
}, { _id: false, strict: 'throw' });

const activitySchema = new mongoose.Schema({
  reference: { type: String, required: true },
  action: { type: String, required: true, enum: ['created', 'assigned', 'reassigned', 'metadata_edited',
    'severity_changed', 'status_changed', 'reopened', 'archived', 'restored', 'comment_created'] },
  actorType: { type: String, required: true, enum: ['account', 'guest', 'system'] },
  actorId: { type: mongoose.Schema.Types.ObjectId, required() { return this.actorType === 'account'; } },
  previous: valuesSchema,
  next: valuesSchema,
  createdAt: { type: Date, required: true, default: Date.now },
});

activitySchema.index({ reference: 1, createdAt: -1, _id: -1 });
export const IncidentActivity = mongoose.model('IncidentActivity', activitySchema);

export const activityRepository = {
  async list(reference, { skip, limit }) {
    const filter = { reference };
    const [items, total] = await Promise.all([
      IncidentActivity.find(filter).sort({ createdAt: -1, _id: -1 }).skip(skip).limit(limit).lean().exec(),
      IncidentActivity.countDocuments(filter).exec(),
    ]);
    return { items, total };
  },
};
