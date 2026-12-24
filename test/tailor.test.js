const test = require('node:test'), assert = require('node:assert'), { clean } = require('../src/tailor');
const parts = [{ id: 't1', kind: 'title', text: 'Mobile Engineer' }, { id: 's2', kind: 'summary', text: 'Mobile engineer.' }, { id: 'b3', kind: 'bullet', list: 0, text: 'Cut login from 60 to 10 seconds' }, { id: 'b4', kind: 'bullet', list: 0, text: 'Built five apps' }, { id: 'k5', kind: 'skill', text: 'Kotlin, Compose (basic, new), Java' }];
const run = (edits, drop = [], order = []) => clean({ edits: edits.map(([id, text]) => ({ id, text, why: '' })), drop: drop.map((id) => ({ id, why: '' })), order }, parts);
test('new numbers, skills, lost skill qualifiers and seniority are refused', () => {
  const r = run([['t1', 'Senior Mobile Engineer'], ['s2', 'Cut login from 60 to 10 seconds, 90% faster'], ['b4', 'Built 5 apps for 60 users'], ['k5', 'Java, Compose']]);
  assert.equal(r.changes.length, 0); assert.equal(r.refused.length, 4);
});
test('honest rewording passes, and a list never loses its last point', () => {
  const r = run([['s2', 'Mobile engineer who cut login from 60 to 10 seconds.'], ['k5', 'Java, Kotlin']], ['b3', 'b4', 'k5'], ['b4', 'b4', 'x', 'b3']);
  assert.deepEqual(r.changes.map((c) => c.id), ['s2', 'k5', 'b3']); assert.deepEqual(r.order, ['b4', 'b3']); assert.equal(r.refused.length, 0);
});
