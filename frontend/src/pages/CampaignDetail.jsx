import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { get, post, del, errMsg } from '../api';
import { getSocket } from '../context/Auth';
import { PageHeader, Stat, Skeleton, Status, Pager, useAsync, useToast, fmtDate, Empty } from '../components/ui';

export default function CampaignDetail() {
  const { id } = useParams(); const nav = useNavigate(); const toast = useToast(); const [pg, setPg] = useState(1); const [st, setSt] = useState('');
  const c = useAsync(() => get(`/campaigns/${id}`), [id]);
  const m = useAsync(() => get(`/campaigns/${id}/messages`, { page: pg, limit: 25, status: st || undefined }), [id, pg, st]);
  useEffect(() => {
    const s = getSocket(); if (!s) return;
    let t; const h = (e) => { if (e.id === id) { clearTimeout(t); t = setTimeout(() => { c.reload(); m.reload(); }, 800); } };
    s.on('campaign:update', h); return () => { s.off('campaign:update', h); clearTimeout(t); };
  }, [id]); // eslint-disable-line
  const d = c.data?.data;
  const act = async (a, msg) => { try { await post(`/campaigns/${id}/${a}`); toast(msg); c.reload(); m.reload(); } catch (e) { toast(errMsg(e), 'error'); } };
  if (c.loading && !d) return <Skeleton />;
  if (!d) return <Empty title="Campaign not found" action={<Link className="btn-primary" to="/campaigns">Back to campaigns</Link>} />;
  const n = d.counts; const sent = (n.sent || 0) + (n.delivered || 0); const total = Object.entries(n).filter(([k]) => k !== 'cancelled').reduce((a, [, v]) => a + v, 0);
  return (
    <>
      <PageHeader title={d.name} subtitle={`${d.list?.name || 'All contacts'} · created ${fmtDate(d.createdAt)}${d.sendAt && d.status === 'scheduled' ? ` · sends ${fmtDate(d.sendAt)}` : ''}`}>
        <Status value={d.status} />
        {['draft', 'scheduled'].includes(d.status) && <Link className="btn-ghost" to={`/campaigns/${id}/edit`}>Edit</Link>}
        {['processing', 'queued', 'scheduled'].includes(d.status) && <button className="btn-ghost" onClick={() => act('pause', 'Paused')}>Pause</button>}
        {d.status === 'paused' && <button className="btn-primary" onClick={() => act('resume', 'Resumed')}>Resume</button>}
        {!['completed', 'cancelled', 'draft'].includes(d.status) && <button className="btn-danger" onClick={() => confirm('Cancel this campaign? Unsent messages will be cancelled.') && act('cancel', 'Cancelled')}>Cancel</button>}
        <button className="btn-ghost" onClick={async () => { const r = await post(`/campaigns/${id}/duplicate`); nav(`/campaigns/${r.data._id}/edit`); }}>Duplicate</button>
        {['draft', 'cancelled', 'completed', 'failed'].includes(d.status) && <button className="btn-ghost text-red-600" onClick={async () => { if (confirm('Delete this campaign and its history?')) { await del(`/campaigns/${id}`); nav('/campaigns'); } }}>Delete</button>}
      </PageHeader>
      {d.pauseReason && d.status === 'paused' && <div className="mb-4 rounded-lg bg-amber-50 p-3 text-sm text-amber-900 dark:bg-amber-950/40 dark:text-amber-200">{d.pauseReason}</div>}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4 lg:grid-cols-8">
        <Stat label="Recipients" value={total} /><Stat label="Sent" value={sent} hint={total ? `${Math.round((sent / total) * 100)}%` : ''} /><Stat label="Waiting" value={(n.queued || 0) + (n.sending || 0)} /><Stat label="Bounced / failed" value={`${n.bounced || 0} / ${n.failed || 0}`} /><Stat label="Unsubscribed" value={d.unsubscribes} /><Stat label="Replies" value={d.replies} /><Stat label="Opens (est.)" value={d.trackOpens ? d.opens : 'off'} /><Stat label="Clicks" value={d.trackClicks ? d.clicks : 'off'} />
      </div>
      {d.byVariation.length > 1 && (
        <div className="card mt-4 overflow-x-auto p-4"><h2 className="mb-2 font-display font-semibold">Results by version</h2>
          <table className="w-full text-sm"><thead><tr><th className="th">Version</th><th className="th">Recipients</th><th className="th">Sent</th><th className="th">Replies</th><th className="th">Opens</th><th className="th">Clicks</th><th className="th">Unsubscribes</th></tr></thead><tbody>{d.byVariation.sort((a, b) => a.variation - b.variation).map((v) => <tr key={v.variation}><td className="td">{v.variation === 0 ? 'A (original)' : String.fromCharCode(65 + v.variation)}</td><td className="td">{v.total}</td><td className="td">{v.sent}</td><td className="td">{v.replies}</td><td className="td">{d.trackOpens ? v.opens : '–'}</td><td className="td">{d.trackClicks ? v.clicks : '–'}</td><td className="td">{v.unsubscribes}</td></tr>)}</tbody></table>
          <p className="mt-2 text-xs text-ink-500">Replies are detected automatically when reply detection (IMAP) is on, or mark them by hand. Opens are estimates.</p></div>)}
      <div className="card mt-4 overflow-x-auto">
        <div className="flex items-center justify-between p-3"><h2 className="font-display font-semibold">Delivery status per recipient</h2>
          <select className="input !w-auto" value={st} onChange={(e) => { setSt(e.target.value); setPg(1); }} aria-label="Filter"><option value="">All</option>{['queued', 'sent', 'delivered', 'bounced', 'failed', 'skipped', 'cancelled', 'pending_approval'].map((s) => <option key={s}>{s}</option>)}</select></div>
        {m.data?.data.length ? <table className="w-full min-w-[640px]"><thead><tr className="border-y border-ink-100 dark:border-ink-800"><th className="th">Recipient</th><th className="th">Step</th><th className="th">Status</th><th className="th">Sent</th><th className="th">Note</th><th className="th" /></tr></thead>
          <tbody>{m.data.data.map((x) => <tr key={x._id} className="border-b border-ink-100 last:border-0 dark:border-ink-800"><td className="td">{x.toEmail}</td><td className="td">{x.step === 0 ? 'Initial' : `Follow-up ${x.step}`}</td><td className="td"><Status value={x.status} />{x.repliedAt && <span className="ml-1 text-xs text-leaf-700">replied</span>}</td><td className="td">{fmtDate(x.sentAt)}</td><td className="td max-w-xs truncate text-xs text-ink-500" title={x.error}>{x.error || ''}</td>
            <td className="td text-right">{x.status === 'sent' && !x.repliedAt && <button className="text-xs underline" onClick={async () => { await post(`/campaigns/messages/${x._id}/replied`); toast('Marked as replied; follow-ups stopped'); m.reload(); }}>Mark replied</button>}</td></tr>)}</tbody></table>
          : <Empty title="No messages yet" hint={d.status === 'draft' ? 'Start the campaign to queue messages.' : ''} />}
        <Pager p={m.data?.pagination} onPage={setPg} />
      </div>
    </>
  );
}
