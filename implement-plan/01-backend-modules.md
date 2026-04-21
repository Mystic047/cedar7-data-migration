# Backend Modules — Detailed Breakdown

## 12 Modules to Build

---

### Module 1: Source Discovery
**Purpose**: Scan source databases to understand what data exists.

**NestJS Module**: `SourceDiscoveryModule`

**Key Services**:
- `SchemaInspectorService` — connect to source DB via Kysely, list tables/views
- `RelationshipDetectorService` — detect PK/FK relationships
- `RowCountService` — count rows per table
- `ColumnAnalyzerService` — detect column types, nullability, sample values
- `IncrementalFieldDetectorService` — find `updated_at`, `version`, `txn_id` columns for delta sync

**Inputs**: Source DB connection config (type, host, port, database, credentials)
**Outputs**: Schema metadata (tables, columns, types, relationships, row counts)

**Kafka**: Publishes to `migration.progress`

---

### Module 2: Mapping Engine
**Purpose**: Config-driven field mapping between source and target schemas.

**NestJS Module**: `MappingEngineModule`

**Key Services**:
- `FieldMappingService` — source field → target field resolution
- `TypeConversionService` — type casting (varchar→string, datetime→timestamptz, etc.)
- `EnumTransformService` — map source enum values to target enums
- `LookupTableService` — resolve reference lookups (e.g., status codes → status names)
- `DefaultValueService` — apply defaults for missing/null fields
- `MappingValidatorService` — validate mapping completeness (all required target fields covered)
- `AutoSuggestService` — suggest mappings by column name similarity (Levenshtein distance)

**Data**: Stored in `migration_mappings` table

**Config Format**:
```json
{
  "entity": "WorkOrder",
  "source_table": "tbl_work_order",
  "target_table": "work_orders",
  "field_mapping": {
    "WO_ID": "id",
    "WO_CODE": "code",
    "STATUS_FLAG": { "target": "status", "transform": "mapStatus" },
    "CREATED_DATE": { "target": "created_at", "transform": "toUTC" }
  }
}
```

---

### Module 3: Entity Dependency Resolver
**Purpose**: Determine migration order based on FK relationships.

**NestJS Module**: `DependencyResolverModule`

**Key Services**:
- `DependencyGraphService` — build DAG from FK relationships
- `TopologicalSortService` — compute migration order
- `OrphanDetectorService` — find records referencing non-existent parents
- `CircularDependencyService` — detect and handle circular refs

**Output**: Ordered list of entities with sequence numbers stored in `migration_entities.sequence_no`

---

### Module 4: Staging Pipeline
**Purpose**: Extract source data → stage raw → transform → track status.

**NestJS Module**: `StagingPipelineModule`

**Key Services**:
- `BatchExtractorService` — read source data in configurable batch sizes via Kysely
- `RawStagingService` — write raw extracted data to S3 (files) + Postgres staging tables
- `TransformService` — apply mapping rules, normalize values, resolve references
- `StagingStatusService` — track per-row status: `extracted` → `transformed` → `validated` → `loaded` → `failed`
- `HashService` — compute source row hash for change detection (delta sync)

**Kafka**: Consumes `migration.extract`, produces to `migration.transform`

---

### Module 5: Validation Engine
**Purpose**: Validate data before loading to target.

**NestJS Module**: `ValidationEngineModule`

**Key Services**:
- `SchemaValidatorService` — target schema compatibility
- `NullabilityValidatorService` — required fields not null
- `TypeValidatorService` — data types match target expectations
- `UniquenessValidatorService` — no duplicate keys
- `FkReferenceValidatorService` — all FK references exist in target
- `BusinessRuleValidatorService` — custom business rules (e.g., work order must have valid asset)
- `ValidationResultService` — aggregate results, mark valid/failed

**Kafka**: Consumes `migration.validate`, produces to `migration.load` (valid) or `migration.errors` (failed)

---

