import { Router } from 'express';
import { z } from 'zod';
import multer from 'multer';
import path from 'node:path';
import { Contact } from '../models/Contact.js';
import { ContactList } from '../models/ContactList.js';
import { ConsentRecord } from '../models/ConsentRecord.js';
import { Suppression } from '../models/SuppressionList.js';
import { Message } from '../models/Message.js';
import { logActivity } from '../models/ActivityLog.js';
import { validate, validId } from '../middleware/index.js';
import { AppError, wrap, ok, page, esc } from '../utils/http.js';
import { parseSheet, suggestMapping, importContacts, toSheetBuffer } from '../services/contacts/importer.js';

const r = Router();
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 5 * 1024 * 1024, files: 1 },
  fileFilter: (req, file, cb) => (['.csv', '.xlsx', '.xls'].includes(path.extname(file.originalname).toLowerCase()) ? cb(null, true) : cb(new AppError(400, 'Only .csv, .xlsx or .xls files are allowed'))) });

const opt = (n) => z.string().trim().max(n).optional();
const contactBody = z.object({
  firstName: opt(100), lastName: opt(100), email: z.string().trim().toLowerCase().email().optional().or(z.literal('')),
  phone: opt(40), company: opt(150), industry: opt(100), location: opt(150), source: opt(100),
  tags: z.array(z.string().trim().min(1).max(40)).max(30).optional(),
  emailConsent: z.enum(['granted', 'unknown', 'revoked']).optional(), consentSource: opt(200),
});
const clean = (b) => { const o = {}; for (const [k, v] of Object.entries(b)) if (v !== '' && v !== undefined) o[k] = v; return o; };

r.get('/', wrap(async (req, res) => {
  const { page: p, limit, skip } = page(req.query);
  const q = { user: req.user._id }; const s = req.query;
  if (s.q) { const re = new RegExp(esc(String(s.q).slice(0, 80)), 'i'); q.$or = [{ firstName: re }, { lastName: re }, { email: re }, { company: re }, { phone: re }]; }
  for (const f of ['industry', 'location', 'company']) if (s[f]) q[f] = new RegExp(esc(String(s[f]).slice(0, 80)), 'i');
  if (s.tag) q.tags = String(s.tag);
  if (s.list && /^[a-f\d]{24}$/i.test(s.list)) q.lists = s.list;
  if (['active', 'unsubscribed', 'blocked'].includes(s.status)) q.status = s.status;
  if (['granted', 'unknown', 'revoked'].includes(s.consent)) q['consent.email.status'] = s.consent;
  const [data, total] = await Promise.all([Contact.find(q).sort(s.sort === 'score' ? { score: -1, createdAt: -1 } : { createdAt: -1 }).skip(skip).limit(limit).lean(), Contact.countDocuments(q)]);
  ok(res, data, { pagination: { page: p, limit, total, pages: Math.ceil(total / limit) } });
}));

r.post('/', validate(contactBody), wrap(async (req, res) => {
  const { emailConsent, consentSource, ...b } = clean(req.body);
  if (!b.email && !b.phone) throw new AppError(400, 'Provide at least an email or a phone number');
  if (b.email && await Contact.exists({ user: req.user._id, email: b.email })) throw new AppError(409, 'A contact with this email already exists');
  const c = await Contact.create({ ...b, user: req.user._id, source: b.source || 'manual', consent: { email: { status: emailConsent || 'unknown', source: consentSource || 'manual entry', at: emailConsent ? new Date() : undefined } } });
  if (emailConsent && emailConsent !== 'unknown') await ConsentRecord.create({ user: req.user._id, contact: c._id, channel: 'email', status: emailConsent, source: consentSource || 'manual entry' });
  logActivity(req.user._id, 'contact.create', 'contact', c._id);
  ok(res.status(201), c);
}));

