import { useEffect, useMemo, useRef, useState } from 'react';
import { UserPlus } from 'lucide-react';

/**
 * Searchable picker. Each option is { value, label, sub }; the typed text matches label, value (email) and sub.
 * With `allowFree` the typed value is kept as-is (new trainer / candidate email), like the Apps Script combobox.
 */
export function Combo({ options, value, onChange, onPick, placeholder, allowFree = false, type = 'text', required, id, freeNote }) {
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const wrap = useRef(null);
  const query = String(value || '').trim().toLowerCase();
  const matches = useMemo(() => (query
    ? options.filter((option) => `${option.label} ${option.value} ${option.sub || ''}`.toLowerCase().includes(query))
    : options).slice(0, 60), [options, query]);
  const exact = options.some((option) => String(option.value).toLowerCase() === query);

  useEffect(() => { setActive(0); }, [query]);
  useEffect(() => {
    const close = (event) => { if (wrap.current && !wrap.current.contains(event.target)) setOpen(false); };
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, []);

  function pick(option) {
    onChange(option.value);
    onPick?.(option);
    setOpen(false);
  }
  return (
    <div className="combo" ref={wrap}>
      <input id={id} type={type} value={value || ''} placeholder={placeholder} autoComplete="off" required={required}
        role="combobox" aria-expanded={open} aria-autocomplete="list"
        onFocus={() => setOpen(true)}
        onChange={(event) => { onChange(event.target.value); setOpen(true); }}
        onKeyDown={(event) => {
          if (event.key === 'ArrowDown') { event.preventDefault(); setOpen(true); setActive((index) => Math.min(index + 1, matches.length - 1)); }
          else if (event.key === 'ArrowUp') { event.preventDefault(); setActive((index) => Math.max(index - 1, 0)); }
          else if (event.key === 'Enter' && open && matches[active] && !exact) { event.preventDefault(); pick(matches[active]); }
          else if (event.key === 'Escape') setOpen(false);
        }} />
      {open && matches.length > 0 && (
        <ul className="combo-menu" role="listbox">
          {matches.map((option, index) => (
            <li key={option.value} role="option" aria-selected={index === active} className={index === active ? 'active' : ''}
              onMouseDown={(event) => { event.preventDefault(); pick(option); }} onMouseEnter={() => setActive(index)}>
              <strong>{option.label}</strong><small>{option.value}{option.sub ? ` · ${option.sub}` : ''}</small>
            </li>
          ))}
        </ul>
      )}
      {allowFree && query && !exact && freeNote && <span className="combo-note"><UserPlus size={13} /> {freeNote}</span>}
    </div>
  );
}

export function useEvalSources() {
  const [sources, setSources] = useState({ trainers: [], demoPending: [], redemoPool: [], loaded: false });
  useEffect(() => {
    let live = true;
    import('../api.js').then(({ api }) => api('/eval-sources'))
      .then((result) => { if (live) setSources({ ...result, loaded: true }); })
      .catch(() => { if (live) setSources((current) => ({ ...current, loaded: true })); });
    return () => { live = false; };
  }, []);
  return sources;
}

export const trainerOption = (trainer) => ({
  value: trainer.email, label: trainer.name || trainer.email,
  sub: [trainer.managerName, trainer.site].filter(Boolean).join(' · '), trainer,
});
