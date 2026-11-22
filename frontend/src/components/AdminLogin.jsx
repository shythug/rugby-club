import { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { LayoutDashboard } from 'lucide-react';
import { api } from '../api.js';
import { useNoIndex } from './AdminGuard.jsx';

const pad = n => String(n).padStart(2, '0');
const clock = s => `${Math.floor(s / 60)}:${pad(s % 60)}`;

// Private sign-in page: email + password first, then a 6-digit code
// (emailed to the admin, or taken from the admin's authenticator app)
export default function AdminLogin() {
  useNoIndex();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [checking, setChecking] = useState(true);
  const [step, setStep] = useState('credentials');          // credentials | code
  const [f, setF] = useState({ email: '', password: '' });
  const [code, setCode] = useState('');
  const [challenge, setChallenge] = useState(null);         // { id, method: 'email' | 'totp', maskedEmail }
  const [cooldown, setCooldown] = useState(0);              // seconds until "Resend" works (email codes only)
  const [expiresIn, setExpiresIn] = useState(0);            // seconds left to finish this sign-in
  const [err, setErr] = useState(params.get('expired') ? 'Your session ended. Please sign in again.' : '');
  const [info, setInfo] = useState('');
  const [busy, setBusy] = useState(false);
  const isApp = challenge?.method === 'totp';

  // Already signed in? Go straight to the dashboard. Also clears any token left by the old login.
  useEffect(() => {
    localStorage.removeItem('adminToken');
    api('/admin/auth/session').then(() => navigate('/admin/dashboard', { replace: true })).catch(() => setChecking(false));
  }, [navigate]);

  useEffect(() => {
    if (step !== 'code') return;
    const t = setInterval(() => { setCooldown(c => Math.max(0, c - 1)); setExpiresIn(c => Math.max(0, c - 1)); }, 1000);
    return () => clearInterval(t);
  }, [step]);

  const restart = message => { setStep('credentials'); setCode(''); setChallenge(null); setInfo(''); setErr(message || ''); };

  const submitCredentials = async e => {
    e.preventDefault(); setErr(''); setBusy(true);
    try {
      const r = await api('/admin/auth/login', { method: 'POST', body: f });
      setChallenge({ id: r.challengeId, method: r.method === 'totp' ? 'totp' : 'email', maskedEmail: r.maskedEmail || '' });
      setCooldown(Number(r.resendAfterSeconds) || 0); setExpiresIn(Number(r.expiresInSeconds) || 300);
      setF(prev => ({ ...prev, password: '' }));            // the password is not kept around
      setCode(''); setStep('code');
    } catch (x) { setErr(x.message); } finally { setBusy(false); }
  };

  const submitCode = async e => {
    e.preventDefault(); setErr(''); setInfo(''); setBusy(true);
    try {
      await api('/admin/auth/verify', { method: 'POST', body: { challengeId: challenge.id, code } });
      navigate('/admin/dashboard', { replace: true });
    } catch (x) {
      if (x.data?.restart) restart(x.message);
      else { setErr(x.data?.attemptsLeft != null ? `${x.message} ${x.data.attemptsLeft} attempt${x.data.attemptsLeft === 1 ? '' : 's'} left.` : x.message); setCode(''); }
    } finally { setBusy(false); }
  };

  const resend = async () => {
    setErr(''); setInfo(''); setBusy(true);
    try {
      const r = await api('/admin/auth/resend', { method: 'POST', body: { challengeId: challenge.id } });
      setChallenge(c => ({ ...c, id: r.challengeId }));
      setCooldown(Number(r.resendAfterSeconds) || 60); setExpiresIn(Number(r.expiresInSeconds) || 300); setCode('');
      setInfo('A new code is on its way. The old one no longer works.');
    } catch (x) {
      if (x.data?.restart) restart(x.message);
      else { if (x.data?.retryAfterSeconds) setCooldown(x.data.retryAfterSeconds); setErr(x.message); }
    } finally { setBusy(false); }
  };

  if (checking) return <div className="grid min-h-[60vh] place-items-center bg-green-950 text-white"><p role="status">Loading...</p></div>;

  return (
    <div className="grid min-h-[calc(100vh-7.5rem)] place-items-center bg-green-950 px-4 py-10">
      <div className="w-full max-w-sm rounded-xl border-t-4 border-gold bg-white p-8 text-ink shadow-xl">
        <div className="mb-5 flex items-center gap-3">
          <span className="grid h-11 w-11 place-items-center rounded-lg bg-pitch text-gold"><LayoutDashboard size={24} /></span>
          <h1 className="text-3xl leading-none">Admin sign in</h1>
        </div>

        {step === 'credentials' ? (
          <form onSubmit={submitCredentials} className="space-y-4">
            <label className="block"><span className="text-sm font-bold">Email</span>
              <input className="inp" type="email" autoComplete="username" required value={f.email} onChange={e => setF({ ...f, email: e.target.value })} /></label>
            <label className="block"><span className="text-sm font-bold">Password</span>
              <input className="inp" type="password" autoComplete="current-password" required value={f.password} onChange={e => setF({ ...f, password: e.target.value })} /></label>
            {err && <p role="alert" className="font-bold text-red-700">{err}</p>}
            <button className="btn btn-dark w-full" disabled={busy}>{busy ? 'Checking...' : 'Continue'}</button>
          </form>
        ) : (
          <form onSubmit={submitCode} className="space-y-4">
            {isApp
              ? <p className="text-sm">Open your <b>authenticator app</b> and enter the 6-digit code shown for <b>Gusii Warriors</b>.</p>
              : <p className="text-sm">We sent a 6-digit code to <b>{challenge.maskedEmail}</b>. Enter it below.</p>}
            <label className="block"><span className="text-sm font-bold">{isApp ? 'Authenticator code' : 'Verification code'}</span>
              <input className="inp text-center text-2xl tracking-[0.5em]" inputMode="numeric" autoComplete="one-time-code" pattern="\d{6}" maxLength={6} required autoFocus
                value={code} onChange={e => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))} aria-label="6-digit verification code" /></label>
            <p className="text-xs text-ink/70" aria-live="polite">
              {expiresIn > 0
                ? (isApp ? `Finish signing in within ${clock(expiresIn)}` : `Code expires in ${clock(expiresIn)}`)
                : (isApp ? 'This sign-in timed out. Start over.' : 'This code has expired. Request a new one.')}
            </p>
            {info && <p role="status" className="text-sm font-bold text-green-900">{info}</p>}
            {err && <p role="alert" className="font-bold text-red-700">{err}</p>}
            <button className="btn btn-dark w-full" disabled={busy || code.length !== 6 || expiresIn === 0}>{busy ? 'Checking...' : 'Verify and sign in'}</button>
            <div className="flex items-center justify-between text-sm">
              {isApp
                ? <span className="text-ink/60">Codes change every 30 seconds</span>
                : <button type="button" className="font-bold underline disabled:no-underline disabled:opacity-50" disabled={busy || cooldown > 0} onClick={resend}>
                    {cooldown > 0 ? `Resend code in ${cooldown}s` : 'Resend code'}
                  </button>}
              <button type="button" className="underline" onClick={() => restart('')}>Start over</button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}