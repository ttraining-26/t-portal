import { Check, ChevronLeft, ChevronRight, X } from 'lucide-react';

export function PageHeader({ title, description, action, eyebrow }) {
  return (
    <div className="page-heading">
      <div>
        {eyebrow && <span className="page-eyebrow">{eyebrow}</span>}
        <h2>{title}</h2>
        {description && <p>{description}</p>}
      </div>
      {action && <div className="page-actions">{action}</div>}
    </div>
  );
}

export function Pagination({ page, totalPages, onPage }) {
  return (
    <div className="pagination">
      <span>Page {page} of {Math.max(1, totalPages)}</span>
      <div>
        <button className="icon-button" disabled={page <= 1} onClick={() => onPage(page - 1)} aria-label="Previous page"><ChevronLeft size={17} /></button>
        <button className="icon-button" disabled={page >= totalPages} onClick={() => onPage(page + 1)} aria-label="Next page"><ChevronRight size={17} /></button>
      </div>
    </div>
  );
}

export function Modal({ title, children, onClose, wide = false }) {
  return (
    <div className="modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <section className={`modal ${wide ? 'wide' : ''}`} role="dialog" aria-modal="true" aria-label={title}>
        <div className="modal-heading"><h3>{title}</h3><button className="icon-button" onClick={onClose} aria-label="Close dialog"><X size={18} /></button></div>
        {children}
      </section>
    </div>
  );
}

/** Tab bar used by Reports (Dashboard / Submissions / Site Analysis). */
export function Tabs({ tabs, active, onChange }) {
  return (
    <div className="tab-bar" role="tablist">
      {tabs.map((tab) => {
        const Icon = tab.icon;
        return (
          <button key={tab.id} role="tab" aria-selected={active === tab.id} className={`tab-btn ${active === tab.id ? 'active' : ''}`} onClick={() => onChange(tab.id)}>
            {Icon && <Icon size={16} />}{tab.label}
          </button>
        );
      })}
    </div>
  );
}

/** Wizard stepper + progress bar (mirrors the Apps Script wizard header). */
export function Stepper({ steps, current, onJump }) {
  const pct = steps.length > 1 ? (current / (steps.length - 1)) * 100 : 0;
  return (
    <div className="wizard-head">
      <ol className="stepper">
        {steps.map((step, index) => (
          <li key={step.id} className={index === current ? 'current' : index < current ? 'done' : ''}>
            <button type="button" disabled={index > current} onClick={() => onJump?.(index)}>
              <span className="step-dot">{index < current ? <Check size={13} /> : index + 1}</span>
              <span className="step-name">{step.title}</span>
            </button>
          </li>
        ))}
      </ol>
      <div className="progress" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(pct)}><span style={{ width: `${pct}%` }} /></div>
    </div>
  );
}

export function SectionHeader({ title, subtitle }) {
  return <div className="step-heading"><h3>{title}</h3>{subtitle && <p>{subtitle}</p>}</div>;
}
