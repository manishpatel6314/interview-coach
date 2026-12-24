import { el, div, card, h1, h2, p, soft, btn, bullets, day as long, call, show, load, go, routes, plural } from './dom.js';
import { begin } from './practice.js';
const at = (d) => new Date(`${d}T00:00`);
const DO = {
  code: ['Open coding', () => go('coding')], story: ['Practise a story', () => drill('drill', 'story')], mock: ['Start mock interview', () => drill('round')],
};
const drill = (mode, track) => load('Choosing questions…', () => call('start', mode, track), (l) => begin(l, mode === 'round' ? 'mock' : 'drill'), () => go('plan'));

routes.plan = (date) => load('Opening your plan…', () => call('plan'), (plan) => {
  if (!plan) return show(h1('Your plan'), card(p('There is no plan yet. Ask Claude Code to write one to ~/.interview-coach/data/plan.json.')));
  let open = date || plan.current;
  const title = h1(''), sum = p(''), side = el('section', { className: 'card col g3', style: 'gap:18px' }), list = el('section', { className: 'col g1', 'aria-label': 'All days' }), error = p('', 'error');
  const bar = el('i', { style: 'transform:scaleX(0)' });
  show(el('section', { className: 'hero col' }, title, sum, div('level', bar)), error, div('row wide top', side, list), plan.rules.length > 0 && card(h2('Rules'), bullets(plan.rules)));
  const head = () => {
    const now = plan.days.find((d) => d.date === plan.current), all = plan.days.flatMap((d) => d.blocks), done = all.filter((b) => b.done).length, late = plan.days.filter((d) => d.date < plan.today && d.left).length;
    title.textContent = plan.today < now.date ? `Your plan starts on ${long(at(now.date))}` : plan.today > plan.days.at(-1).date ? 'Your plan has ended' : `Day ${now.number} of ${plan.days.length}: ${now.topic}`;
    sum.textContent = `${done} of ${plural(all.length, 'step')} done.${late ? ` ${plural(late, 'earlier day')} still open.` : ''} ${plan.about}`;
    bar.style.transform = `scaleX(${done / all.length})`;
  };
  const days = () => list.replaceChildren(...plan.days.map((d) => { const b = el('button', { type: 'button', className: 'pick', onclick: () => { open = d.date; days(); draw(); side.scrollIntoView({ block: 'nearest' }); } }, p(d.topic, 'strong'), soft(`${d.date === plan.today ? 'Today' : at(d.date).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })}, ${d.left ? `${d.blocks.length - d.left} of ${d.blocks.length} done` : 'done'}`)); b.setAttribute('aria-pressed', d.date === open); return b; }));
  const draw = () => {
    const d = plan.days.find((x) => x.date === open);
    side.replaceChildren(div('col tight', soft(`${long(at(d.date))}, day ${d.number}`), h2(d.topic)), p(`Done when: ${d.goal}`, 'note'), el('ul', { className: 'list' }, d.blocks.map((b) => {
      const box = el('input', { type: 'checkbox', checked: b.done, onchange: async () => { error.textContent = ''; try { plan = await call('planTick', d.date, b.id, box.checked); head(); days(); } catch (e) { box.checked = !box.checked; error.textContent = e.message; } } });
      const [text, act] = b.url ? ['Open the job page', () => call('openPlanJob', b.url).catch((e) => { error.textContent = e.message; })] : b.id === 'talk' && d.questions.length ? [`Answer ${plural(d.questions.length, 'question')}`, () => begin(d.questions)] : DO[b.id] || [];
      return el('li', { className: 'row' }, el('label', { className: 'tick g1' }, box, div('col tight', p(b.time ? `${b.title}, ${b.time}` : b.title, 'strong'), soft(b.text))), act && btn(text, act));
    })));
  };
  head(); days(); draw();
});
