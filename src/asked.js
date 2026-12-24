// Interview questions that candidates posted online. Claude finds them; this file checks that the words really are on the page.
const coach = require('./coach'), { decode } = require('./jobs');
const words = (s) => (decode(String(s || '')).toLowerCase().match(/[\p{L}\p{N}]+/gu) || []).join(' ');
const pageWords = (html) => words(String(html).replace(/<(script|style)\b[\s\S]*?<\/\1>/gi, ' ').replace(/<\/?(b|i|em|strong|span|a|code|mark|u)\b[^>]*>/gi, '').replace(/<[^>]+>/g, ' '));
const safe = (u) => { try { const x = new URL(u); return x.protocol === 'https:' && !x.port && /\.[a-z]{2,}$/i.test(x.hostname) && !/\.(local|localhost|internal|test)$/i.test(x.hostname) ? x.href : null; } catch { return null; } };
// The page must hold the quote and name the company. Anything else is dropped.
function check(found, pages, company) {
  const seen = new Set(), name = words(company);
  return found.filter((q) => {
    const page = ` ${pages[q.url] || ''} `, quote = words(q.quote), key = words(q.question);
    if (!name || !key || quote.split(' ').length < 3 || !page.includes(` ${quote} `) || !page.includes(` ${name} `) || seen.has(key)) return false;
    return seen.add(key);
  }).slice(0, 5);
}
async function read(url) {
  try { const r = await fetch(url, { signal: AbortSignal.timeout(15000) }); return r.ok && safe(r.url) ? pageWords((await r.text()).slice(0, 3e6)) : ''; } catch { return ''; }
}
async function find(company, role, cwd) {
  const found = (await coach.asked(company, role, cwd)).map((q) => ({ ...q, url: safe(q.url) })).filter((q) => q.url);
  const urls = [...new Set(found.map((q) => q.url))], pages = Object.fromEntries(await Promise.all(urls.map(async (u) => [u, await read(u)])));
  return check(found, pages, company).map((q) => ({ text: q.question, url: q.url, site: new URL(q.url).hostname.replace(/^www\./, ''), about: [q.role, q.year].filter(Boolean).join(', ').slice(0, 100) }));
}
module.exports = { find, check, pageWords, safe };
