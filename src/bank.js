// [id, track, question]
const Q = `
s1|story|Introduce yourself in about ninety seconds, for a senior mobile role at an AI product company.
s2|story|Tell me about bringing a video timeline editor to mobile. What was the hardest decision, and what did you give up?
s3|story|Why are you looking for a new role now?
s4|story|Tell me about a time you disagreed with a technical decision. What happened?
s5|story|Describe a bug that was hard to find. How did you narrow it down?
s6|story|Tell me about a project that went badly. What did you change afterwards?
s7|story|How have you helped another engineer get better at their work?
s8|story|Tell me about a time you had to ship with incomplete requirements.
s9|story|What salary are you looking for, and how did you arrive at that number?
m1|flutter|How would you decide between Flutter and native Android for a new product?
m2|mobile|A list screen drops frames while scrolling. Walk me through how you find and fix the cause.
m3|flutter|How does Flutter talk to native code, and when would you choose F F I over platform channels?
m4|mobile|Explain Kotlin coroutines to an engineer who only knows threads. How does cancellation work?
m5|mobile|How would you design offline editing that syncs when the network returns? How do you handle conflicts?
m6|mobile|Your crash rate doubled after a release. What do you do in the first hour?
m7|mobile|How do you choose a state management approach in a large mobile app?
m8|mobile|What causes an application not responding error on Android, and how do you prevent it?
m9|mobile|How does recomposition work in Jetpack Compose, and how do you avoid unnecessary recompositions?
m10|mobile|How would you keep secrets and user tokens safe in a mobile app?
f1|flutter|What happens between calling setState and new pixels on screen? Explain the widget, element and render object trees.
f2|flutter|A Flutter screen drops frames while scrolling. How do you find the cause and fix it?
f3|flutter|How does the Dart event loop work, and when do you need an isolate?
f4|flutter|How do you choose between Riverpod, Bloc and plain Flutter state in a large app?
f5|flutter|When do keys matter in Flutter, and what goes wrong without them?
f6|flutter|How do constraints work in Flutter layout? Explain an unbounded height error and how you fix it.
f7|flutter|How do you find and fix a memory leak in a Flutter app?
f8|flutter|How do you add Flutter to an existing native Android and iOS app, and what are the costs?
f9|flutter|How do you test a Flutter app, and what do you leave to unit, widget and integration tests?
f10|flutter|How do you make a Flutter app start faster and ship a smaller download?
a1|ai|Explain retrieval augmented generation to a product manager, then tell me where it fails.
a2|ai|What is the Model Context Protocol, and when would you build an M C P server instead of a normal A P I?
a3|ai|How would you test whether an AI feature is good enough to ship?
a4|ai|Your AI agent costs too much per task. How do you bring the token usage down without hurting quality?
a5|ai|How do you design an agent loop that knows when to stop?
a6|ai|What is prompt injection, and how would you protect an agent that reads emails?
a7|ai|How would you stream model output into a mobile chat screen and handle dropped connections?
a8|ai|When would you use fine tuning, retrieval, or just a better prompt?
a9|ai|What are embeddings, and how does vector search find similar items?
a10|ai|How do you handle a model that returns wrong answers confidently?
p1|product|Pick an app you use every day. What would you improve first, and how would you know it worked?
p2|product|Users try an AI feature once and never return. How do you find out why?
p3|product|You have two weeks and three requests from important customers. How do you decide?
p4|product|How do you decide that a feature should be removed?
p5|product|Design the first version of an AI helper inside a video editing app. What do you leave out?
p6|product|An experiment raises signups but lowers retention. What do you do?
p7|product|How do you work with a designer when the design is expensive to build?
p8|product|What metrics would you watch in the first week after launching a mobile app?
b1|breadth|How do you choose between SQLite, Postgres, a document database and a vector database?
b2|breadth|Design an A P I that a mobile app can use for three years without breaking old versions.
b3|breadth|How do you set up testing for a mobile app so releases are fast and safe?
b4|breadth|Walk me through a safe mobile release, from merge to one hundred percent of users.
b5|breadth|How do you estimate a large project with many unknowns, and what do you tell your manager?
b6|breadth|You join a team with a slow, fragile codebase. What do you do in your first ninety days?
b7|breadth|What would you log and measure so you can debug a problem you cannot reproduce?
b8|breadth|How does a request travel from a mobile app to a database and back? Where can it be slow?
b9|breadth|How do you review code that was mostly written by AI?
b10|breadth|Two teams depend on your work and want different things. How do you lead without authority?
b11|breadth|When is rewriting a system the right choice, and how do you do it without stopping delivery?
b12|breadth|How do you use caching, and what goes wrong with it?
b13|breadth|How would you make a mobile app accessible, and how would you check it?
b14|breadth|Explain a technical decision with a large cost to a founder who does not write code.
`.trim().split('\n').map((l) => { const [id, track, text] = l.split('|'); return { id, track, text }; });
const D = `
d1|Build an M C P server that lets an AI assistant search and update a team's tasks. Explain the tools you expose, how you handle login and permissions, and which database you use and why.
d2|Build a mobile app that records meetings and gives a summary with action items. Walk me through the architecture, storage, and what happens with no network.
d3|Build a chat app with a streaming AI assistant for one hundred thousand users. Cover the client, the backend, chat history, and cost control.
d4|Build a document question and answer service for a company's internal files. Explain ingestion, search, permissions, and how you measure answer quality.
d5|Build a short video feed for mobile. Cover preloading, caching, playback performance, and how you rank videos.
d6|Build an expense tracker that reads receipts with AI. Explain your data model, how you handle wrong readings, and offline use.
d7|Build a mobile video editor that supports undo, autosave and export. How do you store projects, and where does rendering happen?
d8|Build an AI agent that reviews pull requests. Explain how it gets context, limits cost, and avoids noisy comments.
d9|Build a notification system for a mobile app that sends reminders at the right time in each user's time zone. Which queue and database do you use, and why?
d10|Build a language practice app that listens to users and corrects them. What runs on the device, what runs on the server, and why?
`.trim().split('\n').map((l) => { const [id, text] = l.split('|'); return { id, track: 'design', text }; });

