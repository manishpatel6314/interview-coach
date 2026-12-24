// Delivery is measured from the audio and transcript, not judged by the model.
const FILLERS = [
  [/\b(?:u+m+|u+h+m*|e+r+m*|a+h+|h+m+)\b/gi, 'um / uh'],
  [/\byou know\b/gi, 'you know'],
  [/\bbasically\b/gi, 'basically'],
  [/\bactually\b/gi, 'actually'],
  [/\b(?:kind|sort) of\b/gi, 'kind of'],
  [/\bi mean\b/gi, 'I mean'],
  [/,\s*like\s*,/gi, 'like'],
];
const FRAME = 0.03;
const LONG_PAUSE = 2;

function readWav(buf) {
  if (buf.length < 44 || buf.toString('ascii', 0, 4) !== 'RIFF') throw new Error('Recording is not a WAV file');
  const rate = buf.readUInt32LE(24);
  let at = 12;
  while (at + 8 <= buf.length) {
    const id = buf.toString('ascii', at, at + 4), size = buf.readUInt32LE(at + 4);
    if (id === 'data') {
      const n = Math.floor(Math.min(size, buf.length - at - 8) / 2), out = new Float32Array(n);
      for (let i = 0; i < n; i++) out[i] = buf.readInt16LE(at + 8 + i * 2) / 32768;
      return { rate, samples: out };
    }
    at += 8 + size + (size % 2);
  }
  throw new Error('Recording has no audio');
}

function speechTiming({ rate, samples }) {
  const n = Math.round(rate * FRAME), levels = [];
  for (let i = 0; i + n <= samples.length; i += n) {
    let s = 0;
    for (let j = i; j < i + n; j++) s += samples[j] * samples[j];
    levels.push(Math.sqrt(s / n));
  }
  const sorted = [...levels].sort((a, b) => a - b);
  const floor = sorted[Math.floor(sorted.length * 0.1)] || 0, loud = sorted[Math.floor(sorted.length * 0.95)] || 0;
  const gate = Math.max(0.004, Math.min(floor * 3, loud * 0.25));
  const voiced = levels.map((l) => l > gate);
  const first = voiced.indexOf(true), last = voiced.lastIndexOf(true);
  if (first < 0) return { spokenSeconds: 0, longPauses: 0, startDelay: 0 };
  let longPauses = 0, quiet = 0;
  for (let i = first; i <= last; i++) {
    if (voiced[i]) { if (quiet * FRAME >= LONG_PAUSE) longPauses++; quiet = 0; } else quiet++;
  }
  return { spokenSeconds: (last - first + 1) * FRAME, longPauses, startDelay: first * FRAME };
}

function measure(text, timing) {
  const words = (text.match(/[\p{L}\p{N}'’]+/gu) || []).length;
  const fillers = {};
  for (const [re, name] of FILLERS) { const c = (text.match(re) || []).length; if (c) fillers[name] = c; }
  const fillerCount = Object.values(fillers).reduce((a, b) => a + b, 0);
  const minutes = timing.spokenSeconds / 60;
  const base = { words, fillers, fillerCount, longPauses: timing.longPauses, seconds: Math.round(timing.spokenSeconds) };
  if (words < 20 || minutes < 0.1) return { ...base, wpm: null, score: null };
  const wpm = Math.round(words / minutes);
  const pace = wpm < 115 ? (115 - wpm) * 0.8 : wpm > 170 ? (wpm - 170) * 0.8 : 0;
  const filler = Math.max(0, (fillerCount / words) * 100 - 1) * 6;
  const pause = Math.max(0, timing.longPauses / Math.max(minutes, 1) - 1) * 8;
  const score = Math.round(100 - Math.min(40, pace) - Math.min(35, filler) - Math.min(25, pause));
  return { ...base, wpm, score };
}
module.exports = { readWav, speechTiming, measure };
