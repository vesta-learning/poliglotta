# Poliglotta — Agent Instructions

This repository is **public** (`vesta-learning/poliglotta`). Never commit credentials, API tokens, personal email addresses, local filesystem paths (`/home/...`, `/Users/...`), private SQLite databases, `.env*` files, or unreviewed drafts into tracked files or public builds. Always run `npm run audit:public` (included in `npm run verify`) before committing.

## Kanban contributions

Read [CONTRIBUTING.md](CONTRIBUTING.md) and [current priorities](docs/STATO_PROGETTO.md). For open-ended work run `npm run -s kanban -- next`, check existing PRs and select one unclaimed todo. For manual tasks edit `docs/kanban.json`, regenerate the tracker and verify. Keep completed IDs in the archive. Never infer permission to publish from a task description.

## Read First

1. `README.md` — user-facing mission, documentation index, and license summary.
2. `docs/ARCHITECTURE.md` — canonical page names, 5 decoupled layers, hard invariants, role/agent matrix, API contracts, and remaining milestones.
3. `docs/NEW_LANGUAGE_GUIDE.md` — end-to-end standardized blueprint for adding or expanding any language course.
4. `docs/DEVELOPMENT.md` — local scripts, architecture map, API endpoints, and deployment guide.
5. `docs/SCORECARD.md` — live translation coverage, rich-content enrichment, level modules, and roadmap tasks (generated from `docs/tracker.sqlite`).
6. `sources/common/ATTRIBUTIONS.md` — master provenance register for frameworks, frequency lists, and listening links.
7. `docs/UI_PRINCIPLES.md` — 7 enforceable UI/UX, card-affordance, localization, search, and visual-verification rules.

When behavior or requirements change, update the relevant doc section in place rather than duplicating status reports.

## Token-Saving Workflow (Query SQLite First)

Never scan hundreds of files to discover what work remains. Query `docs/tracker.sqlite` first:

```bash
npm run tracker:sync                                    # Rebuild tracker & SCORECARD.md
npm run tracker:status                                  # Compact KPI summary
npm run tracker:next -- --kind rich --level A1 --limit 15
npm run tracker:next -- --kind vocab --course en --limit 12
npm run tracker:next -- --kind listening --course de --limit 12
npm run tracker:next -- --kind tasks --limit 10
npm run tracker:missing -- --locale de --level A1 --limit 25
```

## Editorial work and handoff

Before changing lessons, sources, tests for learners or translations, read [the editorial plan](docs/PIANO_EDITORIALE.md) and [the review guide](docs/REVISIONE_LEZIONI.md). Work on one ID and one source revision at a time. Compare the assembled Studio lesson with its source. After `npm run studio`, use `node scripts/dev/editorial-baseline.mjs` for the English inventory.

- `complete` in the tracker describes a legacy hash check or an assumed base locale. `rich` describes formatting. Neither grants approval. Never refresh hashes in bulk to clear work.
- Read [the current workflow](docs/FLUSSO_EDITORIALE.md). After source changes run `npm run tracker:sync`. Review the append-only `docs/editorial-revisions.jsonl`, generated `propagate-*` tasks and `editorial_matrix`. Never duplicate these tasks by hand or approve your own translation. Include the ledger, tracker and scorecard together. Run `npm run tracker:check` to detect drift.
- For vocabulary, follow [the etymology guide](docs/ETIMOLOGIA.md). Candidate dictionary URLs require sense, source and license checks.
- For storage, backup workflows, editorial exports, auth or scoring changes read [DATABASE](docs/DATABASE.md) and [XP](docs/XP.md). Run `npm run studio`, review the prose and update generated appendices with `npm run contracts:sync`. Run `npm run verify` afterwards. Keep private review bundles outside the repository. A dashboard session log is not approval evidence. See [the handoff](docs/REDAZIONE.md).
- Preserve English stimuli, examples, stable IDs and answer mappings. Check a specific source for each claim and each wrong choice for useful feedback. Only an authorized human can approve the exact revision.

## Core Product, Design-Token & Safety Invariants

