import { useState, useEffect } from 'react';
import { useForm } from 'react-hook-form';
import { get, post, put, del, api, errMsg, download } from '../api';
import { PageHeader, Skeleton, Empty, Status, Badge, Modal, Field, Pager, useAsync, useToast, Spinner, fmtDate } from '../components/ui';

const scoreInfo = (s = 0) => (s < 0 ? ['Do not contact', 'red'] : s >= 40 ? ['Hot', 'green'] : s >= 15 ? ['Warm', 'amber'] : ['Cold', 'gray']);
const FIELDS = [['email', 'Email *'], ['firstName', 'First name'], ['lastName', 'Last name'], ['phone', 'Phone'], ['company', 'Company'], ['industry', 'Industry'], ['location', 'Location'], ['tags', 'Tags']];

function ContactForm({ open, onClose, contact, onSaved }) {
  const toast = useToast(); const { register, handleSubmit, reset, formState: { errors } } = useForm(); const [busy, setBusy] = useState(false);
  useEffect(() => { if (open) reset(contact ? { ...contact, tags: (contact.tags || []).join(', '), emailConsent: contact.consent?.email?.status || 'unknown' } : { emailConsent: 'unknown' }); }, [open, contact, reset]);
  const save = handleSubmit(async (d) => {
    setBusy(true);
    try {
      const body = { firstName: d.firstName || '', lastName: d.lastName || '', email: d.email || '', phone: d.phone || '', company: d.company || '', industry: d.industry || '', location: d.location || '', tags: (d.tags || '').split(',').map((t) => t.trim()).filter(Boolean) };
      if (contact) await put(`/contacts/${contact._id}`, body); else await post('/contacts', { ...body, emailConsent: d.emailConsent, consentSource: d.consentSource || 'entered manually' });
      toast('Contact saved'); onSaved(); onClose();
    } catch (e) { toast(errMsg(e), 'error'); } finally { setBusy(false); }
  });
  return (
    <Modal open={open} onClose={onClose} title={contact ? 'Edit contact' : 'Add contact'}>
      <form onSubmit={save} className="grid gap-3 sm:grid-cols-2" noValidate>
        <Field label="First name"><input className="input" {...register('firstName')} /></Field><Field label="Last name"><input className="input" {...register('lastName')} /></Field>
        <Field label="Email" error={errors.email && 'Enter a valid email'}><input className="input" type="email" {...register('email', { pattern: /^\S+@\S+\.\S+$/ })} /></Field><Field label="Phone"><input className="input" {...register('phone')} /></Field>
        <Field label="Company"><input className="input" {...register('company')} /></Field><Field label="Industry"><input className="input" {...register('industry')} /></Field>
        <Field label="Location"><input className="input" {...register('location')} /></Field><Field label="Tags" hint="Comma separated"><input className="input" {...register('tags')} /></Field>
        {!contact && <>
          <Field label="Email consent"><select className="input" {...register('emailConsent')}><option value="unknown">Not confirmed (cannot be emailed)</option><option value="granted">Granted: this person agreed to receive marketing email</option></select></Field>
          <Field label="How did they consent?" hint="e.g. signup form, event, customer agreement"><input className="input" {...register('consentSource')} /></Field></>}
        <div className="flex justify-end gap-2 sm:col-span-2"><button type="button" className="btn-ghost" onClick={onClose}>Cancel</button><button className="btn-primary" disabled={busy}>{busy && <Spinner className="h-4 w-4" />}Save contact</button></div>
      </form>
    </Modal>
  );
}

