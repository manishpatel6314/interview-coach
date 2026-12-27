const test = require('node:test'), assert = require('node:assert'), fs = require('node:fs'), path = require('node:path'), { spawnSync } = require('node:child_process');
const UI = path.join(__dirname, '../src/ui');
test('every screen script can be read by the browser', () => {
  for (const f of fs.readdirSync(UI).filter((x) => x.endsWith('.js'))) { const r = spawnSync(process.execPath, ['--input-type=module', '--check'], { input: fs.readFileSync(path.join(UI, f)), encoding: 'utf8' }); assert.equal(r.status, 0, `${f}: ${r.stderr}`); }
});
test('screens call only what the preload script allows', () => {
  const allowed = fs.readFileSync(path.join(__dirname, '../src/preload.js'), 'utf8');
  for (const f of fs.readdirSync(UI).filter((x) => x.endsWith('.js'))) for (const m of fs.readFileSync(path.join(UI, f), 'utf8').matchAll(/\bcall\('(\w+)'/g)) assert.ok(allowed.includes(`'${m[1]}'`), `${f}: ${m[1]}`);
});