### Module 6: Multi-tenant Transform
**Purpose**: Inject tenant context into migrated data.

**NestJS Module**: `MultiTenantModule`

**Key Services**:
- `TenantInjectorService` — add `companyNo`, `siteNo` to every record
- `IdRemapperService` — remap source IDs to tenant-scoped IDs in target
- `TenantScopeValidatorService` — ensure no cross-tenant data leakage

---

### Module 7: Batch Loader
**Purpose**: Write validated data to cloud target (Prisma → PostgreSQL).

**NestJS Module**: `BatchLoaderModule`

**Key Services**:
- `BulkInsertService` — batch insert via Prisma `createMany`
- `UpsertService` — insert or update via Prisma upsert
- `IdMappingService` — store old source ID → new target ID mapping
- `BatchCommitService` — commit per batch with rollback on failure
- `RollbackService` — undo a specific batch if needed

**Kafka**: Consumes `migration.load`, produces to `migration.progress` and `migration.reconciliation`

**Data**: Updates `migration_batches` (source_count, success_count, failed_count)

---

### Module 8: Reconciliation
**Purpose**: Compare source vs target to verify migration completeness.

**NestJS Module**: `ReconciliationModule`

**Key Services**:
- `RowCountComparisonService` — source count vs target count per entity
- `AggregateComparisonService` — sum/total comparisons (e.g., total work order cost)
- `SampledComparisonService` — random sample of records, field-by-field comparison
- `ParentChildConsistencyService` — verify FK integrity in target
- `MismatchReportService` — generate mismatch report

**Data**: Stored in `migration_reconciliation` table

---

### Module 9: Error Tracker
**Purpose**: Capture and manage row-level migration failures.

**NestJS Module**: `ErrorTrackerModule`

**Key Services**:
- `ErrorCaptureService` — log failed rows with source key, error type, raw payload
- `RetryService` — retry failed rows (configurable max retries)
- `ErrorClassifierService` — classify errors (connectivity, schema, transform, validation, duplicate, FK missing)
- `ErrorDashboardService` — aggregate error stats for UI

**Kafka**: Consumes `migration.errors`, produces to `migration.dlq` (after max retries)

**Data**: Stored in `migration_errors` table

---

### Module 10: Job Orchestrator
**Purpose**: Control the migration lifecycle.

**NestJS Module**: `JobOrchestratorModule`

**Key Services**:
- `JobManagerService` — create, start, pause, resume, cancel jobs
- `DependencySequencerService` — execute entities in dependency order
- `CheckpointService` — save progress, resume from last checkpoint
- `PrefectIntegrationService` — trigger Prefect flows for complex DAG workflows
- `BatchSchedulerService` — split entity data into batches, schedule execution

**Kafka**: Consumes `migration.jobs.command`, orchestrates all other topics

**Data**: Stored in `migration_jobs` table

---

### Module 11: Delta Sync
**Purpose**: Detect and migrate changes since last full load.

**NestJS Module**: `DeltaSyncModule`

**Key Services**:
- `WatermarkService` — track last sync timestamp/version per entity
- `ChangeDetectorService` — query source for rows changed since watermark
- `DeltaBatchService` — create delta batches (same pipeline as full load)
- `CutoverService` — support final cutover (freeze source, run last delta, verify)

---

### Module 12: Admin UI (Backend API)
**Purpose**: API endpoints for the React frontend.

**NestJS Module**: `AdminApiModule`

**Key Controllers**:
- `ProjectController` — CRUD migration projects
- `ConnectionController` — test source/target connections
- `DiscoveryController` — trigger source discovery, return schema
- `MappingController` — CRUD field mappings
- `JobController` — start/pause/resume/cancel jobs
- `ProgressController` — WebSocket gateway for real-time progress
- `ErrorController` — query errors, trigger retries
- `ReconciliationController` — view reconciliation results
- `ReportController` — generate/download migration reports
- `SignoffController` — digital sign-off workflow
