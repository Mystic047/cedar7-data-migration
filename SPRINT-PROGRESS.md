# Cedar7 Data Migration — Sprint Progress

_Last updated: 2026-04-20_

## Status Legend
- ✅ Complete
- 🟡 Partial
- ⚪ Not started

---

## Completed Sprints

### ✅ Sprint 1 — Project Scaffold & Foundation
- NestJS 10 + SWC + Fastify backend scaffolded
- Prisma 7.7 (control + staging + 11 target schemas) with driver adapters
- Keycloak auth guard, Winston, Kafka/KRaft, WebSocket gateway, health check
- React 18 + Vite + TypeScript + MUI + Tailwind + DevExtreme + Iconify frontend
- Keycloak integration, React Router, shared MainLayout

### ✅ Sprint 2 — Projects & Connections
**Backend**
- `ProjectsModule` — CRUD, `status` filter, DRAFT-only delete
- `CryptoService` — AES-256-GCM encryption for `sourcePassword`/`targetPassword`
- `ConnectionsModule` with per-dialect probes (`postgres`, `mssql`, `mysql`, `oracle`)
- `POST /connections/test`, `GET /connections/:projectId/permissions`
- Permission matrix: `SELECT | INSERT | UPDATE | DELETE | CREATE`

**Frontend**
- axios client with Keycloak bearer-token refresh
- ProjectList (DevExtreme DataGrid), CreateProject (zod + RHF), TestConnection (side toggle + `PermissionMatrix`)

### ✅ Sprint 3 — Source Discovery
**Backend**
- `DiscoveryModule` with `SchemaInspector` dispatcher
- 4 inspectors (`postgres`, `mssql`, `mysql`, `oracle`): list tables (row count + approx flag + PK), describe table (columns with PK/FK/null %, sample rows, incremental candidates)
- Quality score (0–100) from null % + PK presence
- `GET /discovery/:projectId/tables`, `GET /discovery/:projectId/tables/:schema/:table`

**Frontend**
- `DiscoverSource` page with DevExtreme DataGrid + quality chip + rescan + source/target toggle
- `TableDetailDrawer` with columns grid, sample rows grid, incremental candidate chips
- "Next: Discover Source" CTA added to TestConnection page

