const DAY = 864e5, FRESH = 60 * DAY;
const SKIP = /\b(manager|director|head|vp|vice president|sales|account|marketing|marketer|recruit\w*|designer|analyst|counsel|legal|intern|internship|trainee|junior|support|success|partner\w*|operations|writer|consultant|solutions? (?:engineer|architect)|customer|editor|policy|freelance|deal desk|business development|talent|teacher|tutor|trainer|annotator)\b/i;
const KINDS = [
  ['Mobile + AI', /\b(flutter|android|ios|mobile|react native|kotlin|swift)\b/i],
  ['AI engineer', /\b(ai|a\.i\.|genai|llms?|agents?|agentic|machine learning|ml)\b.*\b(engineer|developer|scientist)|\b(engineer|developer)\b.*\b(ai|genai|llms?|agents?|agentic|machine learning|ml)\b/i],
  ['Product', /\b(product engineer|founding engineer|full.?stack (?:product )?engineer)\b/i],
];
const kindOf = (title) => (SKIP.test(title) ? null : KINDS.find(([, re]) => re.test(title))?.[0] || null);

// "Remote" alone is open to anyone; "Remote - US" is not.
function placeFits(place, places) {
  const p = String(place || '').toLowerCase();
  if (places.some((x) => new RegExp(`\\b${x.toLowerCase()}\\b`).test(p))) return 'local';
  const rest = p.replace(/\b(fully|remote|anywhere|worldwide|global(ly)?|apac|asia|hybrid|distributed|in|the|world|friendly|work|from|home)\b/g, '').replace(/[^\p{L}]/gu, '');
  return ANYWHERE.test(p) && !rest ? 'remote' : null;
}
const CITIES = [['Bengaluru', /bengaluru|bangalore/i], ['Delhi NCR', /\b(delhi|ncr|gurgaon|gurugram|noida|faridabad|ghaziabad)\b/i], ['Mumbai', /mumbai|\bthane\b/i], ['Pune', /\bpune\b/i], ['Hyderabad', /hyderabad/i], ['Chennai', /chennai/i], ['Kolkata', /kolkata/i], ['Ahmedabad', /ahmedabad/i], ['Jaipur', /jaipur/i], ['Kochi', /\b(kochi|cochin)\b/i], ['Chandigarh', /chandigarh|mohali/i], ['Indore', /\bindore\b/i]];
const ANYWHERE = /remote|anywhere|worldwide|global|apac|asia/i;
// The names shown in the place filter. A job can be in several cities, and remote too.
const areas = (places) => [...new Set(places.flatMap((p) => { const l = CITIES.filter(([, re]) => re.test(p)).map(([n]) => n); if (ANYWHERE.test(p)) l.push('Remote'); return l.length ? l : ['India, no city given']; }))];
const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', rsquo: '’', lsquo: '‘', rdquo: '”', ldquo: '“', ndash: '–', mdash: '—', bull: '•', hellip: '…' };
const decode = (s) => s.replace(/&(#x[\da-f]+|#\d+|\w+);/gi, (m, e) => { if (e[0] !== '#') return ENTITIES[e.toLowerCase()] ?? m; const n = e[1].toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : Number(e.slice(1)); return n > 0 && n < 0x110000 ? String.fromCodePoint(n) : ''; });
const plain = (html) => decode(decode(String(html || '')).replace(/<(style|script)[\s\S]*?<\/\1>/gi, '').replace(/<li[^>]*>/gi, '\n• ').replace(/<br\s*\/?>|<\/(p|div|h\d|ul|ol)>/gi, '\n').replace(/<[^>]+>/g, '')).replace(/[ \t]+/g, ' ').replace(/\n\s*\n\s*/g, '\n\n').trim();
const link = (u) => (/^https:\/\//.test(u || '') ? u : null);
const date = (v) => { const t = typeof v === 'number' ? (v < 1e12 ? v * 1000 : v) : Date.parse(v); return Number.isFinite(t) ? t : null; };
const nice = (slug) => ({ razorpaysoftwareprivatelimited: 'Razorpay', gitlab: 'GitLab', mongodb: 'MongoDB', openai: 'OpenAI', inmobi: 'InMobi', observeai: 'Observe.AI', hackerrank: 'HackerRank', cred: 'CRED', posthog: 'PostHog', livekit: 'LiveKit', elevenlabs: 'ElevenLabs', smallest: 'Smallest AI', clickup: 'ClickUp', fampay: 'FamPay', e2b: 'E2B', purestorage: 'Pure Storage', highradius: 'HighRadius', sentinellabs: 'SentinelOne', gleanwork: 'Glean', ixigo: 'ixigo' }[slug] || slug[0].toUpperCase() + slug.slice(1));

const get = async (url) => { const r = await fetch(url, { signal: AbortSignal.timeout(20000), headers: { accept: 'application/json' } }); if (!r.ok) throw new Error(`${r.status}`); return r.json(); };
const SOURCES = {
  greenhouse: async (s) => (await get(`https://boards-api.greenhouse.io/v1/boards/${s}/jobs`)).jobs.map((j) => ({ id: `greenhouse/${s}/${j.id}`, role: j.title, company: nice(s), places: [j.location?.name], url: link(j.absolute_url), at: date(j.first_published || j.updated_at) })),
  ashby: async (s) => (await get(`https://api.ashbyhq.com/posting-api/job-board/${s}`)).jobs.map((j) => ({ id: `ashby/${s}/${j.id}`, role: j.title, company: nice(s), places: [j.location, ...(j.secondaryLocations || []).map((x) => x.location)], url: link(j.jobUrl), at: date(j.publishedAt), about: j.descriptionPlain })),
  lever: async (s) => (await get(`https://api.lever.co/v0/postings/${s}?mode=json`)).map((j) => ({ id: `lever/${s}/${j.id}`, role: j.text, company: nice(s), places: j.categories?.allLocations || [j.categories?.location], url: link(j.hostedUrl), at: date(j.createdAt), about: [j.descriptionPlain, ...(j.lists || []).map((l) => `${l.text}\n${plain(l.content)}`), j.additionalPlain].filter(Boolean).join('\n\n') })),
  smartrecruiters: async (s) => (await get(`https://api.smartrecruiters.com/v1/companies/${s}/postings?country=in&limit=100`)).content.map((j) => ({ id: `smartrecruiters/${s}/${j.id}`, role: j.name, company: nice(s), places: [`${j.location?.remote ? 'Remote, ' : ''}${j.location?.city ? `${j.location.city}, ` : ''}India`], url: link(`https://jobs.smartrecruiters.com/${s}/${j.id}`), at: date(j.releasedDate) })),
};
// Search results come 20 to a page. Five pages of each search is enough and keeps the check quick.
async function himalayas(q, country) {
  const all = [];
  for (let page = 1; page <= 5; page++) {
    let r; try { r = await get(`https://himalayas.app/jobs/api/search?q=${encodeURIComponent(q)}&country=${country}&page=${page}`); } catch (e) { if (page === 1) throw e; break; }
    all.push(...r.jobs); if (!r.jobs.length || page * 20 >= r.totalCount) break;
  }
  return all.map((j) => ({ id: `himalayas/${j.guid}`, role: j.title, company: j.companyName, places: j.locationRestrictions?.length ? j.locationRestrictions.map((x) => `Remote, ${x}`) : ['Remote'], url: link(j.applicationLink || j.guid), at: date(j.pubDate), about: plain(j.description || j.excerpt), via: 'Himalayas' }));
}

async function scan(cfg, now = Date.now()) {
  const work = [...Object.keys(SOURCES).flatMap((k) => (cfg[k] || []).map((s) => [`${k}/${s}`, () => SOURCES[k](s)])), ...(cfg.searches || []).map((q) => [`himalayas/${q}`, () => himalayas(q, cfg.country)])];
  const found = [], failed = [];
  let i = 0;
  await Promise.all(Array.from({ length: 8 }, async () => { while (i < work.length) { const [name, fn] = work[i++]; try { found.push(...await fn()); } catch { failed.push(name); } } }));
  if (work.length && failed.length === work.length) throw new Error('No job site could be reached. Check your internet connection.');
  const seen = new Map(), jobs = [];
  for (const j of found) {
    const kind = kindOf(j.role || ''), fits = j.places.filter(Boolean).map((p) => [p, placeFits(p, cfg.places)]).filter(([, f]) => f).sort((a, b) => (a[1] > b[1]) - (a[1] < b[1])).map(([p]) => p);
    const key = `${j.company}|${j.role}`.toLowerCase();
    if (!kind || !fits.length || !j.url || (j.at && now - j.at > FRESH)) continue;
    // The same role posted once per city becomes one job with all its places.
    const same = seen.get(key); if (same) { same.places = [...new Set([...same.places, ...fits])]; continue; }
    const job = { ...j, kind, places: [...new Set(fits)], about: j.about?.slice(0, 12000) || null }; seen.set(key, job); jobs.push(job);
  }
  for (const j of jobs) j.place = j.places.slice(0, 3).join(' or ') + (j.places.length > 3 ? ` and ${j.places.length - 3} more` : '');
  return { at: now, failed, jobs: jobs.sort((a, b) => (b.at || 0) - (a.at || 0)).slice(0, 500) };
}
async function about(job) {
  if (job.about && !job.id.startsWith('himalayas/')) return job.about;
  const [src, slug, id] = job.id.split('/');
  if (src === 'greenhouse') return plain((await get(`https://boards-api.greenhouse.io/v1/boards/${slug}/jobs/${id}`)).content).slice(0, 12000);
  if (src === 'smartrecruiters') return Object.values((await get(`https://api.smartrecruiters.com/v1/companies/${slug}/postings/${id}`)).jobAd?.sections || {}).filter((x) => x?.text).map((x) => `${x.title || ''}\n${plain(x.text)}`).join('\n\n').slice(0, 12000);
  return job.about || '';
}
module.exports = { scan, about, kindOf, placeFits, areas, plain, decode };
