/*
 * Saarathi web server.
 * Serves the app and proxies speech to Sarvam AI so the API key never reaches the browser:
 *   POST /api/tts  {text, lang}           -> audio (Bulbul text-to-speech)
 *   POST /api/stt  <audio body>?lang=kn   -> {transcript, language_code} (Saaras speech-to-text)
 *   GET  /api/config                      -> {sarvam: true|false, ...}
 * With no SARVAM_API_KEY the app falls back to the browser's own speech.
 * No dependencies: Node 18+ only.
 */
'use strict';

const http = require('http');
const fs = require('fs');
const path = require('path');

const PORT = parseInt(process.env.PORT || '8080', 10);
const STATIC_DIR = path.resolve(process.env.STATIC_DIR || path.join(__dirname, '..', 'app'));
const KEY = (process.env.SARVAM_API_KEY || '').trim();
const BASE = (process.env.SARVAM_BASE_URL || 'https://api.sarvam.ai').replace(/\/$/, '');
const TTS_MODEL = process.env.SARVAM_TTS_MODEL || 'bulbul:v3';
const TTS_SPEAKER = process.env.SARVAM_TTS_SPEAKER || 'shubh';
const TTS_PACE = parseFloat(process.env.SARVAM_TTS_PACE || '1.05');
const STT_MODEL = process.env.SARVAM_STT_MODEL || 'saaras:v4';
const MAX_AUDIO_BYTES = 2 * 1024 * 1024;   // ~30 s of compressed speech is far smaller
const MAX_TEXT = 500;

// Words the recogniser should expect (Saaras v4 "keyterms").
const KEYTERMS = ['accept', 'beda', 'cancel', 'repeat', 'reached', 'online', 'offline', 'earnings',
  'ride complete', 'cash', 'UPI', 'OTP', 'howdu', 'sari', 'haan', 'illa', 'Namma Yatri', 'Rapido', 'Uber',
  'Banashankari', 'Jayanagar', 'Basavanagudi', 'Koramangala', 'HSR Layout', 'Indiranagar', 'BTM'];

const LANGS = { kn: 'kn-IN', en: 'en-IN', hi: 'hi-IN' };

const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.png': 'image/png', '.svg': 'image/svg+xml',
  '.json': 'application/json', '.ico': 'image/x-icon'
};

// Replies repeat a lot ("Okay, skipped"), so cache synthesized audio in memory.
const ttsCache = new Map();
const TTS_CACHE_MAX = 200;

function send(res, status, body, headers) {
  res.writeHead(status, Object.assign({
    'X-Content-Type-Options': 'nosniff',
    'Permissions-Policy': 'microphone=(self)'
  }, headers || {}));
  res.end(body);
}

const sendJson = (res, status, obj) => send(res, status, JSON.stringify(obj), { 'Content-Type': 'application/json' });

function readBody(req, limit) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on('data', c => {
      size += c.length;
      if (size > limit) { reject(Object.assign(new Error('Body too large'), { status: 413 })); req.destroy(); return; }
      chunks.push(c);
    });
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}

async function sarvamTts(text, lang) {
  const languageCode = LANGS[lang] || 'kn-IN';
  const cacheKey = `${languageCode}|${TTS_SPEAKER}|${text}`;
  if (ttsCache.has(cacheKey)) return ttsCache.get(cacheKey);

  const body = {
    text, language_code: languageCode, model: TTS_MODEL, speaker: TTS_SPEAKER,
    pace: TTS_PACE, speech_sample_rate: 24000, output_audio_codec: 'mp3'
  };
  let r = await fetch(`${BASE}/text-to-speech`, {
    method: 'POST',
    headers: { 'api-subscription-key': KEY, 'Content-Type': 'application/json' },
    body: JSON.stringify(body)
  });
  let format = 'audio/mpeg';
  if (r.status === 400) {
    // Older models may not accept every option: retry with the minimum fields, WAV output.
    r = await fetch(`${BASE}/text-to-speech`, {
      method: 'POST',
      headers: { 'api-subscription-key': KEY, 'Content-Type': 'application/json' },
      body: JSON.stringify({ text, language_code: languageCode, model: TTS_MODEL, speaker: TTS_SPEAKER })
    });
    format = 'audio/wav';
  }
  if (!r.ok) {
    const detail = (await r.text()).slice(0, 300);
    console.error(`[saarathi] Sarvam text-to-speech failed (${r.status}): ${detail}`);
    throw Object.assign(new Error(`Sarvam TTS ${r.status}: ${detail}`), { status: 502 });
  }
  const data = await r.json();
  if (!data.audios || !data.audios[0]) throw Object.assign(new Error('Sarvam TTS returned no audio'), { status: 502 });
  const audio = Buffer.from(data.audios[0], 'base64');
  // WAV files start with "RIFF"; anything else from the first request is MP3.
  if (audio.slice(0, 4).toString('ascii') === 'RIFF') format = 'audio/wav';
  const out = { audio, format };
  if (ttsCache.size >= TTS_CACHE_MAX) ttsCache.delete(ttsCache.keys().next().value);
  ttsCache.set(cacheKey, out);
  return out;
}

