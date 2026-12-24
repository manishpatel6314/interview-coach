import { el, div, card, h1, h2, h3, p, soft, btn, bullets, field, ago, plural, call, show, load, busy, onLeave, go, routes } from './dom.js';
import { planned } from './practice.js';
const page = (doc) => `<!DOCTYPE html>\n${doc.documentElement.outerHTML}`;
const wrong = (note, e) => { note.className = 'error'; note.textContent = e.message; };
const typed = { company: '', job: '' }; // Kept while the app is open, so a failed run loses nothing.

// `which` is nothing for the newest version, a number for an older one, or the id of a tailored copy.
routes.cv = (which) => load('Opening your CV…', async () => { const jobs = await call('cvJobs'), one = typeof which === 'string'; return [await call('cv', one ? undefined : which), jobs, one ? await call('cvJob', which) : null]; },
  ([d, jobs, job]) => job ? tailored(job, d, jobs) : d.html ? edit(d, jobs) : empty(), which ? () => go('cv') : null);
function empty() {
  const error = p('', 'error'), file = el('input', { type: 'file', accept: '.html,text/html', style: 'padding:10px 14px', onchange: async () => { try { await call('cvSave', await file.files[0].text()); go('cv'); } catch (e) { error.textContent = e.message; } } });
  show(h1('Your CV'), card(field('Choose your CV as an HTML file', file), error, soft('It is saved only on this Mac. The text is sent to Claude when you practise or tailor it.')));
}
function picker(now, d, jobs, leave) {
  const s = el('select', { 'aria-label': 'Which CV', style: 'width:auto;max-width:460px', onchange: async () => { const v = s.value; if (await leave()) go('cv', v.startsWith('v') ? (Number(v.slice(1)) === d.versions[0].v ? undefined : Number(v.slice(1))) : v); else s.value = now; } },
    el('optgroup', { label: 'Main CV' }, d.versions.map((x) => el('option', { value: `v${x.v}` }, `Version ${x.v}, ${ago(x.at)}`))),
    jobs.length ? el('optgroup', { label: 'Tailored for a job' }, jobs.map((x) => el('option', { value: x.id }, `${x.company}${x.role ? `, ${x.role}` : ''}`))) : null);
  s.value = now; return s;
}
// The CV on screen. Scripts stay off in this frame, so nothing inside a CV file can run.
function paper(html, { locked, ready, changed }) {
  const sheet = el('iframe', { className: 'sheet', title: 'Your CV. Click any text to change it.', style: 'height:1100px' }); sheet.setAttribute('sandbox', 'allow-same-origin'); sheet.srcdoc = html;
  sheet.onload = () => {
    const doc = sheet.contentDocument; doc.designMode = locked ? 'off' : 'on';
    const size = () => { sheet.style.height = `${Math.max(400, doc.documentElement.offsetHeight + 60)}px`; };
    const view = new sheet.contentWindow.CSSStyleSheet(); view.replaceSync('html{padding:30px 40px}'); doc.adoptedStyleSheets = [view]; // On screen only, never saved.
    doc.addEventListener('input', () => { size(); changed(); });
    // Pasted text takes the style of the CV, not of the page it came from.
    doc.addEventListener('paste', (e) => { e.preventDefault(); doc.execCommand('insertText', false, e.clipboardData.getData('text/plain')); });
    doc.addEventListener('drop', (e) => e.preventDefault()); doc.addEventListener('click', (e) => { if (e.target.closest('a')) e.preventDefault(); });
    size(); new ResizeObserver(size).observe(doc.body); ready(doc);
  };
  return sheet;
}
// Saves half a second after the last change, and at once when the page closes.
function saver(work, failed) {
  let timer = null; const now = async () => { clearTimeout(timer); timer = null; await work(); };
  onLeave(() => { if (timer) now().catch(() => {}); });
  return { soon: () => { clearTimeout(timer); timer = setTimeout(() => now().catch(failed), 500); }, now, stop: () => { clearTimeout(timer); timer = null; } };
}
function output(html, note, tag, after = () => {}) {
  const act = (b, work) => async () => { if (!html()) return; try { const t = await busy(b, 'Making the PDF…', work); after(); if (t) { note.className = 'soft'; note.textContent = t; } } catch (e) { wrong(note, e); } };
  const down = btn('Download PDF', null, 'main'), share = btn('Share');
  down.onclick = act(down, async () => { const f = await call('cvDownload', html(), tag); return f && `Saved ${f}.`; });
  share.onclick = act(share, async () => { await call('cvShare', html(), tag); return 'Choose where to share it. Nothing is sent until you send it.'; });
  return [down, share];
}

