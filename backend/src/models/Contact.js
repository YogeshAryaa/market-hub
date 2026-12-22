import mongoose from 'mongoose';
const { Schema } = mongoose;
const consent = { status: { type: String, enum: ['granted', 'unknown', 'revoked'], default: 'unknown' }, source: String, at: Date };
const s = new Schema({
  user: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  firstName: { type: String, trim: true, maxlength: 100 },
  lastName: { type: String, trim: true, maxlength: 100 },
  email: { type: String, lowercase: true, trim: true },
  phone: { type: String, trim: true, maxlength: 40 },
  company: { type: String, trim: true, maxlength: 150 },
  industry: { type: String, trim: true, maxlength: 100 },
  location: { type: String, trim: true, maxlength: 150 },
  source: { type: String, trim: true, maxlength: 100 },
  tags: [{ type: String, trim: true }],
  lists: [{ type: Schema.Types.ObjectId, ref: 'ContactList' }],
  status: { type: String, enum: ['active', 'unsubscribed', 'blocked'], default: 'active' },
  consent: { email: consent, whatsapp: consent, instagram: consent, linkedin: consent },
  lastRepliedAt: Date,
  score: { type: Number, default: 0, index: true },
}, { timestamps: true });
s.index({ user: 1, email: 1 }, { unique: true, partialFilterExpression: { email: { $type: 'string' } } });
s.index({ user: 1, createdAt: -1 });
s.index({ user: 1, lists: 1 });
export const Contact = mongoose.model('Contact', s);
