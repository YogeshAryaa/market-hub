import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { get, post, errMsg } from '../api';
import { PageHeader, Field, Spinner, useToast, useAsync, Badge } from '../components/ui';

export default function AIAssistant() {
  const toast = useToast(); const nav = useNavigate(); const status = useAsync(() => get('/ai/status'), []);
  const [f, setF] = useState({ objective: '', audience: '', industry: '', product: '', message: '', tone: 'professional', channel: 'email', count: 3 });
  const [out, setOut] = useState([]); const [subjects, setSubjects] = useState([]); const [busy, setBusy] = useState(''); const [fix, setFix] = useState('professional');
  const set = (k, v) => setF((x) => ({ ...x, [k]: v }));
  const run = async (kind, fn) => { setBusy(kind); try { await fn(); } catch (e) { toast(errMsg(e), 'error'); } finally { setBusy(''); } };
  const body = () => ({ ...f, count: Number(f.count) });
  const available = status.data?.data.some((p) => p.available);
  const toHtml = (t) => (/<p|<br/i.test(t) ? t : t.split(/\n{2,}/).map((p) => `<p>${p.replace(/\n/g, '<br>')}</p>`).join(''));
  return (
    <>
      <PageHeader title="AI Assistant" subtitle="Drafts messages. You review and edit everything before it is used. Nothing is sent from here.">
        {status.data?.data.map((p) => <Badge key={p.provider} tone={p.available ? 'green' : 'red'}>{p.provider}: {p.available ? 'ready' : 'unavailable'}</Badge>)}
      </PageHeader>
      {status.data && !available && <div className="mb-4 rounded-lg bg-amber-50 p-3 text-sm text-amber-900 dark:bg-amber-950/40 dark:text-amber-200">No AI provider is reachable. Start Ollama (<code>ollama serve</code> and <code>ollama pull llama3.2</code>) or set AI_BASE_URL / AI_API_KEY / AI_MODEL in backend/.env. You can still write campaigns by hand.</div>}
      <div className="grid gap-5 lg:grid-cols-2">
        <div className="card space-y-3 p-4">
          <Field label="Marketing objective"><input className="input" value={f.objective} onChange={(e) => set('objective', e.target.value)} placeholder="Promote website development services" /></Field>
          <div className="grid gap-3 sm:grid-cols-2"><Field label="Target audience"><input className="input" value={f.audience} onChange={(e) => set('audience', e.target.value)} placeholder="Small businesses" /></Field><Field label="Industry"><input className="input" value={f.industry} onChange={(e) => set('industry', e.target.value)} /></Field></div>
          <Field label="Product / service"><input className="input" value={f.product} onChange={(e) => set('product', e.target.value)} /></Field>
          <Field label="Main message" hint="Only facts you provide are used. The AI is told not to invent details."><textarea className="input min-h-[120px]" value={f.message} onChange={(e) => set('message', e.target.value)} /></Field>
          <div className="grid gap-3 sm:grid-cols-3">
            <Field label="Tone"><select className="input" value={f.tone} onChange={(e) => set('tone', e.target.value)}>{['professional', 'friendly', 'persuasive', 'casual'].map((t) => <option key={t}>{t}</option>)}</select></Field>
            <Field label="Channel"><select className="input" value={f.channel} onChange={(e) => set('channel', e.target.value)}><option value="email">Email</option><option value="whatsapp">WhatsApp (draft)</option><option value="instagram">Instagram (draft)</option><option value="linkedin">LinkedIn (draft)</option></select></Field>
            <Field label="Versions"><input className="input" type="number" min="1" max="8" value={f.count} onChange={(e) => set('count', e.target.value)} /></Field></div>
          <div className="flex flex-wrap gap-2">
            <button className="btn-primary" disabled={!!busy || (!f.objective && !f.message)} onClick={() => run('v', async () => setOut((await post('/ai/variations', body())).data))}>{busy === 'v' && <Spinner className="h-4 w-4" />}Generate versions</button>
            <button className="btn-ghost" disabled={!!busy || (!f.objective && !f.message)} onClick={() => run('s', async () => setSubjects((await post('/ai/subject-lines', body())).data))}>{busy === 's' && <Spinner className="h-4 w-4" />}Subject lines</button>
          </div>
          <div className="flex flex-wrap items-center gap-2 border-t border-ink-100 pt-3 dark:border-ink-800"><select className="input !w-auto" value={fix} onChange={(e) => setFix(e.target.value)}>{[['grammar', 'Fix grammar'], ['professional', 'Make professional'], ['friendly', 'Make friendly'], ['persuasive', 'Make persuasive'], ['shorter', 'Make shorter']].map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
            <button className="btn-ghost" disabled={!!busy || !f.message} onClick={() => run('i', async () => set('message', (await post('/ai/improve-message', { message: f.message, mode: fix })).data.message))}>{busy === 'i' && <Spinner className="h-4 w-4" />}Apply to main message</button></div>
        </div>
        <div className="space-y-3">
          {subjects.length > 0 && <div className="card p-4"><h2 className="mb-2 font-display font-semibold">Subject lines</h2><ul className="space-y-1 text-sm">{subjects.map((s, i) => <li key={i} className="flex justify-between gap-2"><span>{s}</span><button className="text-xs underline" onClick={() => { navigator.clipboard.writeText(s); toast('Copied'); }}>Copy</button></li>)}</ul></div>}
          {out.map((v, i) => (
            <div key={i} className="card space-y-2 p-4"><div className="flex items-center justify-between"><b className="text-sm">Version {i + 1}</b><div className="flex gap-3 text-xs"><button className="underline" onClick={() => { navigator.clipboard.writeText(`${v.subject}\n\n${v.body.replace(/<[^>]+>/g, '')}`); toast('Copied'); }}>Copy</button>
              {f.channel === 'email' && <button className="underline" onClick={() => nav('/campaigns/new', { state: { draft: { name: f.objective || 'AI campaign', subject: out[0].subject, body: toHtml(out[0].body), variations: out.slice(1).map((o) => ({ subject: o.subject, body: toHtml(o.body) })) } } })}>Use all as campaign</button>}</div></div>
              {f.channel === 'email' && <input className="input" value={v.subject} onChange={(e) => setOut(out.map((o, k) => (k === i ? { ...o, subject: e.target.value } : o)))} aria-label="Subject" />}
              <textarea className="input min-h-[140px]" value={v.body} onChange={(e) => setOut(out.map((o, k) => (k === i ? { ...o, body: e.target.value } : o)))} aria-label="Body" /></div>))}
          {!out.length && !subjects.length && <div className="card p-8 text-center text-sm text-ink-500">Results appear here. You can edit each version before using it.</div>}
        </div>
      </div>
    </>
  );
}