// Unasked questions come first, then the ones asked longest ago.
function pick(list, asked) {
  const last = new Map(asked.map((id, i) => [id, i]));
  const rank = (q) => (last.has(q.id) ? last.get(q.id) : -1);
  const best = Math.min(...list.map(rank));
  const pool = list.filter((q) => rank(q) === best);
  return pool[Math.floor(Math.random() * pool.length)];
}
// The last question of a mock interview is about product or senior breadth.
const round = (asked) => [['story'], ['mobile'], ['flutter'], ['ai'], ['product', 'breadth']].map((t) => pick(Q.filter((q) => t.includes(q.track)), asked));
const drill = (track, asked) => { const out = []; for (let i = 0; i < 3; i++) out.push(pick(Q.filter((q) => q.track === track && !out.includes(q)), asked)); return out; };
const design = (asked) => [pick(D, asked)];
// A task the person gave up on rests for 3 to 5 days, so two full days pass, and then counts as never seen.
const comeBack = (today, extra = Math.floor(Math.random() * 3)) => { const d = new Date(`${today}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + 3 + extra); return d.toISOString().slice(0, 10); };
function code(ai, asked, gave = {}, today = '') {
  const all = require('./tasks').filter((t) => t.ai === ai), free = all.filter((t) => !(gave[t.id]?.due > today));
  if (!free.length) throw new Error(`You gave up on every task here. The next one comes back on ${all.map((t) => gave[t.id].due).sort()[0]}. You can still choose one in Past tasks.`);
  return pick(free, asked.filter((id) => !gave[id]?.due));
}
module.exports = { round, drill, design, code, comeBack };
