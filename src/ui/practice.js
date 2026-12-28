import { el, div, card, h1, h2, h3, p, soft, btn, bullets, field, icon, FACE, TRACKS, average, day, call, show, load, busy, onLeave, speak, quiet, go, routes, plural } from './dom.js';
import { openMic, inputs, dictate } from './mic.js';
const MARKS = { correctness: 'Correct facts', depth: 'Depth', reasoning: 'Explains why', structure: 'Structure', design: 'Code design', testing: 'Tests', language: 'Clear English' };
const HELP = {
  design: ['Take a minute. Good answers start with who uses it and what must never go wrong.', ['How data is stored and moved', 'What you gave up with your choice', 'What happens when it fails']],
  story: ['Pick one real example. Say what you did, not only what the team did.', ['The situation in one sentence', 'Your decision and why', 'The result, and what you learned']],
  product: ['Start with the user and the problem, then the solution.', ['Who has this problem', 'What you would leave out', 'How you would know it worked']],
  code: ['Explain it as you would to a teammate reviewing your code.', ['The main decision and why', 'The hardest case you handled', 'What you would change for real users']],
  any: ['Answer the question in your first sentence. Then explain.', ['A direct answer first', 'A real example or number', 'A trade-off or a failure case']],
};
HELP.cv = HELP.story;
const help = (t) => HELP[t] || HELP.any;

