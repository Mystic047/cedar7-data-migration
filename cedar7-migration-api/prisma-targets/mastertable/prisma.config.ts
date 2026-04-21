import 'dotenv/config';
import path from 'node:path';
import { defineConfig, env } from 'prisma/config';

// Per-target Prisma 7 config. The API-wide .env (four levels up) defines TARGET_MASTERTABLE_DATABASE_URL.
export default defineConfig({
  schema: path.join(__dirname, 'schema.prisma'),
  datasource: {
    url: env('TARGET_MASTERTABLE_DATABASE_URL'),
  },
});
