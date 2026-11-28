/*
 * Saarathi prototype: a voice-first ride assistant for auto drivers.
 * Ride offers, calls and messages are simulated. Speech uses the browser's
 * Web Speech API (recognition + synthesis), so run it in Google Chrome.
 */
(function () {
  'use strict';

  const NLU = window.SaarathiNLU;

  // ---------- Settings ----------
  const CONFIG = {
    listenMs: 6000,        // how long the app listens after asking a question
    offerMs: 15000,        // time to answer a ride offer
    undoMs: 3000,          // time to say "cancel" after accepting
    offerEveryMs: 20000,   // a new simulated offer this often while waiting
    queuedValidMs: 30000,  // a queued offer is dropped if older than this
    fareTolerance: 0.2     // ask again if the spoken fare differs by more than 20%
  };

  const APPS = ['Namma Yatri', 'Rapido', 'Uber'];

  const OFFERS = [
    { app: 'Rapido', m: 600, from: 'Jayanagar', to: 'BTM', km: 3, fare: 78, name: 'Priya', otp: '4729' },
    { app: 'Namma Yatri', m: 300, from: 'Basavanagudi', to: 'Banashankari', km: 4, fare: 95, name: 'Arun', otp: '1836' },
    { app: 'Uber', m: 900, from: 'Koramangala', to: 'HSR Layout', km: 5, fare: 120, name: 'Neha', otp: '5502' },
    { app: 'Rapido', m: 400, from: 'Jayanagar', to: 'Banashankari', km: 3, fare: 70, name: 'Kiran', otp: '9014' },
    { app: 'Namma Yatri', m: 700, from: 'MG Road', to: 'Indiranagar', km: 4, fare: 110, name: 'Sameer', otp: '3367' },
    { app: 'Uber', m: 500, from: 'BTM', to: 'Jayanagar', km: 3, fare: 82, name: 'Divya', otp: '2481' }
  ];

  // ---------- What Saarathi says (Kannada and English) ----------
  const STR = {
    online: { kn: 'ಆನ್‌ಲೈನ್. ರೈಡ್ ಬಂದ್ರೆ ಹೇಳ್ತೀನಿ.', en: 'You are online. I will tell you when a ride comes.' },
    offline: { kn: 'ಆಫ್‌ಲೈನ್.', en: 'You are offline.' },
    offer: {
      kn: '{app}. ಪಿಕಪ್ {m} ಮೀಟರ್. {from} ಇಂದ {to}, {km} ಕಿಲೋಮೀಟರ್, {fare} ರೂಪಾಯಿ. ಅಕ್ಸೆಪ್ಟಾ, ಬೇಡ್ವಾ?',
      en: '{app}. Pickup {m} metres. {from} to {to}, {km} kilometres, {fare} rupees. Accept or no?'
    },
    accepted: { kn: 'ಅಕ್ಸೆಪ್ಟ್ ಆಯ್ತು. ತಪ್ಪಾದ್ರೆ ಕ್ಯಾನ್ಸಲ್ ಅನ್ನಿ.', en: 'Accepted. Say cancel if that was wrong.' },
    undone: { kn: 'ಕ್ಯಾನ್ಸಲ್ ಆಯ್ತು. ಮುಂದಿನ ರೈಡ್ ಕಾಯ್ತಿದೀನಿ.', en: 'Cancelled. Waiting for the next ride.' },
    rejected: { kn: 'ಸರಿ, ಬಿಟ್ಟೆ.', en: 'Okay, skipped.' },
    missed: { kn: 'ರೈಡ್ ಹೋಯ್ತು.', en: 'Ride missed.' },
    goPickup: { kn: '{name} ಹತ್ರ ಹೋಗಿ. {from}, {m} ಮೀಟರ್.', en: 'Go to {name} at {from}, {m} metres away.' },
    calling: { kn: '{name} ಗೆ ಕಾಲ್ ಮಾಡ್ತಿದೀನಿ.', en: 'Calling {name}.' },
    askMinutes: { kn: 'ಎಷ್ಟು ನಿಮಿಷ?', en: 'How many minutes?' },
    told: { kn: '{name} ಗೆ {n} ನಿಮಿಷ ಅಂತ ಮೆಸೇಜ್ ಕಳಿಸಿದೆ.', en: 'Told {name} {n} minutes.' },
    reached: { kn: 'ಪಿಕಪ್ ತಲುಪಿದ್ರಿ. OTP ಹೇಳಿ.', en: 'You have reached. Say the OTP.' },
    otpNeed4: { kn: 'ನಾಲ್ಕು ಅಂಕಿ OTP ಹೇಳಿ.', en: 'Please say the 4 digit OTP.' },
    otpReadback: { kn: 'OTP {d}. ಸರಿನಾ?', en: 'OTP {d}. Correct?' },
    otpAgain: { kn: 'ಸರಿ, OTP ಮತ್ತೆ ಹೇಳಿ.', en: 'Okay, say the OTP again.' },
    otpWrong: { kn: 'OTP ತಪ್ಪು. ಕಸ್ಟಮರ್ ಹತ್ರ ಮತ್ತೆ ಕೇಳಿ.', en: 'Wrong OTP. Ask the customer again.' },
    rideStarted: { kn: 'ರೈಡ್ ಶುರು. {to} ಕಡೆ ಹೋಗಿ.', en: 'Ride started. Go to {to}.' },
    askFare: { kn: 'ಎಷ್ಟು ಬಂತು? ಕ್ಯಾಶ್ ಅಥವಾ UPI?', en: 'How much, cash or UPI?' },
    fareReadback: { kn: '{method} {amount}. ಸರಿನಾ?', en: '{method} {amount}. Correct?' },
    fareMismatch: { kn: 'ಆಫರ್ {offer} ರೂಪಾಯಿ ಇತ್ತು. {amount} ಸರಿನಾ?', en: 'The offer was {offer} rupees. Is {amount} correct?' },
    saved: { kn: 'ಸೇವ್ ಆಯ್ತು. ಇವತ್ತು ಒಟ್ಟು {total} ರೂಪಾಯಿ.', en: "Saved. Today's total is {total} rupees." },
    earnings: { kn: 'ಇವತ್ತು {n} ರೈಡ್, {total} ರೂಪಾಯಿ.', en: 'Today {n} rides, {total} rupees.' },
    homeSet: { kn: 'ಸರಿ, {area} ಕಡೆ ರೈಡ್ ಮಾತ್ರ ಹೇಳ್ತೀನಿ.', en: 'Okay, only rides towards {area}.' },
    homeAsk: { kn: 'ಯಾವ ಏರಿಯಾ? ಬನಶಂಕರಿ, HSR ಲೇಔಟ್, ಇಂದಿರಾನಗರ?', en: 'Which area? Banashankari, HSR Layout or Indiranagar?' },
    homeOff: { kn: 'ಹೋಮ್ ಫಿಲ್ಟರ್ ಆಫ್.', en: 'Home filter off.' },
    notCaught: { kn: 'ಕೇಳಿಸ್ಲಿಲ್ಲ, ಮತ್ತೆ ಹೇಳಿ.', en: "Didn't catch that, please say it again." },
    checkScreen: { kn: 'ಗಾಡಿ ನಿಲ್ಲಿಸಿ ಸ್ಕ್ರೀನ್ ನೋಡಿ.', en: 'Please stop and check the screen.' },
    noisy: { kn: 'ತುಂಬಾ ಶಬ್ದ. ಬಟನ್ ಒತ್ತಿ, ಹತ್ತಿರ ಮಾತಾಡಿ.', en: 'Too noisy. Press the button and speak close to the mic.' },
    conflict: { kn: 'ಅಕ್ಸೆಪ್ಟಾ ಬೇಡ್ವಾ? ಒಂದೇ ಪದ ಹೇಳಿ.', en: 'Accept or no? Just one word.' },
    conflictYesNo: { kn: 'ಸರಿನಾ ಇಲ್ವಾ? ಒಂದೇ ಪದ ಹೇಳಿ.', en: 'Yes or no? Just one word.' },
    help: { kn: 'ಹೀಗೆ ಹೇಳಿ: {list}.', en: 'You can say: {list}.' }
  };

  const HELP = {
    offline: 'online, earnings',
    waiting: 'earnings, going home to Banashankari, home off, offline',
    offer: 'accept, beda, repeat',
    toPickup: 'call customer, tell customer 2 minutes, reached',
    atPickup: 'the 4 digit OTP',
    onRide: 'ride complete, cash 80'
  };

  // Which commands make sense in each step (earlier ones win).
  const ALLOWED = {
    offline: ['online', 'earnings', 'help'],
    waiting: ['offline', 'earnings', 'homeOff', 'home', 'help'],
    askHomeArea: [],                    // handled with findHomeArea
    offer: ['accept', 'reject', 'repeat'],
    undo: ['cancel'],
    toPickup: ['reached', 'tell', 'call', 'earnings', 'repeat', 'help'],
    askMinutes: ['amount'],
    atPickup: ['otp', 'repeat', 'help'],
    otpConfirm: ['yes', 'no'],
    onRide: ['complete', 'earnings', 'help'],
    askFare: ['amount'],
    fareConfirm: ['yes', 'no']
  };

  const RIDE_MODES = ['undo', 'toPickup', 'askMinutes', 'atPickup', 'otpConfirm', 'onRide', 'askFare', 'fareConfirm'];

  // ---------- State ----------
  const S = {
    lang: 'kn',
    mode: 'offline',
    offerIdx: 0,
    offer: null,
    offerExpiresAt: 0,
    queue: [],
    ride: null,
    rides: [],
    homeArea: null,
    pendingOtp: null,
    pendingFare: null,
    callStatus: '',
    question: null,       // the last question asked, repeated after "didn't catch that"
    failStreak: 0,        // failed answers to the current question
    noiseStreak: 0,       // empty or unclear results in a row, across questions
    buttonOnly: false,    // after "too noisy": listen only when the button is pressed
    listening: false,
    listenId: 0,
    speakId: 0,
    rec: null,
    nextOfferAt: 0,
    timers: {}
  };

  // ---------- DOM ----------
  const $ = id => document.getElementById(id);
  const el = {
    statusPill: $('statusPill'), todayTotal: $('todayTotal'), appChips: $('appChips'), homeTag: $('homeTag'),
    cardTitle: $('cardTitle'), cardBody: $('cardBody'), heardText: $('heardText'),
    replyPrimary: $('replyPrimary'), replySecondary: $('replySecondary'), fallback: $('fallback'),
    mic: $('micBtn'), micLabel: $('micLabel'), drawer: $('drawer'), langSelect: $('langSelect'),
    voiceNote: $('voiceNote'), autoOffers: $('autoOffers'), logList: $('logList'),
    typeForm: $('typeForm'), typeInput: $('typeInput'), unsupported: $('unsupported')
  };

  // ---------- Helpers ----------
  const fill = (tpl, p) => tpl.replace(/\{(\w+)\}/g, (_, k) => (p && p[k] !== undefined ? p[k] : ''));
  const total = () => S.rides.reduce((sum, r) => sum + r.paid, 0);
  const clearTimer = name => { if (S.timers[name]) { clearTimeout(S.timers[name]); clearInterval(S.timers[name]); S.timers[name] = null; } };
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  function log(msg) {
    const li = document.createElement('li');
    const t = new Date().toLocaleTimeString('en-IN', { hour12: false });
    li.textContent = `${t}  ${msg}`;
    el.logList.prepend(li);
    console.log('[Saarathi]', msg);
  }

  // ---------- Speech output ----------
  let voices = [];
  function loadVoices() {
    if (!('speechSynthesis' in window)) return;
    voices = window.speechSynthesis.getVoices();
    updateVoiceNote();
  }
  const knVoice = () => voices.find(v => /^kn/i.test(v.lang));
  const enVoice = () => voices.find(v => /^en[-_]IN/i.test(v.lang)) || voices.find(v => /^en/i.test(v.lang));

  function updateVoiceNote() {
    if (useSarvam()) { el.voiceNote.textContent = ENGINE.info; return; }
    el.voiceNote.textContent = (S.lang === 'kn' && voices.length && !knVoice())
      ? 'Browser voices: no Kannada voice on this device, so replies are spoken in Indian English. Add SARVAM_API_KEY to .env for a natural Kannada voice.'
      : (ENGINE.sarvam ? 'Using the browser’s built-in voices.' : 'Browser voices. Add SARVAM_API_KEY to .env for natural Kannada speech.');
  }

  // ---------- Voice engine: Sarvam AI through our server, or the browser's own speech ----------
  const ENGINE = { sarvam: false, useBrowser: false, info: '' };
  const useSarvam = () => ENGINE.sarvam && !ENGINE.useBrowser;

  function speak(textKn, textEn) {
    const id = ++S.speakId;
    if (useSarvam()) return speakSarvam(textKn, textEn, id);
    return speakBrowser(textKn, textEn, id);
  }

  function speakSarvam(textKn, textEn, id) {
    return new Promise(resolve => {
      const text = S.lang === 'kn' ? textKn : textEn;
      let done = false;
      const finish = () => { if (done) return; done = true; if (id === S.speakId) setMicState(); resolve(id); };
      const fallback = err => {
        if (done) return;
        log(`VOICE Sarvam speech failed (${err}); using the browser voice`);
        speakBrowser(textKn, textEn, id).then(() => finish());
      };
      setMicState('speaking');
      fetch('/api/tts', { method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text, lang: S.lang }) })
        .then(r => (r.ok ? r.blob() : Promise.reject(r.status)))
        .then(blob => {
          if (id !== S.speakId) { finish(); return; }
          const url = URL.createObjectURL(blob);
          const audio = new Audio(url);
          S.audio = audio;
          audio.onended = () => { URL.revokeObjectURL(url); finish(); };
          audio.onerror = () => fallback('playback');
          audio.onloadedmetadata = () => {
            if (isFinite(audio.duration)) setTimeout(finish, audio.duration * 1000 + 1500);
          };
          audio.play().catch(e => fallback(e.name || 'play'));
        })
        .catch(fallback);
      setTimeout(finish, 30000);   // never wait forever
    });
  }

  function speakBrowser(textKn, textEn, id) {
    return new Promise(resolve => {
      if (!('speechSynthesis' in window)) { resolve(id); return; }
      const synth = window.speechSynthesis;
      synth.cancel();
      const useKn = S.lang === 'kn' && knVoice();
      const u = new SpeechSynthesisUtterance(useKn ? textKn : textEn);
      u.lang = useKn ? 'kn-IN' : 'en-IN';
      const v = useKn ? knVoice() : enVoice();
      if (v) u.voice = v;
      u.rate = 1;
      let done = false;
      const finish = () => { if (done) return; done = true; if (id === S.speakId) setMicState(); resolve(id); };
      u.onend = finish;
      u.onerror = finish;
      // Some browsers never fire onend; finish after a generous estimate.
      setTimeout(finish, (useKn ? textKn : textEn).length * 90 + 2500);
      setMicState('speaking');
      synth.speak(u);
    });
  }

  function stopSpeaking() {
    S.speakId++;
    if (S.audio) { try { S.audio.pause(); } catch (e) { /* ignore */ } S.audio = null; }
    if ('speechSynthesis' in window) window.speechSynthesis.cancel();
    setMicState();
  }

  // Show and speak a line. opts.listen: listen afterwards (unless in button-only mode).
  async function say(key, params, opts) {
    opts = opts || {};
    const kn = fill(STR[key].kn, params);
    const en = fill(STR[key].en, params);
    el.replyPrimary.textContent = S.lang === 'kn' ? kn : en;
    el.replySecondary.textContent = S.lang === 'kn' ? en : '';
    log(`SAY  ${en}`);
    stopListening();
    if (S.audio) { try { S.audio.pause(); } catch (e) { /* ignore */ } S.audio = null; }
    const id = await speak(kn, en);
    if (id !== S.speakId) return false;            // something newer was said meanwhile
    if (opts.listen && !S.buttonOnly) listen(opts.listenMs || CONFIG.listenMs);
    return true;
  }

  // Ask a question: remember it so it can be repeated after a failed answer.
  function ask(key, params, opts) {
    S.question = { key, params };
    S.failStreak = 0;
    return say(key, params, Object.assign({ listen: true }, opts));
  }

  // ---------- Speech input ----------
  const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  let audioCtx = null;

  function beep() {
    try {
      audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
      const o = audioCtx.createOscillator();
      const g = audioCtx.createGain();
      o.frequency.value = 880;
      g.gain.value = 0.08;
      o.connect(g).connect(audioCtx.destination);
      o.start();
      o.stop(audioCtx.currentTime + 0.12);
    } catch (e) { /* audio not available */ }
  }

  function listen(ms) {
    if (useSarvam()) { listenSarvam(ms); return; }
    if (!Recognition) { el.micLabel.textContent = 'No speech recognition here – type in Settings'; return; }
    stopListening();
    const id = ++S.listenId;
    const rec = new Recognition();
    rec.lang = S.lang === 'kn' ? 'kn-IN' : 'en-IN';
    rec.interimResults = false;
    rec.continuous = false;
    rec.maxAlternatives = 3;
    let gotResult = false;
    let blocked = false;

    rec.onresult = e => {
      if (id !== S.listenId) return;
      gotResult = true;
      const result = e.results[0];
      const alts = [];
      for (let i = 0; i < result.length; i++) alts.push(result[i].transcript);
      finishListening(id);
      handleUtterance(alts, 'voice');
    };
    rec.onerror = e => {
      if (id !== S.listenId) return;
      if (e.error === 'not-allowed' || e.error === 'service-not-allowed') {
        blocked = true;
        el.unsupported.textContent = 'Microphone is blocked. Allow microphone access for this page, or use the typing box in Settings.';
        el.unsupported.hidden = false;
      }
      log(`MIC  ${e.error}`);
    };
    rec.onend = () => {
      if (id !== S.listenId) return;
      finishListening(id);
      if (!gotResult && !blocked) handleUtterance([], 'voice');   // silence
    };

    S.rec = rec;
    S.listening = true;
    setMicState('listening');
    beep();
    try { rec.start(); } catch (e) { log('MIC  could not start: ' + e.message); finishListening(id); return; }
    S.timers.listen = setTimeout(() => { if (id === S.listenId) { try { rec.stop(); } catch (e) { /* ignore */ } } }, ms);
  }

  async function getMicStream() {
    if (S.micStream && S.micStream.active) return S.micStream;
    S.micStream = await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 }
    });
    return S.micStream;
  }

  // Decode the browser's recording and re-encode it as 16 kHz, 16-bit mono WAV.
  async function toWav16k(blob) {
    const ctx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
    const decoded = await ctx.decodeAudioData(await blob.arrayBuffer());
    const rate = 16000;
    const off = new OfflineAudioContext(1, Math.max(1, Math.ceil(decoded.duration * rate)), rate);
    const src = off.createBufferSource();
    src.buffer = decoded;
    src.connect(off.destination);
    src.start();
    const pcm = (await off.startRendering()).getChannelData(0);
    const view = new DataView(new ArrayBuffer(44 + pcm.length * 2));
    const text = (o, str) => { for (let i = 0; i < str.length; i++) view.setUint8(o + i, str.charCodeAt(i)); };
    text(0, 'RIFF'); view.setUint32(4, 36 + pcm.length * 2, true); text(8, 'WAVE');
    text(12, 'fmt '); view.setUint32(16, 16, true); view.setUint16(20, 1, true); view.setUint16(22, 1, true);
    view.setUint32(24, rate, true); view.setUint32(28, rate * 2, true); view.setUint16(32, 2, true); view.setUint16(34, 16, true);
    text(36, 'data'); view.setUint32(40, pcm.length * 2, true);
    for (let i = 0; i < pcm.length; i++) {
      const v = Math.max(-1, Math.min(1, pcm[i]));
      view.setInt16(44 + i * 2, v < 0 ? v * 0x8000 : v * 0x7FFF, true);
    }
    return new Blob([view], { type: 'audio/wav' });
  }

  // Record until the driver stops talking, then send the clip to Sarvam (Saaras) through our server.
  function listenSarvam(ms) {
    stopListening();
    const id = ++S.listenId;
    S.listening = true;
    setMicState('listening');
    beep();
    let aborted = false;
    S.rec = { abort() { aborted = true; } };

    getMicStream().then(stream => {
      if (aborted || id !== S.listenId) return;
      audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
      if (audioCtx.state === 'suspended') audioCtx.resume();
      const source = audioCtx.createMediaStreamSource(stream);
      const analyser = audioCtx.createAnalyser();
      analyser.fftSize = 1024;
      source.connect(analyser);
      const mime = ['audio/webm;codecs=opus', 'audio/webm', 'audio/ogg;codecs=opus', 'audio/mp4']
        .find(t => window.MediaRecorder && MediaRecorder.isTypeSupported(t)) || '';
      const recorder = new MediaRecorder(stream, mime ? { mimeType: mime } : undefined);
      const chunks = [];
      recorder.ondataavailable = e => { if (e.data && e.data.size) chunks.push(e.data); };

      // Simple voice-activity detection: track the background level from quiet moments,
      // stop 0.9 s after speech ends, or after `ms` if nobody speaks.
      const buf = new Float32Array(analyser.fftSize);
      const t0 = performance.now();
      let floor = 0.006, heard = false, lastLoud = 0;
      const stop = () => { clearInterval(tick); if (recorder.state !== 'inactive') recorder.stop(); };
      const tick = setInterval(() => {
        if (aborted || id !== S.listenId) { stop(); return; }
        analyser.getFloatTimeDomainData(buf);
        let sum = 0;
        for (let i = 0; i < buf.length; i++) sum += buf[i] * buf[i];
        const rms = Math.sqrt(sum / buf.length);
        const t = performance.now() - t0;
        const threshold = Math.max(0.018, floor * 3);
        if (rms > threshold) { if (t > 150) { heard = true; lastLoud = t; } }
        else floor = floor * 0.95 + rms * 0.05;   // learn the noise level only while it's quiet
        if (heard && t - lastLoud > 900) stop();
        else if (!heard && t > ms) stop();
        else if (t > ms + 2000) stop();   // never record for long, even in constant noise
      }, 50);

      recorder.onstop = () => {
        source.disconnect();
        if (aborted || id !== S.listenId) return;
        finishListening(id);
        if (!heard || !chunks.length) { handleUtterance([], 'sarvam'); return; }
        const recorded = new Blob(chunks, { type: (recorder.mimeType || 'audio/webm').split(';')[0] });
        el.micLabel.textContent = 'Understanding…';
        // Sarvam works best with 16 kHz mono WAV, so convert the recording before sending it.
        toWav16k(recorded)
          .catch(err => { log(`MIC  WAV conversion failed (${err.name || err}); sending ${recorded.type}`); return recorded; })
          .then(blob => fetch(`/api/stt?lang=${encodeURIComponent(S.lang)}`, {
            method: 'POST', headers: { 'Content-Type': blob.type || 'audio/webm' }, body: blob
          }))
          .then(r => (r.ok ? r.json() : r.json().catch(() => ({})).then(j => Promise.reject(`${r.status} ${j.error || ''}`.trim()))))
          .then(d => {
            setMicState();
            if (id !== S.listenId) return;
            handleUtterance(d.transcript ? [d.transcript] : [], 'sarvam');
          })
          .catch(err => {
            setMicState();
            log(`MIC  Sarvam speech-to-text failed (${err})`);
            if (id === S.listenId) handleUtterance([], 'sarvam');
          });
      };
      S.rec = { abort() { aborted = true; stop(); } };
      recorder.start(100);
      S.timers.listen = setTimeout(stop, ms + 2500);
    }).catch(err => {
      log(`MIC  ${err.name || err}`);
      el.unsupported.textContent = 'Microphone is blocked. Allow microphone access for this page, or use the typing box in Settings.';
      el.unsupported.hidden = false;
      finishListening(id);
    });
  }

  function finishListening(id) {
    if (id !== S.listenId) return;
    clearTimer('listen');
    S.listening = false;
    S.rec = null;
    setMicState();
  }

  // Stop listening without treating it as silence.
  function stopListening() {
    S.listenId++;
    clearTimer('listen');
    if (S.rec) { try { S.rec.abort(); } catch (e) { /* ignore */ } }
    S.rec = null;
    S.listening = false;
    setMicState();
  }

  function setMicState(state) {
    el.mic.classList.toggle('listening', state === 'listening' || (!state && S.listening));
    el.mic.classList.toggle('speaking', state === 'speaking');
    el.mic.classList.toggle('button-only', S.buttonOnly);
    if (state === 'listening' || (!state && S.listening)) el.micLabel.textContent = 'Listening…';
    else if (state === 'speaking') el.micLabel.textContent = 'Speaking. Press to interrupt';
    else el.micLabel.textContent = S.buttonOnly ? 'Too noisy: press the mic and speak close' : 'Tap or press Space to talk';
  }

  function onMicPress() {
    if (S.listening) { stopListening(); return; }
    stopSpeaking();
    listen(CONFIG.listenMs);
  }

  // ---------- Understanding what was said ----------
  function handleUtterance(alts, source) {
    const clean = (alts || []).filter(a => a && a.trim());
    el.heardText.textContent = clean.length ? clean[0] : 'nothing heard';
    log(`HEAR [${source}] ${clean.length ? clean.join(' | ') : '(silence)'}  · step: ${S.mode}`);

    // After "accept", silence is normal: the ride simply goes ahead.
    if (S.mode === 'undo') {
      const r = NLU.interpret(clean, ALLOWED.undo);
      if (r.intent === 'cancel') { succeed(); undoAccept(); }
      return;
    }

    if (S.mode === 'askHomeArea') {
      const area = clean.map(NLU.findHomeArea).find(Boolean);
      if (area) { succeed(); setHome(area); } else fail(!clean.length);
      return;
    }

    const r = NLU.interpret(clean, ALLOWED[S.mode] || []);
    if (r.intent === 'conflict') {
      S.noiseStreak = 0;
      ask(['otpConfirm', 'fareConfirm'].includes(S.mode) ? 'conflictYesNo' : 'conflict');
      return;
    }
    if (!r.intent) { fail(!!r.empty); return; }
    succeed();
    log(`CMD  ${r.intent}${r.fuzzy ? ' (close match)' : ''}`);
    dispatch(r);
  }

  function succeed() {
    S.failStreak = 0;
    S.noiseStreak = 0;
    if (S.buttonOnly) { S.buttonOnly = false; setMicState(); }
    hideFallback();
  }

  async function fail(empty) {
    S.failStreak++;
    S.noiseStreak++;
    log(`MISS ${empty ? 'silence' : 'no matching command'} (try ${S.failStreak}, unclear in a row ${S.noiseStreak})`);
    if (S.mode === 'offer' && Date.now() >= S.offerExpiresAt) return;

    if (S.noiseStreak >= 3) {
      S.buttonOnly = true;
      setMicState();
      showFallback();
      await say('noisy');
      return;
    }
    if (S.failStreak >= 2) {
      showFallback();
      await say('checkScreen');
      return;
    }
    const ok = await say('notCaught');
    if (!ok) return;
    if (S.question) {
      const fs = S.failStreak;
      await say(S.question.key, S.question.params, { listen: true });
      S.failStreak = fs;
    } else {
      listen(CONFIG.listenMs);
    }
  }

  // ---------- What each command does ----------
  function dispatch(r) {
    const m = S.mode;
    const it = r.intent;

    if (it === 'help') { say('help', { list: HELP[helpKey()] }); return; }
    if (it === 'earnings') { say('earnings', { n: S.rides.length, total: total() }); return; }

    if (m === 'offline' && it === 'online') { goOnline(); return; }

    if (m === 'waiting') {
      if (it === 'offline') { goOffline(); return; }
      if (it === 'homeOff') { S.homeArea = null; render(); say('homeOff'); return; }
      if (it === 'home') {
        const area = NLU.findHomeArea(r.text);
        if (area) setHome(area); else { S.mode = 'askHomeArea'; render(); ask('homeAsk'); }
        return;
      }
    }

    if (m === 'offer') {
      if (it === 'accept') { acceptOffer(); return; }
      if (it === 'reject') { rejectOffer(); return; }
      if (it === 'repeat') { say('offer', S.offer, { listen: true }); return; }
    }

    if (m === 'toPickup') {
      if (it === 'reached') { S.mode = 'atPickup'; render(); ask('reached', null, { listenMs: 8000 }); return; }
      if (it === 'call') { callCustomer(); return; }
      if (it === 'tell') {
        const n = NLU.extractNumber(r.text);
        if (n >= 1 && n <= 30) tellCustomer(n);
        else { S.mode = 'askMinutes'; render(); ask('askMinutes'); }
        return;
      }
      if (it === 'repeat') { say('goPickup', S.ride); return; }
    }

    if (m === 'askMinutes' && it === 'amount') {
      if (r.amount >= 1 && r.amount <= 30) { S.mode = 'toPickup'; render(); tellCustomer(r.amount); }
      else fail(false);
      return;
    }

    if (m === 'atPickup') {
      if (it === 'repeat') { ask('reached', null, { listenMs: 8000 }); return; }
      if (it === 'otp') {
        if (r.digits.length !== 4) { S.failStreak++; say('otpNeed4', null, { listen: true, listenMs: 8000 }); return; }
        S.pendingOtp = r.digits;
        S.mode = 'otpConfirm';
        render();
        ask('otpReadback', { d: r.digits.split('').join(' ') });
        return;
      }
    }

    if (m === 'otpConfirm') {
      if (it === 'yes') {
        if (S.pendingOtp === S.ride.otp) { S.mode = 'onRide'; render(); say('rideStarted', S.ride); }
        else { S.mode = 'atPickup'; render(); ask('otpWrong', null, { listenMs: 8000 }); }
      } else {
        S.mode = 'atPickup'; render(); ask('otpAgain', null, { listenMs: 8000 });
      }
      return;
    }

    if (m === 'onRide' && it === 'complete') {
      S.pendingFare = { amount: NLU.extractNumber(r.text), method: NLU.paymentMethod(r.text) };
      nextFareStep();
      return;
    }

    if (m === 'askFare' && it === 'amount') {
      if (r.amount !== null && r.amount !== undefined) S.pendingFare.amount = r.amount;
      if (r.method) S.pendingFare.method = r.method;
      nextFareStep();
      return;
    }

    if (m === 'fareConfirm') {
      if (it === 'yes') saveRide();
      else { S.pendingFare = { amount: null, method: null }; S.mode = 'askFare'; render(); ask('askFare'); }
      return;
    }

    fail(false);
  }

  function helpKey() {
    if (['toPickup', 'askMinutes'].includes(S.mode)) return 'toPickup';
    if (['atPickup', 'otpConfirm'].includes(S.mode)) return 'atPickup';
    if (['onRide', 'askFare', 'fareConfirm'].includes(S.mode)) return 'onRide';
    if (S.mode === 'askHomeArea') return 'waiting';
    return S.mode in HELP ? S.mode : 'waiting';
  }

  // ---------- Steps ----------
  function goOnline() {
    S.mode = 'waiting';
    S.nextOfferAt = Date.now() + 6000;   // first offer comes quickly in the demo
    render();
    say('online');
  }

  function goOffline() {
    S.mode = 'offline';
    S.queue = [];
    S.offer = null;
    clearTimer('countdown');
    render();
    say('offline');
  }

  function setHome(area) {
    S.homeArea = area;
    S.mode = 'waiting';
    render();
    say('homeSet', { area });
  }

  function pickNextOffer() {
    for (let i = 0; i < OFFERS.length; i++) {
      const o = OFFERS[S.offerIdx % OFFERS.length];
      S.offerIdx++;
      if (S.homeArea && !NLU.HOME_AREAS[S.homeArea].towards.includes(o.to)) {
        log(`SKIP ${o.app} ${o.from} → ${o.to}: not towards ${S.homeArea}`);
        continue;
      }
      return Object.assign({}, o, { arrivedAt: Date.now() });
    }
    return null;
  }

  function newOffer() {
    if (S.mode === 'offline') { log('OFFER ignored: driver is offline'); return; }
    const o = pickNextOffer();
    if (!o) return;
    if (RIDE_MODES.includes(S.mode)) {
      log(`OFFER ${o.app} ${o.from} → ${o.to}: auto-skipped, driver is on a ride`);
      return;
    }
    if (S.mode !== 'waiting') {
      if (S.queue.length < 3) { S.queue.push(o); log(`OFFER ${o.app} queued (${S.queue.length} waiting)`); }
      return;
    }
    presentOffer(o);
  }

  function presentOffer(o) {
    stopListening();
    S.offer = o;
    S.mode = 'offer';
    S.offerExpiresAt = Date.now() + CONFIG.offerMs;
    log(`OFFER ${o.app} ${o.from} → ${o.to} ₹${o.fare}`);
    clearTimer('countdown');
    S.timers.countdown = setInterval(() => {
      updateRing();
      if (Date.now() >= S.offerExpiresAt) offerExpired();
    }, 100);
    render();
    ask('offer', o);
  }

  function nextFromQueue() {
    while (S.queue.length) {
      const o = S.queue.shift();
      if (Date.now() - o.arrivedAt <= CONFIG.queuedValidMs) { presentOffer(o); return; }
      log(`OFFER ${o.app} dropped from queue: too old`);
    }
    S.nextOfferAt = Date.now() + CONFIG.offerEveryMs;
  }

  function offerExpired() {
    if (S.mode !== 'offer') return;
    clearTimer('countdown');
    stopListening();
    S.offer = null;
    S.mode = 'waiting';
    render();
    say('missed').then(() => { if (S.mode === 'waiting') nextFromQueue(); });
  }

  function acceptOffer() {
    clearTimer('countdown');
    S.ride = S.offer;
    S.offer = null;
    S.mode = 'undo';
    S.callStatus = '';
    render();
    say('accepted').then(ok => {
      if (!ok || S.mode !== 'undo') return;
      listen(CONFIG.undoMs);
      S.timers.undo = setTimeout(finishAccept, CONFIG.undoMs + 300);
    });
  }

  function finishAccept() {
    if (S.mode !== 'undo') return;
    stopListening();
    S.mode = 'toPickup';
    log(`RIDE accepted on ${S.ride.app}; other apps paused`);
    render();
    say('goPickup', S.ride);
  }

  function undoAccept() {
    clearTimer('undo');
    log(`RIDE ${S.ride.app} cancelled within undo window`);
    S.ride = null;
    S.mode = 'waiting';
    render();
    say('undone').then(() => { if (S.mode === 'waiting') nextFromQueue(); });
  }

  function rejectOffer() {
    clearTimer('countdown');
    S.offer = null;
    S.mode = 'waiting';
    render();
    say('rejected').then(() => { if (S.mode === 'waiting') nextFromQueue(); });
  }

  function callCustomer() {
    S.callStatus = `Calling ${S.ride.name}… (simulated)`;
    render();
    say('calling', S.ride);
    clearTimer('call');
    S.timers.call = setTimeout(() => {
      S.callStatus = `Connected to ${S.ride.name} (simulated)`;
      render();
      S.timers.call = setTimeout(() => { S.callStatus = 'Call ended'; render(); }, 5000);
    }, 3000);
  }

  function tellCustomer(n) {
    S.callStatus = `Message sent to ${S.ride.name}: “Arriving in ${n} min” (simulated)`;
    render();
    say('told', { name: S.ride.name, n });
  }

  function nextFareStep() {
    const f = S.pendingFare;
    if (f.amount === null || f.amount === undefined || !f.method) {
      S.mode = 'askFare';
      render();
      ask('askFare');
      return;
    }
    S.mode = 'fareConfirm';
    render();
    const off = Math.abs(f.amount - S.ride.fare) > CONFIG.fareTolerance * S.ride.fare;
    if (off) ask('fareMismatch', { offer: S.ride.fare, amount: f.amount });
    else ask('fareReadback', { method: methodWord(f.method), amount: f.amount });
  }

  const methodWord = m => (m === 'Cash' ? (S.lang === 'kn' ? 'ಕ್ಯಾಶ್' : 'Cash') : 'UPI');

  function saveRide() {
    S.rides.push(Object.assign({}, S.ride, { paid: S.pendingFare.amount, method: S.pendingFare.method }));
    log(`RIDE saved: ${S.pendingFare.method} ₹${S.pendingFare.amount}`);
    S.ride = null;
    S.pendingFare = null;
    S.pendingOtp = null;
    S.callStatus = '';
    S.mode = 'waiting';
    S.nextOfferAt = Date.now() + CONFIG.offerEveryMs;
    render();
    say('saved', { total: total() });
  }

  // ---------- Fallback buttons (only after voice fails twice) ----------
  function showFallback() {
    const m = S.mode;
    let html = '';
    const b = (label, utter, cls) => `<button data-utter="${esc(utter)}" class="${cls || ''}">${esc(label)}</button>`;
    if (m === 'offer') html = b('Accept', 'accept', 'primary') + b('Skip', 'beda', 'danger');
    else if (m === 'otpConfirm' || m === 'fareConfirm') html = b('Yes', 'yes', 'primary') + b('No', 'no', 'danger');
    else if (m === 'toPickup') html = b('Call customer', 'call customer') + b('Reached', 'reached', 'primary');
    else if (m === 'onRide') html = b('Ride complete', 'ride complete', 'primary') + b('Earnings', 'earnings');
    else if (m === 'waiting') html = b('Earnings', 'earnings') + b('Go off duty', 'offline');
    else if (m === 'offline') html = b('Go on duty', 'online', 'primary');
    else if (m === 'askHomeArea') html = Object.keys(NLU.HOME_AREAS).map(a => b(a, a)).join('');
    else if (m === 'atPickup' || m === 'askMinutes' || m === 'askFare') {
      const ph = m === 'atPickup' ? '4-digit OTP' : m === 'askFare' ? 'Fare in ₹' : 'Minutes';
      html = `<input id="fbNumber" inputmode="numeric" aria-label="${ph}" placeholder="${ph}">`;
      html += m === 'askFare'
        ? `<button data-number="cash" class="primary">Cash</button><button data-number="upi">UPI</button>`
        : `<button data-number="" class="primary" style="grid-column: 1 / -1">Done</button>`;
    }
    if (html) html = '<p>Stop safely, then tap.</p>' + html;
    el.fallback.innerHTML = html;
    el.fallback.hidden = !html;
    log('SCREEN fallback buttons shown');
  }

  function hideFallback() { el.fallback.hidden = true; el.fallback.innerHTML = ''; }

  el.fallback.addEventListener('click', e => {
    const btn = e.target.closest('button');
    if (!btn) return;
    stopSpeaking();
    stopListening();
    if (btn.dataset.utter !== undefined) { handleUtterance([btn.dataset.utter], 'button'); return; }
    const input = document.getElementById('fbNumber');
    const val = input ? input.value.trim() : '';
    if (!val) return;
    handleUtterance([`${btn.dataset.number} ${val}`.trim()], 'button');
  });

  // ---------- Rendering ----------
  const RING = 289;   // circumference of the mic's countdown ring

  // The mic ring and the bar in the sheet both count down the time left to answer an offer.
  function updateRing() {
    const ring = document.getElementById('micRing');
    const bar = document.getElementById('offerTimer');
    const secs = document.getElementById('offerSecs');
    if (S.mode !== 'offer') { if (ring) ring.setAttribute('stroke-dashoffset', String(RING)); return; }
    const left = Math.max(0, S.offerExpiresAt - Date.now());
    const frac = left / CONFIG.offerMs;
    if (ring) ring.setAttribute('stroke-dashoffset', String(RING * (1 - frac)));
    if (bar) bar.style.transform = `scaleX(${frac})`;
    if (secs) secs.textContent = `${Math.ceil(left / 1000)} s to answer`;
  }

  const q = s => `<q>${esc(s)}</q>`;
  const initial = name => esc(String(name || '?').charAt(0).toUpperCase());

  function tripBlock(o) {
    return `<div class="trip">
        <div class="stop">${esc(o.from)}</div><div class="stop-gap"></div><div class="stop to">${esc(o.to)}</div>
        <p class="facts">${o.m} m to pickup, ${o.km} km trip</p>
      </div>`;
  }

  function render() {
    S.question = null;          // a new step starts; ask() sets the new question after this
    const m = S.mode;
    if (S.lastMode !== m) hideFallback();   // big buttons belong to the step they were shown for
    S.lastMode = m;
    const online = m !== 'offline';
    el.statusPill.textContent = online ? 'On duty' : 'Off duty';
    el.statusPill.className = 'duty ' + (online ? 'duty-on' : 'duty-off');
    el.todayTotal.textContent = '₹' + total();
    el.homeTag.hidden = !S.homeArea;
    el.homeTag.textContent = S.homeArea ? `Only rides towards ${S.homeArea}. Say “home off” to see all.` : '';

    el.appChips.innerHTML = APPS.map(app => {
      // Visible words stay short so three chips fit; the hidden word keeps the state for screen readers.
      let cls = 'chip', shown = '', hidden = 'off';
      if (online) {
        if (S.ride && RIDE_MODES.includes(m)) {
          if (S.ride.app === app) { cls += ' busy'; shown = ' on ride'; hidden = ''; } else { cls += ' paused'; hidden = 'Paused'; }
        } else { cls += ' active'; hidden = 'active'; }
      }
      return `<span class="${cls}"><i></i>${esc(app)}${shown}${hidden ? ` <span class="sr">${hidden}</span>` : ''}</span>`;
    }).join('');

    const o = S.offer, r = S.ride;
    let title = '', body = '';
    switch (m) {
      case 'offline':
        title = '<b>You’re off duty</b>';
        body = `<p class="hint">Ride offers from Namma Yatri, Rapido and Uber will be read out to you. Answer with one word, no tapping.</p>
          <button class="offduty-btn" data-utter="online">Go on duty</button>
          <p class="hint">Or press the mic and say ${q('online')}.</p>`;
        break;
      case 'waiting':
      case 'askHomeArea':
        title = '<b>Looking for rides</b>' + (S.queue.length ? `<span>${S.queue.length} waiting</span>` : '');
        body = m === 'askHomeArea'
          ? `<p class="headline">Which area?</p><p class="hint">Say ${q('Banashankari')}, ${q('HSR Layout')} or ${q('Indiranagar')}.</p>`
          : `<p class="hint">You’ll hear the next offer. You can also say ${q('earnings')}, ${q('going home to Banashankari')} or ${q('offline')}.</p>`;
        break;
      case 'offer':
        title = `<b>${esc(o.app)}</b><span id="offerSecs"></span>`;
        body = `<div class="offer-row">
            <div class="meter"><small>Fare</small><strong>₹${o.fare}</strong></div>
            ${tripBlock(o)}
          </div>
          <div class="timer"><span id="offerTimer"></span></div>
          <p class="hint">Say ${q('accept')} or ${q('beda')}. <span class="kn-line">ಅಕ್ಸೆಪ್ಟಾ, ಬೇಡ್ವಾ?</span></p>`;
        break;
      case 'undo':
        title = `<b>${esc(r.app)}</b>`;
        body = `<div class="banner-ok"><p class="headline">Ride accepted</p><p>Say “cancel” in the next 3 seconds if that was a mistake.</p></div>
          <div class="offer-row"><div class="meter"><small>Fare</small><strong>₹${r.fare}</strong></div>${tripBlock(r)}</div>`;
        break;
      case 'toPickup':
      case 'askMinutes':
        title = `<b>Going to pickup</b><span>${esc(r.app)}</span>`;
        body = `<div class="person"><div class="avatar">${initial(r.name)}</div>
            <div><p class="headline">${esc(r.name)}</p><p class="facts">Waiting at ${esc(r.from)}, ${r.m} m away</p></div></div>
          ${S.callStatus ? `<p class="status-line">${esc(S.callStatus)}</p>` : ''}
          <p class="hint">${m === 'askMinutes' ? 'Say how many minutes.' : `Say ${q('call customer')}, ${q('tell customer 2 minutes')} or ${q('reached')}.`}</p>`;
        break;
      case 'atPickup':
      case 'otpConfirm': {
        const d = (m === 'otpConfirm' ? S.pendingOtp : '').padEnd(4, ' ').split('').slice(0, 4);
        title = `<b>At pickup</b><span>${esc(r.name)}</span>`;
        body = `<div class="otp">${d.map(c => `<span class="${c.trim() ? 'filled' : ''}">${esc(c.trim())}</span>`).join('')}</div>
          <p class="hint">${m === 'otpConfirm' ? `Is that right? Say ${q('howdu')} or ${q('illa')}.` : 'Ask the customer for the OTP and say it in any language.'}</p>`;
        break;
      }
      case 'onRide':
      case 'askFare':
      case 'fareConfirm': {
        const f = S.pendingFare;
        const amount = f && f.amount != null ? f.amount : r.fare;
        title = `<b>On ride</b><span>${esc(r.app)}</span>`;
        body = `<div class="stop to">${esc(r.to)}</div>
          <div class="pay"><strong>₹${amount}</strong>${f && f.method ? `<em>${esc(f.method)}</em>` : ''}</div>
          <p class="hint">${m === 'fareConfirm' ? `Correct? Say ${q('haan')} or ${q('illa')}.`
            : m === 'askFare' ? `How much, and cash or UPI? For example ${q('cash 80')}.`
            : `At the drop, say ${q('ride complete, cash 80')}.`}</p>`;
        break;
      }
    }
    el.cardTitle.innerHTML = title;
    el.cardBody.innerHTML = body;
    updateRing();
    if (window.SaarathiMap) SaarathiMap.show({ mode: m, offer: o, ride: r });
  }

  // ---------- Events ----------
  el.mic.addEventListener('click', onMicPress);
  $('cardBody').addEventListener('click', e => {
    const btn = e.target.closest('button[data-utter]');
    if (!btn) return;
    stopSpeaking();
    stopListening();
    handleUtterance([btn.dataset.utter], 'button');
  });
  document.addEventListener('keydown', e => {
    if (e.code !== 'Space' || e.repeat) return;
    const tag = (e.target.tagName || '').toLowerCase();
    if (['input', 'select', 'textarea', 'button'].includes(tag)) return;
    e.preventDefault();
    onMicPress();
  });

  $('settingsBtn').addEventListener('click', () => { el.drawer.hidden = false; });
  $('closeDrawer').addEventListener('click', () => { el.drawer.hidden = true; });
  el.langSelect.addEventListener('change', () => { S.lang = el.langSelect.value; updateVoiceNote(); log(`LANG ${S.lang}`); });
  $('engineSelect').addEventListener('change', e => {
    ENGINE.useBrowser = e.target.value === 'browser';
    log(`VOICE engine: ${useSarvam() ? 'Sarvam' : 'browser'}`);
    updateVoiceNote();
  });
  $('simulateBtn').addEventListener('click', () => { newOffer(); });
  el.typeForm.addEventListener('submit', e => {
    e.preventDefault();
    const v = el.typeInput.value.trim();
    if (!v) return;
    el.typeInput.value = '';
    stopSpeaking();
    stopListening();
    handleUtterance([v], 'typed');
  });

  // New simulated offers while waiting.
  setInterval(() => {
    if (S.mode === 'waiting' && el.autoOffers.checked && Date.now() >= S.nextOfferAt) {
      S.nextOfferAt = Date.now() + CONFIG.offerEveryMs;
      newOffer();
    }
  }, 1000);

  // ---------- Start ----------
  if (!Recognition) el.unsupported.hidden = false;
  if ('speechSynthesis' in window) {
    loadVoices();
    window.speechSynthesis.onvoiceschanged = loadVoices;
  }
  if (window.SaarathiMap) SaarathiMap.init(document.getElementById('map'));
  render();
  fetch('/api/config').then(r => (r.ok ? r.json() : null)).then(c => {
    if (c && c.sarvam) {
      ENGINE.sarvam = true;
      ENGINE.info = `Sarvam AI voices: ${c.sttModel} speech-to-text, ${c.ttsModel} voice “${c.speaker}”.`;
      $('engineSelect').disabled = false;
      $('engineSelect').value = 'sarvam';
      el.unsupported.hidden = true;   // Sarvam does not need the browser's recogniser
      log(`VOICE ${ENGINE.info}`);
    } else {
      log('VOICE browser built-in speech (no Sarvam key on the server)');
    }
    updateVoiceNote();
  }).catch(() => { log('VOICE browser built-in speech (no server)'); updateVoiceNote(); });
  log('Saarathi ready. Press the mic (or Space) and say “online”.');

  // Exposed for automated tests in the browser console.
  window.Saarathi = { state: S, handleUtterance, newOffer, CONFIG };
})();
