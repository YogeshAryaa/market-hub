import { Router } from 'express';
import { z } from 'zod';
import { validate } from '../middleware/index.js';
import { wrap, ok } from '../utils/http.js';
import { aiStatus, generateVariations, generateSubjects, improveMessage, generateFollowUp, suggestCta } from '../services/ai/index.js';

const r = Router();
const t = (n) => z.string().trim().max(n).optional();
const base = z.object({ objective: t(500), audience: t(300), industry: t(100), product: t(300), message: t(8000), tone: t(40), channel: z.enum(['email', 'whatsapp', 'instagram', 'linkedin']).default('email'), count: z.number().int().min(1).max(12).default(3) });

r.get('/status', wrap(async (req, res) => ok(res, await aiStatus())));
r.post('/generate', validate(base), wrap(async (req, res) => ok(res, await generateVariations({ ...req.body, count: 1 }))));
r.post('/variations', validate(base), wrap(async (req, res) => ok(res, await generateVariations(req.body))));
r.post('/subject-lines', validate(base), wrap(async (req, res) => ok(res, await generateSubjects(req.body))));
r.post('/improve-message', validate(z.object({ message: z.string().min(1).max(8000), mode: z.enum(['grammar', 'professional', 'friendly', 'persuasive', 'shorter']).default('professional') })), wrap(async (req, res) => ok(res, { message: await improveMessage(req.body) })));
r.post('/follow-up', validate(base.extend({ message: z.string().min(1).max(8000) })), wrap(async (req, res) => ok(res, await generateFollowUp(req.body))));
r.post('/cta', validate(base), wrap(async (req, res) => ok(res, await suggestCta(req.body))));
export default r;