function ImportModal({ open, onClose, lists, onDone }) {
  const toast = useToast(); const [file, setFile] = useState(null); const [prev, setPrev] = useState(null); const [map, setMap] = useState({}); const [consent, setConsent] = useState(false); const [listId, setListId] = useState(''); const [busy, setBusy] = useState(false); const [result, setResult] = useState(null);
  useEffect(() => { if (open) { setFile(null); setPrev(null); setMap({}); setConsent(false); setListId(''); setResult(null); } }, [open]);
  const choose = async (f) => {
    setFile(f); setBusy(true); const fd = new FormData(); fd.append('file', f);
    try { const r = await api.post('/contacts/import/preview', fd); setPrev(r.data.data); setMap(r.data.data.suggestedMapping); } catch (e) { toast(errMsg(e), 'error'); setFile(null); } finally { setBusy(false); }
  };
  const run = async () => {
    setBusy(true); const fd = new FormData(); fd.append('file', file); fd.append('mapping', JSON.stringify(map)); fd.append('consentConfirmed', String(consent)); if (listId) fd.append('listId', listId);
    try { const r = await api.post('/contacts/import', fd); setResult(r.data.data); onDone(); } catch (e) { toast(errMsg(e), 'error'); } finally { setBusy(false); }
  };
  return (
    <Modal open={open} onClose={onClose} title="Import contacts" wide>
      {result ? (
        <div className="space-y-3 text-sm"><p className="font-display text-lg font-semibold">Import finished</p>
          <ul className="list-disc pl-5"><li>{result.imported} contacts imported</li><li>{result.duplicatesSkipped} already existed and were skipped</li><li>{result.invalid.length} rows had problems</li></ul>
          {result.invalid.length > 0 && <div className="max-h-40 overflow-y-auto rounded-lg bg-ink-50 p-3 dark:bg-ink-800">{result.invalid.slice(0, 100).map((i) => <p key={i.row}>Row {i.row}: {i.reason}</p>)}</div>}
          <div className="flex justify-end"><button className="btn-primary" onClick={onClose}>Done</button></div></div>
      ) : !prev ? (
        <div className="space-y-3"><p className="text-sm text-ink-500">Upload a CSV or Excel file (max 5 MB, 5,000 rows). The first row must be column headers.</p>
          <input type="file" accept=".csv,.xlsx,.xls" className="input" onChange={(e) => e.target.files[0] && choose(e.target.files[0])} />{busy && <Spinner />}</div>
      ) : (
        <div className="space-y-4">
          <p className="text-sm">Match your columns. <b>{prev.totalRows}</b> rows found in <b>{file.name}</b>.</p>
          <div className="grid gap-2 sm:grid-cols-2">{FIELDS.map(([f, label]) => <Field key={f} label={label}><select className="input" value={map[f] || ''} onChange={(e) => setMap({ ...map, [f]: e.target.value || undefined })}><option value="">— skip —</option>{prev.headers.map((h) => <option key={h}>{h}</option>)}</select></Field>)}</div>
          <div className="overflow-x-auto rounded-lg border border-ink-200 dark:border-ink-800"><table className="w-full text-xs"><thead><tr>{prev.headers.map((h) => <th key={h} className="th">{h}</th>)}</tr></thead><tbody>{prev.sample.map((r, i) => <tr key={i}>{r.map((c, j) => <td key={j} className="px-3 py-1.5">{c}</td>)}</tr>)}</tbody></table></div>
          <Field label="Add to list (optional)"><select className="input" value={listId} onChange={(e) => setListId(e.target.value)}><option value="">No list</option>{lists.map((l) => <option key={l._id} value={l._id}>{l.name}</option>)}</select></Field>
          <label className="flex items-start gap-2 rounded-lg bg-amber-50 p-3 text-sm dark:bg-amber-950/40"><input type="checkbox" className="mt-1" checked={consent} onChange={(e) => setConsent(e.target.checked)} /><span>I confirm these people agreed to receive marketing email from me. Without this, contacts are imported but <b>cannot be emailed</b> until consent is recorded.</span></label>
          <div className="flex justify-end gap-2"><button className="btn-ghost" onClick={() => setPrev(null)}>Choose another file</button><button className="btn-primary" disabled={busy || !map.email} onClick={run}>{busy && <Spinner className="h-4 w-4" />}Import contacts</button></div>
        </div>)}
    </Modal>
  );
}

