const test = require('node:test'), assert = require('node:assert');
const { check, pageWords, safe } = require('../src/asked');
test('a posted question is kept only when its words and the company are on the page', () => {
  const url = 'https://a.com/x', page = pageWords('<p>My Acme Pay interview</p><li>Design a <b>chat</b> app that isn&#39;t online</li><script>secret words here now</script>');
  const q = (quote, u = url) => ({ question: `Q ${quote}`, quote, url: u }), run = (l, c = 'Acme Pay') => check(l, { [url]: page }, c).length;
  assert.equal(run([q("Design a chat app that isn't online")]), 1); assert.equal(run([q('Design a video app')]), 0); assert.equal(run([q('secret words here now')]), 0);
  assert.equal(run([q('Design a chat app', 'https://b.com/')]), 0); assert.equal(run([q('Design a chat app')], 'Other'), 0); assert.equal(run([q('Design a chat app'), q('Design a chat app')]), 1);
});
test('only public https pages are read', () => {
  assert.ok(safe('https://medium.com/x')); for (const u of ['http://a.com', 'https://localhost/x', 'https://127.0.0.1/', 'https://[::1]/', 'https://a.com:8443/', 'https://nas.local/', 'x']) assert.equal(safe(u), null);
});
