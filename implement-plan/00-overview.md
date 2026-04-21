# Implementation Plan — Overview

## Project Structure

```
cedar7-data-migration/
├── STACK-DECISION.md              # Tech stack & architecture decisions
├── data-flow.md                   # Data flow documentation
├── implement-plan/                # Implementation planning docs
│   ├── 00-overview.md             # This file
│   ├── 01-backend-modules.md      # 12 backend modules breakdown
│   ├── 02-frontend-pages.md       # Admin UI pages & components
│   ├── 03-database-schema.md      # Prisma schema + staging tables
│   ├── 04-kafka-pipeline.md       # Kafka topics, consumers, producers
│   ├── 05-api-endpoints.md        # REST API design
│   ├── 06-implementation-order.md # Build sequence & dependencies
│   └── 07-cutover-runbook.md      # Cutover timeline & checklist
├── cedar7-migration-api/          # NestJS backend (SWC + Fastify)
└── cedar7-migration-ui/           # React frontend (MUI + DevExtreme)
```

## Implementation Phases

### Phase 1 — Foundation (Backend)
- NestJS project scaffold (SWC + Fastify)
- Prisma schema (7 core tables)
- Keycloak auth integration
- Kafka setup (9 topics)
- Winston + OpenTelemetry observability
- WebSocket gateway

### Phase 2 — Core Pipeline (Backend)
- Module 1: Source Discovery
- Module 2: Mapping Engine
- Module 3: Entity Dependency Resolver
- Module 4: Staging Pipeline (extract → stage → transform)
- Module 5: Validation Engine

### Phase 3 — Execution Engine (Backend)
- Module 6: Multi-tenant Transform
- Module 7: Batch Loader
- Module 8: Reconciliation
- Module 9: Error Tracker
- Module 10: Job Orchestrator (+ Prefect integration)
- Module 11: Delta Sync

### Phase 4 — Admin UI (Frontend)
- Module 12: Admin UI — 10-step wizard
- Project setup & connection test
- Source discovery & mapping designer
- Precheck, dry run, execute
- Reconciliation & signoff

### Phase 5 — Integration & Polish
- End-to-end testing
- Performance tuning (batch sizes, parallelism)
- Security review
- Documentation

---

## Build Order Rationale

Backend first because:
1. Frontend depends on API endpoints
2. Kafka pipeline must exist before UI can show progress
3. Core modules (source discovery, mapping, validation) are testable via API/CLI before UI exists

Frontend after Phase 3 because:
1. All API endpoints will be defined
2. WebSocket progress events will be flowing
3. UI can be built against real data
