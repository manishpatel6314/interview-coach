import { el, div, card, h1, h2, p, soft, btn, bullets, call, show, load, go, routes } from './dom.js';
import { begin } from './practice.js';

const score = (m) => m.answered ? `${m.answered} of ${m.questions.length} questions answered. Last score ${m.last}` : 'Not started';
const code = (text) => el('pre', { className: 'example code', tabIndex: 0 }, text);
function copy(id, part, label = 'Copy') {
  const b = btn(label, async () => { try { await call('copyModel', id, part); b.textContent = 'Copied'; } catch (e) { b.textContent = e.message; } setTimeout(() => { b.textContent = label; }, 1500); });
  return b;
}
routes.models = () => load('Loading…', () => call('models'), (d) => {
  const next = d.models.find((m) => m.id === d.next);
  show(h1('Learn AI engineering with real models'), p('Each lesson is one small model, one short Python program and three interview questions. Take one a day.'),
    card(soft('Your next lesson'), h2(next.skill), p(next.what), div('row', btn('Open the lesson', () => lesson(d, next), 'main'))),
    card(h2('All lessons'), el('ul', { className: 'list' }, d.models.map((m, i) => el('li', { className: 'row between' }, div('g1', p(`${i + 1}. ${m.skill}`, 'strong'), soft(`${m.model}. ${score(m)}`)), btn('Open', () => lesson(d, m)))))));
});
function lesson(d, m) {
  const after = d.models[d.models.indexOf(m) + 1];
  show(div('', h1(m.skill), soft(`${m.model}, ${m.size}`)),
    card(p(m.what), p(m.used)),
    card(div('row between', h2('The code'), copy(m.id, 'code', 'Copy the code')), m.before && [p('First, make a test recording in the terminal:'), code(m.before), div('row', copy(m.id, 'before', 'Copy the command'))], code(m.code), h2('What it printed for us'), code(m.out), soft('Yours may differ a little. Warnings are left out.'), h2('What each part does'), el('ol', { className: 'dots' }, m.steps.map((x) => el('li', {}, x)))),
    el('details', { className: 'card' }, el('summary', {}, 'How to run it'), div('col', p('In the browser: open a new notebook in Google Colab, paste the code and run it. If a package is missing, run pip install for it in a cell.'), m.colab && p(m.colab),
      p('On your Mac: install uv once from docs.astral.sh/uv, save the code as lesson.py, then run this in the same folder:'), code(d.setup), div('row', copy(m.id, 'setup', 'Copy the command')), soft('The first run downloads the packages and the model, so it takes a while. Later runs use the saved copies.'))),
    card(h2('Try this'), bullets(m.tries)), card(h2('Common trap'), p(m.trap)),
    div('row', btn('Ask me three questions', () => begin(m.questions), 'main'), btn('Open on Hugging Face', () => call('openModel', m.id).catch(() => {})), after && btn('Next lesson', () => lesson(d, after)), btn('All lessons', () => go('models'))));
}