async function sarvamStt(audio, rawType, lang) {
  // Send a plain MIME type: "audio/webm;codecs=opus" can be refused where "audio/webm" is accepted.
  const contentType = String(rawType || 'audio/webm').split(';')[0].trim().toLowerCase() || 'audio/webm';
  const ext = /ogg/.test(contentType) ? 'ogg' : /mp4|m4a|aac/.test(contentType) ? 'm4a'
    : /wav/.test(contentType) ? 'wav' : 'webm';
  // level 2: model + codemix + keyterms, level 1: model + codemix, level 0: API defaults
  const makeForm = level => {
    const form = new FormData();
    form.append('file', new Blob([audio], { type: contentType || 'audio/webm' }), `speech.${ext}`);
    form.append('language_code', LANGS[lang] || 'kn-IN');
    if (level >= 1) {
      form.append('model', STT_MODEL);
      form.append('mode', 'codemix');   // keep English words like "accept" in English
    }
    if (level >= 2) form.append('keyterms', JSON.stringify(KEYTERMS));
    return form;
  };
  let r;
  for (let level = /v4/.test(STT_MODEL) ? 2 : 1; level >= 0; level--) {
    r = await fetch(`${BASE}/speech-to-text`, { method: 'POST', headers: { 'api-subscription-key': KEY }, body: makeForm(level) });
    if (r.status !== 400) break;   // a 400 means an option was refused: try with fewer options
  }
  if (!r.ok) {
    const detail = (await r.text()).slice(0, 300);
    console.error(`[saarathi] Sarvam speech-to-text refused the audio (${r.status}, ${contentType}, ${audio.length} bytes): ${detail}`);
    throw Object.assign(new Error(`Sarvam STT ${r.status}: ${detail}`), { status: 502 });
  }
  const data = await r.json();
  return { transcript: data.transcript || '', language_code: data.language_code || null };
}

function serveStatic(req, res) {
  let urlPath = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  if (urlPath === '/') urlPath = '/index.html';
  const file = path.resolve(STATIC_DIR, '.' + urlPath);
  if (!file.startsWith(STATIC_DIR + path.sep)) { send(res, 403, 'Forbidden'); return; }
  fs.readFile(file, (err, data) => {
    if (err) { send(res, 404, 'Not found', { 'Content-Type': 'text/plain' }); return; }
    send(res, 200, data, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
  });
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x');
  try {
    if (url.pathname === '/api/config' && req.method === 'GET') {
      sendJson(res, 200, { sarvam: !!KEY, ttsModel: KEY ? TTS_MODEL : null, sttModel: KEY ? STT_MODEL : null, speaker: KEY ? TTS_SPEAKER : null });
      return;
    }
    if (url.pathname === '/api/tts' && req.method === 'POST') {
      if (!KEY) { sendJson(res, 503, { error: 'No SARVAM_API_KEY set' }); return; }
      const { text, lang } = JSON.parse((await readBody(req, 8 * 1024)).toString('utf8') || '{}');
      if (!text || typeof text !== 'string' || text.length > MAX_TEXT) { sendJson(res, 400, { error: 'Bad text' }); return; }
      const { audio, format } = await sarvamTts(text, lang);
      send(res, 200, audio, { 'Content-Type': format, 'Cache-Control': 'no-store' });
      return;
    }
    if (url.pathname === '/api/stt' && req.method === 'POST') {
      if (!KEY) { sendJson(res, 503, { error: 'No SARVAM_API_KEY set' }); return; }
      const audio = await readBody(req, MAX_AUDIO_BYTES);
      if (!audio.length) { sendJson(res, 400, { error: 'No audio' }); return; }
      const result = await sarvamStt(audio, req.headers['content-type'] || 'audio/webm', url.searchParams.get('lang'));
      sendJson(res, 200, result);
      return;
    }
    if (url.pathname.startsWith('/api/')) { sendJson(res, 404, { error: 'Not found' }); return; }
    if (req.method !== 'GET' && req.method !== 'HEAD') { send(res, 405, 'Method not allowed'); return; }
    serveStatic(req, res);
  } catch (e) {
    console.error('[saarathi]', e.message);
    sendJson(res, e.status || 500, { error: e.message });
  }
});

server.listen(PORT, () => {
  console.log(`Saarathi running on http://localhost:${PORT}`);
  console.log(KEY ? `Voices: Sarvam (${STT_MODEL} speech-to-text, ${TTS_MODEL} voice "${TTS_SPEAKER}")`
    : 'Voices: browser built-in (set SARVAM_API_KEY in .env for natural Kannada voices)');
});

module.exports = server;
