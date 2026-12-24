// Speaking uses the Mac's own voices. Listening uses a local Whisper server, so audio never leaves the computer.
const { spawn } = require('node:child_process');
const net = require('node:net'), fs = require('node:fs');
const { MODEL, tool } = require('./store');
const { readWav, speechTiming } = require('./fluency');
const QUIET = Boolean(process.env.COACH_TEST);
// This nudges Whisper to keep filler words, which it otherwise drops, and to spell technical names.
const HINT = 'Um, so, uh, I used Flutter, Kotlin, Jetpack Compose, MCP, RAG, Postgres, SQLite and, um, you know, an LLM agent.';

let speaking = null, server = null, child = null;
const hush = () => { if (speaking) { speaking.kill(); speaking = null; } };
function say(text, voice) {
  hush();
  if (QUIET) return new Promise((done) => setTimeout(done, 200));
  return new Promise((done) => {
    const p = speaking = spawn('/usr/bin/say', [...(voice ? ['-v', voice] : []), '-r', '172', '-f', '-']);
    const end = () => { if (speaking === p) speaking = null; done(); };
    p.on('close', end); p.on('error', end); p.stdin.on('error', () => {});
    p.stdin.end(String(text));
  });
}
const NOVELTY = /^(Albert|Bad News|Bahh|Bells|Boing|Bubbles|Cellos|Wobble|Fred|Good News|Jester|Junior|Kathy|Organ|Superstar|Ralph|Trinoids|Whisper|Zarvox|Eddy|Flo|Grandma|Grandpa|Reed|Rocko|Sandy|Shelley)\b/;
function voices() {
  return new Promise((done) => {
    let out = ''; const p = spawn('/usr/bin/say', ['-v', '?']);
    p.stdout.on('data', (d) => (out += d)); p.on('error', () => done([]));
    p.on('close', () => done(out.split('\n').map((l) => l.match(/^(.+?)\s+(en_\w+)\s+#/)).filter((m) => m && !NOVELTY.test(m[1])).map((m) => ({ name: m[1], locale: m[2].replace('en_', '') }))));
  });
}

const freePort = () => new Promise((ok, no) => { const s = net.createServer(); s.on('error', no); s.listen(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => ok(port)); }); });
const ready = () => ({ model: fs.existsSync(MODEL), whisper: Boolean(tool('whisper-server')) });
function listen() {
  server ||= (async () => {
    const r = ready(); if (!r.whisper || !r.model) throw new Error('Speech recognition is not installed yet. Run "npm run setup" in the project folder.');
    const port = await freePort();
    // Keep timestamps on: with -nt and a prompt, Whisper sometimes drops everything but the last sentence.
    const p = child = spawn(tool('whisper-server'), ['-m', MODEL, '--host', '127.0.0.1', '--port', String(port), '-l', 'en'], { stdio: 'ignore' });
    let dead = false; const gone = () => { dead = true; server = null; };
    p.on('close', gone); p.on('error', gone);
    for (let i = 0; i < 120 && !dead; i++) {
      try { await fetch(`http://127.0.0.1:${port}/`, { signal: AbortSignal.timeout(1000) }); return { url: `http://127.0.0.1:${port}/inference` }; } catch { await new Promise((r2) => setTimeout(r2, 250)); }
    }
    p.kill(); server = null; throw new Error('Speech recognition did not start. Close the app and open it again.');
  })().catch((e) => { server = null; throw e; });
  return server;
}
const stop = () => { hush(); child?.kill(); };

async function hear(bytes) {
  const wav = Buffer.from(bytes);
  if (speechTiming(readWav(wav)).spokenSeconds < 0.3) return ''; // Whisper invents words for silence.
  const { url } = await listen(), form = new FormData();
  form.append('file', new Blob([wav], { type: 'audio/wav' }), 'a.wav');
  form.append('response_format', 'json'); form.append('temperature', '0'); form.append('prompt', HINT);
  const res = await fetch(url, { method: 'POST', body: form, signal: AbortSignal.timeout(60000) });
  const j = await res.json(); if (!res.ok || j.error) throw new Error(j.error || 'Speech recognition failed.');
  return j.text.replace(/\[[A-Z_ ]+\]|\([a-z ]+\)/g, '').replace(/\s+/g, ' ').trim();
}
const timing = (bytes) => speechTiming(readWav(Buffer.from(bytes)));
module.exports = { say, hush, voices, listen, hear, timing, ready, stop };
