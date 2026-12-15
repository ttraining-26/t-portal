// Runtime helpers shared by the Node server and the Supabase Edge Function wrapper.

let configuredRuntimeEnv;

export function configureRuntimeEnv(env) {
  configuredRuntimeEnv = env;
}

export function getRuntimeEnv() {
  return configuredRuntimeEnv || process.env;
}

/** True when the API runs inside the Supabase Edge Function. */
export const isEdge = (env = getRuntimeEnv()) => String(env.EDGE_FUNCTION || '') === '1';

/** APP_ORIGIN may list several origins (comma separated), e.g. the GitHub Pages site and a local dev URL. */
export function allowedOrigins(env = getRuntimeEnv()) {
  return String(env.APP_ORIGIN || '').split(',').map((value) => value.trim()).filter(Boolean).flatMap((value) => {
    try { return [new URL(value).origin]; } catch { return []; }
  });
}

export function corsAllowedOrigin(origin, env = getRuntimeEnv()) {
  return Boolean(origin) && allowedOrigins(env).includes(origin);
}

/** Public URL of the frontend (may include a path such as /Training-Portal/ on GitHub Pages). Used for emailed links. */
export function appBaseUrl(fallbackOrigin = 'http://localhost:5173', env = getRuntimeEnv()) {
  const explicit = String(env.APP_URL || '').trim();
  let base = '';
  if (explicit) { try { base = new URL(explicit).toString(); } catch { base = ''; } }
  if (!base) base = allowedOrigins(env)[0] || fallbackOrigin;
  return base.endsWith('/') ? base : `${base}/`;
}

/** Reset links use a query string so they also work from a sub-path host such as GitHub Pages. */
export const resetLink = (token, env = getRuntimeEnv(), fallbackOrigin) => `${appBaseUrl(fallbackOrigin, env)}?resetToken=${encodeURIComponent(token)}`;
