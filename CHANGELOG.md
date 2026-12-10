# Changelog

## 1.5.0
- Faza 5: enriched `/api/health` (version, schema revision, db status), `/api/version`, semver alignment, docker compose healthcheck + restart policy, systemd unit `deploy/nexus-backend.service`, OpenAPI-generated TypeScript client (`npm run gen:api`) with compatibility gate.

## 1.4.0
- Faza 4: i18n PL/EN with no-reload switcher; palette global search (docs/scripts/incidents); inventory bulk actions and column picker; onboarding tour; documentation export HTML/PDF.

## 1.3.0
- Faza 3: discovery wizard (ICMP/TCP/ARP/rDNS, dedupe, import); script run history with logs, dry-run and cron schedules.

## 1.2.0
- Faza 2: alert rules with webhook/email/telegram channels, hysteresis, auto-incident create/resolve; metrics ingest endpoint and cross-platform agent with install/uninstall.

## 1.1.0
- Faza 1: session + API-key auth, roles, audit log, Alembic migrations, backup/restore CLI, coverage gates, Playwright e2e.

## 1.0.0
- Initial platform: inventory, topology, monitoring, resources, containers, docs, automation, incidents, maintenance; AWS-style console; dark mode; command palette.
