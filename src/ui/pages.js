import { el, div, card, h1, h2, h3, p, soft, btn, bullets, field, icon, PICTURE, TRACKS, average, ago, day, clock, call, show, load, busy, onLeave, go, routes, plural } from './dom.js';
import { begin, planned, explainCode, result, learn, think, study, answerPage } from './practice.js';
const toast = (node, e) => { node.textContent = e.message; node.className = 'error'; };
const prepare = (id) => planned(() => call('interviewPlan', id), () => go('interviews'));

// ---- today
routes.today = () => load('Loading…', () => call('home'), (d) => {
  const next = d.interviews.filter((i) => i.at && i.at + i.minutes * 6e4 > Date.now() && i.stage !== 'Closed').sort((a, b) => a.at - b.at)[0];
  const did = (...t) => d.history.some((h) => h.date === d.today && t.includes(h.track)), last = d.history.at(-1);
  const step = (ic, title, text, done, b) => el('li', { className: 'row' }, div('ic', icon(ic)), div('g1', title, soft(done ? 'Done today' : text)), b);
  const now = d.plan?.days.find((x) => x.date === d.plan.current), running = now && !d.plan.finished;
  const reading = p('One short article', 'strong'), read = btn('Read', () => go('feed')), list = div('', soft('Looking for jobs…'));
  const areas = Object.keys(TRACKS).map((k) => [k, average(d.history.filter((h) => h.track === k).slice(-5).map((h) => h.result.score))]).filter(([, v]) => v !== null).sort((a, b) => a[1] - b[1]);
  const soon = next && new Date(next.at).toDateString() === new Date().toDateString();
  const alive = show(el('section', { className: 'hero row wide between' }, div('col g3', h1(next ? `Your next interview is ${soon ? 'today' : `on ${day(next.at)}`} at ${clock(next.at)}` : 'Ready for today’s practice?'), p(next ? [next.company, next.role, next.round, `${next.minutes} minutes`].filter(Boolean).join(', ') : 'Listen to a question, answer aloud and see what to fix.')),
      next ? btn('Practise for this interview', () => prepare(next.id), 'yellow') : btn('Start a mock interview', async () => begin(await call('start', 'round'), 'mock'), 'yellow')),
    div('row wide top', el('section', { className: 'card g3' }, h2('Today’s plan'), el('ol', { className: 'list', style: 'margin-top:14px' },
      running && step('plan', p(`Day ${now.number}: ${now.topic}`, 'strong'), d.today < now.on ? `Starts on ${day(new Date(`${now.on}T00:00`))}` : `${now.blocks.length - now.left} of ${now.blocks.length} steps done`, !now.left, btn('Open', () => go('plan'), 'main')),
      step('feed', reading, 'Then three questions about it', did('reading'), read),
      step('practice', p('One system design question', 'strong'), '15 minutes, spoken answer', did('design'), btn('Start', async () => begin(await call('start', 'design')))),
      step('coding', p(d.coding ? d.coding.task.title : 'One coding round', 'strong'), d.coding ? (d.coding.pausedAt ? 'Paused' : 'In progress') : '40 minutes, with or without AI', did('code'), btn(d.coding ? 'Continue' : 'Open', () => go('coding'))))),
    div('col wide g2', card(div('row between', h2('New jobs for you'), btn('See all', () => go('jobs'), 'link')), list),
      card(h2('Work on this next'), last ? [p(last.result.fixes[0] || last.result.verdict), areas.length > 1 && soft(`Your weakest area so far is ${TRACKS[areas[0][0]]}, at ${areas[0][1]} out of 100.`), div('row', btn('See your last answer', () => result(last), 'link'))] : soft('Answer one question and your first fix appears here.')))));
  call('feed').then((f) => { if (alive()) reading.textContent = `Read: ${f.pick.title}`; }).catch(() => {});
  call('jobs').then((r) => { if (alive()) list.replaceChildren(el('ul', { className: 'list' }, [...r.jobs].sort((a, b) => b.matches.length - a.matches.length || b.at - a.at).slice(0, 3).map((j) => el('li', { className: 'col tight' }, p(j.role, 'strong'), soft(`${j.company}, ${j.place}`), j.matches.length > 0 && p(`Matches ${j.matches.join(', ')}`, 'fit'))))); }).catch((e) => { if (alive()) list.replaceChildren(p(e.message, 'error')); });
});

