import test from 'node:test';
import assert from 'node:assert/strict';
import { generateKeyPairSync, createVerify } from 'node:crypto';
import { buildAssertion, driveConfig, multipartBody, normalizeFileLink, safeFileName, uploadToDrive, validateUpload } from './drive.js';

const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048, privateKeyEncoding: { type: 'pkcs8', format: 'pem' }, publicKeyEncoding: { type: 'spki', format: 'pem' } });
const env = { GOOGLE_SERVICE_ACCOUNT_JSON: JSON.stringify({ client_email: 'svc@p.iam.gserviceaccount.com', private_key: privateKey }), DRIVE_MATERIALS_FOLDER_ID: 'folder1' };

test('drive is enabled only with both credentials and folder', () => {
  assert.equal(driveConfig({}).enabled, false);
  assert.equal(driveConfig({ ...env, DRIVE_MATERIALS_FOLDER_ID: '' }).enabled, false);
  assert.equal(driveConfig({ ...env, GOOGLE_SERVICE_ACCOUNT_JSON: 'nope' }).enabled, false);
  assert.equal(driveConfig(env).enabled, true);
  assert.equal(driveConfig({ ...env, GOOGLE_SERVICE_ACCOUNT_JSON: Buffer.from(env.GOOGLE_SERVICE_ACCOUNT_JSON).toString('base64') }).enabled, true);
  assert.equal(driveConfig(env).folderId, 'folder1');
});

test('service-account assertion is a valid RS256 JWT', () => {
  const jwt = buildAssertion(driveConfig(env), 1_700_000_000_000);
  const [h, c, s] = jwt.split('.');
  assert.equal(JSON.parse(Buffer.from(c, 'base64url')).iss, 'svc@p.iam.gserviceaccount.com');
  assert.ok(createVerify('RSA-SHA256').update(`${h}.${c}`).verify(publicKey, s, 'base64url'));
});

test('upload validation and file names', () => {
  assert.match(validateUpload({ name: 'a.exe', size: 10 }), /not allowed/);
  assert.match(validateUpload({ name: 'a.pdf', size: 26 * 1024 * 1024 }), /25 MB/);
  assert.match(validateUpload({ name: 'a.pdf', size: 0 }), /empty/);
  assert.equal(validateUpload({ name: 'deck.pptx', size: 1000 }), '');
  assert.doesNotMatch(safeFileName('../..\\evil:name?.pdf'), /[\\/:?]/);
  assert.equal(safeFileName('   '), 'material');
});

test('links must be https; Drive links are recognised', () => {
  assert.equal(normalizeFileLink('javascript:alert(1)').ok, false);
  assert.equal(normalizeFileLink('http://x.com/a').ok, false);
  assert.equal(normalizeFileLink('').ok, false);
  assert.deepEqual([normalizeFileLink('https://drive.google.com/file/d/1/view').ok, normalizeFileLink('https://drive.google.com/file/d/1/view').drive], [true, true]);
  assert.equal(normalizeFileLink('https://example.com/x.pdf').drive, false);
});

test('upload goes to the configured folder and returns the Drive link', async () => {
  const calls = [];
  const fetchImpl = async (url, options) => {
    calls.push({ url: String(url), options });
    if (String(url).includes('oauth2')) return { ok: true, json: async () => ({ access_token: 'tok', expires_in: 3600 }) };
    return { ok: true, status: 200, json: async () => ({ id: 'f1', name: 'deck.pptx', webViewLink: 'https://drive.google.com/file/d/f1/view' }) };
  };
  const result = await uploadToDrive({ name: 'deck.pptx', mimeType: 'application/x', buffer: Buffer.from('abc'), description: 'd' }, { config: driveConfig(env), fetchImpl });
  assert.equal(result.url, 'https://drive.google.com/file/d/f1/view');
  const upload = calls.find((call) => call.url.includes('upload/drive'));
  assert.match(upload.options.headers.Authorization, /^Bearer tok$/);
  assert.match(upload.options.body.toString(), /"parents":\["folder1"\]/);
  await assert.rejects(uploadToDrive({ name: 'a', buffer: Buffer.from('a') }, { config: driveConfig({}) }), /not configured/);
  assert.match(multipartBody({ name: 'a', mimeType: 'text/plain', folderId: 'x' }, Buffer.from('hi'), 'B').toString(), /--B--$/);
});
