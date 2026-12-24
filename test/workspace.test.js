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
