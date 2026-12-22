export class AppError extends Error {
  constructor(status, message, details) { super(message); this.status = status; this.details = details; }
}
export const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
export const ok = (res, data, extra = {}) => res.json({ success: true, data, ...extra });
export const page = (q) => {
  const p = Math.max(1, parseInt(q.page) || 1); const l = Math.min(100, Math.max(1, parseInt(q.limit) || 20));
  return { page: p, limit: l, skip: (p - 1) * l };
};
export const esc = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
