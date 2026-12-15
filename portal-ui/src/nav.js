import {
  Activity, BarChart3, CalendarDays, ClipboardCheck, FilePlus2, Keyboard, LayoutGrid, LayoutDashboard,
  Shield, Trophy, UserCog, Users, UsersRound, DoorOpen, Bot,
} from 'lucide-react';
import { titleCase } from './api.js';

// Roles that may use submit-type workflows (mirrors the Express policy).
export const HUB_ROLES = ['admin', 'supervisor', 'training_lead', 'sr_trainer'];
export const BUILTIN_FORM_IDS = ['tof', 'demoRequest', 'material', 'activities'];

export const NAV_GROUPS = [
  { id: 'workspace', label: 'WORKSPACE' },
  { id: 'forms', label: 'FORMS' },
  { id: 'simulator', label: 'TYPING SIMULATOR' },
  { id: 'tools', label: 'TOOLS' },
];

/** Portal roles that can use the typing simulator pages (mirrors PORTAL_TO_SIMULATOR_ROLE in the Edge Function). */
export const SIMULATOR_ROLES = ['admin', 'supervisor', 'site_supervisor', 'training_lead', 'sr_trainer', 'trainer'];

// `show` decides visibility from (user, structure); `nav:false` keeps a route searchable but off the sidebar.
const hasForm = (structure, id) => (structure.forms || []).some((form) => form.id === id);

/** Apps Script AppEngine.canSee: global kill switch, admin always, otherwise the role's access-matrix flag. */
export function canSee(user, access, key) {
  if ((access?.hiddenModules || []).includes(key)) return false;
  if (user.role === 'admin') return true;
  const flag = access?.visibility?.[key];
  return flag === undefined ? true : flag !== false;
}
export const REPORT_TABS = [['dash', 'dash'], ['sub', 'sub'], ['site', 'siteAnalysis'], ['progress', 'progress'], ['calib', 'calib']];
const REPORT_ROLES = { progress: ['admin', 'supervisor', 'site_supervisor', 'training_lead', 'sr_trainer'] };
/** Calibration is for In-House users only (Apps Script rule); Progress is for people who manage trainers. */
export function reportTabVisible(user, access, tab) {
  if (tab === 'calib' && !(user.role === 'admin' || user.role === 'supervisor' || String(user.scope || '').toLowerCase().replace(/[^a-z]/g, '') === 'inhouse')) return false;
  if (REPORT_ROLES[tab] && !REPORT_ROLES[tab].includes(user.role)) return false;
  return canSee(user, access, REPORT_TABS.find(([id]) => id === tab)?.[1] || tab);
}
export const ROUTES = [
  { id: 'dashboard', label: 'Overview', icon: LayoutDashboard, group: 'workspace', desc: 'Home hub and activity summary', show: () => true },
  { id: 'evaluation', label: 'New evaluation', icon: ClipboardCheck, group: 'forms', desc: 'Trainer observation form', badge: 'Quality',
    show: (user, structure, access) => HUB_ROLES.includes(user.role) && user.permissions?.canSubmitTOF !== false && canSee(user, access, 'tof') },
  { id: 'team-changes', label: 'Team changes', icon: UsersRound, group: 'forms', desc: 'Request to add, change, or remove trainers', badge: 'Team',
    show: (user, structure, access) => HUB_ROLES.includes(user.role) && canSee(user, access, 'rosterRequest') },
  { id: 'roster-review', label: 'Roster review', icon: Shield, group: 'forms', desc: 'Review and approve team change requests', badge: 'Review',
    show: (user, structure, access) => ['admin', 'supervisor', 'training_lead', 'sr_trainer'].includes(user.role) && canSee(user, access, 'rosterReview') },
  { id: 'demoRequests', label: 'Demo requests', icon: CalendarDays, group: 'forms', formId: 'demoRequest', desc: 'Schedule and track trainer demos', badge: 'Scheduling',
    show: (user, structure, access) => HUB_ROLES.includes(user.role) && hasForm(structure, 'demoRequest') && canSee(user, access, 'demoRequest') },
  { id: 'materials', label: 'Material submission', icon: FilePlus2, group: 'forms', formId: 'material', desc: 'Submit training materials', badge: 'Upload',
    show: (user, structure, access) => HUB_ROLES.includes(user.role) && hasForm(structure, 'material') && canSee(user, access, 'material') },
  { id: 'activities', label: "Trainer's activities", icon: Activity, group: 'forms', formId: 'activities', desc: 'Log trainer activities', badge: 'Activities',
    show: (user, structure, access) => HUB_ROLES.includes(user.role) && hasForm(structure, 'activities') && canSee(user, access, 'activities') },
  { id: 'reports', label: 'Reports', icon: BarChart3, group: 'tools', desc: 'Dashboard, submissions and site analysis', show: (user, structure, access) => canSee(user, access, 'reports') && ['dash', 'sub', 'siteAnalysis'].some((key) => canSee(user, access, key)) },
  { id: 'submissions', label: 'Submissions', icon: BarChart3, group: 'tools', desc: 'Role-scoped observation records', nav: false, show: (user, structure, access) => canSee(user, access, 'sub') },
  { id: 'sim-rooms', label: 'Batch rooms', icon: DoorOpen, group: 'simulator', desc: 'Create rooms and share trainee invite links', badge: 'Rooms',
    show: (user, structure, access) => SIMULATOR_ROLES.includes(user.role) && canSee(user, access, 'typing') },
  { id: 'sim-scores', label: 'Scores and live feed', icon: Trophy, group: 'simulator', desc: 'Daily typing scores and the live chats feed', badge: 'Results',
    show: (user, structure, access) => SIMULATOR_ROLES.includes(user.role) && canSee(user, access, 'typing') },
  { id: 'sim-bank', label: 'Chat generator and bank', icon: Bot, group: 'simulator', desc: 'Add and generate practice conversations', badge: 'Content',
    show: (user, structure, access) => ['admin', 'supervisor', 'site_supervisor'].includes(user.role) && canSee(user, access, 'typing') },
  { id: 'typing', label: 'Typing practice', icon: Keyboard, group: 'simulator', desc: 'Practice timed Arabic and English customer conversations', badge: 'Practice',
    show: (user, structure, access) => canSee(user, access, 'typing') },
  { id: 'roster', label: 'Trainer roster', icon: Users, group: 'tools', desc: 'Trainers in your site or team', show: () => true },
  { id: 'hub', label: 'Forms hub', icon: LayoutGrid, group: 'tools', desc: 'All forms and custom workflows', show: (user) => HUB_ROLES.includes(user.role) },
  { id: 'users', label: 'Settings', icon: UserCog, group: 'tools', desc: 'Users, hierarchy, access, general, super admin and emails', badge: 'Administration',
    show: (user, structure, access) => (user.role === 'admin' || user.role === 'supervisor' || user.permissions?.canManageUsers === true) && canSee(user, access, 'userManagement') },
];

