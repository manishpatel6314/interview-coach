// Tailoring may reword, reorder and leave out. These checks stop it from adding anything.
const numbers = (t) => (t.match(/\d[\d,.]*/g) || []).map((n) => n.replace(/,/g, '').replace(/\.+$/, ''));
const items = (t) => t.split(/,(?![^(]*\))/).map((x) => x.trim()).filter(Boolean);
const RANK = /\b(senior|staff|principal|lead|head|architect|manager|expert)\b/gi;

// Says why a new wording is not allowed, or returns null.
function refuse(part, text, parts) {
  const from = part.kind === 'summary' || part.kind === 'title' ? parts.map((x) => x.text).join('\n') : part.text;
  const extra = numbers(text).filter((n) => !numbers(from).includes(n));
  if (extra.length) return `it added the number ${extra[0]}`;
  if (part.kind === 'skill') { const have = new Set(items(part.text).map((x) => x.toLowerCase())), added = items(text).find((x) => !have.has(x.toLowerCase())); if (added) return `it added the skill ${added}`; }
  if (part.kind === 'title') { const had = (part.text.match(RANK) || []).map((x) => x.toLowerCase()), up = (text.match(RANK) || []).find((x) => !had.includes(x.toLowerCase())); if (up) return `it added the title ${up}`; }
  return null;
}
function clean(r, parts) {
  const by = new Map(parts.map((x) => [x.id, x])), changes = [], refused = [], seen = new Set();
  for (const e of r.edits) {
    const part = by.get(e.id), text = e.text.trim(); if (!part || seen.has(e.id) || !text || text === part.text) continue;
    seen.add(e.id); const no = refuse(part, text, parts);
    if (no) refused.push({ id: e.id, before: part.text, after: text, why: no }); else changes.push({ id: e.id, before: part.text, after: text, why: e.why });
  }
  // Every list keeps at least one point, so no job or project is left empty.
  const left = {}; for (const x of parts) if (x.kind === 'bullet') left[x.list] = (left[x.list] || 0) + 1;
  for (const d of r.drop) { const part = by.get(d.id); if (part?.kind !== 'bullet' || seen.has(d.id) || left[part.list] < 2) continue; seen.add(d.id); left[part.list]--; changes.push({ id: d.id, before: part.text, after: null, why: d.why }); }
  return { changes, refused, order: [...new Set(r.order)].filter((id) => by.get(id)?.kind === 'bullet') };
}
module.exports = { clean };
