import mongoose from 'mongoose';
const s = new mongoose.Schema({
  eventId: { type: String, required: true, unique: true },
  provider: String,
  type: String,
  payload: mongoose.Schema.Types.Mixed,
}, { timestamps: true });
s.index({ createdAt: 1 }, { expireAfterSeconds: 60 * 60 * 24 * 30 });
export const WebhookEvent = mongoose.model('WebhookEvent', s);
