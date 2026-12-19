import { test } from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import { createApp, parsePort } from '../src/server/app.js';

test('poortvalidatie accepteert alleen geldige TCP-poorten', () => {
  assert.equal(parsePort('3000'), 3000);
  assert.equal(parsePort(65535), 65535);
  for (const value of [0, -1, 65536, 1.5, '', 'abc', '3e3', null]) {
    assert.throws(() => parsePort(value));
  }
});
test('HTTP-server serveert startpagina en health zonder projectbestanden te ontsluiten', async () => {
  const server = createApp();
  await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve));
  try {
    const address = server.address() as { port: number };
    const base = `http://127.0.0.1:${address.port}`;
    const home = await fetch(base);
    assert.equal(home.status, 200);
    const html = await home.text();
    assert.match(html, /<title>Party Studio<\/title>/);
    const {version} = JSON.parse(await readFile(new URL('../package.json', import.meta.url), 'utf8'));
    assert.ok(html.includes(`<small class="app-version" title="Appversie">v${version}</small>`));
    assert.equal(home.headers.get('x-powered-by'), null);
    assert.deepEqual(await (await fetch(base + '/health')).json(), { status: 'ok' });
    assert.equal((await fetch(base + '/config.json')).status, 404);
    assert.equal((await fetch(base + '/PROJECT_SPEC.md')).status, 404);
  } finally {
    await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
  }
});
