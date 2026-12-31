# Development & Contributing Guide

This guide covers running Poliglotta locally, contributing lessons or translations, using all automation scripts, working with the API, and deploying updates.

## Pronunciation

Install espeak-ng and optionally lame before running `npm run studio` to generate local MP3 clips for lesson examples and vocabulary. Without lame the build emits WAV files. Without espeak-ng only Web Speech is available. The static host must serve dist/audio alongside the course pages. No learner installation or API key is needed for bundled audio. Exercise prompts without clips still depend on browser voices.

## Prerequisites

- Use Node.js 24 as in CI, with built-in `node:sqlite`.
- Use Python 3.12 with Pillow for Open Graph previews, DejaVu fonts, espeak-ng and lame. CI installs these dependencies before building.

## Quick Start

```bash
git clone https://github.com/vesta-learning/poliglotta.git
cd poliglotta
npm ci
python3 -m venv .venv
source .venv/bin/activate
python3 -m pip install Pillow==11.3.0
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
| `npm run verify` | Full CI gate: builds studio + `/downloads/`, audits English records, validates content, validates all assessment banks (`assessment:check`), checks append-only progress catalog (`catalog:check`), typechecks all workspaces, runs Python i18n checks/tests, Vitest suite, `audit:public`, and CSS token parity |
| `npm run studio` | Rebuilds `dist/` (`index.html`, `/en/a1`–`c2`, `/de/`, `/downloads/`) via `scripts/curriculum.py --preview` |
| `npm run preview:studio` | Rebuilds studio and serves `dist/` locally on `127.0.0.1:4173` |
| `npm run validate` | Runs content validator CLI on `content/` |
| `npm run typecheck` | Runs `tsc` across all packages, `scripts/`, `apps/admin/`, and `astro check` on `apps/site/` |
| `npm test` / `npm run test:watch` | The test command builds Studio before parallel Vitest readers start. Use `npm run test:built` only with a fresh build. Watch mode requires a build first |
| `node scripts/dev/editorial-baseline.mjs` | Read-only JSON report on the latest English Studio build, pilot pairs and Kanban coverage. Run `npm run studio` first. See [interpretation and limits](PIANO_EDITORIALE.md). |
| `npm run foundations:check` | After building Studio, compare the tracker, DB contracts, XP source fingerprint, examples and compressed exports. |
| `npm run contracts:sync` | Regenerate the [DB](DATABASE.md) and [XP](XP.md) appendices after reviewing the human explanations. |
| `npm run tracker:sync` | Rebuilds `docs/tracker.sqlite` and `docs/SCORECARD.md` (lessons, translations, `lesson_enrichment`, `level_modules`) |
| `npm run tracker:status` | Prints compact KPI summary, translation coverage, rich-content counts, and open roadmap tasks |
| `npm run tracker:next -- --kind rich --level A1` | Token-saving work queue for next un-enriched lessons (`rich`), `vocab`, `listening`, or `tasks` |
| `npm run tracker:missing -- --locale es` | Lists missing or stale lesson translations for a specific ISO 639-1 locale |
| `npm run admin:seed-demo` | Seeds local demo learner/admin accounts for testing auth and review flows |
| `npm run export:datasets` | Regenerates `dist/downloads/` (`poliglotta-all.json`, `poliglotta-all.sqlite`, per-level JSONs, schema flip-card guide) atomically |
| `npm run assessment:stats` | Prints per-course × per-level × per-type question coverage and gaps from `scripts/studio/assessment-banks.mjs` |
| `npm run assessment:check` | Validates every `sources/<iso>/assessments/*.json` bank across all languages and frameworks |
| `npm run assessment:init -- --lang <iso>` | Scaffolds provenance-separated `poliglotta-<iso>.json` and `universalcefr-<iso>.json` banks (`--framework cefr\|jlpt\|hsk\|trki`) |
| `npm run catalog:sync` | Appends new lesson, question (incl. all `sources/*/assessments/*.json`), vocab, and chapter IDs into `packages/core/src/progress-catalog-v1.ts` atomically |
| `npm run catalog:check` | CI check enforcing append-only slot ordering, zero duplicates, and complete coverage in `packages/core/src/progress-catalog-v1.ts` |
| `npm run release:sync-tags -- --dry-run` | Previews `semantic-release` tag alignment after a history rewrite (add `--apply --push` to execute) |
| `npm run screenshots -- --out <dir>` | Captures headless Chromium desktop and mobile screenshots |
| `npm run audit:public` | Scans all tracked files for local paths, emails, API keys, or secret files |
| `npm run admin:agent-token create` | Mints a scoped advisory-only Bearer token (`pg_agent_...`) |
| `npm run db:export` / `npm run db:import` | Exchanges three local simulation tables only. For private D1 recovery see the continuity handbook |
| `npm run db:pull-cloud` | Admin-only sync of remote D1 (`poliglotta-admin-db`) into the local private SQLite DB via `.env.cloudflare` (never inside the repo tree) |
| `/leagues/` (`dist/leagues/index.html`) | Public learning-league overview (Bronze → Emerald) backed by cached 24h `GET /api/leagues/stats` |
| `npm run cf:setup -- --dry-run` | Previews Cloudflare Pages custom domains, DNS CNAMEs, and Zero Trust Access setup (`/admin` only) |
| `npm run cf:deploy-admin -- --dry-run` | Previews provisioning of D1 (`poliglotta-admin-db`) and deploy of `poliglotta-admin` Worker (`staff.poliglotta.org`) |

## Repository Map

| Area | Path | Notes |
|---|---|---|
| A1 lessons & question pools | [`content/en/`](../content/en) | Canonical reviewed YAML/Markdown content and append-only `ids.log` |
| A2–C2 pilot & practice sources | [`sources/en/`](../sources/en) | Structured JSON sources and `rules.csv` |
| UI translations (ISO 639-1) | [`locales/`](../locales) | 15 locale files (`ar`, `de`, `en`, `es`, `fr`, `hi`, `it`, `ja`, `ko`, `nl`, `pl`, `pt`, `ru`, `tr`, `zh`) |
| Shared design tokens & shell | [`scripts/ui/`](../scripts/ui) | `tokens.css` (palette + `--cefr-a1`..`--cefr-c2`), `components.css` (`[data-level]` + rich blocks), `shell.css`, `controls.css` (single-source `<select>`), `courses.mjs`, `account.js` |
| Landing & course data | [`scripts/landing/`](../scripts/landing) | Home catalog (`render.mjs`) and German course data (`german-preview.mjs`) feeding the unified Studio engine |
| Study studio & level hub | [`scripts/studio/`](../scripts/studio) | Four-card Level Hub (Grammar, Vocabulary, Listening, Assessments), `rich-content.js` Markdown renderer + TTS, `level-modules.mjs`, search, Anki TSV, backup |
| Provenance & licenses | [`sources/`](../sources), [`LICENSE`](../LICENSE) | `sources/common/ATTRIBUTIONS.md`, per-course `SOURCES.md`, dual MIT + CC BY 4.0 licensing (`docs/LICENSE.md`) |
| Local Admin Console | [`scripts/studio/admin-server.mjs`](../scripts/studio/admin-server.mjs) | Local server + `portal.js`/`portal.css` (role-gated Admin Hub + `Revisione`, `Corsi`, `Scorecard` with question-type matrix, `Coda & Report`, `Utenti`, `Strumenti`) |
| Cloud Admin Worker (D1) | [`apps/admin/`](../apps/admin) | Cloudflare Worker API with revisions, rollback, auth, votes, verdicts, leaderboard |
| Static Astro site | [`apps/site/`](../apps/site) | Zero-JS static theory pages and Vitest suite |
| Progress tracker DB | [`docs/tracker.sqlite`](../docs/tracker.sqlite) | Lightweight SQLite tracking 180 lessons, translations, and certification frameworks (`CEFR`, `JLPT`, `HSK`) |

## Key UI & Architecture Conventions

- **No `innerHTML`**: All dynamic DOM rendering in `scripts/ui/`, `scripts/studio/`, and `scripts/landing/` uses safe DOM APIs (`createElement`, `textContent`, `replaceChildren`).
- The header language picker stores `polyglotta.ui`. Studio reading settings use `polyglotta.reading.v1`. Study pages select the night theme. OS preferences are still useful regression inputs.
- Show explicit missing-translation badges. Some chapter titles and controls still use English. Track gaps separately from lesson body coverage.
- **Email-free accounts**: Registration uses `username` + `password` + confirmation and displays a one-time `PG-...` recovery code (`POST /api/auth/recover`).
- Signed-in ratings use POST and DELETE on `/api/votes` and GET on `/api/votes/me`. The client holds recent ratings in memory. A 3 is neutral. Selecting the active rating again withdraws it.

### Review and ranking

Review cards expose the item ID in their details control and accept ID searches. The editorial form shows the active explanation language and requires a reason for each saved revision. Edits to blank markers reconcile surviving answers and distractors with the prompt, including when a marker is removed and reinserted during the same edit. The live preview updates with each change.

Apply the idempotent `apps/admin/schema.sql` before updating the Worker to create `vote_ratings`, `profile_languages`, and `user_roles`. Multiple roles are returned as `ruoli` while the highest assigned role remains available as legacy `ruolo`. Both the leaderboard and review queue accept `?course=en` or `?course=de`. German IDs start with `de-`. Other existing IDs belong to English. Course rankings use accepted contributions, global rankings add editorial XP. Language lists are self-reported and visible only on public profiles.

The local console ranks open reports (+3 each) and current verdicts (suspend +12, error +9, ambiguous +6, level +3, confirmed −1). Export up to 50 weighted results from the Worker queue and import the JSON in Filters to add those scores until reload. Local-only review uses the loopback database. When authenticated to the cloud, the console can also submit verdicts to the Worker. Edit opens a private draft in the card with live formatting for *bold*, _italics_, inline code and quoted examples. German A1 currently ships 10 lessons (`scripts/landing/german-preview.mjs`) and their questions. Spanish explanations are partial.

## Public participation pages

The shared footer links to `/licenses/` for the software and content terms and to `/api/` for the open API & LLM integration guide. Public governance, editorial states (`Draft` / `Sourced` / `Verified`), manual teacher approval, and acceptance/rejection criteria live at `/governance/` ([EDITORIAL_STANDARD.md](EDITORIAL_STANDARD.md)). The manifesto links to [`CONTRIBUTORS.md`](../CONTRIBUTORS.md) for direct project contributors and [`CREDITS.md`](../CREDITS.md) for research, source, and software acknowledgements. Roadmap and Studio direct readers to `/contribute/` for human roles, the Git workflow, and the personal-token API workflow. The technical contract remains on `/api/`. A scoped token authenticates a proposal and grants no publishing authority. Keep AI credentials out of prompts and Git.

## Unified Account (`/account/`), Staff (`/staff/`), TOTP 2FA & Zero Trust Admin Gate

- **Single-domain UI**: legacy `staff.poliglotta.org/` and `/admin` redirect `302` to `https://poliglotta.org/staff/`. Teachers, editors, moderators, and admins sign in normally on `poliglotta.org` and see only the tabs allowed for their server-verified roles (`user.ruoli`).
- **Private User Area (`/account/`)**: profile & language settings, optional RFC 6238 **TOTP 2FA** (offline SVG QR code generated locally via `qrcode-generator` plus manual 4-char grouped Base32 key, stored in `user_totp` with 30s replay protection), username change (`POST /api/me/username`), password change (revokes other sessions), `PG-...` recovery code rotation, sign-out all devices, personal `pg_pat_*` LLM tokens, and self-service **account deletion** (`POST /api/me/delete` or `DELETE /api/me`; hard-deletes fresh accounts, irreversibly anonymizes & locks accounts with approved contribution/editorial history, and blocks deleting the sole active admin).
- **Cloudflare Zero Trust Access (deployment configuration)**: set three Worker secrets (`CF_ACCESS_TEAM_DOMAIN`, `CF_ACCESS_AUD`, `ADMIN_ACCESS_EMAIL`) and point a single Cloudflare Access Application (email OTP allow-list = only the admin email) at **`staff.poliglotta.org/api/auth/admin-elevate`**. Setting `REQUIRE_ADMIN_ACCESS=1` (or providing a partial set of the three vars) fails closed with `503`. Privileged admin mutations (`POST /api/admin/users/:id/role`, `DELETE /api/admin/users/:id`, `/api/admin/agent-tokens*`, `POST /api/auth/invite`, `POST /api/editors/:id`, `POST /api/revisions/*/rollback`, `POST /api/editorial/decision`, `PUT /api/items/:slug`, `PUT /api/questions/:slug`, and `POST /api/proposals/:id/{approve,reject}`) verify an RS256-elevated session (`admin_elevated_sessions`, 8h TTL) or a valid `Cf-Access-Jwt-Assertion` header and return `403 { admin_access_required: true }` otherwise. For direct passwordless admin login or lockout recovery (with no default password), `GET /api/auth/admin-elevate?mode=login` validates the Access JWT, reuses or auto-bootstraps the sole admin account, creates a 2-minute single-use code, and redirects to `/account/#zt_code=...`, which exchanges it via `POST /api/auth/admin-elevate/exchange`. While Zero Trust-elevated, the admin can set/reset username, password, recovery code, and TOTP without the old password or a lost authenticator app. Learners, teachers, editors, and moderators are unaffected.
- The initial migration is a historical baseline. The complete sequence must match `apps/admin/schema.sql`. Release applies that schema after restoring the export into SQLite and verifying its R2 readback. See [storage and recovery](DATABASE.md).

