import test from 'node:test';
import assert from 'node:assert/strict';
import { apiMailConfig, buildResendPayload, sendViaResend, verifyResend } from './mail-api.js';
import { appBaseUrl, corsAllowedOrigin, isEdge, resetLink } from './runtime.js';
import { classifyMailError, mailSummary } from './mailer.js';

const env = { RESEND_API_KEY: 're_test_key_value', MAIL_FROM: 'Training Team <training@example.com>' };
const reply = (status, body = {}) => async () => ({ ok: status < 300, status, json: async () => body, text: async () => JSON.stringify(body) });

test('provider config requires a server key and a verified MAIL_FROM sender', () => {
  assert.equal(apiMailConfig(env).enabled, true);
  assert.equal(apiMailConfig({}).enabled, false);
  assert.equal(apiMailConfig({ ...env, MAIL_FROM: '' }).enabled, false);
  assert.equal(apiMailConfig(env).from, 'Training Team <training@example.com>');
  assert.equal(apiMailConfig({ ...env, SMTP_FROM: 'x@y.com', MAIL_FROM: '' }).from, '');
});

test('payload maps recipients, reply-to and the calendar invite attachment', () => {
  const body = buildResendPayload({ to: 'a@x.com', cc: ['b@x.com'], bcc: 'c@x.com;d@x.com', replyTo: 'r@x.com', subject: 'S', html: '<p>h</p>', icalEvent: { method: 'REQUEST', content: 'BEGIN:VCALENDAR' } }, 'f@x.com');
  assert.deepEqual(body.to, ['a@x.com']);
  assert.deepEqual(body.bcc, ['c@x.com', 'd@x.com']);
  assert.deepEqual(body.reply_to, ['r@x.com']);
  assert.equal(body.attachments[0].filename, 'invite.ics');
  assert.match(body.attachments[0].content_type, /method=REQUEST/);
  assert.equal(Buffer.from(body.attachments[0].content, 'base64').toString(), 'BEGIN:VCALENDAR');
});

test('send succeeds, never exposes the key in the request payload, and maps failures to stable classes', async () => {
  let seen;
  const ok = await sendViaResend({ to: 'a@x.com', subject: 'S', html: 'h' }, { env, fetchImpl: async (url, init) => { seen = { url, init }; return reply(200, { id: 'abc' })(); } });
  assert.equal(ok.messageId, 'abc');
  assert.equal(seen.url, 'https://api.resend.com/emails');
  assert.ok(!seen.init.body.includes('re_test_key_value'));
  await assert.rejects(sendViaResend({ to: 'a@x.com', subject: 'S' }, { env, fetchImpl: reply(401) }), (error) => classifyMailError(error).kind === 'auth');
  await assert.rejects(sendViaResend({ to: 'a@x.com', subject: 'S' }, { env, fetchImpl: reply(422) }), (error) => classifyMailError(error).kind === 'rejected');
  await assert.rejects(sendViaResend({ to: 'a@x.com', subject: 'S' }, { env, fetchImpl: async () => { throw new Error('boom'); } }), (error) => classifyMailError(error).kind === 'connection');
  await assert.rejects(sendViaResend({ to: 'a@x.com', subject: 'S' }, { env: {} }), (error) => classifyMailError(error).kind === 'not_configured');
});

test('verify accepts a restricted send-only key', async () => {
  assert.equal(await verifyResend({ env, fetchImpl: reply(200) }), true);
  assert.equal(await verifyResend({ env, fetchImpl: reply(401, { name: 'restricted_api_key' }) }), true);
  await assert.rejects(verifyResend({ env, fetchImpl: reply(401, { name: 'invalid_api_key' }) }));
});

test('summary reports the HTTPS provider without the key', () => {
  const summary = mailSummary(env);
  assert.equal(summary.provider, 'resend');
  assert.ok(!JSON.stringify(summary).includes('re_test'));
});

test('runtime: CORS allow-list, public URL and reset link support a GitHub Pages sub-path', () => {
  const e = { APP_ORIGIN: 'https://org.github.io, http://localhost:5173/', APP_URL: 'https://org.github.io/Training-Portal' };
  assert.equal(corsAllowedOrigin('https://org.github.io', e), true);
  assert.equal(corsAllowedOrigin('http://localhost:5173', e), true);
  assert.equal(corsAllowedOrigin('https://evil.example', e), false);
  assert.equal(corsAllowedOrigin('', e), false);
  assert.equal(appBaseUrl('http://x', e), 'https://org.github.io/Training-Portal/');
  assert.equal(appBaseUrl('http://x', { APP_ORIGIN: 'https://a.com' }), 'https://a.com/');
  assert.equal(appBaseUrl('http://fallback', {}), 'http://fallback/');
  assert.equal(resetLink('t k', e), 'https://org.github.io/Training-Portal/?resetToken=t%20k');
  assert.equal(isEdge({ EDGE_FUNCTION: '1' }), true);
  assert.equal(isEdge({}), false);
});
