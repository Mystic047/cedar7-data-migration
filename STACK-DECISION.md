# Cedar7 Data Migration Tool — Stack & Architecture Decision

## Project Purpose

On-prem to cloud data migration tool for CMMS (Cedar7 → Zentrix).
Multi-tenant, repeatable, auditable, supports batch + delta migrations.

---

## Final Tech Stack

| Layer | Tool | Why |
|-------|------|-----|
| **Backend** | NestJS (SWC + Fastify) | SWC = ~20x faster compile than tsc. Fastify = ~2-3x faster HTTP than Express. |
| **Frontend** | React 18 + TypeScript + MUI + DevExtreme | MUI for layout/forms, DevExtreme for data grids & charts. |
| **Source DB Reads** | Kysely (MSSQL/Oracle/Postgres/MySQL) + CSV/Excel parser + API connector | Kysely = type-safe SQL query builder, multi-dialect. CSV/Excel/API for non-DB sources. |
| **Target DB Writes** | Prisma (Cloud PostgreSQL) | Same ORM as Zentrix production app — schema consistency guaranteed. |
| **Job Queue / Events** | Kafka (KRaft mode, no ZooKeeper) | Event sourcing, replay capability, high throughput, decoupled pipeline stages. |
| **Workflow Orchestration** | Prefect | Already available in infra. Handles complex DAG flows, retries, scheduling. |
| **Scheduling** | NestJS @nestjs/schedule (simple cron) + Prefect (complex flows) | Simple triggers stay in NestJS; multi-step workflows go to Prefect. |
| **Staging** | S3 (file staging) + PostgreSQL (staging tables) | S3 for raw extracts/attachments. Postgres staging tables for transform pipeline. |
| **Auth** | Keycloak | SSO, RBAC, multi-tenant auth. Already used in Zentrix ecosystem. |
| **Observability** | Winston → Loki (logs), OpenTelemetry → Tempo (traces), Prometheus (metrics), Grafana (dashboards) | Reuse from zentrix-api. Full observability stack. |
| **Real-time Progress** | Kafka → WebSocket Gateway → React UI | Live migration progress, error streaming, pause/resume controls. |

---

## Why SWC + Fastify

### SWC (Rust-based TypeScript compiler)
- **Dev**: `nest start --watch` with sub-second restarts (vs 3-5s with tsc)
- **Build**: `nest build` in ~1-2s (vs 10-15s with tsc)
- **Type checking**: Handled by IDE + `tsc --noEmit` in CI/pre-commit (SWC only transpiles)
- **Setup**: 2 dev deps (`@swc/cli`, `@swc/core`) + 2 lines in `nest-cli.json`

### Fastify (HTTP adapter)
- ~2-3x faster request handling than Express
- All NestJS features work identically
- Use `@fastify/multipart` for file uploads, `@fastify/helmet` for security headers
- WebSocket, Kafka, Prisma, Kysely, Keycloak — all work at NestJS level, unaffected by HTTP adapter choice

### nest-cli.json config
```json
{
  "compilerOptions": {
    "builder": "swc",
    "typeCheck": false
  }
}
```

---

## Kafka Topics

| Topic | Purpose |
|-------|---------|
| `migration.jobs.command` | Start / pause / resume / cancel jobs |
| `migration.extract` | Extract tasks per entity + batch |
| `migration.transform` | Transform tasks per batch |
| `migration.validate` | Validation tasks per batch |
| `migration.load` | Load tasks per batch |
| `migration.progress` | Progress events → WebSocket → UI |
| `migration.errors` | Row-level failures → error tracker |
| `migration.reconciliation` | Reconciliation results |
| `migration.dlq` | Dead letter queue (failed after retries) |

---

## Data Model (7 Core Tables)

| Table | Key Columns |
|-------|-------------|
| `migration_projects` | id, name, source_type, target_type, status, created_by |
| `migration_entities` | id, project_id, entity_name, source_object, target_object, sequence_no |
| `migration_mappings` | id, entity_id, source_field, target_field, transform_rule, required_flag |
| `migration_jobs` | id, project_id, run_type (dry_run/full/delta), status, started_at, finished_at |
| `migration_batches` | id, job_id, entity_id, batch_no, source_count, success_count, failed_count |
| `migration_errors` | id, batch_id, source_key, entity_name, error_code, error_message, raw_payload |
| `migration_reconciliation` | id, job_id, entity_name, source_count, target_count, mismatch_count, checksum_status |

---

## Entity Dependency Order (CMMS)

```
Tenant → Site → Department → User → Asset Category → Asset
  → PM Plan → Work Request → Work Order → Task → Labor → Material Usage
  → Inventory Location → Item → Stock Balance → Transaction → Attachments
```

Rule: parent entities first, child entities later, transactional history last, attachments after core records.

---

## Migration Patterns Supported

| Pattern | When to Use |
|---------|-------------|
| **Full Load** | One-time migration, small/medium volume, downtime allowed |
| **Full + Delta Sync** | Production still active, minimize downtime |
| **Parallel Run** | High-risk, run both systems side-by-side before switchover (v2) |

---

## Non-Functional Requirements

- **Idempotency**: Rerun safely without duplicating data
- **Checkpoint/Resume**: Continue after interruption
- **Auditability**: Every change traceable
- **Performance**: Batch + parallel where safe
- **Security**: Encrypted credentials, masked sensitive fields
- **Observability**: Logs, metrics, traces
- **Rollback**: Per batch or per entity
- **Multi-tenant**: Tenant-scoped data isolation

---

## Scope Phases

| Phase | Includes |
|-------|----------|
| **MVP** | DB source only, config-driven mapping, batch migration, staging, error log, reconciliation, full + delta load |
| **v2** | UI mapping designer, transform scripts, attachment migration, scheduling, multi-tenant templates, parallel run |
| **v3** | AI field mapping suggestion, duplicate detection, semantic validation, migration simulation |
