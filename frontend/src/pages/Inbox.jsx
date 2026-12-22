import { useEffect, useState } from 'react';
import { get, post, del, errMsg } from '../api';
import { getSocket } from '../context/Auth';
import { PageHeader, Skeleton, Empty, Badge, Spinner, Pager, useAsync, useToast, fmtDate } from '../components/ui';

const tabs = [['', 'All'], ['reply', 'Replies'], ['bounce', 'Bounces'], ['auto_reply', 'Auto-replies']];
const kindTone = { reply: 'green', bounce: 'red', auto_reply: 'gray', other: 'gray' };
export default function Inbox() {
  const toast = useToast(); const [kind, setKind] = useState(''); const [unread, setUnread] = useState(false); const [pg, setPg] = useState(1); const [open, setOpen] = useState(null); const [busy, setBusy] = useState(false); const [reply, setReply] = useState(''); const [sending, setSending] = useState(false);
  const list = useAsync(() => get('/inbox', { kind: kind || undefined, unread: unread || undefined, direction: 'in', page: pg }), [kind, unread, pg]);
  const ints = useAsync(() => get('/integrations'), []);
  const detail = useAsync(() => (open ? get(`/inbox/${open}`) : Promise.resolve(null)), [open]);
  useEffect(() => { const s = getSocket(); if (!s) return; const h = () => list.reload(); s.on('inbox:new', h); return () => s.off('inbox:new', h); }, []); // eslint-disable-line
  const rows = list.data?.data || []; const m = detail.data?.data;
  const hasImap = ints.data?.data.email.some((i) => i.imapEnabled);
  const poll = async () => { setBusy(true); try { const r = await post('/inbox/poll'); toast(`${r.data.newMessages} new message(s)`); list.reload(); } catch (e) { toast(errMsg(e), 'error'); } finally { setBusy(false); } };
  const send = async () => { setSending(true); try { await post(`/inbox/${open}/reply`, { body: reply }); toast('Reply sent'); setReply(''); detail.reload(); } catch (e) { toast(errMsg(e), 'error'); } finally { setSending(false); } };
  return (
    <>
      <PageHeader title="Inbox" subtitle="Replies, bounces and auto-replies to your campaigns, detected from your mailbox.">
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={unread} onChange={(e) => { setUnread(e.target.checked); setPg(1); }} />Unread only{list.data?.unread ? ` (${list.data.unread})` : ''}</label>
        <button className="btn-primary" disabled={busy || !hasImap} onClick={poll}>{busy && <Spinner className="h-4 w-4" />}Check mailbox now</button>
      </PageHeader>
      {ints.data && !hasImap && <div className="mb-4 rounded-lg bg-amber-50 p-3 text-sm text-amber-900 dark:bg-amber-950/40 dark:text-amber-200">Reply detection is off. In <b>Integrations</b>, turn on “Detect replies (IMAP)” for your sending account. Replies are then matched to campaigns automatically and follow-ups stop on their own.</div>}
      <div className="mb-3 flex flex-wrap gap-2">{tabs.map(([k, l]) => <button key={k} className={kind === k ? 'btn-primary' : 'btn-ghost'} onClick={() => { setKind(k); setPg(1); }}>{l}</button>)}</div>
      <div className="grid gap-4 lg:grid-cols-5">
        <div className="card lg:col-span-2">
          {list.loading && !rows.length ? <div className="p-4"><Skeleton /></div> : !rows.length ? <Empty title="No messages" hint="Replies to your campaigns appear here once your mailbox is connected." /> : (
            <ul>{rows.map((x) => <li key={x._id}><button onClick={() => { setOpen(x._id); setReply(''); }} className={`block w-full border-b border-ink-100 px-3 py-2.5 text-left last:border-0 hover:bg-ink-50 dark:border-ink-800 dark:hover:bg-ink-800/50 ${open === x._id ? 'bg-ink-50 dark:bg-ink-800/50' : ''}`}>
              <div className="flex items-center justify-between gap-2"><span className={`truncate text-sm ${x.read ? '' : 'font-bold'}`}>{x.fromName || x.fromEmail}</span><Badge tone={kindTone[x.kind]}>{x.kind.replace('_', ' ')}</Badge></div>
              <p className={`truncate text-sm ${x.read ? 'text-ink-500' : 'font-semibold'}`}>{x.subject}</p><p className="text-xs text-ink-400">{fmtDate(x.date)}{x.campaign ? ` · ${x.campaign.name}` : ''}</p></button></li>)}</ul>)}
          <Pager p={list.data?.pagination} onPage={setPg} />
        </div>
        <div className="card p-4 lg:col-span-3">
          {!open ? <Empty title="Select a message" /> : detail.loading && !m ? <Skeleton rows={5} /> : m && (
            <div className="space-y-3">
              <div className="flex items-start justify-between gap-2"><div><h2 className="font-display text-lg font-semibold">{m.message.subject}</h2><p className="text-sm text-ink-500">{m.message.fromName ? `${m.message.fromName} · ` : ''}{m.message.fromEmail}{m.message.campaign ? ` · ${m.message.campaign.name}` : ''}</p></div><button className="text-xs text-red-600 underline" onClick={async () => { await del(`/inbox/${open}`); setOpen(null); list.reload(); }}>Delete</button></div>
              {m.message.kind === 'bounce' && <p className="rounded-lg bg-red-50 p-2 text-sm text-red-800 dark:bg-red-950/40 dark:text-red-200">Bounce notice. The address was added to your suppression list.</p>}
              {m.message.kind === 'auto_reply' && <p className="rounded-lg bg-ink-50 p-2 text-sm dark:bg-ink-800">Automatic reply. It does not stop follow-ups.</p>}
              <div className="max-h-96 space-y-3 overflow-y-auto">{m.thread.map((t) => <div key={t._id} className={`rounded-lg p-3 text-sm ${t.direction === 'out' ? 'bg-leaf-50 dark:bg-leaf-900/40' : 'bg-ink-50 dark:bg-ink-800'}`}><p className="mb-1 text-xs text-ink-500">{t.direction === 'out' ? 'You' : t.fromEmail} · {fmtDate(t.date)}</p><p className="whitespace-pre-wrap">{t.text}</p></div>)}</div>
              {m.message.kind !== 'bounce' && <div className="space-y-2"><textarea className="input min-h-[100px]" placeholder="Write a reply…" value={reply} onChange={(e) => setReply(e.target.value)} /><div className="flex justify-end"><button className="btn-primary" disabled={!reply.trim() || sending} onClick={send}>{sending && <Spinner className="h-4 w-4" />}Send reply</button></div></div>}
            </div>)}
        </div>
      </div>
    </>
  );
}