// --- import / export (declared before /:id) ---
r.post('/import/preview', upload.single('file'), wrap(async (req, res) => {
  if (!req.file) throw new AppError(400, 'Choose a file to upload');
  const { headers, rows } = parseSheet(req.file.buffer);
  ok(res, { headers, sample: rows.slice(0, 5), totalRows: rows.length, suggestedMapping: suggestMapping(headers) });
}));
r.post('/import', upload.single('file'), wrap(async (req, res) => {
  if (!req.file) throw new AppError(400, 'Choose a file to upload');
  let mapping; try { mapping = JSON.parse(req.body.mapping || '{}'); } catch { throw new AppError(400, 'Invalid column mapping'); }
  let listId = req.body.listId || null;
  if (listId && !(await ContactList.exists({ _id: listId, user: req.user._id }))) throw new AppError(400, 'List not found');
  const result = await importContacts({ userId: req.user._id, buffer: req.file.buffer, mapping, consentGranted: req.body.consentConfirmed === 'true', listId, source: req.body.source });
  logActivity(req.user._id, 'contact.import', 'contact', null, { imported: result.imported });
  ok(res, result);
}));
r.get('/export', wrap(async (req, res) => {
  const fmt = req.query.format === 'xlsx' ? 'xlsx' : 'csv';
  const q = { user: req.user._id }; if (req.query.list && /^[a-f\d]{24}$/i.test(req.query.list)) q.lists = req.query.list;
  const buf = toSheetBuffer(await Contact.find(q).lean(), fmt);
  res.setHeader('Content-Type', fmt === 'xlsx' ? 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' : 'text/csv');
  res.setHeader('Content-Disposition', `attachment; filename="contacts.${fmt}"`); res.send(buf);
}));
r.post('/bulk-delete', validate(z.object({ ids: z.array(z.string().regex(/^[a-f\d]{24}$/i)).min(1).max(500) })), wrap(async (req, res) => {
  const r2 = await Contact.deleteMany({ _id: { $in: req.body.ids }, user: req.user._id }); ok(res, { deleted: r2.deletedCount });
}));
r.post('/bulk-list', validate(z.object({ ids: z.array(z.string().regex(/^[a-f\d]{24}$/i)).min(1).max(500), listId: z.string().regex(/^[a-f\d]{24}$/i), action: z.enum(['add', 'remove']).default('add') })), wrap(async (req, res) => {
  if (!(await ContactList.exists({ _id: req.body.listId, user: req.user._id }))) throw new AppError(404, 'List not found');
  const op = req.body.action === 'add' ? { $addToSet: { lists: req.body.listId } } : { $pull: { lists: req.body.listId } };
  const x = await Contact.updateMany({ _id: { $in: req.body.ids }, user: req.user._id }, op); ok(res, { updated: x.modifiedCount });
}));

r.get('/:id', validId('id'), wrap(async (req, res) => {
  const c = await Contact.findOne({ _id: req.params.id, user: req.user._id }).lean(); if (!c) throw new AppError(404, 'Contact not found'); ok(res, c);
}));
r.get('/:id/history', validId('id'), wrap(async (req, res) => {
  if (!(await Contact.exists({ _id: req.params.id, user: req.user._id }))) throw new AppError(404, 'Contact not found');
  const [messages, consent] = await Promise.all([
    Message.find({ contact: req.params.id, user: req.user._id }).sort({ createdAt: -1 }).limit(50).select('campaign subject status sentAt repliedAt step error').populate('campaign', 'name').lean(),
    ConsentRecord.find({ contact: req.params.id, user: req.user._id }).sort({ createdAt: -1 }).limit(20).lean()]);
  ok(res, { messages, consent });
}));
r.put('/:id', validId('id'), validate(contactBody.omit({ emailConsent: true, consentSource: true })), wrap(async (req, res) => {
  const b = req.body; const set = {}; const unset = {};
  for (const [k, v] of Object.entries(b)) (v === '' ? unset : set)[k] = v === '' ? 1 : v;
  if (set.email && await Contact.exists({ user: req.user._id, email: set.email, _id: { $ne: req.params.id } })) throw new AppError(409, 'Another contact already uses this email');
  const c = await Contact.findOneAndUpdate({ _id: req.params.id, user: req.user._id }, { $set: set, ...(Object.keys(unset).length ? { $unset: unset } : {}) }, { new: true, runValidators: true });
  if (!c) throw new AppError(404, 'Contact not found'); ok(res, c);
}));
r.delete('/:id', validId('id'), wrap(async (req, res) => {
  const c = await Contact.findOneAndDelete({ _id: req.params.id, user: req.user._id }); if (!c) throw new AppError(404, 'Contact not found');
  await Message.updateMany({ contact: c._id, status: { $in: ['queued', 'pending_approval'] } }, { status: 'cancelled' });
  logActivity(req.user._id, 'contact.delete', 'contact', c._id); ok(res, { deleted: true });
}));
r.post('/:id/consent', validId('id'), validate(z.object({ channel: z.enum(['email', 'whatsapp', 'instagram', 'linkedin']).default('email'), status: z.enum(['granted', 'revoked']), source: z.string().trim().min(2).max(200) })), wrap(async (req, res) => {
  const c = await Contact.findOne({ _id: req.params.id, user: req.user._id }); if (!c) throw new AppError(404, 'Contact not found');
  const { channel, status, source } = req.body;
  if (status === 'granted' && c.status === 'unsubscribed') throw new AppError(409, 'This person unsubscribed themselves. Only they can opt back in, so consent cannot be re-granted here.');
  c.consent[channel] = { status, source, at: new Date() };
  if (channel === 'email' && status === 'revoked' && c.email) {
    await Suppression.updateOne({ user: req.user._id, email: c.email, channel: 'email' }, { $setOnInsert: { reason: 'revoked' } }, { upsert: true });
    await Message.updateMany({ contact: c._id, status: { $in: ['queued', 'pending_approval'] } }, { status: 'cancelled' });
  }
  await c.save(); await ConsentRecord.create({ user: req.user._id, contact: c._id, channel, status, source });
  logActivity(req.user._id, `consent.${status}`, 'contact', c._id, { channel }); ok(res, c);
}));
r.post('/:id/replied', validId('id'), wrap(async (req, res) => {
  const c = await Contact.findOneAndUpdate({ _id: req.params.id, user: req.user._id }, { lastRepliedAt: new Date() }, { new: true }); if (!c) throw new AppError(404, 'Contact not found');
  await Message.updateMany({ contact: c._id, user: req.user._id, status: 'sent', repliedAt: null }, { repliedAt: new Date() });
  await Message.updateMany({ contact: c._id, user: req.user._id, step: { $gt: 0 }, status: { $in: ['queued', 'pending_approval'] } }, { status: 'cancelled' });
  ok(res, c);
}));

// --- lists ---
export const lists = Router();
lists.get('/', wrap(async (req, res) => {
  const ls = await ContactList.find({ user: req.user._id }).sort({ name: 1 }).lean();
  const counts = await Contact.aggregate([{ $match: { user: req.user._id, lists: { $exists: true, $ne: [] } } }, { $unwind: '$lists' }, { $group: { _id: '$lists', n: { $sum: 1 } } }]);
  const m = new Map(counts.map((c) => [String(c._id), c.n]));
  ok(res, ls.map((l) => ({ ...l, contactCount: m.get(String(l._id)) || 0 })));
}));
lists.post('/', validate(z.object({ name: z.string().trim().min(1).max(100), description: z.string().trim().max(300).optional() })), wrap(async (req, res) => {
  try { ok(res.status(201), await ContactList.create({ ...req.body, user: req.user._id })); } catch (e) { if (e.code === 11000) throw new AppError(409, 'You already have a list with this name'); throw e; }
}));
lists.put('/:id', validId('id'), validate(z.object({ name: z.string().trim().min(1).max(100), description: z.string().trim().max(300).optional() })), wrap(async (req, res) => {
  const l = await ContactList.findOneAndUpdate({ _id: req.params.id, user: req.user._id }, req.body, { new: true }); if (!l) throw new AppError(404, 'List not found'); ok(res, l);
}));
lists.delete('/:id', validId('id'), wrap(async (req, res) => {
  const l = await ContactList.findOneAndDelete({ _id: req.params.id, user: req.user._id }); if (!l) throw new AppError(404, 'List not found');
  await Contact.updateMany({ user: req.user._id }, { $pull: { lists: l._id } }); ok(res, { deleted: true });
}));
export default r;
