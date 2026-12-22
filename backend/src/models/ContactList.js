import mongoose from 'mongoose';
const s = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  name: { type: String, required: true, trim: true, maxlength: 100 },
  description: { type: String, trim: true, maxlength: 300 },
}, { timestamps: true });
s.index({ user: 1, name: 1 }, { unique: true });
export const ContactList = mongoose.model('ContactList', s);
