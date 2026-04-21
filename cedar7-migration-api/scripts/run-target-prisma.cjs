#!/usr/bin/env node
/* eslint-disable */
// Runs a prisma command against every target in prisma-targets/*.
// Each target has its own prisma.config.ts with datasource.url from env.
// Usage:
//   node scripts/run-target-prisma.cjs db push
//   node scripts/run-target-prisma.cjs generate
//   node scripts/run-target-prisma.cjs migrate deploy
const { spawnSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const args = process.argv.slice(2);
if (args.length === 0) {
  console.error('Usage: node run-target-prisma.cjs <prisma-command...>');
  process.exit(1);
}

const targetsDir = path.resolve(__dirname, '..', 'prisma-targets');
const services = fs
  .readdirSync(targetsDir)
  .filter((d) => fs.statSync(path.join(targetsDir, d)).isDirectory());

let failed = 0;
for (const svc of services) {
  const config = path.join(targetsDir, svc, 'prisma.config.ts');
  console.log(`\n▶ [${svc}] prisma ${args.join(' ')} --config=${config}`);
  const res = spawnSync(
    'npx',
    ['prisma', ...args, `--config=${config}`],
    { stdio: 'inherit', shell: true },
  );
  if (res.status !== 0) {
    console.error(`✗ ${svc} failed`);
    failed++;
  } else {
    console.log(`✓ ${svc} ok`);
  }
}

process.exit(failed === 0 ? 0 : 1);
