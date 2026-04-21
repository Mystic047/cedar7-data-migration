# Cedar7 Data Migration — Copilot Instructions

This repository contains a **multi-tenant CMMS data migration tool** (on-prem → cloud) with two workspaces:

- `cedar7-migration-api/` — NestJS 10 + SWC + Fastify backend
- `cedar7-migration-ui/` — React 18 + Vite + MUI + Tailwind + DevExtreme frontend

Per-workspace guidance:
- Backend: [.github/instructions/backend.instructions.md](instructions/backend.instructions.md)
- Frontend: [.github/instructions/frontend.instructions.md](instructions/frontend.instructions.md)

## Architecture Overview

| Layer | Choice |
|-------|--------|
| Backend | NestJS 10 (SWC + Fastify) |
| Frontend | React 18 + Vite + MUI + Tailwind + DevExtreme + Iconify |
| Source DB reads | Kysely (MSSQL / Oracle / Postgres / MySQL) |
| Target DB writes | Prisma 7.7 (Postgres — driver adapters) |
| Event bus | Kafka 3.8 (KRaft mode) |
| Control/state DB | PostgreSQL 16 |
| Auth | Keycloak (OIDC) |
| Staging | S3 / MinIO |
| Observability | Winston + winston-loki, OTEL → Tempo, Prometheus, Grafana |

## Repository Layout

```
cedar7-data-migration/
├── cedar7-migration-api/   # NestJS backend
├── cedar7-migration-ui/    # React frontend
├── docker/                 # local infra configs
├── docker-compose.yml      # kafka + postgres x3 (+ optional observability)
├── implement-plan/         # sprint plan + module specs + API contract
├── SPRINT-PROGRESS.md      # running progress tracker
└── STACK-DECISION.md
```

## Universal Rules

1. **Never `new PrismaClient()` in app code.** Use `this.prisma.client.<model>`.
2. **Never store secrets in plaintext.** Passwords always pass through `CryptoService.encrypt/decrypt`.
3. **Every HTTP route lives under `/api/v1`** (prefix set in `main.ts`).
4. **Every NestJS controller must carry `@ApiTags()` + `@ApiBearerAuth()`.**
5. **Frontend uses Iconify (`@iconify/react`) only.** Never `@mui/icons-material`.
6. **All tabular data uses DevExtreme `DataGrid`.**
7. **Keep relative imports consistent.** From `src/modules/<x>/{dto,probes,inspectors}/`, common utilities are 3 levels up. Path aliases (`@common/*`, `@modules/*`, `@/*`) are prefixed with `./` in tsconfigs (TS 5.0+, `baseUrl` removed).
8. **Migration state is authoritative in Postgres** (`migration_*` tables). Kafka only carries work + progress events.

## Sprint Plan

See [implement-plan/06-implementation-order.md](../implement-plan/06-implementation-order.md) and [SPRINT-PROGRESS.md](../SPRINT-PROGRESS.md). Sprints **1–4 are complete** (scaffold, projects & connections, source discovery, mapping engine). Next up: Sprint 5 — Precheck & Dry Run.

## Verification Checklist (before proposing a change "done")

- [ ] `npx tsc --noEmit` is clean in the affected workspace
- [ ] Every new controller has `@ApiTags()` + `@ApiBearerAuth()`
- [ ] Every new DTO uses `class-validator` decorators
- [ ] No secrets crossed a wire unencrypted
- [ ] New feature is reflected in `SPRINT-PROGRESS.md` if it closes a sprint item
