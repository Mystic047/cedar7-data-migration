---
applyTo: "cedar7-migration-api/**"
---

# Backend (cedar7-migration-api) — Copilot Instructions

NestJS 10 + SWC + Fastify + Prisma 7.7 + Kafka + Kysely.

## Folder Conventions

```
src/
├── app.module.ts            # wires every feature module
├── main.ts                  # Fastify bootstrap + /api/v1 prefix + Swagger
├── common/
│   ├── crypto/              # @Global() AES-256-GCM encryptor
│   ├── config/              # ConfigModule load(): app/database/kafka/keycloak/s3/observability
│   ├── decorators/
│   ├── filters/
│   ├── guards/              # Keycloak auth guard
│   ├── interceptors/
│   ├── logger/
│   └── types/               # DbDialect, ConnectionConfig, …
├── generated/prisma/        # prisma generate output (control DB)
└── modules/
    ├── auth/
    ├── connections/         # connection probes (per-dialect)
    ├── dependency-resolver/ # graph + topo-sort + orphan detector
    ├── discovery/           # per-dialect SchemaInspector
    ├── entities/            # migration_entities CRUD + auto-order
    ├── health/
    ├── kafka/
    ├── mapping-engine/      # mappings CRUD + transforms + auto-suggest
    ├── prisma/              # PrismaService wrapper (pg driver adapter)
    ├── projects/            # migration_projects CRUD + decrypt helper
    └── websocket/           # live progress to UI
```

## Golden Rules

1. **PrismaService exposes `this.prisma.client`.** Do not create additional PrismaClient instances.
2. **All secrets pass through `CryptoService`.** `encrypt()` returns base64 `iv||tag||ct`. Decrypt only for a DB probe or discovery call — never return plaintext in a response.
3. **Per-dialect logic = dispatcher + adapter.** Both `ConnectionsModule` and `DiscoveryModule` use `Record<DbDialect, T>` keyed by `'mssql'|'oracle'|'postgres'|'mysql'`.
4. **`/api/v1` prefix.** Controllers use unqualified paths (`@Controller('projects')`).
5. **Every controller** carries `@ApiTags('<Area>')` + `@ApiBearerAuth()`; every DTO field uses `@ApiProperty()` + `class-validator`.
6. **DTO updates use `PartialType` from `@nestjs/swagger`**, NOT from `@nestjs/mapped-types`.
7. **Kysely for source reads. Prisma for target writes.** Never mix.
8. **Passwords in responses:** projects return `hasSourcePassword / hasTargetPassword` booleans. Never return `*Password` fields.
9. **Only `DRAFT` projects may be deleted.**

## TypeScript + Import Conventions

- Path aliases in `tsconfig.json`: `@common/*` → `./src/common/*`, `@modules/*` → `./src/modules/*`. No `baseUrl`.
- Relative imports from `modules/<x>/{dto,probes,inspectors}/` need **three** levels up to reach `common/`.
- `oracledb` has no types in this repo — use `declare module 'oracledb';` ambient decl and local `OracleConnection` / `OracleDb` interfaces inside each file that imports it via `require`.
- `mysql2` queries must constrain the row generic: `conn.query<(RowDataPacket & { ... })[]>(...)`.
- Prisma JSON input fields (`transformArgs`) must be cast to `Prisma.InputJsonValue | undefined` before sending to the client.

## Adding a New Feature Module (checklist)

1. Create `src/modules/<name>/`: `<name>.module.ts`, `<name>.service.ts`, `<name>.controller.ts`, plus `dto/`.
2. Wire it into `src/app.module.ts` (`imports` array).
3. Add endpoints to `implement-plan/05-api-endpoints.md` if new.
4. Run `npx tsc --noEmit` in this workspace to validate.
5. Update `SPRINT-PROGRESS.md` if it closes a sprint item.

## Common Scripts

| Command | Purpose |
|---------|---------|
| `npm run start:dev` | Nest in watch mode |
| `npm run typecheck` | `tsc --noEmit` |
| `npm run prisma:generate` | Generate control client |
| `npm run staging:generate` | Generate staging client |
| `npm run targets:generate` | Generate all target clients |
| `npx prisma migrate dev` | Apply schema changes to control DB |

## Known Pre-existing Issues (not sprint work)

- `src/common/decorators/current-user.decorator.ts` — TS2322
- `src/modules/auth/auth.module.ts` — `AuthModule` not exported by `nest-keycloak-connect`
- `src/modules/websocket/migration.gateway.ts` — missing `@types/ws`

Don't fix these as a side quest; ship them only as part of a dedicated task.
