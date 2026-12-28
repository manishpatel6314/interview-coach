const test = require('node:test'), assert = require('node:assert'), { spawnSync } = require('node:child_process');
const models = require('../src/models');
test('every lesson is complete and its Python can be read', () => {
  const { models: all } = models.list([]); assert.equal(new Set(all.map((m) => m.id)).size, all.length);
  for (const m of all) { assert.match(m.model, /^[\w.-]+\/[\w.-]+$/); assert.ok(m.code.includes(m.model), m.id); assert.equal(m.questions.length, 3); for (const k of ['skill', 'size', 'what', 'used', 'out', 'trap']) assert.ok(m[k], `${m.id} ${k}`); }
  const r = spawnSync('python3', ['-c', 'import ast,json,sys\nfor c in json.load(sys.stdin): ast.parse(c)'], { input: JSON.stringify(all.map((m) => m.code)), encoding: 'utf8' }); assert.equal(r.status, 0, r.stderr);
});
test('the next lesson is the first one with an unanswered question', () => {
  const h = (id, score) => ({ id, result: { score } }); assert.equal(models.list([]).next, 'embed');
  const r = models.list([h('hf-embed-0', 50), h('hf-embed-0', 60), h('hf-embed-1', 70), h('a1', 90)]); assert.equal(r.next, 'embed'); assert.equal(r.models[0].answered, 2); assert.equal(r.models[0].last, 70);
  assert.equal(models.list([0, 1, 2].map((i) => h(`hf-embed-${i}`, 80))).next, 'rerank');
});
