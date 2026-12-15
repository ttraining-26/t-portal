import { useMemo } from 'react';
import Select from './Select.jsx';

const label = (hhmm) => {
  const [h, m] = hhmm.split(':').map(Number);
  return `${String(h % 12 || 12).padStart(2, '0')}:${String(m).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`;
};

/** Time picker on the Select list (15-minute steps, searchable). Value is 'HH:MM' (24h) or ''. */
export default function TimeField({ value, onChange, id, required, disabled, step = 15 }) {
  const options = useMemo(() => {
    const list = [{ value: '', label: 'Select time…' }];
    for (let minutes = 0; minutes < 1440; minutes += step) {
      const hhmm = `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;
      list.push({ value: hhmm, label: label(hhmm) });
    }
    if (value && !list.some((option) => option.value === value)) list.push({ value, label: value });
    return list;
  }, [step, value]);
  return <Select id={id} value={value || ''} options={options} required={required} disabled={disabled} placeholder="Select time…"
    onChange={(event) => onChange(event.target.value)} />;
}