## Storage and recovery

The public site serves static course content and downloads. Keep full descriptive keys in compact JSON. The public SQLite export is a teaching dataset, never a backup of D1. Static downloads need neither KV nor R2. The production deployment and scheduled backup workflows require a private R2 bucket with object write and read access.

The local preview upgrades legacy staff-only account tables transactionally when the server starts. Existing users and sessions survive the migration. If a local signup fails, check that the preview API is running on port 8791. The local and production account databases are independent.

Run `python3 scripts/dev/storage-forecast.py` for an offline SQLite estimate. The fixture creates 50, 250, 500 and 2,000 accounts with two sessions, 20 votes and one 1 KiB suggestion per learner. With compact snapshots (512 B–2 KiB), 2,000 accounts occupy ~14–21 MB including metadata and indexes (~3–4% of D1 Free's 500 MB limit). Even if all 2,000 accounts hit the 64 KiB compressed storage ceiling, progress rows use ~131 MB. Real D1 usage also depends on page allocation, concurrent activity, revision history and retained contributions. Reusable pages do not imply a smaller database file.

Cloud progress storage uses a **versioned envelope** implemented in `@poliglotta/core` (`packages/core/src/progress-bitmap.ts`):

- **`PGZ1.` (live in `apps/admin`)**: transparent lossless `deflate-raw` + CRC32 + base64url wrapper stored in `user_progress.payload` whenever strictly smaller than plain JSON. Uncompressed reads stay capped at 500 KiB; **stored** bytes are capped at **64 KiB** (`413` if an incompressible payload exceeds it). Legacy plain JSON rows remain readable and upgrade lazily on the next write.
- **`PGB1.` / `PGB2.` (live in `apps/admin` via `packCloudProgress`)**: maps stable string IDs to **append-only** integer slots in `packages/core/src/progress-catalog-v1.ts` (generated by `npm run catalog:sync`, which automatically scans `content/en/ids.log`, `dist/downloads/poliglotta-all.json`, all `sources/*/level-modules.json`, all `sources/*/assessments/*.json` banks, and `scripts/landing/german-preview.mjs`; verify counts anytime with `npm run catalog:check` or `npm run tracker:status`). New items always append at the end; retired IDs stay as `null` tombstones so content updates never require rewriting the whole database. Each `polyglotta.studio.*` snapshot packs booleans (`pending`, `first.ok`) into 1-bit bitmaps and scores/attempts/SRS schedules/vocab into delta-encoded varints, with unknown keys falling through losslessly into a JSON tail. `apps/admin` automatically picks the strictly smallest format among plain JSON, `PGZ1.`, and `PGB2.`, and upgrades older rows lazily on write. Explicit `v1 → v2` migration (`migrateProgressBitmap`) is only needed when reorganizing slots or changing the binary layout.
- **Measured benchmark** (120 lessons, 800 questions with non-uniform random timestamps, 60 SRS schedules, 200 vocab entries): raw JSON `64,015 B` → `PGZ1.` `17,975 B` (**3.6×**) → `PGB1.` `7,601 B` (**8.4×**).

The contributor token activity timestamp has one-minute granularity to avoid writing on every request. Each new session removes up to 16 expired sessions using the expiry index. Account lookups use indexes on normalized usernames and email addresses. The registration limiter defaults to 30 attempts per client per 15 minutes. This limits bursts but does not reserve storage.

Public student registrations stop at **2,000** total accounts via the atomic `public_registration_capacity` trigger (`apps/admin/schema.sql`, using `DROP TRIGGER IF EXISTS` + `CREATE TRIGGER` so remote D1 updates cleanly). Existing sign-ins and guest study remain available. With the **64 KiB** compressed storage cap, 2,000 worst-case snapshots occupy ~131 MB before overhead (~146 MB total, <30% of the 500 MB D1 Free limit). Monitor all D1 databases together, individual database size and daily row usage. Review growth at 350 MB or 70% of a daily quota. A signup limit cannot bound voting or editorial growth. See [D1 limits](https://developers.cloudflare.com/d1/platform/limits/) and [pricing](https://developers.cloudflare.com/d1/platform/pricing/).

For bulk XP maintenance, pass the returned `next_cursor` as `cursor` on the next request until null. Retry reported failed user IDs individually.

Before migrations, export the remote database with Wrangler D1 export into private storage outside Git and the build tree. Protect stdout as it may contain a temporary download URL. Restore into an isolated SQLite database, check table counts, run `PRAGMA integrity_check` and `PRAGMA foreign_key_check`, then rehearse schema application. Never replace production from an unverified dump. A one-time export does not provide ongoing disaster recovery.

For progress, GET returns the snapshot and `updated_at`. PUT sends `{payload:{progress}, updated_at}` with the last acknowledged revision. Null or omitted revisions can only initialize an empty account. A stale write returns 409. Save a local JSON backup before choosing which conflicting state to restore. The client keeps the local copy and shows an error on sync failure. Guest storage alone cannot survive clearing browser data.

## API Overview (`apps/admin` & local server)

- **Auth & account**: `POST /api/auth/register`, `POST /api/auth/login`, `POST /api/auth/recover`, `POST /api/auth/logout`, `GET /api/me`, `GET/PUT /api/me/progress`.
- **Community & reputation**: `POST /api/votes` (accepts `good`/`neutral`/`bad` + optional `rating: 1..5`), `GET /api/leaderboard` (opt-in public profiles).
- **Reviewer confidence, verdicts & rollback**: `GET /api/review/queue`, `GET /api/review/verdict?record_id=x&record_id=y` (up to 100 IDs, returns weighted evidence and reliability per item), `POST /api/review/verdict`, revision history and single-item or per-author rollback (`content_revisions`). Privileged local review uses `GET /verdicts/confidence` with the same repeated ID parameters and response.
- **User roles**: administrators and moderators can list users and inspect their activity. Only administrators can change roles via `POST /api/admin/users/:id/role` (`ruoli: [...]` or the legacy single `ruolo`).
- The default reviewer token is advisory. Explicit moderation scopes permit additional user changes and rollback, subject to the [role matrix](ARCHITECTURE.md).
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
| `main` | `https://poliglotta.org` | [`.github/workflows/release.yml`](../.github/workflows/release.yml) (`semantic-release` + Pages `dist/` + pre-migration D1 → R2 EU snapshot) |
| `dev` | `https://dev.poliglotta.org` | [`.github/workflows/deploy-dev.yml`](../.github/workflows/deploy-dev.yml) (Pages `dist/`) |
| Daily cron (`03:15 UTC`) | Private R2 EU bucket | [`.github/workflows/d1-backup.yml`](../.github/workflows/d1-backup.yml) (verified D1 SQL export uploaded with `D1_BACKUP_R2_BUCKET` and optional `D1_BACKUP_R2_JURISDICTION=eu`) |

Add `CLOUDFLARE_API_TOKEN` (with **Account → Workers R2 Storage: Edit** for backups), `CLOUDFLARE_ACCOUNT_ID`, `D1_BACKUP_R2_BUCKET`, and optional `D1_BACKUP_R2_JURISDICTION` (`eu`) under GitHub **Settings → Secrets and variables → Actions**, and `TOTP_ENCRYPTION_KEY` on the Cloudflare Worker to encrypt `user_totp.secret` at rest (`enc:v1:`). To bootstrap Pages custom domains and Cloudflare Access locally:

```bash
cp .env.cloudflare.example .env.cloudflare
npm run cf:setup -- --dry-run
npm run cf:setup
```

[Guida alla redazione e agli agenti di traduzione](REDAZIONE.md) · [Multi-decade continuity & recovery handbook](CONTINUITY_HANDBOOK.md)

## Course order, assessment and feedback

The study map, contents, scorecard and lesson pager share the order computed in [stages.js](../scripts/studio/stages.js). Prerequisites between chapters determine stages. Larger parallel chapters appear first unless explicit chapter priorities apply. The original course array still identifies saved progress. The portal derives its totals from the generated courses.

[Assessment rules](../scripts/studio/assessment.js) and bank loaders ([assessment-banks.mjs](../scripts/studio/assessment-banks.mjs)) are shared across the Studio Readiness Hub, placement page, and final exams. English ships a provenance-separated, CC BY 4.0 multi-format bank in `sources/en/assessments/poliglotta-en.json` (180 items: 30 per level `A1`–`C2` spanning 4-option MCQ, drag-bank & inline-select `multi-gap`, typed `gap`, and clickable-token `error-id`, each with bilingual 4-step didactic feedback) alongside an empty default-deny `universalcefr-en.json` slot. Inside each level's **Assessments** view learners can choose **Quick** (25), **Standard** (50), or **Full** (100) with **Fresh** rotation or disjoint **Set A / B / C** subsets; readiness requires ≥ 85% overall and ≥ 80% on active (controlled/production) items. The English placement test supports **60 / 120 / 180** multi-level items plus focused **30-item single-level checks**. Inspect coverage and format gaps across all courses with `npm run assessment:stats` or in the Admin Scorecard (`question_type_stats` in `docs/tracker.sqlite`). Fixed thresholds remain provisional pending human teacher calibration.

For calibration, pilot alternate forms with consenting learners independently assessed by teachers. Split by learner into development and validation sets. Record anonymous item IDs, form revision, response correctness, skips and reference band. Compare overplacement and underplacement per band, item difficulty, repeated families and agreement across forms. Review ambiguous prompts and accepted answers first. Select thresholds on the development sample with a higher penalty for overplacement and check them on the untouched sample before releasing a new version.
 Yellow dots indicate topics missed in the last placement attempt. A placement result never completes lessons. German has a short A1 diagnostic until further levels are populated. These are uncalibrated grammar exercises and cannot certify a CEFR level.

The placement pages load separately under each course's placement directory. Configure the sample sizes in [build.mjs](../scripts/studio/build.mjs). Sessions store references and results in browser storage under polyglotta.placement. A changed bank revision invalidates an unfinished placement attempt. Completed placement reports are separate from course progress backups.

Final exams retain two dedicated items per lesson and draw additional items from the practice bank to reach 100. Extra items rotate across lessons and families. The larger score is accepted alongside legacy final scores. Since practice and assessment share some items, use a separate held-out bank before interpreting scores as independent evidence of mastery.

For English editing, add bilingual check and model commentary in sources/en/practice/check-notes.txt and writing-notes.txt, keyed by lesson slug. Keep the ten C2 cues per lesson in c2-cues.txt aligned with the corresponding C2 frame order. English and Italian cues for other practice families are generated by [item-feedback.js](../scripts/studio/item-feedback.js). Specific overrides in sources/en/feedback.txt use indices 0 and 1 for chapter questions and 2 and 3 for final questions. Run `npm run verify` after edits. The private audit flags missing text, verbatim rule fallbacks, stale revisions and key mismatches. Passing it does not constitute a manual linguistic review.

### Translation drift in CI

Run `node scripts/dev/tracker.mjs stale` to report obsolete explanation files and their current source hashes without modifying the tracker or content. CI emits file annotations as warnings; review the translation before updating its hash. This check does not approve drafts. The A1 hash prefers the English explanation and may miss Italian-only changes. IT and EN are assumed complete. For changes to source content follow the [manual propagation procedure](PIANO_EDITORIALE.md) until revision-aware cards are implemented.

### Progress maintenance

- Call `POST /api/admin/recompute-xp` as an administrator with an optional `force` flag. Pass each returned `next_cursor` as `cursor` on the next request until it is null. Each page scans at most five users. Retry IDs in `failed` separately using `user_id`.
- `GET /api/leagues/stats` caches counts from eligible study snapshots for up to 24 hours. See [XP](XP.md) for the calculation and exclusions.
- `npm run db:pull-cloud` replaces the private local simulation with a verified remote snapshot. Stop the local server and back up any local work first. This operation can bring personal data onto the machine. Keep it outside the repository and public build, and use synthetic fixtures for routine testing.
- `node scripts/dev/export-d1-editorial.mjs` builds a private D1 → Git review bundle for visible approved changes, translation drafts and contributions. See [handoff limits](REDAZIONE.md).
- Shared static assets (`shared-ui.<hash>.css`, `account.<hash>.js`, `placement-client.<hash>.js`, `studio.<hash>.css`) are minified via esbuild and emitted once with content hashes under `dist/assets/`; stale hashes are pruned on every build.
- Cloud Worker internals: `apps/admin/src/lib/reputation-engine.ts` isolates XP/Elo/trust-chain persistence from HTTP handlers, `apps/admin/src/lib/security-headers.ts` centralizes security headers (`CSP`, `HSTS`, `Permissions-Policy`) and the `512 KiB` (`413`) request-body guard, and migration `0008_hot_query_indexes.sql` adds hot-query indexes plus bounded `prune_expired_elevations` cleanup.