### ✅ Sprint 4 — Mapping Engine
**Backend**
- `DependencyResolverModule` — `DependencyGraphService`, `TopologicalSortService` (Kahn's + cycle detection), `OrphanDetectorService`
- `EntitiesModule` — CRUD + `POST /entities/:projectId/auto-order` (introspects source FKs, topo-sorts, persists `sequenceNo`)
- `MappingEngineModule`
  - Transform catalog (13 rules: identity, trim, upper/lower, toBool, toInt, toFloat, toUTC, parseDate, mapEnum, lookup, coalesce, concat)
  - `type-compat` classifier + `suggestTransform` hint
  - Levenshtein name similarity (with compact-form boost)
  - `autoSuggest` (threshold 0.6), `completeness`, `validate`
- Endpoints: `/mappings/transforms`, CRUD, `/mappings/:entityId/{auto-suggest,completeness,validate}`

**Frontend**
- `entities`, `mappings`, `mapping.types` API clients
- `ConfigureMapping` page with entity sidebar (sequence chips, add/delete, auto-order)
- `MappingEditor` with auto-suggest chip row (one-click or bulk apply), validate button with issue counts, inline transform-rule `Select`, add/delete, `CompletenessBar`

---

## Remaining Sprints

### ⚪ Sprint 5 — Precheck & Dry Run (Pages 5–6)
**Backend**
- [ ] Precheck logic: schema mismatch, missing required fields, duplicate-key detection, orphan FK refs
- [ ] Fix-suggestion generator
- [ ] Dry-run executor: sample extract → transform → validate → preview payload
- [ ] Side-by-side diff (source row vs transformed row)
- [ ] Run-time estimator (based on batch size + sample throughput)
- [ ] Endpoints: `POST /precheck/:projectId`, `GET /precheck/:projectId/results`, `POST /dry-run/:projectId`

**Frontend**
- [ ] `RunPrecheck` page — DataGrid of findings with fix suggestions
- [ ] `DryRun` page — side-by-side diff + estimated errors + estimated duration

### ⚪ Sprint 6 — Staging Pipeline (Kafka integration)
**Backend**
- [ ] `StagingPipelineModule` — `BatchExtractorService` (Kysely, configurable batch size)
- [ ] `RawStagingService` — write to S3/MinIO + staging Postgres tables
- [ ] `TransformService` — apply mapping rules to raw rows
- [ ] `StagingStatusService` — per-row status tracking (`extracted/transformed/validated/loaded/failed`)
- [ ] `HashService` — SHA-256 row hash for delta detection
- [ ] Kafka consumer on `migration.extract`, producer to `migration.transform`
- [ ] Progress events to `migration.progress`

### ⚪ Sprint 7 — Validation & Loading (Page 7)
**Backend**
- [ ] `ValidationEngineModule` — schema, nullability, type, uniqueness, FK, business-rule validators
- [ ] Kafka consumer on `migration.validate`
- [ ] `BatchLoaderModule` — `BulkInsertService` (Prisma `createMany`), `UpsertService`, `IdMappingService` (old→new), `BatchCommitService`, `RollbackService`
- [ ] `MultiTenantModule` — `TenantInjectorService`, `IdRemapperService`, `TenantScopeValidatorService`
- [ ] Kafka consumer on `migration.load`

**Frontend**
- [ ] `ExecuteMigration` page — dependency tree, live progress bars, error stream, pause/resume

### ⚪ Sprint 8 — Error Tracking & Reconciliation (Page 8)
**Backend**
- [ ] `ErrorTrackerModule` — capture, retry (configurable max), classify (connectivity/schema/transform/validation/duplicate/FK), dashboard aggregate
- [ ] Kafka consumer on `migration.errors`, DLQ producer `migration.dlq`
- [ ] `ReconciliationModule` — row-count, aggregate, sampled field-by-field comparison, parent/child integrity
- [ ] `MismatchReportService`
- [ ] Endpoints: `/reconciliation/:jobId`, `/errors/:jobId`, `/errors/:id/retry`

**Frontend**
- [ ] `Reconcile` page — DataGrid with drill-down on mismatches
- [ ] Error dashboard (aggregate by class)

### ⚪ Sprint 9 — Job Orchestrator & Delta Sync (Page 9)
**Backend**
- [ ] `JobOrchestratorModule` — `JobManagerService` (start/pause/resume/cancel), `DependencySequencerService`, `CheckpointService`, `BatchSchedulerService`
- [ ] Prefect integration (optional)
- [ ] `DeltaSyncModule` — `WatermarkService`, `ChangeDetectorService`, `DeltaBatchService`, `CutoverService`
- [ ] Commands on `migration.jobs.command`

**Frontend**
- [ ] `DeltaSyncCutover` page — cutover checklist + delta sync trigger + freeze/verify flow

### ⚪ Sprint 10 — Signoff & Reports (Page 10)
**Backend**
- [ ] `ReportController` — JSON + PDF summary reports
- [ ] `SignoffController` — digital sign-off workflow
- [ ] Audit-trail logging for every lifecycle event

**Frontend**
- [ ] `SignoffReport` page — summary, audit trail, digital sign-off, PDF download
- [ ] Project archive flow

### ⚪ Sprint 11 — Integration Testing & Hardening
- [ ] End-to-end test with CMMS sample dataset
- [ ] Performance tuning (batch size, Kafka partitions, Prisma pool)
- [ ] Security review (credential encryption audit, input validation, RBAC)
- [ ] Edge cases (network failure, partial load, concurrent jobs)
- [ ] Grafana dashboards for migration metrics

---

## Overall Progress

| Sprint | Area | Status |
|--------|----------------------------------|--------|
| 1 | Scaffold & Foundation | ✅ |
| 2 | Projects & Connections | ✅ |
| 3 | Source Discovery | ✅ |
| 4 | Mapping & Dependencies | ✅ |
| 5 | Precheck & Dry Run | ⚪ |
| 6 | Staging Pipeline | ⚪ |
| 7 | Validation & Loading | ⚪ |
| 8 | Errors & Reconciliation | ⚪ |
| 9 | Orchestrator & Delta Sync | ⚪ |
| 10 | Reports & Signoff | ⚪ |
| 11 | Testing & Hardening | ⚪ |

**Completed: 4 / 11 sprints (≈ 36%)**

---

## Dry-run Verification (2026-04-20)

**Infrastructure**
- ✅ `docker compose up -d` — all 5 containers healthy: `cedar7-kafka`, `cedar7-kafka-ui`, `cedar7-pg-control:5432`, `cedar7-pg-target:5433`, `cedar7-pg-staging:5434`
- ✅ `npx prisma migrate deploy` — no pending migrations
- ✅ `npx prisma generate` — Prisma Client 7.7.0 generated

**Backend (`cedar7-migration-api`)**
- ✅ Boots cleanly on `http://localhost:3000/api/v1`
- ✅ `GET /health` → `{"status":"ok","services":{"database":"connected"}}`
- ✅ `GET /projects` → 200, Swagger `/docs` → 200
- ✅ All Sprint 1–4 routes registered (projects, connections, discovery, entities, mappings, transforms, health)
- ✅ `MigrationGateway` WebSocket online; Kafka producer connected

**Frontend (`cedar7-migration-ui`)**
- ✅ `tsc -b` clean
- ✅ `vite build` — 1874 modules, production bundle emitted

## Resolved Pre-existing Issues (fixed during dry-run)
- ✅ `tsconfig.json` — restored `baseUrl: "./"` (SWC on Windows requires it) + added `"ignoreDeprecations": "6.0"` for TS 5.x
- ✅ `src/modules/auth/auth.module.ts` — corrected import to `KeycloakConnectModule` (the actual export from `nest-keycloak-connect`)
- ✅ `.env` — `KAFKA_BROKERS=localhost:9094` (external advertised listener, not internal `9092`)
- ✅ Installed missing runtime deps: `@nestjs/platform-socket.io` (backend), `@types/node` (frontend)

## Known Non-blocking Warnings
- ✅ **Resolved (2026-04-20):** `APP_ENCRYPTION_KEY` now seeded with a 32-byte hex key in `.env` — `CryptoService` no longer logs the dev-fallback warning
- ✅ **Resolved (2026-04-20):** KafkaJS v2 partitioner notice silenced — `KafkaProducerService` now passes `createPartitioner: Partitioners.LegacyPartitioner` + `KAFKAJS_NO_PARTITIONER_WARNING=1` in `.env`
- ✅ **Resolved (2026-04-20):** `src/common/decorators/current-user.decorator.ts` — return type widened to `AuthUser | AuthUser[keyof AuthUser] | undefined`
- ✅ **Resolved (2026-04-20):** `src/modules/websocket/migration.gateway.ts` — `@types/ws` installed (dev dep)
- ✅ **Resolved (2026-04-20):** `src/modules/auth/auth.module.ts` — `KeycloakConnectOptions` fields coerced to non-undefined strings with `?? ''`
- Verification: `npx tsc --noEmit` is now clean across the API workspace
