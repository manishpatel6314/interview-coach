const { plain } = require('./jobs');
// Hacker News stories with at least 100 points. Its search also finds similar spellings, so titles are checked again here.
const HN = (words) => `https://hn.algolia.com/api/v1/search_by_date?tags=story&restrictSearchableAttributes=title&numericFilters=points%3E100&hitsPerPage=40&query=${words.join('%20')}&optionalWords=${words.join('%20')}`;
const stories = (reply, words) => reply.hits.filter((h) => /^https:/.test(h.url || '') && new RegExp(`\\b(${words.join('|')})\\b`, 'i').test(h.title)).map((h) => ({ title: h.title, url: h.url, at: h.created_at_i * 1000, about: '' }));
const SOURCES = [
  ['Flutter', 'Mobile', 'https://medium.com/feed/flutter'], ['Android Developers', 'Mobile', 'https://android-developers.googleblog.com/feeds/posts/default?alt=rss'],
  ['ProAndroidDev', 'Mobile', 'https://proandroiddev.com/feed'], ['Kotlin', 'Mobile', 'https://blog.jetbrains.com/kotlin/feed/'],
  ['Claude Engineering', 'AI', 'https://claude.dev/rss.xml'], ['Hacker News', 'AI', ['agent', 'agents', 'MCP', 'LLM', 'LLMs']],
  ['Model Context Protocol', 'AI', 'https://blog.modelcontextprotocol.io/index.xml'], ['Simon Willison', 'AI', 'https://simonwillison.net/atom/entries/'],
  ['Hamel Husain', 'AI', 'https://hamel.dev/index.xml'], ['Eugene Yan', 'AI', 'https://eugeneyan.com/rss/'], ['Hugging Face', 'AI', 'https://huggingface.co/blog/feed.xml'],
  ['Hacker News', 'Security', ['vulnerability', 'vulnerabilities', 'breach', 'exploit', 'malware', 'malicious']], ['Cloudflare', 'Architecture', 'https://blog.cloudflare.com/rss/'],
  ['Netflix Technology', 'Architecture', 'https://netflixtechblog.com/feed'], ['GitHub Engineering', 'Architecture', 'https://github.blog/engineering/feed/'],
  ['ByteByteGo', 'Architecture', 'https://blog.bytebytego.com/feed'], ['Martin Fowler', 'Architecture', 'https://martinfowler.com/feed.atom'], ['Engineering at Meta', 'Architecture', 'https://engineering.fb.com/feed/'],
  ['Silicon Valley Product Group', 'Product', 'https://www.svpg.com/feed/'],
];
const inner = (x, ...tags) => { for (const t of tags) { const m = x.match(new RegExp(`<${t}(?:\\s[^>]*)?>([\\s\\S]*?)</${t}>`)); if (m) return m[1].replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1').trim(); } return ''; };
function parse(xml) {
  return [...xml.matchAll(/<(item|entry)[\s>][\s\S]*?<\/\1>/g)].map(([x]) => {
    const url = plain(inner(x, 'link')) || [...x.matchAll(/<link\b[^>]*>/g)].map(([l]) => ({ rel: l.match(/rel=["'](\w+)/)?.[1] || 'alternate', href: l.match(/href=["']([^"']+)/)?.[1] })).find((l) => l.rel === 'alternate')?.href || '';
    const about = plain(inner(x, 'description', 'summary', 'content')).replace(/\s+/g, ' ').replace(/(Article|Comments) URL:[\s\S]*/, '').trim();
    return { title: plain(inner(x, 'title')).replace(/\s+/g, ' '), url: plain(url).split('?source=')[0], at: Date.parse(inner(x, 'pubDate', 'published', 'updated')) || 0, about: about.length > 180 ? `${about.slice(0, 180).replace(/\s\S*$/, '')}…` : about };
  }).filter((a) => a.title && /^https:\/\//.test(a.url));
}
async function load(now = Date.now()) {
  const lists = await Promise.all(SOURCES.map(async ([source, topic, url]) => {
    try { const words = Array.isArray(url) && url, r = await fetch(words ? HN(words) : url, { signal: AbortSignal.timeout(15000) }); if (!r.ok) return []; return (words ? stories(await r.json(), words) : parse(await r.text())).filter((a) => now - a.at < 120 * 864e5).sort((a, b) => b.at - a.at).slice(0, 3).map((a) => ({ ...a, source, topic })); } catch { return []; }
  }));
  const seen = new Set(), all = lists.flat().filter((a) => !seen.has(a.url) && seen.add(a.url)); if (!all.length) throw new Error('No articles could be loaded. Check your internet connection.');
  return { at: now, articles: all.sort((a, b) => b.at - a.at) };
}
// An article the person found somewhere else. Its title comes from the page when the page allows it.
async function link(text) {
  let u; try { u = new URL(String(text).trim()); } catch { throw new Error('Paste a full web address that starts with https.'); }
  if (u.protocol !== 'https:') throw new Error('Paste a full web address that starts with https.');
  let title = ''; try { const r = await fetch(u, { signal: AbortSignal.timeout(10000) }); if (r.ok) title = plain(inner((await r.text()).slice(0, 300000), 'title')).replace(/\s+/g, ' ').slice(0, 200); } catch {}
  return { title: title || u.hostname + u.pathname, url: u.href, at: Date.now(), about: '', source: u.hostname.replace(/^www\./, ''), topic: 'Yours' };
}
module.exports = { load, link, parse, stories };
