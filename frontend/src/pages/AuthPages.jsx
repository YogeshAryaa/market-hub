import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { useAuth } from '../context/Auth';
import { post, errMsg } from '../api';
import { Field, Spinner } from '../components/ui';

function Shell({ title, sub, children, foot }) {
  return (
    <div className="grid min-h-screen lg:grid-cols-2">
      <div className="hidden bg-leaf-800 p-12 text-white lg:flex lg:flex-col lg:justify-between">
        <div className="font-display text-2xl font-bold">MarketingHub</div>
        <div><p className="font-display text-4xl font-bold leading-tight">One dashboard for every campaign you send.</p><p className="mt-4 max-w-md text-leaf-100">Import contacts, write once, send personalised variations, and respect every unsubscribe automatically.</p></div>
        <p className="text-sm text-leaf-200">Consent-first email marketing for freelancers and small teams.</p>
      </div>
      <div className="grid place-items-center p-6">
        <div className="w-full max-w-sm"><h1 className="font-display text-2xl font-bold">{title}</h1><p className="mb-6 text-sm text-ink-500">{sub}</p>{children}<p className="mt-6 text-center text-sm text-ink-500">{foot}</p></div>
      </div>
    </div>
  );
}
const Submit = ({ busy, children }) => <button className="btn-primary w-full" disabled={busy}>{busy && <Spinner className="h-4 w-4" />}{children}</button>;

export function Login() {
  const { register, handleSubmit, formState: { errors } } = useForm(); const { login } = useAuth(); const nav = useNavigate(); const [busy, setBusy] = useState(false); const [err, setErr] = useState('');
  const go = handleSubmit(async (d) => { setBusy(true); setErr(''); try { await login(d.email, d.password); nav('/'); } catch (e) { setErr(errMsg(e)); } finally { setBusy(false); } });
  return (
    <Shell title="Welcome back" sub="Sign in to your account" foot={<>New here? <Link className="font-semibold text-leaf-700" to="/register">Create an account</Link></>}>
      <form onSubmit={go} className="space-y-4" noValidate>
        <Field label="Email" error={errors.email && 'Enter your email'}><input className="input" type="email" autoComplete="email" {...register('email', { required: true })} /></Field>
        <Field label="Password" error={errors.password && 'Enter your password'}><input className="input" type="password" autoComplete="current-password" {...register('password', { required: true })} /></Field>
        {err && <p className="text-sm text-red-600" role="alert">{err}</p>}
        <Submit busy={busy}>Sign in</Submit>
        <p className="text-center text-sm"><Link className="text-ink-500 underline" to="/forgot-password">Forgot password?</Link></p>
      </form>
    </Shell>
  );
}
export function Register() {
  const { register, handleSubmit, formState: { errors } } = useForm(); const { register: signUp } = useAuth(); const nav = useNavigate(); const [busy, setBusy] = useState(false); const [err, setErr] = useState('');
  const go = handleSubmit(async (d) => { setBusy(true); setErr(''); try { await signUp(d.name, d.email, d.password); nav('/settings'); } catch (e) { setErr(errMsg(e)); } finally { setBusy(false); } });
  return (
    <Shell title="Create your account" sub="Free to use. Bring your own SMTP account." foot={<>Already registered? <Link className="font-semibold text-leaf-700" to="/login">Sign in</Link></>}>
      <form onSubmit={go} className="space-y-4" noValidate>
        <Field label="Name" error={errors.name && 'Enter your name'}><input className="input" autoComplete="name" {...register('name', { required: true })} /></Field>
        <Field label="Email" error={errors.email && 'Enter a valid email'}><input className="input" type="email" autoComplete="email" {...register('email', { required: true, pattern: /^\S+@\S+\.\S+$/ })} /></Field>
        <Field label="Password" hint="At least 8 characters" error={errors.password && 'Use at least 8 characters'}><input className="input" type="password" autoComplete="new-password" {...register('password', { required: true, minLength: 8 })} /></Field>
        {err && <p className="text-sm text-red-600" role="alert">{err}</p>}
        <Submit busy={busy}>Create account</Submit>
      </form>
    </Shell>
  );
}
export function ForgotPassword() {
  const { register, handleSubmit } = useForm(); const [done, setDone] = useState(false); const [busy, setBusy] = useState(false); const [err, setErr] = useState('');
  const go = handleSubmit(async (d) => { setBusy(true); try { await post('/auth/forgot-password', d); setDone(true); } catch (e) { setErr(errMsg(e)); } finally { setBusy(false); } });
  return (
    <Shell title="Reset your password" sub="We will email you a reset link." foot={<Link className="font-semibold text-leaf-700" to="/login">Back to sign in</Link>}>
      {done ? <p className="rounded-lg bg-leaf-50 p-4 text-sm text-leaf-800">If that email has an account, a reset link is on its way. It is valid for 1 hour.</p> : (
        <form onSubmit={go} className="space-y-4"><Field label="Email"><input className="input" type="email" {...register('email', { required: true })} /></Field>{err && <p className="text-sm text-red-600">{err}</p>}<Submit busy={busy}>Send reset link</Submit></form>)}
    </Shell>
  );
}
export function ResetPassword() {
  const [sp] = useSearchParams(); const nav = useNavigate(); const { register, handleSubmit, formState: { errors } } = useForm(); const [busy, setBusy] = useState(false); const [err, setErr] = useState('');
  const go = handleSubmit(async (d) => { setBusy(true); try { await post('/auth/reset-password', { token: sp.get('token'), password: d.password }); nav('/login'); } catch (e) { setErr(errMsg(e)); } finally { setBusy(false); } });
  return (
    <Shell title="Choose a new password" sub="Use at least 8 characters." foot={<Link className="font-semibold text-leaf-700" to="/login">Back to sign in</Link>}>
      <form onSubmit={go} className="space-y-4"><Field label="New password" error={errors.password && 'At least 8 characters'}><input className="input" type="password" autoComplete="new-password" {...register('password', { required: true, minLength: 8 })} /></Field>{err && <p className="text-sm text-red-600">{err}</p>}<Submit busy={busy}>Update password</Submit></form>
    </Shell>
  );
}
