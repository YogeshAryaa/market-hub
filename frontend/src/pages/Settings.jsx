import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { useAuth } from '../context/Auth';
import { put, post, del, download, errMsg } from '../api';
import { PageHeader, Field, useToast } from '../components/ui';

export default function Settings() {
  const { user, setUser, logout } = useAuth(); const toast = useToast(); const nav = useNavigate();
  const p = useForm({ defaultValues: { name: user.name, senderName: user.senderName || '', businessName: user.businessName || '', physicalAddress: user.physicalAddress || '' } });
  const pw = useForm(); const [delPw, setDelPw] = useState('');
  const saveProfile = p.handleSubmit(async (v) => { try { const r = await put('/auth/me', v); setUser(r.data); toast('Profile saved'); } catch (e) { toast(errMsg(e), 'error'); } });
  const savePw = pw.handleSubmit(async (v) => { try { await post('/auth/change-password', v); toast('Password changed'); pw.reset(); } catch (e) { toast(errMsg(e), 'error'); } });
  return (
    <>
      <PageHeader title="Settings" subtitle="Your details appear in every email footer." />
      <div className="grid gap-5 lg:grid-cols-2">
        <form onSubmit={saveProfile} className="card space-y-3 p-4"><h2 className="font-display font-semibold">Profile and email footer</h2>
          <Field label="Your name"><input className="input" {...p.register('name', { required: true })} /></Field><Field label="Sender name" hint="Used as {{sender_name}} and the From name"><input className="input" {...p.register('senderName')} /></Field>
          <Field label="Business name"><input className="input" {...p.register('businessName')} /></Field>
          <Field label="Business postal address" hint="Required before you can send. Marketing-email laws (CAN-SPAM, GDPR/PECR and others) expect a real contact address and an unsubscribe option."><textarea className="input" rows="2" {...p.register('physicalAddress')} /></Field>
          <button className="btn-primary">Save profile</button></form>
        <div className="space-y-5">
          <form onSubmit={savePw} className="card space-y-3 p-4"><h2 className="font-display font-semibold">Change password</h2><Field label="Current password"><input className="input" type="password" autoComplete="current-password" {...pw.register('currentPassword', { required: true })} /></Field><Field label="New password"><input className="input" type="password" autoComplete="new-password" {...pw.register('newPassword', { required: true, minLength: 8 })} /></Field><button className="btn-primary">Update password</button></form>
          <div className="card space-y-3 p-4"><h2 className="font-display font-semibold">Your data</h2><button className="btn-ghost" onClick={() => download('/auth/export', {}, 'marketinghub-export.json')}>Download all my data (JSON)</button>
            <div className="border-t border-ink-100 pt-3 dark:border-ink-800"><p className="mb-2 text-sm">Delete your account and every contact, campaign and message permanently.</p><div className="flex gap-2"><input className="input" type="password" placeholder="Confirm password" value={delPw} onChange={(e) => setDelPw(e.target.value)} /><button className="btn-danger" disabled={!delPw} onClick={async () => { if (!confirm('This cannot be undone. Delete everything?')) return; try { await del('/auth/me', { password: delPw }); await logout(); nav('/login'); } catch (e) { toast(errMsg(e), 'error'); } }}>Delete</button></div></div></div>
        </div>
      </div>
    </>
  );
}
