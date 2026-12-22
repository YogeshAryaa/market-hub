import { Router } from 'express';
import { z } from 'zod';
import mongoose from 'mongoose';
import { Campaign } from '../models/Campaign.js';
import { Message } from '../models/Message.js';
import { Integration } from '../models/Integration.js';
import { ContactList } from '../models/ContactList.js';
import { FollowUp } from '../models/FollowUp.js';
import { User } from '../models/User.js';
import { logActivity } from '../models/ActivityLog.js';
import { validate, validId } from '../middleware/index.js';
import { AppError, wrap, ok, page } from '../utils/http.js';
import { audienceFor, startCampaign, requeueCampaign } from '../services/campaigns/engine.js';
import { sendEmail, cleanHtml } from '../services/email/index.js';
import { personalize, variablesFor, findUnknownVariables } from '../utils/personalize.js';
import { analyzeContent } from '../utils/contentCheck.js';

const r = Router();
const oid = z.string().regex(/^[a-f\d]{24}$/i);
const variation = z.object({ subject: z.string().max(300), body: z.string().max(100000) });
const body = z.object({
  name: z.string().trim().min(1).max(150), subject: z.string().max(300).default(''), body: z.string().max(100000).default(''),
  variations: z.array(variation).max(12).default([]), trackOpens: z.boolean().default(false), trackClicks: z.boolean().default(false), list: oid.nullable().optional(), integration: oid.nullable().optional(),
  sendAt: z.string().datetime().nullable().optional(), ratePerMinute: z.number().int().min(1).max(120).default(20),
});
const editable = ['draft', 'scheduled'];
const own = async (req) => { const c = await Campaign.findOne({ _id: req.params.id, user: req.user._id }); if (!c) throw new AppError(404, 'Campaign not found'); return c; };
const checkRefs = async (req, b) => {
  if (b.list && !(await ContactList.exists({ _id: b.list, user: req.user._id }))) throw new AppError(400, 'List not found');
  if (b.integration && !(await Integration.exists({ _id: b.integration, user: req.user._id }))) throw new AppError(400, 'Sending account not found');
};

r.get('/', wrap(async (req, res) => {
  const { page: p, limit, skip } = page(req.query); const q = { user: req.user._id };
  if (req.query.status) q.status = String(req.query.status);
  const [data, total] = await Promise.all([Campaign.find(q).sort({ createdAt: -1 }).skip(skip).limit(limit).populate('list', 'name').select('-body -variations').lean(), Campaign.countDocuments(q)]);
  const ids = data.map((c) => c._id);
  const agg = await Message.aggregate([{ $match: { campaign: { $in: ids }, step: 0 } }, { $group: { _id: { c: '$campaign', s: '$status' }, n: { $sum: 1 } } }]);
  const by = {}; for (const a of agg) (by[a._id.c] ||= {})[a._id.s] = a.n;
  ok(res, data.map((c) => ({ ...c, counts: by[c._id] || {} })), { pagination: { page: p, limit, total, pages: Math.ceil(total / limit) } });
}));

r.get('/audience', wrap(async (req, res) => {
  const listId = req.query.listId && /^[a-f\d]{24}$/i.test(req.query.listId) ? req.query.listId : null;
  const a = await audienceFor(req.user._id, listId);
  ok(res, { total: a.total, eligible: a.eligible.length, excluded: a.excluded, recentlyContacted: a.recentlyContacted });
}));

r.post('/check-content', validate(z.object({ subject: z.string().max(300), body: z.string().max(100000) })), (req, res) => {
  const result = analyzeContent(req.body.subject, req.body.body);
  const unknown = findUnknownVariables(req.body.subject + req.body.body);
  if (unknown.length) result.issues.unshift({ level: 'warn', message: `Unknown variables will be left blank: ${unknown.join(', ')}` });
  ok(res, result);
});

