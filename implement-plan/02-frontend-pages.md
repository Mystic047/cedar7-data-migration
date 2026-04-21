# Frontend Pages — Admin UI

## Tech: React 18 + TypeScript + MUI + DevExtreme

---

## 10-Step Wizard Flow

### Page 1: Create Migration Project
**Route**: `/projects/new`

**Components**:
- Project name input
- Source environment selector (type: MSSQL/Oracle/Postgres/MySQL/CSV/API)
- Target environment selector (Cloud Postgres — pre-filled for Zentrix)
- Entity scope selector (multi-select with CMMS template preset)
- Template selection dropdown (CMMS preset auto-fills entities + suggested mapping)

**API**: `POST /api/projects`

---

### Page 2: Test Connection
**Route**: `/projects/:id/connections`

**Components**:
- Source DB connection form (host, port, database, username, password)
- Target DB connection form (same fields, pre-filled for Zentrix cloud)
- "Test Connection" button for each
- Permission matrix table — shows required vs actual permissions (read, write, create, etc.)
- Status indicators: ✓ connected, ✗ failed, ⚠ partial permissions

**API**: `POST /api/connections/test`

---

### Page 3: Discover Source
**Route**: `/projects/:id/discovery`

**Components**:
- DevExtreme DataGrid — tables found with columns: table name, row count, column count, PK detected, FK count
- Data quality score per table (% nulls, % orphan refs, migration difficulty: easy/medium/hard)
- Sample records preview (expandable row → shows first 10 rows)
- PK/FK relationship diagram (simple tree view)
- "Refresh Discovery" button

**API**: `GET /api/discovery/:projectId`, `POST /api/discovery/:projectId/scan`

---

### Page 4: Configure Mapping
**Route**: `/projects/:id/mapping`

**Components**:
- Entity tabs (one tab per entity in scope)
- Two-column mapping view: Source fields (left) → Target fields (right)
- Auto-suggest indicator (name similarity match shown as suggestion chip)
- Transform rule selector per field (none, toUTC, mapEnum, lookup, split, merge, custom)
- Lookup table editor (modal for enum/status mappings)
- Required field indicators (target fields marked as required)
- Mapping completeness progress bar (% of target fields mapped)
- "Validate Mapping" button

**API**: `GET/POST/PUT /api/mappings/:entityId`

---

### Page 5: Run Precheck
**Route**: `/projects/:id/precheck`

**Components**:
- Precheck results table: issue type, entity, field, severity (error/warning/info), description
- Fix suggestions column — actionable text (e.g., "Asset #1234 references Site #99 which doesn't exist — will be skipped")
- Filter by severity
- "Re-run Precheck" button
- Summary: X errors, Y warnings, Z info

**API**: `POST /api/precheck/:projectId`, `GET /api/precheck/:projectId/results`

---

### Page 6: Dry Run
**Route**: `/projects/:id/dry-run`

**Components**:
- Side-by-side diff view: source record (left) → transformed record (right), highlighted changes
- Sample size selector (10, 50, 100, 500 rows)
- Estimated errors count
- Estimated full run time (based on sample performance × total rows)
- Entity selector (preview per entity)
- "Start Dry Run" / "Cancel" buttons

**API**: `POST /api/jobs` (run_type: dry_run), WebSocket for progress

---

### Page 7: Execute Migration
**Route**: `/projects/:id/execute`

**Components**:
- Dependency progress tree — visual tree: Tenant ✓ → Site ✓ → Asset ⏳ → WO ⬚
- Overall progress bar (X of Y entities complete)
- Per-entity progress: entity name, batch X/Y, rows loaded, rows failed, duration
- Live error log (streaming via WebSocket, auto-scroll, filterable)
- Action buttons: Start, Pause, Resume, Cancel
- Batch-level detail (expandable: per-batch stats)

**API**: `POST /api/jobs` (run_type: full), `POST /api/jobs/:id/pause|resume|cancel`, WebSocket

---

### Page 8: Reconcile
**Route**: `/projects/:id/reconciliation`

**Components**:
- DevExtreme DataGrid — entity, source count, target count, match %, mismatch count
- Drill-down on mismatches (click row → shows mismatched records with field-level diff)
- Aggregate totals comparison (if applicable — e.g., total cost of work orders)
- Checksum status indicator
- "Run Reconciliation" button
- Export mismatch report (CSV/PDF)

**API**: `GET /api/reconciliation/:jobId`, `POST /api/reconciliation/:jobId/run`

---

### Page 9: Delta Sync / Cutover
**Route**: `/projects/:id/cutover`

**Components**:
- Cutoff timestamp picker (datetime input)
- Changed rows detected since last sync (count per entity)
- "Run Delta Sync" button
- Interactive cutover checklist (T-7d to T+4h timeline):
  - [ ] T-7d: Dry run in staging
  - [ ] T-3d: Full migration rehearsal
  - [ ] T-1d: Freeze config changes
  - [ ] T-0h: Stop source writes / enable read-only
  - [ ] T+1h: Delta migration
  - [ ] T+2h: Reconciliation
  - [ ] T+3h: Business verification
  - [ ] T+4h: Go-live on cloud
- Each checklist item: status (pending/in-progress/done), assignee, notes, timestamp

**API**: `POST /api/jobs` (run_type: delta), `GET/PUT /api/cutover/:projectId`

---

### Page 10: Signoff Report
**Route**: `/projects/:id/signoff`

**Components**:
- Migration summary card: project name, source/target, total entities, total rows, duration
- Per-entity results table: entity, source count, loaded, failed, unresolved
- Unresolved issues list (linked to error tracker)
- Audit trail table: who, when, action, detail
- Digital sign-off section:
  - Approver name (from Keycloak user)
  - Approve / Reject buttons
  - Comments textarea
  - Signature timestamp
- Download report button (PDF)
- Archive migration button (locks project, archives logs + mapping config)

**API**: `GET /api/reports/:jobId`, `POST /api/signoff/:projectId`

---

## Shared Layout Components

- **Sidebar**: Project list, navigation between 10 steps
- **Header**: Current project name, user info (Keycloak), notifications
- **Step indicator**: Horizontal stepper showing current step (1-10) with completion status
- **Toast notifications**: Success/error/warning from API responses

## Project List Page
**Route**: `/projects`

- DevExtreme DataGrid — all projects: name, source type, status, last run, created by, actions
- "New Project" button
- Filter by status (draft, in-progress, completed, archived)
