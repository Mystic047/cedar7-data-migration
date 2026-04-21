import 'dotenv/config';
import path from 'node:path';
import { defineConfig, env } from 'prisma/config';

// Per-target Prisma 7 config. Shares schema with all 12 staging DBs.
export default defineConfig({
  schema: path.join(__dirname, '..', 'schema.prisma'),
  datasource: {
    url: env('STAGING_MASTERTABLE_DATABASE_URL'),
  },
});
