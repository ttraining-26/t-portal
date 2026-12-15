import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { CalendarDays, X } from 'lucide-react';
import { MonthView } from './Calendar.jsx';
import { addMonths, formatIso, parseIso, todayIso } from '../lib/dates.js';

/** Popover place helper shared by the date pickers: anchors a fixed panel under (or above) its trigger. */
export function usePopover(triggerRef, open, setOpen, panelRef) {
  const [box, setBox] = useState(null);
  const place = () => {
    const rect = triggerRef.current?.getBoundingClientRect();
    if (!rect) return;
    const width = panelRef.current?.offsetWidth || 320;
    const left = Math.max(8, Math.min(rect.left, window.innerWidth - width - 8));
    const room = window.innerHeight - rect.bottom;
    const height = panelRef.current?.offsetHeight || 340;
    setBox(room < height + 12 && rect.top > room ? { left, bottom: window.innerHeight - rect.top + 4 } : { left, top: rect.bottom + 4 });
  };
  useLayoutEffect(() => { if (open) place(); }, [open]);
  useEffect(() => {
    if (!open) return undefined;
    const close = (event) => { if (!triggerRef.current?.contains(event.target) && !panelRef.current?.contains(event.target)) setOpen(false); };
    const key = (event) => { if (event.key === 'Escape') { setOpen(false); triggerRef.current?.focus(); } };
    document.addEventListener('mousedown', close);
    document.addEventListener('keydown', key);
    window.addEventListener('resize', place);
    return () => { document.removeEventListener('mousedown', close); document.removeEventListener('keydown', key); window.removeEventListener('resize', place); };
  }, [open]);
  return box;
}

/** Single date picker; value is 'YYYY-MM-DD' or ''. */
export default function DateField({ value, onChange, id, required, disabled, placeholder = 'Pick a date', min, max }) {
  const [open, setOpen] = useState(false);
  const start = parseIso(value) || parseIso(todayIso());
  const [view, setView] = useState({ year: start.year, month: start.month });
  const trigger = useRef(null);
  const panel = useRef(null);
  const box = usePopover(trigger, open, setOpen, panel);
  useEffect(() => { if (open) { const parts = parseIso(value) || parseIso(todayIso()); setView({ year: parts.year, month: parts.month }); } }, [open]);
  const pick = (iso) => {
    if ((min && iso < min) || (max && iso > max)) return;
    onChange(iso);
    setOpen(false);
    trigger.current?.focus();
  };
  return (
    <div className="select date-field">
      <button type="button" id={id} ref={trigger} className="select-trigger" disabled={disabled} aria-haspopup="dialog" aria-expanded={open} onClick={() => setOpen((state) => !state)}>
        <span className={value ? 'select-value' : 'select-value placeholder'}>{value ? formatIso(value) : placeholder}</span>
        <CalendarDays size={16} className="select-chevron" aria-hidden="true" />
      </button>
      {required && <input className="select-required" tabIndex={-1} aria-hidden="true" required value={value || ''} onChange={() => {}} />}
      {open && createPortal(
        <div className="popover-panel" role="dialog" aria-label="Choose date" ref={panel} style={box || { visibility: 'hidden' }}>
          <MonthView view={view} from={value} onPick={pick}
            onPrev={() => setView(addMonths(view, -1))} onNext={() => setView(addMonths(view, 1))} />
          <div className="popover-foot">
            <button type="button" className="button quiet small" onClick={() => pick(todayIso())}>Today</button>
            {value && !required && <button type="button" className="button quiet small" onClick={() => { onChange(''); setOpen(false); }}><X size={13} />Clear</button>}
          </div>
        </div>, document.body)}
    </div>
  );
}