// ---- landing
routes.practice = () => load('Loading…', async () => [await call('home'), await call('voices')], ([d, voices]) => {
  const start = (mode, track) => load('Choosing questions…', () => call('start', mode, track), (l) => begin(l, mode === 'round' ? 'mock' : 'drill'), () => go('practice'));
  const option = (title, text, label, fn, c, more) => el('li', { className: 'row between' }, div('g1', p(title, 'strong'), soft(text)), btn(label, fn, c), more);
  const rows = Object.entries(TRACKS).map(([k, name]) => { const l = d.history.filter((h) => h.track === k).slice(-5); return l.length ? el('tr', {}, el('td', {}, name), el('td', { className: 'num' }, `${average(l.map((h) => h.result.score))}`), el('td', { className: 'num' }, `${average(l.map((h) => h.delivery.score)) ?? 'Too short'}`)) : null; });
  const voice = el('select', { onchange: () => { localStorage.voice = voice.value; speak('Hello, I will be your interviewer today.'); } }, voices.map((v) => el('option', { value: v.name }, `${v.name} (${v.locale})`)));
  voice.value = voices.some((v) => v.name === localStorage.voice) ? localStorage.voice : 'Daniel';
  show(h1('Practice out loud'),
    (!d.ready.model || !d.ready.whisper) && p('Speech recognition is not installed yet. Run “npm run setup” in the project folder. You can still type answers.', 'error'),
    !d.ready.claude && p('Claude Code was not found, so answers cannot be scored yet.', 'error'),
    div('row wide top', el('section', { className: 'card g3' }, el('ul', { className: 'list' },
      option('Mock interview', 'Five questions. Like a real interview, you get no feedback until the end.', 'Start', () => start('round'), 'main'),
      option('System design', 'Plan an app or an MCP server and defend your choices. About 15 minutes.', 'Start', () => start('design'), '', btn('Past questions', () => past('design'))),
      option('On your CV', 'Five questions about what your CV claims, like a hiring manager who read it closely.', 'Start', () => planned(() => call('cvRound'), () => go('practice'))),
      option('For a job post', 'Paste a job description and practise what they will really test.', 'Paste a job', jobPost)),
    div('col', h3('Practise one area'), div('row', ['story', 'mobile', 'flutter', 'ai', 'product', 'breadth'].map((t) => btn(TRACKS[t], () => start('drill', t)))))),
    div('col wide g2', card(h2('Your progress'), rows.some(Boolean) ? el('table', {}, el('thead', {}, el('tr', {}, el('th', {}, 'Last five answers'), el('th', { className: 'num' }, 'Answer'), el('th', { className: 'num' }, 'Fluency'))), el('tbody', {}, rows)) : soft('Your scores appear here after your first answer.')),
      card(h2('Your setup'), field('Interviewer voice', voice), soft('Your profile tells the coach what you have really done.'), div('row', btn('Edit my profile', () => call('openProfile')))))),
    d.history.length > 0 && card(h2('Recent answers'), el('ul', { className: 'list' }, d.history.slice(-8).reverse().map((h) => el('li', { className: 'row between' }, div('g1', p(h.question.split('\n')[0]), soft(`${TRACKS[h.track]}, ${h.result.score} out of 100`)), div('row', btn('See feedback', () => result(h)), btn('Retry with a coach', () => coach(h.track, h.question, () => go('practice')))))))));
});
// Every question answered in one area, newest first, so any of them can be answered again.
const past = (track) => load('Loading…', () => call('home'), (d) => {
  const asked = new Map(); for (const h of d.history) if (h.track === track) { const old = asked.get(h.question) || []; asked.delete(h.question); asked.set(h.question, [...old, h]); }
  const rows = [...asked.values()].reverse().map((l) => { const h = l.at(-1), again = () => begin([{ id: h.id, track, text: h.question }]); return el('li', { className: 'row between' }, div('g1', p(h.question, 'strong'), soft(`Last answered on ${day(h.at)}. ${l.length === 1 ? 'Score' : 'Scores, oldest first'}: ${l.map((x) => x.result.score).join(', ')}`)),
    btn('See feedback', () => result(h, null, () => past(track), 'Back to past questions')), btn('Learn', () => study(h.question, track, h.id, h.question, again, () => past(track))), btn('Answer again', again), btn('Retry with a coach', () => coach(track, h.question, () => past(track)))); });
  show(h1(`${TRACKS[track]}: past questions`), card(rows.length ? el('ul', { className: 'list' }, rows) : p('You have not answered one yet. Each question you answer is kept here.')), div('row', btn('Back', () => go('practice'))));
}, () => go('practice'));
function jobPost() {
  const box = el('textarea', { rows: 12 }), error = p('', 'error'), b = btn('Prepare my interview', () => box.value.trim().length < 80 ? (error.textContent = 'Paste the full job description first.') : planned(() => call('jobRound', box.value), () => go('practice')), 'main');
  show(h1('Practise for a job post'), card(field('Paste the full job description', box), error, div('row', b, btn('Back', () => go('practice')))));
}
export const planned = (work, back) => load('Working out what they will really test…', work, (r) => {
  const start = btn('Start five questions', () => begin([...real, ...r.questions], 'mock'), 'main'), box = div('col'); let real = [];
  const alive = show(h1('What they will probably test'), card(bullets(r.expectations)), r.company && card(h2(`Asked at ${r.company} before`), box), div('row', start, btn('Back', back)));
  if (r.company) look();
  // The five questions are ready at once. Real ones join them when the search finds any.
  async function look() {
    box.replaceChildren(soft('Looking for questions candidates posted online. This can take a minute or two. You can start now with the five questions.'));
    try {
      const found = await call('realQuestions', r.company, r.role); if (!alive()) return;
      if (!found.length) return box.replaceChildren(soft('No posted questions found for this company. Your five questions are ready.'));
      real = found; start.textContent = `Start ${real.length + r.questions.length} questions`;
      box.replaceChildren(soft('Posted by candidates, so they may be old or for another role. They come first, then your five.'), el('ul', { className: 'list' }, real.map((q) => el('li', { className: 'col tight' }, p(q.text, 'strong'), div('row', q.about && soft(q.about), btn(`Read it on ${q.site}`, () => call('openAsked', q.url), 'link'))))));
    } catch { if (alive()) box.replaceChildren(soft('The search did not finish. Your five questions are ready.'), div('row', btn('Search again', look))); }
  }
}, back);

