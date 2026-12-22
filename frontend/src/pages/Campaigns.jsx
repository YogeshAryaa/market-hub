import { Link, useNavigate } from 'react-router-dom';
import { useState } from 'react';
import { get } from '../api';
import { PageHeader, Skeleton, Empty, Status, useAsync, fmtDate, Pager } from '../components/ui';

export default function Campaigns() {
  const [pg, setPg] = useState(1); const [status, setStatus] = useState(''); const nav = useNavigate();
  const { data, loading } = useAsync(() => get('/campaigns', { page: pg, status: status || undefined }), [pg, status]);
  const rows = data?.data;
  return (
    <>
      <PageHeader title="Campaigns" subtitle="Email campaigns to consenting contacts"><select className="input !w-auto" value={status} onChange={(e) => { setStatus(e.target.value); setPg(1); }} aria-label="Status"><option value="">All statuses</option>{['draft', 'scheduled', 'processing', 'paused', 'completed', 'cancelled', 'failed'].map((s) => <option key={s}>{s}</option>)}</select><Link to="/campaigns/new" className="btn-primary">New campaign</Link></PageHeader>
      <div className="card overflow-x-auto">
        {loading && !rows ? <div className="p-4"><Skeleton /></div> : !rows?.length ? <Empty title="No campaigns yet" hint="Write one message, preview it, and send to a list of contacts who opted in." action={<Link to="/campaigns/new" className="btn-primary">Create your first campaign</Link>} /> : (
          <table className="w-full min-w-[640px]"><thead><tr className="border-b border-ink-100 dark:border-ink-800"><th className="th">Name</th><th className="th">Status</th><th className="th">Audience</th><th className="th">Sent</th><th className="th">Bounced / failed</th><th className="th">Created</th></tr></thead>
            <tbody>{rows.map((c) => { const n = c.counts; const total = Object.values(n).reduce((a, b) => a + b, 0); return (
              <tr key={c._id} className="cursor-pointer border-b border-ink-100 last:border-0 hover:bg-ink-50 dark:border-ink-800 dark:hover:bg-ink-800/50" onClick={() => nav(`/campaigns/${c._id}`)}>
                <td className="td font-semibold"><Link to={`/campaigns/${c._id}`} onClick={(e) => e.stopPropagation()}>{c.name}</Link></td><td className="td"><Status value={c.status} /></td><td className="td">{c.list?.name || 'All contacts'}</td>
                <td className="td">{(n.sent || 0) + (n.delivered || 0)}{total ? ` / ${total}` : ''}</td><td className="td">{(n.bounced || 0)} / {(n.failed || 0)}</td><td className="td text-ink-500">{fmtDate(c.createdAt)}</td></tr>); })}</tbody></table>)}
        <Pager p={data?.pagination} onPage={setPg} />
      </div>
    </>
  );
}
