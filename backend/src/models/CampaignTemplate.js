import mongoose from 'mongoose';
const s = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  name: { type: String, required: true, trim: true, maxlength: 100 },
  category: { type: String, trim: true, maxlength: 50 },
  subject: { type: String, maxlength: 300, default: '' },
  body: { type: String, maxlength: 100000, default: '' },
}, { timestamps: true });
export const CampaignTemplate = mongoose.model('CampaignTemplate', s);
