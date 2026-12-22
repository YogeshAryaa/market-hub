import mongoose from 'mongoose';
const s = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  action: { type: String, required: true },
  resource: String,
  resourceId: String,
  meta: mongoose.Schema.Types.Mixed,
}, { timestamps: { createdAt: true, updatedAt: false } });
s.index({ user: 1, createdAt: -1 });
export const ActivityLog = mongoose.model('ActivityLog', s);
export const logActivity = (user, action, resource, resourceId, meta) =>
  ActivityLog.create({ user, action, resource, resourceId: resourceId ? String(resourceId) : undefined, meta }).catch(() => {});
