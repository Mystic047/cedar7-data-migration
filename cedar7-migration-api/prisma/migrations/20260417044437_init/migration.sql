-- CreateEnum
CREATE TYPE "ProjectStatus" AS ENUM ('DRAFT', 'ACTIVE', 'COMPLETED', 'ARCHIVED');

-- CreateEnum
CREATE TYPE "JobRunType" AS ENUM ('DRY_RUN', 'FULL', 'DELTA');

-- CreateEnum
CREATE TYPE "JobStatus" AS ENUM ('PENDING', 'RUNNING', 'PAUSED', 'COMPLETED', 'FAILED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "BatchStatus" AS ENUM ('EXTRACTING', 'EXTRACTED', 'TRANSFORMING', 'TRANSFORMED', 'VALIDATING', 'VALIDATED', 'LOADING', 'LOADED', 'FAILED');

-- CreateEnum
CREATE TYPE "ErrorCode" AS ENUM ('CONNECTIVITY', 'SCHEMA_MISMATCH', 'TRANSFORM_ERROR', 'VALIDATION_ERROR', 'DUPLICATE_CONFLICT', 'FK_MISSING_REFERENCE', 'UNKNOWN');

-- CreateEnum
CREATE TYPE "ChecksumStatus" AS ENUM ('MATCH', 'MISMATCH', 'SKIPPED');

-- CreateTable
CREATE TABLE "migration_projects" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "source_type" TEXT NOT NULL,
    "target_type" TEXT NOT NULL DEFAULT 'postgres',
    "status" "ProjectStatus" NOT NULL DEFAULT 'DRAFT',
    "created_by" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "source_host" TEXT,
    "source_port" INTEGER,
    "source_database" TEXT,
    "source_username" TEXT,
    "source_password" TEXT,
    "target_host" TEXT,
    "target_port" INTEGER,
    "target_database" TEXT,
    "target_username" TEXT,
    "target_password" TEXT,

    CONSTRAINT "migration_projects_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "migration_entities" (
    "id" TEXT NOT NULL,
    "project_id" TEXT NOT NULL,
    "entity_name" TEXT NOT NULL,
    "source_object" TEXT NOT NULL,
    "target_object" TEXT NOT NULL,
    "sequence_no" INTEGER NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "migration_entities_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "migration_mappings" (
    "id" TEXT NOT NULL,
    "entity_id" TEXT NOT NULL,
    "source_field" TEXT NOT NULL,
    "target_field" TEXT NOT NULL,
    "transform_rule" TEXT,
    "transform_args" JSONB,
    "required_flag" BOOLEAN NOT NULL DEFAULT false,
    "default_value" TEXT,

    CONSTRAINT "migration_mappings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "migration_jobs" (
    "id" TEXT NOT NULL,
    "project_id" TEXT NOT NULL,
    "run_type" "JobRunType" NOT NULL,
    "status" "JobStatus" NOT NULL DEFAULT 'PENDING',
    "started_at" TIMESTAMP(3),
    "finished_at" TIMESTAMP(3),
    "created_by" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "last_entity_id" TEXT,
    "last_batch_no" INTEGER,

    CONSTRAINT "migration_jobs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "migration_batches" (
    "id" TEXT NOT NULL,
    "job_id" TEXT NOT NULL,
    "entity_id" TEXT NOT NULL,
    "batch_no" INTEGER NOT NULL,
    "status" "BatchStatus" NOT NULL DEFAULT 'EXTRACTING',
    "source_count" INTEGER NOT NULL DEFAULT 0,
    "success_count" INTEGER NOT NULL DEFAULT 0,
    "failed_count" INTEGER NOT NULL DEFAULT 0,
    "started_at" TIMESTAMP(3),
    "finished_at" TIMESTAMP(3),

    CONSTRAINT "migration_batches_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "migration_errors" (
    "id" TEXT NOT NULL,
    "batch_id" TEXT NOT NULL,
    "source_key" TEXT NOT NULL,
    "entity_name" TEXT NOT NULL,
    "error_code" "ErrorCode" NOT NULL,
    "error_message" TEXT NOT NULL,
    "raw_payload" JSONB,
    "retry_count" INTEGER NOT NULL DEFAULT 0,
    "last_retry_at" TIMESTAMP(3),
    "resolved" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "migration_errors_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "migration_reconciliation" (
    "id" TEXT NOT NULL,
    "job_id" TEXT NOT NULL,
    "entity_name" TEXT NOT NULL,
    "source_count" INTEGER NOT NULL,
    "target_count" INTEGER NOT NULL,
    "mismatch_count" INTEGER NOT NULL DEFAULT 0,
    "checksum_status" "ChecksumStatus" NOT NULL DEFAULT 'SKIPPED',
    "details" JSONB,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "migration_reconciliation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "id_mappings" (
    "id" TEXT NOT NULL,
    "project_id" TEXT NOT NULL,
    "entity_name" TEXT NOT NULL,
    "source_id" TEXT NOT NULL,
    "target_id" TEXT NOT NULL,

    CONSTRAINT "id_mappings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "cutover_checklists" (
    "id" TEXT NOT NULL,
    "project_id" TEXT NOT NULL,
    "step_code" TEXT NOT NULL,
    "step_label" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "assignee" TEXT,
    "notes" TEXT,
    "completed_at" TIMESTAMP(3),
    "completed_by" TEXT,

    CONSTRAINT "cutover_checklists_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "migration_signoffs" (
    "id" TEXT NOT NULL,
    "project_id" TEXT NOT NULL,
    "job_id" TEXT NOT NULL,
    "approver" TEXT NOT NULL,
    "decision" TEXT NOT NULL,
    "comments" TEXT,
    "signed_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "migration_signoffs_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "id_mappings_project_id_entity_name_idx" ON "id_mappings"("project_id", "entity_name");

-- CreateIndex
CREATE UNIQUE INDEX "id_mappings_project_id_entity_name_source_id_key" ON "id_mappings"("project_id", "entity_name", "source_id");

-- CreateIndex
CREATE UNIQUE INDEX "cutover_checklists_project_id_step_code_key" ON "cutover_checklists"("project_id", "step_code");

-- AddForeignKey
ALTER TABLE "migration_entities" ADD CONSTRAINT "migration_entities_project_id_fkey" FOREIGN KEY ("project_id") REFERENCES "migration_projects"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "migration_mappings" ADD CONSTRAINT "migration_mappings_entity_id_fkey" FOREIGN KEY ("entity_id") REFERENCES "migration_entities"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "migration_jobs" ADD CONSTRAINT "migration_jobs_project_id_fkey" FOREIGN KEY ("project_id") REFERENCES "migration_projects"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "migration_batches" ADD CONSTRAINT "migration_batches_job_id_fkey" FOREIGN KEY ("job_id") REFERENCES "migration_jobs"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "migration_batches" ADD CONSTRAINT "migration_batches_entity_id_fkey" FOREIGN KEY ("entity_id") REFERENCES "migration_entities"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "migration_errors" ADD CONSTRAINT "migration_errors_batch_id_fkey" FOREIGN KEY ("batch_id") REFERENCES "migration_batches"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "migration_reconciliation" ADD CONSTRAINT "migration_reconciliation_job_id_fkey" FOREIGN KEY ("job_id") REFERENCES "migration_jobs"("id") ON DELETE CASCADE ON UPDATE CASCADE;
