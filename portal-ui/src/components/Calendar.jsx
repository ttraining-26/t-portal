import { ChevronLeft, ChevronRight } from 'lucide-react';
import { MONTHS, WEEKDAYS, monthGrid, todayIso } from '../lib/dates.js';

/** One month grid. `from`/`to` mark the selected range (a single date uses only `from`). */
export function MonthView({ view, onPrev, onNext, from, to, hover, onPick, onHover }) {
  const today = todayIso();
  const end = to || (from && hover && hover > from ? hover : from);
  return (
    <div className="cal">
      <div className="cal-head">
        {onPrev ? <button type="button" className="icon-button" onClick={onPrev} aria-label="Previous month"><ChevronLeft size={16} /></button> : <span className="cal-gap" />}
        <strong>{MONTHS[view.month - 1]} {view.year}</strong>
        {onNext ? <button type="button" className="icon-button" onClick={onNext} aria-label="Next month"><ChevronRight size={16} /></button> : <span className="cal-gap" />}
      </div>
      <div className="cal-grid" role="grid" aria-label={`${MONTHS[view.month - 1]} ${view.year}`}>
        {WEEKDAYS.map((day) => <span key={day} className="cal-weekday" aria-hidden="true">{day}</span>)}
        {monthGrid(view.year, view.month).map((cell) => {
          const selected = cell.iso === from || cell.iso === to;
          const between = from && end && cell.iso > from && cell.iso < end;
          return (
            <button key={cell.iso} type="button" role="gridcell" aria-selected={selected}
              className={`cal-day ${cell.inMonth ? '' : 'outside'} ${selected ? 'selected' : ''} ${between ? 'between' : ''} ${cell.iso === today ? 'today' : ''}`}
              onClick={() => onPick(cell.iso)} onMouseEnter={() => onHover?.(cell.iso)}>
              {cell.day}
            </button>
          );
        })}
      </div>
    </div>
  );
}
