export const isAllSites = (user) => user?.role === 'admin' || String(user?.site || '').trim().toLowerCase() === 'all' || user?.allSites === true;

/** Site choices for a hub form: visible sites, narrowed to the user's own site / allowed sites unless they may use every site. */
export function siteOptionsFor(user, structure) {
  const hidden = new Set((structure.hiddenSites || []).map((site) => String(site).toLowerCase()));
  let sites = (structure.sites || []).filter((site) => !hidden.has(String(site).toLowerCase()));
  if (user?.allowedSites?.length) {
    const allowed = new Set(user.allowedSites.map((site) => String(site).toLowerCase()));
    sites = sites.filter((site) => allowed.has(String(site).toLowerCase()));
  }
  if (!isAllSites(user) && user?.site) sites = sites.filter((site) => String(site).toLowerCase() === String(user.site).toLowerCase());
  return sites;
}
