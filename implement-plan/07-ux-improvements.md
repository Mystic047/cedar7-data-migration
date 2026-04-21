# Sprint 11 — UX Improvements & Usability Plan

Scope: make the tool actually pleasant to operate day-to-day. Today the
happy-path works (jobs reach COMPLETED) but operators are flying blind when
things break and have no control over execution order.

This is a **plan only**. No code in this sprint file — each section lists the
concrete acceptance criteria and the files that will change.

---

## 1. Current pain points (observed during live testing)

| # | Pain point | Where it hurts | Priority |
|---|-----------|----------------|----------|
| P1 | FK constraint errors surface as raw Postgres text in server logs; UI just shows "Failed: 58462" | `ExecuteMigration` page + `TargetWriterService` | 🔴 High |
| P2 | Dry-run warnings are generated (`Required target "x" is null`, transform casts) but the UI only shows a count — no drill-down to the actual warnings | `DryRun` page | 🔴 High |
| P3 | Entity execution order is opaque — user can't see or change it before clicking Launch | `ExecuteMigration` + `ConfigureMapping` pages | 🔴 High |
| P4 | `Launch job` button is single-click — no confirmation, no preview of what's about to run | `ExecuteMigration` page | 🟠 Medium |
| P5 | No per-entity progress visibility during a job — the progress bar is aggregate | `ExecuteMigration` page | 🟠 Medium |
| P6 | Per-row errors are captured in `MigrationError` but there's no way to inspect them from the UI after a job ends | New `JobErrors` drawer/page | 🟠 Medium |
| P7 | No way to retry only the failed rows or failed entities of a job | Orchestrator + UI | 🟡 Low |
| P8 | No pre-flight check that parent tables have finite data (e.g. `eq.pu_no` points to `pu_no` values that will exist after load) | `RunPrecheck` page | 🟡 Low |
| P9 | Kafka topics receive PROGRESS events but browser-side WS subscription is not visible to the user (no "live" indicator) | `WebsocketModule` + UI | 🟡 Low |

---

## 2. Industry-standard features (benchmark survey)

Reference tools reviewed: **AWS DMS**, **Azure Data Factory / Data Migration Assistant**, **Striim**, **Fivetran**, **Airbyte**, **Matillion**.

Common features that ship in those tools and that we're missing:

| Feature | DMS | ADF | Airbyte | Fivetran | Us |
|---------|:---:|:---:|:-------:|:--------:|:--:|
| Pre-launch "migration plan" summary modal | ✅ | ✅ | ✅ | ✅ | ❌ |
| Drag-to-reorder entity execution list | ❌ | ✅ | ❌ | ❌ | ❌ |
| Auto-computed dependency order w/ override | ✅ | ✅ | partial | ✅ | partial (auto only) |
| Per-entity live progress (rows read / rows loaded / elapsed) | ✅ | ✅ | ✅ | ✅ | ❌ (aggregate only) |
| Inline error panel w/ row-level drill-down | ✅ | ✅ | ✅ | ✅ | backend-only |
| "Retry failed rows only" action | ✅ | partial | ❌ | ❌ | ❌ |
| Dry-run preview with before/after row diff | ❌ | partial | ❌ | ❌ | ✅ (partial) |
| FK constraint handling mode selector (defer / enforce / ignore) | ✅ | ✅ | ❌ | ❌ | hard-coded (defer) |
| Batch size per entity override | ✅ | ✅ | ❌ | ❌ | global only |
| Schedule / cron for repeat runs | ✅ | ✅ | ✅ | ✅ | ❌ (out of scope for v1) |
| Email / webhook on completion/failure | ✅ | ✅ | ✅ | ✅ | ❌ (out of scope) |
| Data-volume estimate before launch | ✅ | ✅ | partial | ❌ | ❌ |

Items we will adopt for this sprint are marked in §3 below.

---

## 3. Feature plan (ordered by implementation value)

### F1 — Job error drill-down (addresses P1, P6)

**Goal:** when a job fails, the operator can click the job row and see a
table of individual errors with source key, error code, message, and the
offending raw payload.

