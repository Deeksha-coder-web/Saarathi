/*
 * Saarathi language understanding.
 * Turns what the speech recogniser heard (up to 3 alternatives) into a command.
 * Works across Kannada, Hindi and English, in Latin, Kannada or Devanagari script.
 * Pure functions only, so it runs in the browser and in Node tests.
 */
(function (root) {
  'use strict';

  // Words and phrases for each command. Matching ignores case and punctuation.
  const VOCAB = {
    accept: ['accept', 'except', 'aksept', 'acceptu', 'accepted', 'ok', 'okay', 'haan', 'han',
      'sari', 'ಸರಿ', 'ಅಕ್ಸೆಪ್ಟ್', 'ಅಕ್ಸೆಪ್ಟ', 'ಓಕೆ', 'ಹಾಂ', 'ಹೂಂ', 'hoon', 'हाँ', 'हां', 'ठीक है', 'theek hai', 'एक्सेप्ट'],
    reject: ['beda', 'bedaa', 'bheda', 'veda', 'bayda', 'beku illa', 'ಬೇಡ', 'ಬೇಡಾ', 'no', 'ನೋ', 'ನಹೀ', 'ನಹಿ', 'nahi', 'nahin', 'नहीं', 'skip', 'ಸ್ಕಿಪ್', 'reject'],
    repeat: ['repeat', 'ರಿಪೀಟ್', 'again', 'matte', 'ಮತ್ತೆ', 'phir se', 'फिर से'],
    cancel: ['cancel', 'cancal', 'undo', 'ಕ್ಯಾನ್ಸಲ್', 'illa', 'ಇಲ್ಲ'],
    yes: ['haan', 'han', 'howdu', 'houdu', 'ಹೌದು', 'sari', 'ಸರಿ', 'ಹಾಂ', 'ಹೂಂ', 'hoon', 'yes', 'ಯೆಸ್', 'correct', 'ಕರೆಕ್ಟ್', 'ok', 'okay',
      'हाँ', 'हां', 'ಓಕೆ'],
    no: ['no', 'illa', 'ಇಲ್ಲ', 'nahi', 'nahin', 'नहीं', 'wrong', 'tappu', 'ತಪ್ಪು', 'beda', 'ಬೇಡ'],
    reached: ['reached', 'reach', 'ರೀಚ್ಡ್', 'ರೀಚ್', 'bandhe', 'bande', 'ಬಂದೆ', 'ಬಂದ್ಬಿಟ್ಟೆ', 'pahunch gaya', 'pahunch', 'पहुँच', 'पहुंच'],
    call: ['call', 'phone maadi', 'phone', 'ಫೋನ್', 'ಕಾಲ್', 'ಕಾಲ್ ಮಾಡಿ'],
    tell: ['tell', 'ಟೆಲ್', 'message', 'ಮೆಸೇಜ್', 'bolo', 'heli'],
    complete: ['ride complete', 'complete', 'completed', 'ಕಂಪ್ಲೀಟ್', 'drop aaytu', 'drop', 'done', 'ಡ್ರಾಪ್', 'ho gaya'],
    earnings: ['earnings', 'earning', 'ಅರ್ನಿಂಗ್ಸ್', 'ಅರ್ನಿಂಗ್', 'eshtu aaytu', 'kitna hua', 'ಎಷ್ಟು ಆಯ್ತು', 'collection', 'ಕಲೆಕ್ಷನ್'],
    online: ['online', 'ಆನ್‌ಲೈನ್', 'ಆನ್ಲೈನ್', 'shuru', 'start'],
    offline: ['offline', 'ಆಫ್‌ಲೈನ್', 'ಆಫ್ಲೈನ್', 'break'],
    homeOff: ['home off', 'home filter off', 'ಹೋಮ್ ಆಫ್'],
    home: ['going home', 'go home', 'home', 'ಹೋಮ್', 'mane ge', 'mane', 'ಮನೆ', 'ಮನೆಗೆ', 'ghar'],
    help: ['help', 'ಹೆಲ್ಪ್', 'sahaya', 'ಸಹಾಯ'],
    cash: ['cash', 'ಕ್ಯಾಶ್', 'nagadu', 'नकद'],
    upi: ['upi', 'u p i', 'ಯುಪಿಐ', 'gpay', 'phonepe', 'paytm']
  };

  // Areas the "going home" filter understands, and which drop points count as "on the way".
  const HOME_AREAS = {
    'Banashankari': { names: ['banashankari', 'ಬನಶಂಕರಿ'], towards: ['Banashankari', 'Jayanagar', 'Basavanagudi'] },
    'HSR Layout': { names: ['hsr layout', 'hsr', 'ಎಚ್ಎಸ್ಆರ್'], towards: ['HSR Layout', 'BTM', 'Koramangala'] },
    'Indiranagar': { names: ['indiranagar', 'indira nagar', 'ಇಂದಿರಾನಗರ'], towards: ['Indiranagar', 'MG Road'] }
  };

  const DIGIT_WORDS = {
    // English
    zero: 0, oh: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9,
    // Kannada, Latin script
    sonne: 0, ondu: 1, eradu: 2, mooru: 3, muru: 3, naalku: 4, nalku: 4, aidu: 5, aaru: 6, aru: 6,
    elu: 7, eelu: 7, entu: 8, yentu: 8, ombattu: 9,
    // Kannada script
    'ಸೊನ್ನೆ': 0, 'ಒಂದು': 1, 'ಎರಡು': 2, 'ಮೂರು': 3, 'ನಾಲ್ಕು': 4, 'ಐದು': 5, 'ಆರು': 6, 'ಏಳು': 7,
    'ಎಂಟು': 8, 'ಒಂಬತ್ತು': 9,
    // Hindi, Latin and Devanagari script
    shunya: 0, ek: 1, do: 2, teen: 3, char: 4, chaar: 4, paanch: 5, panch: 5, chhe: 6, che: 6,
    saat: 7, aath: 8, nau: 9,
    'शून्य': 0, 'एक': 1, 'दो': 2, 'तीन': 3, 'चार': 4, 'पाँच': 5, 'पांच': 5, 'छह': 6, 'छः': 6,
    'सात': 7, 'आठ': 8, 'नौ': 9
  };

  const ENGLISH_TEENS = { ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15,
    sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19 };
  const ENGLISH_TENS = { twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70,
    eighty: 80, ninety: 90 };

  // Convert Kannada (೦-೯) and Devanagari (०-९) digits to 0-9.
  function asciiDigits(text) {
    return text
      .replace(/[೦-೯]/g, d => String(d.charCodeAt(0) - 0x0CE6))
      .replace(/[०-९]/g, d => String(d.charCodeAt(0) - 0x0966));
  }

  function normalize(text) {
    return asciiDigits(String(text || ''))
      .toLowerCase()
      .replace(/‌|‍/g, '')              // zero-width joiners used in Kannada words
      .replace(/(\d),(\d)/g, '$1$2')               // 1,200 -> 1200
      .replace(/[^\p{L}\p{M}\p{N}\s]/gu, ' ')       // drop punctuation, keep letters/marks/digits
      .replace(/\s+/g, ' ')
      .trim();
  }

  function tokens(text) {
    const n = normalize(text);
    return n ? n.split(' ') : [];
  }

  function levenshtein(a, b) {
    if (a === b) return 0;
    const dp = Array.from({ length: a.length + 1 }, (_, i) => [i]);
    for (let j = 1; j <= b.length; j++) dp[0][j] = j;
    for (let i = 1; i <= a.length; i++) {
      for (let j = 1; j <= b.length; j++) {
        dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1,
          dp[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      }
    }
    return dp[a.length][b.length];
  }

  const isLatin = s => /^[a-z]+$/.test(s);

  // Every single-word command term, so fuzzy matching never turns one real command into another.
  const KNOWN_WORDS = new Set();
  Object.values(VOCAB).forEach(list => list.forEach(term => {
    const t = normalize(term);
    if (t && !t.includes(' ')) KNOWN_WORDS.add(t);
  }));

  // Does one vocabulary entry appear in the text?
  function containsTerm(normText, toks, term, fuzzy) {
    const t = normalize(term);
    if (!t) return false;
    if (t.includes(' ')) {
      return (' ' + normText + ' ').includes(' ' + t + ' ');
    }
    for (const tok of toks) {
      if (tok === t) return true;
      if (!fuzzy || KNOWN_WORDS.has(tok)) continue;  // a real command word is never "fixed" into another
      // Fuzzy match for Latin words of 5+ letters: allow up to 2 edits ("cancal", "acceptu").
      if (isLatin(t) && isLatin(tok) && t.length >= 5 && tok.length >= 4 &&
          levenshtein(tok, t) <= 2) return true;
    }
    return false;
  }

  function hasIntent(text, intent, fuzzy) {
    const normText = normalize(text);
    const toks = normText ? normText.split(' ') : [];
    return (VOCAB[intent] || []).some(term => containsTerm(normText, toks, term, !!fuzzy));
  }

  // Convert number words to digits, token by token. "naalku elu eradu ombattu" -> "4 7 2 9".
  function wordsToDigits(text) {
    return tokens(text).map(tok => {
      if (Object.prototype.hasOwnProperty.call(DIGIT_WORDS, tok)) return String(DIGIT_WORDS[tok]);
      return tok;
    }).join(' ');
  }

  // All single digits spoken in order, for OTPs. Returns a string like "4729".
  function extractDigits(text) {
    return wordsToDigits(text).replace(/[^0-9]/g, '');
  }

  // Small English words-to-number parser for fares: "one hundred twenty" -> 120.
  function englishAmount(toks) {
    let total = 0, current = 0, seen = false;
    for (const tok of toks) {
      if (tok === 'and') continue;
      if (DIGIT_WORDS[tok] !== undefined && /^[a-z]+$/.test(tok) &&
          ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine'].includes(tok)) {
        current += DIGIT_WORDS[tok]; seen = true;
      } else if (ENGLISH_TEENS[tok] !== undefined) { current += ENGLISH_TEENS[tok]; seen = true; }
      else if (ENGLISH_TENS[tok] !== undefined) { current += ENGLISH_TENS[tok]; seen = true; }
      else if (tok === 'hundred') { current = (current || 1) * 100; seen = true; }
      else if (tok === 'thousand') { total += (current || 1) * 1000; current = 0; seen = true; }
    }
    return seen ? total + current : null;
  }

  // First whole number in the text (a fare or a number of minutes).
  function extractNumber(text) {
    const n = normalize(text);
    const m = n.match(/\d+/);
    if (m) return parseInt(m[0], 10);
    const eng = englishAmount(n.split(' '));
    if (eng !== null) return eng;
    const d = extractDigits(text);
    return d ? parseInt(d, 10) : null;
  }

  function findHomeArea(text) {
    const normText = normalize(text);
    const toks = normText.split(' ');
    for (const [area, info] of Object.entries(HOME_AREAS)) {
      if (info.names.some(name => containsTerm(normText, toks, name, true))) return area;
    }
    return null;
  }

  function paymentMethod(text) {
    if (hasIntent(text, 'upi')) return 'UPI';
    if (hasIntent(text, 'cash')) return 'Cash';
    return null;
  }

  /*
   * Work out what the driver meant, given the commands that make sense right now.
   * alternatives: array of transcripts from the recogniser (best first).
   * allowed: array of intents valid in the current step, in priority order.
   * Returns { intent, text } or { intent: 'conflict' } or { intent: null }.
   */
  function interpret(alternatives, allowed) {
    const alts = (alternatives || []).map(a => String(a || '')).filter(a => normalize(a));
    if (!alts.length) return { intent: null, text: '', empty: true };

    for (const text of alts) {
      // Mixed signals like "ok beda": ask again instead of guessing.
      if (allowed.includes('accept') && allowed.includes('reject') &&
          hasIntent(text, 'accept') && hasIntent(text, 'reject')) {
        return { intent: 'conflict', text };
      }
      if (allowed.includes('yes') && allowed.includes('no') &&
          hasIntent(text, 'yes') && hasIntent(text, 'no')) {
        return { intent: 'conflict', text };
      }
      // Earlier intents in `allowed` win ("home off" before "home").
      for (const intent of allowed) {
        if (intent === 'otp') {
          const d = extractDigits(text);
          if (d.length >= 3) return { intent: 'otp', text, digits: d };
          continue;
        }
        if (intent === 'amount') {
          const n = extractNumber(text);
          const method = paymentMethod(text);
          if (n !== null || method) return { intent: 'amount', text, amount: n, method };
          continue;
        }
        if (hasIntent(text, intent, false)) return { intent, text };
      }
    }
    // Second pass: allow small spelling differences, but only after exact matches failed,
    // so that "offline" is never read as "online".
    for (const text of alts) {
      for (const intent of allowed) {
        if (intent === 'otp' || intent === 'amount') continue;
        if (hasIntent(text, intent, true)) return { intent, text, fuzzy: true };
      }
    }
    return { intent: null, text: alts[0] };
  }

  const api = { VOCAB, HOME_AREAS, normalize, tokens, levenshtein, hasIntent, extractDigits,
    extractNumber, findHomeArea, paymentMethod, interpret };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.SaarathiNLU = api;
})(typeof window !== 'undefined' ? window : globalThis);
