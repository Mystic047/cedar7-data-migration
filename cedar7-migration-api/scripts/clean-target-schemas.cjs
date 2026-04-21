#!/usr/bin/env node
/* eslint-disable */
// Cleans target schemas copied from zentrix-api and upgrades them to Prisma 7:
//  - removes prisma-dbml-generator block
//  - rewrites generator to Prisma 7 shape: provider="prisma-client", moduleFormat="cjs"
//  - strips `url = env(...)` / `shadowDatabaseUrl` from datasource (v7 forbids them)
//  - writes a per-target prisma.config.ts pointing at the correct env var
const fs = require('fs');
const path = require('path');

const root = path.resolve(__dirname, '..', 'prisma-targets');
const services = fs.readdirSync(root).filter((d) =>
  fs.statSync(path.join(root, d)).isDirectory(),
);

const NEW_GENERATOR = [
  'generator client {',
  '  provider     = "prisma-client"',
  '  output       = "./generated/client"',
  '  moduleFormat = "cjs"',
  '}',
].join('\n');

for (const svc of services) {
  const svcDir = path.join(root, svc);
  const schemaFile = path.join(svcDir, 'schema.prisma');
  let src = fs.readFileSync(schemaFile, 'utf8');

  // 1. Drop the dbml generator block entirely (if present)
  src = src.replace(/generator\s+dbml\s*\{[\s\S]*?\}\s*/g, '');

  // 2. Replace the FIRST generator block (client) with the Prisma 7 shape
  src = src.replace(/generator\s+client\s*\{[\s\S]*?\}/, NEW_GENERATOR);

  // 3. Capture the env var name used in the datasource, then strip url/shadowDatabaseUrl.
  //    Our .env uses a TARGET_ prefix (e.g. TARGET_ZENTRIX_DATABASE_URL) so we always
  //    prepend TARGET_ even when the source schema used the zentrix-api name.
  const urlMatch = src.match(/url\s*=\s*env\(\s*"([A-Z0-9_]+)"\s*\)/);
  const rawEnv = urlMatch
    ? urlMatch[1]
    : `${svc.toUpperCase().replace(/-/g, '_')}_DATABASE_URL`;
  const envVar = rawEnv.startsWith('TARGET_') ? rawEnv : `TARGET_${rawEnv}`;

  src = src
    .replace(/^\s*url\s*=\s*env\([^)]*\)\s*\r?\n?/gm, '')
    .replace(/^\s*shadowDatabaseUrl\s*=\s*env\([^)]*\)\s*\r?\n?/gm, '');

  fs.writeFileSync(schemaFile, src.trimStart() + '\n');

  // 4. Write a per-target prisma.config.ts
  const configFile = path.join(svcDir, 'prisma.config.ts');
  const configBody = [
    `import 'dotenv/config';`,
    `import path from 'node:path';`,
    `import { defineConfig, env } from 'prisma/config';`,
    ``,
    `// Per-target Prisma 7 config. The API-wide .env (four levels up) defines ${envVar}.`,
    `export default defineConfig({`,
    `  schema: path.join(__dirname, 'schema.prisma'),`,
    `  datasource: {`,
    `    url: env('${envVar}'),`,
    `  },`,
    `});`,
    ``,
  ].join('\n');
  fs.writeFileSync(configFile, configBody);

  console.log(`✓ ${svc}  (env: ${envVar})`);
}