- Backend
  - New endpoint `GET /api/v1/execution/:jobId/errors` returning
    `MigrationError` rows joined to batch + entity name, paged (default 50).
  - DTO: `JobErrorListItem { id, entityName, batchNo, sourceKey, errorCode, errorMessage, rawPayload }`.
  - Also add a `GET /api/v1/execution/:jobId/summary` → groups errors by
    `errorCode` + entity so the UI can render a bar chart.
- Frontend
  - New component `JobErrorsDrawer.tsx` (DevExtreme DataGrid, searchable, filterable by entity/errorCode).
  - `ExecuteMigrationPage` → each `JobRow` gets an "Inspect errors" button when `totals.failed > 0`.
  - Cell renderer for `rawPayload` opens a JSON viewer dialog.
- Files: `execution.controller.ts`, `execution.service.ts`, `cedar7-migration-ui/src/api/execution.ts`, `cedar7-migration-ui/src/pages/ExecuteMigration/JobErrorsDrawer.tsx`.

**Acceptance:** FK failure in `eq` → user clicks job → sees 58462 error rows, filters by errorCode=`FK_MISSING_REFERENCE`, clicks one to see the full source row.

---

### F2 — Pre-launch confirmation modal (addresses P3, P4)

**Goal:** clicking "Launch job" opens a modal that shows:
1. Run type (FULL / DELTA / DRY_RUN) — editable.
2. Ordered list of entities to execute with source → target, row count, batch size.
3. **Drag-and-drop handle** on each row to reorder (persists back to `sequenceNo` via a new endpoint).
4. "Reset to auto order" button (re-runs the existing `computeAutoOrder`).
5. Warnings section: any entity with `mappings.length === 0`, any entity disabled, any detected dependency cycle.
6. Estimated total rows + estimated batches.
7. "Confirm & launch" vs "Cancel".

- Backend
  - New endpoint `PUT /api/v1/projects/:id/entities/reorder` body `{ order: string[] }` (array of entity ids).
  - New endpoint `GET /api/v1/execution/:projectId/plan` returning
    `{ entities: [{ id, name, source, target, estimatedRows, enabled, mappingCount }], warnings: string[], cycles: string[][] }`.
    Uses cached row counts from Discovery if available, falls back to a quick `COUNT(*)`.
- Frontend
  - `LaunchJobDialog.tsx` mounted from `ExecuteMigrationPage`.
  - `@dnd-kit/core` for drag-and-drop (already in deps? — confirm; otherwise add).
  - Commit reorder mutation before firing `startJob`.
- Files: `entities.controller.ts`, `entities.service.ts` (reorder), `execution.service.ts` (plan), `LaunchJobDialog.tsx`.

**Acceptance:** User clicks Launch → modal shows `Pu → Eq → Wo` order → drags `Pu` above `Eq` → confirms → job runs in that order.

---

### F3 — Per-entity live progress (addresses P5)

**Goal:** the Jobs list shows not just an overall progress bar but a
per-entity breakdown that updates in real time.

- Backend
  - `MigrationGateway` already emits `job:progress` with
    `{ jobId, entityId, entityName, batchNo, totalBatches, phase, success, failed }`. Confirm all fields present.
  - Add rollup cache in the `JobOrchestratorService`:
    per-entity `{ rowsRead, rowsLoaded, rowsFailed, phase, elapsedMs }`.
    Flush into an `entityProgress` JSON column on `MigrationJob` at each batch
    commit so it survives API restarts.
- Frontend
  - `JobRow` expands to show an `EntityProgressGrid` (DevExtreme) with
    columns: Entity · Phase (badge) · Read · Loaded · Failed · ETA.
  - `useJobProgressStream(jobId)` custom hook subscribes to the ws channel
    and merges events into local state; falls back to the 5 s polling if
    the socket drops.
- Files: `migration-gateway.ts`, `job-orchestrator.service.ts`, `prisma/schema.prisma` (add `entityProgress Json?`), `useJobProgressStream.ts`, `EntityProgressGrid.tsx`.

