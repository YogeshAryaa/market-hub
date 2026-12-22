import { Message } from '../../models/Message.js';
import { Contact } from '../../models/Contact.js';
// Simple, transparent engagement score built only from signals we can measure.
export function computeScore({ opens = 0, clicks = 0, replies = 0, bounced = 0, unsubscribed = false }) {
  if (unsubscribed) return -100;
  return Math.min(opens, 5) * 3 + Math.min(clicks, 3) * 10 + (replies > 0 ? 40 : 0) - (bounced > 0 ? 50 : 0);
}
export const scoreLabel = (s) => (s < 0 ? 'Do not contact' : s >= 40 ? 'Hot' : s >= 15 ? 'Warm' : 'Cold');
export async function recomputeScore(userId, contactId) {
  const [a] = await Message.aggregate([{ $match: { user: userId, contact: contactId } }, { $group: { _id: null,
    opens: { $sum: { $cond: [{ $ifNull: ['$openedAt', false] }, 1, 0] } }, clicks: { $sum: { $cond: [{ $ifNull: ['$clickedAt', false] }, 1, 0] } },
    replies: { $sum: { $cond: [{ $ifNull: ['$repliedAt', false] }, 1, 0] } }, bounced: { $sum: { $cond: [{ $eq: ['$status', 'bounced'] }, 1, 0] } } } }]);
  const c = await Contact.findOne({ _id: contactId, user: userId }).select('status'); if (!c) return 0;
  const score = computeScore({ ...(a || {}), unsubscribed: c.status === 'unsubscribed' });
  await Contact.updateOne({ _id: contactId }, { score }); return score;
}
