const test = require('node:test'), assert = require('node:assert'), fs = require('node:fs'), os = require('node:os'), path = require('node:path');
process.env.COACH_HOME = fs.mkdtempSync(path.join(os.tmpdir(), 'plan-'));
const store = require('../src/store'), { view, open, tick, link, step, saveWork } = require('../src/plan');
const plan = { about: '', blocks: [{ id: 'learn', title: 'Learn', text: 'Default' }], days: [{ date: '2026-01-01', topic: 'A', goal: 'g', learn: 'Own', questions: ['Q?'] }, { date: '2026-01-02', topic: 'B', goal: 'g', blocks: [{ id: 'rest', title: 'Rest', text: '' }], jobs: [{ name: 'X', url: 'https://x.test/1' }] }] };
test('an unfinished day stays current and moves the later days back', () => {
  assert.deepEqual(['2025-12-30', '2026-01-01', '2026-01-02', '2026-02-01'].map((t) => view(plan, {}, t).current), Array(4).fill('2026-01-01'));
  const v = view(plan, {}, '2026-01-31'); assert.deepEqual(v.days.map((d) => d.on), ['2026-01-31', '2026-02-01']); assert.equal(v.moved, 30);
  assert.deepEqual(view(plan, {}, '2025-12-30').days.map((d) => d.on), ['2026-01-01', '2026-01-02']);
});
test('a finished day lets the next one start, but not before its date', () => {
  const a = { '2026-01-01': { learn: true } };
  assert.equal(view(plan, a, '2026-01-01').current, '2026-01-01'); assert.equal(view(plan, a, '2026-01-02').current, '2026-01-02');
  const late = view(plan, a, '2026-01-05'); assert.equal(late.current, '2026-01-02'); assert.equal(late.days[1].on, '2026-01-05');
});
test('an open application does not hold up the plan', () => {
  const v = view(plan, { '2026-01-01': { learn: true }, '2026-01-02': { rest: true } }, '2026-02-01');
  assert.equal(v.finished, true); assert.equal(v.days[1].left, 1);
  assert.equal(view(null, {}, '2026-01-01'), null);
});
test('a day can change the text or the steps, and jobs become steps', () => {
  const [a, b] = view(plan, {}, '2026-01-01').days;
  assert.equal(a.blocks[0].text, 'Own'); assert.equal(a.questions[0].id, 'plan-2026-01-01-0'); assert.deepEqual(b.blocks.map((x) => x.id), ['rest', 'apply X']);
});
test('ticks survive a changed plan, and only steps and links in the plan are accepted', () => {
  store.save('plan.json', plan); assert.equal(tick('2026-01-01', 'learn', true).days[0].left, 0);
  store.save('plan.json', { ...plan, about: 'new' }); assert.equal(open().days[0].left, 0); assert.equal(tick('2026-01-01', 'learn', false).days[0].left, 1);
  assert.throws(() => tick('2026-01-01', 'nope', true)); assert.throws(() => link('https://evil.test')); assert.equal(link('https://x.test/1'), 'https://x.test/1');
});

test('only code steps can be checked, and the last result is kept with the step', () => {
  store.save('plan.json', plan); assert.equal(step('2026-01-01', 'learn').topic, 'A'); assert.throws(() => step('2026-01-02', 'rest')); assert.throws(() => step('2026-01-02', 'apply X'));
  assert.equal(saveWork('2026-01-01', 'learn', { at: 1 }).days[0].blocks[0].work.at, 1); assert.equal(tick('2026-01-01', 'learn', true).days[0].blocks[0].work.at, 1);
  assert.equal(view({ ...plan, days: [{ ...plan.days[0], track: 'design' }] }, {}, '2026-01-01').days[0].blocks[0].check, false);
});
test('a question can name its own area', () => {
  const d = { ...plan.days[0], questions: ['Q?', { text: 'F?', track: 'flutter' }] };
  assert.deepEqual(view({ ...plan, days: [d] }, {}, '2026-01-01').days[0].questions.map((q) => [q.text, q.track]), [['Q?', 'mobile'], ['F?', 'flutter']]);
});
