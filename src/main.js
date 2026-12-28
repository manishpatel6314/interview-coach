const { app, BrowserWindow, ShareMenu, clipboard, dialog, ipcMain, shell, session, protocol, net, systemPreferences } = require('electron');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path'), { pathToFileURL } = require('node:url');
const pty = require('node-pty');
const store = require('./store'), speech = require('./speech'), coach = require('./coach'), bank = require('./bank'), tasks = require('./tasks');
const workspace = require('./workspace'), jobs = require('./jobs'), feed = require('./feed'), invite = require('./invite'), { measure } = require('./fluency'), cv = require('./cv'), { clean } = require('./tailor'), asked = require('./asked'), prep = require('./plan'), work = require('./work'), models = require('./models');
const { json, save, today, file, WORK, DATA } = store;
const TEST = Boolean(process.env.COACH_TEST), HOUR = 36e5;

const history = () => json('history.json', []), profile = () => store.text('profile.md') + cv.about();
const coding = () => { const c = json('coding.json', null), task = c && tasks.find((t) => t.id === c.id); return task ? { ...c, task, spent: workspace.spent(c) } : null; };

// ---- jobs
const boards = () => json('boards.json', require('./boards')), jobCache = () => json('jobs.json', null), saved = () => json('saved.json', []);
const SKILLS = ['Flutter', 'Dart', 'Kotlin', 'Android', 'iOS', 'Swift', 'Jetpack Compose', 'React Native', 'TypeScript', 'Python', 'Rust', 'MCP', 'LLM', 'RAG', 'agents', 'Postgres', 'SQLite', 'GraphQL', 'FFmpeg', 'video'];
const findJob = (id) => { const j = [...(jobCache()?.jobs || []), ...saved()].find((x) => x.id === id); if (!j) throw new Error('This job is no longer in the list.'); return j; };
let scanning = null;
async function jobList(refresh) {
  let c = jobCache();
  if (refresh || !c || Date.now() - c.at > 6 * HOUR) {
    scanning ||= jobs.scan(boards()).then((r) => { const had = new Set((c?.jobs || []).map((j) => j.id)); return save('jobs.json', { ...r, fresh: c ? r.jobs.filter((j) => !had.has(j.id)).map((j) => j.id) : [] }); }).finally(() => { scanning = null; });
    try { c = await scanning; } catch (e) { if (!c) throw e; c = { ...c, stale: e.message }; }
  }
  const mine = new Set(saved().map((j) => j.id)), me = profile().toLowerCase(), fits = json('fits.json', {}), fresh = new Set(c.fresh);
  const all = [...c.jobs, ...saved().filter((j) => !c.jobs.some((x) => x.id === j.id))];
  return { at: c.at, stale: c.stale || null, fresh: fresh.size, failed: c.failed.length, jobs: all.map(({ about, ...j }) => {
    const t = `${j.role} ${about || ''}`.toLowerCase(), has = (s, x) => new RegExp(`\\b${s.toLowerCase()}\\b`).test(x);
    return { ...j, areas: jobs.areas(j.places || [j.place]), fresh: fresh.has(j.id), saved: mine.has(j.id), matches: SKILLS.filter((s) => has(s, t) && has(s, me)).slice(0, 4), fit: fits[j.id] || null };
  }) };
}
async function jobText(id) { const j = findJob(id), about = await jobs.about(j); return `${j.role} at ${j.company}, ${j.place}\n\n${about}`; }

