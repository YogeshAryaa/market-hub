import { Router } from 'express';
import mongoose from 'mongoose';
import { Contact } from '../models/Contact.js';
import { Campaign } from '../models/Campaign.js';
import { Message } from '../models/Message.js';
import { ActivityLog } from '../models/ActivityLog.js';
import { validId } from '../middleware/index.js';
import { AppError, wrap, ok } from '../utils/http.js';

const r = Router();
const range = (q) => {
  const to = q.to ? new Date(q.to) : new Date(); const from = q.from ? new Date(q.from) : new Date(Date.now() - 30 * 864e5);
  if (isNaN(from) || isNaN(to)) throw new AppError(400, 'Invalid date range'); to.setHours(23, 59, 59, 999); return { from, to };
};
const sentLike = ['sent', 'delivered'];

r.get('/dashboard', wrap(async (req, res) => {
  const u = req.user._id; const { from, to } = range(req.query);
  const mf = { user: u, createdAt: { $gte: from, $lte: to } };
  if (req.query.campaign && mongoose.isValidObjectId(req.query.campaign)) mf.campaign = new mongoose.Types.ObjectId(req.query.campaign);
  const [contacts, campaigns, active, unsubscribed, byStatus, replies, opened, clicked, daily, recent] = await Promise.all([
    Contact.countDocuments({ user: u }), Campaign.countDocuments({ user: u }), Campaign.countDocuments({ user: u, status: { $in: ['processing', 'queued', 'scheduled'] } }),
    Contact.countDocuments({ user: u, status: 'unsubscribed' }),
    Message.aggregate([{ $match: mf }, { $group: { _id: '$status', n: { $sum: 1 } } }]),
    Message.countDocuments({ ...mf, repliedAt: { $ne: null } }),
    Message.countDocuments({ ...mf, openedAt: { $ne: null } }), Message.countDocuments({ ...mf, clickedAt: { $ne: null } }),
    Message.aggregate([{ $match: { ...mf, sentAt: { $ne: null } } }, { $group: { _id: { $dateToString: { format: '%Y-%m-%d', date: '$sentAt' } }, sent: { $sum: 1 }, bounced: { $sum: { $cond: [{ $eq: ['$status', 'bounced'] }, 1, 0] } } } }, { $sort: { _id: 1 } }]),
    ActivityLog.find({ user: u }).sort({ createdAt: -1 }).limit(10).lean(),
  ]);
  const s = Object.fromEntries(byStatus.map((x) => [x._id, x.n]));
  const sent = (s.sent || 0) + (s.delivered || 0);
  ok(res, {
    totals: { contacts, campaigns, activeCampaigns: active, unsubscribed, sent, delivered: s.delivered || 0, bounced: s.bounced || 0, failed: s.failed || 0, queued: s.queued || 0, replies, opened, clicked },
    note: 'SMTP only confirms the server accepted a message. "Delivered" appears only when your provider sends delivery webhooks. Opens and clicks are counted only for campaigns where you enabled tracking, and opens are estimates (Apple Mail and some scanners preload images).',
    daily: daily.map((d) => ({ date: d._id, sent: d.sent, bounced: d.bounced })), recentActivity: recent,
  });
}));

r.get('/channels', wrap(async (req, res) => {
  const agg = await Message.aggregate([{ $match: { user: req.user._id } }, { $group: { _id: '$status', n: { $sum: 1 } } }]);
  const s = Object.fromEntries(agg.map((x) => [x._id, x.n]));
  ok(res, [{ channel: 'email', connected: true, sent: (s.sent || 0) + (s.delivered || 0), bounced: s.bounced || 0, failed: s.failed || 0 },
    { channel: 'whatsapp', connected: false }, { channel: 'instagram', connected: false }, { channel: 'linkedin', connected: false }]);
}));

r.get('/campaigns', wrap(async (req, res) => {
  const cs = await Campaign.find({ user: req.user._id }).sort({ createdAt: -1 }).limit(20).select('name status createdAt').lean();
  const agg = await Message.aggregate([{ $match: { campaign: { $in: cs.map((c) => c._id) }, step: 0 } }, { $group: { _id: '$campaign', total: { $sum: 1 }, sent: { $sum: { $cond: [{ $in: ['$status', sentLike] }, 1, 0] } }, bounced: { $sum: { $cond: [{ $eq: ['$status', 'bounced'] }, 1, 0] } }, failed: { $sum: { $cond: [{ $eq: ['$status', 'failed'] }, 1, 0] } }, replies: { $sum: { $cond: [{ $ifNull: ['$repliedAt', false] }, 1, 0] } }, opens: { $sum: { $cond: [{ $ifNull: ['$openedAt', false] }, 1, 0] } }, clicks: { $sum: { $cond: [{ $ifNull: ['$clickedAt', false] }, 1, 0] } }, unsubs: { $sum: { $cond: [{ $ifNull: ['$unsubscribedAt', false] }, 1, 0] } } } }]);
  const m = new Map(agg.map((a) => [String(a._id), a]));
  ok(res, cs.map((c) => ({ ...c, ...(m.get(String(c._id)) || { total: 0, sent: 0, bounced: 0, failed: 0, replies: 0, unsubs: 0, opens: 0, clicks: 0 }) })));
}));
r.get('/campaigns/:id', validId('id'), wrap(async (req, res) => {
  const c = await Campaign.findOne({ _id: req.params.id, user: req.user._id }).select('name status').lean(); if (!c) throw new AppError(404, 'Campaign not found');
  const daily = await Message.aggregate([{ $match: { campaign: c._id, sentAt: { $ne: null } } }, { $group: { _id: { $dateToString: { format: '%Y-%m-%d', date: '$sentAt' } }, sent: { $sum: 1 } } }, { $sort: { _id: 1 } }]);
  ok(res, { campaign: c, daily: daily.map((d) => ({ date: d._id, sent: d.sent })) });
}));
export default r;