// ---- learn the ideas behind a system design question or a coding task
const lessonView = (l, track) => div('col g3', div('col tight', h3('What this question tests'), p(l.tests)),
  l.concepts.map((c) => div('col tight', h3(c.name), p(c.what), p(`Here: ${c.why}`), p(c.example, track === 'code' ? 'pre example code' : 'pre example'), p(`Common mistake: ${c.mistake}`, 'soft'))),
  div('col tight', h3('How to start your next try'), bullets(l.steps)));
// Opens in place, so a half-written answer or a running terminal is not lost.
export function learn(track, id, text, now) {
  const box = div('col'), b = btn('Learn the concepts', async () => {
    box.replaceChildren(soft('Writing your lesson. This can take a minute.'));
    try { box.replaceChildren(lessonView(await busy(b, 'Writing…', () => call('lesson', track, id, text)), track)); b.hidden = true; } catch (e) { box.replaceChildren(p(e.message, 'error')); }
  });
  if (now) b.click();
  return card(h2('Not sure how to answer this?'), soft('Read what the question covers, then try it again.'), div('row', b), box);
}
export const study = (title, track, id, text, again, back) => show(h1(title), think(track, id, text), learn(track, id, text, true), div('row', btn('Try it again', again, 'main'), btn('Back', back)));

// ---- how to think about a question, on the same marks as the score
const approachView = (a, scored) => div('col g3', div('col tight', h3('What the interviewer wants to see'), p(a.expects)),
  div('col tight', h3('Clarify first'), el('ul', { className: 'dots' }, a.clarify.map((c) => el('li', {}, p(c.ask, 'strong'), p(c.why), p(`If it is up to you, say: ${c.assume}`, 'soft'))))),
  div('col tight', h3('Think in this order'), el('ol', { className: 'dots' }, a.think.map((t) => el('li', {}, p(t.ask, 'strong'), p(t.leads))))),
  div('col tight', h3('Build your answer'), soft('Finish each sentence in your own words.'), el('ol', { className: 'dots' }, a.outline.map((o) => el('li', {}, p(o.part, 'strong'), p(o.start))))),
  div('col', h3('What moves a mark from 2 to 4'), scored && soft('The 2 is close to what you said last time.'), Object.entries(a.marks).map(([k, m]) => div('col tight', p(MARKS[k], 'strong'), p(`A 2: ${m.two}`, 'soft'), p(`A 4: ${m.four}`, 'example'), p(m.why)))));
export function think(track, id, text, now, scored) {
  const box = div('col'), b = btn('Show me how to think', async () => {
    box.replaceChildren(soft('Working out how to approach it. This can take a minute.'));
    try { box.replaceChildren(approachView(await busy(b, 'Working…', () => call('approach', track, id, text, now)), scored)); b.hidden = true; } catch (e) { box.replaceChildren(p(e.message, 'error')); }
  });
  return card(h2(scored ? 'How to reach 4 out of 5' : 'How to think about this question'), soft('What to clarify, the order to think in, and what a 4 sounds like. You still build the answer yourself.'), div('row', b), box);
}

// ---- the full answer to a coding task, with the tests it passed
export const answerPage = (title, id, due, back) => load('Writing the answer and running its tests. This can take a few minutes, and you can leave this page.', () => call('answer', id), (a) => {
  const note = p('', 'soft');
  show(h1(title), due && p(`This task comes back as a new one on or after ${day(`${due}T12:00`)}.`, 'note'),
    a.saved && p(`Saved in your task folder as ${a.saved.join(' and ')}. Your own files are not changed.`, 'note'),
    card(h2('The idea'), p(a.idea), h3('How it works'), bullets(a.steps)),
    card(h2('The answer'), soft(a.files[0]), p(a.solution, 'pre example code')),
    card(h2('Its tests'), soft(a.files[1]), p(a.tests, 'pre example code'), p(a.passed ? 'I ran these tests, and they all passed.' : 'Not all of these tests passed when I ran them, so read this answer with care.', a.passed ? 'note' : 'error'), p(a.output, 'pre example code')),
    card(h2('What to say about it'), bullets(a.choices)),
    div('row', btn('Open in editor', () => call('openEditor', id).catch((e) => { note.className = 'error'; note.textContent = e.message; })), btn('Learn the concepts', () => study(title, 'code', id, '', () => go('coding', id), () => answerPage(title, id, due, back))), btn('Back', back)), note);
}, back);

