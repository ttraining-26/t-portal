import { titleCase } from '../api.js';
import Select from './Select.jsx';
import DateField from './DateField.jsx';
import TimeField from './TimeField.jsx';
import { Combo, trainerOption, useEvalSources } from './Combo.jsx';

/** Email box that suggests people from the roster (Apps Script `lookup: 'roster'`), but accepts any typed email. */
function RosterInput({ id, value, onChange, required }) {
  const { trainers } = useEvalSources();
  return <Combo id={id} options={trainers.map(trainerOption)} value={value || ''} onChange={onChange} required={required} allowFree placeholder="name@company.com" />;
}

export function questionLabel(field) {
  if (!field) return '';
  return field.label || titleCase(field.id || '');
}

export const RATING_LABELS = ['Unsatisfactory', 'Needs Improvement', 'Developing', 'Meets Expectations', 'Excellent'];

export function Field({ field, value, onChange, required, options = [] }) {
  const type = field.type || 'text';
  const label = questionLabel(field);
  const isRequired = required ?? (type === 'rating' ? field.required !== false : field.required === true);
  const id = `field-${field.id}`;
  let control;
  if (type === 'rating') {
    control = (
      <div className="rating-options rating-cards" role="radiogroup" aria-label={label}>
        {[1, 2, 3, 4, 5].map((rating) => (
          <label className={`rating-option ${Number(value) === rating ? 'selected' : ''}`} key={rating} data-rating={rating}>
            <input type="radio" name={id} value={rating} checked={Number(value) === rating} onChange={() => onChange(String(rating))} />
            <b>{rating}</b><span>{(Array.isArray(field.scaleLabels) && field.scaleLabels[rating - 1]) || RATING_LABELS[rating - 1]}</span>
          </label>
        ))}
      </div>
    );
  } else if (type === 'yesno' || type === 'select') {
    const choices = type === 'yesno' ? ['Yes', 'No'] : (field.options || field.choices || options);
    control = (
      <Select id={id} value={value || ''} onChange={(event) => onChange(event.target.value)} required={isRequired}>
        <option value="">Select…</option>
        {choices.map((choice) => {
          const option = typeof choice === 'object' ? choice.value ?? choice.label : choice;
          const text = typeof choice === 'object' ? choice.label ?? choice.value : choice;
          return <option value={option} key={option}>{text}</option>;
        })}
      </Select>
    );
  } else if (type === 'multiselect' || type === 'checkboxes') {
    const choices = field.options || field.choices || options;
    control = <div className="choice-list">{choices.map((choice) => {
      const option = typeof choice === 'object' ? choice.value ?? choice.label : choice;
      const text = typeof choice === 'object' ? choice.label ?? choice.value : choice;
      const selected = Array.isArray(value) && value.includes(option);
      return <label className="choice-item" key={option}><input type="checkbox" checked={selected} onChange={(event) => {
        const values = new Set(Array.isArray(value) ? value : []);
        if (event.target.checked) values.add(option); else values.delete(option);
        onChange([...values]);
      }} /><span>{text}</span></label>;
    })}</div>;
  } else if (type === 'textarea') {
    control = <textarea id={id} rows={3} value={value || ''} onChange={(event) => onChange(event.target.value)} required={isRequired} />;
  } else if (field.lookup === 'roster') {
    control = <RosterInput id={id} value={value} onChange={onChange} required={isRequired} />;
  } else if (type === 'date') {
    control = <DateField id={id} value={value || ''} onChange={onChange} required={isRequired} />;
  } else if (type === 'time') {
    control = <TimeField id={id} value={value || ''} onChange={onChange} required={isRequired} />;
  } else if (['email', 'number', 'password', 'url'].includes(type)) {
    control = <input id={id} type={type} value={value || ''} onChange={(event) => onChange(event.target.value)} required={isRequired} />;
  } else {
    control = <input id={id} type="text" value={value || ''} onChange={(event) => onChange(event.target.value)} required={isRequired} />;
  }
  return (
    <label className="field" htmlFor={type === 'rating' ? undefined : id}>
      <span className="field-label">{label}{isRequired && <em> *</em>}</span>
      {field.sub && <span className="field-help">{field.sub}</span>}
      {control}
    </label>
  );
}
