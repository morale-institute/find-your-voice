#!/usr/bin/env node
// Check campaign and campaign-list files: node scripts/validate.mjs campaigns/*.json
// Exits 1 if any file has problems. Uses the built library (npm run build first).
import { readFileSync } from 'node:fs';
import { validateCampaign, validateCampaignList } from '../dist/find-your-voice.js';

const files = process.argv.slice(2);
if (!files.length) {
  console.error('usage: node scripts/validate.mjs <campaign.json>...');
  process.exit(2);
}
let failed = 0;
for (const file of files) {
  let errors;
  try {
    const data = JSON.parse(readFileSync(file, 'utf8'));
    errors = Array.isArray(data?.campaigns) ? validateCampaignList(data) : validateCampaign(data);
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
