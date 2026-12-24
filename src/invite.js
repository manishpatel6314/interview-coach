// Reads a calendar invite (.ics). It only suggests values; the person confirms them in the form.
const WINDOWS = { 'India Standard Time': 'Asia/Kolkata', 'GMT Standard Time': 'Europe/London', 'W. Europe Standard Time': 'Europe/Berlin', 'Eastern Standard Time': 'America/New_York', 'Central Standard Time': 'America/Chicago', 'Pacific Standard Time': 'America/Los_Angeles', 'Singapore Standard Time': 'Asia/Singapore', UTC: 'UTC' };
function toInstant([y, mo, d, h, mi, s], zone) {
  const wall = Date.UTC(y, mo - 1, d, h, mi, s);
  const offset = (t) => { const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: zone, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric' }).formatToParts(t).map((x) => [x.type, Number(x.value)])); return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second) - t; };
  const first = wall - offset(wall); return wall - offset(first);
}
function when(line) {
  if (!line) return null;
  const m = line.value.match(/^(\d{4})(\d\d)(\d\d)(?:T(\d\d)(\d\d)(\d\d)?(Z)?)?$/); if (!m) return null;
  const parts = [m[1], m[2], m[3], m[4] || 0, m[5] || 0, m[6] || 0].map(Number);
  if (!m[4]) return { at: null, note: 'The invite has a date but no time.' };
  if (m[7]) return { at: Date.UTC(parts[0], parts[1] - 1, ...parts.slice(2)) };
  const id = line.params.match(/TZID="?([^";:]+)/)?.[1], zone = WINDOWS[id] || id;
  if (zone) { try { return { at: toInstant(parts, zone) }; } catch {} }
  return { at: new Date(parts[0], parts[1] - 1, ...parts.slice(2)).getTime(), note: 'The invite does not give a time zone I know. Check the time.' };
}
const events = (ics) => [...String(ics).replace(/\r?\n[ \t]/g, '').matchAll(/BEGIN:VEVENT([\s\S]*?)END:VEVENT/g)].map((m) => m[1]);
function parse(ics) {
  const [block] = events(ics);
  if (!block) throw new Error('This file does not contain a calendar invite.');
  if (/METHOD:CANCEL/.test(ics)) throw new Error('This invite was cancelled.');
  return event(block);
}
function event(block) {
  const get = (n) => { const m = block.match(new RegExp(`^${n}((?:;(?:"[^"]*"|[^:"\\r\\n])*)?):(.*)$`, 'm')); return m && { params: m[1], value: m[2].trim() }; };
  const txt = (n) => (get(n)?.value || '').replace(/\\n/gi, '\n').replace(/\\([,;\\])/g, '$1');
  if (txt('STATUS') === 'CANCELLED') throw new Error('This invite was cancelled.');
  const start = when(get('DTSTART')), end = when(get('DTEND')), notes = txt('DESCRIPTION').slice(0, 2000);
  if (!start) throw new Error('I could not read the date in this invite.');
  const d = txt('DURATION').match(/PT(?:(\d+)H)?(?:(\d+)M)?/);
  return { uid: txt('UID'), title: txt('SUMMARY'), at: start.at, warning: start.note || null, minutes: start.at && end?.at > start.at ? Math.round((end.at - start.at) / 60000) : d ? (Number(d[1]) || 0) * 60 + (Number(d[2]) || 0) || 60 : 60, link: `${txt('URL')} ${txt('LOCATION')} ${notes}`.match(/https:\/\/[^\s<>"]+/)?.[0] || '', notes };
}
// Coming events with a set time. Repeating ones are left out: interviews do not repeat.
function upcoming(ics, now = Date.now()) {
  return events(ics).filter((b) => !/^RRULE/m.test(b)).flatMap((b) => { try { return [event(b)]; } catch { return []; } }).filter((e) => e.uid && e.at && e.at + e.minutes * 6e4 > now).sort((a, b) => a.at - b.at).slice(0, 30);
}
// The private address from Google Calendar's settings. It can only read, and only this host is ever called.
async function calendar(address) {
  if (!/^https:\/\/calendar\.google\.com\/calendar\/ical\/[^/\s]+\/private-[^/\s]+\/basic\.ics$/.test(address)) throw new Error('This is not the secret address. It starts with https://calendar.google.com/calendar/ical/ and ends with basic.ics.');
  let r; try { r = await fetch(address, { redirect: 'error', signal: AbortSignal.timeout(20000) }); } catch { throw new Error('Google Calendar could not be reached. Check your internet connection.'); }
  if (!r.ok) throw new Error('Google Calendar did not accept this address. Copy it again from the calendar settings.');
  const ics = await r.text(); if (!/BEGIN:VCALENDAR/.test(ics)) throw new Error('Google did not send a calendar for this address.');
  return upcoming(ics);
}
module.exports = { parse, upcoming, calendar };
