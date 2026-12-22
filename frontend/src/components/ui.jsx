import { createContext, useContext, useState, useCallback, useEffect } from 'react';
const ToastCtx = createContext(() => {});
export const useToast = () => useContext(ToastCtx);
export function ToastProvider({ children }) {
  const [items, setItems] = useState([]);
  const push = useCallback((message, type = 'success') => {
    const id = Math.random().toString(36).slice(2); setItems((s) => [...s, { id, message, type }]);
    setTimeout(() => setItems((s) => s.filter((i) => i.id !== id)), type === 'error' ? 7000 : 3500);
  }, []);
  return (
    <ToastCtx.Provider value={push}>
      {children}
      <div className="fixed bottom-4 right-4 z-[60] flex w-80 max-w-[calc(100vw-2rem)] flex-col gap-2" role="status" aria-live="polite">
        {items.map((t) => (
          <div key={t.id} className={`rounded-lg px-4 py-3 text-sm font-medium shadow-lg ${t.type === 'error' ? 'bg-red-600 text-white' : 'bg-ink-900 text-white dark:bg-ink-100 dark:text-ink-900'}`}>{t.message}</div>
        ))}
      </div>
    </ToastCtx.Provider>
  );
}
export const Spinner = ({ className = 'h-5 w-5' }) => <span className={`inline-block animate-spin rounded-full border-2 border-current border-t-transparent ${className}`} aria-label="Loading" />;
export const Skeleton = ({ rows = 4 }) => <div className="space-y-2" aria-busy="true">{Array.from({ length: rows }).map((_, i) => <div key={i} className="h-9 animate-pulse rounded-md bg-ink-100 dark:bg-ink-800" />)}</div>;
export const Empty = ({ title, hint, action }) => (
  <div className="flex flex-col items-center gap-2 px-6 py-12 text-center">
    <p className="font-display text-lg font-semibold">{title}</p>{hint && <p className="max-w-sm text-sm text-ink-500 dark:text-ink-400">{hint}</p>}{action}
  </div>
);
const tones = { green: 'bg-leaf-100 text-leaf-800 dark:bg-leaf-900 dark:text-leaf-200', red: 'bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-300', amber: 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300', gray: 'bg-ink-100 text-ink-700 dark:bg-ink-800 dark:text-ink-200', blue: 'bg-sky-100 text-sky-800 dark:bg-sky-950 dark:text-sky-300' };
export const Badge = ({ tone = 'gray', children }) => <span className={`inline-block rounded-full px-2 py-0.5 text-xs font-semibold ${tones[tone]}`}>{children}</span>;
const statusTone = { sent: 'green', delivered: 'green', completed: 'green', granted: 'green', active: 'green', connected: 'green', processing: 'blue', queued: 'blue', scheduled: 'blue', sending: 'blue', paused: 'amber', pending_approval: 'amber', unknown: 'amber', draft: 'gray', skipped: 'gray', cancelled: 'gray', failed: 'red', bounced: 'red', revoked: 'red', unsubscribed: 'red', blocked: 'red', error: 'red' };
export const Status = ({ value }) => <Badge tone={statusTone[value] || 'gray'}>{String(value || '').replace('_', ' ')}</Badge>;
export function Modal({ open, onClose, title, children, wide }) {
  useEffect(() => { if (!open) return; const h = (e) => e.key === 'Escape' && onClose(); window.addEventListener('keydown', h); return () => window.removeEventListener('keydown', h); }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-0 sm:items-center sm:p-4" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div role="dialog" aria-modal="true" aria-label={title} className={`card max-h-[92vh] w-full overflow-y-auto rounded-b-none p-5 sm:rounded-b-xl ${wide ? 'sm:max-w-3xl' : 'sm:max-w-lg'}`}>
        <div className="mb-4 flex items-center justify-between"><h2 className="font-display text-lg font-bold">{title}</h2><button className="btn-ghost !px-2 !py-1" onClick={onClose} aria-label="Close">✕</button></div>
        {children}
      </div>
    </div>
  );
}
export const Field = ({ label, error, hint, children }) => (
  <label className="block space-y-1"><span className="text-sm font-medium">{label}</span>{children}{hint && <span className="block text-xs text-ink-500 dark:text-ink-400">{hint}</span>}{error && <span className="block text-xs text-red-600">{error}</span>}</label>
);
export const PageHeader = ({ title, subtitle, children }) => (
  <div className="mb-5 flex flex-wrap items-end justify-between gap-3"><div><h1 className="font-display text-2xl font-bold">{title}</h1>{subtitle && <p className="text-sm text-ink-500 dark:text-ink-400">{subtitle}</p>}</div><div className="flex flex-wrap gap-2">{children}</div></div>
);
export const Stat = ({ label, value, hint }) => (
  <div className="card p-4"><p className="text-xs font-semibold text-ink-500 dark:text-ink-400">{label}</p><p className="mt-1 font-display text-2xl font-bold">{value ?? '–'}</p>{hint && <p className="text-xs text-ink-400">{hint}</p>}</div>
);
export const Pager = ({ p, onPage }) => !p || p.pages <= 1 ? null : (
  <div className="flex items-center justify-between border-t border-ink-100 px-3 py-2 text-sm dark:border-ink-800">
    <span className="text-ink-500">Page {p.page} of {p.pages} · {p.total} total</span>
    <div className="flex gap-2"><button className="btn-ghost" disabled={p.page <= 1} onClick={() => onPage(p.page - 1)}>Previous</button><button className="btn-ghost" disabled={p.page >= p.pages} onClick={() => onPage(p.page + 1)}>Next</button></div>
  </div>
);
export function useAsync(fn, deps) {
  const [state, set] = useState({ loading: true, data: null, error: null });
  const reload = useCallback(() => { set((s) => ({ ...s, loading: true })); return fn().then((data) => set({ loading: false, data, error: null })).catch((error) => set({ loading: false, data: null, error })); }, deps); // eslint-disable-line
  useEffect(() => { reload(); }, [reload]);
  return { ...state, reload };
}
export const fmtDate = (d) => (d ? new Date(d).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' }) : '–');
export const personalizePreview = (t, v = { first_name: 'Alex', last_name: 'Sample', company_name: 'Sample Co', industry: 'Retail', location: 'Your city', sender_name: 'You', email: 'alex@example.com' }) =>
  String(t || '').replace(/\{\{\s*([a-z_]+)\s*(?:\|([^}]*))?\}\}/gi, (_, n, fb) => v[n.toLowerCase()] || (fb ?? '').trim());
