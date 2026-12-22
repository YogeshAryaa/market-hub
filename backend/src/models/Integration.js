import mongoose from 'mongoose';
const { Schema } = mongoose;
const s = new Schema({
  user: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  provider: { type: String, enum: ['smtp'], default: 'smtp' },
  name: { type: String, required: true, trim: true },
  host: { type: String, required: true },
  port: { type: Number, required: true },
  secure: { type: Boolean, default: false },
  username: { type: String, required: true },
  encryptedPassword: { type: String, required: true },
  fromEmail: { type: String, required: true },
  fromName: String,
  dailyLimit: { type: Number, default: 400, min: 1 },
  isDefault: { type: Boolean, default: false },
  connectionStatus: { type: String, enum: ['connected', 'error'], default: 'connected' },
  verifiedAt: Date,
  warmupEnabled: { type: Boolean, default: false },
  warmupStartedAt: Date,
  imapEnabled: { type: Boolean, default: false },
  imapHost: String,
  imapPort: { type: Number, default: 993 },
  imapSecure: { type: Boolean, default: true },
  imapLastUid: { type: Number, default: 0 },
  imapLastCheckedAt: Date,
  imapError: String,
}, { timestamps: true });
export const Integration = mongoose.model('Integration', s);
