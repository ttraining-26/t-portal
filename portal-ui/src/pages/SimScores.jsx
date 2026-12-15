import { useCallback, useEffect, useMemo, useState } from 'react';
import { Activity, RefreshCw } from 'lucide-react';
import { PageHeader, Tabs } from '../components/common.jsx';
import { computeDailyScores } from '../lib/simScores.js';
import { simApi } from '../lib/simApi.js';
import Select from '../components/Select.jsx';

const cairoTime = (iso) => {
  try { return new Intl.DateTimeFormat('en-GB', { timeZone: 'Africa/Cairo', dateStyle: 'short', timeStyle: 'medium' }).format(new Date(iso)); } catch { return String(iso || ''); }
};
const number = (value) => (value === null || value === undefined ? '—' : value);

/** Daily scores per trainee plus the live feed of finished chats. Uses the portal login. */
export default function SimScores() {
  const [state, setState] = useState(null);
  const [error, setError] = useState('');
  const [tab, setTab] = useState('scores');
  const [room, setRoom] = useState('ALL');
  const [loadedAt, setLoadedAt] = useState(null);

  const refresh = useCallback(async () => {
    try { setError(''); setState(await simApi('bootstrap')); setLoadedAt(new Date()); } catch (reason) { setError(reason.message); }
  }, []);
  useEffect(() => { refresh(); }, [refresh]);
  useEffect(() => {
    if (tab !== 'feed') return undefined;
    const timer = window.setInterval(refresh, 20000);
    return () => window.clearInterval(timer);
  }, [tab, refresh]);

  const rows = useMemo(() => (state?.recentLogs || []).filter((row) => room === 'ALL' || row.room_code === room), [state, room]);
  const daily = useMemo(() => computeDailyScores(rows), [rows]);
  const today = daily[0]?.date;
  const todays = daily.filter((group) => group.date === today);
  const scored = todays.filter((group) => group.dailyScore !== null);
  const average = (key) => (scored.length ? (scored.reduce((sum, group) => sum + group[key], 0) / scored.length).toFixed(1) : '—');

  return (
    <>
      <PageHeader eyebrow="TYPING SIMULATOR" title="Scores and live feed" description="Daily results from the batch rooms you can see."
        action={<><label className="field inline"><span className="field-label">Room</span>
          <Select value={room} onChange={(event) => setRoom(event.target.value)}>
            <option value="ALL">All rooms</option>
            {(state?.rooms || []).map((item) => <option key={item.room_code} value={item.room_code}>{item.team_name} ({item.room_code})</option>)}
          </Select></label>
          <button className="button quiet" onClick={refresh}><RefreshCw size={16} /> Refresh</button></>} />
      {error && <div className="notice error">{error}</div>}
      {!state && !error && <div className="loading-screen"><span className="loader" /> Loading scores…</div>}
      {state && <>
        <div className="stat-grid">
          <div className="stat-card"><span>Trainees today</span><strong>{todays.length}</strong></div>
          <div className="stat-card"><span>Average daily score</span><strong>{average('dailyScore')}</strong></div>
          <div className="stat-card"><span>Average accuracy</span><strong>{average('avgAccuracy')}{scored.length ? '%' : ''}</strong></div>
          <div className="stat-card"><span>Chats finished today</span><strong>{todays.reduce((sum, group) => sum + group.chats, 0)}</strong></div>
        </div>
        <Tabs tabs={[{ id: 'scores', label: 'Daily scores' }, { id: 'feed', label: 'Live chats feed' }]} active={tab} onChange={setTab} />
        <section className="panel">
          {tab === 'scores' && <div className="table-scroll"><table>
            <thead><tr><th>Date</th><th>Trainee</th><th>Room</th><th>Chats</th><th>Accuracy</th><th>Daily score</th><th>Notes</th></tr></thead>
            <tbody>{daily.map((group) => <tr key={`${group.date}|${group.trainee_id || group.name}`}>
              <td>{group.date}</td><td><strong>{group.name}</strong></td><td>{group.team_name} <small>{group.room_code}</small></td>
              <td>{group.chats}</td><td>{group.avgAccuracy === null ? '—' : `${group.avgAccuracy}%`}</td><td><strong>{number(group.dailyScore)}</strong></td>
              <td>{[group.flagged && `flagged ×${group.flagged}`, group.anomalous && `anomalous ×${group.anomalous}`, group.expired && `expired ×${group.expired}`,
                group.abandoned && `abandoned ×${group.abandoned}`].filter(Boolean).join(', ') || 'Verified'}{group.reason && <small>{group.reason}</small>}</td>
            </tr>)}</tbody>
          </table></div>}
          {tab === 'feed' && <>
            <div className="toolbar"><span className="muted">Updates every 20 seconds{loadedAt ? ` · last ${loadedAt.toLocaleTimeString()}` : ''}</span></div>
            <div className="table-scroll"><table>
              <thead><tr><th>Finished (Cairo)</th><th>Trainee</th><th>Room</th><th>Scenario</th><th>Accuracy</th><th>Score</th><th>Errors</th><th>Status</th></tr></thead>
              <tbody>{rows.slice(0, 200).map((row) => <tr key={row.id}>
                <td>{cairoTime(row.created_at)}</td><td><strong>{row.full_name}</strong></td><td>{row.team_name} <small>{row.room_code}</small></td>
                <td>{row.scenario_id}</td><td>{number(row.accuracy)}%</td><td>{number(row.score)}</td><td>{number(row.typing_errors)}</td>
                <td><span className={`status-tag ${row.verification_status === 'verified' ? 'active' : ''}`}>{row.verification_status || 'unknown'}</span></td>
              </tr>)}</tbody>
            </table></div>
          </>}
          {!rows.length && <div className="empty-state"><Activity size={25} /><strong>No results yet</strong><span>Results appear here as trainees finish their chats.</span></div>}
        </section>
      </>}
    </>
  );
}
