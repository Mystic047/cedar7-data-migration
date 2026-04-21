# Implementation Order — Build Sequence

## Principle
Build from foundation up. Backend before frontend. Each step is testable independently.

---

## Sprint 1 — Project Scaffold & Foundation

### Backend (cedar7-migration-api)
- [ ] NestJS project init with SWC + Fastify
- [ ] Prisma setup (7 core tables + IdMapping + CutoverChecklist + MigrationSignoff)
- [ ] Run initial migration (`prisma migrate dev`)
- [ ] Keycloak auth guard (JWT validation, role extraction)
- [ ] Winston + OpenTelemetry setup (copy config from zentrix-api)
- [ ] Kafka connection (KafkaJS or @nestjs/microservices) — create 9 topics
- [ ] WebSocket gateway (subscribe by jobId, emit progress/errors)
- [ ] Basic health check endpoint

### Frontend (cedar7-migration-ui)
- [ ] React + TypeScript + Vite project init
- [ ] MUI theme setup
- [ ] DevExtreme license/setup
- [ ] Keycloak auth integration (react-keycloak)
- [ ] Router setup (10 pages + project list)
- [ ] Shared layout (sidebar, header, step indicator)

**Exit criteria**: Both apps run. Auth works. DB migrated. Kafka topics created.

---

## Sprint 2 — Projects & Connections (Module 12 partial, Pages 1-2)

### Backend
- [ ] `ProjectController` — CRUD for migration_projects
- [ ] `ConnectionController` — test source/target DB connections via Kysely
- [ ] Permission matrix logic (check SELECT, INSERT, etc.)

### Frontend
- [ ] Page: Project list (DataGrid)
- [ ] Page: Create project (form + CMMS template)
- [ ] Page: Test connection (form + permission matrix display)

**Exit criteria**: Can create a project, save connection config, test connectivity.

---

## Sprint 3 — Source Discovery (Module 1, Page 3)

### Backend
- [ ] `SourceDiscoveryModule` — SchemaInspectorService, RelationshipDetectorService
- [ ] RowCountService, ColumnAnalyzerService
- [ ] IncrementalFieldDetectorService
- [ ] Data quality score computation (null %, orphan %)
- [ ] Discovery API endpoints

### Frontend
- [ ] Page: Discover source (DataGrid with tables, row counts, quality scores)
- [ ] Sample records preview (expandable rows)
- [ ] PK/FK tree view

**Exit criteria**: Connect to source DB, scan schema, show tables with quality scores.

---

## Sprint 4 — Mapping Engine (Module 2-3, Page 4)

### Backend
- [ ] `MappingEngineModule` — FieldMappingService, TypeConversionService
- [ ] EnumTransformService, LookupTableService, DefaultValueService
- [ ] AutoSuggestService (Levenshtein distance matching)
- [ ] MappingValidatorService (completeness check)
- [ ] `DependencyResolverModule` — DependencyGraphService, TopologicalSortService
- [ ] OrphanDetectorService
- [ ] Mapping API endpoints

### Frontend
- [ ] Page: Configure mapping (two-column view, drag-and-drop optional)
- [ ] Auto-suggest chips
- [ ] Transform rule selectors
- [ ] Completeness progress bar

**Exit criteria**: Can map source→target fields, auto-suggest works, dependency order computed.

---

## Sprint 5 — Precheck & Dry Run (Module 4-5 partial, Pages 5-6)

### Backend
- [ ] Precheck logic (schema mismatch, missing fields, dupes, orphans)
- [ ] Fix suggestion generation
- [ ] Dry run job execution (sample extract → transform → validate → preview)
- [ ] Side-by-side diff generation
- [ ] Run time estimation

### Frontend
- [ ] Page: Precheck results (DataGrid with fix suggestions)
- [ ] Page: Dry run (side-by-side diff, estimated errors, estimated time)

**Exit criteria**: Precheck catches issues. Dry run shows transformed sample data.

---

## Sprint 6 — Staging Pipeline (Module 4, Kafka integration)

### Backend
- [ ] `StagingPipelineModule` — BatchExtractorService
- [ ] RawStagingService (write to S3 + staging Postgres tables)
- [ ] TransformService (apply mapping rules)
- [ ] StagingStatusService (track per-row status)
- [ ] HashService (SHA-256 for delta detection)
- [ ] Kafka consumers: `migration.extract` → `migration.transform`
- [ ] Kafka producers: progress events

