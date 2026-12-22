import mongoose from 'mongoose';
const { Schema } = mongoose;
const s = new Schema({
  user: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  email: { type: String, required: true, lowercase: true },
  channel: { type: String, default: 'email' },
  reason: { type: String, enum: ['unsubscribed', 'bounced', 'complaint', 'manual', 'revoked'], default: 'manual' },
}, { timestamps: true });
s.index({ user: 1, email: 1, channel: 1 }, { unique: true });
export const Suppression = mongoose.model('Suppression', s);