// ---- retry with a coach: every try is scored, then the coach says what to think about next. It never writes the answer.
const marksView = (marks, old) => el('ul', { className: 'marks' }, Object.entries(marks).map(([k, v]) => el('li', { className: 'col tight' }, div('row between', el('span', {}, MARKS[k]), el('span', { className: 'soft' }, `${v} of 5${old && old[k] !== v ? `, was ${old[k]}` : ''}`)), el('div', { className: 'five', 'aria-hidden': 'true' }, [1, 2, 3, 4, 5].map((i) => el('i', { className: i <= v ? 'on' : '' }))))));
const nextView = (g) => div('col g3', g.better && p(g.better, 'note'), div('col tight', h3(`Work on this next: ${MARKS[g.focus]}`), p(g.gap)),
  g.learn && div('col tight', h3('An idea you need'), p(g.learn, 'pre example')),
  div('col tight', h3('Ask yourself'), el('ol', { className: 'dots' }, g.questions.map((q) => el('li', {}, p(q.ask, 'strong'), p(q.hint))))),
  div('col tight', h3('Keep this'), bullets(g.keep)), div('col tight', h3('Order for your next try'), el('ol', { className: 'dots' }, g.plan.map((x) => el('li', {}, x)))));
export const coach = (track, question, back) => load('Opening your tries…', () => call('coachOpen', track, question), (d) => coachPage(d, back), back);
function coachPage(d, back) {
  const { runs, track, question } = d, now = runs.at(-1), old = runs.at(-2), box = div('col'), row = div('row'), ready = Object.values(now.marks).every((v) => v >= 4), best = Math.max(...runs.map((r) => r.score));
  const again = (g) => turn({ mode: 'coach', list: [{ id: d.id }], i: 0, done: [], coach: { d, g, back } }, { id: d.id, track, question, turns: [] }, track === 'code' ? WALK : question);
  const alive = show(h1('Retry with a coach'), p(question.split('\n')[0], 'strong'),
    card(div('row between', h2(runs.length === 1 ? `You start from ${now.score} out of 100` : `Try ${runs.length - 1}: ${now.score} out of 100`), runs.length > 1 && soft(`All scores: ${runs.map((r) => r.score).join(', ')}. Best: ${best}.`)), marksView(now.marks, old?.marks), el('details', {}, el('summary', {}, 'What you said'), div('col', p(now.answer, 'pre')))),
    ready && p(track === 'code' ? 'Every mark is 4 or more. When you do this task again from Coding, explain it without help. That score counts in your progress.' : 'Every mark is 4 or more. Now answer it without help, as in a real interview. That score counts in your progress.', 'note'),
    card(h2('Your coach'), box), row);
  const buttons = (g) => row.replaceChildren(...[g && btn('Try again', () => again(g), ready ? '' : 'main'), ready && track !== 'code' && btn('Answer without help', () => begin([{ id: d.id, track, text: question }]), 'main'), btn('Back', back)].filter(Boolean));
  async function look() {
    box.replaceChildren(soft('Reading your answer. This can take a minute.')); buttons(null);
    try { const g = await call('coachNext', track, question); if (!alive()) return; box.replaceChildren(nextView(g)); buttons(g); }
    catch (e) { if (alive()) box.replaceChildren(p(e.message, 'error'), div('row', btn('Ask the coach again', look))); }
  }
  look();
}

