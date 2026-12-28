const test = require('node:test'), assert = require('node:assert'), fs = require('node:fs'), os = require('node:os'), path = require('node:path');
// A stand-in for Claude that returns what it was asked, so the test needs no account.
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'coach-')), fake = path.join(dir, 'claude'); test.after(() => fs.rmSync(dir, { recursive: true, force: true }));
fs.writeFileSync(fake, `#!${process.execPath}\nconst a = process.argv, at = (k) => a[a.indexOf(k) + 1]; let i = ''; process.stdin.on('data', (d) => (i += d)).on('end', () => console.log(JSON.stringify({ structured_output: { system: at('--system-prompt'), schema: JSON.parse(at('--json-schema')), prompt: i } })));\n`, { mode: 0o755 });
process.env.COACH_CLAUDE = fake;
const { approach, guideTry } = require('../src/coach'), last = { turns: [{ question: 'Why?', answer: 'my old words' }], result: { fixes: ['answer first'] } };
test('the thinking guide covers the same marks as the score and starts from the last answer', async () => {
  const spoken = await approach('design', 'Design it', null, last, 'P', dir), code = await approach('code', 'Build it', null, null, 'P', dir);
  assert.deepEqual(spoken.schema.properties.marks.required, ['correctness', 'depth', 'reasoning', 'structure', 'language']);
  assert.deepEqual(code.schema.properties.marks.required, ['correctness', 'design', 'testing', 'reasoning', 'language']);
  assert.match(spoken.prompt, /my old words[\s\S]*answer first/); assert.doesNotMatch(code.prompt, /<last>|<now>/);
  assert.match(code.system, /Never give the algorithm/);
});
test('the coach for a retry sees every try and its own earlier advice, and is told not to write the answer', async () => {
  const next = { focus: 'depth', gap: 'old gap', questions: [{ ask: 'old question', hint: '' }] }, run = (answer, more) => ({ marks: { depth: 2 }, answer, fixes: ['add a number'], ...more });
  const r = await guideTry({ track: 'design', question: 'Design it' }, [run('first words', { next }), run('second words')], 'P', dir);
  assert.match(r.prompt, /first words[\s\S]*old gap old question[\s\S]*second words/); assert.match(r.system, /never give a model answer/);
  assert.deepEqual(r.schema.properties.focus.enum, ['correctness', 'depth', 'reasoning', 'structure', 'language']);
});
