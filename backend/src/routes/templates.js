import { Router } from 'express';
import { z } from 'zod';
import { CampaignTemplate } from '../models/CampaignTemplate.js';
import { validate, validId } from '../middleware/index.js';
import { AppError, wrap, ok } from '../utils/http.js';
import { cleanHtml } from '../services/email/index.js';

const r = Router();
const body = z.object({ name: z.string().trim().min(1).max(100), category: z.string().trim().max(50).optional(), subject: z.string().max(300).default(''), body: z.string().max(100000).default('') });
r.get('/', wrap(async (req, res) => ok(res, await CampaignTemplate.find({ user: req.user._id }).sort({ updatedAt: -1 }).lean())));
r.post('/', validate(body), wrap(async (req, res) => ok(res.status(201), await CampaignTemplate.create({ ...req.body, body: cleanHtml(req.body.body), user: req.user._id }))));
r.put('/:id', validId('id'), validate(body), wrap(async (req, res) => {
  const t = await CampaignTemplate.findOneAndUpdate({ _id: req.params.id, user: req.user._id }, { ...req.body, body: cleanHtml(req.body.body) }, { new: true }); if (!t) throw new AppError(404, 'Template not found'); ok(res, t);
}));
r.delete('/:id', validId('id'), wrap(async (req, res) => { const t = await CampaignTemplate.findOneAndDelete({ _id: req.params.id, user: req.user._id }); if (!t) throw new AppError(404, 'Template not found'); ok(res, { deleted: true }); }));
export default r;
