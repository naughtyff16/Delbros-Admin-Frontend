# Delbros Leasing — Staff web app

Internal staff application (gate, allocation, rescue, repair, billing, credit, procurement, compliance, reports, admin).

Standalone project (split from the former `frontend` monorepo on 25-Oct-2026). It has its own copy of the shared code, so it builds, runs and deploys on its own:

| Folder | What it is |
|---|---|
| `src/` (except `src/lib`) | The staff app screens, routing and app shell |
| `src/lib/ui` | Shared screen components (forms, tables, calendar, print preview…) and the theme |
| `src/lib/shared` | Types, formats, settings, business calculations, change log |
| `src/lib/api-client` | In-browser mock API and sample data (stored in the browser's local storage) |
| `.env.example` | Template for `.env` (git-ignored): staff API URL (`VITE_API_BASE_URL`), cookie mode (`VITE_API_CREDENTIALS`), dev proxy target (`API_TARGET`, default http://localhost:4100), ports, source maps. `VITE_*` values are public — never put secrets here; the session cookie is httpOnly and configured on Admin-Backend |
| `public/app-config.json` | Runtime settings (portal / staff links, `showDemoLogins`, `showChangeLog`, optional `apiBaseUrl` that overrides `.env` without a rebuild) — editable after deploy |

The `src/lib` folders are also present in the portal project. A fix to shared code must be made in both projects.

## Commands

| Command | What it does |
|---|---|
| `npm install` | Install libraries (first time) |
| `npm run dev` | Start on http://localhost:5173 |
| `npm run typecheck` | TypeScript check |
| `npm test` | Unit tests (business calculations) |
| `npm run build` | Production build to `dist/` + no-CDN check |
| `npm run package:aws` | Checks, build and `../deploy/delbros-staff-web-<version>.zip` |
| `npm run changelog:md` | Regenerate `CHANGELOG.md` from `src/lib/shared/changelog.ts` |
