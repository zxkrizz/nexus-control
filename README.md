# Nexus Control

A local-first personal infrastructure management platform for IT engineers, homelabbers, DevOps engineers and sysadmins. One place for inventory, topology, service monitoring, resource trends, containers, documentation, automation snippets, incidents and maintenance — inspired by NetBox, Proxmox, Uptime Kuma, Portainer and Grafana.

## Features

- **Dashboard** — fleet counts, CPU/RAM history (simulated, labelled), health distribution, service availability, recent incidents, upcoming maintenance, recently modified assets.
- **Inventory** — full CRUD for servers, VMs, containers, workstations, network devices, storage and cloud assets; search, filter, sort, pagination, parent/child relations, CSV export/import, confirmation dialogs.
- **Network topology** — interactive React Flow canvas with typed nodes (router/switch/firewall/server/VM/container/storage/segment), VLAN + subnet labels, drag to rearrange, connect/disconnect, persistent layouts, node detail panel linked to inventory.
- **Service monitoring** — register HTTP services; backend scheduler performs real checks (httpx) storing timestamp, latency, status, error; uptime %; URL policy blocks loopback/private/metadata targets unless `NEXUS_TRUSTED_INTERNAL_MONITORING=true`; demo services are clearly simulated.
- **Resource monitoring** — CPU/memory/disk/network charts behind a `MetricsProvider` abstraction; simulated random-walk data today, real agent later; per-asset or fleet view.
- **Container registry** — container records with image, tag, host, ports, network, restart policy, status; filter/search; no Docker socket exposed.
- **Documentation center** — Markdown docs with categories, tags, search, syntax-highlighted code, edit with live preview, revision history and restore.
- **Automation library** — scripts (bash/powershell/python/terraform/yaml) with versions, copy-to-clipboard, search/filter; never executed automatically.
- **Incidents** — severity/status workflow (open → investigating → monitoring → resolved), timeline updates, asset association (editable on the detail page), stats incl. MTTR.
- **Maintenance** — scheduled windows with affected assets, status and notes; list and month **calendar** views; surfaced on the dashboard.
- **Breadcrumbs** on every module and detail page, global error boundary and 404 fallback; services can be enabled/disabled from the UI; assets accept multiple IP addresses.
- **Modern console UX**: dark/light theme toggle (persisted, follows system preference), command palette (Ctrl/Cmd+K) searching pages and assets, toast notifications on mutations, route-level code splitting with skeleton fallbacks, dense sticky-header tables.
- **Auth & audit (Faza 1)**: session cookie login (`admin` / `NEXUS_ADMIN_PASSWORD`, default `admin`), `X-API-Key` header for scripts (`NEXUS_API_KEY`, default `nexus-dev-key`), roles admin/editor/viewer enforced by middleware (writes need editor+), audit log of mutations at `/audit` (admin only).
- **Migrations & backup**: Alembic replaces `create_all` (legacy databases are stamped then upgraded); `python -m app.cli backup --out file.db` / `restore --in file.db`.
- **Quality gates**: backend pytest coverage ≥80% (`pytest.ini`), frontend vitest coverage ≥70% lines, Playwright e2e smoke (`npm run e2e`) covering login, asset CRUD, audit page and alerts page.
- **Alerts (Faza 2)**: threshold rules (`/alerts`, UI page with rule editor, per-rule Test and active-state links, notification log), channels webhook/email/telegram, hysteresis via `resolve_after` (N consecutive OK windows before resolve), push metrics endpoint `POST /api/ingest/metrics`; scheduler evaluates rules every tick and auto-creates/resolves incidents on breach/recovery; SLA timer on incident detail.
- **Agent (Windows + Linux)**: `agent/nexus_agent.py` — cross-platform metrics (ctypes on Windows, /proc on Linux, psutil when present), config file at `%PROGRAMDATA%\nexus-agent\config.json` / `/etc/nexus-agent/config.json`, subcommands `run`, `test`, `install` (systemd unit on Linux, Startup entry on Windows) and `uninstall`.
- **Discovery (Faza 3)**: IP-range wizard (`/discovery`) — ICMP/TCP probes in parallel, ARP table + reverse DNS names, dedupe against inventory by IP/hostname, candidate import creates assets; scan history kept.
- **Automation runs (Faza 3)**: run history per script with stdout/stderr logs, exit code, duration and trigger source; dry-run mode; cron schedules (`/automation/schedules`) evaluated by the monitoring scheduler.
- **Polish (Faza 4)**: i18n PL/EN via i18next with a no-reload switcher in the top bar; command palette searches pages, assets, docs, scripts and incidents; inventory bulk actions (set status, delete via one confirm dialog) plus per-column visibility persisted in localStorage; dismissible onboarding tour; documentation export to HTML and PDF (`GET /api/docs/{id}/export?format=html|pdf`).
- **Distribution & ops (Faza 5)**: semver 1.5.0 across backend/frontend; `/api/health` reports version, schema revision and db status, `/api/version` is public; docker compose healthcheck + restart policy; systemd unit `deploy/nexus-backend.service`; OpenAPI-generated TypeScript client (`npm run gen:api` → `src/api/schema.d.ts`) gated by a structural compatibility test against hand-written types; `CHANGELOG.md`.

## Tech stack

Frontend: React 18, TypeScript, Vite, Tailwind CSS, shadcn-style UI components, Lucide, Recharts, React Flow (`@xyflow/react`), TanStack Query, marked + highlight.js.
Backend: Python 3.11, FastAPI, SQLAlchemy 2 (SQLite), Pydantic v2, httpx.
Tests: pytest (backend), Vitest + Testing Library (frontend).

## Running locally

Backend (port 8000):

```bash
cd backend
python -m pip install -r requirements.txt
python -m uvicorn app.main:app --host 127.0.0.1 --port 8000
```

Frontend (port 5173, proxies `/api` to the backend):

```bash
cd frontend
npm install
npm run dev
```

Open http://127.0.0.1:5173. On first launch the database is created and a realistic demo environment is seeded (marked with `DEMO` badges). API docs at http://127.0.0.1:8000/docs.

## Docker

```bash
docker compose up --build
```

Frontend on http://localhost:8080, API on http://localhost:8000. SQLite data lives in the `nexus-data` volume.

## Tests

```bash
cd backend && python -m pytest        # 20 tests: models, API, CRUD, incidents, URL policy, persistence
cd frontend && npm test               # 9 tests: navigation, asset CRUD/filter, incident creation, doc editing, service toggle, calendar
```

## Configuration

Environment variables (prefix `NEXUS_`), see `.env.example`:

| Variable | Default | Meaning |
|---|---|---|
| `NEXUS_DATABASE_URL` | `sqlite:///backend/nexus_control.db` | SQLAlchemy URL |
| `NEXUS_SEED_DEMO_DATA` | `true` | Seed demo environment on empty DB |
| `NEXUS_TRUSTED_INTERNAL_MONITORING` | `false` | Allow monitoring of private/loopback/metadata URLs |
| `NEXUS_MONITOR_INTERVAL_SECONDS` | `30` | Scheduler tick for health checks + metrics |

## Known limitations

- Metrics and demo-service checks are simulated (clearly labelled); no real agent ships yet — implement `MetricsProvider` to collect real host metrics.
- No Docker API integration (registry is record-keeping only, by design).
- Single-user, no auth; SQLite only (fine for local-first use).
- Topology edges store no handle geometry; layouts persist node positions only.

## Structure

```
backend/app/{api,core,models,schemas,services,monitoring}/ + tests/
frontend/src/{components,pages,lib,test}/
docker-compose.yml
```
