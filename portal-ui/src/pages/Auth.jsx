import { useState } from 'react';
import { ClipboardCheck } from 'lucide-react';
import { api } from '../api.js';
import { Field } from '../components/Field.jsx';

export function AuthScreen({ onLogin, onNotice, onTrainee }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [forgot, setForgot] = useState(false);
  const [roomCode, setRoomCode] = useState('');
  const roomValid = /^RM-[A-Z0-9]{4,12}$/.test(roomCode.trim().toUpperCase());
  // Trainees have no portal account: they join a batch room with its code and their national ID.
  const joinRoom = () => { if (roomValid) onTrainee(roomCode.trim().toUpperCase()); };

  async function submit(event) {
    event.preventDefault();
    setError('');
    setBusy(true);
    try {
      if (forgot) {
        const result = await api('/auth/forgot', { method: 'POST', body: JSON.stringify({ email }) });
        onNotice(result.message);
      } else {
        const result = await api('/auth/login', { method: 'POST', body: JSON.stringify({ email, password }) });
        await onLogin(result.mustChangePassword);
      }
    } catch (reason) {
      setError(reason.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="auth-page">
      <section className="auth-brand">
        <div className="brand-mark"><ClipboardCheck size={23} /></div>
        <span className="eyebrow">TALABAT / DELIVERY HERO</span>
        <h1>Better coaching.<br />Stronger teams.</h1>
        <p>Trainer Observation Portal</p>
        <div className="brand-foot"><span><span className="live-dot" /> Training operation workspace</span><small>Created by Ahmed Tarek @ 2026 talabat training team</small></div>
      </section>
      <form className="auth-card" onSubmit={submit}>
        <span className="eyebrow red">Secure sign in</span>
        <h2>{forgot ? 'Reset your password' : 'Welcome back'}</h2>
        <p className="muted">{forgot ? 'If your account is active, we’ll email a reset link.' : 'Sign in to your training workspace.'}</p>
        <Field field={{ id: 'email', label: 'Work email', type: 'email' }} value={email} onChange={setEmail} required />
        {!forgot && <Field field={{ id: 'password', label: 'Password', type: 'password' }} value={password} onChange={setPassword} required />}
        {error && <div className="notice error" role="alert">{error}</div>}
        <button className="button primary wide" disabled={busy}>{busy ? 'Please wait…' : forgot ? 'Send reset link' : 'Sign in'}</button>
        <button className="text-button centered" type="button" onClick={() => { setForgot(!forgot); setError(''); }}>
          {forgot ? 'Back to sign in' : 'Forgot password?'}
        </button>
        {!forgot && <div className="trainee-join">
          <span className="eyebrow red">Are you a trainee?</span>
          <p className="muted">Join your batch room with the code from your trainer.</p>
          <div className="trainee-join-row field">
            <input aria-label="Batch room code" placeholder="RM-ABC123" value={roomCode} maxLength={16} autoComplete="off"
              onChange={(event) => setRoomCode(event.target.value)}
              onKeyDown={(event) => { if (event.key === 'Enter') { event.preventDefault(); joinRoom(); } }} />
            <button className="button quiet" type="button" disabled={!roomValid} onClick={joinRoom}>Join room</button>
          </div>
        </div>}
      </form>
    </main>
  );
}

export function ResetScreen({ token, onDone }) {
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  async function submit(event) {
    event.preventDefault();
    setError('');
    if (password !== confirmation) return setError('Passwords do not match.');
    setBusy(true);
    try {
      await api('/auth/reset', { method: 'POST', body: JSON.stringify({ token, password }) });
      onDone('Password reset. Sign in with your new password.');
    } catch (reason) {
      setError(reason.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <main className="auth-page reset-page">
      <form className="auth-card" onSubmit={submit}>
        <span className="eyebrow red">PASSWORD RESET</span>
        <h2>Choose a new password</h2>
        <p className="muted">Use at least 8 characters. This reset link can only be used once.</p>
        <Field field={{ id: 'new-password', label: 'New password', type: 'password' }} value={password} onChange={setPassword} required />
        <Field field={{ id: 'confirm-password', label: 'Confirm password', type: 'password' }} value={confirmation} onChange={setConfirmation} required />
        {error && <div className="notice error">{error}</div>}
        <button className="button primary wide" disabled={busy || !token}>{busy ? 'Saving…' : 'Reset password'}</button>
      </form>
    </main>
  );
}

export function PasswordChange({ user, onChanged }) {
  const [currentPassword, setCurrentPassword] = useState('');
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  async function submit(event) {
    event.preventDefault();
    setError('');
    if (password !== confirmation) return setError('Passwords do not match.');
    setBusy(true);
    try {
      await api('/auth/change-password', {
        method: 'POST',
        body: JSON.stringify({ currentPassword, password }),
      });
      await onChanged();
    } catch (reason) {
      setError(reason.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <main className="auth-page reset-page">
      <form className="auth-card" onSubmit={submit}>
        <span className="eyebrow red">ACCOUNT SECURITY</span>
        <h2>Set a new password</h2>
        <p className="muted">Change your temporary password to continue.</p>
        {!user.mustChangePassword && <Field field={{ id: 'current-password', label: 'Current password', type: 'password' }} value={currentPassword} onChange={setCurrentPassword} required />}
        <Field field={{ id: 'new-password', label: 'New password', type: 'password' }} value={password} onChange={setPassword} required />
        <Field field={{ id: 'confirm-password', label: 'Confirm password', type: 'password' }} value={confirmation} onChange={setConfirmation} required />
        {error && <div className="notice error">{error}</div>}
        <button className="button primary wide" disabled={busy}>{busy ? 'Saving…' : 'Save new password'}</button>
      </form>
    </main>
  );
}