- **Single source of truth for CSS & components**:
  - Palette tokens AND the 6 CEFR level colors (`--cefr-a1`..`--cefr-c2`, light & dark) live **only** in `scripts/ui/tokens.css` (mirrored in `apps/site/src/stili/globale.css`).
  - `[data-level='a1' i]`..`[data-level='c2' i]` → `--cefr-color` mapping lives **only** in `scripts/ui/components.css`. Never write `--cefr-color: #...` in `home.css`, `portal.css`, or `studio.css`.
  - `<select>` styling lives **only** in `scripts/ui/controls.css`. Never declare bare `select {` or `select:hover` in `home.css` or `studio.css`.
  - All courses marked `ready: true` in `scripts/ui/courses.mjs` must render through the unified Studio engine (`renderStudioPage` in `scripts/studio/build.mjs`) and ship a `sources/<iso>/SOURCES.md`.
- **Rich Content authoring (`scripts/studio/rich-content.js`)**:
  - Supported Markdown blocks: `##`/`###`, tables (`| ... |`), lists (`-`/`1.`), standalone callouts (`[!TIP]`, `[!NOTE]`, `[!WARNING]`, `[!COMPARE]`), safe-URL images, inline `**bold**`/`*italic*`/`` `code` ``.
  - For English A1 (`content/en/in/{it,en}/taxonomy/**`): **preserve line 1** and **never add, remove, or edit lines starting with `> `** (`apps/site/test/portal.test.ts` enforces `examples.size === 92` and `quotes('it') === quotes('en')`). Always use **standalone** `[!TIP]`/`[!WARNING]`/`[!NOTE]`/`[!COMPARE]` callouts without a leading `> `.
- **Mandatory provenance & licensing**:
  - Software/code is **MIT** (`LICENSE`); educational content & datasets are **CC BY 4.0** (`docs/LICENSE-CONTENT.md`).
  - Record every source URL, license, and reuse scope in `sources/<iso>/SOURCES.md` and `sources/common/ATTRIBUTIONS.md`. Never copy copyrighted textbooks or exam banks.
- **Brand & legacy keys**: User-facing brand and domain are **Poliglotta** (`poliglotta.org`). Keep legacy package names (`@poliglotta/*`) and browser storage keys (`polyglotta.*`) untouched.
- **Language separation & strict missing markers**:
  - Keep **student UI language** (`polyglotta.ui`), **explanation language** (`polyglotta.explain.en.v1`), and **studied language** independent and persisted across pages.
  - Never silently fall back to English as if translated — show explicit clickable missing-translation badges (`⚠ Missing <LOCALE> · Click to suggest`).
- **Guest-first study**: Keep guest study, local JSON progress backup, Anki TSV export, and `/downloads/` open-dataset access working with zero account required.
- **Append-only IDs**: Never rewrite or delete existing IDs in `content/en/ids.log`.
- **No `innerHTML`**: Never render user or editorial content as HTML anywhere in `scripts/ui/`, `scripts/studio/`, `scripts/landing/`, or `apps/admin/`. Always use DOM APIs (`createElement`, `textContent`, `replaceChildren`).
- **Astro zero-JS theory pages**: Keep static theory pages generated by `apps/site` (`Base.astro`) free of non-JSON `<script>` tags (enforced by `apps/site/test/build.test.ts`).
- **Landing isolation invariant**: `dist/index.html` must **not** contain private admin strings (`/Guida admin|Revisione|Proposte|Scorecard|bozz|polyglotta-editor|<script[^>]*id="data"/i`).
- **Atomic dataset exports**: Write generated SQLite/JSON files in `scripts/dev/export-datasets.mjs` atomically via temp file + rename.

## Architecture & Shared UI Map