// ---- one question
const WALK = 'Walk me through your solution. What were your main decisions, and what would you change before real users relied on it?';
export const begin = (list, mode = 'drill') => ask({ list, mode, i: 0, done: [] });
function ask(run) { const q = run.list[run.i]; turn(run, { id: q.id, track: q.track, question: q.text, article: q.article, turns: [] }, q.text); }
export const explainCode = (item) => turn({ list: [{ id: item.id }], mode: 'drill', i: 0, done: [] }, item, WALK);

function turn(run, item, question) {
  const n = item.turns.length, max = run.coach ? 1 : { design: 4, code: 3 }[item.track] || 2, [before, cover] = help(item.track);
  const box = el('textarea', { placeholder: 'Your words appear here while you speak. You can also type.' }), wrap = div('answer', box), bar = el('i'), state = p('Opening your microphone…', 'strong'), pickMic = el('select', { 'aria-label': 'Microphone' }), fix = div('row');
  const hint = p('', 'soft'), error = p('', 'error'), say = div('say'), takes = { text: [], spoken: 0, pauses: 0 };
  const submit = btn('Submit my answer', done, 'main large'), clear = btn('Start over', () => { box.value = ''; Object.assign(takes, { text: [], spoken: 0, pauses: 0 }); buttons(); box.focus(); });
  let mic = null, job = null, stopping = false, held = false, timer = null, silentSince = Date.now(), peak = 0, last = '';
  const alive = show(div('row between', soft(`${TRACKS[item.track]}${run.list.length > 1 ? `, question ${run.i + 1} of ${run.list.length}` : ''}${n ? `, follow-up ${n}` : ''}`), btn(run.coach ? 'Back to your coach' : 'Leave practice', () => run.coach ? coach(item.track, item.question, run.coach.back) : go('practice'), 'link')),
    card(div('row top wide', FACE(), div('col g3', el('h1', { style: 'font-size:28px' }, question), div('row', btn('Hear it again', () => { speak(question); box.focus(); }, 'link')))),
      div('row wide mic', div('g1', pickMic), div('g1 col tight', state, div('level', bar), fix)),
      div('col', el('label', {}, 'Your answer', wrap), say, error), div('row', submit, clear, n > 0 && btn('Skip and score', () => score()))),
    run.coach ? card(h2('From your coach'), nextView(run.coach.g), el('details', {}, el('summary', {}, 'What you said last time'), div('col', p(run.coach.d.runs.at(-1).answer, 'pre'), div('row', btn('Put it in the box to edit', () => { if (box.readOnly) return; box.value = run.coach.d.runs.at(-1).answer; buttons(); box.focus(); }))))) : div('row wide top', div('col g1', h2('Before you speak'), soft(before)), div('col g1', h2('Try to cover'), bullets(cover))),
    run.mode !== 'mock' && !run.coach && think(item.track, item.id, item.question, n || item.code ? { question, turns: item.turns } : null),
    item.track === 'design' && learn('design', item.id, item.question));

  function buttons() {
    say.classList.toggle('on', Boolean(job)); wrap.classList.toggle('on', Boolean(job)); box.readOnly = Boolean(job); submit.disabled = clear.disabled = Boolean(job) || !box.value.trim();
    if (stopping) say.replaceChildren(p('Finishing your last words…', 'strong'));
    else if (job) say.replaceChildren(p('Listening. Take your time.', 'strong'), held ? p('Let go of the space bar to stop') : btn('Stop', stop, 'main'));
    else say.replaceChildren(el('kbd', {}, 'Space'), p('Hold the space bar and speak', 'strong'), soft('or'), btn([icon('practice'), 'Start speaking'], () => start(0)), hint);
  }
  async function start(preroll) {
    if (job || stopping || !alive()) return; error.textContent = ''; hint.textContent = '';
    if (!mic) { error.textContent = 'The microphone is not ready. Check the message above, or type your answer.'; return; }
    const base = box.value.trimEnd(); const put = (t) => { box.value = base && t ? `${base} ${t}` : base || t; box.scrollTop = box.scrollHeight; };
    job = { put, base, talk: dictate(mic, (t) => { if (alive()) put(t); }, preroll) }; buttons();
  }
  async function stop() {
    if (!job || stopping) return; const j = job; stopping = true; buttons();
    try { const r = await (await j.talk).finish(); if (!alive()) return; j.put(r.text); if (r.text) { takes.text.push(r.text); takes.spoken += r.timing.spokenSeconds; takes.pauses += r.timing.longPauses; } else error.textContent = 'I could not hear any words. Check your microphone and try again.'; }
    catch (e) { if (alive()) error.textContent = e.message; }
    finally { job = null; stopping = held = false; if (alive()) { buttons(); box.focus(); } }
  }
  // A quick tap types a space. Holding the bar starts dictation and takes that space back.
  const down = (e) => {
    if (e.code !== 'Space') { clearTimeout(timer); timer = null; return; }
    const typing = e.target === box; if (!typing && /^(BUTTON|SELECT|INPUT|TEXTAREA)$/.test(e.target.tagName)) return;
    if (!typing || e.repeat || job || stopping) e.preventDefault();
    if (e.repeat || job || stopping || timer) return;
    const was = box.value, a = box.selectionStart;
    timer = setTimeout(() => { timer = null; held = true; if (typing) { box.value = was; box.setSelectionRange(a, a); } start(5); if (!job) held = false; }, 300);
  };
  const up = (e) => { if (e.code !== 'Space') return; if (timer) { clearTimeout(timer); timer = null; if (e.target !== box) hint.textContent = 'Keep the bar pressed while you speak.'; } else if (held) stop(); };
  const away = () => { clearTimeout(timer); timer = null; if (held) stop(); };
  document.addEventListener('keydown', down); document.addEventListener('keyup', up); window.addEventListener('blur', away); box.addEventListener('input', buttons);

  const meter = (l) => {
    if (!alive()) return; bar.style.transform = `scaleX(${Math.min(1, l * 7)})`; peak = Math.max(peak * 0.97, l); if (l > 0.0004) silentSince = Date.now();
    const text = Date.now() - silentSince > 3000 ? 'No sound from this microphone. Choose another one.' : peak > 0.015 ? 'We can hear you' : 'Say something to test it'; if (text !== last) state.textContent = last = text;
  };
  let opening = 0;
  async function connect(id) {
    const mine = ++opening; mic?.close(); mic = null; last = ''; state.textContent = 'Opening your microphone…'; fix.replaceChildren();
    try {
      const m = await openMic(id, meter); if (!alive() || mine !== opening) return m.close();
      mic = m; silentSince = Date.now(); const list = await inputs();
      pickMic.replaceChildren(...list.map((d) => el('option', { value: d.deviceId }, d.label || 'Microphone'))); pickMic.value = list.find((d) => d.deviceId === m.id)?.deviceId || list.find((d) => m.label.includes(d.label))?.deviceId || list[0]?.deviceId || '';
      m.onEnd(() => { if (alive()) connect(''); });
    } catch (e) { if (!alive() || mine !== opening) return; state.textContent = e.message; fix.replaceChildren(e.denied && btn('Open Mac settings', () => call('micSettings')), btn('Try again', () => connect(id))); }
  }
  pickMic.onchange = () => { localStorage.mic = pickMic.value; if (!job) connect(pickMic.value); };
  onLeave(() => { clearTimeout(timer); document.removeEventListener('keydown', down); document.removeEventListener('keyup', up); window.removeEventListener('blur', away); job?.talk.then((t) => t.cancel()).catch(() => {}); opening++; mic?.close(); });
  buttons(); box.focus(); connect(localStorage.mic || ''); speak(question); call('warmUp').catch((e) => { if (alive()) error.textContent = `${e.message} You can still type your answer.`; });

  async function done() {
    item.turns.push({ question, answer: box.value.trim(), heard: takes.text.join(' '), timing: { spokenSeconds: takes.spoken, longPauses: takes.pauses } });
    if (run.coach) return load('Scoring your try…', () => call('coachTry', item.track, item.question, item.turns[0]), (d) => coachPage(d, run.coach.back), () => coach(item.track, item.question, run.coach.back));
    if (item.turns.length >= max) return score();
    load('The interviewer is thinking…', () => call('followUp', item), (q) => turn(run, item, q), () => score());
  }
  function score() { run.mode === 'mock' ? mock(run, item) : single(run, item); }
}

