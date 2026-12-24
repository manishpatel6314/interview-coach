// The CV is one self-contained web page. Every save adds a version, so an older one is never lost.
const fs = require('node:fs'), path = require('node:path'), { BrowserWindow, session } = require('electron');
const { DATA } = require('./store');
const DIR = path.join(DATA, 'cv'), at = (n) => path.join(DIR, n), page = (v) => at(`${v}.html`);
const read = (f) => { try { return fs.readFileSync(f, 'utf8'); } catch (e) { if (e.code === 'ENOENT') return null; throw e; } };
function put(f, t) { fs.mkdirSync(DIR, { recursive: true, mode: 0o700 }); fs.writeFileSync(`${f}.tmp`, t, { mode: 0o600 }); fs.renameSync(`${f}.tmp`, f); }
const versions = () => { try { return fs.readdirSync(DIR).filter((f) => /^\d+\.html$/.test(f)).map((f) => ({ v: parseInt(f, 10), at: fs.statSync(at(f)).mtimeMs })).sort((a, b) => b.v - a.v); } catch (e) { if (e.code === 'ENOENT') return []; throw e; } };
const latest = () => { const [l] = versions(); return l ? read(page(l.v)) : null; };
const checked = (html) => { if (typeof html !== 'string' || html.length > 2e6 || !/<body[\s>]/i.test(html) || text(html).length < 40) throw new Error('This does not look like a CV page. Choose an HTML file with your CV in it.'); return html; };

function open(v) {
  const all = versions(), draft = v ? null : read(at('draft.html')), shown = v || all[0]?.v || null;
  if (v && !all.some((x) => x.v === v)) throw new Error('This version was not found.');
  return { versions: all, v: shown, html: draft || (shown ? read(page(shown)) : null), draft: Boolean(draft) };
}
const draft = (html) => { put(at('draft.html'), checked(html)); };
const discard = () => { fs.rmSync(at('draft.html'), { force: true }); };
function save(html) { checked(html); const v = (versions()[0]?.v || 0) + 1; put(page(v), html); discard(); return v; }

// Going back keeps unsaved edits too: they become a version first.
function restore(v) { const html = open(v).html, d = read(at('draft.html')); if (d) save(d); return save(html); }

const NAMED = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };
function text(html) {
  return (html || '').replace(/<!--[\s\S]*?-->|<li\b[^>]*\shidden\b[^>]*>[\s\S]*?<\/li>|<(script|style|head)\b[\s\S]*?<\/\1>/gi, '').replace(/<li\b[^>]*>/gi, '\n- ').replace(/<(br|\/?(p|div|h\d|ul|ol|section|tr))\b[^>]*>/gi, '\n').replace(/<[^>]+>/g, ' ')
    .replace(/&(#x?[\da-f]+|\w+);/gi, (m, c) => c[0] !== '#' ? NAMED[c] ?? m : String.fromCodePoint(/^#x/i.test(c) ? parseInt(c.slice(2), 16) : parseInt(c.slice(1), 10)))
    .replace(/[ \t]+/g, ' ').replace(/ ?\n ?/g, '\n').replace(/\n{2,}/g, '\n').trim();
}
const name = (html, tag = '') => { const h = text(/<h1\b[^>]*>([\s\S]*?)<\/h1>/i.exec(html)?.[1]).replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, ''); const t = tag.replace(/[^\p{L}\p{N}]+/gu, '-').slice(0, 40).replace(/^-|-$/g, ''); return `${h ? `${h}-` : ''}CV${t ? `-${t}` : ''}.pdf`; };

// One copy per job, kept apart from the main CV.
const JOBS = path.join(DIR, 'jobs'), job = (id, ext) => { if (!/^\d+$/.test(id)) throw new Error('This CV was not found.'); return path.join(JOBS, `${id}.${ext}`); };
function putJob(id, ext, t) { fs.mkdirSync(JOBS, { recursive: true, mode: 0o700 }); put(job(id, ext), t); }
function openJob(id) { const t = read(job(id, 'json')), html = read(job(id, 'html')); if (!t || !html) throw new Error('This CV was not found.'); return { ...JSON.parse(t), html }; }
const jobs = () => { let l; try { l = fs.readdirSync(JOBS); } catch (e) { if (e.code === 'ENOENT') return []; throw e; } return l.filter((f) => /^\d+\.json$/.test(f)).map((f) => { const { id, company, role, at } = JSON.parse(read(path.join(JOBS, f))); return { id, company, role, at }; }).sort((a, b) => b.at - a.at); };
function addJob(about, html) { checked(html); const id = String(Date.now()); putJob(id, 'html', html); putJob(id, 'json', JSON.stringify({ ...about, id, at: Date.now() })); return id; }
function saveJob(id, html, off) { const { html: _, ...d } = openJob(id); putJob(id, 'html', checked(html)); if (off) putJob(id, 'json', JSON.stringify({ ...d, off })); }

// Prints in a hidden window with scripts off and no network.
async function pdf(html, out) {
  checked(html); const src = `${out}.html`, ses = session.fromPartition('cv-print');
  ses.webRequest.onBeforeRequest((d, cb) => cb({ cancel: !/^(file|data):/.test(d.url) }));
  fs.writeFileSync(src, html, { mode: 0o600 });
  const w = new BrowserWindow({ show: false, webPreferences: { session: ses, javascript: false, sandbox: true } });
  try { await w.loadFile(src); fs.writeFileSync(out, await w.webContents.printToPDF({ pageSize: 'A4', preferCSSPageSize: true, printBackground: true, generateTaggedPDF: true }), { mode: 0o600 }); }
  finally { w.destroy(); fs.rmSync(src, { force: true }); }
  return out;
}
const about = () => { const c = latest(); return c ? `\n\nCurrent CV. It is newer than anything above, so if a fact differs the CV is right:\n${text(c)}` : ''; };
const notes = () => { const n = read(at('notes.md')); return n ? `\n\nPrivate preparation notes with the facts behind the CV:\n${n.slice(0, 30000)}` : ''; };
module.exports = { open, draft, discard, save, restore, text, name, pdf, jobs, openJob, addJob, saveJob, about, notes, latest };
