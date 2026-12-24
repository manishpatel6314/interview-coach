const test = require('node:test'), assert = require('node:assert'), fs = require('node:fs'), os = require('node:os'), path = require('node:path');
process.env.COACH_HOME = fs.mkdtempSync(path.join(os.tmpdir(), 'plan-'));
const store = require('../src/store'), { view, open, tick, link } = require('../src/plan');
const plan = { about: '', blocks: [{ id: 'learn', title: 'Learn', text: 'Default' }], days: [{ date: '2026-01-01', topic: 'A', goal: 'g', learn: 'Own', questions: ['Q?'] }, { date: '2026-01-02', topic: 'B', goal: 'g', blocks: [{ id: 'rest', title: 'Rest', text: '' }], jobs: [{ name: 'X', url: 'https://x.test/1' }] }] };
test('the current day is the first before the start and the last after the end', () => {
  assert.deepEqual(['2025-12-30', '2026-01-01', '2026-01-02', '2026-02-01'].map((t) => view(plan, {}, t).current), ['2026-01-01', '2026-01-01', '2026-01-02', '2026-01-02']);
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
