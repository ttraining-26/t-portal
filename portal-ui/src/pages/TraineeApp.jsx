import { useEffect, useState } from 'react';
import { ClipboardCheck, LogOut } from 'lucide-react';
import TypingTest from './TypingTest.jsx';
import { NATIONAL_ID_PATTERN, ROOM_CODE_PATTERN, getTraineeToken, setTraineeToken, traineeApi } from '../lib/traineeApi.js';

/** Join screen + room for trainees: same portal, no portal account. */
export default function TraineeApp({ initialRoom = '', onExit }) {
  const [state, setState] = useState(null);
  const [booting, setBooting] = useState(Boolean(getTraineeToken()));
  const [roomCode, setRoomCode] = useState(initialRoom);
  const [nationalId, setNationalId] = useState('');
  const [first, setFirst] = useState({ full_name: '', work_email: '', phone_number: '', talabat_email: '' });
  const [firstTime, setFirstTime] = useState(Boolean(initialRoom));
  const [roomInfo, setRoomInfo] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!getTraineeToken()) return;
    traineeApi('bootstrap').then((data) => setState(data))
      .catch(() => setTraineeToken(''))
      .finally(() => setBooting(false));
  }, []);

  useEffect(() => {
    const code = roomCode.trim().toUpperCase();
    if (!ROOM_CODE_PATTERN.test(code)) { setRoomInfo(null); return undefined; }
    let cancelled = false;
    traineeApi('room-info', { room_code: code }).then((info) => { if (!cancelled) setRoomInfo(info || false); }).catch(() => { if (!cancelled) setRoomInfo(null); });
    return () => { cancelled = true; };
  }, [roomCode]);

  async function join(event) {
    event.preventDefault();
    setError('');
    if (!NATIONAL_ID_PATTERN.test(nationalId.trim())) { setError('National ID must be exactly 14 digits.'); return; }
    setBusy(true);
    try {
      const result = await traineeApi('trainee-login', {
        national_id: nationalId.trim(), room_code: roomCode.trim().toUpperCase(),
        ...(firstTime ? first : {}),
      });
      setTraineeToken(result.session_token);
      setState(result.state);
    } catch (reason) {
      setError(reason.message);
    } finally {
      setNationalId('');
      setBusy(false);
    }
  }

  function leave() { setTraineeToken(''); setState(null); onExit?.(); }

  if (booting) return <div className="loading-screen"><span className="loader" /> Loading your room…</div>;

  if (state?.mode === 'trainee') {
    const me = state.user;
    const trainee = {
      user: me,
      dailyTest: state.dailyTest,
      timerSeconds: state.timer_seconds,
      request: async (action, payload) => {
        const data = await traineeApi(action, payload);
        return action === 'bootstrap' ? data : data;
      },
    };
    return (
      <div className="trainee-shell">
        <header className="trainee-bar">
          <div className="brand-mark"><ClipboardCheck size={20} /></div>
          <div><strong>{me.name}</strong><span className="muted"> · {me.team_name} · Trainer {me.trainer_name}</span></div>
          <button className="button quiet" type="button" onClick={leave}><LogOut size={15} />Sign out</button>
        </header>
        <main className="trainee-main"><TypingTest user={{ name: me.name }} trainee={trainee} /></main>
      </div>
    );
  }

  return (
    <main className="auth-page">
      <section className="auth-brand">
        <div className="brand-mark"><ClipboardCheck size={23} /></div>
        <span className="eyebrow">TALABAT / DELIVERY HERO</span>
        <h1>Join your<br />batch room.</h1>
        <p>Typing simulator for trainees</p>
      </section>
      <form className="auth-card" onSubmit={join}>
        <span className="eyebrow red">Trainee sign in</span>
        <h2>Enter your room</h2>
        {roomInfo
          ? <p className="muted">{roomInfo.team_name} ({roomInfo.department}), trainer {roomInfo.trainer_name}</p>
          : <p className="muted">Use the room code from your trainer and your 14-digit national ID.</p>}
        <label className="field"><span className="field-label">Room code</span>
          <input value={roomCode} maxLength={16} autoComplete="off" placeholder="RM-ABC123" onChange={(event) => setRoomCode(event.target.value.toUpperCase())} required /></label>
        <label className="field"><span className="field-label">National ID</span>
          <input value={nationalId} inputMode="numeric" maxLength={14} autoComplete="off" onChange={(event) => setNationalId(event.target.value.replace(/\D/g, ''))} required /></label>
        <label className="field-check"><input type="checkbox" checked={firstTime} onChange={(event) => setFirstTime(event.target.checked)} /> First time here? Register with your details</label>
        {firstTime && <>
          <label className="field"><span className="field-label">Full name</span>
            <input value={first.full_name} onChange={(event) => setFirst({ ...first, full_name: event.target.value })} required /></label>
          <label className="field"><span className="field-label">Personal / work email</span>
            <input type="email" value={first.work_email} onChange={(event) => setFirst({ ...first, work_email: event.target.value })} required /></label>
          <label className="field"><span className="field-label">Phone number</span>
            <input value={first.phone_number} onChange={(event) => setFirst({ ...first, phone_number: event.target.value })} required /></label>
          <label className="field"><span className="field-label">Talabat email (optional)</span>
            <input type="email" value={first.talabat_email} onChange={(event) => setFirst({ ...first, talabat_email: event.target.value })} /></label>
        </>}
        {error && <div className="notice error" role="alert">{error}</div>}
        <button className="button primary wide" disabled={busy || !ROOM_CODE_PATTERN.test(roomCode.trim())}>{busy ? 'Please wait…' : 'Join room'}</button>
        <button className="text-button centered" type="button" onClick={onExit}>Staff sign in</button>
      </form>
    </main>
  );
}
