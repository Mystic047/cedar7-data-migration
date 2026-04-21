#!/usr/bin/env node
/* eslint-disable */
// Runs a prisma command against every staging DB in prisma-staging/<service>/.
// All 12 staging DBs share the SAME schema (prisma-staging/schema.prisma) — each
// service folder contains only a prisma.config.ts that overrides the datasource URL.
//
// Usage:
//   node scripts/run-staging-prisma.cjs db push
//   node scripts/run-staging-prisma.cjs generate
//   node scripts/run-staging-prisma.cjs migrate deploy
const { spawnSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const args = process.argv.slice(2);
if (args.length === 0) {
  console.error('Usage: node run-staging-prisma.cjs <prisma-command...>');
  process.exit(1);
}

const stagingDir = path.resolve(__dirname, '..', 'prisma-staging');
const services = fs
  .readdirSync(stagingDir)
  .filter((d) => fs.statSync(path.join(stagingDir, d)).isDirectory())
  .filter((d) => fs.existsSync(path.join(stagingDir, d, 'prisma.config.ts')));

let failed = 0;
for (const svc of services) {
  const config = path.join(stagingDir, svc, 'prisma.config.ts');
  console.log(`\n▶ [staging:${svc}] prisma ${args.join(' ')} --config=${config}`);
  const res = spawnSync(
    'npx',
    ['prisma', ...args, `--config=${config}`],
    { stdio: 'inherit', shell: true },
  );
  if (res.status !== 0) {
    console.error(`✗ staging:${svc} failed`);
    failed++;
  } else {
    console.log(`✓ staging:${svc} ok`);
  }
}

process.exit(failed === 0 ? 0 : 1);
