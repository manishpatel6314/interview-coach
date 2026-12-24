const test = require('node:test'), assert = require('node:assert');
const { kindOf, placeFits, areas, plain } = require('../src/jobs'), { parse, stories } = require('../src/feed'), invite = require('../src/invite');
test('sorts job titles into target roles and skips others', () => {
  assert.equal(kindOf('Senior Flutter Engineer'), 'Mobile + AI'); assert.equal(kindOf('Staff AI Engineer'), 'AI engineer'); assert.equal(kindOf('Product Engineer'), 'Product');
  for (const t of ['Engineering Manager, Android', 'AI Sales Engineer', 'Android Intern', 'Data Engineer']) assert.equal(kindOf(t), null, t);
});
test('remote is only open when no other country is named', () => {
  const p = ['India', 'Bangalore'];
  assert.equal(placeFits('Bangalore, India', p), 'local'); assert.equal(placeFits('Remote', p), 'remote'); assert.equal(placeFits('Remote - US', p), null); assert.equal(placeFits('Indiana, US', p), null);
});
test('one job can be in several cities and remote', () => {
  assert.deepEqual(areas(['Bangalore, India', 'Gurugram']), ['Bengaluru', 'Delhi NCR']); assert.deepEqual(areas(['Remote, India']), ['Remote']); assert.deepEqual(areas(['India']), ['India, no city given']); assert.deepEqual(areas(['Pune or Remote']), ['Pune', 'Remote']);
});
test('job text loses tags and scripts', () => assert.equal(plain('&lt;p&gt;Hi &amp;amp; bye&lt;/p&gt;<script>x</script>'), 'Hi & bye'));
test('reads RSS and Atom, and drops unsafe links', () => {
  const a = parse('<rss><item><title><![CDATA[One &amp; two]]></title><link>https://a.example/1</link><pubDate>Mon, 21 Dec 2026 10:00:00 GMT</pubDate></item><item><title>Bad</title><link>javascript:x</link></item></rss>');
  assert.equal(a.length, 1); assert.equal(a[0].title, 'One & two');
  assert.equal(parse('<feed><entry><title>T</title><link rel="self" href="https://a.example/s"/><link href="https://a.example/2" rel="alternate"/><published>2026-12-21T00:00:00Z</published></entry></feed>')[0].url, 'https://a.example/2');
});
test('Hacker News keeps whole-word matches with a safe link', () => {
  const hits = ['Agent skills', 'A place renamed', 'Unsafe agent'].map((title, i) => ({ title, created_at_i: 1, url: i === 2 ? 'http://a.example' : 'https://a.example' }));
  assert.deepEqual(stories({ hits }, ['agent', 'name']).map((s) => s.title), ['Agent skills']);
});
const ics = (l) => `BEGIN:VCALENDAR\r\nBEGIN:VEVENT\r\nSUMMARY:Call\\, round 1\r\n${l}\r\nDESCRIPTION:Join https://meet.example/a\r\n bc\r\nEND:VEVENT\r\nEND:VCALENDAR`;
test('invite times keep their time zone', () => {
  const r = invite.parse(ics('DTSTART;TZID=Asia/Kolkata:20270104T163000\r\nDTEND;TZID=Asia/Kolkata:20270104T170000'));
  assert.equal(new Date(r.at).toISOString(), '2027-01-04T11:00:00.000Z'); assert.equal(r.minutes, 30); assert.equal(r.title, 'Call, round 1'); assert.equal(r.link, 'https://meet.example/abc');
  assert.equal(new Date(invite.parse(ics('DTSTART;TZID=India Standard Time:20270104T163000')).at).toISOString(), '2027-01-04T11:00:00.000Z');
  assert.ok(invite.parse(ics('DTSTART;TZID=Moon:20270104T163000')).warning); assert.throws(() => invite.parse('hello'));
});
test('calendar shows coming single events only', () => {
  const e = (uid, at, more = '') => `BEGIN:VEVENT\r\nUID:${uid}\r\nDTSTART:${at}\r\nSUMMARY:${uid}\r\n${more}END:VEVENT\r\n`;
  const all = e('late', '20270105T100000Z') + e('past', '20261201T100000Z') + e('weekly', '20270104T100000Z', 'RRULE:FREQ=WEEKLY\r\n') + e('off', '20270104T100000Z', 'STATUS:CANCELLED\r\n') + e('day', '20270104') + e('soon', '20270104T100000Z');
  assert.deepEqual(invite.upcoming(all, Date.UTC(2026, 11, 23)).map((x) => x.uid), ['soon', 'late']);
});
test('calendar calls only a Google secret address', () => assert.rejects(invite.calendar('https://evil.example/calendar.google.com/basic.ics'), /not the secret address/));