**Acceptance:** launch a FULL job → expand the job → watch each entity tick up `Read` and `Loaded` counts in real time.

---

### F4 — Dry-run warning drill-down (addresses P2)

**Goal:** the Dry Run page shows the actual warning messages per row, not just an aggregate count.

- Backend
  - `DryRunService.run()` already returns `rows[*].warnings: string[]` (see [dry-run.service.ts](cedar7-migration-api/src/modules/dry-run/dry-run.service.ts#L59)).
    Extend the response summary with `warningCategories: Record<string, number>` (e.g. `"Required target null": 42`, `"Type cast failed": 3`).
- Frontend
  - Dry Run page replaces the single "Warnings: N" stat with a collapsible
    "Warnings by category" card.
  - Clicking a category filters the sample-row preview grid to only rows carrying that warning.
- Files: `dry-run.service.ts`, `DryRun/Page.tsx` + new `DryRunWarningsPanel.tsx`.

**Acceptance:** run a dry run with a required mapping that's null in source → see "Required target null (N)" category → click to see which source keys triggered it.

---

### F5 — Entity ordering UI in Configure Mapping (addresses P3)

**Goal:** standalone entity reorder page (not hidden inside a launch modal).

- Frontend
  - `ConfigureMapping/EntityOrderPanel.tsx` above the current entity sidebar.
  - Drag-reorder rows; commits via `PUT /entities/reorder` from F2.
  - "Auto-order from FKs" button calls the existing `computeAutoOrder` endpoint.
  - Shows a graph chip when cycles are detected (`Icon mdi:alert-circle`).

**Acceptance:** user can reorder entities from the Configure Mapping page *before* ever reaching Execute.

---

### F6 — FK-handling mode selector (addresses P1 root cause)

**Goal:** expose the current hard-coded `SET session_replication_role='replica'`
as a per-project setting so cautious operators can enforce FKs and fail fast
instead of silently deferring.

- Control-plane schema
  - Add `MigrationProject.fkHandlingMode: enum('DEFER','ENFORCE','SKIP_ORPHANS')` (default `DEFER`).
- Backend
  - `TargetWriterService.loadPostgres` reads the mode from `LoadOptions.fkMode` passed by the orchestrator, which in turn reads it from the project.
  - `ENFORCE`: no `session_replication_role` change — FK failures surface per row.
  - `SKIP_ORPHANS`: enforce FKs but on failure, discard rows pointing at missing parents and record them as `FK_MISSING_REFERENCE` errors instead of failing the batch.
- Frontend
  - Setting lives on `EditProject` page under an "Advanced" section.

**Acceptance:** operator can choose "Enforce" and see which rows truly had FK violations, without them silently slipping through.

---

### F7 — Per-entity batch-size override (new)

**Goal:** big narrow tables (`Eq`, 58k rows × 25 cols) can stay at 5000, but
wide tables (100+ cols, blob columns) need to drop to 500 or even 100 to
avoid parameter-count blow-ups *and* memory spikes.

- Schema: `MigrationEntity.batchSizeOverride Int?`.
- Orchestrator: `this.batchSize = entity.batchSizeOverride ?? this.defaultBatchSize`.
- UI: small field next to each entity in the mapping sidebar (`Batch size: [default]`).

---

### F8 — Data-volume estimate (new, nice-to-have)

- On reaching the Execute step for the first time, run a quick
  `SELECT COUNT(*)` per enabled entity (cached for 10 min) and display a
  summary: `12 entities · 2.4 M rows · ~480 batches · est. 8 min`.
- Uses existing `SourceReader.countRows`.

---

## 4. Suggested sprint order

1. **F1 Job error drill-down** — biggest debugging payoff.
2. **F4 Dry-run warning drill-down** — same UX pattern, reusable components.
3. **F2 Pre-launch confirmation modal** — requires reorder endpoint.
4. **F5 Entity ordering UI** — reuses F2 endpoints.
5. **F3 Per-entity live progress** — requires backend rollup + schema bump.
6. **F6 FK-handling mode** — small but changes runtime behaviour; ship after the observability items so operators can *see* what enforce mode catches.
7. **F7 Per-entity batch size** — tiny change, piggybacks on F6.
8. **F8 Volume estimate** — polish.

Each feature has its own acceptance criteria above. Ship them one at a time;
do not merge them into a single mega-PR.

---

## 5. Non-goals for this sprint

- Scheduling / cron runs (plan sprint 12+).
- Email / webhook alerts.
- Multi-target (non-Postgres) writers — still Postgres only.
- Attachment / binary-column migration.
- AI-assisted mapping suggestions.

---

## 6. Verification checklist per feature

- [ ] `npx tsc --noEmit` clean in both workspaces.
- [ ] New controllers carry `@ApiTags()` + `@ApiBearerAuth()` (backend golden rule §5).
- [ ] New DTOs use `class-validator` + `@ApiProperty()`.
- [ ] New UI pages register in `src/router/routes.tsx` and wire a `Next:` button.
- [ ] No `axios` calls outside `src/api/*`.
- [ ] Tables use DevExtreme `DataGrid` (frontend golden rule §2).
- [ ] Icons via `@iconify/react` only (frontend golden rule §1).
- [ ] `SPRINT-PROGRESS.md` updated when each feature lands.

---

## 7. Additional findings (2026-04-20 real-user pass)

A second pass, reading every step page + `client.ts` + filters, surfaced these
gaps beyond F1–F8. Each is a **candidate** — not yet scheduled. Grouped by area.

### 7.1 Authoring (Create Project → Configure Mapping)

| ID | Pain point | Severity | Type |
|----|-----------|----------|------|
| A1 | Mapping validation is gated behind a button (`validateQ.enabled: false`) — invalid mappings can reach Precheck silently | 🔴 High | Bug |
| A2 | MappingEditor has no search/filter for source or target columns — unusable on 100+ col tables | 🟠 Med | Feature |
| A3 | No bulk mapping actions (copy mappings across entities, bulk delete, bulk transform) | 🟠 Med | Feature |
| A4 | `TestConnection` PermissionMatrix shows red/green but no remediation text (e.g. `GRANT SELECT ON …`) | 🟠 Med | Polish |
| A5 | Connection form field help text sparse — no hint for host format, port defaults, TLS options | 🟡 Low | Polish |
| A6 | Required-target columns not visually distinct (asterisk / color) in mapping form | 🟡 Low | Polish |
| A7 | No project clone / template so mappings from a prior project can be reused | 🟡 Low | Feature |
| A8 | No undo on mapping delete — deleting 20 mappings is 20 irreversible clicks | 🟡 Low | Feature |

### 7.2 Execution (Launch → Monitor)

| ID | Pain point | Severity | Type |
|----|-----------|----------|------|
| E1 | **Step-gating not enforced.** User can deep-link to `/reconcile` before any job exists; page breaks rather than redirecting | 🔴 High | Bug |
| E2 | Project status transitions are silent — moving DRAFT → ACTIVE doesn't snapshot mappings or warn | 🔴 High | Bug |
| E3 | WebSocket connection status is invisible; silent fallback to 5 s polling with no "live/stale" indicator | 🔴 High | Feature |
| E4 | Pause / Resume / Cancel are single-click; a Pause mid-commit is possible with no warning | 🟠 Med | Polish |
| E5 | No ETA / elapsed timer during execution — only % progress | 🟠 Med | Feature |
| E6 | No job logs / transcript export after a run (debug requires DB poking) | 🟠 Med | Feature |

### 7.3 Observability (Precheck → Dry Run → Reconcile → Signoff)

| ID | Pain point | Severity | Type |
|----|-----------|----------|------|
| O1 | Reconcile shows per-entity row-count delta but no drill-down to which rows/keys are missing | 🔴 High | Feature |
| O2 | SignoffReport approval has no audit trail — if approved in error, no way to revoke or see who/when | 🔴 High | Feature / security |
| O3 | Dry-run warnings don't point at the offending mapping — user reads "Required target null" and has to guess | 🟠 Med | Polish |
| O4 | Precheck has no cross-entity FK coverage check (does every `eq.pu_no` have a matching `pu.pu_no` in source?) | 🟡 Low | Feature (already listed as P8 but belongs here) |

### 7.4 Platform (Auth, API client, Layout)

| ID | Pain point | Severity | Type |
|----|-----------|----------|------|
| X1 | Keycloak token-refresh failure is silent — user sees a raw 401 and a forced re-login, losing form state | 🟠 Med | Polish |
| X2 | No session expiry warning — long dry-run or discovery can outlive the token with no grace prompt | 🟡 Low | Feature |
| X3 | Axios timeout hard-coded (30 s) — slow source databases legitimately exceed this | 🟡 Low | Feature |
| X4 | `extractApiError()` returns a string but backend may return structured `{code, detail, hint}` — UI throws away the detail | 🟠 Med | Bug |
| X5 | No global toast / snackbar system — each page reinvents error surfaces | 🟠 Med | Polish |
| X6 | Step indicator in `MainLayout` doesn't show completion state — user can't tell which steps are done vs pending | 🟠 Med | Polish |
| X7 | Theme toggle state not persisted (resets on reload) | 🟡 Low | Bug |
| X8 | No keyboard shortcuts for frequent actions (Run Precheck, Launch Job, Save Mapping) | 🟡 Low | Polish |
| X9 | No i18n scaffolding — all strings inline (deferred, but worth noting before strings multiply) | 🟡 Low | Feature |

---

## 8. Recommended first wave (what to ship before anything else)

The existing §4 order (F1 → F8) is still correct for the **big features**.
What §7 adds is a short list of cheap-but-high-impact fixes that should go
**in parallel / ahead of F1** because they make every other feature safer:

1. **E1 — route-level step gating.** One-line guard in `router/routes.tsx` that
   redirects to the first incomplete step if the user deep-links past it.
   Prevents a whole class of "broken page on load" bug reports.
2. **X4 + X5 — structured error + global toast.** Upgrade `extractApiError()`
   to return `{ code, message, hint }` and mount a single `<Snackbar>` provider.
   Every subsequent feature (F1, F4, F6) benefits automatically.
3. **A1 — auto-run mapping validation.** Flip `validateQ.enabled` to `true`
   (debounced) so invalid mappings show red before the user clicks Precheck.
4. **X6 — step indicator completion state.** Colour the `MainLayout` step
   indicator by project status (done / current / blocked). No new data needed;
   it's a pure render change.
5. **E3 — WS live indicator.** Small badge in the header (`🟢 Live` / `🟡 Polling`
   / `🔴 Disconnected`). Uses the socket state we already have.

These 5 items are each < 1 day. Shipping them first means F1–F8 land on a
codebase where errors are already structured, routes are already gated, and
operators already trust the "live" indicator.

---

## 9. Revised sprint queue (supersedes §4)

| Wave | Items | Rationale |
|------|-------|-----------|
| **0 — foundations** | E1, X4, X5, A1, X6, E3 | Cheap, unblocks the rest |
| **1 — observability** | F1 (job errors), F4 (dry-run warnings), O1 (reconcile drill-down), O3 (dry-run remediation) | Users can *see* what broke |
| **2 — control** | F2 (launch modal + reorder), F5 (entity ordering page), E4 (confirm on pause/cancel), E5 (ETA) | Users can *steer* what runs |
| **3 — live progress** | F3 (per-entity progress), E6 (job log export) | Users can *trust* what's running |
| **4 — safety knobs** | F6 (FK mode), F7 (batch-size override), A4 (permission remediation), X1 (token refresh toast) | Graduated-trust features |
| **5 — polish** | F8 (volume estimate), A2 / A3 (search + bulk mapping), A7 (project clone), O2 (signoff audit), X2/X3/X7/X8/X9 | Nice-to-haves |

Ship waves in order; inside a wave, items can go in parallel if owned by
different people.
