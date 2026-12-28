const fs = require('node:fs'), path = require('node:path');
const { spawn } = require('node:child_process');
const SKIP = new Set(['node_modules', 'build', 'dist', 'target', 'out', 'venv', '__pycache__', 'Pods', 'vendor']);
const LOCK = /(^|[-.])lock(\.|$)|package-lock\.json/;
const AI = ['claude', 'codex', 'gemini', 'copilot', 'cursor-agent', 'aider', 'opencode'];

// `fresh` starts in a new folder, so an earlier try at the same task stays as it was.
function create(root, task, date, fresh) {
  const first = path.join(root, `${date}-${task.id}`); let dir = first;
  for (let n = 2; fresh && fs.existsSync(dir); n++) dir = `${first}-${n}`;
  fs.mkdirSync(dir, { recursive: true });
  const put = (n, t, mode) => { try { fs.writeFileSync(path.join(dir, n), t, { flag: 'wx', mode }); } catch (e) { if (e.code !== 'EEXIST') throw e; } };
  put('TASK.md', `# ${task.title}\n\n${task.brief}\n\nTime: ${task.minutes} minutes. AI tools: ${task.ai ? 'allowed' : 'not allowed'}.\nUse any language. Put your test command in check.sh; the coach runs it when you finish.\n`);
  put('check.sh', '#!/bin/zsh\n# Replace the lines below with your test command, for example:\n#   python3 -m unittest\n#   node --test\n#   dart test\necho "No tests set up"\nexit 1\n', 0o755);
  return dir;
}
// Starter files for people who have not set up tests before. The first test fails on purpose, so an untouched folder never passes.
const STUDIO = 'for S in {~,}/Applications/"Android Studio.app"/Contents; do [ -d "$S/plugins/Kotlin/kotlinc" ] && break; done\n';
const START = {
  kotlin: { files: { 'Solution.kt': '// Write your solution here.\n', 'SolutionTest.kt': 'import kotlin.system.exitProcess\n\nvar failed = 0\n\nfun test(name: String, got: Any?, want: Any?) {\n    if (got == want) println("ok    $name") else { failed++; println("FAIL  $name\\n      got:  $got\\n      want: $want") }\n}\n\nfun main() {\n    // Call your code and say what it should return, for example:\n    // test("adds two numbers", add(1, 2), 3)\n    test("my first test", "nothing yet", "replace this line with your own test")\n\n    if (failed > 0) exitProcess(1)\n}\n' },
    check: `# Uses kotlinc if you have it, or the Kotlin inside Android Studio.\n${STUDIO}K="$S/plugins/Kotlin/kotlinc"; J="$S/jbr/Contents/Home"\n[ -d "$J" ] && export JAVA_HOME="$J" PATH="$J/bin:$PATH"\nC=$(command -v kotlinc) || C="$K/bin/kotlinc"\n[ -f "$C" ] || { echo "Kotlin was not found. Install Android Studio or kotlinc."; exit 1; }\nL="$K/lib/kotlinx-coroutines-core-jvm.jar"\nmkdir -p build && sh "$C" *.kt -cp "$L" -include-runtime -d build/tests.jar && java -cp "build/tests.jar:$L" SolutionTestKt\n` },
  dart: { files: { 'solution.dart': '// Write your solution here.\n', 'solution_test.dart': "import 'dart:io';\nimport 'solution.dart';\n\nvar failed = 0;\n\nvoid test(String name, Object? got, Object? want) {\n  // Compared as text, so lists with the same items are equal.\n  if ('$got' == '$want') { print('ok    $name'); } else { failed++; print('FAIL  $name\\n      got:  $got\\n      want: $want'); }\n}\n\nvoid main() {\n  // Call your code and say what it should return, for example:\n  // test('adds two numbers', add(1, 2), 3);\n  test('my first test', 'nothing yet', 'replace this line with your own test');\n\n  if (failed > 0) exit(1);\n}\n" }, check: 'dart run solution_test.dart\n' },
  python: { files: { 'solution.py': '# Write your solution here.\n', 'test_solution.py': 'import unittest\nfrom solution import *\n\n\nclass SolutionTest(unittest.TestCase):\n    def test_first(self):\n        # Call your code and say what it should return, for example:\n        # self.assertEqual(add(1, 2), 3)\n        self.fail("Replace this line with your own test")\n\n\nif __name__ == "__main__":\n    unittest.main()\n' }, check: 'python3 -m unittest\n' },
};
const EMPTY = 'echo "No tests set up"';
const ready = (dir) => { try { return !fs.readFileSync(path.join(dir, 'check.sh'), 'utf8').includes(EMPTY); } catch { return false; } };
const langOf = (dir) => { try { const has = fs.readdirSync(dir); return Object.keys(START).find((l) => has.includes(Object.keys(START[l].files)[0])) || null; } catch { return null; } };
// Runs a finished answer with its own tests. A run without any test does not count as a pass.
async function prove(dir, lang, solution, tests) {
  fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true });
  const [a, b] = Object.keys(START[lang].files); fs.writeFileSync(path.join(dir, a), solution); fs.writeFileSync(path.join(dir, b), tests);
  fs.writeFileSync(path.join(dir, 'check.sh'), `#!/bin/zsh\n${START[lang].check}`, { mode: 0o755 });
  const r = await check(dir, 60000), ran = lang === 'python' ? /^Ran [1-9]/m : /^ok {4}/m;
  return { files: [a, b], output: r.output.trim(), passed: r.passed && ran.test(r.output) };
}
// Puts the answer in its own folder inside the task folder, so it never mixes with the person's code or their check.sh. A copy they already have, perhaps with notes, is kept.
function keepAnswer(dir, a) {
  const to = path.join(dir, 'actual-solution'); fs.mkdirSync(to, { recursive: true });
  for (const [name, text, mode] of [[a.files[0], a.solution], [a.files[1], a.tests], ['check.sh', `#!/bin/zsh\n${START[a.lang].check}`, 0o755]]) {
    try { fs.writeFileSync(path.join(to, name), text, { flag: 'wx', mode }); } catch (e) { if (e.code !== 'EEXIST') throw e; }
  }
  return a.files.map((f) => `actual-solution/${f}`);
}
// Never replaces a file the person already has.
function starter(dir, lang) {
  const s = Object.hasOwn(START, lang) && START[lang]; if (!s) throw new Error('Choose Kotlin, Dart or Python.');
  if (ready(dir)) throw new Error('Your tests are already set up in check.sh.');
  for (const [n, t] of Object.entries(s.files)) try { fs.writeFileSync(path.join(dir, n), t, { flag: 'wx' }); } catch (e) { if (e.code !== 'EEXIST') throw e; }
  fs.writeFileSync(path.join(dir, 'check.sh'), `#!/bin/zsh\n${s.check}`, { mode: 0o755 });
  return Object.keys(s.files);
}
// Every task ever started, newest first. Its folder is the record, so dropped tries count too.
function tries(root, tasks, history, open) {
  const folders = fs.existsSync(root) ? fs.readdirSync(root, { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => ({ dir: path.join(root, e.name), id: e.name.match(/^\d{4}-\d\d-\d\d-(c\d+)(-\d+)?$/)?.[1] })) : [];
  return tasks.map((t) => {
    const scored = history.filter((h) => h.id === t.id && h.track === 'code'), dirs = new Set(scored.map((h) => h.dir));
    const unfinished = folders.filter((f) => f.id === t.id && f.dir !== open && !dirs.has(f.dir)).map((f) => fs.statSync(f.dir).birthtimeMs);
    return { id: t.id, title: t.title, ai: t.ai, scores: scored.map((h) => h.result.score), last: scored.at(-1) || null, unfinished: unfinished.length, at: Math.max(0, ...unfinished, ...scored.map((h) => Date.parse(h.at))) };
  }).filter((t) => t.at).sort((a, b) => b.at - a.at);
}
function blockers(root) {
  const dir = path.join(root, '.no-ai'); fs.mkdirSync(dir, { recursive: true });
  for (const n of AI) fs.writeFileSync(path.join(dir, n), '#!/bin/sh\necho "AI tools are off for this round."\nexit 1\n', { mode: 0o755 });
  return { dir, command: `unalias ${AI.join(' ')} 2>/dev/null; unfunction ${AI.join(' ')} 2>/dev/null; export PATH='${dir}':"$PATH"; hash -r; clear\r` };
}
function collect(dir, limit = 90000) {
  const files = [], left = [];
  let used = 0;
  const walk = (d) => { for (const e of fs.readdirSync(d, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
    if (e.name.startsWith('.') || SKIP.has(e.name) || LOCK.test(e.name)) continue;
    const f = path.join(d, e.name), rel = path.relative(dir, f);
    if (e.isDirectory()) walk(f);
    else if (e.isFile() && rel !== 'TASK.md') {
      const size = fs.statSync(f).size;
      if (size > 40000 || used + size > limit) { left.push(rel); continue; }
      const b = fs.readFileSync(f); if (b.includes(0)) continue;
      used += b.length; files.push(`--- ${rel}\n${b.toString('utf8')}`);
    }
  } };
  walk(dir);
  return files.join('\n') + (left.length ? `\n--- not shown because of size: ${left.join(', ')}` : '');
}
function check(dir, timeout = 90000) {
  return new Promise((resolve) => {
    const p = spawn('/bin/zsh', ['-l', 'check.sh'], { cwd: dir, detached: true, stdio: ['ignore', 'pipe', 'pipe'] });
    let out = '', late = false; const add = (d) => { out = (out + d).slice(-6000); };
    const t = setTimeout(() => { late = true; try { process.kill(-p.pid, 'SIGKILL'); } catch {} }, timeout);
    p.stdout.on('data', add); p.stderr.on('data', add);
    p.on('error', (e) => { clearTimeout(t); resolve({ passed: false, output: e.message }); });
    p.on('close', (code) => { clearTimeout(t); resolve({ passed: code === 0, output: late ? `${out}\nStopped after ${timeout / 1000} seconds.` : out }); });
  });
}
// The round's clock. Pauses are kept with the round, so they hold after leaving the screen or closing the app.
const spent = (c, now = Date.now()) => Math.max(0, (c.pausedAt || now) - c.startedAt - (c.paused || 0));
function pause(c, on, now = Date.now()) {
  if (on) return c.pausedAt ? c : { ...c, pausedAt: now };
  return c.pausedAt ? { ...c, pausedAt: null, paused: (c.paused || 0) + now - c.pausedAt } : c;
}
module.exports = { spent, pause, create, starter, START, langOf, prove, keepAnswer, ready, tries, blockers, collect, check };