r.post('/test-email', validate(z.object({ to: z.string().email(), subject: z.string().min(1).max(300), body: z.string().min(1), integration: oid.nullable().optional() })), wrap(async (req, res) => {
  const integration = req.body.integration ? await Integration.findOne({ _id: req.body.integration, user: req.user._id }) : (await Integration.findOne({ user: req.user._id, isDefault: true })) || (await Integration.findOne({ user: req.user._id }));
  if (!integration) throw new AppError(400, 'Connect an SMTP sending account in Integrations first');
  const user = await User.findById(req.user._id).lean();
  const vars = variablesFor({ firstName: 'Alex', lastName: 'Sample', company: 'Sample Co', industry: 'Retail', location: 'Your city', email: req.body.to }, user);
  try {
    await sendEmail({ integration, user, to: req.body.to, subject: `[TEST] ${personalize(req.body.subject, vars)}`, body: cleanHtml(personalize(req.body.body, vars, { html: true })) });
  } catch (e) { throw new AppError(502, `The SMTP server rejected the test: ${e.message}`); }
  ok(res, { sent: true });
}));

r.post('/', validate(body), wrap(async (req, res) => {
  await checkRefs(req, req.body);
  const c = await Campaign.create({ ...req.body, user: req.user._id, body: cleanHtml(req.body.body), variations: req.body.variations.map((v) => ({ subject: v.subject, body: cleanHtml(v.body) })) });
  logActivity(req.user._id, 'campaign.create', 'campaign', c._id); ok(res.status(201), c);
}));

r.get('/:id', validId('id'), wrap(async (req, res) => {
  const c = await Campaign.findOne({ _id: req.params.id, user: req.user._id }).populate('list', 'name').lean(); if (!c) throw new AppError(404, 'Campaign not found');
  const agg = await Message.aggregate([{ $match: { campaign: c._id } }, { $group: { _id: { s: '$status', v: '$variationIndex', st: '$step' }, n: { $sum: 1 }, replies: { $sum: { $cond: [{ $ifNull: ['$repliedAt', false] }, 1, 0] } }, unsubs: { $sum: { $cond: [{ $ifNull: ['$unsubscribedAt', false] }, 1, 0] } }, opens: { $sum: { $cond: [{ $ifNull: ['$openedAt', false] }, 1, 0] } }, clicks: { $sum: { $cond: [{ $ifNull: ['$clickedAt', false] }, 1, 0] } } } }]);
  const counts = {}; const byVariation = {}; let replies = 0; let unsubscribes = 0; let opens = 0; let clicks = 0;
  for (const a of agg) {
    counts[a._id.s] = (counts[a._id.s] || 0) + a.n; replies += a.replies; unsubscribes += a.unsubs; opens += a.opens; clicks += a.clicks;
    if (a._id.st === 0) { const v = (byVariation[a._id.v] ||= { variation: a._id.v, total: 0, sent: 0, replies: 0, unsubscribes: 0, opens: 0, clicks: 0 }); v.total += a.n; v.opens += a.opens; v.clicks += a.clicks; if (['sent', 'delivered'].includes(a._id.s)) v.sent += a.n; v.replies += a.replies; v.unsubscribes += a.unsubs; }
  }
  ok(res, { ...c, counts, replies, unsubscribes, opens, clicks, byVariation: Object.values(byVariation) });
}));

r.get('/:id/messages', validId('id'), wrap(async (req, res) => {
  const { page: p, limit, skip } = page(req.query); const q = { campaign: req.params.id, user: req.user._id };
  if (req.query.status) q.status = String(req.query.status);
  if (req.query.step !== undefined) q.step = Number(req.query.step) || 0;
  const [data, total] = await Promise.all([Message.find(q).sort({ createdAt: 1 }).skip(skip).limit(limit).select('-body').populate('contact', 'firstName lastName email').lean(), Message.countDocuments(q)]);
  ok(res, data, { pagination: { page: p, limit, total, pages: Math.ceil(total / limit) } });
}));

r.put('/:id', validId('id'), validate(body), wrap(async (req, res) => {
  const c = await own(req); if (!editable.includes(c.status)) throw new AppError(409, 'Only draft or scheduled campaigns can be edited');
  await checkRefs(req, req.body);
  Object.assign(c, { ...req.body, body: cleanHtml(req.body.body), variations: req.body.variations.map((v) => ({ subject: v.subject, body: cleanHtml(v.body) })), sendAt: req.body.sendAt ? new Date(req.body.sendAt) : undefined });
  await c.save(); ok(res, c);
}));

