import { Router } from 'express';
import { z } from 'zod';
import { Integration } from '../models/Integration.js';
import { validate, validId } from '../middleware/index.js';
import { AppError, wrap, ok } from '../utils/http.js';
import { encrypt } from '../utils/crypto.js';
import { transportFor } from '../services/email/index.js';
import { aiStatus } from '../services/ai/index.js';
import { queueMode, queueStats } from '../queues/index.js';
import { checkDomain } from '../services/email/dns.js';
import { verifyImap, pollIntegration } from '../services/inbox/imap.js';
import { effectiveDailyLimit } from '../services/email/limits.js';

const r = Router();
const safe = (i) => ({ id: i._id, provider: i.provider, name: i.name, host: i.host, port: i.port, secure: i.secure, username: i.username, fromEmail: i.fromEmail, fromName: i.fromName, dailyLimit: i.dailyLimit, isDefault: i.isDefault, warmupEnabled: i.warmupEnabled, effectiveDailyLimit: effectiveDailyLimit(i), imapEnabled: i.imapEnabled, imapHost: i.imapHost, imapPort: i.imapPort, imapSecure: i.imapSecure, imapLastCheckedAt: i.imapLastCheckedAt, imapError: i.imapError, connectionStatus: i.connectionStatus, verifiedAt: i.verifiedAt });

r.get('/', wrap(async (req, res) => {
  const list = await Integration.find({ user: req.user._id }).sort({ createdAt: 1 });
  ok(res, { email: list.map(safe), ai: await aiStatus(), queue: await queueStats(), channels: { whatsapp: { available: false }, instagram: { available: false }, linkedin: { available: false } } });
}));

r.post('/email/connect', validate(z.object({
  name: z.string().trim().min(1).max(80), host: z.string().trim().min(3).max(200), port: z.number().int().min(1).max(65535), secure: z.boolean().default(false),
  username: z.string().trim().min(1).max(200), password: z.string().min(1).max(500), fromEmail: z.string().trim().email(), fromName: z.string().trim().max(100).optional(),
  dailyLimit: z.number().int().min(1).max(100000).default(400),
})), wrap(async (req, res) => {
  const { password, ...rest } = req.body;
  const doc = new Integration({ ...rest, user: req.user._id, encryptedPassword: encrypt(password) });
  try { await transportFor(doc).verify(); } catch (e) { throw new AppError(400, `Could not connect to the SMTP server: ${e.message}. For Gmail use an App Password (2-Step Verification required), host smtp.gmail.com, port 465 with SSL.`); }
  doc.verifiedAt = new Date(); doc.isDefault = !(await Integration.exists({ user: req.user._id }));
  await doc.save(); ok(res.status(201), safe(doc));
}));

r.post('/email/:id/default', validId('id'), wrap(async (req, res) => {
  const i = await Integration.findOne({ _id: req.params.id, user: req.user._id }); if (!i) throw new AppError(404, 'Account not found');
  await Integration.updateMany({ user: req.user._id }, { isDefault: false }); i.isDefault = true; await i.save(); ok(res, safe(i));
}));
r.post('/email/:id/verify', validId('id'), wrap(async (req, res) => {
  const i = await Integration.findOne({ _id: req.params.id, user: req.user._id }); if (!i) throw new AppError(404, 'Account not found');
  try { await transportFor(i).verify(); i.connectionStatus = 'connected'; i.verifiedAt = new Date(); await i.save(); ok(res, safe(i)); }
  catch (e) { i.connectionStatus = 'error'; await i.save(); throw new AppError(400, `Connection failed: ${e.message}`); }
}));
r.put('/email/:id/settings', validId('id'), validate(z.object({ dailyLimit: z.number().int().min(1).max(100000).optional(), warmupEnabled: z.boolean().optional() })), wrap(async (req, res) => {
  const i = await Integration.findOne({ _id: req.params.id, user: req.user._id }); if (!i) throw new AppError(404, 'Account not found');
  if (req.body.dailyLimit) i.dailyLimit = req.body.dailyLimit;
  if (req.body.warmupEnabled !== undefined) { if (req.body.warmupEnabled && !i.warmupEnabled) i.warmupStartedAt = new Date(); i.warmupEnabled = req.body.warmupEnabled; }
  await i.save(); ok(res, safe(i));
}));
r.post('/email/:id/imap', validId('id'), validate(z.object({ enabled: z.boolean(), host: z.string().trim().min(3).max(200).optional(), port: z.number().int().min(1).max(65535).default(993), secure: z.boolean().default(true) })), wrap(async (req, res) => {
  const i = await Integration.findOne({ _id: req.params.id, user: req.user._id }); if (!i) throw new AppError(404, 'Account not found');
  if (!req.body.enabled) { i.imapEnabled = false; await i.save(); return ok(res, safe(i)); }
  if (!req.body.host) throw new AppError(400, 'Enter the IMAP host (Gmail: imap.gmail.com)');
  Object.assign(i, { imapHost: req.body.host, imapPort: req.body.port, imapSecure: req.body.secure, imapLastUid: 0 });
  try { await verifyImap(i); } catch (e) { throw new AppError(400, `Could not connect to the IMAP server: ${e.message}. Gmail needs IMAP enabled and the same App Password.`); }
  i.imapEnabled = true; i.imapError = ''; await i.save();
  pollIntegration(i).catch(() => {}); ok(res, safe(i));
}));
r.get('/email/:id/domain-check', validId('id'), wrap(async (req, res) => {
  const i = await Integration.findOne({ _id: req.params.id, user: req.user._id }); if (!i) throw new AppError(404, 'Account not found');
  const domain = i.fromEmail.split('@')[1].toLowerCase();
  const free = ['gmail.com', 'googlemail.com', 'outlook.com', 'hotmail.com', 'yahoo.com', 'icloud.com'];
  const result = await checkDomain(domain);
  ok(res, { ...result, freeMailbox: free.includes(domain), advice: free.includes(domain) ? 'You are sending from a free mailbox domain. You cannot set SPF/DKIM/DMARC for it, and bulk marketing from it is likely to be limited or filtered. Use your own domain for campaigns.' : undefined });
}));
r.delete('/email/:id', validId('id'), wrap(async (req, res) => {
  const i = await Integration.findOneAndDelete({ _id: req.params.id, user: req.user._id }); if (!i) throw new AppError(404, 'Account not found');
  if (i.isDefault) { const n = await Integration.findOne({ user: req.user._id }); if (n) { n.isDefault = true; await n.save(); } }
  ok(res, { deleted: true });
}));
export default r;
