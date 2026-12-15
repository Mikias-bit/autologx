import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createApp } from '../src/app.js';

test('standalone app mounts every channel and protects dealer and worker endpoints', async () => {
  const server = createApp().listen(0, '127.0.0.1');
  await new Promise(resolve => server.once('listening', resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  try {
    assert.equal((await fetch(`${base}/health`)).status, 200);
    for (const path of ['/api/onboarding/status', '/api/onboarding/dms-options', '/api/email/status', '/api/leads', '/api/whatsapp/status', '/api/email/gmail/deliveries', '/api/email/microsoft/deliveries', '/api/email/imap/deliveries']) {
      assert.equal((await fetch(base + path)).status, 401, path);
    }
    for (const path of ['/api/workers/email/imap-poll', '/api/workers/email/microsoft-process', '/api/workers/email/gmail-poll']) {
      const response = await fetch(base + path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
      assert.ok([401, 503].includes(response.status), path);
    }
    const graph = await fetch(`${base}/api/webhooks/email/microsoft/notifications?validationToken=example`, { method: 'POST' });
    assert.equal(graph.status, 200);
    assert.equal(await graph.text(), 'example');
    assert.equal((await fetch(`${base}/api/email/inbound`, { method: 'POST' })).status, 404);
  } finally { await new Promise(resolve => server.close(resolve)); }
});
