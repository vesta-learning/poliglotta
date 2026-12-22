# Development & Contributing Guide

This short guide covers running Poliglotta locally, contributing lessons or translations, and deploying updates.

## Prerequisites

- **Node.js 22+**
- **Python 3.12+**

## Local Commands

```bash
git clone https://github.com/vesta-learning/poliglotta.git
cd poliglotta
npm ci
```

| Command | What it opens |
|---|---|
| `./0_admin.sh` | Local admin console (TOTP login, proposals, rollback, LLM reviewer API) → `http://127.0.0.1:8791/` |
| `./1_preview.sh` | Full A1–C2 learner preview (180 lessons + `/downloads/`) → `http://127.0.0.1:4173/` |

Set up a persistent local admin password + TOTP secret once:

```bash
ADMIN_EMAIL=admin@example.org ./0_admin.sh
# Save the printed password, TOTP secret, and otpauth:// URI in your password manager.
# Add PORT=8792 if port 8791 is already in use, or ADMIN_RESET=1 to rotate credentials.
```

## Verification & Utility Scripts

```bash
npm run verify           # build studio + downloads, validate, typecheck, i18n, Vitest, audit:public, CSS parity
npm run tracker:sync     # rebuild docs/tracker.sqlite and docs/SCORECARD.md
npm run tracker:status   # print translation coverage and open roadmap tasks
npm run tracker:missing -- --locale de  # list missing/stale lesson translations from docs/tracker.sqlite
npm run release:sync-tags -- --dry-run  # preview semantic-release tag alignment after history rewrites
npm run release:sync-tags -- --apply --push  # re-point local v* tags and force-push updates to origin
npm run export:datasets  # regenerate dist/downloads/ JSON, SQLite, manifest, and guide page
npm run audit:public     # scan tracked files for local paths, emails, keys, or secret files
```

## Where Content Lives

| Area | Path |
|---|---|
| A1 lessons & question pools | [`content/en/`](../content/en) |
| A2–C2 pilot & practice sources | [`sources/en/`](../sources/en) |
| UI translations (ISO 639-1) | [`locales/`](../locales) |
| Shared design tokens & shell | [`scripts/ui/`](../scripts/ui) |
| Admin Worker (Cloudflare D1) | [`apps/admin/`](../apps/admin) |

## Pull Request Checklist

1. Keep `content/en/ids.log` append-only.
2. Never commit credentials, tokens, personal email addresses, or local `/home/` paths.
3. Run `npm run verify` locally (must pass with 0 errors and 0 `audit:public` findings).
4. Use English **Conventional Commits** (`feat:`, `fix:`, `docs:`, `chore:`) for `semantic-release`.

## Scoped LLM Reviewer API

Available both locally (`http://127.0.0.1:8791`) and online (`https://admin.poliglotta.org`) with a scoped SHA-256 Bearer token (`pg_agent_...`). Agents are strictly **advisory-only** (cannot approve, publish, delete records, or manage users).

- Create locally: `npm run admin:agent-token create`
- Create online (admin session): `POST /api/admin/agent-tokens`
- Endpoints: `GET /api/agent/manifest`, `GET /api/agent/reports?status=open`, `GET /api/agent/records/:id` (local), `GET /api/agent/reviews`, `POST /api/agent/reviews`.

See [`apps/site/public/llms.txt`](../apps/site/public/llms.txt).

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
