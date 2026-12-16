const DEFAULT_DEMO_STATUSES = ['Pending', 'Scheduled', 'Completed', 'Rejected'];

function formOptions(form, id, fallback = []) {
  const fields = Object.values(form?.sections || {}).flat();
  const field = fields.find((item) => item.id === id);
  const options = Array.isArray(field?.options) && field.options.length ? field.options : fallback;
  return options.map((option) => String(typeof option === 'object' ? option.value ?? option.label : option)).filter(Boolean);
}

function exactOption(value, options) {
  return options.find((option) => option === value);
}

function filterToken(value) {
  return /[,():."\\]/.test(value) ? `"${value.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"` : value;
}

function readFilter(query, key) {
  if (query[key] === undefined || query[key] === '') return '';
  if (typeof query[key] !== 'string') return null;
  return query[key].trim();
}

function validInstant(value) {
  if (!value) return '';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

export function applyDemoRequestListFilters(baseFilters, query, user, form, structure = {}) {
  const filters = { ...baseFilters };
  const site = readFilter(query, 'site');
  const demoLob = readFilter(query, 'demoLob');
  const status = readFilter(query, 'status');
  const fromValue = readFilter(query, 'from');
  const toValue = readFilter(query, 'to');
  if ([site, demoLob, status, fromValue, toValue].includes(null)) return { error: 'Invalid demo request filter.' };
  const from = validInstant(fromValue || '');
  const to = validInstant(toValue || '');
  if (from === null || to === null) return { error: 'Invalid demo request filter.' };
  if (from && to && from >= to) return { error: 'The date range is invalid.' };

  if (site) {
    const option = exactOption(site, formOptions(form, 'site', structure.sites));
    if (!option) return { error: 'Invalid site filter.' };
    let scopedSites = null;
    if (['site_supervisor', 'training_lead'].includes(user.role)) {
      scopedSites = user.site ? [user.site] : (user.allowedSites || []);
    } else if (['admin', 'supervisor'].includes(user.role) && user.allowedSites?.length) {
      scopedSites = user.allowedSites;
    }
    if (scopedSites && !scopedSites.some((value) => String(value).toLowerCase() === option.toLowerCase())) {
      return { error: 'You are not authorized to filter by this site.' };
    }
    filters.site = `eq.${filterToken(option)}`;
  }

  if (demoLob) {
    const option = exactOption(demoLob, formOptions(form, 'demoLob', structure.lobs));
    if (!option) return { error: 'Invalid demo LOB filter.' };
    if (user.allowedLOBs?.length && !user.allowedLOBs.some((value) => String(value).toLowerCase() === option.toLowerCase())) {
      return { error: 'You are not authorized to filter by this LOB.' };
    }
    filters['data->>demoLob'] = `eq.${filterToken(option)}`;
  }

  if (status) {
    const statuses = Array.isArray(form?.statuses) && form.statuses.length ? form.statuses : DEFAULT_DEMO_STATUSES;
    const option = exactOption(status, statuses.map(String));
    if (!option) return { error: 'Invalid status filter.' };
    filters.status = `eq.${filterToken(option)}`;
  }

  const dateClauses = [];
  if (from) dateClauses.push(`created_at.gte.${from}`);
  if (to) dateClauses.push(`created_at.lt.${to}`);
  if (dateClauses.length) filters.and = `(${dateClauses.join(',')})`;
  return { filters, error: '' };
}