function edit(d, jobs) {
  const newest = d.versions[0].v, old = d.v !== newest; let changed = d.draft, doc = null;
  const note = p('', 'soft'), html = () => doc && page(doc);
  const status = () => { note.className = 'soft'; note.textContent = changed ? 'You have changes that are not saved as a version yet. They are kept if you leave this page.' : `Version ${d.v}. Click any text to change it.`; save.disabled = !changed && !old; undo.hidden = !changed; };
  const save = btn(old ? `Use version ${d.v} again` : 'Save as a new version'), undo = btn('Drop my changes', async () => { if (!undo.dataset.sure) { undo.dataset.sure = 1; undo.textContent = 'Drop them for good?'; return; } keep.stop(); changed = false; await call('cvDiscard'); go('cv'); }, 'link');
  const flush = async () => { try { await keep.now(); return true; } catch (e) { wrong(note, e); return false; } };
  save.onclick = async () => { if (!doc) return; keep.stop(); try { await busy(save, 'Saving…', () => old ? call('cvRestore', d.v) : call('cvSave', html())); changed = false; if (alive()) go('cv'); } catch (e) { wrong(note, e); } };
  const sheet = paper(d.html, { locked: old, ready: (x) => { doc = x; status(); }, changed: () => { changed = true; status(); keep.soon(); } });
  const alive = show(div('row between', h1('Your CV'), picker(`v${d.v}`, d, jobs, flush)), div('row', output(html, note, '', status), save, undo), note, tailor(newest, flush), sheet,
    card(h2('Be ready to defend it'), p('Five questions on what this CV claims, scored like a real interview.'), div('row', btn('Practise questions on my CV', async () => { if (await flush()) planned(() => call('cvRound'), () => go('cv')); })), soft('Questions use your last saved version.')));
  const keep = saver(async () => { if (doc && changed && !old) await call('cvDraft', html()); }, (e) => wrong(note, e));
}

function tailor(newest, flush) {
  const box = (key, name, hint) => field(name, el('textarea', { rows: 6, value: typed[key], placeholder: hint, oninput: (e) => { typed[key] = e.target.value; } })), error = p('', 'error');
  const make = async () => {
    if (typed.job.trim().length < 80) { error.textContent = 'Paste the full job description first.'; return; }
    if (await flush()) load('Tailoring your CV, then checking that every change is still true. This takes a minute or two…', () => create(newest), (id) => { typed.company = typed.job = ''; go('cv', id); }, () => go('cv'));
  };
  return card(h2('Tailor it for a job'), p('You get a separate copy for this job. Your main CV does not change.'),
    div('row top wide', div('g1', box('company', 'Company profile', 'Paste their About page or a short description. You can leave this empty.')), div('g1', box('job', 'Job description', 'Paste the whole job post'))),
    error, div('row', btn('Make my tailored CV', make, 'main')), soft('Uses your last saved version. The text is sent to Claude.'));
}

