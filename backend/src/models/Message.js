import mongoose from 'mongoose';
const { Schema } = mongoose;
const s = new Schema({
  user: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  campaign: { type: Schema.Types.ObjectId, ref: 'Campaign', required: true },
  contact: { type: Schema.Types.ObjectId, ref: 'Contact', required: true },
  integration: { type: Schema.Types.ObjectId, ref: 'Integration' },
  channel: { type: String, default: 'email' },
  step: { type: Number, default: 0 },
  toEmail: { type: String, required: true },
  subject: String,
  body: String,
  variationIndex: { type: Number, default: 0 },
  status: { type: String, enum: ['queued', 'sending', 'sent', 'delivered', 'failed', 'bounced', 'skipped', 'cancelled', 'pending_approval'], default: 'queued', index: true },
  providerMessageId: String,
  error: String,
  attempts: { type: Number, default: 0 },
  sentAt: Date,
  deliveredAt: Date,
  repliedAt: Date,
  openedAt: Date,
  openCount: { type: Number, default: 0 },
  clickedAt: Date,
  clickCount: { type: Number, default: 0 },
  unsubscribedAt: Date,
}, { timestamps: true });
s.index({ campaign: 1, contact: 1, step: 1 }, { unique: true });
s.index({ campaign: 1, status: 1 });
s.index({ user: 1, sentAt: -1 });
s.index({ providerMessageId: 1 }, { sparse: true });
export const Message = mongoose.model('Message', s);
