#!/usr/bin/env node
// Check campaign files: node scripts/validate.mjs campaigns/*.json
// Exits 1 if any file has problems. Uses the built library (npm run build first).
import { readFileSync } from 'node:fs';
import { validateCampaign } from '../dist/find-your-voice.js';

const files = process.argv.slice(2);
if (!files.length) {
  console.error('usage: node scripts/validate.mjs <campaign.json>...');
  process.exit(2);
}
let failed = 0;
for (const file of files) {
  let errors;
  try {
    errors = validateCampaign(JSON.parse(readFileSync(file, 'utf8')));
  } catch (err) {
    errors = [`not readable JSON: ${err.message}`];
  }
  if (errors.length) {
    failed += 1;
    console.log(`✗ ${file}`);
    for (const e of errors) console.log(`  - ${e}`);
  } else {
    console.log(`✓ ${file}`);
  }
}
process.exit(failed ? 1 : 0);
