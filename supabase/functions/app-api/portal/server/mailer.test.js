import test from 'node:test';
import assert from 'node:assert/strict';
import { classifyMailError, mailSummary } from './mailer.js';

test('email configuration uses only Resend HTTPS credentials', () => {
  const summary = mailSummary({ RESEND_API_KEY: 're_test_secret', MAIL_FROM: 'Training <training@example.com>' });
  assert.equal(summary.configured, true);
  assert.equal(summary.provider, 'resend');
  assert.equal(summary.secure, true);
  assert.ok(!JSON.stringify(summary).includes('re_test_secret'));
  assert.equal(mailSummary({ RESEND_API_KEY: 're_test_secret' }).configured, false);
  assert.equal(mailSummary({ SMTP_HOST: 'mail.example.com', SMTP_PASSWORD: 'secret' }).configured, false);
});

test('mail errors are classified without exposing provider response details', () => {
  assert.equal(classifyMailError({ code: 'EMAIL_NOT_CONFIGURED' }).kind, 'not_configured');
  assert.equal(classifyMailError({ code: 'EAUTH', response: 'secret-token' }).kind, 'auth');
  assert.equal(classifyMailError({ code: 'ETIMEDOUT' }).kind, 'timeout');
  assert.equal(classifyMailError({ code: 'ENOTFOUND' }).kind, 'connection');
  assert.doesNotMatch(classifyMailError({ code: 'EAUTH', response: 'secret-token' }).message, /secret-token/);
});