// Rate yourself first: seeing the gap between your view and the interviewer's is part of the practice.
function guess(text, onPick) {
  const seg = div('seg', ['Weak', 'Below the bar', 'Okay', 'Strong', 'Excellent'].map((t, i) => { const b = btn(t, () => { seg.querySelectorAll('button').forEach((x) => x.setAttribute('aria-pressed', x === b)); onPick(i + 1); }); b.setAttribute('aria-pressed', 'false'); return b; }));
  return card(h2(text), seg);
}
async function single(run, item) {
  let self = null, r = null; const wait = soft('Scoring your answer…'), see = div('row');
  const work = call('evaluate', item), alive = show(h1('How do you think it went?'), guess('Choose before you see the score', (n) => { self = n; ready(); }), wait, see);
  const ready = () => { if (!r) return; wait.textContent = self ? '' : 'Your score is ready.'; if (self) open(); else see.replaceChildren(btn('See my score', open, 'main')); };
  const open = () => { if (!alive()) return; if (self) { r.self = self; call('rate', r.at, self).catch(() => {}); } result(r, run); };
  try { r = await work; if (alive()) ready(); } catch (e) { if (alive()) { wait.replaceWith(p(e.message, 'error')); see.replaceChildren(btn('Try again', () => single(run, item), 'main')); } }
}
function mock(run, item) {
  const entry = { item, work: null, score: null }; const go2 = () => { entry.work = call('evaluate', item).then((h) => ({ h }), (e) => ({ e })); }; entry.retry = go2; go2(); run.done.push(entry);
  if (run.i + 1 < run.list.length) { run.i++; return ask(run); }
  summary(run);
}
async function summary(run) {
  let self = null; const alive = show(h1('That was the last question'), guess('How do you think the interview went?', (n) => { self = n; }), soft('Scoring your answers…'));
  const all = await Promise.all(run.done.map((d) => d.work)); if (!alive()) return;
  const good = all.filter((x) => x.h).map((x) => x.h), mean = average(good.map((h) => h.result.score)), worst = [...good].sort((a, b) => a.result.score - b.result.score)[0];
  const again = (h) => begin([{ id: h.id, track: h.track, text: h.question }]);
  show(h1(mean === null ? 'Your answers are not scored yet' : `You scored ${mean} out of 100`), self && mean !== null && soft(compare(self, mean)),
    worst && el('section', { className: 'sun col' }, h2('Start with your weakest answer'), p(worst.question, 'strong'), bullets(worst.result.fixes), div('row', btn('Answer it again', () => again(worst), 'main'), btn('See feedback', () => result(worst, null, () => redraw())))),
    card(h2('Every answer'), el('ul', { className: 'list' }, run.done.map((d, i) => { const { h, e } = all[i]; return el('li', { className: 'row between' }, div('g1', p(d.item.question), h ? soft(`${h.result.score} out of 100. ${h.result.verdict}`) : p(e.message, 'error')), h ? btn('See feedback', () => result(h, null, () => redraw())) : btn('Score it again', () => { d.retry(); summary(run); })); }))),
    div('row', btn('Finish', () => go('today'), 'main')));
  function redraw() { summary(run); }
}
const compare = (self, score) => { const theirs = Math.round(score / 25) + 1, gap = self - theirs; return Math.abs(gap) < 1 ? 'Your own rating matches the score. You judge your answers well.' : gap > 0 ? 'You rated yourself higher than the score. Read the fixes carefully.' : 'You rated yourself lower than the score. You did better than you felt.'; };

