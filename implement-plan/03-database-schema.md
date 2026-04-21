# Database Schema

## Target: Prisma (Cloud PostgreSQL)

---

## Core Migration Tables

```prisma
// schema.prisma

generator client {
  provider = "prisma-client-js"
}

datasource db {
  provider = "postgresql"
  url      = env("DATABASE_URL")
}

enum ProjectStatus {
  DRAFT
  ACTIVE
  COMPLETED
  ARCHIVED
}

enum JobRunType {
  DRY_RUN
  FULL
  DELTA
}

enum JobStatus {
  PENDING
  RUNNING
  PAUSED
  COMPLETED
  FAILED
  CANCELLED
}

enum BatchStatus {
  EXTRACTING
  EXTRACTED
  TRANSFORMING
  TRANSFORMED
  VALIDATING
  VALIDATED
  LOADING
  LOADED
  FAILED
}

enum ErrorCode {
  CONNECTIVITY
  SCHEMA_MISMATCH
  TRANSFORM_ERROR
  VALIDATION_ERROR
  DUPLICATE_CONFLICT
  FK_MISSING_REFERENCE
  UNKNOWN
}

enum ChecksumStatus {
  MATCH
  MISMATCH
  SKIPPED
}

model MigrationProject {
  id          String        @id @default(uuid())
  name        String
  sourceType  String        @map("source_type")   // mssql, oracle, postgres, mysql, csv, api
  targetType  String        @default("postgres") @map("target_type")
  status      ProjectStatus @default(DRAFT)
  createdBy   String        @map("created_by")
  createdAt   DateTime      @default(now()) @map("created_at")
  updatedAt   DateTime      @updatedAt @map("updated_at")

  // Source connection config (encrypted)
  sourceHost     String?  @map("source_host")
  sourcePort     Int?     @map("source_port")
  sourceDatabase String?  @map("source_database")
  sourceUsername String?  @map("source_username")
  sourcePassword String?  @map("source_password")  // encrypted at rest

  // Target connection config
  targetHost     String?  @map("target_host")
  targetPort     Int?     @map("target_port")
  targetDatabase String?  @map("target_database")
  targetUsername String?  @map("target_username")
  targetPassword String?  @map("target_password")  // encrypted at rest

  entities MigrationEntity[]
  jobs     MigrationJob[]

  @@map("migration_projects")
}

model MigrationEntity {
  id           String  @id @default(uuid())
  projectId    String  @map("project_id")
  entityName   String  @map("entity_name")
  sourceObject String  @map("source_object")   // source table/view name
  targetObject String  @map("target_object")   // target table name
  sequenceNo   Int     @map("sequence_no")      // migration order
  enabled      Boolean @default(true)

  project  MigrationProject  @relation(fields: [projectId], references: [id], onDelete: Cascade)
  mappings MigrationMapping[]
  batches  MigrationBatch[]

  @@map("migration_entities")
}

model MigrationMapping {
  id            String  @id @default(uuid())
  entityId      String  @map("entity_id")
  sourceField   String  @map("source_field")
  targetField   String  @map("target_field")
  transformRule String? @map("transform_rule")   // null = direct copy, or: toUTC, mapEnum, lookup, split, merge, custom
  transformArgs Json?   @map("transform_args")   // JSON config for the transform
  requiredFlag  Boolean @default(false) @map("required_flag")
  defaultValue  String? @map("default_value")

  entity MigrationEntity @relation(fields: [entityId], references: [id], onDelete: Cascade)

  @@map("migration_mappings")
}

model MigrationJob {
  id         String    @id @default(uuid())
  projectId  String    @map("project_id")
  runType    JobRunType @map("run_type")
  status     JobStatus @default(PENDING)
  startedAt  DateTime? @map("started_at")
  finishedAt DateTime? @map("finished_at")
  createdBy  String    @map("created_by")
  createdAt  DateTime  @default(now()) @map("created_at")

  // Checkpoint for resume
  lastEntityId String? @map("last_entity_id")
  lastBatchNo  Int?    @map("last_batch_no")

  project         MigrationProject        @relation(fields: [projectId], references: [id], onDelete: Cascade)
  batches         MigrationBatch[]
  reconciliations MigrationReconciliation[]

  @@map("migration_jobs")
}

model MigrationBatch {
  id           String      @id @default(uuid())
  jobId        String      @map("job_id")
  entityId     String      @map("entity_id")
  batchNo      Int         @map("batch_no")
  status       BatchStatus @default(EXTRACTING)
  sourceCount  Int         @default(0) @map("source_count")
  successCount Int         @default(0) @map("success_count")
  failedCount  Int         @default(0) @map("failed_count")
  startedAt    DateTime?   @map("started_at")
  finishedAt   DateTime?   @map("finished_at")

  job    MigrationJob    @relation(fields: [jobId], references: [id], onDelete: Cascade)
  entity MigrationEntity @relation(fields: [entityId], references: [id], onDelete: Cascade)
  errors MigrationError[]

  @@map("migration_batches")
}

model MigrationError {
  id             String    @id @default(uuid())
  batchId        String    @map("batch_id")
  sourceKey      String    @map("source_key")     // PK value from source
  entityName     String    @map("entity_name")
  errorCode      ErrorCode @map("error_code")
  errorMessage   String    @map("error_message")
  rawPayload     Json?     @map("raw_payload")     // original source row
  retryCount     Int       @default(0) @map("retry_count")
  lastRetryAt    DateTime? @map("last_retry_at")
  resolved       Boolean   @default(false)
  createdAt      DateTime  @default(now()) @map("created_at")

  batch MigrationBatch @relation(fields: [batchId], references: [id], onDelete: Cascade)

  @@map("migration_errors")
}

model MigrationReconciliation {
  id             String         @id @default(uuid())
  jobId          String         @map("job_id")
  entityName     String         @map("entity_name")
  sourceCount    Int            @map("source_count")
  targetCount    Int            @map("target_count")
  mismatchCount  Int            @default(0) @map("mismatch_count")
  checksumStatus ChecksumStatus @default(SKIPPED) @map("checksum_status")
  details        Json?          // mismatch details
  createdAt      DateTime       @default(now()) @map("created_at")

  job MigrationJob @relation(fields: [jobId], references: [id], onDelete: Cascade)

  @@map("migration_reconciliation")
}

// ID mapping: old source ID → new target ID
model IdMapping {
  id         String @id @default(uuid())
  projectId  String @map("project_id")
  entityName String @map("entity_name")
  sourceId   String @map("source_id")
  targetId   String @map("target_id")

  @@unique([projectId, entityName, sourceId])
  @@index([projectId, entityName])
  @@map("id_mappings")
}

// Cutover checklist tracking
model CutoverChecklist {
  id          String   @id @default(uuid())
  projectId   String   @map("project_id")
  stepCode    String   @map("step_code")      // e.g., "T-7D", "T-3D", "T-0H"
  stepLabel   String   @map("step_label")
  status      String   @default("PENDING")     // PENDING, IN_PROGRESS, DONE, SKIPPED
  assignee    String?
  notes       String?
  completedAt DateTime? @map("completed_at")
  completedBy String?   @map("completed_by")

  @@unique([projectId, stepCode])
  @@map("cutover_checklists")
}

// Digital signoff
model MigrationSignoff {
  id         String   @id @default(uuid())
  projectId  String   @map("project_id")
  jobId      String   @map("job_id")
  approver   String
  decision   String                            // APPROVED, REJECTED
  comments   String?
  signedAt   DateTime @default(now()) @map("signed_at")

  @@map("migration_signoffs")
}
```

---

## Staging Tables (separate schema or staging DB)

These are NOT in Prisma — they are dynamic tables created per migration project in the staging PostgreSQL database. Managed via raw SQL / Kysely.

```sql
-- Created dynamically per entity per job
-- Example: staging_job123_work_orders

CREATE TABLE staging_{job_id}_{entity_name} (
  id              SERIAL PRIMARY KEY,
  batch_id        UUID NOT NULL,
  source_key      VARCHAR(255) NOT NULL,
  source_hash     VARCHAR(64),              -- SHA-256 of source row (for delta detection)
  raw_data        JSONB NOT NULL,            -- original source row
  transformed_data JSONB,                    -- after mapping/transform
  status          VARCHAR(20) DEFAULT 'extracted',  -- extracted/transformed/validated/loaded/failed
  error_message   TEXT,
  created_at      TIMESTAMPTZ DEFAULT NOW(),
  updated_at      TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_staging_status ON staging_{job_id}_{entity_name}(status);
CREATE INDEX idx_staging_batch ON staging_{job_id}_{entity_name}(batch_id);
CREATE INDEX idx_staging_source_key ON staging_{job_id}_{entity_name}(source_key);
```
