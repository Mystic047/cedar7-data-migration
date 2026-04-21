import { registerAs } from '@nestjs/config';

export default registerAs('database', () => ({
  url: process.env.DATABASE_URL,
  stagingUrl: process.env.STAGING_DATABASE_URL,
}));