// ---- coding
// `again` is the id of a past task to start afresh.
routes.coding = (again) => again ? load('Setting up your folder…', () => call('startCode', null, again), round, () => go('coding')) : load('Loading…', () => call('coding'), (c) => c ? round(c) : show(h1('Coding round'), p('You build something small in a real terminal, then explain it aloud and answer questions about it.'),
  div('row wide stretch', [[false, 'Without AI', 'Most companies still check that you can code alone. AI tools are blocked in this terminal.'], [true, 'With AI', 'Newer interviews let you use Claude. They judge how you direct it, check it and explain it.']].map(([ai, t, d]) => el('section', { className: 'card col g1' }, h2(t), p(d), div('row', btn(`Start ${t.replace("With", "with")}`, () => load('Setting up your folder…', () => call('startCode', ai), round, () => go('coding')), 'main'))))), div('row', btn('Past tasks', pastTasks))));
const pastTasks = () => load('Loading…', () => call('codeTries'), (list) => show(h1('Past coding tasks'), p('Try again gives you an empty folder and a new timer. Your earlier code stays in its own folder.'),
  card(list.length ? el('ul', { className: 'list' }, list.map((t) => el('li', { className: 'row between' }, div('g1', p(t.title, 'strong'), soft([`${t.ai ? 'With AI' : 'Without AI'}. Last tried on ${day(t.at)}.`, t.scores.length > 0 && `${t.scores.length === 1 ? 'Score' : 'Scores, oldest first'}: ${t.scores.join(', ')}.`, t.unfinished > 0 && `${plural(t.unfinished, 'try', 'tries')} not finished.`, t.gave?.due && `You gave up. It comes back as a new task on or after ${day(`${t.gave.due}T12:00`)}.`].filter(Boolean).join(' '))),
    t.last && btn('See feedback', () => result(t.last, null, pastTasks, 'Back to past tasks')), (t.last || t.gave) && btn('See the answer', () => answerPage(t.title, t.id, t.gave?.due, pastTasks)), btn('Learn', () => study(t.title, 'code', t.id, '', () => go('coding', t.id), pastTasks)), btn('Try again', () => go('coding', t.id))))) : p('You have not tried one yet. Each task you start is kept here.')), div('row', btn('Back', () => go('coding')))), () => go('coding'));
