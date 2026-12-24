const test = require('node:test'), assert = require('node:assert'), fs = require('node:fs'), os = require('node:os'), path = require('node:path');
process.env.COACH_HOME = fs.mkdtempSync(path.join(os.tmpdir(), 'cv-')); const cv = require('../src/cv');
const page = (t) => `<html><head><style>p{}</style></head><body><h1>Ana <b>Díaz</b></h1><ul><li>${t} &amp; more text so the page is long enough</li></ul></body></html>`;
test('every save adds a version and clears the draft', () => {
  assert.equal(cv.save(page('one')), 1); cv.draft(page('two')); assert.equal(cv.open().draft, true);
  assert.equal(cv.save(page('two')), 2); assert.equal(cv.open().draft, false); assert.match(cv.open(1).html, /one/); assert.match(cv.open().html, /two/);
  assert.throws(() => cv.save('hello'), /does not look like/); assert.equal(cv.open().v, 2);
  cv.draft(page('three')); assert.equal(cv.restore(1), 4); assert.match(cv.open(3).html, /three/); assert.match(cv.open().html, /one/);
});
test('text and file name come from the page', () => { assert.equal(cv.text(page('x')), 'Ana Díaz\n- x & more text so the page is long enough'); assert.equal(cv.name(page('x')), 'Ana-Díaz-CV.pdf'); });
