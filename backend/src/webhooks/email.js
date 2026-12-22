// Generic, signed webhook for delivery/bounce/complaint events from your email provider
// (or a small relay you write). Body: {"events":[{"id":"unique","messageId":"<mongo id>" | "providerMessageId":"...","type":"delivered|bounce|complaint","reason":"..."}]}
// Header: X-Webhook-Signature = hex HMAC-SHA256 of the raw body using WEBHOOK_SECRET.
import { Router } from 'express';
import crypto from 'node:crypto';
import { env } from '../config/env.js';
import { Message } from '../models/Message.js';
import { Suppression } from '../models/SuppressionList.js';
import { WebhookEvent } from '../models/WebhookEvent.js';
import { safeEqual } from '../utils/crypto.js';
import { AppError, wrap } from '../utils/http.js';

const r = Router();
r.post('/email', wrap(async (req, res) => {
  if (!env.webhookSecret) throw new AppError(503, 'Webhooks are disabled: set WEBHOOK_SECRET');
  const sig = crypto.createHmac('sha256', env.webhookSecret).update(req.rawBody || '').digest('hex');
  if (!safeEqual(sig, req.headers['x-webhook-signature'] || '')) throw new AppError(401, 'Invalid signature');
  let n = 0;
  for (const ev of req.body.events || []) {
    if (!ev.id || (await WebhookEvent.exists({ eventId: String(ev.id) }))) continue;
    await WebhookEvent.create({ eventId: String(ev.id), provider: 'email', type: ev.type, payload: ev });
    const m = ev.messageId ? await Message.findById(ev.messageId) : await Message.findOne({ providerMessageId: ev.providerMessageId });
    if (!m) continue;
    if (ev.type === 'delivered' && m.status === 'sent') { m.status = 'delivered'; m.deliveredAt = new Date(); }
    else if (ev.type === 'bounce') { m.status = 'bounced'; m.error = String(ev.reason || 'bounced').slice(0, 300); await Suppression.updateOne({ user: m.user, email: m.toEmail, channel: 'email' }, { $setOnInsert: { reason: 'bounced' } }, { upsert: true }); }
    else if (ev.type === 'complaint') { await Suppression.updateOne({ user: m.user, email: m.toEmail, channel: 'email' }, { $setOnInsert: { reason: 'complaint' } }, { upsert: true }); }
    await m.save(); n++;
  }
  res.json({ success: true, processed: n });
}));
export default r;
