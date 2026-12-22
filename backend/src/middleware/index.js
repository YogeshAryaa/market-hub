import jwt from 'jsonwebtoken';
import { ZodError } from 'zod';
import mongoose from 'mongoose';
import { env } from '../config/env.js';
import { logger } from '../config/logger.js';
import { User } from '../models/User.js';
import { AppError } from '../utils/http.js';

export const auth = async (req, res, next) => {
  try {
    const h = req.headers.authorization || '';
    if (!h.startsWith('Bearer ')) throw new AppError(401, 'Authentication required');
    let payload;
    try { payload = jwt.verify(h.slice(7), env.jwtSecret); } catch { throw new AppError(401, 'Session expired. Please sign in again.'); }
    const user = await User.findById(payload.sub).select('-passwordHash -resetTokenHash');
    if (!user) throw new AppError(401, 'Account not found');
    req.user = user; next();
  } catch (e) { next(e); }
};
export const requireRole = (...roles) => (req, res, next) =>
  roles.includes(req.user?.role) ? next() : next(new AppError(403, 'You do not have permission to do this'));

export const validate = (schema, where = 'body') => (req, res, next) => {
  const r = schema.safeParse(req[where]);
  if (!r.success) return next(r.error);
  if (where === 'query') { req.q = r.data; } else { req[where] = r.data; }
  next();
};
export const validId = (...names) => (req, res, next) => {
  for (const n of names) if (!mongoose.isValidObjectId(req.params[n])) return next(new AppError(400, 'Invalid id'));
  next();
};
export const notFound = (req, res) => res.status(404).json({ success: false, error: 'Route not found' });
// eslint-disable-next-line no-unused-vars
export const errorHandler = (err, req, res, next) => {
  if (err instanceof ZodError) {
    const i = err.issues[0];
    return res.status(400).json({ success: false, error: i ? `${i.path.join('.') || 'input'}: ${i.message}` : 'Invalid input', details: err.issues });
  }
  if (err instanceof AppError) return res.status(err.status).json({ success: false, error: err.message, details: err.details });
  if (err?.code === 11000) return res.status(409).json({ success: false, error: 'A record with these details already exists' });
  if (err?.name === 'CastError') return res.status(400).json({ success: false, error: 'Invalid id or value' });
  if (err?.code === 'LIMIT_FILE_SIZE') return res.status(413).json({ success: false, error: 'File too large (max 5 MB)' });
  logger.error({ err }, 'Unhandled error');
  res.status(500).json({ success: false, error: 'Something went wrong on the server' });
};