// ---- the tailored copy
const LISTS = '.job ul', own = (n) => [...n.childNodes].filter((x) => x.nodeType === 3 && x.textContent.trim()).at(-1);
const words = (n, kind) => (kind === 'skill' ? own(n)?.textContent || '' : n.textContent).replace(/\s+/g, ' ').trim();
const write = (n, text) => { if (n.classList.contains('skill-item')) own(n).textContent = text; else n.textContent = text; };
function mark(doc) {
  const parts = [], add = (n, kind, more) => { const id = `${kind === 'skill' ? 'k' : kind[0]}${parts.length + 1}`, text = words(n, kind); if (!text) return; n.dataset.part = id; parts.push({ id, kind, text, ...more }); };
  for (const n of doc.querySelectorAll('[data-part]')) delete n.dataset.part;
  doc.querySelectorAll('.header-title').forEach((n) => add(n, 'title')); doc.querySelectorAll('.summary-text').forEach((n) => add(n, 'summary'));
  doc.querySelectorAll(LISTS).forEach((u, i) => { const under = `${u.closest('.job').querySelector('.job-company')?.textContent.trim() || ''}. ${u.previousElementSibling?.textContent.trim() || ''}`; for (const n of u.children) add(n, 'bullet', { list: i, under }); });
  doc.querySelectorAll('.skill-item').forEach((n) => add(n, 'skill', { under: n.querySelector('.skill-category')?.textContent.trim() || '' }));
  return parts;
}
const find = (doc, id) => doc.querySelector(`[data-part="${CSS.escape(id)}"]`);
const apply = (doc, c, on) => { const n = find(doc, c.id); if (!n) return; if (c.after === null) n.hidden = on; else write(n, on ? c.after : c.before); };
async function create(newest) {
  const d = await call('cv', newest), doc = new DOMParser().parseFromString(d.html, 'text/html'), parts = mark(doc);
  if (!parts.some((x) => x.kind === 'bullet')) throw new Error('This CV has a layout the app cannot tailor. Use the CV file made for this app.');
  const r = await call('cvTailor', { ...typed }, parts), rank = new Map(r.order.map((id, i) => [id, i]));
  for (const u of doc.querySelectorAll(LISTS)) { const l = [...u.children], at = (n) => rank.get(n.dataset.part) ?? 1e3; const s = [...l].sort((a, b) => at(a) - at(b)); if (s.some((n, i) => n !== l[i])) { r.moved = true; u.append(...s); } }
  r.changes.forEach((c) => apply(doc, c, true));
  return call('cvJobAdd', { ...r, base: newest, off: [] }, page(doc));
}
const WHERE = { t: 'Headline', s: 'Summary', b: 'Point', k: 'Skills' };
function tailored(job, d, jobs) {
  let doc = null; const off = new Set(job.off), note = p('', 'soft'), html = () => doc && page(doc), names = new Map();
  const status = () => { note.className = 'soft'; note.textContent = `Made from version ${job.base}. Click any text to change it. Changes save by themselves.`; };
  const flush = async () => { try { await keep.now(); return true; } catch (e) { wrong(note, e); return false; } };
  const rows = el('ul', { className: 'list' }, job.changes.map((c) => {
    const b = btn('', () => { if (!doc) return; const undo = !off.has(c.id); undo ? off.add(c.id) : off.delete(c.id); apply(doc, c, !undo); paint(); keep.soon(); });
    const row = el('li', {}, div('row top between', div('g2 col tight', h3(c.after === null ? 'Point left out' : WHERE[c.id[0]]), p(c.before, 'was'), c.after === null ? null : p(c.after, 'now'), soft(c.why)), b));
    const paint = () => { row.className = off.has(c.id) ? 'off' : ''; b.textContent = off.has(c.id) ? 'Use the change' : 'Keep my original'; }; paint(); return row;
  }));
  const sheet = paper(job.html, { ready: (x) => { doc = x; status(); }, changed: () => { status(); keep.soon(); } });
  show(div('row between', h1('Your CV'), picker(job.id, d, jobs, flush)), div('row', output(html, note, job.company), btn('Back to my main CV', async () => { if (await flush()) go('cv'); })), note,
    card(div('col tight', h2(`Tailored for ${job.company}`), p([job.role, job.fit].filter(Boolean).join('. '), 'fit')), job.matches.length ? [h3('What you can prove'), bullets(job.matches)] : null, job.gaps.length ? [h3('What your CV does not show'), bullets(job.gaps)] : null,
      div('row', btn('Practise for this job', async () => { if (await flush()) planned(() => call('cvJobRound', job.id), () => go('cv', job.id)); }))),
    card(h2(job.changes.length ? plural(job.changes.length, 'change') : 'No wording changes'), soft(`${job.moved ? 'The most relevant points were also moved up. ' : ''}${job.refused.length ? `${plural(job.refused.length, 'change was', 'changes were')} thrown away for saying more than your CV does. ` : ''}Read each one: you must be able to defend it.`), rows), sheet);
  // After show(), which clears the previous page's leave handlers.
  const keep = saver(async () => { if (doc) await call('cvJobSave', job.id, html(), [...off]); }, (e) => wrong(note, e));
}
