const test = require('node:test'), assert = require('node:assert'), fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const w = require('../src/workspace');
const task = { id: 'x', title: 'T', brief: 'B', minutes: 5, ai: false };
const root = () => fs.mkdtempSync(path.join(os.tmpdir(), 'ws-'));
test('reopening a task keeps the code already written', () => {
  const r = root(), d = w.create(r, task, '2026-01-01'); fs.writeFileSync(path.join(d, 'check.sh'), 'exit 0');
  w.create(r, task, '2026-01-01'); assert.equal(fs.readFileSync(path.join(d, 'check.sh'), 'utf8'), 'exit 0');
});
test('collect leaves out hidden files and dependencies', () => {
  const d = w.create(root(), task, 'd'); fs.writeFileSync(path.join(d, 'a.py'), 'print(1)'); fs.writeFileSync(path.join(d, '.env'), 'SECRET');
  fs.mkdirSync(path.join(d, 'node_modules')); fs.writeFileSync(path.join(d, 'node_modules/b.js'), 'DEP');
  const c = w.collect(d); assert.match(c, /print\(1\)/); assert.doesNotMatch(c, /SECRET|DEP/);
});
test('check reports pass, fail and a hung test', async () => {
  const d = w.create(root(), task, 'd'), set = (s) => fs.writeFileSync(path.join(d, 'check.sh'), s);
  assert.equal((await w.check(d)).passed, false);
  set('echo fine'); assert.deepEqual(await w.check(d), { passed: true, output: 'fine\n' });
  set('sleep 30'); assert.match((await w.check(d, 1500)).output, /Stopped/);
});
test('trying a task again starts empty and keeps the earlier code', () => {
  const r = root(), a = w.create(r, task, '2026-01-01', true); fs.writeFileSync(path.join(a, 'a.kt'), 'old');
  const b = w.create(r, task, '2026-01-01', true), c = w.create(r, task, '2026-01-01', true);
  assert.equal(new Set([a, b, c]).size, 3); assert.ok(!fs.existsSync(path.join(b, 'a.kt'))); assert.equal(fs.readFileSync(path.join(a, 'a.kt'), 'utf8'), 'old');
});
test('past tasks count scored and dropped tries, but not the open one or untried tasks', () => {
  const r = root(), c1 = { ...task, id: 'c1' }, c2 = { ...task, id: 'c2' }, c3 = { ...task, id: 'c3' };
  assert.deepEqual(w.tries(path.join(r, 'none'), [c1], []), []);
  const a = w.create(r, c1, '2026-01-01', true); w.create(r, c1, '2026-01-01', true); const open = w.create(r, c2, '2026-01-01'); w.blockers(r);
  const l = w.tries(r, [c1, c2, c3], [{ id: 'c1', track: 'code', dir: a, at: '2026-01-01T10:00:00Z', result: { score: 40 } }], open);
  assert.deepEqual(l.map((t) => [t.id, t.scores, t.unfinished]), [['c1', [40], 1]]);
});
test('starter files run in each language, fail until a test is written, and never replace work', { timeout: 60000 }, async () => {
  const has = (c) => require('node:child_process').spawnSync('/bin/zsh', ['-lc', c]).status === 0, r = root();
  const good = { python: ['python3 -V', 'test_solution.py', 'import unittest\nclass T(unittest.TestCase):\n    def test_a(self): self.assertEqual(1, 1)\n'], dart: ['dart --version', 'solution_test.dart', 'void main() {}\n'], kotlin: ['command -v kotlinc || ls -d {~,}/Applications/"Android Studio.app"/Contents/plugins/Kotlin/kotlinc(N) | grep .', 'SolutionTest.kt', 'fun main() {}\n'] };
  await Promise.all(Object.entries(good).map(async ([lang, [probe, file, code]], i) => {
    const d = w.create(r, { ...task, id: `c${i + 1}` }, '2026-01-01', true); assert.equal(w.ready(d), false);
    fs.writeFileSync(path.join(d, file), code); w.starter(d, lang); assert.equal(fs.readFileSync(path.join(d, file), 'utf8'), code); assert.equal(w.ready(d), true); assert.throws(() => w.starter(d, lang), /already/);
    const e = w.create(r, { ...task, id: `c${i + 1}` }, '2026-01-01', true); w.starter(e, lang);
    if (!has(probe)) return;
    const [ok, bad] = await Promise.all([w.check(d), w.check(e)]); assert.equal(ok.passed, true, lang + ok.output); assert.equal(bad.passed, false, lang); assert.match(bad.output, /first/, lang + bad.output);
  }));
  assert.throws(() => w.starter(w.create(r, task, '2026-01-02', true), '__proto__'), /Choose/);
});
