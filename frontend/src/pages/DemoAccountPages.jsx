import { useState } from 'react';
import { Link } from 'react-router-dom';
import api from '../api/client';
import { INDIAN_STATES } from '../utils/formatters';

const inputClass = 'mt-1 w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-900 focus:border-[#8B1D24] focus:outline-none focus:ring-2 focus:ring-[#8B1D24]/20';
const buttonClass = 'w-full rounded-lg bg-[#8B1D24] px-4 py-3 text-sm font-semibold text-white hover:bg-[#73161C] disabled:opacity-60';
function Shell({ title, children }) {
  return <main className="min-h-screen bg-slate-50 px-4 py-12 text-slate-900"><div className="mx-auto max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
    <Link to="/login" className="text-sm font-semibold text-[#8B1D24]">InvoiceHub</Link>
    <h1 className="mt-5 text-2xl font-bold">{title}</h1>{children}
  </div></main>;
}
function Field({ label, ...props }) {
  return <label className="block text-sm font-medium text-slate-700">{label}<input className={inputClass} {...props} /></label>;
}
function RecoveryResult({ recoveryKey, message }) {
  return <div className="mt-6 space-y-4"><p className="text-sm leading-6 text-slate-700">{message} Save this recovery key somewhere private. It will not be shown again.</p>
    <div className="break-all rounded-lg border border-amber-200 bg-amber-50 p-4 font-mono text-sm" aria-label="Recovery key">{recoveryKey}</div>
    <Link to="/login" className="inline-block font-semibold text-[#8B1D24] underline">Continue to sign in</Link>
  </div>;
}
export function DemoRegisterPage() {
  const [form, setForm] = useState({ name:'', email:'', companyName:'', stateCode:'27', password:'', invite:'' });
  const [recoveryKey, setRecoveryKey] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const update = name => e => { const next = e.target.value; setForm(value => ({...value, [name]:next})); };
  async function submit(e) {
    e.preventDefault(); setError(''); setBusy(true);
    try {
      const state = INDIAN_STATES.find(s => s.code === form.stateCode);
      const {data} = await api.post('/auth/register', {...form, stateName:state?.name || ''});
      if (!data.recoveryKey) throw new Error('Account created, but no recovery key was returned. Contact your administrator.');
      setRecoveryKey(data.recoveryKey);
      setForm(value => ({...value,password:'',invite:''}));
    } catch (err) { setError(err.response?.data?.message || err.message || 'Unable to create account.'); }
    finally { setBusy(false); }
  }
  return <Shell title="Create your account">{recoveryKey ? <RecoveryResult recoveryKey={recoveryKey} message="Your account has been created." /> : <form className="mt-6 space-y-4" onSubmit={submit}>
    <Field label="Your name" value={form.name} onChange={update('name')} autoComplete="name" required maxLength={90} />
    <Field label="Email address" type="email" value={form.email} onChange={update('email')} autoComplete="email" required maxLength={180} />
    <Field label="Company name" value={form.companyName} onChange={update('companyName')} required maxLength={90} />
    <label className="block text-sm font-medium text-slate-700">State<select className={inputClass} value={form.stateCode} onChange={update('stateCode')}>{INDIAN_STATES.map(state => <option key={state.code} value={state.code}>{state.name}</option>)}</select></label>
    <Field label="Invitation code" value={form.invite} onChange={update('invite')} required autoComplete="off" />
    <Field label="Password" type="password" value={form.password} onChange={update('password')} autoComplete="new-password" required minLength={10} maxLength={72} />
    <p className="text-xs text-slate-500">Use at least 10 characters and no more than 72 bytes.</p>
    {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
    <button className={buttonClass} disabled={busy}>{busy ? 'Creating account…' : 'Create account'}</button>
    <p className="text-center text-sm text-slate-600">Already have an account? <Link to="/login" className="font-semibold text-[#8B1D24] underline">Sign in</Link></p>
  </form>}</Shell>;
}
export function DemoRecoveryPage() {
  const [email, setEmail] = useState('');
  const [key, setKey] = useState('');
  const [password, setPassword] = useState('');
  const [recoveryKey, setRecoveryKey] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  async function submit(e) {
    e.preventDefault(); setError(''); setBusy(true);
    try {
      const {data} = await api.post('/auth/reset-password', { email, recoveryKey:key, password });
      if (!data.recoveryKey) throw new Error('Password changed, but no recovery key was returned. Contact your administrator.');
      setRecoveryKey(data.recoveryKey);
      setEmail(''); setKey(''); setPassword('');
    } catch (err) { setError(err.response?.data?.message || err.message || 'Unable to reset password.'); }
    finally { setBusy(false); }
  }
  return <Shell title="Reset password">{recoveryKey ? <RecoveryResult recoveryKey={recoveryKey} message="Your password has been changed. Your previous recovery key no longer works." /> : <form className="mt-6 space-y-4" onSubmit={submit}>
    <p className="text-sm text-slate-600">Enter your email and the recovery key saved when your account was created.</p>
    <Field label="Email address" type="email" value={email} onChange={e => setEmail(e.target.value)} autoComplete="email" required />
    <Field label="Recovery key" value={key} onChange={e => setKey(e.target.value)} autoComplete="off" required />
    <Field label="New password" type="password" value={password} onChange={e => setPassword(e.target.value)} autoComplete="new-password" required minLength={10} maxLength={72} />
    {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
    <button className={buttonClass} disabled={busy}>{busy ? 'Updating…' : 'Reset password'}</button>
    <Link to="/login" className="block text-center text-sm font-semibold text-[#8B1D24] underline">Back to sign in</Link>
  </form>}</Shell>;
}
