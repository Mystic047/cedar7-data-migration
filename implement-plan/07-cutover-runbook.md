# Cutover Runbook

## Purpose
Step-by-step operational guide for migrating a customer from on-prem Cedar7 to cloud Zentrix.

---

## Pre-Cutover Checklist

### T-14 days: Planning
- [ ] Identify all entities in scope
- [ ] Confirm source DB access (read-only credentials)
- [ ] Confirm target DB access (write credentials)
- [ ] Set up migration project in tool
- [ ] Test connections
- [ ] Run source discovery
- [ ] Configure field mappings
- [ ] Run precheck — resolve all errors

### T-7 days: Dry Run in Staging
- [ ] Run dry run (100-500 row sample per entity)
- [ ] Review side-by-side diff output
- [ ] Fix any mapping issues
- [ ] Re-run dry run until clean
- [ ] Document known data quality issues in source

### T-3 days: Full Migration Rehearsal
- [ ] Run full load against staging/test target
- [ ] Monitor progress via Admin UI
- [ ] Review all errors — fix or document accepted failures
- [ ] Run reconciliation
- [ ] Compare row counts (source vs target, every entity)
- [ ] Verify sample records manually (10-20 per entity)
- [ ] Measure total migration duration → plan cutover window

### T-1 day: Freeze & Prepare
- [ ] Freeze configuration changes in source system
- [ ] Notify business users of planned downtime window
- [ ] Confirm cutover team availability
- [ ] Verify backup of target DB (pre-migration state)
- [ ] Prepare rollback plan

---

## Cutover Execution

### T-0h: Stop Source Writes
- [ ] Set source system to read-only mode (or stop application)
- [ ] Confirm no active transactions in source DB
- [ ] Take final backup of source DB
- [ ] Record final row counts per entity in source

### T+0.5h: Delta Migration
- [ ] Run delta sync job (captures all changes since last full load)
- [ ] Monitor progress — expect much faster than full load
- [ ] Review any new errors

### T+1h: Final Reconciliation
- [ ] Run reconciliation (source vs target, all entities)
- [ ] Verify: source count == target count for each entity
- [ ] Check aggregate totals (costs, quantities)
- [ ] Run sampled comparison (random 50 records per entity)
- [ ] Document any accepted mismatches

### T+2h: Business Verification
- [ ] Business user logs into cloud Zentrix
- [ ] Verify key records exist:
  - [ ] Tenants and sites
  - [ ] Users and permissions
  - [ ] Assets (spot-check 10)
  - [ ] Work orders (spot-check 10, including tasks/labor/materials)
  - [ ] Inventory items and stock balances
- [ ] Verify relationships (work order → asset → site → tenant)
- [ ] Run a test workflow in cloud (create work order, assign, complete)

### T+3h: Go / No-Go Decision
- [ ] Review reconciliation report
- [ ] Review error summary (unresolved count)
- [ ] Business user signs off in Admin UI (approve/reject)
- [ ] If **APPROVED** → proceed to go-live
- [ ] If **REJECTED** → execute rollback plan

### T+4h: Go-Live
- [ ] Switch DNS / app config to point to cloud Zentrix
- [ ] Enable writes on cloud system
- [ ] Notify business users: migration complete
- [ ] Monitor cloud system for 24h (error rates, performance)

---

## Post-Cutover

### T+1 day
- [ ] Review cloud system error logs
- [ ] Compare cloud transaction volume to historical source volume
- [ ] Address any reported data issues

### T+7 days
- [ ] Archive migration project in Admin UI
- [ ] Archive migration logs and mapping configs
- [ ] Decommission source read-only access (or keep for reference period)
- [ ] Generate final migration report (PDF)
- [ ] Retrospective: document lessons learned

---

## Rollback Plan

If cutover is rejected:

1. Stop cloud Zentrix application
2. Restore target DB from pre-migration backup
3. Re-enable source system writes
4. Notify business users: cutover postponed
5. Analyze failures, fix mapping/data issues
6. Reschedule cutover

**Important**: Rollback is only clean if no new data was created in cloud Zentrix during verification. Keep cloud system in read-only or limited-access mode during verification period.

---

## Contacts & Escalation

| Role | Responsibility |
|------|---------------|
| Migration Lead | Runs the tool, monitors progress, makes technical decisions |
| DBA | Source/target DB access, backups, performance |
| Business Owner | Verifies data, signs off, go/no-go decision |
| DevOps | DNS switch, app deployment, monitoring |
| Support Lead | User communications, issue triage post-cutover |
