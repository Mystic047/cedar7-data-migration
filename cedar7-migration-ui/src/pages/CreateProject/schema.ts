import { z } from 'zod';
import { DB_DIALECTS } from '@/api/types';

export const createProjectSchema = z.object({
  name: z.string().min(1, 'Name is required').max(200),
  sourceType: z.enum(DB_DIALECTS),
  targetType: z.string().optional(),
  sourceHost: z.string().optional(),
  sourcePort: z.string().optional(),
  sourceDatabase: z.string().optional(),
  sourceUsername: z.string().optional(),
  sourcePassword: z.string().optional(),
  targetHost: z.string().optional(),
  targetPort: z.string().optional(),
  targetDatabase: z.string().optional(),
  targetUsername: z.string().optional(),
  targetPassword: z.string().optional(),
});

export type CreateProjectFormValues = z.infer<typeof createProjectSchema>;

export const DEFAULT_PORTS: Record<string, number> = {
  mssql: 1433,
  oracle: 1521,
  postgres: 5432,
  mysql: 3306,
};
