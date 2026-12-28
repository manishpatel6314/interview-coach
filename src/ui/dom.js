export const call = async (name, ...a) => { const r = await window.coach[name](...a); if (r.error) throw new Error(r.error); return r.ok; };
const flat = (k) => k.flat(9).filter((x) => x !== null && x !== undefined && x !== false);
// Text is always added as text, never as HTML, so pages and job posts cannot inject anything.
export function el(tag, props = {}, ...kids) {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) if (/^(aria-|role$|style$)/.test(k)) n.setAttribute(k, v); else n[k] = v;
  n.append(...flat(kids)); return n;
}
export const div = (c, ...k) => el('div', { className: c }, ...k);
export const card = (...k) => el('section', { className: 'card col' }, ...k);
export const h1 = (t) => el('h1', {}, t), h2 = (t) => el('h2', {}, t), h3 = (t) => el('h3', {}, t);
export const p = (t, c = '') => el('p', { className: c }, t), soft = (t) => p(t, 'soft');
export const btn = (t, onclick, c = '') => el('button', { type: 'button', className: c, onclick }, t);
export const bullets = (l) => el('ul', { className: 'dots' }, l.map((x) => el('li', {}, x)));
export const field = (name, input) => el('label', {}, name, input);
const svg = (html) => { const t = document.createElement('template'); t.innerHTML = html; return t.content.firstChild; };
const PATHS = {
  today: '<path d="M4 11l8-7 8 7v9h-5v-6H9v6H4z"/>', practice: '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0014 0M12 18v3"/>', coding: '<path d="M8 7l-5 5 5 5M16 7l5 5-5 5"/>',
  plan: '<path d="M4 6l2 2 3-4M4 13l2 2 3-4M4 20l2 2 3-4M13 6h8M13 13h8M13 20h8"/>',
  models: '<path d="M12 3l8 4.5v9L12 21l-8-4.5v-9zM4 7.5l8 4.5 8-4.5M12 12v9"/>',
  cv: '<path d="M6 3h9l4 4v14H6zM14 3v5h5M9 13h7M9 17h7"/>', jobs: '<rect x="3" y="7" width="18" height="13" rx="2"/><path d="M8 7V4h8v3M3 13h18"/>', interviews: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>', feed: '<path d="M5 4h14v16H5zM9 9h6M9 13h6"/>',
};
export const icon = (n) => svg(`<svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${PATHS[n]}</svg>`);
export const FACE = () => svg('<svg role="img" aria-label="Your interviewer" width="72" height="72" viewBox="0 0 72 72" style="flex:none"><circle cx="36" cy="36" r="36" fill="#FFCB5C"/><path d="M12 63c3-15 13-20 24-20s21 5 24 20a36 36 0 01-48 0z" fill="#0B626A"/><circle cx="36" cy="29" r="14" fill="#8A5636"/><path d="M21 29c-1-13 7-18 15-18s16 5 15 18c-4-2-6-7-7-10-6 4-15 4-19 3-1 3-2 5-4 7z" fill="#12282D"/></svg>');
export const PICTURE = () => svg(`<svg role="img" aria-label="An agent being checked by three tests" viewBox="0 0 360 280" preserveAspectRatio="xMidYMid slice"><rect x="42" y="96" width="96" height="88" rx="22" fill="#FFCB5C"/><circle cx="74" cy="136" r="7" fill="#12282D"/><circle cx="106" cy="136" r="7" fill="#12282D"/><path d="M90 96V76" stroke="#FFCB5C" stroke-width="6"/><circle cx="90" cy="70" r="9" fill="#FFCB5C"/><path d="M138 140h44M182 140V70h34M182 140h34M182 140v70h34" fill="none" stroke="#BFE0E0" stroke-width="4"/>${[70, 140, 210].map((y, i) => `<circle cx="244" cy="${y}" r="26" fill="#FFF"/><path d="${i === 1 ? `M235 ${y - 9}l18 18M253 ${y - 9}l-18 18` : `M233 ${y}l8 9 15-17`}" fill="none" stroke="${i === 1 ? '#A8321C' : '#0B626A'}" stroke-width="5" stroke-linecap="round"/>`).join('')}</svg>`);

export const TRACKS = { cv: 'Your CV', story: 'Your experience', mobile: 'Mobile', flutter: 'Flutter', ai: 'AI engineering', product: 'Product', breadth: 'Senior breadth', design: 'System design', code: 'Coding', job: 'Job interviews', reading: 'Reading' };
export const average = (l) => { const v = l.filter((x) => Number.isFinite(x)); return v.length ? Math.round(v.reduce((a, b) => a + b, 0) / v.length) : null; };
export const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
export function ago(t) { const m = Math.round((Date.now() - t) / 6e4); return m < 2 ? 'just now' : m < 60 ? `${m} minutes ago` : m < 1440 ? plural(Math.round(m / 60), 'hour') + ' ago' : plural(Math.round(m / 1440), 'day') + ' ago'; }
export const day = (t) => new Date(t).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' });
export const clock = (t) => new Date(t).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });

// One screen at a time. `alive` tells slow work whether its screen is still open.
const view = document.querySelector('#view'); let page = 0, leave = [];
export const onLeave = (fn) => leave.push(fn);
export function show(...kids) {
  page++; const old = leave; leave = []; old.forEach((f) => f()); call('hush').catch(() => {});
  view.replaceChildren(...flat(kids)); view.scrollTo(0, 0); view.focus({ preventScroll: true });
  const mine = page; return () => mine === page;
}
// Shows a waiting message, runs the work, then draws the result or a retry button.
export async function load(message, work, draw, back) {
  const alive = show(p(message, 'soft'));
  try { const r = await work(); if (alive()) await draw(r); }
  catch (e) { if (alive()) show(p(e.message, 'error'), div('row', btn('Try again', () => load(message, work, draw, back), 'main'), back && btn('Back', back))); }
}
export async function busy(b, text, work) { const t = b.textContent; b.disabled = true; b.textContent = text; try { return await work(); } finally { b.disabled = false; b.textContent = t; } }
export let speaking = false; let turn = 0;
export async function speak(text) { const n = ++turn; speaking = true; try { await call('say', text, localStorage.voice || 'Daniel'); } catch {} finally { if (n === turn) speaking = false; } }
export async function quiet() { turn++; const was = speaking; speaking = false; await call('hush').catch(() => {}); return was; }
export const routes = {}; export const go = (name, ...a) => { for (const b of document.querySelectorAll('#nav button')) b.toggleAttribute('aria-current', b.dataset.to === name); return routes[name](...a); };
