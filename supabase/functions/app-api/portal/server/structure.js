import { DEFAULT_STRUCTURE } from './default-structure.js';
import { withBuiltinHubSchemas } from './hub-forms.js';
import { ensureValidationForms } from './validation-forms.js';

export function normalizeStructure(data) {
  const source = data && typeof data === 'object' && !Array.isArray(data) ? data : {};
  const sections = source.sections && typeof source.sections === 'object' && !Array.isArray(source.sections)
    ? source.sections
    : null;

  return ensureValidationForms(withBuiltinHubSchemas({
    ...DEFAULT_STRUCTURE,
    ...source,
    version: Number(source.version) || DEFAULT_STRUCTURE.version,
    sites: Array.isArray(source.sites) && source.sites.length ? source.sites : DEFAULT_STRUCTURE.sites,
    hiddenSites: Array.isArray(source.hiddenSites) ? source.hiddenSites : [],
    hiddenModules: Array.isArray(source.hiddenModules) ? source.hiddenModules : [],
    lobs: Array.isArray(source.lobs) && source.lobs.length ? source.lobs : DEFAULT_STRUCTURE.lobs,
    sections: sections && Object.keys(sections).length ? sections : DEFAULT_STRUCTURE.sections,
    forms: Array.isArray(source.forms) && source.forms.length ? source.forms : DEFAULT_STRUCTURE.forms,
  }));
}
