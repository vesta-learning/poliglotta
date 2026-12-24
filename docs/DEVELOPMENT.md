# Development & Contributing Guide

This guide covers running Poliglotta locally, contributing lessons or translations, using all automation scripts, working with the API, and deploying updates.

## Pronunciation

Install espeak-ng and optionally lame before running `npm run studio` to generate local MP3 clips for lesson examples and vocabulary. Without lame the build emits WAV files. Without espeak-ng only Web Speech is available. The static host must serve dist/audio alongside the course pages. No learner installation or API key is needed for bundled audio. Exercise prompts without clips still depend on browser voices.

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
| `./0_start.sh` | Starts both learner preview (`http://127.0.0.1:4173/`) and local Admin & Teacher Review Console (`http://127.0.0.1:8791/`, `LOCAL_AUTO_LOGIN=1`). Optional flags: `--home` or `--admin`. |

Set up a persistent local admin password + TOTP secret when testing authenticated login:

```bash
ADMIN_EMAIL=admin@example.org ./0_start.sh --admin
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
| `npm run tracker:sync` | Rebuilds `docs/tracker.sqlite` and `docs/SCORECARD.md` (lessons, translations, `lesson_enrichment`, `level_modules`) |
| `npm run tracker:status` | Prints compact KPI summary, translation coverage, rich-content counts, and open roadmap tasks |
| `npm run tracker:next -- --kind rich --level A1` | Token-saving work queue for next un-enriched lessons (`rich`), `vocab`, `listening`, or `tasks` |
| `npm run tracker:missing -- --locale es` | Lists missing or stale lesson translations for a specific ISO 639-1 locale |
| `npm run admin:seed-demo` | Seeds local demo learner/admin accounts for testing auth and review flows |
| `npm run export:datasets` | Regenerates `dist/downloads/` (`poliglotta-all.json`, `poliglotta-all.sqlite`, per-level JSONs, schema flip-card guide) atomically |
| `npm run release:sync-tags -- --dry-run` | Previews `semantic-release` tag alignment after a history rewrite (add `--apply --push` to execute) |
| `npm run screenshots -- --out <dir>` | Captures headless Chromium desktop (light/dark) and mobile screenshots |
| `npm run audit:public` | Scans all tracked files for local paths, emails, API keys, or secret files |
| `npm run admin:agent-token create` | Mints a scoped advisory-only Bearer token (`pg_agent_...`) |
| `npm run db:export` / `npm run db:import` | Exports or imports D1 database snapshots between online and local |
| `npm run cf:setup -- --dry-run` | Previews Cloudflare Pages custom domains, DNS CNAMEs, and Zero Trust Access setup (`/admin` only) |
| `npm run cf:deploy-admin -- --dry-run` | Previews provisioning of D1 (`poliglotta-admin-db`) and deploy of `poliglotta-admin` Worker (`admin.poliglotta.org`) |

## Repository Map

| Area | Path | Notes |
|---|---|---|
| A1 lessons & question pools | [`content/en/`](../content/en) | Canonical reviewed YAML/Markdown content and append-only `ids.log` |
| A2–C2 pilot & practice sources | [`sources/en/`](../sources/en) | Structured JSON sources and `rules.csv` |
| UI translations (ISO 639-1) | [`locales/`](../locales) | 15 locale files (`ar`, `de`, `en`, `es`, `fr`, `hi`, `it`, `ja`, `ko`, `nl`, `pl`, `pt`, `ru`, `tr`, `zh`) |
| Shared design tokens & shell | [`scripts/ui/`](../scripts/ui) | `tokens.css` (palette + `--cefr-a1`..`--cefr-c2`), `components.css` (`[data-level]` + rich blocks), `shell.css`, `controls.css` (single-source `<select>`), `courses.mjs`, `account.js` |
| Landing & course data | [`scripts/landing/`](../scripts/landing) | Home catalog (`render.mjs`) and German course data (`german-preview.mjs`) feeding the unified Studio engine |
| Study studio & level hub | [`scripts/studio/`](../scripts/studio) | 3-card Level Hub (Grammar, Vocabulary, Immersive Listening), `rich-content.js` Markdown renderer + TTS, `level-modules.mjs`, search, Anki TSV, backup |
| Provenance & licenses | [`sources/`](../sources), [`LICENSE`](../LICENSE) | `sources/common/ATTRIBUTIONS.md`, per-course `SOURCES.md`, dual MIT + CC BY 4.0 licensing (`docs/LICENSE.md`) |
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

### Review and ranking

Apply the idempotent `apps/admin/schema.sql` before updating the Worker to create `vote_ratings` and `profile_languages`. Both the leaderboard and review queue accept `?course=en` or `?course=de`. German IDs start with `de-`. Other existing IDs belong to English. Course rankings use accepted contributions, global rankings add XP. Language lists are self-reported and visible only on public profiles.

The local console ranks open reports (+3 each) and current verdicts (suspend +12, error +9, ambiguous +6, level +3, confirmed −1). Export up to 50 weighted results from the Worker queue and import the JSON in Filters to add those scores until reload. No votes, drafts or local decisions are uploaded. Edit opens a private draft in the card with live formatting for *bold*, _italics_, inline code and quoted examples. German A1 uses the five preview lessons and their questions. Spanish explanations are partial.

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
3. Run `npm run tracker:sync` if you changed lessons, locales, or `scripts/dev/tracker.mjs`. The generator builds SQLite and the scorecard in unique sibling temporary files, closes SQLite, then atomically replaces each output. Generation failures preserve the previous outputs and remove temporary files; the two-file publication is not a single filesystem transaction. Continue to avoid concurrent editing sessions.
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

[Guida alla redazione e agli agenti di traduzione](REDAZIONE.md)

## Course order, assessment and feedback

The study map, contents, scorecard and lesson pager share the order computed in [stages.js](../scripts/studio/stages.js). Prerequisites between chapters determine stages. Larger parallel chapters appear first unless explicit chapter priorities apply. The original course array still identifies saved progress. The portal derives its totals from the generated courses.

[Assessment rules](../scripts/studio/assessment.js) are shared with the placement page and final exams. The English placement test draws 30 questions per level, including 10 written corrections. It rotates through distinct topics before repeating topics within a format. Sampling favours less represented chapters among unused topics. The first English level below 26/30 overall, 8/10 written or 16/20 choices is the suggested starting point. These fixed thresholds are provisional. A perfect chapter with three or more sampled questions including a written correction gives map credit only for sampled topics. The practice ring remains independent. A retake replaces placement evidence.

For calibration, pilot alternate forms with consenting learners independently assessed by teachers. Split by learner into development and validation sets. Record anonymous item IDs, form revision, response correctness, skips and reference band. Compare overplacement and underplacement per band, item difficulty, repeated families and agreement across forms. Review ambiguous prompts and accepted answers first. Select thresholds on the development sample with a higher penalty for overplacement and check them on the untouched sample before releasing a new version.
 Yellow dots indicate topics missed in the last placement attempt. A placement result never completes lessons. German has a short A1 diagnostic until further levels are populated. These are uncalibrated grammar exercises and cannot certify a CEFR level.

The placement pages load separately under each course's placement directory. Configure the sample sizes in [build.mjs](../scripts/studio/build.mjs). Sessions store references and results in browser storage under polyglotta.placement. A changed bank revision invalidates an unfinished placement attempt. Completed placement reports are separate from course progress backups.

Final exams retain two dedicated items per lesson and draw additional items from the practice bank to reach 100. Extra items rotate across lessons and families. The larger score is accepted alongside legacy final scores. Since practice and assessment share some items, use a separate held-out bank before interpreting scores as independent evidence of mastery.

For English editing, add bilingual check and model commentary in sources/en/practice/check-notes.txt and writing-notes.txt, keyed by lesson slug. Keep the ten C2 cues per lesson in c2-cues.txt aligned with the corresponding C2 frame order. English and Italian cues for other practice families are generated by [item-feedback.js](../scripts/studio/item-feedback.js). Specific overrides in sources/en/feedback.txt use indices 0 and 1 for chapter questions and 2 and 3 for final questions. Run `npm run verify` after edits. The private audit flags missing text, verbatim rule fallbacks, stale revisions and key mismatches. Passing it does not constitute a manual linguistic review.

### Translation drift in CI

Run `node scripts/dev/tracker.mjs stale` to report obsolete explanation files and their current source hashes without modifying the tracker or content. CI emits file annotations as warnings; review the translation before updating its hash. This check does not approve drafts.
