# COPILOT.md — Cedar7 Migration UI

## Architecture Rules

### File Size
- Every file MUST be ≤ 100 lines

### Page Structure
```
src/pages/{PageName}/
  Page.tsx          — wiring only (imports sections + hooks)
  components/       — pure UI components (no hooks/api/services/stores)
  hooks/            — business logic hooks (no UI library imports)
  sections/         — composition components (combine components + hooks)
```

### Separation of Concerns
- **Components** MUST NOT import hooks, API calls, services, or stores
- **Hooks** MUST NOT import UI libraries (React, MUI, etc.)
- Hook output pattern: `return { viewModel, actions, status }`

### Styling
- Layout: `div` + Tailwind CSS classes (NOT MUI `Box` with `sx`)
- MUI: Only for UI primitives (`Button`, `TextField`, `Select`, `Dialog`, etc.)
- NO CSS Modules, NO styled-components, NO Box for layout
- Tailwind for spacing, flex, grid, sizing, colors, typography

### Icons
- ONLY `@iconify/react` — the `Icon` component
- NEVER use `@mui/icons-material`

### TypeScript
- `type` over `interface` (prefer type aliases)
- No `any` — strict typing everywhere
- Strict null checks enforced

### Data Grid / Charts
- DevExtreme for data grids and charts
- MUI for forms and standard UI

### State
- React Query for server state (when added)
- React context for auth/theme
- Local state for UI-only concerns
