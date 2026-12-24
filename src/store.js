// Everything personal lives outside the code folder, so the repository never holds it.
const fs = require('node:fs'), path = require('node:path'), os = require('node:os');
const HOME = process.env.COACH_HOME || path.join(os.homedir(), '.interview-coach');
const DATA = path.join(HOME, 'data'), WORK = path.join(HOME, 'workspaces'), MODEL = path.join(HOME, 'models/whisper.bin');
const file = (n) => path.join(DATA, n);
const today = () => new Date().toLocaleDateString('en-CA');

function text(n, fallback = '') { try { return fs.readFileSync(file(n), 'utf8'); } catch (e) { if (e.code === 'ENOENT') return fallback; throw e; } }
const json = (n, fallback) => { const t = text(n, null); return t === null ? fallback : JSON.parse(t); };
function save(n, v) {
  fs.mkdirSync(DATA, { recursive: true, mode: 0o700 });
  fs.writeFileSync(file(`${n}.tmp`), JSON.stringify(v, null, 1), { mode: 0o600 });
  fs.renameSync(file(`${n}.tmp`), file(n));
  return v;
}
const PROFILE = `# About me

The coach reads this file to judge your answers. Use only true facts.

- Target roles:
- Years of experience:
- Main skills:
- Projects I can talk about:
- Things I find hard to explain:
`;
function setup() {
  for (const d of [DATA, WORK, path.dirname(MODEL)]) fs.mkdirSync(d, { recursive: true, mode: 0o700 });
  try { fs.writeFileSync(file('profile.md'), PROFILE, { flag: 'wx', mode: 0o600 }); } catch (e) { if (e.code !== 'EEXIST') throw e; }
}
// Apps opened from Finder do not get the shell's PATH, so look in the usual places too.
const BIN = [...(process.env.PATH || '').split(':'), '/opt/homebrew/bin', '/usr/local/bin', path.join(os.homedir(), '.local/bin')];
const tool = (name) => BIN.filter(Boolean).map((d) => path.join(d, name)).find((f) => { try { fs.accessSync(f, fs.constants.X_OK); return true; } catch { return false; } });
module.exports = { HOME, DATA, WORK, MODEL, file, text, json, save, today, setup, tool, BIN };