| Area | Path | Responsibility |
|---|---|---|
| Shared tokens & components | `scripts/ui/tokens.css`, `components.css`, `shell.css`, `controls.css`, `html.mjs`, `assets.mjs`, `storage.js`, `locales-meta.js`, `theme-init.js` | Palette + CEFR tokens, `[data-level]` mapping, sticky shell, unified `<select>` styles, shared browser-safe HTML/SVG/footer + Node CSS loader, storage/API/session primitives, locale flags & missing badges |
| Course catalog & switcher | `scripts/ui/courses.mjs` | Canonical list of target courses, native frameworks, `readyLevels`, `getCourseMeta`, `getPlannedCourses`, and header `Corso:` switcher |
| Account & sharing UI | `scripts/ui/account.js` | Email-free signup/login (`username` + `password` + `PG-...` recovery code), cloud auto-sync, avatar level rings |
| Landing & course data | `scripts/landing/` | Home catalog (`render.mjs`), German course data (`german-preview.mjs`) feeding the unified Studio engine |
| Study studio & level hub | `scripts/studio/client.js`, `level-hub.js`, `question-ui.js`, `assessment-banks.mjs`, `ui-strings.js`, `rich-content.js`, `level-modules.mjs`, `studio.css`, `build.mjs` | 4-card Level Hub (Grammar, Vocabulary, Immersive Listening, Assessments), multi-format interactive question UI + provenance capsules, framework-agnostic assessment bank validator & telemetry, localized studio copy, rich Markdown renderer + Web Speech TTS, search, Anki TSV, versioned backup |
| Local Admin / Teacher Console | `scripts/studio/admin-server.mjs`, `portal.js`, `portal.css`, `versions.js` | Role-gated 5-tab console (`LOCAL_AUTO_LOGIN=1` in `./0_start.sh`), WYSIWYG editor, version timeline, `303` logout |
| Cloud Admin Worker & D1 | `apps/admin/` | Auth/recovery, rate limiting, `/api/health`, progress sync, leaderboard, weighted voting, verdicts, revisions, `/api/agent/*` |
| Static Astro site | `apps/site/` | Zero-JS static theory pages and Vitest test suite (`apps/site/test/`) |
| Tracker & Scorecard | `scripts/dev/tracker.mjs`, `docs/tracker.sqlite`, `docs/SCORECARD.md` | Public SQLite index built from Studio sources, revision history and review evidence |
| Dataset Exporter | `scripts/dev/export-datasets.mjs`, `scripts/dev/downloads.css` | Generates `dist/downloads/` JSON, SQLite, manifest, and flip-card schema guide |
| Provenance & Licenses | `LICENSE`, `docs/LICENSE.md`, `docs/LICENSE-CONTENT.md`, `sources/common/ATTRIBUTIONS.md`, `sources/<iso>/SOURCES.md` | Dual MIT + CC BY 4.0 licensing and linguistic/frequency-list attributions |

## Reusable Scripts & Verification

```bash
./0_start.sh                                # Start both home (4173) and admin (8791) — optional: --home / --admin
npm run verify                              # Full gate: studio + audit + validate + typecheck + i18n + Vitest + audit:public + CSS drift checks
npm run tracker:sync                        # Rebuild docs/tracker.sqlite and docs/SCORECARD.md
npm run tracker:status                      # Print compact KPI summary
npm run tracker:next -- --kind rich         # Query next un-enriched lessons, vocab/listening gaps, or open tasks
npm run tracker:missing -- --locale de      # Query missing/stale lesson translations in docs/tracker.sqlite
npm run admin:seed-demo                     # Seed local demo learner/admin accounts for testing
npm run export:datasets                     # Regenerate dist/downloads/ JSON, SQLite, manifest, and guide page
npm run assessment:stats                    # Per-course × per-level × per-type question coverage and gaps
npm run assessment:check                    # Validate all sources/<iso>/assessments/*.json banks
npm run assessment:init -- --lang <iso>     # Scaffold provenance-separated assessment banks for a course
npm run catalog:sync                        # Append new IDs into packages/core/src/progress-catalog-v1.ts
npm run catalog:check                       # Verify append-only slots and full coverage in progress catalog
npm run release:sync-tags -- --dry-run      # Preview semantic-release tag alignment after history rewrites
npm run screenshots -- --out <dir>          # Chromium desktop and mobile captures with OS color preferences
npm run audit:public                        # Scan tracked files for local paths, emails, keys, or secret files
npm run admin:agent-token create            # Mint scoped advisory-only Bearer token (pg_agent_...)
npm run db:export / npm run db:import       # Three local simulation tables only. See docs/DATABASE.md.
```

## Git, Identity & Safety Rules

- Use English **Conventional Commits** compatible with `semantic-release` (`feat:`, `fix:`, `docs:`, `chore:`, etc.).
- Commit focused changes locally only; **never push, publish, change repository visibility, delete remote refs/repos, deploy Cloudflare resources, or configure paid services without explicit user permission**.
- After modifying `docs/tracker.sqlite` inputs or `scripts/dev/tracker.mjs`, run `npm run tracker:sync` and include both `docs/tracker.sqlite` and `docs/SCORECARD.md` in the commit.
- Verify responsive layouts and RTL support when changing UI styles or controls.
- Use RFC 2606 example domains (`example.org`, `example.com`) for any placeholder email in code or docs.