**Exit criteria**: Extract from source in batches, stage raw data, transform, track status via Kafka.

---

## Sprint 7 — Validation & Loading (Module 5-7, Pages 7)

### Backend
- [ ] `ValidationEngineModule` — all validators (schema, null, type, unique, FK, business rules)
- [ ] Kafka consumer: `migration.validate`
- [ ] `BatchLoaderModule` — BulkInsertService, UpsertService, IdMappingService
- [ ] BatchCommitService, RollbackService
- [ ] Kafka consumer: `migration.load`
- [ ] `MultiTenantModule` — TenantInjectorService, IdRemapperService

### Frontend
- [ ] Page: Execute migration (dependency tree, progress bars, live error log, pause/resume)

**Exit criteria**: Full pipeline works: extract → stage → transform → validate → load. Live progress in UI.

---

## Sprint 8 — Error Tracking & Reconciliation (Module 8-9, Pages 8)

### Backend
- [ ] `ErrorTrackerModule` — ErrorCaptureService, RetryService, ErrorClassifierService
- [ ] Kafka consumer: `migration.errors`, producer: `migration.dlq`
- [ ] `ReconciliationModule` — row count, aggregate, sampled comparison
- [ ] MismatchReportService
- [ ] Reconciliation API endpoints

### Frontend
- [ ] Page: Reconcile (DataGrid with drill-down on mismatches)
- [ ] Error summary dashboard

**Exit criteria**: Errors captured and retriable. Reconciliation compares source vs target.

---

## Sprint 9 — Job Orchestrator & Delta Sync (Module 10-11, Page 9)

### Backend
- [ ] `JobOrchestratorModule` — JobManagerService, DependencySequencerService
- [ ] CheckpointService (save/resume progress)
- [ ] PrefectIntegrationService (trigger Prefect flows)
- [ ] `DeltaSyncModule` — WatermarkService, ChangeDetectorService, DeltaBatchService
- [ ] CutoverService

### Frontend
- [ ] Page: Delta sync / cutover (cutover checklist, delta sync trigger)

**Exit criteria**: Jobs run in dependency order with checkpoint/resume. Delta sync detects and migrates changes.

---

## Sprint 10 — Signoff & Reports (Page 10, polish)

### Backend
- [ ] ReportController — generate JSON + PDF reports
- [ ] SignoffController — digital sign-off workflow
- [ ] Audit trail logging

### Frontend
- [ ] Page: Signoff report (summary, audit trail, digital sign-off, PDF download)
- [ ] Project archive flow

**Exit criteria**: Full migration cycle from create project → signoff. PDF report downloadable.

---

## Sprint 11 — Integration Testing & Hardening

- [ ] End-to-end test: full migration of CMMS test dataset
- [ ] Performance tuning (batch sizes, Kafka partition counts, Prisma connection pool)
- [ ] Security review (credential encryption, input validation, RBAC)
- [ ] Error edge cases (network failures, partial loads, concurrent jobs)
- [ ] Observability dashboards (Grafana panels for migration metrics)

---

## Summary

| Sprint | Focus | Backend Modules | UI Pages |
|--------|-------|-----------------|----------|
| 1 | Foundation | Scaffold, Prisma, Kafka, Auth, WS | Scaffold, Auth, Layout |
| 2 | Projects & Connections | Module 12 (partial) | Pages 1-2 |
| 3 | Source Discovery | Module 1 | Page 3 |
| 4 | Mapping & Dependencies | Modules 2-3 | Page 4 |
| 5 | Precheck & Dry Run | Modules 4-5 (partial) | Pages 5-6 |
| 6 | Staging Pipeline | Module 4 (full) | — |
| 7 | Validation & Loading | Modules 5-7 | Page 7 |
| 8 | Errors & Reconciliation | Modules 8-9 | Page 8 |
| 9 | Orchestrator & Delta | Modules 10-11 | Page 9 |
| 10 | Reports & Signoff | Module 12 (complete) | Page 10 |
| 11 | Testing & Hardening | All | All |
