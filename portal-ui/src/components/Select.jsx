import { Children, isValidElement, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, ChevronDown, Search } from 'lucide-react';

/** Collects { value, label, disabled } from <option> children (also inside arrays and fragments). */
function readOptions(children) {
  const out = [];
  const walk = (nodes) => Children.forEach(nodes, (child) => {
    if (!isValidElement(child)) return;
    if (child.type === 'option') {
      const label = Children.toArray(child.props.children).join('');
      out.push({ value: child.props.value !== undefined ? String(child.props.value) : label, label, disabled: Boolean(child.props.disabled) });
    } else if (child.props?.children) walk(child.props.children);
  });
  walk(children);
  return out;
}

/**
 * Drop-in replacement for <select>: same props and <option> children, onChange receives { target: { value } }.
 * Renders a styled popover list (keyboard: arrows, Home/End, type to search, Enter, Esc) in a portal, so tables and
 * modals never clip it, and it flips upward near the bottom of the screen.
 */
export default function Select({ value, onChange, children, options: given, disabled, required, id, className = '', size, placeholder, 'aria-label': ariaLabel }) {
  const options = useMemo(() => given || readOptions(children), [given, children]);
  const autoId = useId();
  const listId = `${autoId}-list`;
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);
  const [box, setBox] = useState(null);
  const trigger = useRef(null);
  const menu = useRef(null);
  const searchable = options.length > 10;
  const current = options.find((option) => option.value === String(value ?? ''));
  const shown = useMemo(() => {
    const text = query.trim().toLowerCase();
    return text ? options.filter((option) => option.label.toLowerCase().includes(text)) : options;
  }, [options, query]);

  const place = () => {
    const rect = trigger.current?.getBoundingClientRect();
    if (!rect) return;
    const room = window.innerHeight - rect.bottom;
    const flip = room < 260 && rect.top > room;
    setBox({ left: rect.left, width: rect.width, ...(flip ? { bottom: window.innerHeight - rect.top + 4, maxHeight: Math.min(320, rect.top - 12) } : { top: rect.bottom + 4, maxHeight: Math.min(320, room - 12) }) });
  };
  useLayoutEffect(() => { if (open) place(); }, [open]);
  useEffect(() => {
    if (!open) return undefined;
    const close = (event) => { if (!trigger.current?.contains(event.target) && !menu.current?.contains(event.target)) setOpen(false); };
    const reposition = (event) => { if (!menu.current?.contains(event.target)) place(); };
    document.addEventListener('mousedown', close);
    window.addEventListener('resize', place);
    window.addEventListener('scroll', reposition, true);
    return () => { document.removeEventListener('mousedown', close); window.removeEventListener('resize', place); window.removeEventListener('scroll', reposition, true); };
  }, [open]);
  useEffect(() => {
    if (!open) return;
    const index = Math.max(0, shown.findIndex((option) => option.value === String(value ?? '')));
    setActive(index);
  }, [open, query]);
  useEffect(() => { menu.current?.querySelector('[data-active="true"]')?.scrollIntoView({ block: 'nearest' }); }, [active, open]);

  const choose = (option) => {
    if (!option || option.disabled) return;
    onChange?.({ target: { value: option.value } });
    setOpen(false);
    setQuery('');
    trigger.current?.focus();
  };
  const move = (step) => setActive((index) => {
    let next = index;
    for (let tries = 0; tries < shown.length; tries += 1) {
      next = (next + step + shown.length) % shown.length;
      if (!shown[next]?.disabled) break;
    }
    return next;
  });
  const onKeyDown = (event) => {
    if (disabled) return;
    if (!open) {
      if (['ArrowDown', 'ArrowUp', 'Enter', ' '].includes(event.key)) { event.preventDefault(); setOpen(true); }
      return;
    }
    if (event.key === 'ArrowDown') { event.preventDefault(); move(1); }
    else if (event.key === 'ArrowUp') { event.preventDefault(); move(-1); }
    else if (event.key === 'Home') { event.preventDefault(); setActive(0); }
    else if (event.key === 'End') { event.preventDefault(); setActive(shown.length - 1); }
    else if (event.key === 'Enter' || (event.key === ' ' && !searchable)) { event.preventDefault(); choose(shown[active]); }
    else if (event.key === 'Escape') { event.preventDefault(); setOpen(false); trigger.current?.focus(); }
    else if (event.key === 'Tab') setOpen(false);
    else if (!searchable && event.key.length === 1) {
      const found = shown.findIndex((option) => option.label.toLowerCase().startsWith(event.key.toLowerCase()));
      if (found >= 0) setActive(found);
    }
  };

  return (
    <div className={`select ${size === 'sm' ? 'select-sm' : ''} ${className}`}>
      <button type="button" id={id} ref={trigger} className="select-trigger" disabled={disabled} role="combobox"
        aria-haspopup="listbox" aria-expanded={open} aria-controls={open ? listId : undefined} aria-label={ariaLabel} aria-required={required || undefined}
        onClick={() => setOpen((state) => !state)} onKeyDown={onKeyDown}>
        <span className={current && current.value !== '' ? 'select-value' : 'select-value placeholder'}>{current?.label || placeholder || 'Select…'}</span>
        <ChevronDown size={16} className="select-chevron" aria-hidden="true" />
      </button>
      {open && box && createPortal(
        <div className="select-menu" ref={menu} style={box} onKeyDown={onKeyDown}>
          {searchable && <label className="select-search"><Search size={14} /><input autoFocus value={query} placeholder="Search…" onChange={(event) => setQuery(event.target.value)} aria-label="Search options" /></label>}
          <ul id={listId} role="listbox">
            {shown.map((option, index) => (
              <li key={option.value} role="option" aria-selected={option.value === String(value ?? '')} aria-disabled={option.disabled || undefined}
                data-active={index === active} className={`${index === active ? 'active' : ''} ${option.disabled ? 'disabled' : ''}`}
                onMouseEnter={() => setActive(index)} onMouseDown={(event) => { event.preventDefault(); choose(option); }}>
                <span>{option.label}</span>{option.value === String(value ?? '') && <Check size={15} aria-hidden="true" />}
              </li>
            ))}
            {!shown.length && <li className="select-empty">No matches</li>}
          </ul>
        </div>, document.body)}
      {required && <input className="select-required" tabIndex={-1} aria-hidden="true" required value={value || ''} onChange={() => {}} />}
    </div>
  );
}
