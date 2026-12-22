import { Router } from 'express';
import { z } from 'zod';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import crypto from 'node:crypto';
import nodemailer from 'nodemailer';
import { env } from '../config/env.js';
import { logger } from '../config/logger.js';
import { User } from '../models/User.js';
import { Contact } from '../models/Contact.js';
import { ContactList } from '../models/ContactList.js';
import { ConsentRecord } from '../models/ConsentRecord.js';
import { Campaign } from '../models/Campaign.js';
import { Message } from '../models/Message.js';
import { Integration } from '../models/Integration.js';
import { Suppression } from '../models/SuppressionList.js';
import { FollowUp } from '../models/FollowUp.js';
import { ActivityLog, logActivity } from '../models/ActivityLog.js';
import { auth, validate } from '../middleware/index.js';
import { AppError, wrap, ok } from '../utils/http.js';
import { sha256 } from '../utils/crypto.js';

const r = Router();
const pw = z.string().min(8, 'Password must be at least 8 characters').max(128);
const token = (u) => jwt.sign({ sub: String(u._id) }, env.jwtSecret, { expiresIn: env.jwtExpires });
const pub = (u) => ({ id: u._id, name: u.name, email: u.email, role: u.role, senderName: u.senderName, businessName: u.businessName, physicalAddress: u.physicalAddress, createdAt: u.createdAt });

r.post('/register', validate(z.object({ name: z.string().trim().min(1).max(100), email: z.string().trim().toLowerCase().email(), password: pw })), wrap(async (req, res) => {
  if (await User.exists({ email: req.body.email })) throw new AppError(409, 'An account with this email already exists');
  const u = await User.create({ name: req.body.name, email: req.body.email, passwordHash: await bcrypt.hash(req.body.password, 12), senderName: req.body.name });
  logActivity(u._id, 'register', 'user', u._id);
  ok(res.status(201), { token: token(u), user: pub(u) });
}));

r.post('/login', validate(z.object({ email: z.string().trim().toLowerCase().email(), password: z.string().min(1) })), wrap(async (req, res) => {
  const u = await User.findOne({ email: req.body.email });
  if (!u || !(await bcrypt.compare(req.body.password, u.passwordHash))) throw new AppError(401, 'Incorrect email or password');
  logActivity(u._id, 'login', 'user', u._id);
  ok(res, { token: token(u), user: pub(u) });
}));

r.post('/logout', auth, (req, res) => ok(res, { message: 'Signed out' }));
r.get('/me', auth, (req, res) => ok(res, pub(req.user)));

r.put('/me', auth, validate(z.object({ name: z.string().trim().min(1).max(100).optional(), senderName: z.string().trim().max(100).optional(), businessName: z.string().trim().max(150).optional(), physicalAddress: z.string().trim().max(300).optional() })), wrap(async (req, res) => {
  Object.assign(req.user, req.body); await req.user.save(); ok(res, pub(req.user));
}));

r.post('/change-password', auth, validate(z.object({ currentPassword: z.string(), newPassword: pw })), wrap(async (req, res) => {
  const u = await User.findById(req.user._id);
  if (!(await bcrypt.compare(req.body.currentPassword, u.passwordHash))) throw new AppError(400, 'Current password is incorrect');
  u.passwordHash = await bcrypt.hash(req.body.newPassword, 12); await u.save(); ok(res, { message: 'Password updated' });
}));

r.post('/forgot-password', validate(z.object({ email: z.string().trim().toLowerCase().email() })), wrap(async (req, res) => {
  const u = await User.findOne({ email: req.body.email });
  if (u) {
    const raw = crypto.randomBytes(32).toString('hex');
    u.resetTokenHash = sha256(raw); u.resetExpires = new Date(Date.now() + 3600e3); await u.save();
    const link = `${env.clientUrl}/reset-password?token=${raw}`;
    const s = env.systemSmtp;
    if (s.host) {
      try { await nodemailer.createTransport({ host: s.host, port: s.port, secure: s.port === 465, auth: { user: s.user, pass: s.pass } }).sendMail({ from: s.from || s.user, to: u.email, subject: 'Reset your MarketingHub password', text: `Reset your password (valid for 1 hour): ${link}` }); } catch (e) { logger.error({ err: e.message }, 'reset email failed'); }
    } else logger.warn(`SYSTEM_SMTP_* not set. Password reset link for ${u.email}: ${link}`);
  }
  ok(res, { message: 'If that email exists, a reset link has been sent.' });
}));

r.post('/reset-password', validate(z.object({ token: z.string().min(10), password: pw })), wrap(async (req, res) => {
  const u = await User.findOne({ resetTokenHash: sha256(req.body.token), resetExpires: { $gt: new Date() } });
  if (!u) throw new AppError(400, 'This reset link is invalid or has expired');
  u.passwordHash = await bcrypt.hash(req.body.password, 12); u.resetTokenHash = undefined; u.resetExpires = undefined; await u.save();
  ok(res, { message: 'Password updated. You can sign in now.' });
}));

r.get('/export', auth, wrap(async (req, res) => {
  const f = { user: req.user._id };
  const [contacts, lists, campaigns, messages, suppression, followUps, consent] = await Promise.all([Contact.find(f).lean(), ContactList.find(f).lean(), Campaign.find(f).lean(), Message.find(f).lean(), Suppression.find(f).lean(), FollowUp.find(f).lean(), ConsentRecord.find(f).lean()]);
  res.setHeader('Content-Disposition', 'attachment; filename="marketinghub-export.json"');
  res.json({ exportedAt: new Date(), user: pub(req.user), contacts, lists, campaigns, messages, suppression, followUps, consent });
}));

r.delete('/me', auth, validate(z.object({ password: z.string() })), wrap(async (req, res) => {
  const u = await User.findById(req.user._id);
  if (!(await bcrypt.compare(req.body.password, u.passwordHash))) throw new AppError(400, 'Password is incorrect');
  const f = { user: u._id };
  await Promise.all([Contact, ContactList, ConsentRecord, Campaign, Message, Integration, Suppression, FollowUp, ActivityLog].map((m) => m.deleteMany(f)));
  await u.deleteOne(); ok(res, { message: 'Account and all data deleted' });
}));
export default r;
