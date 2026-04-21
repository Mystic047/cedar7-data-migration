# Kafka Pipeline Design

## Kafka Setup: KRaft mode (no ZooKeeper)

---

## 9 Topics

### 1. `migration.jobs.command`
**Purpose**: Job lifecycle commands from UI/API → Job Orchestrator

**Message Schema**:
```json
{
  "jobId": "uuid",
  "command": "START | PAUSE | RESUME | CANCEL",
  "projectId": "uuid",
  "runType": "DRY_RUN | FULL | DELTA",
  "triggeredBy": "user-id",
  "timestamp": "ISO-8601"
}
```
**Producer**: AdminApiModule (JobController)
**Consumer**: JobOrchestratorModule
**Partitions**: 1 (ordered per job)
**Retention**: 7 days

---

### 2. `migration.extract`
**Purpose**: Extract tasks — one message per entity+batch to extract

**Message Schema**:
```json
{
  "jobId": "uuid",
  "entityId": "uuid",
  "entityName": "work_orders",
  "batchNo": 1,
  "offset": 0,
  "limit": 5000,
  "sourceQuery": "SELECT * FROM tbl_work_order WHERE ..."
}
```
**Producer**: JobOrchestratorModule
**Consumer**: StagingPipelineModule (BatchExtractorService)
**Partitions**: 6 (parallel entity extraction)
**Retention**: 3 days

---

### 3. `migration.transform`
**Purpose**: Transform tasks — one message per batch after extraction

**Message Schema**:
```json
{
  "jobId": "uuid",
  "entityId": "uuid",
  "entityName": "work_orders",
  "batchId": "uuid",
  "batchNo": 1,
  "rowCount": 5000
}
```
**Producer**: StagingPipelineModule (after extract completes)
**Consumer**: StagingPipelineModule (TransformService)
**Partitions**: 6
**Retention**: 3 days

---

### 4. `migration.validate`
**Purpose**: Validation tasks — one message per batch after transform

**Message Schema**:
```json
{
  "jobId": "uuid",
  "entityId": "uuid",
  "entityName": "work_orders",
  "batchId": "uuid",
  "batchNo": 1,
  "rowCount": 4998
}
```
**Producer**: StagingPipelineModule (after transform completes)
**Consumer**: ValidationEngineModule
**Partitions**: 6
**Retention**: 3 days

---

### 5. `migration.load`
**Purpose**: Load tasks — one message per validated batch

**Message Schema**:
```json
{
  "jobId": "uuid",
  "entityId": "uuid",
  "entityName": "work_orders",
  "batchId": "uuid",
  "batchNo": 1,
  "validRowCount": 4990,
  "failedRowCount": 8
}
```
**Producer**: ValidationEngineModule (valid batches only)
**Consumer**: BatchLoaderModule
**Partitions**: 3 (lower parallelism for writes — avoid target DB contention)
**Retention**: 3 days

---

### 6. `migration.progress`
**Purpose**: Progress events for real-time UI updates

**Message Schema**:
```json
{
  "jobId": "uuid",
  "entityName": "work_orders",
  "phase": "EXTRACT | TRANSFORM | VALIDATE | LOAD | RECONCILE",
  "batchNo": 1,
  "totalBatches": 5,
  "rowsProcessed": 5000,
  "rowsFailed": 8,
  "percentComplete": 45.2,
  "timestamp": "ISO-8601"
}
```
**Producer**: All pipeline modules
**Consumer**: WebSocket Gateway → React UI
**Partitions**: 1 (ordered for UI)
**Retention**: 1 day

---

### 7. `migration.errors`
**Purpose**: Row-level failure events

**Message Schema**:
```json
{
  "jobId": "uuid",
  "batchId": "uuid",
  "entityName": "work_orders",
  "sourceKey": "WO-1234",
  "errorCode": "FK_MISSING_REFERENCE",
  "errorMessage": "Asset #99 does not exist in target",
  "rawPayload": { "WO_ID": 1234, "ASSET_ID": 99, "..." : "..." },
  "retryCount": 0,
  "timestamp": "ISO-8601"
}
```
**Producer**: ValidationEngineModule, BatchLoaderModule, TransformService
**Consumer**: ErrorTrackerModule
**Partitions**: 3
**Retention**: 7 days

---

### 8. `migration.reconciliation`
**Purpose**: Reconciliation results after load completes

**Message Schema**:
```json
{
  "jobId": "uuid",
  "entityName": "work_orders",
  "sourceCount": 24521,
  "targetCount": 24519,
  "mismatchCount": 2,
  "checksumStatus": "MATCH | MISMATCH | SKIPPED",
  "timestamp": "ISO-8601"
}
```
**Producer**: ReconciliationModule
**Consumer**: WebSocket Gateway, JobOrchestratorModule
**Partitions**: 1
**Retention**: 7 days

---

### 9. `migration.dlq` (Dead Letter Queue)
**Purpose**: Failed rows after max retries — needs manual intervention

**Message Schema**: Same as `migration.errors` but with `retryCount >= maxRetries`

**Producer**: ErrorTrackerModule (after max retries exhausted)
**Consumer**: Manual review via Admin UI
**Partitions**: 1
**Retention**: 30 days

---

## Consumer Groups

| Group | Consumes | Instances |
|-------|----------|-----------|
| `job-orchestrator` | `migration.jobs.command` | 1 |
| `extractor-workers` | `migration.extract` | 3-6 |
| `transform-workers` | `migration.transform` | 3-6 |
| `validation-workers` | `migration.validate` | 3-6 |
| `loader-workers` | `migration.load` | 1-3 |
| `progress-gateway` | `migration.progress` | 1 |
| `error-tracker` | `migration.errors` | 1-2 |
| `reconciliation-handler` | `migration.reconciliation` | 1 |
| `dlq-handler` | `migration.dlq` | 1 |

---

## Pipeline Flow

```
[JobController] → migration.jobs.command → [JobOrchestrator]
                                                 ↓
                                      migration.extract (per entity+batch)
                                                 ↓
                                      [BatchExtractor] → staging DB
                                                 ↓
                                      migration.transform
                                                 ↓
                                      [TransformService] → staging DB (updated)
                                                 ↓
                                      migration.validate
                                                 ↓
                                      [ValidationEngine]
                                          ↓              ↓
                              migration.load      migration.errors
                                   ↓                      ↓
                           [BatchLoader]          [ErrorTracker]
                                   ↓                      ↓
                      migration.reconciliation    migration.dlq
                                   ↓
                          [Reconciliation]
                                   ↓
                      migration.progress → [WebSocket] → React UI
```
