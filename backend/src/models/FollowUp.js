import mongoose from 'mongoose';
const { Schema } = mongoose;
const s = new Schema({
  user: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  campaign: { type: Schema.Types.ObjectId, ref: 'Campaign', required: true, index: true },
  step: { type: Number, required: true, min: 1 },
  delayDays: { type: Number, required: true, min: 1, max: 60 },
  mode: { type: String, enum: ['auto', 'manual'], default: 'manual' },
  subject: { type: String, required: true },
  body: { type: String, required: true },
  status: { type: String, enum: ['active', 'paused'], default: 'active' },
}, { timestamps: true });
s.index({ campaign: 1, step: 1 }, { unique: true });
export const FollowUp = mongoose.model('FollowUp', s);
