import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { get, post, put, del, errMsg } from '../api';
import { PageHeader, Field, Modal, Status, Badge, Spinner, Empty, Skeleton, useAsync, useToast, fmtDate } from '../components/ui';

const presets = { gmail: { host: 'smtp.gmail.com', port: 465, secure: true, dailyLimit: 400 }, outlook: { host: 'smtp.office365.com', port: 587, secure: false, dailyLimit: 250 }, brevo: { host: 'smtp-relay.brevo.com', port: 587, secure: false, dailyLimit: 250 }, custom: { host: '', port: 587, secure: false, dailyLimit: 200 } };
const integrationsOn = (d, id) => d?.email.find((i) => i.id === id)?.imapEnabled;
export default function Integrations() {
  const toast = useToast(); const { data, loading, reload } = useAsync(() => get('/integrations'), []); const [open, setOpen] = useState(false); const [busy, setBusy] = useState(false); const [imap, setImap] = useState(null); const [dom, setDom] = useState(null); const [domBusy, setDomBusy] = useState(false);
  const { register, handleSubmit, reset, setValue } = useForm({ defaultValues: { name: '', ...presets.gmail } });
  const d = data?.data;
  const connect = handleSubmit(async (v) => {
    setBusy(true);
    try { await post('/integrations/email/connect', { ...v, port: Number(v.port), dailyLimit: Number(v.dailyLimit), secure: !!v.secure, fromName: v.fromName || undefined }); toast('SMTP account connected and verified'); setOpen(false); reset(); reload(); } catch (e) { toast(errMsg(e), 'error'); } finally { setBusy(false); }
  });
  const act = async (fn, msg) => { try { await fn(); toast(msg); reload(); } catch (e) { toast(errMsg(e), 'error'); } };
  return (
    <>
      <PageHeader title="Integrations" subtitle="Credentials are encrypted at rest and never sent back to the browser."><button className="btn-primary" onClick={() => setOpen(true)}>Connect SMTP account</button></PageHeader>
      <div className="card mb-5 overflow-x-auto">
        <h2 className="p-3 font-display font-semibold">Email (SMTP)</h2>
        {loading && !d ? <div className="p-4"><Skeleton rows={2} /></div> : !d?.email.length ? <Empty title="No sending account yet" hint="Connect Gmail (with an App Password), Outlook, Brevo or any SMTP server to start sending." action={<button className="btn-primary" onClick={() => setOpen(true)}>Connect SMTP account</button>} /> : (
          <table className="w-full min-w-[680px]"><tbody>{d.email.map((i) => <tr key={i.id} className="border-t border-ink-100 dark:border-ink-800"><td className="td font-semibold">{i.name}{i.isDefault && <span className="ml-2"><Badge tone="green">default</Badge></span>}</td><td className="td">{i.fromEmail}</td><td className="td text-ink-500">{i.host}:{i.port}</td><td className="td"><Status value={i.connectionStatus} /></td><td className="td text-ink-500">{i.effectiveDailyLimit}/day today{i.warmupEnabled ? ' (warm-up)' : ''} · cap {i.dailyLimit} · verified {fmtDate(i.verifiedAt)}{i.imapError && <span className="block text-red-600">IMAP: {i.imapError}</span>}</td>
            <td className="td whitespace-nowrap text-right text-xs"><button className="underline" onClick={() => act(() => post(`/integrations/email/${i.id}/verify`), 'Connection OK')}>Test connection</button><button className="ml-3 underline" onClick={async () => { setDom({ loading: true }); try { setDom((await get(`/integrations/email/${i.id}/domain-check`)).data); } catch (e) { setDom(null); toast(errMsg(e), 'error'); } }}>Check domain</button><button className="ml-3 underline" onClick={() => setImap({ id: i.id, enabled: true, host: i.imapHost || (i.host.includes('gmail') ? 'imap.gmail.com' : i.host.replace('smtp', 'imap')), port: i.imapPort || 993, secure: i.imapSecure !== false })}>{i.imapEnabled ? 'Reply detection ✓' : 'Detect replies'}</button><button className="ml-3 underline" onClick={() => act(() => put(`/integrations/email/${i.id}/settings`, { warmupEnabled: !i.warmupEnabled }), i.warmupEnabled ? 'Warm-up off' : 'Warm-up on')}>{i.warmupEnabled ? 'Warm-up: on' : 'Warm-up: off'}</button>{!i.isDefault && <button className="ml-3 underline" onClick={() => act(() => post(`/integrations/email/${i.id}/default`), 'Default updated')}>Make default</button>}<button className="ml-3 text-red-600 underline" onClick={() => confirm('Remove this account?') && act(() => del(`/integrations/email/${i.id}`), 'Removed')}>Remove</button></td></tr>)}</tbody></table>)}
        <p className="p-3 text-xs text-ink-500">Gmail and similar free mailboxes are meant for personal volume, not unrestricted bulk marketing. Keep daily limits conservative. For better deliverability, send from your own domain and set up SPF, DKIM and DMARC (see README).</p>
      </div>
      <div className="grid gap-5 md:grid-cols-2">
        <div className="card p-4"><h2 className="mb-2 font-display font-semibold">AI providers</h2>{d?.ai.length ? <ul className="space-y-1 text-sm">{d.ai.map((p) => <li key={p.provider} className="flex justify-between"><span>{p.provider} {p.model && <span className="text-ink-500">({p.model})</span>}</span><Badge tone={p.available ? 'green' : 'red'}>{p.available ? 'ready' : 'unavailable'}</Badge></li>)}</ul> : <p className="text-sm text-ink-500">None configured. AI is optional.</p>}<p className="mt-2 text-xs text-ink-500">Configured in backend/.env (AI_PROVIDERS).</p></div>
        <div className="card p-4"><h2 className="mb-2 font-display font-semibold">Sending queue</h2><p className="text-sm">Mode: <b>{d?.queue.mode === 'bullmq' ? 'BullMQ + Redis' : 'In-process'}</b></p>{d?.queue.mode === 'bullmq' && <p className="text-sm text-ink-500">waiting {d.queue.waiting} · delayed {d.queue.delayed} · active {d.queue.active} · failed {d.queue.failed}</p>}{d?.queue.mode !== 'bullmq' && <p className="mt-1 text-xs text-ink-500">Set REDIS_URL in backend/.env to use BullMQ. Queued messages are recovered from the database after a restart either way.</p>}</div>
      </div>
      <Modal open={!!dom} onClose={() => setDom(null)} title="Domain authentication check">
        {dom?.loading ? <Spinner /> : dom && <div className="space-y-3 text-sm"><p>Domain: <b>{dom.domain}</b></p>{dom.advice && <p className="rounded-lg bg-amber-50 p-3 text-amber-900 dark:bg-amber-950/40 dark:text-amber-200">{dom.advice}</p>}
          <ul className="space-y-2">{dom.checks.map((c) => <li key={c.name} className="flex gap-3"><Badge tone={c.ok ? 'green' : 'red'}>{c.ok ? 'pass' : 'missing'}</Badge><span><b>{c.name}</b><span className="block break-all text-xs text-ink-500">{c.detail}</span></span></li>)}</ul><p className="text-xs text-ink-500">{dom.note}</p></div>}
      </Modal>
      <Modal open={!!imap} onClose={() => setImap(null)} title="Detect replies (IMAP)">
        {imap && <form className="space-y-3" onSubmit={async (e) => { e.preventDefault(); try { await post(`/integrations/email/${imap.id}/imap`, { enabled: true, host: imap.host, port: Number(imap.port), secure: imap.secure }); toast('Reply detection on. Checking your mailbox every 2 minutes.'); setImap(null); reload(); } catch (er) { toast(errMsg(er), 'error'); } }}>
          <p className="text-sm text-ink-500">The app reads new mail in this account's inbox (same username and password) to match replies to campaigns, stop follow-ups, record bounces and fill the Inbox. It does not delete or change your mail.</p>
          <div className="grid gap-3 sm:grid-cols-2"><Field label="IMAP host"><input className="input" required value={imap.host} onChange={(e) => setImap({ ...imap, host: e.target.value })} /></Field><Field label="Port"><input className="input" type="number" value={imap.port} onChange={(e) => setImap({ ...imap, port: e.target.value })} /></Field></div>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={imap.secure} onChange={(e) => setImap({ ...imap, secure: e.target.checked })} />Use SSL/TLS</label>
          <div className="flex justify-between gap-2">{integrationsOn(d, imap.id) ? <button type="button" className="btn-ghost" onClick={async () => { await post(`/integrations/email/${imap.id}/imap`, { enabled: false }); setImap(null); reload(); }}>Turn off</button> : <span />}<div className="flex gap-2"><button type="button" className="btn-ghost" onClick={() => setImap(null)}>Cancel</button><button className="btn-primary">Verify and enable</button></div></div></form>}
      </Modal>
      <Modal open={open} onClose={() => setOpen(false)} title="Connect SMTP account" wide>
        <form onSubmit={connect} className="grid gap-3 sm:grid-cols-2">
          <Field label="Preset"><select className="input" onChange={(e) => { const p = presets[e.target.value]; setValue('host', p.host); setValue('port', p.port); setValue('secure', p.secure); setValue('dailyLimit', p.dailyLimit); }}><option value="gmail">Gmail</option><option value="outlook">Outlook / Microsoft 365</option><option value="brevo">Brevo</option><option value="custom">Custom</option></select></Field>
          <Field label="Display name"><input className="input" required {...register('name')} placeholder="My Gmail" /></Field>
          <Field label="SMTP host"><input className="input" required {...register('host')} /></Field><Field label="Port"><input className="input" type="number" required {...register('port')} /></Field>
          <Field label="Username"><input className="input" required autoComplete="off" {...register('username')} /></Field><Field label="Password / App Password" hint="Gmail: Google Account → Security → App passwords (needs 2-Step Verification)"><input className="input" type="password" required autoComplete="new-password" {...register('password')} /></Field>
          <Field label="From email"><input className="input" type="email" required {...register('fromEmail')} /></Field><Field label="From name"><input className="input" {...register('fromName')} /></Field>
          <Field label="Daily send limit" hint="A safety cap, not a guarantee from your provider"><input className="input" type="number" min="1" {...register('dailyLimit')} /></Field>
          <label className="flex items-center gap-2 self-end text-sm"><input type="checkbox" {...register('secure')} /> Use SSL/TLS (port 465)</label>
          <div className="flex justify-end gap-2 sm:col-span-2"><button type="button" className="btn-ghost" onClick={() => setOpen(false)}>Cancel</button><button className="btn-primary" disabled={busy}>{busy && <Spinner className="h-4 w-4" />}Verify and save</button></div>
        </form>
      </Modal>
    </>
  );
}
