// After the Vite builds: copy the stylesheet into dist/ and put the licence
// banner at the top of every built file.
import { readFileSync, writeFileSync } from 'node:fs';

const { version } = JSON.parse(readFileSync('package.json', 'utf8'));
const banner = `/*! find-your-voice v${version} | MIT License | see LICENSE */\n`;

writeFileSync('dist/find-your-voice.css', banner + readFileSync('src/styles.css', 'utf8'));
for (const file of ['dist/find-your-voice.js', 'dist/find-your-voice.iife.js']) {
  const code = readFileSync(file, 'utf8');
  if (!code.startsWith('/*! find-your-voice')) writeFileSync(file, banner + code);
}
console.log(`dist/ ready (v${version})`);