const LANGS = [['kotlin', 'Kotlin'], ['dart', 'Dart'], ['python', 'Python']];
function howTo(ready, ai) {
  const made = p('', 'soft'), langs = LANGS.map(([id, name]) => btn(name, async () => {
    try { const f = await call('setUp', id); langs.forEach((b) => { b.hidden = true; }); made.className = 'soft'; made.textContent = `Your files are ready: write your answer in ${f[0]} and your tests in ${f[1]}. Choose Open in editor to start.`; } catch (e) { toast(made, e); }
  }));
  if (ready) { langs.forEach((b) => { b.hidden = true; }); made.textContent = 'Your files are set up.'; }
  return el('details', { className: 'card', open: !ready }, el('summary', {}, 'How this works'), div('col', el('ol', { className: 'dots' }, [
    'Set up your files: choose a language below. You get one file for your answer and one for your tests.',
    'Choose Open in editor and write your code there, like normal work. The terminal is only for running commands, so you can ignore it.',
    'Choose Run my tests as often as you like. The first test fails until you write your own.',
    'Choose Finish and explain my code. Then you explain your decisions aloud.'].map((x) => el('li', {}, x))),
    !ai && soft('This round is without AI, so turn off AI suggestions in your editor too.'), div('row', langs), made));
}
function askBox(old) {
  const list = div('col g3'), add = (d) => list.append(div('col tight', p(d.q, 'strong'), p(d.answer, 'pre'), d.example && p(d.example, 'pre example code'))), note = p('', 'soft');
  const input = el('textarea', { rows: 2, placeholder: 'For example: what should happen with a bad event?', 'aria-label': 'Your question about the task' });
  const send = btn('Ask', async () => { note.className = 'soft'; note.textContent = ''; try { add(await busy(send, 'Asking…', () => call('doubt', input.value))); input.value = ''; } catch (e) { toast(note, e); } });
  old.forEach(add);
  return card(h2('Ask the interviewer'), soft('Ask what the task means or what the interviewer wants. You will not get the solution here.'), list, input, div('row', send), note);
}
async function round(c) {
  const help = await call('codeHelp');
  const t = c.task, box = div('screen'), time = p('', 'soft num'), note = p('', 'soft'), [brief, cover] = t.brief.split('\n\nCover: ');
  const output = p('', 'pre example code'); output.hidden = true;
  const run = btn('Run my tests', async () => { note.className = 'soft'; note.textContent = 'Running your tests…'; try { const r = await busy(run, 'Running…', () => call('runTests')); note.textContent = r.passed ? 'Your tests passed.' : 'Your tests did not pass yet.'; output.textContent = r.output.trim() || 'No output.'; output.hidden = false; } catch (e) { toast(note, e); } });
  const sure = card(h2('Give up on this task?'), p('This round ends and you see a full answer with its tests. Your code stays in its folder. The task comes back as a new one in 3 to 5 days.'), div('row',
    btn('Give up and see the answer', async () => { try { const g = await call('giveUp'); answerPage(g.title, g.id, g.due, () => go('coding')); } catch (e) { toast(note, e); } }, 'main'), btn('Keep trying', () => { sure.hidden = true; }))); sure.hidden = true;
  const finish = btn('Finish and explain my code', async () => { note.className = 'soft'; note.textContent = 'Running check.sh…'; try { const item = await busy(finish, 'Checking your code…', () => call('finishCode')); if (alive()) explainCode(item); } catch (e) { if (alive()) toast(note, e); } }, 'main');
  const hold = btn('Pause', async () => { try { c = await busy(hold, c.pausedAt ? 'Starting…' : 'Pausing…', () => call('pauseCode', !c.pausedAt)); if (!alive()) return; since = Date.now(); paint(); if (!c.pausedAt) term.focus(); } catch (e) { if (alive()) toast(note, e); } });
  const how = howTo(help.ready, t.ai), ask = askBox(help.doubts), editor = btn('Open in editor', () => call('openEditor').catch((e) => toast(note, e)));
  const work = div('row stretch', el('section', { className: 'card col', style: 'flex:1 1 260px' }, h2('The task'), p(brief), cover && [h3('Cover these cases'), p(cover[0].toUpperCase() + cover.slice(1))], p(t.ai ? 'AI tools are on: type claude. You must be able to explain and defend every part.' : 'AI tools are off in this terminal.', 'note'),), div('term', box));
  const alive = show(div('row between', div('', h1(t.title), time), div('row', hold, el('span', { className: 'note strong' }, t.ai ? 'With AI' : 'Without AI'))),
    how, work,
    div('row between', div('row', editor, run, finish, btn('Open the folder', () => call('openFolder')), btn('Restart terminal', () => start())), div('row', btn('Give up', () => { sure.hidden = false; sure.scrollIntoView({ block: 'nearest' }); }, 'link'), btn('Drop this task', async () => { await call('dropCode'); go('coding'); }, 'link'))), sure, note, output, ask, think('code', t.id), learn('code', t.id));
  let since = Date.now();
  const tick = () => { time.textContent = `${Math.floor((c.spent + (c.pausedAt ? 0 : Date.now() - since)) / 6e4)} of ${t.minutes} minutes used${c.pausedAt ? '. Paused: choose Resume to continue.' : ''}`; }; const timer = setInterval(tick, 5000);
  // While paused, the task and its tools wait too, so the time stays honest.
  const paint = () => { hold.textContent = c.pausedAt ? 'Resume' : 'Pause'; hold.className = c.pausedAt ? 'main' : ''; [how, work, editor, run, ask].forEach((n) => { n.inert = Boolean(c.pausedAt); }); tick(); }; paint();
  const term = new Terminal({ fontFamily: 'Menlo, monospace', fontSize: 14, lineHeight: 1.3, cursorBlink: true, theme: { background: '#10211F', foreground: '#DCEBE8' } }), fit = new FitAddon.FitAddon();
  term.loadAddon(fit); term.open(box); fit.fit(); term.onData((x) => window.term.send(x)); window.term.onData((x) => term.write(x));
  const start = async () => { term.reset(); try { await call('openTerm', term.cols, term.rows); term.focus(); } catch (e) { toast(note, e); } };
  const size = new ResizeObserver(() => { fit.fit(); window.term.size(term.cols, term.rows); }); size.observe(box);
  onLeave(() => { clearInterval(timer); size.disconnect(); term.dispose(); call('closeTerm').catch(() => {}); }); start();
}

