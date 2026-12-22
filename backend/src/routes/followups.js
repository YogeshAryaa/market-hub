import { Router } from 'express';
import { z } from 'zod';
import { FollowUp } from '../models/FollowUp.js';
import { Campaign } from '../models/Campaign.js';
import { Message } from '../models/Message.js';
import { validate, validId } from '../middleware/index.js';
import { AppError, wrap, ok } from '../utils/http.js';
import { cleanHtml } from '../services/email/index.js';
import { enqueue } from '../queues/index.js';

const r = Router();
const oid = z.string().regex(/^[a-f\d]{24}$/i);
const fields = { delayDays: z.number().int().min(1).max(60), mode: z.enum(['auto', 'manual']), subject: z.string().trim().min(1).max(300), body: z.string().trim().min(1).max(100000) };

r.get('/', wrap(async (req, res) => {
  const q = { user: req.user._id }; if (req.query.campaign && /^[a-f\d]{24}$/i.test(req.query.campaign)) q.campaign = req.query.campaign;
  const items = await FollowUp.find(q).sort({ campaign: 1, step: 1 }).populate('campaign', 'name status').lean();
  const agg = await Message.aggregate([{ $match: { user: req.user._id, step: { $gt: 0 } } }, { $group: { _id: { c: '$campaign', s: '$step', st: '$status' }, n: { $sum: 1 } } }]);
  const m = {}; for (const a of agg) ((m[`${a._id.c}:${a._id.s}`] ||= {})[a._id.st] = a.n);
  ok(res, items.map((f) => ({ ...f, counts: m[`${f.campaign?._id}:${f.step}`] || {} })));
}));
r.get('/pending', wrap(async (req, res) => ok(res, await Message.find({ user: req.user._id, status: 'pending_approval' }).sort({ createdAt: 1 }).limit(200).populate('contact', 'firstName lastName email').populate('campaign', 'name').lean())));

r.post('/', validate(z.object({ campaign: oid, ...fields })), wrap(async (req, res) => {
  if (!(await Campaign.exists({ _id: req.body.campaign, user: req.user._id }))) throw new AppError(404, 'Campaign not found');
  const last = await FollowUp.findOne({ campaign: req.body.campaign }).sort({ step: -1 });
  const f = await FollowUp.create({ ...req.body, body: cleanHtml(req.body.body), user: req.user._id, step: (last?.step || 0) + 1 }); ok(res.status(201), f);
}));
r.put('/:id', validId('id'), validate(z.object({ ...fields, status: z.enum(['active', 'paused']) }).partial()), wrap(async (req, res) => {
  if (req.body.body) req.body.body = cleanHtml(req.body.body);
  const f = await FollowUp.findOneAndUpdate({ _id: req.params.id, user: req.user._id }, req.body, { new: true }); if (!f) throw new AppError(404, 'Follow-up not found'); ok(res, f);
}));
r.delete('/:id', validId('id'), wrap(async (req, res) => {
  const f = await FollowUp.findOneAndDelete({ _id: req.params.id, user: req.user._id }); if (!f) throw new AppError(404, 'Follow-up not found');
  await Message.updateMany({ campaign: f.campaign, step: f.step, status: { $in: ['queued', 'pending_approval'] } }, { status: 'cancelled' }); ok(res, { deleted: true });
}));
r.post('/messages/:id/approve', validId('id'), wrap(async (req, res) => {
  const m = await Message.findOneAndUpdate({ _id: req.params.id, user: req.user._id, status: 'pending_approval' }, { status: 'queued' }, { new: true });
  if (!m) throw new AppError(404, 'Nothing to approve'); await Campaign.updateOne({ _id: m.campaign, status: 'completed' }, { status: 'processing' }); await enqueue(m._id); ok(res, m);
}));
r.post('/messages/:id/reject', validId('id'), wrap(async (req, res) => {
  const m = await Message.findOneAndUpdate({ _id: req.params.id, user: req.user._id, status: 'pending_approval' }, { status: 'cancelled' }, { new: true });
  if (!m) throw new AppError(404, 'Nothing to reject'); ok(res, m);
}));
export default r;
