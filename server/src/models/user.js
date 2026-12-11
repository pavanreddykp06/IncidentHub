import mongoose from 'mongoose';

export const roles = Object.freeze(['Admin', 'Engineer', 'Reporter']);

function removePasswordHash(_document, result) {
  delete result.passwordHash;
  return result;
}

const userSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true, maxlength: 100 },
  email: { type: String, required: true, trim: true, lowercase: true, maxlength: 254 },
  passwordHash: { type: String, required: true, select: false },
  role: { type: String, required: true, enum: roles },
  active: { type: Boolean, required: true, default: true },
}, {
  timestamps: true,
  toJSON: { transform: removePasswordHash },
  toObject: { transform: removePasswordHash },
});

userSchema.index({ email: 1 }, { unique: true });

export const User = mongoose.model('User', userSchema);

export const userRepository = {
  create: (fields) => User.create(fields),
  findForSignIn: (email) => User.findOne({ email }).select('+passwordHash').lean().exec(),
  findActiveById: (id) => User.findOne({ _id: id, active: true }).lean().exec(),
};
