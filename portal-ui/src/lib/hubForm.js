// Mirror of server/hub-forms.js visibility rules (kept tiny so client and server agree).
const matches = (rule, data) => !rule || (Array.isArray(rule.in) ? rule.in.includes(String(data?.[rule.field] ?? '')) : true);

export function visibleHubFields(form, data = {}) {
  if (!form) return [];
  if (Array.isArray(form.fields)) return form.fields.filter((field) => matches(field.showIf, data));
  if (Array.isArray(form.questions)) return form.questions;
  const sections = form.sections && typeof form.sections === 'object' ? form.sections : {};
  const order = Array.isArray(form.sectionOrder) ? form.sectionOrder : Object.keys(sections);
  const out = [];
  for (const key of order) {
    if (!Array.isArray(sections[key]) || !matches(form.sectionRules?.[key], data)) continue;
    for (const field of sections[key]) if (matches(field.showIf, data)) out.push({ ...field, section: key });
  }
  return out;
}
