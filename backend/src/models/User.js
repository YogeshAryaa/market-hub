import mongoose from 'mongoose';
const s = new mongoose.Schema({
  name: { type: String, required: true, trim: true, maxlength: 100 },
  email: { type: String, required: true, unique: true, lowercase: true, trim: true },
  passwordHash: { type: String, required: true },
  role: { type: String, enum: ['user', 'admin'], default: 'user' },
  senderName: { type: String, trim: true, maxlength: 100 },
  businessName: { type: String, trim: true, maxlength: 150 },
  physicalAddress: { type: String, trim: true, maxlength: 300 },
  resetTokenHash: String,
  resetExpires: Date,
}, { timestamps: true });
export const User = mongoose.model('User', s);
