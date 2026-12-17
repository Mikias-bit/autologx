import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, unlink, rmdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { transform } from 'esbuild';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

const directory = await mkdtemp(join(dirname(fileURLToPath(import.meta.url)), '.wa-sync-'));
const output = join(directory, 'sync.mjs');
after(async () => { await unlink(output).catch(error => { if (error.code !== 'ENOENT') throw error; }); await rmdir(directory); });
const source = (await readFile(new URL('../src/WhatsAppSyncStatus.jsx', import.meta.url), 'utf8')).replace("import { apiRequest } from './api';", "const apiRequest = () => { throw new Error('Static rendering must not request the API'); };");
await writeFile(output, (await transform(source, { loader: 'jsx', format: 'esm' })).code);
const { default: SyncStatus } = await import(pathToFileURL(output).href);
const render = (sync, canManage = true) => renderToStaticMarkup(React.createElement(SyncStatus, { connection: { id: 'i1', sync }, canManage, token: 'test', onChange() {} }));

test('sync UI shows history progress and support references, but never offers uncertain retries', () => {
  const html = render({ contacts: 'received', history: 'needs-review', historyProgress: 50, historyRequestId: 'ref-123', canResume: false, needsReview: true });
  assert.match(html, /50%/); assert.match(html, /ref-123/); assert.match(html, /contact support/);
  assert.doesNotMatch(html, /Resume pending sync/);
});

test('only managers can resume eligible sync requests', () => {
  const sync = { contacts: 'failed', history: 'requested', canResume: true };
  assert.match(render(sync), /Resume pending sync/);
  assert.doesNotMatch(render(sync, false), /Resume pending sync|Refresh sync status/);
});
