import { useCallback, useEffect, useRef, useState } from 'react';

// Per-user / per-form drafts in localStorage. Drafts are only removed by an explicit clear (submit or reset).
export const draftKey = (scope, email, id) => `tp_draft:${scope}:${String(email || '').toLowerCase()}:${id}`;

export function readDraft(key) {
  if (!key) return null;
  try {
    const draft = JSON.parse(localStorage.getItem(key) || 'null');
    return draft && typeof draft === 'object' ? draft : null;
  } catch { return null; }
}
export function writeDraft(key, value) {
  try { localStorage.setItem(key, JSON.stringify({ ...value, savedAt: Date.now() })); } catch { /* storage full or blocked */ }
}
export function clearDraft(key) {
  try { if (key) localStorage.removeItem(key); } catch { /* ignore */ }
}
export const hasContent = (values, ignore = []) => Object.entries(values || {}).some(([key, value]) => !ignore.includes(key) && (Array.isArray(value) ? value.length : String(value ?? '').trim()));

/**
 * Autosaves `state` (an object) under `key` and restores it when the key (form) becomes active.
 * Returns { restored, clear }. `clear` must be called on submit or an explicit reset.
 * `extra`/`onRestore` carry non-field state such as the active action or step.
 */
export function useDraft({ key, state, setState, blank = {}, ignore = [], extra, onRestore }) {
  const [restored, setRestored] = useState(false);
  const active = useRef(null);
  const latest = useRef({});
  latest.current = { key, state, extra, ignore };

  useEffect(() => {
    active.current = null;
    const draft = readDraft(key);
    if (draft?.state && hasContent(draft.state, ignore)) {
      setState({ ...blank, ...draft.state });
      onRestore?.(draft.extra);
      setRestored(true);
    } else {
      setState(blank);
      setRestored(false);
    }
    active.current = key;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  const save = useCallback(() => {
    const { key: current, state: values, extra: more, ignore: skip } = latest.current;
    if (!current || active.current !== current) return;
    if (hasContent(values, skip)) writeDraft(current, { state: values, extra: more });
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(save, 400);
    return () => window.clearTimeout(timer);
  }, [state, extra, key, save]);

  // Never lose the last edits when the user switches tabs or reloads.
  useEffect(() => {
    window.addEventListener('pagehide', save);
    return () => { window.removeEventListener('pagehide', save); save(); };
  }, [save]);

  const clear = useCallback(() => { active.current = null; clearDraft(latest.current.key); setRestored(false); setTimeout(() => { active.current = latest.current.key; }, 0); }, []);
  return { restored, clear };
}
