import { registerAs } from '@nestjs/config';

export default registerAs('app', () => ({
  nodeEnv: process.env.NODE_ENV || 'development',
  port: parseInt(process.env.PORT || '3000', 10),
  apiPrefix: process.env.API_PREFIX || 'api/v1',
  corsOrigin: process.env.CORS_ORIGIN || 'http://localhost:5173',
  defaultBatchSize: parseInt(process.env.DEFAULT_BATCH_SIZE || '5000', 10),
  maxRetries: parseInt(process.env.MAX_RETRIES || '3', 10),
}));