// ---- reading
async function articles(refresh) {
  let c = json('feed.json', null);
  if (refresh || !c || Date.now() - c.at > 3 * HOUR) { try { c = save('feed.json', await feed.load()); } catch (e) { if (!c) throw e; } }
  const read = new Set(Object.keys(json('quiz.json', {}))), day = Math.floor(Date.now() / 864e5), order = ['AI', 'Mobile', 'Architecture', 'Security', 'Product'], own = json('links.json', []);
  const fresh = c.articles.filter((a) => !read.has(a.url));
  const pick = fresh.find((a) => a.topic === order[day % order.length]) || fresh[0] || c.articles[0];
  return { at: c.at, pick, articles: [...own, ...c.articles.filter((a) => a !== pick && !own.some((o) => o.url === a.url))].map((a) => ({ ...a, read: read.has(a.url) })) };
}
const known = () => [...json('links.json', []), ...json('feed.json', { articles: [] }).articles];
async function addArticle(url) { const a = await feed.link(url); save('links.json', [a, ...json('links.json', []).filter((x) => x.url !== a.url)].slice(0, 100)); return a.url; }
const article = (url) => { const a = known().find((x) => x.url === url); if (!a) throw new Error('This article is no longer in the feed.'); return a; };
async function quiz(url) {
  const a = article(url), all = json('quiz.json', {});
  if (!all[url]) { const r = await coach.quiz(a, DATA); if (!r.readable || !r.questions.length) throw new Error('This page could not be read automatically. Open it, or choose another article.'); save('quiz.json', { ...json('quiz.json', {}), [url]: { date: today(), ...r } }); }
  const q = json('quiz.json', {})[url];
  return { title: a.title, summary: q.summary, questions: q.questions.map((text, i) => ({ id: `read-${url}-${i}`, track: 'reading', text, article: `${a.title}\n${q.summary}` })) };
}

