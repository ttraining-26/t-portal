import { useEffect, useRef, useState } from 'react';
import { Link2, Paperclip, Upload, X } from 'lucide-react';
import { api } from '../api.js';
import { viewAsHeaders } from '../lib/viewAs.js';
import { BEARER_MODE, apiUrl, authHeaders } from '../lib/apiClient.js';

const MAX_BYTES = 25 * 1024 * 1024;

/** Material file: upload to Google Drive (when the server has it configured) or paste a Drive / https link. The value is always a URL string, so drafts and emails just work. */
export function FileField({ field, value, fileName, onChange, required }) {
  const [drive, setDrive] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const input = useRef(null);
  useEffect(() => { api('/drive/status').then((result) => setDrive(Boolean(result.upload))).catch(() => setDrive(false)); }, []);

  async function upload(file) {
    if (!file) return;
    if (file.size > MAX_BYTES) { setError('The file is larger than 25 MB.'); return; }
    setBusy(true); setError('');
    try {
      const response = await fetch(apiUrl('/drive/upload'), {
        method: 'POST', credentials: BEARER_MODE ? 'omit' : 'same-origin',
        headers: { 'Content-Type': 'application/octet-stream', 'X-File-Name': encodeURIComponent(file.name), 'X-File-Type': file.type || 'application/octet-stream', ...viewAsHeaders('/drive/upload'), ...authHeaders() },
        body: file,
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error || `Upload failed (${response.status}).`);
      onChange(result.file.url, result.file.name);
    } catch (reason) { setError(reason.message); } finally { setBusy(false); if (input.current) input.current.value = ''; }
  }
  return (
    <div className="field">
      <span className="field-label">{field.label}{required && <em> *</em>}</span>
      {field.sub && <span className="field-help">{field.sub}</span>}
      <div className="file-field">
        {value && fileName ? (
          <span className="file-chip"><Paperclip size={14} /> <a href={value} target="_blank" rel="noreferrer">{fileName}</a>
            <button type="button" className="icon-button" aria-label="Remove file" onClick={() => onChange('', '')}><X size={14} /></button></span>
        ) : (
          <label className="searchbox"><Link2 size={15} /><input type="url" inputMode="url" placeholder="https://drive.google.com/…" value={value || ''} required={required}
            onChange={(event) => onChange(event.target.value, '')} /></label>
        )}
        <div className="file-actions">
          <input ref={input} type="file" hidden onChange={(event) => upload(event.target.files?.[0])} />
          <button type="button" className="button secondary" disabled={busy || drive === false || drive === null} onClick={() => input.current?.click()}
            title={drive === false ? 'Drive upload is not configured on this server — paste a link instead.' : 'Upload to Google Drive'}><Upload size={15} /> {busy ? 'Uploading…' : 'Upload file'}</button>
          {drive === false && <small className="field-help">Upload isn't set up on this server yet; paste a Google Drive share link.</small>}
        </div>
        {error && <div className="notice error">{error}</div>}
      </div>
    </div>
  );
}
