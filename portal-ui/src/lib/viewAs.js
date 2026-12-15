// Admin "View as" state. Only a request header; the server decides whether it is allowed and keeps writes real-user-only.
const KEY = 'tp_view_as';
export const getViewAs = () => { try { return sessionStorage.getItem(KEY) || ''; } catch { return ''; } };
export const setViewAs = (email) => { try { if (email) sessionStorage.setItem(KEY, String(email).trim().toLowerCase()); else sessionStorage.removeItem(KEY); } catch { /* storage blocked */ } };
export const viewAsHeaders = (path, email = getViewAs()) => (email && !String(path).startsWith('/auth') ? { 'X-View-As': email } : {});
