import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';

async function waitForServer(port, child) {
  const deadline = Date.now() + 5000;
  while (Date.now() < deadline) {
    if (child.exitCode !== null) throw new Error(`server exited with ${child.exitCode}`);
    try {
      const response = await fetch(`http://127.0.0.1:${port}/web/index.html`);
      if (response.ok) return;
    } catch {}
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
  throw new Error('server did not become ready');
}

test('loopback studio redirects root canonically and rejects raw traversal paths', async (t) => {
  const port = 22000 + Math.floor(Math.random() * 20000);
  const child = spawn(process.execPath, ['src/server.js'], {
    env: { ...process.env, PORT: String(port) },
    stdio: 'ignore'
  });
  t.after(() => { child.kill('SIGTERM'); });
  await waitForServer(port, child);

  const root = await fetch(`http://127.0.0.1:${port}/`, { redirect: 'manual' });
  assert.equal(root.status, 302);
  assert.equal(root.headers.get('location'), '/web/index.html');

  for (const probe of ['/../secret', '/%2e%2e/secret', '/..%2fsecret', '/%00']) {
    const response = await fetch(`http://127.0.0.1:${port}${probe}`);
    assert.ok([403, 404].includes(response.status), `${probe} returned ${response.status}`);
  }

  const page = await fetch(`http://127.0.0.1:${port}/web/index.html`);
  assert.equal(page.status, 200);
  assert.match(await page.text(), /Starfield Projector Dome Lab/);
});
