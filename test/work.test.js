const test = require('node:test'), assert = require('node:assert'), fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { read } = require('../src/work'), bank = require('../src/bank');
const make = (files) => { const d = fs.mkdtempSync(path.join(os.tmpdir(), 'work-')); for (const [n, t] of Object.entries(files)) { const f = path.join(d, n); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, t); } return d; };
test('a project sends its source only, never keys, settings or build output', () => {
  const r = read(make({ 'app/src/Main.kt': 'fun main() {}', 'app/build/Gen.kt': 'GEN', 'local.properties': 'KEY', 'app/google-services.json': 'KEY', '.env': 'KEY' }));
  assert.match(r.code, /fun main/); assert.doesNotMatch(r.code, /GEN|KEY/); assert.equal(r.files, 1);
});
test('the newest files go in first when a project is too big', () => {
  const d = make({ 'Old.kt': 'o'.repeat(60), 'New.kt': 'n'.repeat(60) }); fs.utimesSync(path.join(d, 'Old.kt'), 1, 1);
  const r = read(d, 100); assert.match(r.code, /nnn/); assert.doesNotMatch(r.code, /ooo/); assert.equal(r.left, 1); assert.match(r.code, /not shown because of size: Old.kt/);
});
test('one file works, and wrong or empty choices are refused', () => {
  const d = make({ 'A.kt': 'val a = 1', 'b.txt': 'x', 'Empty.kt': ' ' });
  assert.equal(read(path.join(d, 'A.kt')).files, 1); assert.throws(() => read(path.join(d, 'b.txt')), /code file/); assert.throws(() => read(path.join(d, 'Empty.kt')), /empty/);
  assert.throws(() => read(make({ 'b.txt': 'x' })), /No code files/);
});
test('a mock interview has five questions with one on Flutter, and Flutter can be practised alone', () => {
  const r = bank.round([]); assert.equal(r.length, 5); assert.equal(r.filter((q) => q.track === 'flutter').length, 1);
  const f = bank.drill('flutter', []); assert.equal(new Set(f.map((q) => q.id)).size, 3); assert.ok(f.every((q) => q.track === 'flutter'));
});
