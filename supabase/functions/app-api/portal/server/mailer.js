import { apiMailConfig, sendViaResend, verifyResend } from './mail-api.js';
import { getRuntimeEnv } from './runtime.js';

export function mailSummary(env = getRuntimeEnv()) {
  const config = apiMailConfig(env);
  return {
    configured: Boolean(config.enabled && config.from),
    provider: 'resend',
    host: 'api.resend.com',
    port: 443,
    secure: true,
    hasApiKey: Boolean(config.key),
    from: config.from,
    hints: [
      ...(!config.key ? ['RESEND_API_KEY is not configured.'] : []),
      ...(!config.from ? ['MAIL_FROM must be a verified sender address.'] : []),
    ],
  };
}

export async function sendPortalEmail(message) {
  return sendViaResend(message);
}

export function classifyMailError(error) {
  const code = String(error?.code || '');
  if (code === 'EMAIL_NOT_CONFIGURED') {
    return { kind: 'not_configured', message: 'HTTPS email is not configured on this server.' };
  }
  if (code === 'EAUTH' || error?.responseCode === 535) {
    return { kind: 'auth', message: 'The email provider rejected its credentials.' };
  }
  if (code === 'EENVELOPE' || error?.responseCode === 550) {
    return { kind: 'rejected', message: 'The recipient or provider rejected the message.' };
  }
  if (code === 'ETIMEDOUT' || code === 'SEND_TIMEOUT') {
    return { kind: 'timeout', message: 'The email provider did not respond in time.' };
  }
  if (code === 'ENOTFOUND' || code === 'ECONNRESET' || code === 'ECONNREFUSED') {
    return { kind: 'connection', message: 'The email provider could not be reached.' };
  }
  return { kind: 'unknown', message: 'The message could not be sent.' };
}

export async function verifyMailer() {
  const summary = mailSummary();
  if (!summary.configured) {
    return { ok: false, kind: 'not_configured', message: 'HTTPS email is not configured.', summary };
  }
  try {
    await verifyResend();
    return { ok: true, kind: 'ok', message: 'Resend is reachable.', summary };
  } catch (error) {
    console.warn(`[mail] Resend verification failed: ${error?.code || 'unknown'}`);
    return { ok: false, kind: 'provider_error', message: 'Resend verification failed.', summary };
  }
}

export function logMailerStatus() {
  const summary = mailSummary();
  console.log(summary.configured
    ? `[mail] HTTPS email API (Resend) from=${summary.from ? 'set' : 'MISSING'}`
    : `[mail] HTTPS email not configured: ${summary.hints.join(' ')}`);
}
