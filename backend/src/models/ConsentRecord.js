import mongoose from 'mongoose';
const { Schema } = mongoose;
const s = new Schema({
  user: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  contact: { type: Schema.Types.ObjectId, ref: 'Contact', required: true, index: true },
  channel: { type: String, enum: ['email', 'whatsapp', 'instagram', 'linkedin'], required: true },
  status: { type: String, enum: ['granted', 'revoked', 'unknown'], required: true },
  source: String,
}, { timestamps: true });
export const ConsentRecord = mongoose.model('ConsentRecord', s);
