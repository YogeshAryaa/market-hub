import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { get, post, put, del, errMsg } from '../api';
import { PageHeader, Modal, Field, Empty, Skeleton, useAsync, useToast, fmtDate } from '../components/ui';
import RichEditor from '../components/RichEditor';

const starters = [
  { name: 'Introduce my services', category: 'Outreach', subject: 'Quick idea for {{company_name|your business}}', body: '<p>Hi {{first_name|there}},</p><p>I help businesses like {{company_name|yours}} with [your service]. [One sentence about the result you deliver].</p><p>Would you be open to a short call this week?</p><p>Best,<br>{{sender_name}}</p>' },
  { name: 'Friendly follow-up', category: 'Follow-up', subject: 'Following up, {{first_name|there}}', body: '<p>Hi {{first_name|there}},</p><p>I wanted to follow up on my earlier note. If this is not a priority right now, no problem at all. Just let me know.</p><p>{{sender_name}}</p>' },
];
export default function Templates() {
  const toast = useToast(); const nav = useNavigate(); const { data, loading, reload } = useAsync(() => get('/templates'), []); const [edit, setEdit] = useState(null);
  const rows = data?.data || [];
  const save = async () => { try { edit._id ? await put(`/templates/${edit._id}`, { name: edit.name, category: edit.category, subject: edit.subject, body: edit.body }) : await post('/templates', { name: edit.name, category: edit.category, subject: edit.subject, body: edit.body }); toast('Template saved'); setEdit(null); reload(); } catch (e) { toast(errMsg(e), 'error'); } };
  return (
    <>
      <PageHeader title="Templates" subtitle="Reusable messages. Start a campaign from any of them."><button className="btn-primary" onClick={() => setEdit({ name: '', category: '', subject: '', body: '' })}>New template</button></PageHeader>
      {loading && !data ? <Skeleton /> : !rows.length ? (
        <div className="card"><Empty title="No templates yet" hint="Start from an example or save any campaign message as a template." action={<div className="flex flex-wrap justify-center gap-2">{starters.map((s) => <button key={s.name} className="btn-ghost" onClick={() => setEdit(s)}>{s.name}</button>)}</div>} /></div>
      ) : (
        <div className="grid gap-3 md:grid-cols-2">{rows.map((t) => (
          <div key={t._id} className="card p-4"><div className="flex items-start justify-between"><div><h2 className="font-display font-semibold">{t.name}</h2><p className="text-xs text-ink-500">{t.category || 'General'} · updated {fmtDate(t.updatedAt)}</p></div></div>
            <p className="mt-2 truncate text-sm font-medium">{t.subject}</p><p className="mt-1 line-clamp-3 text-sm text-ink-500">{t.body.replace(/<[^>]+>/g, ' ')}</p>
            <div className="mt-3 flex gap-3 text-sm"><button className="btn-primary !py-1" onClick={() => nav('/campaigns/new', { state: { draft: { name: t.name, subject: t.subject, body: t.body } } })}>Use in campaign</button><button className="underline" onClick={() => setEdit(t)}>Edit</button><button className="text-red-600 underline" onClick={async () => { if (confirm('Delete template?')) { await del(`/templates/${t._id}`); reload(); } }}>Delete</button></div></div>))}</div>)}
      <Modal open={!!edit} onClose={() => setEdit(null)} title={edit?._id ? 'Edit template' : 'New template'} wide>
        {edit && <div className="space-y-3"><div className="grid gap-3 sm:grid-cols-2"><Field label="Name"><input className="input" value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} /></Field><Field label="Category"><input className="input" value={edit.category || ''} onChange={(e) => setEdit({ ...edit, category: e.target.value })} /></Field></div>
          <Field label="Subject"><input className="input" value={edit.subject} onChange={(e) => setEdit({ ...edit, subject: e.target.value })} /></Field><Field label="Message"><RichEditor value={edit.body} onChange={(b) => setEdit({ ...edit, body: b })} /></Field>
          <div className="flex justify-end gap-2"><button className="btn-ghost" onClick={() => setEdit(null)}>Cancel</button><button className="btn-primary" disabled={!edit.name.trim()} onClick={save}>Save template</button></div></div>}
      </Modal>
    </>
  );
}