/** A form may list its own `roles` (Briefing / Debriefing is open to trainers); otherwise the manager roles apply. */
export const formRoles = (form) => (Array.isArray(form?.roles) && form.roles.length ? form.roles : HUB_ROLES);

export function customFormRoutes(user, structure, access) {
  return (structure.forms || [])
    .filter((form) => form.id && !form.builtin && !BUILTIN_FORM_IDS.includes(form.id) && !form.id.startsWith('_') && formRoles(form).includes(user.role))
    .map((form) => ({
      id: `custom-form:${form.id}`, label: form.label || form.name || titleCase(form.id), icon: FilePlus2,
      group: 'forms', formId: form.id, desc: form.description || 'Custom workflow', badge: form.badge || 'Custom', formKey: form.id, show: () => true,
    }))
    .filter((route) => canSee(user, access, route.formKey));
}

export function visibleRoutes(user, structure, access) {
  const routes = [...ROUTES.filter((route) => route.show(user, structure, access)), ...customFormRoutes(user, structure, access)];
  // The admin-configured hub order (Access & Layout) decides how workflow cards are listed.
  const order = access?.hubOrder || [];
  const keyOf = { evaluation: 'tof', demoRequests: 'demoRequest', materials: 'material', activities: 'activities', reports: 'reports', 'team-changes': 'rosterRequest', 'roster-review': 'rosterReview' };
  const rank = (route) => { const i = order.indexOf(keyOf[route.id] || route.formId || ''); return i === -1 ? order.length + 1 : i; };
  const fixed = routes.filter((route) => route.id === 'dashboard');
  const rest = routes.filter((route) => route.id !== 'dashboard');
  return [...fixed, ...rest.map((route, index) => ({ route, index })).sort((a, b) => rank(a.route) - rank(b.route) || a.index - b.index).map((item) => item.route)];
}

export function accessLabel(user) {
  if (user.role === 'admin') return 'Administrator';
  if (user.role === 'supervisor' && String(user.scope || '').toLowerCase() === 'in-house') return 'All sites';
  if (user.role === 'site_supervisor') return 'Your site';
  if (user.role === 'training_lead') return 'Your team';
  if (user.role === 'sr_trainer') return 'Your submissions';
  if (user.role === 'trainer') return 'Assigned evaluations';
  return 'Your workspace';
}
