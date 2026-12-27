// Reads the code for one plan step: a single file, or the newest source files of a project folder.
const fs = require('node:fs'), path = require('node:path');
const SKIP = new Set(['node_modules', 'build', 'dist', 'target', 'out', 'Pods', 'vendor', 'mipmap']);
const CODE = /\.(kts?|java|dart|swift|js|ts|py|rs)$/, OTHER = /(^|\/)(AndroidManifest\.xml|README\.md|pubspec\.yaml|libs\.versions\.toml)$/;
const MAX = 4000;

function read(target, limit = 90000) {
  if (fs.statSync(target).isFile()) {
    if (!CODE.test(target)) throw new Error('Choose a code file, such as a .kt file, or your project folder.');
    const b = fs.readFileSync(target, 'utf8'); if (!b.trim()) throw new Error('This file is empty.'); if (b.length > limit) throw new Error('This file is too long to check.');
    return { code: `--- ${path.basename(target)}\n${b}`, files: 1, left: 0 };
  }
  const found = []; let seen = 0;
  const walk = (d) => { for (const e of fs.readdirSync(d, { withFileTypes: true })) {
    if (++seen > MAX) throw new Error('This folder has too many files. Choose only your project folder.');
    if (e.name.startsWith('.') || SKIP.has(e.name)) continue;
    const f = path.join(d, e.name), name = path.relative(target, f);
    if (e.isDirectory()) walk(f);
    else if (e.isFile() && (CODE.test(name) || OTHER.test(name))) { const s = fs.statSync(f); found.push({ f, name, size: s.size, at: s.mtimeMs, code: CODE.test(name) }); }
  } };
  walk(target);
  if (!found.some((x) => x.code)) throw new Error('No code files were found here. Choose the folder that holds your code.');
  // Today's work is the newest, so it goes in first when a project is too big to send whole.
  found.sort((a, b) => b.code - a.code || b.at - a.at);
  const files = [], left = []; let used = 0;
  for (const x of found) { if (used + x.size > limit) { left.push(x.name); continue; } used += x.size; files.push(`--- ${x.name}\n${fs.readFileSync(x.f, 'utf8')}`); }
  if (!files.length) throw new Error('These files are too long to check.');
  return { code: files.join('\n') + (left.length ? `\n--- not shown because of size: ${left.slice(0, 60).join(', ')}` : ''), files: files.length, left: left.length };
}
module.exports = { read };