// ---- jobs
routes.jobs = () => load('Looking for jobs. The first time takes up to a minute…', () => call('jobs'), (d) => drawJobs(d));
function drawJobs(d, was = {}) {
  let kind = was.kind || 'All', id = null; const list = div('col'), side = el('section', { className: 'card col g3', style: 'gap:18px' }), note = p('', 'soft');
  const q = el('input', { type: 'search', placeholder: 'Search by role, company or place', 'aria-label': 'Search jobs', value: was.text || '', oninput: () => draw() });
  const count = {}; d.jobs.forEach((j) => j.areas.forEach((a) => { count[a] = (count[a] || 0) + 1; })); const last = (a) => (a === 'Remote' ? 0 : a.startsWith('India') ? 2 : 1);
  const city = el('select', { 'aria-label': 'Place', style: 'width:auto', onchange: () => { localStorage.place = city.value; draw(); } }, el('option', { value: '' }, 'All places'), Object.keys(count).sort((a, b) => last(a) - last(b) || count[b] - count[a]).map((a) => el('option', { value: a }, `${a} (${count[a]})`)));
  city.value = count[localStorage.place] ? localStorage.place : '';
  const tabs = ['All', 'Mobile + AI', 'Product', 'AI engineer', 'Saved'].map((k) => btn(k, () => { kind = k; draw(); }));
  const check = btn('Refresh', async () => { try { const r = await busy(check, 'Looking for jobs…', () => call('jobs', true)); if (alive()) drawJobs(r, { kind, text: q.value }); } catch (e) { if (alive()) toast(note, e); } }, 'main');
  const alive = show(div('row between', div('', h1('Jobs that fit you'), soft(`${plural(d.jobs.length, 'open job')} in India or remote. Updated ${ago(d.at)}${d.fresh ? `, ${d.fresh} new` : ''}.${d.stale ? ' The latest refresh failed.' : ''}${d.failed ? ` ${plural(d.failed, 'site')} did not answer.` : ''}`)), div('row', check, btn('Choose companies', () => call('editBoards')))),
    div('row', div('g1', q), city), div('seg', tabs), note, div('row wide top', el('section', { className: 'g2 jobs', 'aria-label': 'Results' }, list), side));
  function draw() {
    tabs.forEach((b) => b.setAttribute('aria-pressed', b.textContent === kind)); const w = q.value.trim().toLowerCase();
    const found = d.jobs.filter((j) => (kind === 'All' || (kind === 'Saved' ? j.saved : j.kind === kind)) && (!city.value || j.areas.includes(city.value)) && `${j.role} ${j.company} ${j.place}`.toLowerCase().includes(w));
    list.replaceChildren(...(found.length ? found.map((j) => { const b = el('button', { type: 'button', className: 'pick', onclick: () => { [...list.children].forEach((x) => x.setAttribute('aria-pressed', x === b)); open(j); } }, p(j.role, 'strong'), soft(`${j.fresh ? 'New. ' : ''}${j.company}, ${j.place}`), (j.fit || j.matches.length > 0) && p(j.fit ? j.fit.fit : `Matches ${j.matches.join(', ')}`, 'fit')); b.setAttribute('aria-pressed', j.id === id); return b; }) : [p(kind === 'Saved' && !w && !city.value ? 'Jobs you save appear here.' : 'No jobs match. Try a shorter search, another place or All.')]));
    if (!found.some((j) => j.id === id)) { if (found[0]) { list.firstChild.setAttribute('aria-pressed', 'true'); open(found[0]); } else { id = null; side.hidden = true; } }
  }
  function open(j) {
    id = j.id; side.hidden = false; const text = p('Loading the description…', 'pre soft'), fit = div('col');
    const drawFit = () => fit.replaceChildren(...(j.fit ? [p(j.fit.fit, 'fit'), div('row wide top', div('g1 col tight', h3('Why it fits'), p(j.fit.why)), div('g1 col tight', h3('Prepare for this'), p(j.fit.gap))), h3('What they may expect but not say'), p(j.fit.hidden)] : [div('row', ask)]));
    const ask = btn('See how I fit', async () => { try { j.fit = await busy(ask, 'Reading the job…', () => call('jobFit', j.id)); drawFit(); } catch (e) { fit.replaceChildren(p(e.message, 'error'), ask); } }); drawFit();
    const save = btn(j.saved ? 'Saved' : 'Save job', async () => { await call('saveJob', j.id, !j.saved); j.saved = !j.saved; save.textContent = j.saved ? 'Saved' : 'Save job'; });
    side.replaceChildren(div('col tight', h2(j.role), p(`${j.company}, ${j.place}`), soft(`${j.at ? `Posted ${ago(j.at)}` : 'No posting date'}${j.via ? `, found on ${j.via}` : ''}`)), fit, div('row', btn('Practise for this job', () => planned(() => call('jobPlan', j.id), () => go('jobs')), 'main'), btn('Open the job page', () => call('openJob', j.id)), save), soft('You apply yourself on the company site. This app never sends an application.'), text);
    call('jobAbout', j.id).then((t) => { if (alive() && id === j.id) text.textContent = t.split('\n\n').slice(1).join('\n\n') || 'No description was given. Open the job page.'; }).catch(() => { text.textContent = 'The description could not be loaded. Open the job page.'; });
  }
  draw();
}

