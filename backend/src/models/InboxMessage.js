import mongoose from 'mongoose';
const { Schema } = mongoose;
const s = new Schema({
  user: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  integration: { type: Schema.Types.ObjectId, ref: 'Integration' },
  contact: { type: Schema.Types.ObjectId, ref: 'Contact' },
  message: { type: Schema.Types.ObjectId, ref: 'Message' },
  campaign: { type: Schema.Types.ObjectId, ref: 'Campaign' },
  direction: { type: String, enum: ['in', 'out'], default: 'in' },
  kind: { type: String, enum: ['reply', 'auto_reply', 'bounce', 'other'], default: 'other' },
  fromEmail: String, fromName: String, toEmail: String,
  subject: String, text: { type: String, maxlength: 30000 },
  messageIdHeader: String, inReplyTo: String,
  date: { type: Date, default: Date.now },
  read: { type: Boolean, default: false },
}, { timestamps: true });
s.index({ user: 1, date: -1 });
s.index({ user: 1, messageIdHeader: 1 }, { unique: true, partialFilterExpression: { messageIdHeader: { $type: 'string' } } });
export const InboxMessage = mongoose.model('InboxMessage', s);
