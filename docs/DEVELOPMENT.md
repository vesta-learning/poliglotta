# Development & Contributing Guide

This guide covers running Poliglotta locally, contributing lessons or translations, using all automation scripts, working with the API, and deploying updates.

## Prerequisites

- **Node.js 22+** (required for built-in `node:sqlite` in `tracker.mjs`)
- **Python 3.12+** (used by `scripts/curriculum.py` and i18n checks)

## Quick Start

```bash
git clone https://github.com/vesta-learning/poliglotta.git
cd poliglotta
npm ci
```

| Command | What it opens |
|---|---|
| `./0_admin.sh` | Local Admin & Teacher Review Console (`LOCAL_AUTO_LOGIN=1` direct access) → `http://127.0.0.1:8791/` |
| `./1_preview.sh` | Full learner preview (180 English A1–C2 topics, German A1–C2 preview, `/downloads/`) → `http://127.0.0.1:4173/` |

Set up a persistent local admin password + TOTP secret when testing authenticated login:

```bash
ADMIN_EMAIL=admin@example.org ./0_admin.sh
# Save the printed password, TOTP secret, and otpauth:// URI in your password manager.
# Optional env vars: PORT=8792 (if 8791 is busy), ADMIN_RESET=1 (rotate credentials).
```

## Scripts & Verification Reference

| Command | Purpose |
|---|---|
| `npm run verify` | Full CI gate: builds studio + `/downloads/`, validates content, typechecks all workspaces, runs Python i18n checks/tests, Vitest suite, `audit:public`, and CSS token parity |
| `npm run studio` | Rebuilds `dist/` (`index.html`, `/en/a1`–`c2`, `/de/`, `/downloads/`) via `scripts/curriculum.py --preview` |
| `npm run preview:studio` | Rebuilds studio and serves `dist/` locally on `127.0.0.1:4173` |
| `npm run validate` | Runs content validator CLI on `content/` |
| `npm run typecheck` | Runs `tsc` across all packages, `scripts/`, `apps/admin/`, and `astro check` on `apps/site/` |
| `npm test` / `npm run test:watch` | Runs Vitest across all 41 test suites |
| `npm run tracker:sync` | Rebuilds `docs/tracker.sqlite` and `docs/SCORECARD.md` (lessons, records, 2,700 item-translation rows, frameworks) |
| `npm run tracker:status` | Prints current translation coverage and open roadmap tasks |
| `npm run tracker:missing -- --locale es` | Lists missing or stale lesson translations for a specific ISO 639-1 locale |
| `npm run export:datasets` | Regenerates `dist/downloads/` (`poliglotta-all.json`, `poliglotta-all.sqlite`, per-level JSONs, schema flip-card guide) atomically |
| `npm run release:sync-tags -- --dry-run` | Previews `semantic-release` tag alignment after a history rewrite (add `--apply --push` to execute) |
| `npm run screenshots -- --out <dir>` | Captures headless Chromium desktop (light/dark) and mobile screenshots |
| `npm run audit:public` | Scans all tracked files for local paths, emails, API keys, or secret files |
| `npm run admin:agent-token create` | Mints a scoped advisory-only Bearer token (`pg_agent_...`) |
| `npm run db:export` / `npm run db:import` | Exports or imports D1 database snapshots between online and local |
| `npm run cf:setup -- --dry-run` | Previews Cloudflare Pages custom domains, DNS CNAMEs, and Zero Trust Access setup |

## Repository Map

