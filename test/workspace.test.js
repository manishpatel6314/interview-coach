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
test('an answer counts as proven only when its tests ran and passed', async () => {
  const r = root(), go = (n, t) => w.prove(path.join(r, n), 'python', 'def add(a, b): return a + b\n', `import unittest\nfrom solution import *\nclass T(unittest.TestCase):\n${t}\n`);
  const [ok, bad, none] = await Promise.all([go('a', '    def test_a(self): self.assertEqual(add(1, 2), 3)'), go('b', '    def test_a(self): self.assertEqual(add(1, 2), 4)'), go('c', '    pass')]);
  assert.deepEqual([ok.passed, bad.passed, none.passed], [true, false, false]); assert.equal(w.langOf(path.join(r, 'a')), 'python'); assert.equal(w.langOf(path.join(r, 'none')), null);
});
test('a task you gave up on rests for two full days, then counts as new', () => {
  const bank = require('../src/bank'), many = (...a) => new Set(Array.from({ length: 300 }, () => bank.code(false, ...a).id));
  assert.deepEqual([0, 1, 2].map((n) => bank.comeBack('2026-12-30', n)), ['2027-01-02', '2027-01-03', '2027-01-04']);
  const all = ['c1', 'c2', 'c3', 'c4', 'c5', 'c6'], gave = { c5: { due: '2026-12-30' } };
  for (const d of ['2026-12-27', '2026-12-28', '2026-12-29']) assert.ok(!many([], gave, d).has('c5'));
  assert.ok(many([], gave, '2026-12-30').has('c5')); assert.deepEqual([...many(all, gave, '2026-12-30')], ['c5']);
  assert.throws(() => bank.code(false, [], Object.fromEntries(all.map((i) => [i, { due: '2026-12-30' }])), '2026-12-28'), /comes back on 2026-12-30/);
});
test('the answer is saved in its own folder and never touches your code or your tests', async () => {
  const dir = root(), lang = 'python', py = (n) => `import unittest\nfrom solution import *\nclass T(unittest.TestCase):\n    def test_a(self): self.assertEqual(value, '${n}')\n`;
  const a = { lang, files: ['solution.py', 'test_solution.py'], solution: "value = 'answer'\n", tests: py('answer') }, mine = await w.prove(dir, lang, "value = 'mine'\n", py('mine')), to = path.join(dir, 'actual-solution');
  assert.ok(mine.passed); assert.deepEqual(w.keepAnswer(dir, a), ['actual-solution/solution.py', 'actual-solution/test_solution.py']);
  assert.deepEqual((await Promise.all([w.check(dir), w.check(to)])).map((r) => r.passed), [true, true]);
  fs.appendFileSync(path.join(to, 'solution.py'), '# my notes\n'); w.keepAnswer(dir, a); assert.match(fs.readFileSync(path.join(to, 'solution.py'), 'utf8'), /my notes/);
});
test('paused time does not count, and pausing twice changes nothing', () => {
  let c = { startedAt: 1000 }; assert.equal(w.spent(c, 5000), 4000);
  c = w.pause(c, true, 5000); assert.equal(w.pause(c, true, 7000), c); assert.equal(w.spent(c, 90000), 4000);
  c = w.pause(c, false, 90000); assert.equal(w.pause(c, false, 95000), c); assert.equal(w.spent(c, 91000), 5000);
  c = w.pause(w.pause(c, true, 92000), false, 99000); assert.equal(w.spent(c, 100000), 7000);
});
