import { el, div, card, h1, h2, h3, p, soft, ago, btn, bullets, day as long, call, show, load, go, routes, plural } from './dom.js';
import { begin } from './practice.js';
const at = (d) => new Date(`${d}T00:00`);
const DO = {
  code: ['Open coding', () => go('coding')], story: ['Practise a story', () => drill('drill', 'story')], mock: ['Start mock interview', () => drill('round')],
};
const drill = (mode, track) => load('Choosing questions…', () => call('start', mode, track), (l) => begin(l, mode === 'round' ? 'mock' : 'drill'), () => go('plan'));
// What the coach said about the code for one step.
const review = (w) => el('details', { open: w.open }, el('summary', {}, `${w.result.score} out of 100. ${w.result.verdict}`), div('col', w.before !== null && p(`Last time you scored ${w.before}.`, 'fit'),
  el('ul', { className: 'list' }, w.result.parts.map((x) => el('li', { className: 'row between' }, el('span', {}, x.name), el('span', { className: x.done ? 'fit' : 'error' }, x.done ? 'Done' : 'Not yet')))),
  w.result.fixes.length > 0 && [h3('Fix these first'), bullets(w.result.fixes)], w.result.strengths.length > 0 && [h3('What works'), bullets(w.result.strengths)], h3('Be ready for this question'), p(w.result.question),
  soft(`Read ${plural(w.files, 'file')} from ${w.name}, ${ago(w.at)}. ${w.left ? `${plural(w.left, 'older file')} did not fit. ` : ''}The coach read your code but did not run it.`)));

routes.plan = (date) => load('Opening your plan…', () => call('plan'), (plan) => {
  if (!plan) return show(h1('Your plan'), card(p('There is no plan yet. Ask Claude Code to write one to ~/.interview-coach/data/plan.json.')));
  let open = date || plan.current, fresh = ''; const checking = new Set(), failed = new Map();
  const title = h1(''), sum = p(''), side = el('section', { className: 'card col g3', style: 'gap:18px' }), list = el('section', { className: 'col g1', 'aria-label': 'All days' }), error = p('', 'error');
  const bar = el('i', { style: 'transform:scaleX(0)' });
  show(el('section', { className: 'hero col' }, title, sum, div('level', bar)), error, div('row wide top', side, list), plan.rules.length > 0 && card(h2('Rules'), bullets(plan.rules)));
  const head = () => {
    const now = plan.days.find((d) => d.date === plan.current), all = plan.days.flatMap((d) => d.blocks), done = all.filter((b) => b.done).length, late = plan.days.filter((d) => d.on < plan.today && d.left).length;
    title.textContent = plan.today < now.on ? `Your plan starts on ${long(at(now.on))}` : plan.finished ? 'You finished your plan' : `Day ${now.number} of ${plan.days.length}: ${now.topic}`;
    sum.textContent = `${done} of ${plural(all.length, 'step')} done.${late ? ` ${plural(late, 'earlier day')} still open.` : ''}${plan.moved ? ` Unfinished days wait for you, so the plan now ends ${plural(plan.moved, 'day')} later.` : ''} ${plan.about}`;
    bar.style.transform = `scaleX(${done / all.length})`;
  };
  const days = () => list.replaceChildren(...plan.days.map((d) => { const b = el('button', { type: 'button', className: 'pick', onclick: () => turn(d.date) }, p(d.topic, 'strong'), soft(`${d.on === plan.today ? 'Today' : at(d.on).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })}, ${d.left ? `${d.blocks.length - d.left} of ${d.blocks.length} done` : 'done'}`)); b.setAttribute('aria-pressed', d.date === open); return b; }));
  const turn = (to) => { open = to; days(); draw(); side.scrollIntoView({ block: 'nearest' }); };
  const check = async (on, id, again) => {
    const key = `${on} ${id}`; checking.add(key); failed.delete(key); draw();
    try { const r = await call('planCheck', on, id, again); if (r) { plan = r; fresh = key; } } catch (e) { failed.set(key, e.message); }
    checking.delete(key); head(); days(); draw();
  };
  const draw = () => {
    const d = plan.days.find((x) => x.date === open);
    const i = plan.days.indexOf(d), before = plan.days[i - 1], after = plan.days[i + 1];
    const move = div('row between', div('row', btn('Previous day', () => turn(before.date)), btn('Next day', () => turn(after.date))), open !== plan.current && btn('Back to current day', () => turn(plan.current), 'link'));
    const [prev, next] = move.querySelectorAll('button'); prev.disabled = !before; next.disabled = !after;
    side.replaceChildren(move, div('col tight', soft(`${long(at(d.on))}, day ${d.number}`), h2(d.topic)), p(`Done when: ${d.goal}`, 'note'), el('ul', { className: 'list' }, d.blocks.map((b) => {
      const box = el('input', { type: 'checkbox', checked: b.done, onchange: async () => { error.textContent = ''; try { plan = await call('planTick', d.date, b.id, box.checked); head(); days(); } catch (e) { box.checked = !box.checked; error.textContent = e.message; } } });
      const [text, act] = b.url ? ['Open the job page', () => call('openPlanJob', b.url).catch((e) => { error.textContent = e.message; })] : b.id === 'talk' && d.questions.length ? [`Answer ${plural(d.questions.length, 'question')}`, () => begin(d.questions)] : DO[b.id] || [], key = `${d.date} ${b.id}`, busy = checking.has(key), w = b.work;
      const checker = b.check && btn(busy ? 'Checking your code…' : w ? 'Check again' : 'Check my work', () => check(d.date, b.id, Boolean(w))); if (checker) checker.disabled = busy;
      return el('li', { className: 'row' }, el('label', { className: 'tick g1' }, box, div('col tight', p(b.time ? `${b.title}, ${b.time}` : b.title, 'strong'), p(b.text, 'soft pre'))), act && btn(text, act), checker,
        (w || failed.has(key)) && div('col full', failed.has(key) && p(failed.get(key), 'error'), w && review({ ...w, open: fresh === key }), w && !busy && div('row', btn('Choose other code', () => check(d.date, b.id, false), 'link'))));
    })));
  };
  head(); days(); draw();
});