r.delete('/:id', validId('id'), wrap(async (req, res) => {
  const c = await own(req); if (!['draft', 'cancelled', 'completed', 'failed'].includes(c.status)) throw new AppError(409, 'Cancel the campaign before deleting it');
  await Promise.all([c.deleteOne(), Message.deleteMany({ campaign: c._id }), FollowUp.deleteMany({ campaign: c._id })]); ok(res, { deleted: true });
}));

r.post('/:id/duplicate', validId('id'), wrap(async (req, res) => {
  const c = (await own(req)).toObject();
  const d = await Campaign.create({ trackOpens: c.trackOpens, trackClicks: c.trackClicks, user: c.user, name: `${c.name} (copy)`, subject: c.subject, body: c.body, variations: c.variations, list: c.list, integration: c.integration, ratePerMinute: c.ratePerMinute });
  ok(res.status(201), d);
}));

r.post('/:id/start', validId('id'), validate(z.object({ sendAt: z.string().datetime().nullable().optional() })), wrap(async (req, res) => {
  const c = await own(req); if (!editable.includes(c.status)) throw new AppError(409, `Campaign is already ${c.status}`);
  const when = req.body.sendAt ? new Date(req.body.sendAt) : c.sendAt && c.sendAt > new Date() ? c.sendAt : null;
  if (when && when.getTime() > Date.now() + 30000) {
    // validate now so errors surface immediately, but only enqueue at the scheduled time
    const a = await audienceFor(req.user._id, c.list); if (!a.eligible.length) throw new AppError(400, 'No eligible recipients for this audience');
    c.sendAt = when; c.status = 'scheduled'; await c.save(); logActivity(req.user._id, 'campaign.schedule', 'campaign', c._id); return ok(res, { status: 'scheduled', sendAt: when });
  }
  const out = await startCampaign(c); logActivity(req.user._id, 'campaign.start', 'campaign', c._id, out); ok(res, { status: 'processing', ...out });
}));

r.post('/:id/pause', validId('id'), wrap(async (req, res) => {
  const c = await own(req); if (!['processing', 'queued', 'scheduled'].includes(c.status)) throw new AppError(409, 'Only running or scheduled campaigns can be paused');
  c.status = 'paused'; await c.save(); ok(res, { status: 'paused' });
}));
r.post('/:id/resume', validId('id'), wrap(async (req, res) => {
  const c = await own(req); if (c.status !== 'paused') throw new AppError(409, 'Campaign is not paused');
  if (!c.startedAt) { c.status = 'scheduled'; await c.save(); return ok(res, { status: 'scheduled' }); }
  c.status = 'processing'; c.pauseReason = undefined; await c.save(); const n = await requeueCampaign(c); ok(res, { status: 'processing', requeued: n });
}));
r.post('/:id/cancel', validId('id'), wrap(async (req, res) => {
  const c = await own(req); if (['completed', 'cancelled'].includes(c.status)) throw new AppError(409, `Campaign is already ${c.status}`);
  c.status = 'cancelled'; await c.save();
  const x = await Message.updateMany({ campaign: c._id, status: { $in: ['queued', 'pending_approval'] } }, { status: 'cancelled' }); ok(res, { status: 'cancelled', messagesCancelled: x.modifiedCount });
}));
r.post('/messages/:mid/replied', validId('mid'), wrap(async (req, res) => {
  const m = await Message.findOneAndUpdate({ _id: req.params.mid, user: req.user._id }, { repliedAt: new Date() }, { new: true }); if (!m) throw new AppError(404, 'Message not found');
  await Message.updateMany({ campaign: m.campaign, contact: m.contact, step: { $gt: 0 }, status: { $in: ['queued', 'pending_approval'] } }, { status: 'cancelled' }); ok(res, m);
}));
export default r;