// ---- interviews
const STAGES = ['Applied', 'First call', 'Interviews', 'Offer', 'Closed'];
const clip = (v, n) => String(v ?? '').trim().slice(0, n);
function saveInterview(x) {
  const row = { id: x.id || `i${Date.now()}`, uid: clip(x.uid, 300), company: clip(x.company, 120), role: clip(x.role, 160), round: clip(x.round, 160), at: Number.isFinite(x.at) ? x.at : null, minutes: Math.min(600, Math.max(5, Number(x.minutes) || 60)), link: /^https:\/\//.test(x.link || '') ? clip(x.link, 1000) : '', notes: clip(x.notes, 15000), stage: STAGES.includes(x.stage) ? x.stage : 'Applied' };
  if (!row.company) throw new Error('Add the company name.');
  const all = json('interviews.json', []), i = all.findIndex((r) => r.id === row.id);
  if (i < 0) all.push(row); else all[i] = row;
  return save('interviews.json', all);
}
async function readInvite(text) {
  const t = clip(text, 60000); if (t.length < 20) throw new Error('Paste the invite or email first.');
  if (/BEGIN:VCALENDAR/.test(t)) { const r = invite.parse(t); return { uid: r.uid, company: '', role: '', round: r.title, at: r.at, minutes: r.minutes, link: r.link, notes: r.notes, warning: r.warning }; }
  const r = await coach.readEmail(t.slice(0, 15000), new Date().toString(), DATA), at = Date.parse(r.when);
  return { ...r, at: Number.isFinite(at) ? at : null, minutes: r.minutes || 60, notes: '', warning: Number.isFinite(at) ? 'Check the date and time against the email.' : 'I could not find an exact date and time. Add it yourself.' };
}
async function calendar() {
  const { address } = json('calendar.json', {}); if (!address) return { linked: false, events: [] };
  const rows = json('interviews.json', []);
  return { linked: true, events: (await invite.calendar(address)).flatMap((e) => { const r = rows.find((x) => x.uid === e.uid); return !r ? [e] : r.at !== e.at ? [{ ...r, at: e.at, minutes: e.minutes, title: e.title, moved: true }] : []; }) };
}
async function linkCalendar(text) { const address = clip(text, 1000); await invite.calendar(address); save('calendar.json', { address }); }
const interview = (id) => { const r = json('interviews.json', []).find((x) => x.id === id); if (!r) throw new Error('This interview was removed.'); return r; };

// ---- CV
async function downloadCv(html, tag) {
  const home = TEST ? process.env.COACH_HOME : app.getPath('downloads'), first = path.join(home, cv.name(html, tag));
  const r = TEST ? { filePath: first } : await dialog.showSaveDialog(BrowserWindow.getFocusedWindow() || BrowserWindow.getAllWindows()[0], { defaultPath: first, filters: [{ name: 'PDF', extensions: ['pdf'] }] });
  if (r.canceled || !r.filePath) return null;
  await cv.pdf(html, r.filePath); if (!TEST) shell.showItemInFolder(r.filePath);
  return path.basename(r.filePath);
}
// Opens the Mac share menu. You choose the person and press send yourself.
async function shareCv(html, tag) {
  const dir = path.join(app.getPath('temp'), 'interview-coach-share'); fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  const f = await cv.pdf(html, path.join(dir, cv.name(html, tag)));
  if (!TEST) new ShareMenu({ filePaths: [f] }).popup({ window: BrowserWindow.getAllWindows()[0] });
}
// If this check fails the whole run fails, so unchecked wording never reaches the CV.
async function honest(c, parts) {
  const edits = c.changes.filter((x) => x.after !== null), bad = new Map((edits.length ? await coach.checkEdits(parts, edits, cv.notes(), DATA) : []).map((x) => [x.id, x.why]));
  return { ...c, changes: c.changes.filter((x) => x.after === null || !bad.has(x.id)), refused: [...c.refused, ...edits.filter((x) => bad.has(x.id)).map((x) => ({ ...x, why: bad.get(x.id) }))] };
}
async function tailorCv(input, parts) {
  const job = clip(input.job, 20000), company = clip(input.company, 10000); if (job.length < 80) throw new Error('Paste the full job description first.');
  const r = await coach.tailor(parts, company, job, DATA), first = await honest(clean(r, parts), parts);
  // A refused line gets one rewrite, checked in the same way. If it fails again, the original stays.
  const ids = new Set(first.refused.map((x) => x.id)), again = ids.size ? await honest(clean({ edits: (await coach.fixEdits(parts, first.refused, job, DATA)).filter((e) => ids.has(e.id)), drop: [], order: [] }, parts), parts) : { changes: [], refused: [] };
  const fixed = new Set(again.changes.map((x) => x.id)), place = new Map(parts.map((x, i) => [x.id, i]));
  return { company: clip(r.company, 80) || 'This company', role: clip(r.role, 120), fit: r.fit, matches: r.matches, gaps: r.gaps, order: first.order,
    changes: [...first.changes, ...again.changes].sort((x, y) => place.get(x.id) - place.get(y.id)), refused: first.refused.filter((x) => !fixed.has(x.id)), about: company, job };
}
async function cvJobRound(id) {
  const d = cv.openJob(id);
  return asRound(await coach.jobRound(`${d.role} at ${d.company}\n${d.about}\n\n${d.job}`, `${store.text('profile.md')}\n\nThe CV sent for this job:\n${cv.text(d.html)}`, DATA), id);
}
async function cvRound() {
  if (!cv.latest()) throw new Error('Add your CV on the CV page first.');
  const asked = history().filter((h) => h.track === 'cv').slice(-20).map((h) => h.question), r = await coach.cvRound(profile() + cv.notes(), asked, DATA), key = Date.now();
  return { expectations: r.expectations, questions: r.questions.map((text, i) => ({ id: `cv-${key}-${i}`, track: 'cv', text })) };
}

// ---- practice
// Questions other candidates posted for this company, kept for a week. A failed search is not kept.
async function realQuestions(company, role) {
  company = clip(company, 80); role = clip(role, 120); if (!company) return [];
  const key = `${company}|${role}`.toLowerCase(), old = json('asked.json', {})[key];
  if (old && Date.now() - old.at < 168 * HOUR) return old.questions;
  const questions = (await asked.find(company, role, DATA)).map((q, i) => ({ id: `asked-${key}-${i}`, track: 'job', ...q }));
  save('asked.json', { ...json('asked.json', {}), [key]: { at: Date.now(), questions } });
  return questions;
}
const openAsked = (url) => { if (!Object.values(json('asked.json', {})).some((x) => x.questions.some((q) => q.url === url))) throw new Error('This link cannot be opened.'); return web(url); };
const asRound = (r, key) => ({ ...r, questions: r.questions.map((text, i) => ({ id: `job-${key}-${i}`, track: 'job', text })) });
const plan = async (text, key) => { const t = clip(text, 20000); if (t.length < 80 && !key) throw new Error('Paste the full job description first.'); return asRound(await coach.jobRound(t, profile(), DATA), key || Date.now()); };
async function evaluate(item) {
  const r = await coach.evaluate(item, about(item.track), DATA);
  const timing = item.turns.reduce((a, t) => ({ spokenSeconds: a.spokenSeconds + t.timing.spokenSeconds, longPauses: a.longPauses + t.timing.longPauses }), { spokenSeconds: 0, longPauses: 0 });
  const before = history().filter((h) => h.id === item.id).at(-1);
  const entry = { at: new Date().toISOString(), date: today(), id: item.id, track: item.track, question: item.question, turns: item.turns, result: r, before: before ? before.result.score : null, delivery: measure(item.turns.map((t) => t.heard).join(' '), timing) };
  if (item.code) Object.assign(entry, { dir: item.dir, ai: item.ai, check: item.check });
  save('history.json', [...history(), entry]);
  if (item.code) save('coding.json', null);
  return entry;
}
function rate(at, self) { const all = history(), h = all.find((x) => x.at === at); if (h) { h.self = self; save('history.json', all); } }

// A lesson or a thinking guide is kept until the next scored answer, because new feedback can need a new one.
async function guide(name, track, id, text, make) {
  const task = tasks.find((t) => t.id === id), question = track === 'code' ? task && `${task.title}. ${task.brief}` : clip(text, 2000); if (!question) throw new Error('This question no longer exists.');
  const last = history().filter((h) => h.track === track && (track === 'code' ? h.id === id : h.question === text)).at(-1), key = track === 'code' ? id : question, old = json(name, {})[key];
  if (old && old.after === (last?.at || null)) return old.lesson;
  const made = await make(question, last);
  save(name, { ...json(name, {}), [key]: { after: last?.at || null, lesson: made } }); return made;
}
const lesson = (track, id, text) => guide('lessons.json', track, id, text, (q, last) => coach.lesson(track, q, last?.result.fixes || [], DATA));
// `now` holds a follow-up that is on screen, with what was said before it. It depends on that talk, so it is not kept.
async function approach(track, id, text, now) {
  const make = (q, last, n) => coach.approach(track, q, n, last, about(track), DATA);
  if (!now) return guide('approaches.json', track, id, text, make);
  const said = (now.turns || []).slice(-4).map((t) => `Interviewer: ${clip(t.question, 1000)}\nCandidate: ${clip(t.answer, 6000)}`).join('\n');
  return make(clip(text, 2000), null, `${said}\nInterviewer asks now: ${clip(now.question, 1000)}`);
}

// ---- retry with a coach
// Tries are kept apart from the history, so help from the coach never lifts the normal scores. A new answer without help starts a new list.
const about = (track) => profile() + (track === 'cv' ? cv.notes() : '');
function coached(track, question) {
  const last = history().filter((h) => h.track === track && h.question === question).at(-1); if (!last) throw new Error('Answer this question once first. Then the coach can help you improve it.');
  const key = `${track}|${question}`, old = json('coached.json', {})[key];
  const runs = old && old.after === last.at ? old.runs : [{ at: last.at, answer: last.turns.map((t) => t.answer).join('\n\n'), marks: last.result.marks, score: last.result.score, fixes: last.result.fixes }];
  const item = { id: last.id, track, question, turns: [] };
  return { last, item, runs, keep: () => save('coached.json', { ...json('coached.json', {}), [key]: { after: last.at, runs } }) };
}
// The spoken defence is judged with the code it is about, read again from its folder.
const withCode = ({ item, last }) => {
  if (item.track !== 'code') return item;
  if (!last.dir || !fs.existsSync(last.dir)) throw new Error('The folder with this code is gone, so the coach cannot check your explanation. Try the task again instead.');
  const task = tasks.find((t) => t.id === last.id);
  return { ...item, ai: last.ai, minutes: task?.minutes, used: task?.minutes, code: workspace.collect(last.dir), check: last.check };
};
const coachOpen = (track, question) => { const c = coached(track, question); return { id: c.item.id, track, question, runs: c.runs }; };
async function coachTry(track, question, turn) {
  const c = coached(track, question), answer = clip(turn.answer, 12000).trim(); if (!answer) throw new Error('Say or type your answer first.');
  const r = await coach.evaluate({ ...withCode(c), turns: [{ question: clip(turn.question, 2000), answer }] }, about(track), DATA);
  const now = coached(track, question); now.runs.push({ at: new Date().toISOString(), answer, marks: r.marks, score: r.score, fixes: r.fixes }); now.keep();
  return coachOpen(track, question);
}
async function coachNext(track, question) {
  const c = coached(track, question), run = c.runs.at(-1); if (run.next) return run.next;
  const next = await coach.guideTry(withCode(c), c.runs.slice(-5), about(track), DATA);
  const now = coached(track, question), same = now.runs.find((r) => r.at === run.at); if (same) { same.next = next; now.keep(); }
  return next;
}

// ---- plan
// The Mac's own file window picks the code, so the screen never sends a path. `again` reads the same place.
async function checkStep(date, id, again) {
  const step = prep.step(date, id), last = Object.values(json('plan-work.json', {})).flatMap((d) => Object.values(d)).sort((a, b) => b.at - a.at)[0];
  let from = again && step.work?.from;
  if (!from) {
    const r = TEST ? { filePaths: [process.env.COACH_PICK] } : await dialog.showOpenDialog(BrowserWindow.getAllWindows()[0], { message: 'Choose your code file or project folder', buttonLabel: 'Check this', properties: ['openFile', 'openDirectory'], ...(last && fs.existsSync(last.from) && { defaultPath: last.from }) });
    if (r.canceled || !r.filePaths[0]) return null;
    from = r.filePaths[0];
  }
  if (!fs.existsSync(from)) throw new Error('Your code is no longer in that place. Choose it again.');
  const { code, files, left } = work.read(from), result = await coach.checkWork(step, code, step.work?.result.fixes, DATA);
  return prep.saveWork(date, id, { at: Date.now(), from, name: path.basename(from), files, left, before: step.work ? step.work.result.score : null, result });
}

// ---- terminal
let term = null;
const closeTerm = () => { if (term) { const t = term; term = null; t.kill(); } };
const gave = () => json('gave-up.json', {});
function startCode(ai, id) {
  if (id && coding()) throw new Error('Finish or drop the task you have open first.');
  const task = id ? tasks.find((t) => t.id === id) : bank.code(ai, history().map((h) => h.id), gave(), today()); if (!task) throw new Error('This task no longer exists.');
  const g = gave()[task.id]; if (g?.due) save('gave-up.json', { ...gave(), [task.id]: { ...g, due: null } });
  save('coding.json', { id: task.id, dir: workspace.create(WORK, task, today(), Boolean(id || g?.due)), startedAt: Date.now() }); return coding();
}
function openTerm(sender, cols, rows) {
  closeTerm();
  const c = coding(); if (!c) throw new Error('There is no coding task open.');
  const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !/^(CLAUDE|ELECTRON|COACH)/.test(k)));
  const t = term = pty.spawn('/bin/zsh', ['-l'], { name: 'xterm-256color', cwd: c.dir, cols, rows, env: { ...env, LANG: env.LANG || 'en_US.UTF-8' } });
  t.onData((d) => { if (term === t && !sender.isDestroyed()) sender.send('term', d); });
  t.onExit(() => { if (term === t) { term = null; if (!sender.isDestroyed()) sender.send('term', '\r\nThe terminal closed. Choose Restart terminal to continue.\r\n'); } });
  if (!c.task.ai) t.write(workspace.blockers(WORK).command);
}
const openTask = () => { const c = coding(); if (!c) throw new Error('There is no coding task open.'); return c; };
const pauseCode = (on) => { openTask(); save('coding.json', workspace.pause(json('coding.json', null), Boolean(on))); return coding(); };
// Kept with the folder, so the answers are still there after leaving the screen.
async function doubt(text) {
  const c = openTask(), q = clip(text, 1000).trim(); if (!q) throw new Error('Type your question first.');
  const a = await coach.doubt(c.task, (json('doubts.json', {})[c.dir] || []).slice(-8), q, DATA), all = json('doubts.json', {}), d = { q, ...a };
  save('doubts.json', { ...all, [c.dir]: [...(all[c.dir] || []), d] }); return d;
}
// Giving up ends the round. The code stays in its folder, and the task comes back later as a new one.
function giveUp() {
  const c = openTask(), due = bank.comeBack(today()); closeTerm();
  save('gave-up.json', { ...gave(), [c.id]: { on: today(), due, dir: c.dir } }); save('coding.json', null); return { id: c.id, title: c.task.title, due };
}
const answerDir = (id, lang) => path.join(path.dirname(WORK), 'answers', `${id}-${lang}`), writing = new Map();
// The folder of the try they gave up on, or else of their last finished try.
const triedDir = (id) => [gave()[id]?.dir, history().filter((h) => h.id === id && h.dir).at(-1)?.dir].find((d) => d && fs.existsSync(d));
const answerLang = (task) => workspace.langOf(triedDir(task.id)) || (task.ai ? 'python' : 'kotlin');
async function answer(id) {
  const a = await findAnswer(id), dir = triedDir(id); return { ...a, saved: dir && a.passed ? workspace.keepAnswer(dir, a) : null };
}
async function findAnswer(id) {
  const task = tasks.find((t) => t.id === id); if (!task) throw new Error('This task no longer exists.'); if (coding()?.id === id) throw new Error('This task is open. Finish it or give up first.');
  const lang = answerLang(task), key = `${id}-${lang}`, old = json('answers.json', {})[key]; if (old) return old;
  if (!writing.has(key)) writing.set(key, writeAnswer(task, lang, key).finally(() => writing.delete(key)));
  return writing.get(key);
}
async function writeAnswer(task, lang, key) {
  const files = Object.entries(workspace.START[lang].files), names = [files[0][0], files[1][0], files[1][1]]; let made, run;
  for (let n = 0; n < 2 && !run?.passed; n++) { made = await coach.answer(task, lang, names, run && { ...made, output: run.output.slice(-3000) }, DATA); run = await workspace.prove(answerDir(task.id, lang), lang, made.solution, made.tests); }
  const a = { ...made, ...run, lang }; if (run.passed) save('answers.json', { ...json('answers.json', {}), [key]: a }); return a;
}
function openEditor(id) {
  const task = id && tasks.find((t) => t.id === id), c = id ? { dir: task && (triedDir(id) || answerDir(id, answerLang(task))) } : openTask(); if (!c.dir || !fs.existsSync(c.dir)) throw new Error('This folder no longer exists.');
  const app = ['Cursor', 'Visual Studio Code'].find((n) => ['/Applications', path.join(os.homedir(), 'Applications')].some((d) => fs.existsSync(path.join(d, `${n}.app`))));
  if (TEST) return app; if (!app) return shell.openPath(c.dir);
  require('node:child_process').execFile('/usr/bin/open', ['-a', app, c.dir]);
}
async function finishCode() {
  const c = coding(); if (!c) throw new Error('There is no coding task open.');
  const used = Math.round(c.spent / 60000), check = await workspace.check(c.dir);
  return { id: c.id, track: 'code', question: `${c.task.title}. ${c.task.brief}`, ai: c.task.ai, minutes: c.task.minutes, used, dir: c.dir, code: workspace.collect(c.dir), check, turns: [] };
}
const web = (url) => { if (!/^https:\/\//.test(url || '')) throw new Error('This link cannot be opened.'); return TEST ? url : shell.openExternal(url); };

const api = {
  home: () => ({ today: today(), plan: prep.open(), history: history(), coding: coding(), interviews: json('interviews.json', []), ready: { ...speech.ready(), claude: Boolean(coach.claude()) } }),
  plan: prep.open, planTick: prep.tick, planCheck: checkStep, openPlanJob: (url) => web(prep.link(url)),
  voices: speech.voices, say: speech.say, hush: speech.hush, hear: speech.hear, timing: speech.timing,
  warmUp: async () => { await speech.listen(); },
  mic: () => TEST || systemPreferences.askForMediaAccess('microphone'),
  micSettings: () => shell.openExternal('x-apple.systempreferences:com.apple.preference.security?Privacy_Microphone'),
  openProfile: () => shell.openPath(file('profile.md')),
  start: (mode, track) => { const asked = history().map((h) => h.id); return mode === 'drill' ? bank.drill(track, asked) : mode === 'design' ? bank.design(asked) : bank.round(asked); },
  followUp: (item) => coach.followUp(item, profile(), DATA), evaluate, rate,
  jobRound: (text) => plan(text), realQuestions, openAsked,
  jobs: jobList, jobAbout: jobText, jobPlan: async (id) => { const j = findJob(id); return { ...await plan(await jobText(id), id), company: j.company, role: j.role }; }, openJob: (id) => web(findJob(id).url),
  jobFit: async (id) => { const r = await coach.jobFit(await jobText(id), profile(), DATA); save('fits.json', { ...json('fits.json', {}), [id]: r }); return r; },
  saveJob: (id, on) => { const j = findJob(id); save('saved.json', on ? [...saved().filter((x) => x.id !== id), j] : saved().filter((x) => x.id !== id)); },
  editBoards: () => { if (!fs.existsSync(file('boards.json'))) save('boards.json', require('./boards')); return shell.openPath(file('boards.json')); },
  cv: cv.open, cvDraft: cv.draft, cvDiscard: cv.discard, cvSave: cv.save, cvRestore: cv.restore, cvDownload: downloadCv, cvShare: shareCv, cvRound, cvJobs: cv.jobs, cvJob: cv.openJob, cvTailor: tailorCv, cvJobAdd: cv.addJob, cvJobSave: cv.saveJob, cvJobRound,
  models: () => models.list(history()), openModel: (id) => web(`https://huggingface.co/${models.find(id).model}`), copyModel: (id, part) => clipboard.writeText(part === 'setup' ? models.list([]).setup : models.find(id)[part === 'before' ? 'before' : 'code'] || ''),
  feed: articles, addArticle, quiz, openArticle: (url) => web(article(url).url),
  calendar, linkCalendar, unlinkCalendar: () => { save('calendar.json', {}); }, saveInterview, readInvite, dropInterview: (id) => save('interviews.json', json('interviews.json', []).filter((r) => r.id !== id)),
  openCall: (id) => web(interview(id).link),
  interviewPlan: async (id) => { const r = interview(id); return { ...await plan(`Company: ${r.company}\nRole: ${r.role}\nThis round: ${r.round || 'not known'}\n\n${r.notes}`, `${id}-${Date.now()}`), company: r.company, role: r.role }; },
  lesson, approach, coachOpen, coachTry, coachNext, doubt, openEditor, setUp: (lang) => workspace.starter(openTask().dir, lang), runTests: () => workspace.check(openTask().dir),
  codeHelp: () => { const c = openTask(); return { ready: workspace.ready(c.dir), doubts: json('doubts.json', {})[c.dir] || [] }; }, codeTries: () => workspace.tries(WORK, tasks, history(), coding()?.dir).map((t) => ({ ...t, gave: gave()[t.id] || null })), giveUp, answer, startCode, pauseCode, finishCode, coding, dropCode: () => { closeTerm(); save('coding.json', null); }, openFolder: () => shell.openPath(coding().dir), closeTerm,
};
const PAGE = 'coach://app/';
const ours = (e) => e.senderFrame?.url.startsWith(PAGE);
for (const [name, fn] of Object.entries(api)) ipcMain.handle(name, async (e, ...a) => { if (!ours(e)) return { error: 'Blocked' }; try { return { ok: await fn(...a) }; } catch (x) { console.error(name, x.message); return { error: x.message }; } });
ipcMain.handle('openTerm', (e, c, r) => { if (!ours(e)) return { error: 'Blocked' }; try { openTerm(e.sender, c, r); return { ok: true }; } catch (x) { return { error: x.message }; } });
ipcMain.on('termIn', (e, d) => { if (ours(e)) term?.write(d); });
ipcMain.on('termSize', (e, c, r) => { if (ours(e) && c > 0 && r > 0) term?.resize(c, r); });

// The window can load only its own screens and these packages.
const VENDOR = { 'xterm.css': '@xterm/xterm/css/xterm.css', 'xterm.js': '@xterm/xterm/lib/xterm.js', 'fit.js': '@xterm/addon-fit/lib/addon-fit.js', 'head.woff2': '@fontsource/bricolage-grotesque/files/bricolage-grotesque-latin-700-normal.woff2', 'body.woff2': '@fontsource/figtree/files/figtree-latin-400-normal.woff2', 'bold.woff2': '@fontsource/figtree/files/figtree-latin-600-normal.woff2' };
protocol.registerSchemesAsPrivileged([{ scheme: 'coach', privileges: { standard: true, secure: true, supportFetchAPI: true } }]);
const UI = path.join(__dirname, 'ui');
function serve(req) {
  const name = decodeURIComponent(new URL(req.url).pathname).slice(1) || 'index.html';
  const f = name.startsWith('vendor/') ? VENDOR[name.slice(7)] && path.join(__dirname, '../node_modules', VENDOR[name.slice(7)]) : /^[\w-]+\.(html|js|css)$/.test(name) && path.join(UI, name);
  return f && fs.existsSync(f) ? net.fetch(pathToFileURL(f).href) : new Response('Not found', { status: 404 });
}

if (!TEST && !app.requestSingleInstanceLock()) app.quit();
app.whenReady().then(() => {
  store.setup();
  protocol.handle('coach', serve);
  session.defaultSession.setPermissionRequestHandler((_w, p, cb, d) => cb(p === 'media' && !(d.mediaTypes || []).includes('video')));
  session.defaultSession.setPermissionCheckHandler((_w, p, origin) => p === 'media' && origin.startsWith('coach://app'));
  const open = () => {
    const w = new BrowserWindow({ width: 1280, height: 860, minWidth: 720, minHeight: 600, show: !TEST, backgroundColor: '#EDF3F3', titleBarStyle: 'hiddenInset', webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, sandbox: true, backgroundThrottling: false } });
    w.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
    w.webContents.on('will-navigate', (e) => e.preventDefault());
    w.on('closed', () => { speech.hush(); closeTerm(); const c = json('coding.json', null); if (c) save('coding.json', workspace.pause(c, true)); }); // An open task waits, with its clock stopped.
    w.loadURL(PAGE);
  };
  open();
  app.on('activate', () => { if (!BrowserWindow.getAllWindows().length) open(); });
  app.on('second-instance', () => { const [w] = BrowserWindow.getAllWindows(); if (w) { if (w.isMinimized()) w.restore(); w.focus(); } });
});
app.on('window-all-closed', () => app.quit());
app.on('will-quit', () => { speech.stop(); closeTerm(); });
