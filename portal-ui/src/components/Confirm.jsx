import { useEffect, useRef, useState } from 'react';
import { AlertTriangle, HelpCircle } from 'lucide-react';

let open = null;

/** Promise-based replacement for window.confirm: `if (!(await confirmDialog('Delete this?', { danger: true }))) return;` */
export function confirmDialog(message, options = {}) {
  if (!open) return Promise.resolve(window.confirm(message)); // host not mounted (should not happen)
  return new Promise((resolve) => open({ message, ...options, resolve }));
}

/** Mount once near the app root. Renders the dialog; focus starts on the safe (cancel) button. */
export function ConfirmHost() {
  const [state, setState] = useState(null);
  const cancel = useRef(null);
  useEffect(() => { open = setState; return () => { open = null; }; }, []);
  useEffect(() => { if (state) cancel.current?.focus(); }, [state]);
  if (!state) return null;
  const done = (value) => { state.resolve(value); setState(null); };
  const Icon = state.danger ? AlertTriangle : HelpCircle;
  return (
    <div className="modal-backdrop confirm-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) done(false); }}
      onKeyDown={(event) => { if (event.key === 'Escape') done(false); }}>
      <section className="confirm-dialog" role="alertdialog" aria-modal="true" aria-labelledby="confirm-title" aria-describedby="confirm-text">
        <span className={`confirm-icon ${state.danger ? 'danger' : ''}`}><Icon size={22} aria-hidden="true" /></span>
        <div>
          <h3 id="confirm-title">{state.title || (state.danger ? 'Are you sure?' : 'Please confirm')}</h3>
          <p id="confirm-text">{state.message}</p>
        </div>
        <div className="confirm-actions">
          <button type="button" className="button secondary" ref={cancel} onClick={() => done(false)}>{state.cancelLabel || 'Cancel'}</button>
          <button type="button" className={`button ${state.danger ? 'danger-solid' : 'primary'}`} onClick={() => done(true)}>{state.confirmLabel || 'Confirm'}</button>
        </div>
      </section>
    </div>
  );
}
