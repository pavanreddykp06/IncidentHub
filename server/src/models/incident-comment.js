import mongoose from 'mongoose';
import { persistActivity } from '../incidents/activity.js';
import { Incident } from './incident.js';
import { IncidentActivity } from './incident-activity.js';
import { User } from './user.js';

const commentSchema = new mongoose.Schema({
  reference: { type: String, required: true },
  authorId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  content: { type: String, required: true, trim: true, maxlength: 2000 },
}, { timestamps: true });

commentSchema.index({ reference: 1, createdAt: -1, _id: -1 });
export const IncidentComment = mongoose.model('IncidentComment', commentSchema);

export function createCommentRepository({ incidents = Incident, comments = IncidentComment,
  users = User, activities = IncidentActivity, transaction = (work) => comments.db.transaction(work) } = {}) {
  return {
    create(filter, content, actor) {
      return transaction(async (session) => {
        const guard = await incidents.updateOne(filter, { $inc: { commentRevision: 1 } },
          { session, timestamps: false }).exec();
        if (guard.matchedCount === 0) return null;

        const author = await users.findById(actor.actorId).select('_id name').session(session).lean().exec();
        const [comment] = await comments.create([{
          reference: filter.reference, authorId: actor.actorId, content,
        }], { session });
        await persistActivity(activities, [{ reference: filter.reference, ...actor, action: 'comment_created',
          next: { commentId: comment._id } }], session);
        return { ...comment.toObject(), author: author ?? { _id: actor.actorId } };
      });
    },
    async list(reference, { skip, limit }) {
      const filter = { reference };
      const [items, total] = await Promise.all([
        comments.find(filter).sort({ createdAt: -1, _id: -1 }).skip(skip).limit(limit)
          .populate({ path: 'authorId', select: '_id name', transform: (author, id) => author ?? { _id: id } })
          .lean().exec(),
        comments.countDocuments(filter).exec(),
      ]);
      return { items: items.map((item) => ({ ...item, author: item.authorId })), total };
    },
  };
}

export const commentRepository = createCommentRepository();
