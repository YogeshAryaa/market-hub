import mongoose from 'mongoose';
const { Schema } = mongoose;
const s = new Schema({
  user: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  name: { type: String, required: true, trim: true, maxlength: 150 },
  channel: { type: String, enum: ['email'], default: 'email' },
  subject: { type: String, trim: true, maxlength: 300 },
  body: { type: String, maxlength: 100000 },
  variations: [{ subject: String, body: String, _id: false }],
  list: { type: Schema.Types.ObjectId, ref: 'ContactList', default: null },
  integration: { type: Schema.Types.ObjectId, ref: 'Integration' },
  sendAt: Date,
  ratePerMinute: { type: Number, default: 20, min: 1, max: 120 },
  status: { type: String, enum: ['draft', 'scheduled', 'queued', 'processing', 'paused', 'completed', 'cancelled', 'failed'], default: 'draft', index: true },
  trackOpens: { type: Boolean, default: false },
  trackClicks: { type: Boolean, default: false },
  pauseReason: String,
  startedAt: Date,
  completedAt: Date,
}, { timestamps: true });
s.index({ user: 1, createdAt: -1 });
export const Campaign = mongoose.model('Campaign', s);