// ---- interviews
const STAGES = ['Applied', 'First call', 'Interviews', 'Offer', 'Closed'];
routes.interviews = () => load('Loading…', () => call('home'), ({ interviews: all }) => {
  const found = card(h2('From your Google Calendar'), soft('Checking…'));
  const coming = all.filter((i) => i.at && i.at + i.minutes * 6e4 > Date.now() && i.stage !== 'Closed').sort((a, b) => a.at - b.at);
  show(div('row between', h1('Your interviews'), div('row', btn('Add from an email or invite', paste, 'main'), btn('Add by hand', () => form({})))),
    card(h2('Coming up'), coming.length ? el('ol', { className: 'list' }, coming.map((i, n) => el('li', { className: 'row wide' }, div('date', el('div', {}, new Date(i.at).toLocaleDateString('en-GB', { weekday: 'short' })), div('big', `${new Date(i.at).getDate()}`), el('div', {}, new Date(i.at).toLocaleDateString('en-GB', { month: 'short' }))),
      div('g1', p([i.company, i.round].filter(Boolean).join(', '), 'strong'), soft(`${clock(i.at)} to ${clock(i.at + i.minutes * 6e4)}${i.role ? `, ${i.role}` : ''}`)), i.link && btn('Join the call', () => call('openCall', i.id)), btn('Edit', () => form(i)), btn('Prepare', () => prepare(i.id), n ? '' : 'main')))) : soft('No interviews yet. When an invite arrives, paste it here.')), found,
    div('col', h2('Where each application stands'), div('row wide top', STAGES.map((s) => { const l = all.filter((i) => i.stage === s); return div('col', el('p', { className: 'strong', style: 'min-width:150px' }, `${s} `, el('span', { className: 'soft' }, `${l.length}`)), l.map((i) => el('button', { type: 'button', className: 'pick', onclick: () => form(i) }, p(i.company, 'strong'), soft(i.role || i.round || 'Add the role')))); }))));
  calendar(found);
});
async function calendar(box) {
  const put = (...n) => box.replaceChildren(h2('From your Google Calendar'), ...n), off = btn('Disconnect', async () => { await call('unlinkCalendar'); calendar(box); });
  try {
    const { linked, events } = await call('calendar');
    if (!linked) return put(soft('See invites here as soon as they reach your calendar. The app can only read them.'), div('row', btn('Connect Google Calendar', connect)));
    put(events.length ? el('ul', { className: 'list' }, events.map((e) => el('li', { className: 'row wide' }, div('g1', p(e.title || 'No title', 'strong'), soft(`${e.moved ? 'Moved to ' : ''}${new Date(e.at).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })}, ${clock(e.at)}`)), btn(e.moved ? 'Update the time' : 'Add as interview', () => form(e.moved ? e : { ...e, round: e.title, stage: 'Interviews' }))))) : soft('No new events. Interviews you already added are not repeated here.'), div('row', off));
  } catch (e) { put(p(e.message, 'error'), div('row', btn('Try again', () => calendar(box)), off)); }
}
function connect() {
  const address = el('input', { type: 'password', autocomplete: 'off', placeholder: 'https://calendar.google.com/calendar/ical/' }), error = p('', 'error');
  const b = btn('Connect', async () => { error.textContent = ''; try { await busy(b, 'Connecting…', () => call('linkCalendar', address.value)); go('interviews'); } catch (e) { toast(error, e); } }, 'main');
  show(h1('Connect Google Calendar'), card(el('ol', { className: 'steps' }, ['Open Google Calendar on the web, signed in to the account that gets your invites.', 'Open Settings, then choose your calendar in the list on the left.', 'Under Integrate calendar, copy “Secret address in iCal format”.'].map((t) => el('li', {}, t))),
    field('Paste the secret address', address), error, div('row', b, btn('Back', () => go('interviews'))), soft('Anyone with this address can read your calendar, so do not share it. It is saved only on this Mac. To cancel it, reset the address in the same Google settings.')));
}
function paste() {
  const box = el('textarea', { rows: 11 }), error = p('', 'error'), file = el('input', { type: 'file', accept: '.ics,text/calendar', style: 'padding:10px 14px', onchange: async () => { if (file.files[0]) { box.value = await file.files[0].text(); read(); } } });
  const b = btn('Read it', () => read(), 'main');
  const read = async () => { error.textContent = ''; try { const r = await busy(b, 'Reading…', () => call('readInvite', box.value)); if (alive()) form({ ...r, stage: 'Interviews' }); } catch (e) { if (alive()) toast(error, e); } };
  const alive = show(h1('Add from an email or invite'), card(field('Paste the email text', box), field('Or choose a calendar file (.ics)', file), error, div('row', b, btn('Back', () => go('interviews'))), soft('You check every detail before it is saved. A calendar file is read on this Mac. Pasted email text is sent to Claude.')));
}
function form(i) {
  const local = (t) => { const d = new Date(t); return new Date(t - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 16); };
  const f = { company: el('input', { value: i.company || '' }), role: el('input', { value: i.role || '' }), round: el('input', { value: i.round || '', placeholder: 'For example, system design' }), at: el('input', { type: 'datetime-local', value: i.at ? local(i.at) : '' }), minutes: el('input', { type: 'number', min: 5, max: 600, value: i.minutes || 60 }), link: el('input', { value: i.link || '', placeholder: 'https://' }), stage: el('select', {}, STAGES.map((s) => el('option', {}, s))), notes: el('textarea', { rows: 6, value: i.notes || '', placeholder: 'Paste the job description here. The coach uses it to prepare you.' }) };
  f.stage.value = i.stage || 'Applied'; const error = p('', 'error');
  const save = btn('Save', async () => { try { await call('saveInterview', { id: i.id, uid: i.uid, ...Object.fromEntries(Object.entries(f).map(([k, n]) => [k, n.value])), at: f.at.value ? new Date(f.at.value).getTime() : null }); go('interviews'); } catch (e) { toast(error, e); } }, 'main');
  const drop = btn('Remove', () => { if (drop.dataset.sure) return call('dropInterview', i.id).then(() => go('interviews')); drop.dataset.sure = 1; drop.textContent = 'Remove for good?'; });
  show(h1(i.id ? i.company : 'Check the details'), card(i.warning && p(i.warning, 'note strong'), div('fields', field('Company', f.company), field('Role', f.role), field('This round', f.round), field('Date and time', f.at), field('Minutes', f.minutes), field('Stage', f.stage), field('Call link', f.link)), field('Job description and notes', f.notes), error, div('row', save, btn('Cancel', () => go('interviews')), i.id && drop)));
}

