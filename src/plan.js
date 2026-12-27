// The plan is data/plan.json. Ticks are kept apart, so the plan can change without losing them.
const store = require('./store');
const blocks = (plan, day) => [...(day.blocks || plan.blocks.map((b) => ({ ...b, text: day[b.id] || b.text }))), ...(day.jobs || []).map((j) => ({ id: `apply ${j.name}`, title: `Apply to ${j.name}`, text: 'You apply yourself on their site, then tick this.', url: j.url }))];
const after = (date) => new Date(Date.parse(date) + 864e5).toISOString().slice(0, 10);
// Steps that end in code can be checked. A system design day has nothing to check in its study step.
const checks = (day, b) => b.check ?? (b.id === 'build' || (b.id === 'learn' && day.track !== 'design'));
function view(plan, ticks, today, work = {}) {
  if (!plan) return null;
  const days = plan.days.map((d, i) => {
    const l = blocks(plan, d).map((b) => ({ ...b, done: Boolean(ticks[d.date]?.[b.id]), check: checks(d, b), work: work[d.date]?.[b.id] || null }));
    return { number: i + 1, date: d.date, topic: d.topic, goal: d.goal, blocks: l, left: l.filter((b) => !b.done).length, questions: (d.questions || []).map((q, n) => ({ id: `plan-${d.date}-${n}`, track: q.track || d.track || 'mobile', text: q.text || q })) };
  });
  // An unfinished day waits for you, and the days after it move back. `date` stays the key for ticks; `on` is the date to show.
  // An application you have not sent does not hold up the study days.
  const waiting = days.filter((d) => d.blocks.some((b) => !b.done && !b.url));
  let next = today;
  for (const d of days) d.on = d.date;
  for (const d of waiting) { d.on = d.date > next ? d.date : next; next = after(d.on); }
  const now = waiting[0]?.on <= today ? waiting[0] : days.findLast((d) => d.date <= today) || days[0];
  const moved = waiting.length ? Math.round((Date.parse(waiting.at(-1).on) - Date.parse(waiting.at(-1).date)) / 864e5) : 0;
  return { today, current: now.date, finished: !waiting.length, moved, about: plan.about, rules: plan.rules || [], days };
}
const open = () => view(store.json('plan.json', null), store.json('plan-ticks.json', {}), store.today(), store.json('plan-work.json', {}));
function tick(date, id, on) {
  const day = open()?.days.find((d) => d.date === date); if (!day?.blocks.some((b) => b.id === id)) throw new Error('This step is no longer in the plan.');
  const all = store.json('plan-ticks.json', {}); all[date] = { ...all[date], [id]: Boolean(on) };
  store.save('plan-ticks.json', all); return open();
}
function step(date, id) {
  const d = open()?.days.find((x) => x.date === date), b = d?.blocks.find((x) => x.id === id && x.check);
  if (!b) throw new Error('This step is no longer in the plan.');
  return { ...b, topic: d.topic, goal: d.goal };
}
function saveWork(date, id, work) { const all = store.json('plan-work.json', {}); all[date] = { ...all[date], [id]: work }; store.save('plan-work.json', all); return open(); }
const link = (url) => { if (!open()?.days.some((d) => d.blocks.some((b) => b.url === url))) throw new Error('This link is no longer in the plan.'); return url; };
module.exports = { view, open, tick, link, step, saveWork };