export default function Contacts() {
  const toast = useToast(); const [pg, setPg] = useState(1); const [f, setF] = useState({ q: '', industry: '', location: '', list: '', consent: '', status: '', sort: '' }); const [dq, setDq] = useState('');
  const [sel, setSel] = useState([]); const [edit, setEdit] = useState(null); const [showImport, setShowImport] = useState(false); const [newList, setNewList] = useState(false); const [listName, setListName] = useState('');
  useEffect(() => { const t = setTimeout(() => { setF((x) => ({ ...x, q: dq })); setPg(1); }, 300); return () => clearTimeout(t); }, [dq]);
  const { data, loading, reload } = useAsync(() => get('/contacts', { ...f, page: pg, limit: 25 }), [f, pg]);
  const lists = useAsync(() => get('/contact-lists'), []);
  const rows = data?.data || []; const L = lists.data?.data || [];
  const setFilter = (k, v) => { setF({ ...f, [k]: v }); setPg(1); };
  const toggle = (id) => setSel((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));
  const act = async (fn, msg) => { try { await fn(); toast(msg); setSel([]); reload(); lists.reload(); } catch (e) { toast(errMsg(e), 'error'); } };
  const consentChange = (c, status) => act(() => post(`/contacts/${c._id}/consent`, { channel: 'email', status, source: status === 'granted' ? prompt('How did this person consent? (e.g. signup form, event)') || '' : 'withdrawn by account owner' }), 'Consent updated');
  return (
    <>
      <PageHeader title="Contacts" subtitle="Email consent is tracked per contact. Only people with granted consent can be emailed.">
        <button className="btn-ghost" onClick={() => download('/contacts/export', { format: 'csv', list: f.list || undefined }, 'contacts.csv')}>Export CSV</button>
        <button className="btn-ghost" onClick={() => download('/contacts/export', { format: 'xlsx', list: f.list || undefined }, 'contacts.xlsx')}>Export Excel</button>
        <button className="btn-ghost" onClick={() => setShowImport(true)}>Import</button><button className="btn-primary" onClick={() => setEdit({})}>Add contact</button>
      </PageHeader>
      <div className="card mb-4 grid gap-2 p-3 sm:grid-cols-2 lg:grid-cols-7">
        <input className="input lg:col-span-2" placeholder="Search name, email, company…" value={dq} onChange={(e) => setDq(e.target.value)} aria-label="Search contacts" />
        <input className="input" placeholder="Industry" value={f.industry} onChange={(e) => setFilter('industry', e.target.value)} /><input className="input" placeholder="Location" value={f.location} onChange={(e) => setFilter('location', e.target.value)} />
        <select className="input" value={f.list} onChange={(e) => setFilter('list', e.target.value)} aria-label="List"><option value="">All lists</option>{L.map((l) => <option key={l._id} value={l._id}>{l.name} ({l.contactCount})</option>)}</select>
        <select className="input" value={f.consent} onChange={(e) => setFilter('consent', e.target.value)} aria-label="Consent"><option value="">Any consent</option><option value="granted">Granted</option><option value="unknown">Not confirmed</option><option value="revoked">Revoked</option></select>
        <select className="input" value={f.sort} onChange={(e) => setFilter('sort', e.target.value)} aria-label="Sort"><option value="">Newest first</option><option value="score">Most engaged first</option></select>
      </div>
      <div className="mb-3 flex flex-wrap items-center gap-2 text-sm">
        <button className="btn-ghost" onClick={() => setNewList(true)}>New list</button>
        {sel.length > 0 && <>
          <span className="text-ink-500">{sel.length} selected</span>
          <select className="input !w-auto" value="" onChange={(e) => e.target.value && act(() => post('/contacts/bulk-list', { ids: sel, listId: e.target.value }), 'Added to list')} aria-label="Add to list"><option value="">Add to list…</option>{L.map((l) => <option key={l._id} value={l._id}>{l.name}</option>)}</select>
          <button className="btn-danger" onClick={() => confirm(`Delete ${sel.length} contacts?`) && act(() => post('/contacts/bulk-delete', { ids: sel }), 'Contacts deleted')}>Delete</button></>}
      </div>
      <div className="card overflow-x-auto">
        {loading && !rows.length ? <div className="p-4"><Skeleton /></div> : !rows.length ? <Empty title="No contacts found" hint="Import a CSV/Excel file or add a contact. Remember to record consent so they can receive email." action={<button className="btn-primary" onClick={() => setShowImport(true)}>Import contacts</button>} /> : (
          <table className="w-full min-w-[900px]"><thead><tr className="border-b border-ink-100 dark:border-ink-800"><th className="th w-8"><input type="checkbox" aria-label="Select all" checked={sel.length === rows.length} onChange={(e) => setSel(e.target.checked ? rows.map((r) => r._id) : [])} /></th><th className="th">Name</th><th className="th">Email</th><th className="th">Company</th><th className="th">Email consent</th><th className="th">Status</th><th className="th" title="Replies +40, clicks +10 each (max 3), opens +3 each (max 5), bounce -50">Engagement</th><th className="th" /></tr></thead>
            <tbody>{rows.map((c) => (
              <tr key={c._id} className="border-b border-ink-100 last:border-0 dark:border-ink-800">
                <td className="td"><input type="checkbox" aria-label="Select" checked={sel.includes(c._id)} onChange={() => toggle(c._id)} /></td>
                <td className="td font-semibold">{[c.firstName, c.lastName].filter(Boolean).join(' ') || '–'}</td><td className="td">{c.email || '–'}</td><td className="td">{c.company || '–'}</td>
                <td className="td"><Status value={c.consent?.email?.status || 'unknown'} /></td><td className="td"><Status value={c.status} /></td>
                <td className="td"><Badge tone={scoreInfo(c.score)[1]}>{scoreInfo(c.score)[0]} ({c.score || 0})</Badge></td>
                <td className="td text-right whitespace-nowrap">
                  {c.consent?.email?.status === 'granted' ? <button className="text-xs underline" onClick={() => consentChange(c, 'revoked')}>Revoke</button> : c.status === 'active' && c.email && <button className="text-xs underline" onClick={() => consentChange(c, 'granted')}>Record consent</button>}
                  <button className="ml-3 text-xs underline" onClick={() => setEdit(c)}>Edit</button>
                  <button className="ml-3 text-xs text-red-600 underline" onClick={() => confirm('Delete this contact?') && act(() => del(`/contacts/${c._id}`), 'Contact deleted')}>Delete</button></td></tr>))}</tbody></table>)}
        <Pager p={data?.pagination} onPage={setPg} />
      </div>
      <ContactForm open={!!edit} contact={edit?._id ? edit : null} onClose={() => setEdit(null)} onSaved={reload} />
      <ImportModal open={showImport} lists={L} onClose={() => setShowImport(false)} onDone={() => { reload(); lists.reload(); }} />
      <Modal open={newList} onClose={() => setNewList(false)} title="New list"><form className="space-y-3" onSubmit={(e) => { e.preventDefault(); act(() => post('/contact-lists', { name: listName }), 'List created').then(() => { setNewList(false); setListName(''); }); }}><Field label="List name"><input className="input" required value={listName} onChange={(e) => setListName(e.target.value)} /></Field><div className="flex justify-end gap-2"><button type="button" className="btn-ghost" onClick={() => setNewList(false)}>Cancel</button><button className="btn-primary">Create list</button></div></form></Modal>
    </>
  );
}
