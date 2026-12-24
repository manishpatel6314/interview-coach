import { call, quiet } from './dom.js';
export const RATE = 16000, BLOCK = 1600; // one block is a tenth of a second
const loud = (b) => Math.sqrt(b.reduce((s, v) => s + v * v, 0) / b.length);

export async function openMic(deviceId, onLevel) {
  if (!(await call('mic'))) throw Object.assign(new Error('Microphone access is off for this app.'), { denied: true });
  const audio = { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true };
  let stream;
  try { stream = await navigator.mediaDevices.getUserMedia({ audio: { ...audio, ...(deviceId && { deviceId: { exact: deviceId } }) } }); }
  catch (e) {
    if (deviceId && /NotFound|Overconstrained/.test(e.name)) return openMic('', onLevel);
    throw Object.assign(new Error(e.name === 'NotAllowedError' ? 'Microphone access is off for this app.' : e.name === 'NotFoundError' ? 'No microphone was found.' : 'The microphone could not be opened. Another app may be using it.'), { denied: e.name === 'NotAllowedError' });
  }
  const ctx = new AudioContext({ sampleRate: RATE }); await ctx.audioWorklet.addModule('/capture.js');
  const node = new AudioWorkletNode(ctx, 'capture', { numberOfOutputs: 0 }), listeners = new Set(); let recent = [];
  ctx.createMediaStreamSource(stream).connect(node);
  node.port.onmessage = ({ data }) => { recent = [...recent.slice(-9), data]; onLevel(loud(data)); listeners.forEach((f) => f(data)); };
  const track = stream.getAudioTracks()[0];
  return { label: track.label, id: track.getSettings().deviceId, recent: (n) => (n ? recent.slice(-n) : []), listen: (f) => { listeners.add(f); return () => listeners.delete(f); }, onEnd: (f) => { track.onended = f; }, close: () => { track.onended = null; track.stop(); ctx.close(); } };
}
export const inputs = async () => (await navigator.mediaDevices.enumerateDevices()).filter((d) => d.kind === 'audioinput' && d.deviceId !== 'default');

export function wav(blocks) {
  const n = blocks.reduce((s, b) => s + b.length, 0), buf = new ArrayBuffer(44 + n * 2), v = new DataView(buf), put = (o, t) => [...t].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
  put(0, 'RIFF'); v.setUint32(4, 36 + n * 2, true); put(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, RATE, true); v.setUint32(28, RATE * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); put(36, 'data'); v.setUint32(40, n * 2, true);
  let o = 44; for (const b of blocks) for (const x of b) { v.setInt16(o, Math.max(-1, Math.min(1, x)) * 32767, true); o += 2; }
  return new Uint8Array(buf);
}
const join = (a, b) => (a && b ? `${a} ${b}` : a || b);

/* Live dictation. Whisper needs whole phrases, so the current phrase is transcribed again and again while the person
   talks, and its words may still change. After about 14 seconds it is cut at the quietest moment and kept. */
export async function dictate(mic, onText, preroll = 0) {
  if (await quiet()) preroll = 0; // the interviewer was talking, so the last moments are not the person's voice
  let part = mic.recent(preroll), done = '', live = true; const all = [...part];
  const off = mic.listen((b) => { part.push(b); all.push(b); });
  const cut = () => {
    const s = part.length / 10; if (s < 14) return 0;
    let at = 0, low = Infinity; for (let i = 80; i < part.length - 5; i++) { const l = loud(part[i]) + loud(part[i + 1]); if (l < low) { low = l; at = i + 1; } }
    return low < 0.012 || s > 24 ? at : 0;
  };
  const loop = (async () => {
    let heard = 0, error = null;
    while (live) {
      const at = cut();
      try {
        if (at) { const text = await call('hear', wav(part.slice(0, at))); part = part.slice(at); heard = 0; done = join(done, text); onText(done); }
        else if (part.length - heard >= 5) { heard = part.length; const text = await call('hear', wav(part)); if (live) onText(join(done, text)); }
        else await new Promise((r) => setTimeout(r, 60));
        error = null;
      } catch (e) { if (error) throw e; error = e; }
    }
  })();
  loop.catch(() => {});
  return { finish: async () => {
    await new Promise((r) => setTimeout(r, 250)); live = false; off(); await loop;
    const text = join(done, part.length ? await call('hear', wav(part)) : '');
    return { text, timing: await call('timing', wav(all)) };
  }, cancel: () => { live = false; off(); } };
}