// ---- feedback
export function result(h, run, back, backText = 'Back to the interview') {
  const r = h.result, d = h.delivery, more = run && run.i + 1 < run.list.length, fillers = Object.entries(d.fillers).map(([k, v]) => `“${k}” ${v === 1 ? 'once' : `${v} times`}`).join(', ');
  const pace = d.wpm < 115 ? 'Try to speak a little faster.' : d.wpm > 170 ? 'Slow down a little.' : 'That is a comfortable pace.';
  const listen = btn('Hear this answer', async () => { if (listen.textContent === 'Stop') return quiet(); listen.textContent = 'Stop'; await speak(r.betterAnswer); listen.textContent = 'Hear this answer'; });
  const num = (v, t) => div('', p(v === null ? 'None' : `${v}`, 'big num'), soft(t));
  show(soft(h.question.split('\n')[0]), h1(r.verdict),
    div('row wide stretch', el('section', { className: 'card col g1', style: 'gap:18px' }, div('row wide', num(r.score, 'Answer, out of 100'), num(d.score, d.score === null ? 'Fluency: speak longer' : 'Fluency, out of 100')),
      h.before !== null && h.before !== undefined && p(`Last time you scored ${h.before}.`, 'fit'), h.self && soft(compare(h.self, r.score)),
      el('ul', { className: 'marks' }, Object.entries(r.marks).map(([k, v]) => el('li', { className: 'col tight' }, div('row between', el('span', {}, MARKS[k]), el('span', { className: 'soft' }, `${v} of 5`)), el('div', { className: 'five', 'aria-hidden': 'true' }, [1, 2, 3, 4, 5].map((i) => el('i', { className: i <= v ? 'on' : '' }))))))),
    el('section', { className: 'sun col g2' }, h2('Fix these first'), bullets(r.fixes), div('row', btn('Retry with a coach', () => coach(h.track, h.question, () => result(h, run, back, backText)))), h.track !== 'code' && div('row', btn('Answer it again', () => begin([{ id: h.id, track: h.track, text: h.question }]), 'main')), h.track === 'code' && div('row', btn('Try this task again', () => go('coding', h.id), 'main'), btn('See the answer', () => answerPage(h.question.split('. ')[0], h.id, null, () => result(h, run, back, backText)))))),
    think(h.track, h.id, h.question, null, true),
    (h.track === 'design' || h.track === 'code') && learn(h.track, h.id, h.question),
    h.check && card(h2(h.check.passed ? 'Your check.sh passed' : 'Your check.sh failed'), p(h.check.output || 'No output', 'pre soft')),
    div('row wide stretch', el('section', { className: 'card col g2' }, h2('A stronger answer'), p(r.betterAnswer, 'pre'), div('row', listen), r.strengths.length > 0 && [h3('What worked'), bullets(r.strengths)]),
      el('section', { className: 'card col g1' }, h2('How you spoke'), d.score === null ? p('Speak for at least half a minute to get a fluency score.') : p(`${d.wpm} words a minute. ${pace}`), d.score !== null && p(`${fillers ? `You said ${fillers}.` : 'No filler words.'} ${d.longPauses ? `You paused for more than two seconds ${plural(d.longPauses, 'time')}.` : 'No long pauses.'}`),
        r.phrasing.map((x) => div('col tight', soft('You said'), p(x.said), soft('More natural'), p(x.better, 'strong'))))),
    r.thinking && card(h2('What the interviewer was thinking'), p(r.thinking)),
    div('row between', div('g2', soft('The interviewer asks next'), p(r.followUp, 'strong')), h.track !== 'code' && btn('Answer the follow-up', () => begin([{ id: `${h.id}+`, track: h.track, text: r.followUp }]))),
    div('row', more ? btn('Next question', () => { run.i++; ask(run); }, 'main') : btn(back ? backText : 'Done', back || (() => go('today')), 'main')));
}
