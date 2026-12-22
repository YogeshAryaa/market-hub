import { Router } from 'express';
import { z } from 'zod';
import mongoose from 'mongoose';
import { InboxMessage } from '../models/InboxMessage.js';
import { Integration } from '../models/Integration.js';
import { User } from '../models/User.js';
import { validate, validId } from '../middleware/index.js';
import { AppError, wrap, ok, page } from '../utils/http.js';
import { transportFor, toText } from '../services/email/index.js';
import { pollAll } from '../services/inbox/imap.js';

const r = Router();
r.get('/', wrap(async (req, res) => {
  const { page: p, limit, skip } = page(req.query); const q = { user: req.user._id };
  if (['reply', 'auto_reply', 'bounce', 'other'].includes(req.query.kind)) q.kind = req.query.kind;
  if (req.query.unread === 'true') q.read = false; if (req.query.direction) q.direction = req.query.direction;
  const [data, total, unread] = await Promise.all([InboxMessage.find(q).sort({ date: -1 }).skip(skip).limit(limit).select('-text').populate('contact', 'firstName lastName').populate('campaign', 'name').lean(), InboxMessage.countDocuments(q), InboxMessage.countDocuments({ user: req.user._id, direction: 'in', read: false })]);
  ok(res, data, { pagination: { page: p, limit, total, pages: Math.ceil(total / limit) }, unread });
}));
r.post('/poll', wrap(async (req, res) => {
  if (!(await Integration.exists({ user: req.user._id, imapEnabled: true }))) throw new AppError(400, 'Turn on reply detection (IMAP) for a sending account in Integrations first');
  ok(res, { newMessages: await pollAll(req.user._id) });
}));
r.get('/:id', validId('id'), wrap(async (req, res) => {
  const m = await InboxMessage.findOneAndUpdate({ _id: req.params.id, user: req.user._id }, { read: true }, { new: true }).populate('contact', 'firstName lastName email').populate('campaign', 'name').lean();
  if (!m) throw new AppError(404, 'Message not found');
  const thread = m.fromEmail ? await InboxMessage.find({ user: req.user._id, $or: [{ fromEmail: m.fromEmail }, { toEmail: m.fromEmail }] }).sort({ date: 1 }).limit(30).lean() : [m];
  ok(res, { message: m, thread });
}));
r.post('/:id/reply', validId('id'), validate(z.object({ body: z.string().trim().min(1).max(20000) })), wrap(async (req, res) => {
  const m = await InboxMessage.findOne({ _id: req.params.id, user: req.user._id, direction: 'in' }); if (!m) throw new AppError(404, 'Message not found');
  const integration = await Integration.findOne({ _id: m.integration, user: req.user._id }); if (!integration) throw new AppError(400, 'The account this arrived on was removed');
  const user = await User.findById(req.user._id).lean();
  const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const subject = /^re:/i.test(m.subject) ? m.subject : `Re: ${m.subject}`;
  let info; try { info = await transportFor(integration).sendMail({ from: { name: integration.fromName || user.senderName || user.name, address: integration.fromEmail }, to: m.fromEmail, subject, text: req.body.body, html: `<div style="font-family:Arial,sans-serif;font-size:15px;line-height:1.5">${esc(req.body.body).replace(/\n/g, '<br>')}</div>`, inReplyTo: m.messageIdHeader, references: m.messageIdHeader ? [m.messageIdHeader] : undefined }); }
  catch (e) { throw new AppError(502, `Could not send: ${e.message}`); }
  const out = await InboxMessage.create({ user: req.user._id, integration: integration._id, contact: m.contact, campaign: m.campaign, direction: 'out', kind: 'other', fromEmail: integration.fromEmail, toEmail: m.fromEmail, subject, text: req.body.body, messageIdHeader: info.messageId, inReplyTo: m.messageIdHeader, read: true });
  ok(res.status(201), out);
}));
r.post('/:id/read', validId('id'), validate(z.object({ read: z.boolean() })), wrap(async (req, res) => { await InboxMessage.updateOne({ _id: req.params.id, user: req.user._id }, { read: req.body.read }); ok(res, { read: req.body.read }); }));
r.delete('/:id', validId('id'), wrap(async (req, res) => { await InboxMessage.deleteOne({ _id: req.params.id, user: req.user._id }); ok(res, { deleted: true }); }));
export default r;
