import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFile, writeFile, mkdtemp, unlink, rmdir } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { transform } from 'esbuild';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

const directory = await mkdtemp(join(dirname(fileURLToPath(import.meta.url)), '.login-panel-'));
const output = join(directory, 'panel.mjs');
after(async () => { await unlink(output); await rmdir(directory); });
const source = (await readFile(new URL('../src/LoginPanel.jsx', import.meta.url), 'utf8')).replace("import './login.css';", '');
await writeFile(output, (await transform(source, { loader: 'jsx', format: 'esm' })).code);
const { default: LoginPanel } = await import(pathToFileURL(output).href);
const render = (mode, extra = {}) => renderToStaticMarkup(React.createElement(LoginPanel, {
  mode, busy: false, error: '', notice: '', form: { name: '', organization: '', email: '', password: '', confirm: '' },
  onFieldChange() {}, onModeChange() {}, onSubmit() {}, ...extra,
}));

test('existing users see password sign-in and both login choices, with a request path', () => {
  const html = render('signin');
  assert.match(html, /Existing users/); assert.match(html, /Invited users/);
  assert.match(html, /autoComplete="current-password"/); assert.match(html, /Request access/);
  assert.doesNotMatch(html, /name="organization"|access token/i);
});
test('invited users without a callback get email-link guidance, never an activation form', () => {
  const html = render('invited');
  assert.match(html, /Open the invitation email/); assert.match(html, /Request access/);
  assert.doesNotMatch(html, /<form|name="password"|Accept invitation/);
  const callback = render('invite');
  assert.match(callback, /Accept invitation/); assert.match(callback, /name="confirm"/); assert.match(callback, /minLength="12"/);
});
test('access request requires identity details, offers an optional address and makes manual approval explicit', () => {
  const html = render('request');
  assert.match(html, /name="name"/); assert.match(html, /name="organization"/); assert.match(html, /name="email"/);
  assert.match(html, /Company address \(optional\)/); assert.doesNotMatch(html, /name="companyAddress"[^>]*required/);
  assert.match(html, /Submit access request/); assert.doesNotMatch(html, /name="password"|name="confirm"/);
  const received = render('requested');
  assert.match(received, /Once approved/); assert.match(received, /does not yet give you access/); assert.doesNotMatch(received, /<form/);
});
test('automatic flow asks for explicit confirmation and never asks for a password before invitation', () => {
  const sent = render('verification-sent');
  assert.match(sent, /verification link/); assert.match(sent, /one hour/); assert.doesNotMatch(sent, /<form/);
  const verify = render('verify', { form: { name: 'Owner', organization: 'Dealer', email: 'owner@example.com' } });
  assert.match(verify, /Verify email and start trial/); assert.match(verify, /owner@example.com/);
  assert.match(verify, /name="organization"/); assert.doesNotMatch(verify, /name="email"|name="password"/);
  const result = render('verified', { notice: 'Check your inbox for the password invitation.' });
  assert.match(result, /password invitation/); assert.doesNotMatch(result, /<form/);
});
test('failed login and failed requests retain a usable request or retry path', () => {
  assert.match(render('signin', { error: 'Could not sign in' }), /Request access/);
  const html = render('request', { error: 'Could not save your request', form: { name: '<script>', organization: 'Dealer', email: 'manager@example.com' } });
  assert.match(html, /role="alert"/); assert.match(html, /Submit access request/); assert.match(html, /&lt;script&gt;/);
});
