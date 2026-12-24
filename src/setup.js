// Downloads the speech model and checks the two command-line tools the app needs.
const fs = require('node:fs'), { pipeline } = require('node:stream/promises'), { Readable } = require('node:stream');
const { MODEL, setup, tool, HOME } = require('./store');
const URL = 'https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-large-v3-turbo-q5_0.bin';
(async () => {
  setup();
  if (!tool('whisper-server')) console.log('Missing: whisper.cpp. Install it with: brew install whisper-cpp');
  if (!tool('claude')) console.log('Missing: Claude Code. Install it from https://claude.com/claude-code and sign in.');
  if (fs.existsSync(MODEL)) console.log('Speech model is ready.');
  else {
    console.log('Downloading the speech model (about 550 MB)…');
    const r = await fetch(URL); if (!r.ok) throw new Error(`Download failed (${r.status})`);
    await pipeline(Readable.fromWeb(r.body), fs.createWriteStream(`${MODEL}.part`));
    if (fs.statSync(`${MODEL}.part`).size !== Number(r.headers.get('content-length'))) throw new Error('The download was cut short. Run setup again.');
    fs.renameSync(`${MODEL}.part`, MODEL);
  }
  console.log(`Your data is kept in ${HOME}. Edit data/profile.md, then run: npm start`);
})().catch((e) => { console.error(e.message); process.exit(1); });
