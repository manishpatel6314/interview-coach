const test = require('node:test'), assert = require('node:assert'), fs = require('node:fs'), os = require('node:os'), path = require('node:path');
// A stand-in for Claude that returns what it was asked, so the test needs no account.
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'coach-')), fake = path.join(dir, 'claude'); test.after(() => fs.rmSync(dir, { recursive: true, force: true }));
fs.writeFileSync(fake, `#!${process.execPath}\nconst a = process.argv, at = (k) => a[a.indexOf(k) + 1]; let i = ''; process.stdin.on('data', (d) => (i += d)).on('end', () => console.log(JSON.stringify({ structured_output: { system: at('--system-prompt'), schema: JSON.parse(at('--json-schema')), prompt: i } })));\n`, { mode: 0o755 });
process.env.COACH_CLAUDE = fake;
const { approach } = require('../src/coach'), last = { turns: [{ question: 'Why?', answer: 'my old words' }], result: { fixes: ['answer first'] } };
test('the thinking guide covers the same marks as the score and starts from the last answer', async () => {
  const spoken = await approach('design', 'Design it', null, last, 'P', dir), code = await approach('code', 'Build it', null, null, 'P', dir);
  assert.deepEqual(spoken.schema.properties.marks.required, ['correctness', 'depth', 'reasoning', 'structure', 'language']);
  assert.deepEqual(code.schema.properties.marks.required, ['correctness', 'design', 'testing', 'reasoning', 'language']);
  assert.match(spoken.prompt, /my old words[\s\S]*answer first/); assert.doesNotMatch(code.prompt, /<last>|<now>/);
  assert.match(code.system, /Never give the algorithm/);
});
