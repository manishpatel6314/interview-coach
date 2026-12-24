// The plan is data/plan.json. Ticks are kept apart, so the plan can change without losing them.
const store = require('./store');
const blocks = (plan, day) => [...(day.blocks || plan.blocks.map((b) => ({ ...b, text: day[b.id] || b.text }))), ...(day.jobs || []).map((j) => ({ id: `apply ${j.name}`, title: `Apply to ${j.name}`, text: 'You apply yourself on their site, then tick this.', url: j.url }))];
function view(plan, ticks, today) {
  if (!plan) return null;
  const days = plan.days.map((d, i) => {
    const l = blocks(plan, d).map((b) => ({ ...b, done: Boolean(ticks[d.date]?.[b.id]) }));
    return { number: i + 1, date: d.date, topic: d.topic, goal: d.goal, blocks: l, left: l.filter((b) => !b.done).length, questions: (d.questions || []).map((q, n) => ({ id: `plan-${d.date}-${n}`, track: d.track || 'mobile', text: q })) };
  });
  // Before the plan starts this is the first day, and after it ends the last one.
  const now = days.findLast((d) => d.date <= today) || days[0];
  return { today, current: now.date, about: plan.about, rules: plan.rules || [], days };
}
const open = () => view(store.json('plan.json', null), store.json('plan-ticks.json', {}), store.today());
function tick(date, id, on) {
  const day = open()?.days.find((d) => d.date === date); if (!day?.blocks.some((b) => b.id === id)) throw new Error('This step is no longer in the plan.');
  const all = store.json('plan-ticks.json', {}); all[date] = { ...all[date], [id]: Boolean(on) };
  store.save('plan-ticks.json', all); return open();
}
const link = (url) => { if (!open()?.days.some((d) => d.blocks.some((b) => b.url === url))) throw new Error('This link is no longer in the plan.'); return url; };
module.exports = { view, open, tick, link };
