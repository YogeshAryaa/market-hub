import { useState } from 'react';
import { get, post, put, del, errMsg } from '../api';
import { PageHeader, Field, Modal, Status, Empty, Skeleton, useAsync, useToast, fmtDate } from '../components/ui';
import RichEditor from '../components/RichEditor';

export default function FollowUps() {
  const toast = useToast(); const fus = useAsync(() => get('/follow-ups'), []); const pend = useAsync(() => get('/follow-ups/pending'), []); const camps = useAsync(() => get('/campaigns', { limit: 100 }), []);
  const [open, setOpen] = useState(false); const [f, setF] = useState({ campaign: '', delayDays: 3, mode: 'manual', subject: '', body: '' });
  const run = async (fn, msg) => { try { await fn(); toast(msg); fus.reload(); pend.reload(); } catch (e) { toast(errMsg(e), 'error'); } };
  return (
    <>
      <PageHeader title="Follow-ups" subtitle="Sent automatically or after your approval. Stopped when a contact replies, unsubscribes or withdraws consent."><button className="btn-primary" onClick={() => setOpen(true)}>New follow-up step</button></PageHeader>
      {pend.data?.data.length > 0 && (
        <div className="card mb-5 overflow-x-auto"><h2 className="p-3 font-display font-semibold">Waiting for your approval ({pend.data.data.length})</h2>
          <table className="w-full min-w-[600px]"><tbody>{pend.data.data.map((m) => <tr key={m._id} className="border-t border-ink-100 dark:border-ink-800"><td className="td">{m.toEmail}</td><td className="td">{m.campaign?.name}</td><td className="td text-ink-500">{m.subject}</td><td className="td text-right"><button className="btn-primary mr-2 !py-1" onClick={() => run(() => post(`/follow-ups/messages/${m._id}/approve`), 'Approved and queued')}>Approve</button><button className="btn-ghost !py-1" onClick={() => run(() => post(`/follow-ups/messages/${m._id}/reject`), 'Rejected')}>Reject</button></td></tr>)}</tbody></table></div>)}
      <div className="card overflow-x-auto">
        {fus.loading && !fus.data ? <div className="p-4"><Skeleton rows={3} /></div> : !fus.data?.data.length ? <Empty title="No follow-ups configured" hint="Add a step to a campaign: wait N days after the first email, then email people who have not replied." /> : (
          <table className="w-full min-w-[680px]"><thead><tr className="border-b border-ink-100 dark:border-ink-800"><th className="th">Campaign</th><th className="th">Step</th><th className="th">After</th><th className="th">Mode</th><th className="th">Subject</th><th className="th">Status</th><th className="th">Pending / sent</th><th className="th" /></tr></thead>
            <tbody>{fus.data.data.map((x) => <tr key={x._id} className="border-b border-ink-100 last:border-0 dark:border-ink-800"><td className="td font-semibold">{x.campaign?.name}</td><td className="td">{x.step}</td><td className="td">{x.delayDays} days</td><td className="td">{x.mode === 'auto' ? 'Automatic' : 'Needs approval'}</td><td className="td">{x.subject}</td><td className="td"><Status value={x.status} /></td><td className="td">{(x.counts.pending_approval || 0) + (x.counts.queued || 0)} / {x.counts.sent || 0}</td>
              <td className="td whitespace-nowrap text-right"><button className="text-xs underline" onClick={() => run(() => put(`/follow-ups/${x._id}`, { status: x.status === 'active' ? 'paused' : 'active' }), 'Updated')}>{x.status === 'active' ? 'Pause' : 'Activate'}</button><button className="ml-3 text-xs text-red-600 underline" onClick={() => confirm('Delete this step?') && run(() => del(`/follow-ups/${x._id}`), 'Deleted')}>Delete</button></td></tr>)}</tbody></table>)}
      </div>
      <p className="mt-3 text-xs text-ink-500">Replies are not read automatically (no inbox access). Mark replies on the campaign page so follow-ups stop. Check runs every 30 seconds while the server is running. Last refreshed {fmtDate(new Date())}.</p>
      <Modal open={open} onClose={() => setOpen(false)} title="New follow-up step" wide>
        <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); run(async () => { await post('/follow-ups', { ...f, delayDays: Number(f.delayDays) }); setOpen(false); }, 'Follow-up saved'); }}>
          <Field label="Campaign"><select className="input" required value={f.campaign} onChange={(e) => setF({ ...f, campaign: e.target.value })}><option value="">Select…</option>{camps.data?.data.map((c) => <option key={c._id} value={c._id}>{c.name} ({c.status})</option>)}</select></Field>
          <div className="grid gap-3 sm:grid-cols-2"><Field label="Days after previous email"><input className="input" type="number" min="1" max="60" value={f.delayDays} onChange={(e) => setF({ ...f, delayDays: e.target.value })} /></Field>
            <Field label="Sending"><select className="input" value={f.mode} onChange={(e) => setF({ ...f, mode: e.target.value })}><option value="manual">I approve each batch</option><option value="auto">Send automatically</option></select></Field></div>
          <Field label="Subject"><input className="input" required value={f.subject} onChange={(e) => setF({ ...f, subject: e.target.value })} /></Field>
          <Field label="Message"><RichEditor minHeight={140} value={f.body} onChange={(b) => setF({ ...f, body: b })} /></Field>
          <div className="flex justify-end gap-2"><button type="button" className="btn-ghost" onClick={() => setOpen(false)}>Cancel</button><button className="btn-primary" disabled={!f.body}>Save step</button></div>
        </form>
      </Modal>
    </>
  );
}
