import { registerAs } from '@nestjs/config';

export default registerAs('keycloak', () => ({
  url: process.env.KEYCLOAK_URL || 'http://localhost:8080',
  realm: process.env.KEYCLOAK_REALM || 'cedar7',
  clientId: process.env.KEYCLOAK_CLIENT_ID || 'migration-api',
  clientSecret: process.env.KEYCLOAK_CLIENT_SECRET || '',
}));
