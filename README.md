# Cedar7 Data Migration Tool

A multi-tenant CMMS data migration platform for moving on-prem data (SQL Server, Oracle, MySQL, PostgreSQL) to cloud PostgreSQL targets.

## Architecture

| Layer | Technology |
|-------|-----------|
| Backend | NestJS 10 · SWC · Fastify |
| Frontend | React 18 · Vite · MUI · Tailwind · DevExtreme |
| Source DB reads | Kysely (MSSQL / Oracle / Postgres / MySQL) |
| Target DB writes | Prisma 7.7 (Postgres · driver adapters) |
| Event bus | Kafka 3.8 (KRaft, no ZooKeeper) |
| Control/state DB | PostgreSQL 16 |
| Auth | Keycloak (OIDC) |
| File staging | S3 / MinIO |
| Observability | Winston + Loki · OpenTelemetry → Tempo · Prometheus · Grafana |

---

## Prerequisites

| Tool | Minimum version |
|------|----------------|
| Node.js | 20 LTS |
| npm | 10+ |
| Docker & Docker Compose | v2 |
| Git | any recent |

> **Keycloak** — you need a running Keycloak instance with a realm and client configured (see [Keycloak setup](#keycloak-setup) below). You can run it separately or add it to your Docker stack.

---

## 1 · Clone the repository

```bash
git clone https://github.com/Mystic047/cedar7-data-migration.git
cd cedar7-data-migration
```

---

## 2 · Start local infrastructure

The `docker-compose.yml` at the repo root spins up:

- **Kafka** (KRaft, port `9092`) + Kafka UI (`http://localhost:8085`)
- **postgres-control** (port `5432`) — migration tool's own tables
- **postgres-target** (port `5433`) — 12 target domain databases
- **postgres-staging** (port `5434`) — 12 staging databases

```bash
# Core services only
docker compose up -d

# Core + observability stack (Loki, Tempo, Prometheus, Grafana)
docker compose --profile observability up -d
```

Wait until all containers are healthy before continuing:

```bash
docker compose ps
```

---

## 3 · Backend setup (`cedar7-migration-api`)

### 3a · Install dependencies

```bash
cd cedar7-migration-api
npm install
```

### 3b · Configure environment

```bash
cp .env.example .env
```

Edit `.env` and fill in your values. Key variables:

| Variable | Description |
|----------|-------------|
| `DATABASE_URL` | Control-plane Postgres (`localhost:5432`) |
| `TARGET_*_DATABASE_URL` | One per target domain (`localhost:5433`) |
| `STAGING_*_DATABASE_URL` | One per staging domain (`localhost:5434`) |
| `KAFKA_BROKERS` | `localhost:9092` for local Docker |
| `KEYCLOAK_URL` | Your Keycloak base URL |
| `KEYCLOAK_REALM` | Realm name (e.g. `cedar7`) |
| `KEYCLOAK_CLIENT_ID` | Client ID (e.g. `migration-api`) |
| `KEYCLOAK_CLIENT_SECRET` | Client secret from Keycloak |
| `AWS_*` / `S3_BUCKET` | S3 / MinIO credentials for file staging |
| `OBSERVABILITY_ENABLED` | `false` to skip Loki/OTEL/Prometheus locally |

### 3c · Run Prisma migrations (control DB)

```bash
npm run prisma:migrate
```

### 3d · Generate Prisma clients

```bash
# Control DB client
npm run prisma:generate

# All target domain clients
npm run targets:generate

# Staging domain client
npm run staging:generate
```

### 3e · Start the API

```bash
npm run start:dev
```

The API will be available at `http://localhost:3000/api/v1`.  
Swagger UI: `http://localhost:3000/api/v1/docs`

---

## 4 · Frontend setup (`cedar7-migration-ui`)

### 4a · Install dependencies

```bash
cd ../cedar7-migration-ui
npm install
```

### 4b · Configure environment

```bash
cp .env.example .env
```

Edit `.env`:

| Variable | Value |
|----------|-------|
| `VITE_KEYCLOAK_URL` | Your Keycloak base URL (e.g. `http://localhost:8080`) |
| `VITE_KEYCLOAK_REALM` | Realm name (e.g. `cedar7`) |
| `VITE_KEYCLOAK_CLIENTID` | Frontend client ID (e.g. `migration-ui`) |
| `VITE_API_BASE_URL` | `http://localhost:3000/api` |

### 4c · Start the dev server

```bash
npm run dev
```

The UI will be available at `http://localhost:5173`.

---

## 5 · Keycloak setup

If you don't have Keycloak running yet:

1. Start Keycloak (Docker example):
   ```bash
   docker run -d -p 8080:8080 \
     -e KC_BOOTSTRAP_ADMIN_USERNAME=admin \
     -e KC_BOOTSTRAP_ADMIN_PASSWORD=admin \
     quay.io/keycloak/keycloak:25.0.0 start-dev
   ```

2. Open `http://localhost:8080/admin`, log in as `admin/admin`.

3. Create a **realm** named `cedar7`.

4. Create two **clients**:
   - `migration-api` — Client Authentication ON, copy the secret into `KEYCLOAK_CLIENT_SECRET`.
   - `migration-ui` — Public client, Valid Redirect URI: `http://localhost:5173/*`, Web Origins: `http://localhost:5173`.

5. Create a test **user** in the realm and set a password.

---

## 6 · Verify everything is running

| Service | URL |
|---------|-----|
| Backend API | http://localhost:3000/api/v1 |
| Swagger UI | http://localhost:3000/api/v1/docs |
| Frontend | http://localhost:5173 |
| Kafka UI | http://localhost:8085 |
| Keycloak Admin | http://localhost:8080/admin |
| Grafana *(observability)* | http://localhost:3001 |

---

## Useful commands

### Backend

```bash
npm run start:dev          # Start in watch mode
npm run typecheck          # TypeScript check (tsc --noEmit)
npm run prisma:studio      # Open Prisma Studio (control DB)
npm run prisma:migrate     # Apply schema changes to control DB
npm run targets:generate   # Regenerate all target Prisma clients
npm run staging:generate   # Regenerate staging Prisma client
```

### Frontend

```bash
npm run dev                # Vite dev server
npm run build              # Production build
npm run typecheck          # TypeScript check (tsc --noEmit)
```

### Infrastructure

```bash
docker compose up -d                              # Start core infra
docker compose --profile observability up -d      # Start with observability
docker compose down                               # Stop (keep volumes)
docker compose down -v                            # Stop + delete all data
docker compose logs -f kafka                      # Tail Kafka logs
```

---

## Project structure

```
cedar7-data-migration/
├── cedar7-migration-api/      # NestJS backend
│   ├── prisma/                # Control DB schema & migrations
│   ├── prisma-staging/        # Staging DB schema
│   ├── prisma-targets/        # Target domain schemas (12 modules)
│   └── src/
│       ├── common/            # Crypto, config, guards, filters, logger
│       └── modules/           # Feature modules (projects, discovery, mapping-engine, …)
├── cedar7-migration-ui/       # React frontend
│   └── src/
│       ├── api/               # Axios wrappers per feature
│       ├── pages/             # One folder per migration step
│       └── router/            # React Router config
├── docker/                    # DB init SQL + observability config files
├── docker-compose.yml
└── implement-plan/            # Sprint specs & API contract docs
```

---

## Sprint status

Sprints 1–4 are complete (scaffold, projects & connections, source discovery, mapping engine).  
Sprint 5 (Precheck & Dry Run) is next — see [SPRINT-PROGRESS.md](SPRINT-PROGRESS.md) for details.
