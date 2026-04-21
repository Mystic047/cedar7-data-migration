---
applyTo: "cedar7-migration-ui/**"
---

# Frontend (cedar7-migration-ui) — Copilot Instructions

React 18 + TypeScript + Vite + MUI + Tailwind + DevExtreme + Iconify + Keycloak + React Query + React Router.

## Folder Conventions

```
src/
├── App.tsx, main.tsx            # AuthProvider + QueryClientProvider + MuiThemeProvider
├── api/
│   ├── client.ts                # axios instance + Keycloak bearer interceptor + extractApiError()
│   ├── types.ts                 # shared types (DbDialect, ProjectStatus, …)
│   ├── projects.ts, connections.ts
│   ├── discovery.ts, discovery.types.ts
│   ├── entities.ts
│   └── mappings.ts, mapping.types.ts
├── auth/                        # AuthProvider + keycloak-js setup
├── layouts/MainLayout.tsx       # sidebar + header + step indicator
├── pages/
│   ├── ProjectList/             # DevExtreme DataGrid of projects
│   ├── CreateProject/           # RHF + zod form
│   ├── TestConnection/          # probe + PermissionMatrix
│   ├── DiscoverSource/          # tables grid + TableDetailDrawer
│   ├── ConfigureMapping/        # entities sidebar + MappingEditor
│   ├── RunPrecheck/
│   ├── DryRun/
│   ├── ExecuteMigration/
│   ├── Reconcile/
│   ├── DeltaSyncCutover/
│   └── SignoffReport/
├── router/routes.tsx            # single source of routes
└── theme/mui-theme.ts
```

## Golden Rules

1. **Icons via Iconify only.** `import { Icon } from '@iconify/react'` then `<Icon icon="mdi:plus" />`. Never import from `@mui/icons-material`.
2. **Tables use DevExtreme `DataGrid`.** Not MUI `Table`, not `@tanstack/react-table`.
3. **Layout via Tailwind, primitives via MUI.** Tailwind classes for flex/grid/spacing; MUI components for `TextField`, `Select`, `Paper`, `Chip`, etc.
4. **API calls go through `src/api/*`.** Pages never call `axios` directly. Unwrap errors with `extractApiError()`.
5. **React Query for server state** (keys `[feature, id, …]`; default config: retry 1, refetchOnWindowFocus false, staleTime 30s).
6. **Keycloak token** is injected by the axios interceptor (`keycloak.updateToken(30)` on every request). Don't manually attach auth headers.
7. **Path alias `@/*`** maps to `./src/*` (no `baseUrl`). Always prefer `@/api/...` over deep relatives.
8. **Route pattern:** `/projects/:id/<step>` — every step page must expose a `Next: <NextStep>` button linking to the next step.

## Data-Grid Conventions

- `keyExpr` is a **string** (DevExtreme does not accept a function). If the row has no unique string field, synthesize one in the dataSource map before rendering.
- For cell custom rendering use `cellRender={({ data }: { data: RowType }) => …}`.
- Enable `<SearchPanel visible />` + `<Paging defaultPageSize={25} />` for lists with > 10 rows.
- Use DevExtreme `<Summary><TotalItem …/></Summary>` for aggregate rows when counts/totals matter.

## Form Conventions

- `react-hook-form` + `@hookform/resolvers/zod` for schema validation.
- Schemas use `z.string().optional()` fields — avoid `z.preprocess()` or coerced-number chains (they fight with `Resolver<T>` typing).
- Convert form values to the API payload with a `toPayload(values)` helper at submit time.
- Show field errors inline via MUI `TextField` `error` + `helperText`.

## Styling

- Tailwind for layout (`flex`, `gap-*`, `grid-cols-*`, `rounded-lg`, `border-gray-200`, etc.).
- Palette must be Tailwind-neutral + status tokens: `bg-green-100 text-green-700`, `bg-amber-100 text-amber-700`, `bg-red-100 text-red-700`.
- Iconify color = `className="text-blue-500"` etc. (wrapped `<Icon>` accepts className).
- Avoid inline styles; prefer Tailwind utility classes.

## Adding a Page (checklist)

1. Create `src/pages/<Name>/Page.tsx` (+ sub-components).
2. Register in `src/router/routes.tsx`.
3. Add the matching `src/api/<feature>.ts` wrapper and `*.types.ts` mirroring backend DTOs.
4. Wire a `Next: <next-step>` button to the next page.
5. `npx tsc --noEmit` — must be clean.

## Common Scripts

| Command | Purpose |
|---------|---------|
| `npm run dev` | Vite dev server (default `http://localhost:5173`) |
| `npm run build` | Production build |
| `npm run typecheck` | `tsc --noEmit` |

## Gotchas

- DevExtreme CSS must be imported in `main.tsx` (`devextreme/dist/css/dx.material.blue.light.compact.css` — already set).
- `useQuery` with `enabled: !!id` prevents a stray call when `id` is `''` (default `useParams()` placeholder).
- React Router `<Route path="/projects/:id/...">` → read via `const { id = '' } = useParams()` to narrow `string | undefined`.