// ---- feed
routes.feed = () => load('Loading articles…', () => call('feed'), (d) => {
  let topic = 'All'; const list = el('ul', { className: 'list' }), ask = (a) => load('Reading the article and writing three questions. This takes about half a minute…', () => call('quiz', a.url), (r) => show(h1(r.title), card(h2('In short'), p(r.summary)), div('row', btn('Ask me three questions', () => begin(r.questions), 'main'), btn('Back', () => go('feed')))), () => go('feed'));
  const tabs = ['All', 'Mobile', 'AI', 'Architecture', 'Security', 'Product', 'Yours'].map((t) => btn(t, () => { topic = t; draw(); })), line = (a) => `${a.source}, ${a.topic}, ${ago(a.at)}`;
  const draw = () => { tabs.forEach((b) => b.setAttribute('aria-pressed', b.textContent === topic)); list.replaceChildren(...d.articles.filter((a) => topic === 'All' || a.topic === topic).map((a) => el('li', { className: 'row wide' }, div('g3 col tight', soft(line(a)), p(a.title, 'strong'), a.about && p(a.about)), div('row', btn('Read', () => call('openArticle', a.url)), btn(a.read ? 'Quiz me again' : 'Quiz me', () => ask(a)))))); };
  const own = el('input', { type: 'url', placeholder: 'https://', 'aria-label': 'Article link' }), error = p('', 'error');
  const add = btn('Quiz me on this', async () => { error.textContent = ''; try { const url = await busy(add, 'Opening…', () => call('addArticle', own.value)); if (alive()) ask({ url }); } catch (e) { toast(error, e); } });
  own.onkeydown = (e) => { if (e.key === 'Enter') add.click(); };
  const alive = show(h1('Read a little, then talk about it'), el('section', { className: 'card pickcard' }, PICTURE(), div('col', soft(`Today’s pick. ${line(d.pick)}`), h1(d.pick.title), d.pick.about && p(d.pick.about), div('row', btn('Quiz me', () => ask(d.pick), 'main'), btn('Read the article', () => call('openArticle', d.pick.url))))), card(h2('Found something good elsewhere?'), soft('Paste a link from Slack, X or anywhere else. The coach reads it and asks you about it.'), div('row', div('g1', own), add), error), div('col', div('row between', h2('More for your target roles'), div('seg', tabs)), list)); draw();
});
