const test = require('node:test'), assert = require('node:assert');
const { speechTiming, measure } = require('../src/fluency');
const rate = 16000;
const clip = (...parts) => { const out = []; for (const [sec, loud] of parts) for (let i = 0; i < sec * rate; i++) out.push(loud ? 0.2 * Math.sin(i / 5) : 0.0005); return { rate, samples: Float32Array.from(out) }; };
test('counts a long pause, ignores short ones and silence at the ends', () => {
  const t = speechTiming(clip([3, 0], [5, 1], [1, 0], [5, 1], [3, 0], [5, 1], [4, 0]));
  assert.equal(t.longPauses, 1);
  assert.ok(Math.abs(t.spokenSeconds - 19) < 0.2, String(t.spokenSeconds));
});
test('silence has no speech', () => assert.equal(speechTiming(clip([3, 0])).spokenSeconds, 0));
test('steady clear speech beats slow speech full of fillers', () => {
  const good = measure('word '.repeat(140), { spokenSeconds: 60, longPauses: 0 });
  const bad = measure('um word basically '.repeat(25), { spokenSeconds: 60, longPauses: 5 });
  assert.equal(good.score, 100); assert.ok(bad.score < 50); assert.equal(bad.fillerCount, 50);
});
test('very short answers get no fluency score', () => assert.equal(measure('yes I did', { spokenSeconds: 2, longPauses: 0 }).score, null));