| Area | Path | Notes |
|---|---|---|
| A1 lessons & question pools | [`content/en/`](../content/en) | Canonical reviewed YAML/Markdown content and append-only `ids.log` |
| A2–C2 pilot & practice sources | [`sources/en/`](../sources/en) | Structured JSON sources and `rules.csv` |
| UI translations (ISO 639-1) | [`locales/`](../locales) | 15 locale files (`ar`, `de`, `en`, `es`, `fr`, `hi`, `it`, `ja`, `ko`, `nl`, `pl`, `pt`, `ru`, `tr`, `zh`) |
| Shared design tokens & shell | [`scripts/ui/`](../scripts/ui) | `tokens.css`, `shell.css`, `controls.css`, `theme-init.js`, `account.js` |
| Landing & language previews | [`scripts/landing/`](../scripts/landing) | Home catalog (`render.mjs`) and German A1–C2 preview (`german-preview.mjs`) |
| Study studio | [`scripts/studio/`](../scripts/studio) | Reader, 5-level rating bar, auto-scrolling feedback drawer, big prev/next arrows, Anki TSV & backup, scorecard |
| Local Admin Console | [`scripts/studio/admin-server.mjs`](../scripts/studio/admin-server.mjs) | Local server + `portal.js`/`portal.css` (4 tabs: `Revisione`, `Corsi`, `Coda & Report`, `Strumenti`) |
| Cloud Admin Worker (D1) | [`apps/admin/`](../apps/admin) | Cloudflare Worker API with revisions, rollback, auth, votes, verdicts, leaderboard |
| Static Astro site | [`apps/site/`](../apps/site) | Zero-JS static theory pages and Vitest suite |
| Progress tracker DB | [`docs/tracker.sqlite`](../docs/tracker.sqlite) | Lightweight SQLite tracking 180 lessons, translations, and certification frameworks (`CEFR`, `JLPT`, `HSK`) |

## Key UI & Architecture Conventions

- **No `innerHTML`**: All dynamic DOM rendering in `scripts/ui/`, `scripts/studio/`, and `scripts/landing/` uses safe DOM APIs (`createElement`, `textContent`, `replaceChildren`).
- **Floating bottom-left dock**: Circular flag-only language picker (dual `Native · English` search) + circular theme toggle persisted via `polyglotta.ui` and `polyglotta.reading.v1`.
- **Strict missing-translation markers**: Missing translations on multi-language previews render explicit clickable red badges (`⚠ Missing <LOCALE> · Click to suggest`). Submitting requires sign-in.
- **Email-free accounts**: Registration uses `username` + `password` + confirmation and displays a one-time `PG-...` recovery code (`POST /api/auth/recover`).
- **5-level lesson rating**: `Very useful (5)` · `Useful (4)` · `Neutral (3)` · `Confusing (2)` · `Very confusing (1)`, stored locally in `polyglotta.votes.v1` and synced to `/api/votes` when signed in.

## API Overview (`apps/admin` & local server)

- **Auth & account**: `POST /api/auth/register`, `POST /api/auth/login`, `POST /api/auth/recover`, `POST /api/auth/logout`, `GET /api/me`, `GET/PUT /api/me/progress`.
- **Community & reputation**: `POST /api/votes` (accepts `good`/`neutral`/`bad` + optional `rating: 1..5`), `GET /api/leaderboard` (opt-in public profiles).
- **Teacher review & rollback**: `GET /api/review/queue`, `POST /api/review/verdict`, revision history and single-item or per-author rollback (`content_revisions`).
- **Scoped LLM Reviewer API (advisory-only)**: Bearer token `pg_agent_...` — cannot approve, publish, delete records, or manage users.
  - Endpoints: `GET /api/agent/manifest`, `GET /api/agent/reports?status=open`, `GET /api/agent/records/:id` (local), `GET /api/agent/reviews`, `POST /api/agent/reviews`.
  - See [`apps/site/public/llms.txt`](../apps/site/public/llms.txt).

## Pull Request Checklist

1. Keep `content/en/ids.log` append-only.
2. Never commit credentials, tokens, personal email addresses, or local `/home/` paths.
3. Run `npm run tracker:sync` if you changed lessons, locales, or `scripts/dev/tracker.mjs`.
4. Run `npm run verify` locally (must pass with 0 errors and 0 `audit:public` findings).
5. Use English **Conventional Commits** (`feat:`, `fix:`, `docs:`, `chore:`) for `semantic-release`.

## Deployment & Cloudflare

| Branch | Target | Workflow |
|---|---|---|
| `main` | `https://poliglotta.org` | [`.github/workflows/release.yml`](../.github/workflows/release.yml) (`semantic-release` + Pages `dist/`) |
| `dev` | `https://dev.poliglotta.org` | [`.github/workflows/deploy-dev.yml`](../.github/workflows/deploy-dev.yml) (Pages `dist/`) |

Add `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID` under GitHub **Settings → Secrets and variables → Actions → Repository secrets**. To bootstrap Pages custom domains and Cloudflare Access locally:

```bash
cp .env.cloudflare.example .env.cloudflare
npm run cf:setup -- --dry-run
npm run cf:setup
```
