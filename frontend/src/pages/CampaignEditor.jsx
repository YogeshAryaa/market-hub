import { useEffect, useState } from 'react';
import { useNavigate, useParams, useLocation } from 'react-router-dom';
import { get, post, put, errMsg } from '../api';
import { PageHeader, Field, Spinner, useAsync, useToast, personalizePreview, Skeleton } from '../components/ui';
import RichEditor from '../components/RichEditor';

const empty = { name: '', subject: '', body: '', variations: [], list: '', integration: '', sendAt: '', ratePerMinute: 20, trackOpens: false, trackClicks: false };
export default function CampaignEditor() {
  const { id } = useParams(); const nav = useNavigate(); const toast = useToast(); const loc = useLocation();
  const [c, setC] = useState({ ...empty, ...(loc.state?.draft || {}) }); const [busy, setBusy] = useState(false); const [aiBusy, setAiBusy] = useState(false); const [check, setCheck] = useState(null); const [test, setTest] = useState('');
  const [loaded, setLoaded] = useState(!id); const [nVar, setNVar] = useState(5); const tpls = useAsync(() => get('/templates'), []); const [prevIdx, setPrevIdx] = useState(-1);
  const lists = useAsync(() => get('/contact-lists'), []); const ints = useAsync(() => get('/integrations'), []);
  const aud = useAsync(() => get('/campaigns/audience', { listId: c.list || undefined }), [c.list]);
  useEffect(() => { if (id) get(`/campaigns/${id}`).then((r) => { const d = r.data; setC({ ...empty, ...d, list: d.list?._id || '', integration: d.integration || '', sendAt: d.sendAt ? d.sendAt.slice(0, 16) : '' }); setLoaded(true); }).catch((e) => toast(errMsg(e), 'error')); }, [id]); // eslint-disable-line
  const set = (k, v) => setC((x) => ({ ...x, [k]: v }));
  const payload = () => ({ name: c.name, subject: c.subject, body: c.body, variations: c.variations.map(({ subject, body }) => ({ subject, body })), list: c.list || null, integration: c.integration || null, sendAt: c.sendAt ? new Date(c.sendAt).toISOString() : null, ratePerMinute: Number(c.ratePerMinute) || 20, trackOpens: !!c.trackOpens, trackClicks: !!c.trackClicks });
  const save = async (thenStart) => {
    if (!c.name.trim()) return toast('Give the campaign a name', 'error'); setBusy(true);
    try {
      const r = id ? await put(`/campaigns/${id}`, payload()) : await post('/campaigns', payload()); const cid = r.data._id;
      if (thenStart) { const s = await post(`/campaigns/${cid}/start`, { sendAt: c.sendAt ? new Date(c.sendAt).toISOString() : undefined }); toast(s.data.status === 'scheduled' ? 'Campaign scheduled' : `Sending to ${s.data.recipients} recipients`); } else toast('Draft saved');
      nav(`/campaigns/${cid}`);
    } catch (e) { toast(errMsg(e), 'error'); } finally { setBusy(false); }
  };
  const runCheck = async () => { try { setCheck((await post('/campaigns/check-content', { subject: c.subject, body: c.body })).data); } catch (e) { toast(errMsg(e), 'error'); } };
  const gen = async () => {
    setAiBusy(true);
    try { const r = await post('/ai/variations', { message: c.body.replace(/<[^>]+>/g, ' '), objective: c.name, channel: 'email', count: Number(nVar) }); set('variations', r.data); toast(`${r.data.length} variations added. Review them before sending.`); } catch (e) { toast(errMsg(e), 'error'); } finally { setAiBusy(false); }
  };
  const sendTest = async () => { try { await post('/campaigns/test-email', { to: test, subject: c.subject, body: c.body, integration: c.integration || null }); toast(`Test sent to ${test}`); } catch (e) { toast(errMsg(e), 'error'); } };
  if (!loaded) return <Skeleton />;
  const a = aud.data?.data; const emailAccts = ints.data?.data.email || [];
  const shown = prevIdx >= 0 ? c.variations[prevIdx] : { subject: c.subject, body: c.body };
  return (
    <>
      <PageHeader title={id ? 'Edit campaign' : 'New email campaign'} subtitle="Write once, preview with sample data, check eligibility, then send or schedule." />
      <div className="grid gap-5 lg:grid-cols-3">
        <div className="space-y-4 lg:col-span-2">
          <div className="card space-y-4 p-4">
            <Field label="Campaign name"><input className="input" value={c.name} onChange={(e) => set('name', e.target.value)} /></Field>
            {tpls.data?.data.length > 0 && <Field label="Start from a template"><select className="input" value="" onChange={(e) => { const t = tpls.data.data.find((x) => x._id === e.target.value); if (t) setC((x) => ({ ...x, subject: t.subject, body: t.body })); }}><option value="">Choose…</option>{tpls.data.data.map((t) => <option key={t._id} value={t._id}>{t.name}</option>)}</select></Field>}
            <Field label="Subject" hint="Use {{first_name}} or {{first_name|there}} for a fallback"><input className="input" value={c.subject} onChange={(e) => set('subject', e.target.value)} /></Field>
            <Field label="Message"><RichEditor value={c.body} onChange={(v) => set('body', v)} /></Field>
            <div className="flex flex-wrap gap-2"><button className="btn-ghost" onClick={runCheck}>Check content</button><button className="btn-ghost" onClick={gen} disabled={aiBusy || !c.body}>{aiBusy && <Spinner className="h-4 w-4" />}Generate {nVar} variations with AI</button><select className="input !w-auto" value={nVar} onChange={(e) => setNVar(e.target.value)} aria-label="Number of variations">{[2, 3, 5, 8, 12].map((n) => <option key={n}>{n}</option>)}</select><button className="btn-ghost" disabled={!c.subject || !c.body} onClick={async () => { const nm = prompt('Template name'); if (nm) { try { await post('/templates', { name: nm, subject: c.subject, body: c.body }); toast('Saved as template'); tpls.reload(); } catch (e) { toast(errMsg(e), 'error'); } } }}>Save as template</button></div>
            {check && <div className="rounded-lg bg-ink-50 p-3 text-sm dark:bg-ink-800"><p className="font-semibold">Content score: {check.score}/100</p><ul className="mt-1 list-disc pl-5">{check.issues.map((i, k) => <li key={k} className={i.level === 'warn' || i.level === 'error' ? 'text-amber-700 dark:text-amber-400' : 'text-ink-500'}>{i.message}</li>)}</ul><p className="mt-1 text-xs text-ink-500">{check.note}</p></div>}
          </div>
          {c.variations.length > 0 && (
            <div className="card space-y-3 p-4"><h2 className="font-display font-semibold">Variations ({c.variations.length})</h2><p className="text-xs text-ink-500">Recipients receive the original and these versions in rotation, so you can compare results per version.</p>
              {c.variations.map((v, i) => (
                <div key={i} className="space-y-2 rounded-lg border border-ink-200 p-3 dark:border-ink-800"><div className="flex items-center justify-between"><b className="text-sm">Version {String.fromCharCode(66 + i)}</b><button className="text-xs text-red-600 underline" onClick={() => set('variations', c.variations.filter((_, k) => k !== i))}>Remove</button></div>
                  <input className="input" value={v.subject} onChange={(e) => set('variations', c.variations.map((x, k) => (k === i ? { ...x, subject: e.target.value } : x)))} /><RichEditor minHeight={120} value={v.body} onChange={(b) => set('variations', c.variations.map((x, k) => (k === i ? { ...x, body: b } : x)))} /></div>))}
              <button className="btn-ghost" onClick={() => set('variations', [...c.variations, { subject: c.subject, body: c.body }])}>Add a version manually</button></div>)}
        </div>
        <div className="space-y-4">
          <div className="card space-y-3 p-4">
            <h2 className="font-display font-semibold">Audience</h2>
            <select className="input" value={c.list} onChange={(e) => set('list', e.target.value)} aria-label="Contact list"><option value="">All contacts</option>{lists.data?.data.map((l) => <option key={l._id} value={l._id}>{l.name} ({l.contactCount})</option>)}</select>
            {a && <div className="rounded-lg bg-leaf-50 p-3 text-sm dark:bg-leaf-900/40"><p><b>{a.eligible}</b> of {a.total} contacts can be emailed.</p>
              {a.total - a.eligible > 0 && <p className="mt-1 text-xs text-ink-500">Excluded: {a.excluded.noConsent} no consent · {a.excluded.unsubscribed} unsubscribed · {a.excluded.suppressed} suppressed · {a.excluded.noEmail} no email · {a.excluded.blocked} blocked</p>}
              {a.recentlyContacted > 0 && <p className="mt-2 font-semibold text-amber-700 dark:text-amber-400">{a.recentlyContacted} of them were emailed in the last 7 days. Check you are not over-contacting them.</p>}</div>}
          </div>
          <div className="card space-y-3 p-4">
            <h2 className="font-display font-semibold">Sending</h2>
            <Field label="Sending account"><select className="input" value={c.integration} onChange={(e) => set('integration', e.target.value)}><option value="">Default account</option>{emailAccts.map((i) => <option key={i.id} value={i.id}>{i.name} ({i.fromEmail})</option>)}</select></Field>
            <Field label="Emails per minute" hint="Spacing between messages; keeps you inside provider limits"><input className="input" type="number" min="1" max="120" value={c.ratePerMinute} onChange={(e) => set('ratePerMinute', e.target.value)} /></Field>
            <Field label="Schedule (optional)" hint="Leave empty to send immediately"><input className="input" type="datetime-local" value={c.sendAt} onChange={(e) => set('sendAt', e.target.value)} /></Field>
          </div>
          <div className="card space-y-2 p-4">
            <h2 className="font-display font-semibold">Tracking (off by default)</h2>
            <label className="flex items-start gap-2 text-sm"><input type="checkbox" className="mt-1" checked={c.trackOpens} onChange={(e) => set('trackOpens', e.target.checked)} />Track opens with a tiny image. Counts are estimates: Apple Mail and some scanners preload images.</label>
            <label className="flex items-start gap-2 text-sm"><input type="checkbox" className="mt-1" checked={c.trackClicks} onChange={(e) => set('trackClicks', e.target.checked)} />Track link clicks. Links go through your server before redirecting.</label>
            <p className="text-xs text-ink-500">Tracking is personal data in many countries (e.g. EU/UK). Only enable it if your privacy notice covers it. Needs PUBLIC_URL to be reachable from the internet.</p></div>
          <div className="card space-y-3 p-4">
            <h2 className="font-display font-semibold">Preview & test</h2>
            {c.variations.length > 0 && <select className="input" value={prevIdx} onChange={(e) => setPrevIdx(Number(e.target.value))}><option value={-1}>Version A (original)</option>{c.variations.map((_, i) => <option key={i} value={i}>Version {String.fromCharCode(66 + i)}</option>)}</select>}
            <div className="rounded-lg border border-ink-200 p-3 text-sm dark:border-ink-800"><p className="mb-2 font-semibold">{personalizePreview(shown?.subject) || '(no subject)'}</p><div dangerouslySetInnerHTML={{ __html: personalizePreview(shown?.body).replace(/<script[\s\S]*?<\/script>/gi, '') }} /></div>
            <p className="text-xs text-ink-500">Preview uses sample data. An unsubscribe link and your address are added at send time.</p>
            <div className="flex gap-2"><input className="input" type="email" placeholder="you@example.com" value={test} onChange={(e) => setTest(e.target.value)} /><button className="btn-ghost" disabled={!test || !c.subject || !c.body} onClick={sendTest}>Send test</button></div>
          </div>
          <div className="flex flex-wrap gap-2"><button className="btn-ghost" disabled={busy} onClick={() => save(false)}>Save draft</button><button className="btn-primary flex-1" disabled={busy || !c.subject || !c.body} onClick={() => save(true)}>{busy && <Spinner className="h-4 w-4" />}{c.sendAt ? 'Schedule campaign' : 'Start campaign'}</button></div>
        </div>
      </div>
    </>
  );
}
