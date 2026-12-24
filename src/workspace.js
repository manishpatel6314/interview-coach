const fs = require('node:fs'), path = require('node:path');
const { spawn } = require('node:child_process');
const SKIP = new Set(['node_modules', 'build', 'dist', 'target', 'out', 'venv', '__pycache__', 'Pods', 'vendor']);
const LOCK = /(^|[-.])lock(\.|$)|package-lock\.json/;
const AI = ['claude', 'codex', 'gemini', 'copilot', 'cursor-agent', 'aider', 'opencode'];

function create(root, task, date) {
  const dir = path.join(root, `${date}-${task.id}`);
  fs.mkdirSync(dir, { recursive: true });
  const put = (n, t, mode) => { try { fs.writeFileSync(path.join(dir, n), t, { flag: 'wx', mode }); } catch (e) { if (e.code !== 'EEXIST') throw e; } };
  put('TASK.md', `# ${task.title}\n\n${task.brief}\n\nTime: ${task.minutes} minutes. AI tools: ${task.ai ? 'allowed' : 'not allowed'}.\nUse any language. Put your test command in check.sh; the coach runs it when you finish.\n`);
  put('check.sh', '#!/bin/zsh\n# Replace the lines below with your test command, for example:\n#   python3 -m unittest\n#   node --test\n#   dart test\necho "No tests set up"\nexit 1\n', 0o755);
  return dir;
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
module.exports = { create, blockers, collect, check };
