# Local Infra — Cedar7 Data Migration

## Stack (core)

| Service             | Port  | Purpose                                             |
| ------------------- | ----- | --------------------------------------------------- |
| `kafka`             | 9092  | KRaft-mode broker (no ZooKeeper)                    |
| `kafka-ui`          | 8085  | Provectus Kafka UI → http://localhost:8085          |
| `postgres-control`  | 5432  | Migration tool's own control DB (`cedar7_migration`) |
| `postgres-target`   | 5433  | 12 mirrored DBs — `target_<service>`                |
| `postgres-staging`  | 5434  | 12 staging DBs — `staging_<service>`                |

## Stack (observability — opt-in via profile)

| Service      | Port | Purpose                                         |
| ------------ | ---- | ----------------------------------------------- |
| `loki`       | 3100 | Log aggregation                                  |
| `tempo`      | 4318 | OTLP traces (HTTP); 4317 gRPC; 3200 query       |
| `prometheus` | 9090 | Metrics scraper                                  |
| `grafana`    | 3001 | UI (admin/admin) → http://localhost:3001        |

## Commands

```bash
# Core only (fast dev loop)
docker compose up -d

# Core + observability
docker compose --profile observability up -d

# Tear down + wipe volumes
docker compose --profile observability down -v
```

To toggle observability in the app, set `OBSERVABILITY_ENABLED=true` in
`cedar7-migration-api/.env` and restart the API. When `false` the app skips
Loki, OTLP traces and Prometheus endpoints — console logging still works.

## Target DBs layout (one per zentrix-api microservice)

```
postgres-target:5433
├── target_zentrix         ←  apps/zentrix
├── target_organization    ←  apps/organization
├── target_wo              ←  apps/cedar7-wo
├── target_inventory       ←  apps/cedar7-inventory
├── target_inspection      ←  apps/cedar7-inspection
├── target_pm_sched        ←  apps/cedar7-pm-sched
├── target_mastertable     ←  apps/data-libraly
├── target_notification    ←  apps/notification
├── target_dashboard       ←  apps/dashboard
├── target_vendors         ←  apps/vendors
├── target_spo             ←  apps/spo
└── target_self_audit      ←  apps/self-audit
```

`postgres-staging:5434` has the same 12 databases prefixed `staging_`.

Each target's Prisma schema + config lives at:
```
cedar7-migration-api/prisma-targets/<service>/schema.prisma
cedar7-migration-api/prisma-targets/<service>/prisma.config.ts
```

Targets live OUTSIDE `prisma/` so the Prisma VS Code extension doesn't try to
merge all 12 schemas into one multi-file schema.

## Creating target schemas

After `docker compose up -d`:

```bash
cd cedar7-migration-api
npm run targets:push      # runs prisma db push against all 12 target DBs
```

To regenerate Prisma clients for each target:
```bash
npm run targets:generate
```
