import { useCallback, useEffect, useMemo, useState } from 'react';
import { Copy, Pencil, Plus, RefreshCw, Users } from 'lucide-react';
import { PageHeader, Modal } from '../components/common.jsx';
import { inviteUrl, simApi } from '../lib/simApi.js';
import Select from '../components/Select.jsx';

const DEPARTMENTS = ['Customer Care', 'Universal'];
const TIMERS = [[60, '1 minute'], [120, '2 minutes'], [180, '3 minutes'], [300, '5 minutes']];
const MANAGER_ROLES = ['admin', 'co_admin', 'site_manager'];

function RoomForm({ room, trainers, canPickTrainer, onSubmit, onCancel, busy }) {
  const [teamName, setTeamName] = useState(room?.team_name || '');
  const [department, setDepartment] = useState(room?.department || DEPARTMENTS[0]);
  const [timer, setTimer] = useState(room?.timer_seconds || 120);
  const [trainerId, setTrainerId] = useState(room?.trainer_id || trainers[0]?.staff_id || '');
  return (
    <form className="form-grid" onSubmit={(event) => {
      event.preventDefault();
      onSubmit({ team_name: teamName.trim(), department, timer_seconds: Number(timer), ...(canPickTrainer ? { trainer_id: trainerId } : {}) });
    }}>
      <label className="field"><span className="field-label">Team name <em>*</em></span>
        <input value={teamName} onChange={(event) => setTeamName(event.target.value)} required maxLength={120} /></label>
      <label className="field"><span className="field-label">Department</span>
        <Select value={department} onChange={(event) => setDepartment(event.target.value)}>{DEPARTMENTS.map((name) => <option key={name}>{name}</option>)}</Select></label>
      <label className="field"><span className="field-label">Time per turn</span>
        <Select value={timer} onChange={(event) => setTimer(event.target.value)}>{TIMERS.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</Select></label>
      {canPickTrainer && <label className="field"><span className="field-label">Trainer <em>*</em></span>
        <Select value={trainerId} onChange={(event) => setTrainerId(event.target.value)} required>
          {!trainers.length && <option value="">No active trainers</option>}
          {trainers.map((trainer) => <option key={trainer.staff_id} value={trainer.staff_id}>{trainer.name} ({trainer.login_email || trainer.staff_id})</option>)}
        </Select></label>}
      <div className="form-actions">
        <button type="button" className="button quiet" onClick={onCancel}>Cancel</button>
        <button className="button primary" disabled={busy || !teamName.trim() || (canPickTrainer && !trainerId)}>{room ? 'Save changes' : 'Create room'}</button>
      </div>
    </form>
  );
}

/** Batch rooms: create rooms, copy the trainee invite link, see who joined. Uses the portal login. */
export default function SimRooms({ notice }) {
  const [state, setState] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState(null); // null | 'new' | room
  const refresh = useCallback(async () => {
    try { setError(''); setState(await simApi('bootstrap')); } catch (reason) { setError(reason.message); }
  }, []);
  useEffect(() => { refresh(); }, [refresh]);

  const role = state?.user?.role;
  const canPickTrainer = MANAGER_ROLES.includes(role);
  const trainers = useMemo(() => (state?.staff || []).filter((member) => member.role === 'trainer' && member.active), [state]);
  const counts = useMemo(() => {
    const map = new Map();
    for (const trainee of state?.trainees || []) map.set(trainee.room_code, (map.get(trainee.room_code) || 0) + 1);
    return map;
  }, [state]);

  async function save(values) {
    setBusy(true);
    try {
      const payload = editing === 'new' ? values : { ...values, room_code: editing.room_code };
      const next = await simApi(editing === 'new' ? 'create-room' : 'update-room', payload);
      setState(next && next.rooms ? next : await simApi('bootstrap'));
      notice(editing === 'new' ? 'Room created.' : 'Room updated.');
      setEditing(null);
    } catch (reason) { setError(reason.message); } finally { setBusy(false); }
  }

  async function copyInvite(code) {
    try { await navigator.clipboard.writeText(inviteUrl(code)); notice('Invite link copied.'); } catch { setError('Could not copy. Select the link manually.'); }
  }

  return (
    <>
      <PageHeader eyebrow="TYPING SIMULATOR" title="Batch rooms" description="Rooms group trainees for the daily chat typing test. Share the invite link with the class."
        action={<><button className="button quiet" onClick={refresh}><RefreshCw size={16} /> Refresh</button>
          {state && !state.user.read_only && <button className="button primary" onClick={() => setEditing('new')}><Plus size={16} /> New room</button>}</>} />
      {error && <div className="notice error">{error}</div>}
      {!state && !error && <div className="loading-screen"><span className="loader" /> Loading rooms…</div>}
      {state && <section className="panel">
        <div className="table-scroll"><table>
          <thead><tr><th>Room</th><th>Team</th><th>Department</th><th>Trainer</th><th>Time per turn</th><th>Trainees</th><th /></tr></thead>
          <tbody>{state.rooms.map((room) => <tr key={room.room_code}>
            <td><code>{room.room_code}</code></td>
            <td><strong>{room.team_name}</strong></td>
            <td>{room.department}</td>
            <td>{room.trainer_name || '—'}</td>
            <td>{Math.round(Number(room.timer_seconds || 120) / 60)} min</td>
            <td>{counts.get(room.room_code) || 0}</td>
            <td className="row-actions">
              <button className="button quiet" onClick={() => copyInvite(room.room_code)} title="Copy invite link"><Copy size={15} /> Invite link</button>
              {!state.user.read_only && <button className="button quiet" onClick={() => setEditing(room)}><Pencil size={15} /> Edit</button>}
            </td>
          </tr>)}</tbody>
        </table></div>
        {!state.rooms.length && <div className="empty-state"><Users size={25} /><strong>No rooms yet</strong><span>Create a room, then share its invite link with your trainees.</span></div>}
      </section>}
      {editing && <Modal title={editing === 'new' ? 'New batch room' : `Edit ${editing.room_code}`} onClose={() => setEditing(null)}>
        <RoomForm room={editing === 'new' ? null : editing} trainers={trainers} canPickTrainer={canPickTrainer} busy={busy}
          onSubmit={save} onCancel={() => setEditing(null)} />
      </Modal>}
    </>
  );
}
