import { useEffect, useState } from 'react';
import { api } from '../api.js';
import { Modal } from './common.jsx';
import DateField from './DateField.jsx';
import TimeField from './TimeField.jsx';

const hubPath = (collection, id, tail) => `/hub/${encodeURIComponent(collection)}/${encodeURIComponent(id)}${tail}`;

export function ApproveModal({ row, onClose, onDone }) {
  const [comment, setComment] = useState('');
  const [sendEmail, setSendEmail] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function submit() {
    setBusy(true); setError('');
    try {
      const result = await api(`/hub/materials/${encodeURIComponent(row.id)}/approve`, { method: 'POST', body: JSON.stringify({ comment, sendEmail }) });
      onDone(result.row, result.email?.warning || (result.email?.sent ? 'Material approved and approval email sent.' : 'Material approved.'), Boolean(result.email?.warning));
    } catch (reason) { setError(reason.message); setBusy(false); }
  }
  return <Modal title="Approve material" onClose={onClose}>
    <p className="muted">Mark <strong>{row.title || 'this material'}</strong> as Approved.</p>
    <label className="field"><span className="field-label">Reviewer comment (optional)</span><textarea rows={3} value={comment} maxLength={2000} onChange={(event) => setComment(event.target.value)} /></label>
    <label className="check-row"><input type="checkbox" checked={sendEmail} onChange={(event) => setSendEmail(event.target.checked)} /> Send the approval email to {row.submittedBy || row.createdBy || 'the submitter'}</label>
    {error && <div className="notice error">{error}</div>}
    <div className="modal-actions"><button className="button secondary" onClick={onClose} disabled={busy}>Cancel</button><button className="button primary" onClick={submit} disabled={busy}>{busy ? 'Approving…' : sendEmail ? 'Approve & send email' : 'Approve without email'}</button></div>
  </Modal>;
}

export function ScheduleModal({ row, canInvite, onClose, onDone }) {
  const [form, setForm] = useState({ date: row.scheduledDate || '', time: row.scheduledTime || '10:00', endTime: row.scheduledEndTime || '11:00', sendInvite: canInvite, inviteTo: row.inviteTo || '', inviteCc: row.inviteCc || '', description: row.inviteDescription || '', candidateName: row.candidateName || '' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const set = (key) => (event) => setForm((current) => ({ ...current, [key]: event.target.type === 'checkbox' ? event.target.checked : event.target.value }));
  async function submit() {
    if (!form.date) return setError('Choose a date.');
    if (form.endTime <= form.time) return setError('End time must be later than start time.');
    setBusy(true); setError('');
    try {
      const result = await api(`/hub/demoRequests/${encodeURIComponent(row.id)}/schedule`, { method: 'POST', body: JSON.stringify(form) });
      onDone(result.row, result.warning || (form.sendInvite ? 'Demo scheduled and calendar invite sent.' : 'Demo scheduled.'), Boolean(result.warning));
    } catch (reason) { setError(reason.message); setBusy(false); }
  }
  return <Modal title="Schedule demo" onClose={onClose}>
    <p className="muted">Candidate: <strong>{row.candidateEmail || '—'}</strong> · {row.site || '—'} · {row.demoLob || '—'}</p>
    <div className="form-grid">
      <label className="field"><span className="field-label">Date</span><DateField value={form.date} onChange={(value) => setForm((current) => ({ ...current, date: value }))} /></label>
      <label className="field"><span className="field-label">Start</span><TimeField value={form.time} onChange={(value) => setForm((current) => ({ ...current, time: value }))} /></label>
      <label className="field"><span className="field-label">End</span><TimeField value={form.endTime} onChange={(value) => setForm((current) => ({ ...current, endTime: value }))} /></label>
      <label className="field"><span className="field-label">Candidate name</span><input value={form.candidateName} maxLength={120} onChange={set('candidateName')} /></label>
    </div>
    {canInvite && <label className="check-row"><input type="checkbox" checked={form.sendInvite} onChange={set('sendInvite')} /> Email a calendar invite (.ics) to the candidate and requester</label>}
    {form.sendInvite && <>
      <label className="field"><span className="field-label">Extra To (comma separated)</span><input value={form.inviteTo} onChange={set('inviteTo')} placeholder="optional" /></label>
      <label className="field"><span className="field-label">Cc (requester is always included)</span><input value={form.inviteCc} onChange={set('inviteCc')} placeholder="optional" /></label>
      <label className="field"><span className="field-label">Invitation message</span><textarea rows={3} value={form.description} maxLength={10000} onChange={set('description')} /></label>
    </>}
    {error && <div className="notice error">{error}</div>}
    <div className="modal-actions"><button className="button secondary" onClick={onClose} disabled={busy}>Cancel</button><button className="button primary" onClick={submit} disabled={busy}>{busy ? 'Scheduling…' : form.sendInvite ? 'Schedule & send invite' : 'Schedule'}</button></div>
  </Modal>;
}

export function ResendModal({ collection, row, onClose, onDone }) {
  const [draft, setDraft] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => {
    api(hubPath(collection, row.id, '/email-preview')).then((data) => setDraft({ to: data.to || row.submittedBy || '', cc: (data.cc || []).join(', '), bcc: (data.bcc || []).join(', '), subject: data.subject, html: data.html, enabled: data.enabled }))
      .catch((reason) => setError(reason.message));
  }, [collection, row.id, row.submittedBy]);
  const set = (key) => (event) => setDraft((current) => ({ ...current, [key]: event.target.value }));
  async function send() {
    setBusy(true); setError('');
    try {
      const result = await api(hubPath(collection, row.id, '/resend-email'), { method: 'POST', body: JSON.stringify({ to: draft.to, cc: draft.cc, bcc: draft.bcc, subject: draft.subject }) });
      onDone(result.row, `Email resent to ${result.to}.`, false);
    } catch (reason) { setError(reason.message); setBusy(false); }
  }
  return <Modal title="Resend confirmation email" onClose={onClose} wide>
    {!draft ? (error ? <div className="notice error">{error}</div> : <div className="empty-state"><span className="loader" /> Preparing preview…</div>) : <>
      {!draft.enabled && <div className="notice error">This email is switched off in Settings → Emails.</div>}
      <div className="form-grid">
        <label className="field"><span className="field-label">To</span><input value={draft.to} onChange={set('to')} /></label>
        <label className="field"><span className="field-label">Cc</span><input value={draft.cc} onChange={set('cc')} /></label>
        <label className="field"><span className="field-label">Bcc</span><input value={draft.bcc} onChange={set('bcc')} /></label>
        <label className="field"><span className="field-label">Subject</span><input value={draft.subject} onChange={set('subject')} maxLength={250} /></label>
      </div>
      <iframe title="Email preview" className="email-preview" sandbox="" srcDoc={draft.html} />
      {error && <div className="notice error">{error}</div>}
      <div className="modal-actions"><button className="button secondary" onClick={onClose} disabled={busy}>Cancel</button><button className="button primary" onClick={send} disabled={busy || !draft.enabled || !draft.to.trim()}>{busy ? 'Sending…' : 'Send email'}</button></div>
    </>}
  </Modal>;
}
