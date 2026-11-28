// Run with: node tests/server.test.js
// Starts the Saarathi server against a fake Sarvam API and checks the speech proxy.
const assert = require('assert');
const http = require('http');
const { spawn } = require('child_process');
const path = require('path');

const FAKE_PORT = 18901, APP_PORT = 18902, NOKEY_PORT = 18903;
const seen = [];

// A fake Sarvam API: refuses "keyterms" (to test the fallback), returns fixed results.
const fake = http.createServer((req, res) => {
  const chunks = [];
  req.on('data', c => chunks.push(c));
  req.on('end', () => {
    const body = Buffer.concat(chunks).toString('latin1');
    seen.push({ url: req.url, key: req.headers['api-subscription-key'], body });
    if (req.url === '/text-to-speech') {
      const j = JSON.parse(body);
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ request_id: 'x', audios: [Buffer.from('ID3fake-mp3:' + j.language_code).toString('base64')] }));
      return;
    }
    if (req.url === '/speech-to-text') {
      if (body.includes('name="keyterms"')) { res.writeHead(400); res.end('{"error":"keyterms"}'); return; }
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ request_id: 'y', transcript: 'accept', language_code: 'kn-IN' }));
      return;
    }
    res.writeHead(404); res.end();
  });
});

function startApp(port, env) {
  return new Promise((resolve, reject) => {
    const p = spawn(process.execPath, [path.join(__dirname, '..', 'server', 'server.js')],
      { env: Object.assign({}, process.env, { PORT: String(port) }, env), stdio: ['ignore', 'pipe', 'pipe'] });
    p.stdout.on('data', d => { if (String(d).includes('running')) resolve(p); });
    p.on('error', reject);
    setTimeout(() => reject(new Error('server did not start')), 5000);
  });
}

async function main() {
  await new Promise(r => fake.listen(FAKE_PORT, r));
  const app = await startApp(APP_PORT, { SARVAM_API_KEY: 'test-key', SARVAM_BASE_URL: `http://127.0.0.1:${FAKE_PORT}` });
  const nokey = await startApp(NOKEY_PORT, { SARVAM_API_KEY: '' });
  const base = `http://127.0.0.1:${APP_PORT}`;
  let passed = 0;
  const test = async (name, fn) => {
    try { await fn(); passed++; console.log('  ok   ' + name); }
    catch (e) { console.error('  FAIL ' + name + '\n       ' + e.message); process.exitCode = 1; }
  };
  console.log('Saarathi server tests');

  await test('serves the app', async () => {
    const r = await fetch(base + '/');
    assert.strictEqual(r.status, 200);
    assert.ok((await r.text()).includes('Saarathi'));
  });
  await test('blocks paths outside the app folder', async () => {
    const r = await fetch(base + '/..%2fserver%2fserver.js');
    assert.ok(r.status === 403 || r.status === 404, 'status ' + r.status);
  });
  await test('config says Sarvam is on when a key is set', async () => {
    const c = await (await fetch(base + '/api/config')).json();
    assert.strictEqual(c.sarvam, true);
  });
  await test('config never reveals the key', async () => {
    const t = await (await fetch(base + '/api/config')).text();
    assert.ok(!t.includes('test-key'));
  });
  await test('text-to-speech returns audio and sends the key as a header', async () => {
    const r = await fetch(base + '/api/tts', { method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: 'ಸರಿ, ಬಿಟ್ಟೆ.', lang: 'kn' }) });
    assert.strictEqual(r.status, 200);
    assert.strictEqual(r.headers.get('content-type'), 'audio/mpeg');
    assert.strictEqual(Buffer.from(await r.arrayBuffer()).toString(), 'ID3fake-mp3:kn-IN');
    const call = seen.find(s => s.url === '/text-to-speech');
    assert.strictEqual(call.key, 'test-key');
  });
  await test('repeated replies come from the cache', async () => {
    const before = seen.filter(s => s.url === '/text-to-speech').length;
    await fetch(base + '/api/tts', { method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: 'ಸರಿ, ಬಿಟ್ಟೆ.', lang: 'kn' }) });
    assert.strictEqual(seen.filter(s => s.url === '/text-to-speech').length, before);
  });
  await test('speech-to-text returns the transcript, retrying without refused options', async () => {
    const r = await fetch(base + '/api/stt?lang=kn', { method: 'POST', headers: { 'Content-Type': 'audio/webm' },
      body: Buffer.from('fake-webm-audio') });
    assert.strictEqual(r.status, 200);
    assert.deepStrictEqual(await r.json(), { transcript: 'accept', language_code: 'kn-IN' });
    const stt = seen.filter(s => s.url === '/speech-to-text');
    assert.ok(stt.length >= 2, 'expected a retry');
    const last = stt[stt.length - 1].body;
    assert.ok(last.includes('name="language_code"') && last.includes('kn-IN'));
    assert.ok(last.includes('codemix'), 'codemix kept after dropping keyterms');
  });
  await test('rejects empty audio', async () => {
    const r = await fetch(base + '/api/stt', { method: 'POST', body: Buffer.alloc(0) });
    assert.strictEqual(r.status, 400);
  });
  await test('without a key the speech endpoints say so and the app still loads', async () => {
    const c = await (await fetch(`http://127.0.0.1:${NOKEY_PORT}/api/config`)).json();
    assert.strictEqual(c.sarvam, false);
    const r = await fetch(`http://127.0.0.1:${NOKEY_PORT}/api/tts`, { method: 'POST', body: '{"text":"hi"}' });
    assert.strictEqual(r.status, 503);
    assert.strictEqual((await fetch(`http://127.0.0.1:${NOKEY_PORT}/`)).status, 200);
  });

  console.log(`\n${passed} passed`);
  app.kill(); nokey.kill(); fake.close();
}

main().catch(e => { console.error(e); process.exit(1); });
