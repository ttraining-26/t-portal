import { useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, CheckCircle2, Clock3, Keyboard, Play, RefreshCw, Send, ShieldCheck } from 'lucide-react';
import { api, titleCase } from '../api.js';
import Select from '../components/Select.jsx';

const DURATIONS = [60, 120, 180, 300];
const requestPortalTyping = (action, payload = {}) => api('/typing', {
  method: 'POST',
  body: JSON.stringify({ action, ...payload }),
});

function formatDate(value) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? String(value || '—') : date.toLocaleString();
}

function statusLabel(status) {
  return titleCase(status || 'unknown');
}

/**
 * Typing practice. Portal users practise freely (`/portal/api/typing`). A trainee (`trainee` prop) is locked to their room:
 * their department, the room timer and, when the trainer set one, today's daily test. The server is authoritative either way.
 */
export default function TypingTest({ user, trainee = null }) {
  const requestTyping = trainee?.request || requestPortalTyping;
  const locked = trainee?.dailyTest || null;
  const normalize = (data) => (trainee ? { scenarios: data.scenarios || [], history: data.myHistory || [], server_now: data.server_now } : data);
  const [scenarios, setScenarios] = useState([]);
  const [history, setHistory] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [department, setDepartment] = useState(trainee?.user?.department || 'Customer Care');
  const [language, setLanguage] = useState(locked?.language || (trainee ? 'ALL' : 'EN'));
  const [duration, setDuration] = useState(trainee ? Number(trainee.timerSeconds || 120) : 120);
  const [scenarioId, setScenarioId] = useState('');
  const [run, setRun] = useState(null);
  const [turnIndex, setTurnIndex] = useState(0);
  const [typed, setTyped] = useState('');
  const [replies, setReplies] = useState([]);
  const [deadline, setDeadline] = useState(null);
  const [remaining, setRemaining] = useState(0);
  const [result, setResult] = useState(null);
  const inputRef = useRef(null);
  const clockOffset = useRef(0);
  const lastInputLength = useRef(0);
  const signals = useRef({ large_jump: 0, blocked_paste: 0 });
  const submitting = useRef(false);
  const submitRef = useRef(null);

  const available = useMemo(() => (locked
    ? scenarios.filter((scenario) => scenario.id === locked.scenario_id)
    : scenarios.filter((scenario) => scenario.dept === department && (language === 'ALL' || scenario.lang === language))),
  [scenarios, department, language, locked]);
  const selectedScenario = available.find((scenario) => scenario.id === scenarioId) || available[0] || null;
  const activeScenario = run ? scenarios.find((scenario) => scenario.id === run.scenarioId) : selectedScenario;
  const currentTurn = activeScenario?.turns?.[turnIndex];
  const running = Boolean(run && deadline && !result);

  async function refresh() {
    const data = normalize(await requestTyping('bootstrap'));
    setScenarios(Array.isArray(data.scenarios) ? data.scenarios : []);
    setHistory(Array.isArray(data.history) ? data.history : []);
    if (data.server_now) clockOffset.current = Date.parse(data.server_now) - Date.now();
  }

  useEffect(() => {
    let active = true;
    requestTyping('bootstrap').then((raw) => {
      const data = normalize(raw);
      if (!active) return;
      setScenarios(Array.isArray(data.scenarios) ? data.scenarios : []);
      setHistory(Array.isArray(data.history) ? data.history : []);
      if (data.server_now) clockOffset.current = Date.parse(data.server_now) - Date.now();
    }).catch((reason) => {
      if (active) setError(reason.message);
    }).finally(() => {
      if (active) setLoading(false);
    });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (!available.some((scenario) => scenario.id === scenarioId)) {
      setScenarioId(available[0]?.id || '');
    }
  }, [available, scenarioId]);

  async function submitTurn(timedOut = false) {
    const currentRun = run;
    const scenario = currentRun && scenarios.find((item) => item.id === currentRun.scenarioId);
    if (!currentRun || !scenario || !currentTurn || submitting.current) return;
    const reply = timedOut ? '' : typed.trim();
    if (!reply && !timedOut) return;
    submitting.current = true;
    setBusy(true);
    setError('');
    try {
      const outcome = await requestTyping('submit-scenario-turn', {
        session_id: currentRun.sessionId,
        scenario_id: currentRun.scenarioId,
        turn_index: turnIndex + 1,
        typed: reply,
        timed_out: timedOut,
        signals: timedOut ? undefined : signals.current,
      });
      if (outcome.server_now) clockOffset.current = Date.parse(outcome.server_now) - Date.now();
      const accepted = outcome.timed_out ? '' : reply;
      const nextReplies = [...replies, {
        typed: accepted,
        timedOut: Boolean(outcome.timed_out),
        accuracy: Number(outcome.accuracy || 0),
      }];
      setReplies(nextReplies);
      setTyped('');
      lastInputLength.current = 0;
      signals.current = { large_jump: 0, blocked_paste: 0 };

      if (outcome.completed || turnIndex + 1 >= scenario.turns.length) {
        setResult(outcome.result || null);
        setRun(null);
        setDeadline(null);
        setRemaining(0);
        if (Array.isArray(outcome.history)) setHistory(outcome.history);
        else refresh().catch((reason) => setError(reason.message));
        return;
      }

      const nextTurn = turnIndex + 1;
      setTurnIndex(nextTurn);
      const nextDeadline = Date.parse(outcome.next_turn_started_at) + currentRun.turnDuration * 1000;
      setDeadline(nextDeadline);
      setRemaining(Math.max(0, Math.ceil((nextDeadline - (Date.now() + clockOffset.current)) / 1000)));
      window.setTimeout(() => inputRef.current?.focus(), 0);
    } catch (reason) {
      if (reason.data?.expired || reason.data?.result) {
        setResult(reason.data.result || null);
        setRun(null);
        setDeadline(null);
        setRemaining(0);
        if (reason.data.result) refresh().catch((refreshError) => setError(refreshError.message));
      } else {
        setError(reason.message);
      }
    } finally {
      submitting.current = false;
      setBusy(false);
    }
  }

  useEffect(() => {
    submitRef.current = submitTurn;
  });

  useEffect(() => {
    if (!running) return undefined;
    const tick = () => {
      const left = Math.max(0, Math.ceil((deadline - (Date.now() + clockOffset.current)) / 1000));
      setRemaining(left);
      if (left === 0) submitRef.current?.(true);
    };
    tick();
    const timer = window.setInterval(tick, 250);
    return () => window.clearInterval(timer);
  }, [running, deadline]);

  async function startTest() {
    if (!selectedScenario || busy) return;
    setBusy(true);
    setError('');
    setResult(null);
    try {
      const session = await requestTyping('start-scenario-session', {
        scenario_id: selectedScenario.id,
        department,
        duration_seconds: Number(duration),
      });
      if (session.server_now) clockOffset.current = Date.parse(session.server_now) - Date.now();
      const turnDuration = Number(session.turn_duration_seconds || duration);
      const firstDeadline = Date.parse(session.started_at) + turnDuration * 1000;
      setRun({ sessionId: session.session_id, scenarioId: selectedScenario.id, turnDuration });
      setTurnIndex(0);
      setTyped('');
      setReplies([]);
      setDeadline(firstDeadline);
      setRemaining(Math.max(0, Math.ceil((firstDeadline - (Date.now() + clockOffset.current)) / 1000)));
      signals.current = { large_jump: 0, blocked_paste: 0 };
      lastInputLength.current = 0;
      window.setTimeout(() => inputRef.current?.focus(), 0);
    } catch (reason) {
      setError(reason.message);
    } finally {
      setBusy(false);
    }
  }

  const handleTyping = (event) => {
    const next = event.target.value;
    if (next.length - lastInputLength.current > 12) signals.current.large_jump += 1;
    lastInputLength.current = next.length;
    setTyped(next);
  };

  const direction = activeScenario?.lang === 'AR' ? 'rtl' : 'ltr';
  const statusClass = result?.verification_status === 'verified' ? 'verified'
    : result?.verification_status === 'flagged' ? 'flagged'
      : result ? 'incomplete' : '';

  return (
    <div className="typing-page">
      <header className="typing-heading">
        <div>
          <div className="typing-title"><span className="typing-mark"><Keyboard size={20} /></span><div><h1>Typing practice</h1><p>Practice real customer conversations in Arabic or English.</p></div></div>
        </div>
        <div className="typing-context"><ShieldCheck size={16} /><span>{titleCase(user.role)}{user.site ? ` · ${user.site}` : ' · All authorized sites'}</span></div>
      </header>

      {error && <div className="notice error" role="alert">{error}</div>}

      <div className="typing-layout">
        <section className="typing-panel typing-workspace" aria-label="Typing test">
          <div className="typing-panel-head">
            <div><h2>{running ? 'Your conversation' : result ? 'Test result' : 'Set up a practice session'}</h2>
              <p>{running ? 'Read the customer message and type your reply before the timer ends.' : locked ? "Today's test was set by your trainer. Complete four timed replies." : 'Choose a conversation, then complete four timed replies.'}</p></div>
            {running && <div className={`typing-timer ${remaining <= 10 ? 'low' : ''}`} aria-label={`${remaining} seconds remaining`}><Clock3 size={17} /><strong>{String(Math.floor(remaining / 60)).padStart(2, '0')}:{String(remaining % 60).padStart(2, '0')}</strong></div>}
          </div>

          {!running && !result && locked?.rules?.instructions && <div className="notice"><strong>Instructions from your trainer:</strong> {locked.rules.instructions}</div>}
          {!running && !result && <div className="typing-setup">
            <label className="typing-field"><span>Department</span><Select value={department} disabled={busy || loading || Boolean(trainee)} onChange={(event) => setDepartment(event.target.value)}>
              <option>Customer Care</option><option>Universal</option>
            </Select></label>
            <label className="typing-field"><span>Language</span><Select value={language} disabled={busy || loading || Boolean(locked)} onChange={(event) => setLanguage(event.target.value)}>
              <option value="EN">English</option><option value="AR">Arabic</option><option value="ALL">Any language</option>
            </Select></label>
            <label className="typing-field typing-scenario-field"><span>Conversation</span><Select value={selectedScenario?.id || ''} disabled={busy || loading || !available.length} onChange={(event) => setScenarioId(event.target.value)}>
              {available.map((scenario) => <option key={scenario.id} value={scenario.id}>{scenario.driver} · {titleCase(scenario.channel)}</option>)}
            </Select></label>
            <label className="typing-field"><span>Time per reply</span><Select value={duration} disabled={busy || loading || Boolean(trainee)} onChange={(event) => setDuration(Number(event.target.value))}>
              {DURATIONS.map((seconds) => <option key={seconds} value={seconds}>{seconds / 60} minute{seconds === 60 ? '' : 's'}</option>)}
            </Select></label>
            <div className="typing-setup-actions">
              <span>{loading ? 'Loading conversations…' : `${available.length} conversation${available.length === 1 ? '' : 's'} available`}</span>
              <button type="button" className="button primary typing-primary" onClick={startTest} disabled={loading || busy || !selectedScenario}><Play size={16} />{busy ? 'Starting…' : 'Start practice'}</button>
            </div>
          </div>}

          {running && activeScenario && <div className="typing-conversation">
            <div className="typing-chat" dir={direction}>
              <div className="typing-bubble greeting">{activeScenario.greeting}</div>
              {activeScenario.turns.map((turn, index) => (
                <div key={`${activeScenario.id}-${index}`} className="typing-turn">
                  <div className={`typing-bubble incoming ${index === turnIndex ? 'current' : ''}`}><span>Customer</span>{turn.incoming}</div>
                  {replies[index] && <div className="typing-bubble reply"><span>Your reply</span>{replies[index].typed || 'Time expired — reply skipped.'}</div>}
                </div>
              ))}
            </div>
            {currentTurn && <form className="typing-reply" onSubmit={(event) => { event.preventDefault(); submitTurn(); }}>
              <label htmlFor="typing-reply-input">Your reply</label>
              <textarea id="typing-reply-input" ref={inputRef} dir={direction} rows="3" maxLength="4000" value={typed} onChange={handleTyping}
                onPaste={(event) => { event.preventDefault(); signals.current.blocked_paste += 1; }}
                onKeyDown={(event) => { if (event.key === 'Enter' && !event.shiftKey) { event.preventDefault(); submitTurn(); } }}
                placeholder="Type your response…" disabled={busy} autoComplete="off" />
              <div className="typing-reply-foot"><span>Turn {turnIndex + 1} of {activeScenario.turns.length} · Shift + Enter for a new line</span>
                <button className="button primary typing-primary" type="submit" disabled={busy || !typed.trim()}><Send size={15} />{busy ? 'Saving…' : 'Send reply'}</button></div>
            </form>}
          </div>}

          {result && <div className={`typing-result ${statusClass}`}>
            <div className="typing-result-icon">{result.verification_status === 'verified' ? <CheckCircle2 size={22} /> : <AlertTriangle size={22} />}</div>
            <div><span className="typing-result-label">{statusLabel(result.verification_status)}</span><h3>{result.completed_turns} of 4 replies recorded</h3>
              <p>{Number(result.accuracy || 0).toFixed(1)}% accuracy · {result.typing_errors ?? 0} typing errors</p>
              {result.anomalous_reason && <small>{result.anomalous_reason}</small>}</div>
            <button type="button" className="button secondary typing-again" onClick={() => { setResult(null); setError(''); }}><RefreshCw size={15} />Practice again</button>
          </div>}

          {!loading && !available.length && !running && !result && <div className="typing-empty">No conversations match these filters. Choose another department or language.</div>}
          {!loading && !scenarios.length && <div className="typing-empty">No typing conversations are configured yet. Ask an administrator to check the scenario bank.</div>}
        </section>

        <aside className="typing-side">
          <section className="typing-panel typing-session-note">
            <ShieldCheck size={19} />
            <div><h2>{trainee ? 'Your batch room' : 'Your portal session'}</h2><p>{trainee ? 'Results go to your trainer and your daily score. Only your own history is shown here.' : 'Results are saved to your signed-in account and tagged with your role and site. Only your own history is shown here.'}</p>
              <strong>{user.name}</strong><span>{user.site || 'All authorized sites'}</span></div>
          </section>
          <section className="typing-panel typing-history">
            <div className="typing-panel-head"><div><h2>Recent results</h2><p>Your latest practice sessions</p></div></div>
            {history.length ? <ol className="typing-history-list">
              {history.slice(0, 8).map((item) => (
                <li key={item.id}>
                  <div><strong>{item.scenario_id}</strong><span>{formatDate(item.created_at)} · {item.test_language || item.department}</span></div>
                  <div className="typing-history-score"><strong>{Number(item.accuracy || 0).toFixed(1)}%</strong><span className={`typing-status ${item.verification_status}`}>{statusLabel(item.verification_status)}</span></div>
                </li>
              ))}
            </ol> : <div className="typing-history-empty">Your completed sessions will appear here.</div>}
            <button type="button" className="typing-refresh" onClick={() => { setLoading(true); refresh().catch((reason) => setError(reason.message)).finally(() => setLoading(false)); }} disabled={loading || busy}><RefreshCw size={14} />Refresh results</button>
          </section>
        </aside>
      </div>
    </div>
  );
}
