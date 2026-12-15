import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { CalendarDays } from 'lucide-react';
import { MonthView } from './Calendar.jsx';
import { usePopover } from './DateField.jsx';
import { RANGE_PRESETS, addMonths, formatRange, parseIso, presetRange, todayIso } from '../lib/dates.js';

/** Date range filter. value = { from, to } ('YYYY-MM-DD' or ''); onChange fires once a range is applied. */
export default function DateRange({ value = { from: '', to: '' }, onChange, label = 'Date range' }) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState(value);
  const [hover, setHover] = useState('');
  const base = parseIso(value.from) || parseIso(todayIso());
  const [view, setView] = useState({ year: base.year, month: base.month });
  const trigger = useRef(null);
  const panel = useRef(null);
  const box = usePopover(trigger, open, setOpen, panel);
  useEffect(() => {
    if (!open) return;
    setDraft(value);
    setHover('');
    const parts = parseIso(value.from) || parseIso(todayIso());
    setView({ year: parts.year, month: parts.month });
  }, [open]);

  const pick = (iso) => {
    if (!draft.from || draft.to) setDraft({ from: iso, to: '' });
    else if (iso < draft.from) setDraft({ from: iso, to: draft.from });
    else setDraft({ from: draft.from, to: iso });
  };
  const apply = (range) => { onChange(range); setOpen(false); trigger.current?.focus(); };
  const text = formatRange(value);
  const second = addMonths(view, 1);
  return (
    <div className="select date-range">
      <button type="button" ref={trigger} className="select-trigger" aria-haspopup="dialog" aria-expanded={open} onClick={() => setOpen((state) => !state)}>
        <CalendarDays size={16} aria-hidden="true" />
        <span className={text ? 'select-value' : 'select-value placeholder'}>{text || label}</span>
      </button>
      {open && createPortal(
        <div className="popover-panel range-panel" role="dialog" aria-label={label} ref={panel} style={box || { visibility: 'hidden' }}>
          <ul className="range-presets">
            {RANGE_PRESETS.map((preset) => <li key={preset.id}><button type="button" onClick={() => apply(presetRange(preset.id))}>{preset.label}</button></li>)}
            <li><button type="button" onClick={() => apply({ from: '', to: '' })}>All time</button></li>
          </ul>
          <div className="range-calendars" onMouseLeave={() => setHover('')}>
            <MonthView view={view} from={draft.from} to={draft.to} hover={hover} onPick={pick} onHover={setHover} onPrev={() => setView(addMonths(view, -1))} />
            <MonthView view={second} from={draft.from} to={draft.to} hover={hover} onPick={pick} onHover={setHover} onNext={() => setView(addMonths(view, 1))} />
          </div>
          <div className="popover-foot range-foot">
            <span className="muted">{draft.from ? formatRange({ from: draft.from, to: draft.to }) : 'Select a start date'}</span>
            <button type="button" className="button primary small" disabled={!draft.from} onClick={() => apply({ from: draft.from, to: draft.to || draft.from })}>Apply</button>
          </div>
        </div>, document.body)}
    </div>
  );
}
