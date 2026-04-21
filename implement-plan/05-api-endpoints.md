# REST API Endpoints

## Base URL: `/api/v1`
## Auth: Keycloak JWT Bearer Token

---

## Projects

| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/projects` | List all projects (filterable by status) |
| GET | `/projects/:id` | Get project details |
| POST | `/projects` | Create new project |
| PUT | `/projects/:id` | Update project |
| DELETE | `/projects/:id` | Delete project (draft only) |

---

## Connections

| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/connections/test` | Test a DB connection (source or target) |
| GET | `/connections/:projectId/permissions` | Get permission matrix for a connection |

**Request body** (test):
```json
{
  "type": "source | target",
  "dialect": "mssql | oracle | postgres | mysql",
  "host": "10.0.1.100",
  "port": 1433,
  "database": "Cedar7_Prod",
  "username": "readonly_user",
  "password": "***"
}
```

---

## Discovery

| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/discovery/:projectId/scan` | Trigger source schema scan |
| GET | `/discovery/:projectId` | Get discovery results (tables, columns, PKs, FKs, row counts) |
| GET | `/discovery/:projectId/tables/:tableName/sample` | Preview sample rows from source table |
| GET | `/discovery/:projectId/quality` | Get data quality scores per table |

---

## Entities

| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/entities/:projectId` | List entities in project (with sequence order) |
| POST | `/entities/:projectId` | Add entity to project |
| PUT | `/entities/:id` | Update entity (rename, reorder, enable/disable) |
| DELETE | `/entities/:id` | Remove entity from project |
| POST | `/entities/:projectId/auto-order` | Auto-compute dependency order |

---

## Mappings

| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/mappings/:entityId` | Get all field mappings for an entity |
| POST | `/mappings/:entityId` | Create field mapping |
| PUT | `/mappings/:id` | Update field mapping |
| DELETE | `/mappings/:id` | Delete field mapping |
| POST | `/mappings/:entityId/auto-suggest` | Auto-suggest mappings by name similarity |
| GET | `/mappings/:entityId/completeness` | Get mapping completeness % |
| POST | `/mappings/:entityId/validate` | Validate mapping completeness |

---

## Precheck

| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/precheck/:projectId` | Run precheck (schema mismatch, orphans, dupes) |
| GET | `/precheck/:projectId/results` | Get precheck results |

---

## Jobs

| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/jobs/:projectId` | List jobs for a project |
| GET | `/jobs/:id` | Get job details + batch stats |
| POST | `/jobs` | Create + start a new job |
| POST | `/jobs/:id/pause` | Pause a running job |
| POST | `/jobs/:id/resume` | Resume a paused job |
| POST | `/jobs/:id/cancel` | Cancel a job |

**Request body** (create):
```json
{
  "projectId": "uuid",
  "runType": "DRY_RUN | FULL | DELTA",
  "batchSize": 5000,
  "sampleSize": 100
}
```

---

## Batches

| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/batches/:jobId` | List batches for a job |
| GET | `/batches/:id` | Get batch details (source/success/failed counts) |

---

## Errors

| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/errors/:jobId` | List errors for a job (paginated, filterable) |
| GET | `/errors/:batchId/batch` | List errors for a specific batch |
| POST | `/errors/:id/retry` | Retry a specific failed row |
| POST | `/errors/:jobId/retry-all` | Retry all retriable errors for a job |
| GET | `/errors/:jobId/summary` | Error summary (count by error code, by entity) |

---

## Reconciliation

| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/reconciliation/:jobId/run` | Run reconciliation for a completed job |
| GET | `/reconciliation/:jobId` | Get reconciliation results |
| GET | `/reconciliation/:jobId/:entityName/mismatches` | Drill-down: mismatched records |

---

## Delta Sync / Cutover

| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/delta/:projectId/changes` | Detect changed rows since last watermark |
| POST | `/delta/:projectId/sync` | Run delta sync job |
| GET | `/cutover/:projectId` | Get cutover checklist |
| PUT | `/cutover/:projectId/:stepCode` | Update checklist step (status, notes, assignee) |

---

## Reports & Signoff

| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/reports/:jobId` | Get migration report (JSON) |
| GET | `/reports/:jobId/download` | Download migration report (PDF) |
| GET | `/reports/:jobId/audit-trail` | Get audit trail for a job |
| POST | `/signoff/:projectId` | Submit digital sign-off (approve/reject) |
| GET | `/signoff/:projectId` | Get sign-off history |

---

## WebSocket Events

**Endpoint**: `ws://host:port/ws/migration`

**Auth**: Keycloak JWT as query param or header

| Event | Direction | Description |
|-------|-----------|-------------|
| `job:progress` | Server → Client | Real-time progress update (from Kafka `migration.progress`) |
| `job:error` | Server → Client | Real-time error event (from Kafka `migration.errors`) |
| `job:status` | Server → Client | Job status change (started, paused, completed, failed) |
| `job:reconciliation` | Server → Client | Reconciliation result arrived |

**Client subscribes by jobId**:
```json
{ "event": "subscribe", "data": { "jobId": "uuid" } }
```
