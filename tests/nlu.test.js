// Run with: node tests/nlu.test.js
const assert = require('assert');
const nlu = require('../app/nlu.js');

const OFFER = ['accept', 'reject', 'repeat'];
const CONFIRM = ['yes', 'no', 'repeat'];
let passed = 0;

function test(name, fn) {
  try { fn(); passed++; console.log('  ok   ' + name); }
  catch (e) { console.error('  FAIL ' + name + '\n       ' + e.message); process.exitCode = 1; }
}

console.log('Saarathi language tests');

test('"except" is understood as accept', () => {
  assert.strictEqual(nlu.interpret(['except'], OFFER).intent, 'accept');
});
test('Indian-English "acceptu" is accept (fuzzy)', () => {
  assert.strictEqual(nlu.interpret(['acceptu'], OFFER).intent, 'accept');
});
test('Kannada script ಬೇಡ is reject', () => {
  assert.strictEqual(nlu.interpret(['ಬೇಡ'], OFFER).intent, 'reject');
});
test('Hindi नहीं is reject', () => {
  assert.strictEqual(nlu.interpret(['नहीं'], OFFER).intent, 'reject');
});
test('"ok beda" is a conflict, never a guess', () => {
  assert.strictEqual(nlu.interpret(['ok beda'], OFFER).intent, 'conflict');
});
test('second alternative is used when the first means nothing', () => {
  assert.strictEqual(nlu.interpret(['ex sept', 'accept'], OFFER).intent, 'accept');
});
test('silence gives an empty result', () => {
  const r = nlu.interpret([], OFFER);
  assert.strictEqual(r.intent, null);
  assert.strictEqual(r.empty, true);
});
test('"offline" is never read as "online"', () => {
  assert.strictEqual(nlu.interpret(['offline'], ['online', 'earnings']).intent, null);
});
test('"cancal" is cancel', () => {
  assert.strictEqual(nlu.interpret(['cancal'], ['cancel']).intent, 'cancel');
});
test('OTP in Kannada words', () => {
  assert.strictEqual(nlu.extractDigits('naalku elu eradu ombattu'), '4729');
});
test('OTP in Kannada script words', () => {
  assert.strictEqual(nlu.extractDigits('ನಾಲ್ಕು ಏಳು ಎರಡು ಒಂಬತ್ತು'), '4729');
});
test('OTP in Hindi words', () => {
  assert.strictEqual(nlu.extractDigits('char saat do nau'), '4729');
});
test('OTP in Kannada digits', () => {
  assert.strictEqual(nlu.extractDigits('೪೭೨೯'), '4729');
});
test('OTP intent picks up spaced digits', () => {
  const r = nlu.interpret(['4 7 2 9'], ['otp']);
  assert.strictEqual(r.intent, 'otp');
  assert.strictEqual(r.digits, '4729');
});
test('fare and method from "ride complete, cash 80"', () => {
  assert.strictEqual(nlu.extractNumber('ride complete, cash 80'), 80);
  assert.strictEqual(nlu.paymentMethod('ride complete, cash 80'), 'Cash');
});
test('fare in English words', () => {
  assert.strictEqual(nlu.extractNumber('one hundred twenty'), 120);
});
test('UPI from "drop aaytu UPI 95"', () => {
  assert.strictEqual(nlu.paymentMethod('drop aaytu UPI 95'), 'UPI');
});
test('"howdu" is yes', () => {
  assert.strictEqual(nlu.interpret(['howdu'], CONFIRM).intent, 'yes');
});
test('"home off" wins over "home"', () => {
  assert.strictEqual(nlu.interpret(['home off'], ['homeOff', 'home']).intent, 'homeOff');
});
test('home area from "going home to Banashankari"', () => {
  assert.strictEqual(nlu.findHomeArea('going home to Banashankari'), 'Banashankari');
});
test('home area in Kannada script', () => {
  assert.strictEqual(nlu.findHomeArea('ಮನೆ ಗೆ ಬನಶಂಕರಿ'), 'Banashankari');
});
test('minutes from "tell customer 2 minutes"', () => {
  assert.strictEqual(nlu.extractNumber('tell customer 2 minutes'), 2);
});

test('Kannada-script English word ರೀಚ್ಡ್ is reached', () => {
  assert.strictEqual(nlu.interpret(['ರೀಚ್ಡ್'], ['reached', 'call']).intent, 'reached');
});
test('Indian-English mishearing "bheda" is reject', () => {
  assert.strictEqual(nlu.interpret(['bheda'], OFFER).intent, 'reject');
});

console.log(`\n${passed} passed`);
