# Poliglotta — Architecture, Invariants & Contracts

This document is the single authoritative blueprint for developers and autonomous agents working on **Poliglotta** (`poliglotta.org`). Every invariant listed here is a hard contract: preserve it when adding features, content, languages, or refactors.

---

## 1. Canonical Page Names

Use these exact names in code, reviews, issues, and documentation:

| Page Name | URL / Path | Owner File(s) | Purpose |
|---|---|---|---|
| **Landing** | `/` (`dist/index.html`) | `scripts/landing/render.mjs`, `home.css` | Public language picker and entry point. |
| **Portal** | `/en/`, `/de/` | `scripts/landing/render.mjs`, `scripts/landing/german-preview.mjs` | Course hub displaying CEFR levels (`A1`–`C2`). `german-preview.mjs` supplies structured German data to the unified Studio engine. |
| **Learning Path** | `/en/a1/` … `/en/c2/` | `scripts/studio/client.js`, `studio.css`, `build.mjs` | Stage-grouped chapter map, lesson reader, quizzes, exams, Anki/backup tools. |
| **Review / Admin Console** | Local private build or `/admin` | `scripts/studio/portal.js`, `portal.css`, `versions.js`, `admin-server.mjs`, `apps/admin/` | Role-gated editorial review, courses overview, reports/proposals queue, tools, and admin user management. |

---

## 2. The 5 Decoupled Layers

Keep changes strictly inside one layer whenever possible so modifying content, styling, scoring, or API contracts never breaks unrelated layers.

| Layer | Paths | Responsibility | Dependency Rule |
|---|---|---|---|
| **1. Design System (Style Only)** | `scripts/ui/tokens.css`, `shell.css`, `controls.css`, `components.css`, `brand.mjs`, `reading-dock.js`, `theme-init.js` | Shared palette tokens, light/dark themes, sticky header/footer, floating bottom-left dock (UI language flag + theme toggle), base controls, and reusable `.pg-*` primitives (cards, pills, badges, kbd hints, progress bars, toasts, buttons, inputs). | Zero business logic or content dependencies. Loaded by Landing, Portal, Learning Path, Console, Downloads, and Astro parity-checked by `npm run verify`. |
| **2. Content & Curriculum (Data Only)** | `content/`, `sources/` (incl. `sources/<iso>/assessments/`), `locales/`, `packages/schema`, `packages/content`, `packages/validate`, `packages/core/src/progress-catalog-v1.ts` | Pure structured language data (YAML/JSON/MD), CEFR/JLPT/HSK/TRKI taxonomy, provenance-separated assessment banks (CC BY 4.0 vs research-only), append-only IDs (`content/en/ids.log` & `progress-catalog-v1.ts`), 15+ UI locales, and schema validators. | Zero DOM or server dependencies. Adding items, chapters, or languages regenerates stages, exams, and downloads without UI edits. |
| **3. Core Pedagogical & Scoring Engine** | `packages/core` (`reputation.ts`, `cc-verify.ts`, `progress-bitmap.ts`, …), `scripts/studio/stages.js`, `session.js`, `scorecard.js`, `rotation.js`, `assessment.js`, `assessment-banks.mjs` | Stage topology & sorting, answer grading, spaced repetition, placement, versioned backup migration (`migrateProgressBackup`), lossless `PGZ1.`/`PGB1.`/`PGB2.` progress codecs, language-/framework-agnostic assessment bank validation & telemetry, Elo/crowd/2-hop chained-trust scoring, and CC BY 4.0 provenance verification. | Pure functions only — zero DOM, fetch, or storage calls inside core modules. |
| **4. Identity, Roles, Moderation & Agent API** | `apps/admin/` (`schema.sql`, `src/index.ts`, `src/routes/*`) | Cloudflare Workers + D1 backend: auth/recovery, progress sync, weighted voting, teacher verdicts, revision history + rollback, user management, contributor translator tokens, and scoped LLM agent APIs. | Single source of truth for accounts, roles, permissions, and audit trails. |
| **5. Thin Frontend Surfaces** | `scripts/landing/*`, `scripts/studio/client.js`, `level-hub.js`, `question-ui.js`, `portal.js`, `versions.js`, `scripts/ui/account.js`, `apps/site/*` | Rendering layers (4-card Level Hub, interactive multi-format question UI with provenance capsules & didactic feedback, Review Console, Landing) that consume Layer 1 styles, Layer 2 data, Layer 3 pure logic, and Layer 4 APIs. | Never duplicate grading, permission checks, or raw CSS palette values here. |

---

The [local editorial revision plan](PIANO_EDITORIALE.md) proposes extending the generated tracker with field dependencies and per-locale work. Git holds course sources. SQLite indexes the repository. Private decisions remain in the authorized review system until explicitly reconciled with a source revision.

## 3. Hard Invariants

1. **Public / Private Isolation**:
   - Never commit credentials, tokens, personal email addresses, local filesystem paths, `.env*` files, private SQLite databases, or unreviewed drafts.
   - `dist/index.html` (which inlines `scripts/ui/account.js`) must never contain private admin strings (`/Guida admin|Revisione|Proposte|Scorecard|bozz|polyglotta-editor|<script[^>]*id="data"/i`, enforced by `apps/site/test/portal.test.ts`).
2. **No `innerHTML`**:
   - Never inject user or editorial content via `innerHTML`. Always use DOM APIs (`createElement`, `textContent`, `replaceChildren`).
3. **CSS Token Parity**:
   - All shared palette tokens live in `scripts/ui/tokens.css` and match `apps/site/src/stili/globale.css` (enforced by `npm run verify`).
   - `scripts/studio/build.mjs`, `scripts/landing/render.mjs`, and `scripts/landing/german-preview.mjs` must all load `tokens.css`, `shell.css`, and `controls.css`.
4. **Learning Path Stage Ordering & Triple Layout** (`scripts/studio/stages.js`, `client.js`, `studio.css`):
   - `chapterStages()` (pure module in `scripts/studio/stages.js`) groups chapters by prerequisite dependencies and sorts entries (optional numeric `chapterMeta[chapter].priority` / `.order` ascending, tie-broken by lesson count descending) before `client.js` computes `displayOrder`.
   - Therefore, card numbers (`01..N`), visual reading order, and the right-hand `Contents` sidebar always match 100%.
   - Stages with exactly 3 chapters render with `.chapters-grid.triple`: the first two longest cards sit side-by-side on row 1, and the third card (`.span-two`) spans `grid-column: span 2` on row 2 (collapsing to `grid-column: auto` on narrow screens).
   - Studio keeps one browser history entry per view, preserving the previous scroll offset. Answers and rerenders stay in the current entry. Returning to a chapter test resumes the active attempt. Replaced attempts return to grammar. Level selection lives in the course catalog.
   - English chapter tests use two dedicated items and two rotating practice items per lesson. The level final retains exam indices 2 and 3. Older backups with one or two questions per lesson remain valid. German uses the available dedicated items.

5. **Review / Admin Console UX Contracts** (`scripts/studio/portal.js`, `versions.js`, `editor-fields.js`, `portal.css`, `build.mjs`):
   - **Review navigation** — The header logo opens the staff hub. Details disclose identifiers, chapter, exercise type and priority. Editing preserves scroll position and keeps the evaluation card (`1–5`, note, `Sbagliato`, `Giusto`) visible in a locked, disabled state with an explanatory banner until edits are saved or cancelled. Only an explicit history request jumps to the timeline.
   - **Word-like WYSIWYG Editor & Inline Title**: Rich-text fields (`it`, `en`, `es`, `prompt`, `example`) render as live `contenteditable` `.wysiwyg-editor` surfaces backed by hidden `<textarea>` controls. Untouched fields never overwrite `dataset.initial` on mount. No `Anteprima` toggle, no verbose browser-draft banner, and no manual JSON `Backup e ripristino` UI inside the editor panel. Both `Lezione` records and exercises edit `Titolo` directly in `.review-inline-title-slot` at the top of the card while exercise prompts are labeled `Traccia`.
   - **Multi-Blank (`multi-gap`) Support**: The editor includes `+ Inserisci spazio (___)` and automatically transitions between single-blank (`Risposta corretta` + `Opzioni / distrattori` / optional distractors) and per-blank cards (`Spazio #1`, `Spazio #2`, …) whenever `Traccia` has 2+ `___` slots. Backed by Layer 2 Zod schema (`SchemaMultiCompletamento`), Layer 3 grading/packing (`correggi` with `esitiSpazi`, `scriviPack` masking `blanks`), and `rendi-domanda.ts`.
   - **Authoring New Items (`+ Nuovo elemento`)**: Staff can create new draft lessons or exercises (single-blank, multi-blank, `error-id`, `production`) directly from the review strip, persisted locally in `localStorage` and `POST /items/new` (`local_draft_items` in `admin-server.mjs`).
   - **Per-Field Quick Look-Back**: Every editable field uses `attachFieldTracker` to display `● Modificato · Vedi originale` whenever its value differs from the pre-edit snapshot, allowing field-level inspection and one-click restore (`↺ Ripristina originale`).
   - **Independent revisions** — Saving requires changed content and a reason. The edit event carries no verdict and leaves the existing status and note untouched. Giusto and Sbagliato remain primary review actions. Other statuses and notes live in a disclosure.
   - **Redesigned Version History Timeline**: `.version-timeline` displays version cards (`vN · Attuale` … `v0 · Originale`) with verdict badges, human timestamps, expandable diffs, and `↺ Riparti da questa versione` to repopulate all editor fields and draft a new revision.
   - **Language Comparison**: Up to 2 `<select>` pickers (`Confronta con:`), both empty by default, never auto-opened, mutually excluding duplicate selections.
   - **Equidistant 1–5 Status Pills**: The 5 active verdicts (`verdicts.slice(1)`) fill a 5-column grid with keyboard numbers `1`–`5`; clicking the active pill or pressing `0` resets to `Da leggere`.
   - **Safe Keyboard Shortcuts**: `G` (correct), `X` (incorrect), `E` (toggle edit), `1`–`5` (status), `0` (reset), `Esc` (close drawer / exit edit), `←` / `→` (navigate). Disabled while typing in inputs, textareas, selects, or `contenteditable` elements (except `Esc`).
   - **Language Picker Separation**: Top-right `Corso:` selector switches the course under review and preserves the active tab via `currentTabHash()`. Bottom-left circular flag picker switches UI/explanation language.
   - **Unified 2-Column Courses Grid**: Both English and Deutsch render 6 CEFR cards (`A1 | A2`, `B1 | B2`, `C1 | C2`) in `.portal-courses-grid`. Empty preview levels show an `In preparazione` badge with no broken links.
   - **Clean Logout**: `POST /logout` in `scripts/studio/admin-server.mjs` clears the session cookie and returns `303` redirecting to `HOME_URL` (default `http://127.0.0.1:4173/`).
6. **Role & Agent Isolation**:
   - The `Utenti` tab (`#tab-users`) is accessible to administrators and moderators. Moderators have read-only access. Administrators assign multiple roles via `ruoli` while `ruolo` retains the highest assigned role for compatibility. All users can study. Administrator, teacher and editor roles enable review actions.
   - The review entry opens six CEFR level cards. Coverage counts distinct published record IDs with at least one current reviewer verdict, divided by the total records in that level. Weighted confidence averages the per-record reliability scores over **evidenced items only** (items with at least one verdict or weighted crowd vote) and displays `Unverified (0 rated)` instead of neutral `50%` when no evidence exists. Empty levels are disabled; unavailable metrics are reported explicitly. The cloud level hub uses the same published ID-to-level index and verdict metrics for the selected course. Its priority queue lists up to 50 records with votes or verdicts, filterable by CEFR level. The separate queue metrics cover the displayed queue only.
   - Votes use the higher of individual credibility (or Elo-adjusted credibility for contributions) and the strongest assigned role's weight. Role weights are student 1, contributor and moderator 1.5, teacher, editor and administrator 3. Role weights are never added together. A reviewer earns no voter reward or trust-chain bonus from their own verdict. Five independently confirmed aligned votes earn the contributor role for students. Reliability combines positive and negative weighted votes, the latest verdict per reviewer weighted by 3 (superseding their vote on the same item), and a symmetric prior of 2 on each side. The percentage is positive evidence divided by all evidence, rounded to the nearest integer.
   - Deleting a user via `DELETE /api/admin/users/:id` refuses self-deletion (`400`) and deleting other admins (`403`). It performs a hard delete only if no FK-referenced history exists; otherwise it anonymizes the account and appends a `suspend` event to preserve audit history.
   - Advisory agent tokens (`pg_agent_*`) never authenticate as human sessions.
   - Moderation agent tokens (`moderation:read`, `moderation:write`) can audit users/activity, roll back revisions (prefixed `[agent:<name>]`), grant bounded XP/credibility bonuses (`xp_delta` integer `-500..1000`, `credibility_delta` `-0.5..0.5`), and promote non-admin roles — they can **never** promote to `admin` or modify an existing `admin` account (`403`).
   - Contributor translator tokens issued via `POST /api/me/translator-token` are strictly scoped to `translations:read,translations:write` and forbidden to `student` (`403`). All submitted drafts require separate human approval.
7. **Guest-First Study, Longevity & Versioning Contract**:
   - Guest study, local JSON backup, Anki TSV export, and `/downloads/` work without an account.
   - **Append-only IDs**: Never rewrite or delete existing IDs in `content/en/ids.log` or reorder/delete slots in `packages/core/src/progress-catalog-v1.ts` (retired IDs stay as `null` tombstones; enforced by `npm run catalog:check` inside `npm run verify`).
   - **Versioned backups & migrations**: Local single-course JSON backups carry `schemaVersion` (`BACKUP_SCHEMA_VERSION`) and pass through `migrateProgressBackup()` in `scripts/studio/session.js` before validation/merge. Multi-course footer exports (`scripts/landing/progress.js`) emit `polyglotta-progress-collection-1` dynamically across all `polyglotta.studio.*` keys (preserving `scores`, `tests`, `attempts`, `pending`, `first`, `applications`, `schedule`, `testHistory`, `bookmarks`, `readiness`, and `vocab`). Readiness bank IDs (`pg-*`) are passed via `extraQuestionIds` to `previewProgressImport()`/`mergeProgress()`.
   - **Multi-language assessment integrity**: Every `sources/<iso>/assessments/*.json` bank is validated by `npm run assessment:check` inside `npm run verify` and indexed into `docs/tracker.sqlite` (`question_type_stats`), `docs/SCORECARD.md`, and the Admin Scorecard.
   - Dataset exports in `scripts/dev/export-datasets.mjs` and catalog updates in `scripts/dev/build-progress-catalog.mjs` write atomically via temp file + rename.

---

## 4. Role & Agent Scope Contract Matrix

| Actor / Scope | Study & Sync | Submit Reports / Votes | Issue Translator LLM Token | Review Console (`Revisione` / `Coda` / `Strumenti`) | Manage Users (`Utenti`) | Promote to `admin` | Rollback Revisions |
|---|---|---|---|---|---|---|---|
| Guest | Local only | Read/local | No | No | No | No | No |
| `student` | Cloud sync | Yes | No (`403`) | No | No | No | No |
| `contributor` | Cloud sync | Yes | Yes (`translations:read/write`) | No | No | No | No |
| `moderator` | Cloud sync | Yes | No | Reports, contributions and tools | Read user activity | No | No |
| `teacher` / `editor` | Cloud sync | Yes | Yes (`translations:read/write`) | Yes | No (`403`) | No | No |
| `admin` | Cloud sync | Yes | Yes | Yes | Yes | Yes (via admin API) | Yes |
| Agent: default (`reports:read`, `records:read`, `reviews:read/write`) | No | Advisory only | No | No | No (`403`) | No (`403`) | No (`403`) |
| Agent: `translations:read/write` | No | No | No | Draft submissions only | No (`403`) | No (`403`) | No (`403`) |
| Agent: `moderation:read/write` | No | Audit read | No | Read activity | Non-admin promote & bounded bonus | No (`403`) | Yes (audited) |

---

## 5. API Contract Reference (`apps/admin`)

| Group | Method & Path | Auth / Scope | Behavior |
|---|---|---|---|
| Local review | `GET /verdicts?record_id=…`, `POST /verdicts` | Authenticated local staff | GET returns the latest verdict and `base_verdict_id` (`empty` before first save). When POST includes that baseline, stale first saves and changes after reset return 409 with current and proposed payloads. The main loopback console captures this baseline when a record opens, preserves both payloads on 409 and permits only explicit refresh/retry. Legacy clients remain supported. |
| Cloud content | `GET/PUT /api/items/:slug`, `GET/PUT /api/questions/:slug` | Bearer (`admin` or `editor`) | GET returns the stored record with an `ETag` revision hash. On PUT, `editor` edits are queued as HTTP `202` proposals for independent review; `admin` writes check `If-Match` / `base_revision` and return HTTP `409` (`conflict`, `base_revision`, `current_revision`, `current`, `proposed`) on stale revisions. Wired in the Editorial Console via `createCloudContentSync` / `saveCloudContentWithConflict` (`showContentConflict`). |
| Auth | `POST /api/auth/register`, `login`, `recover`, `logout`, `invite`, `register-invite` | Public / Bearer | Email-free or email accounts, 30-day sessions, one-time recovery codes. |
| Self | `GET /api/me`, `PUT/POST /api/me/profile`, `GET/PUT/POST /api/me/progress` | Bearer (any user) | Account details, profile links, cloud progress sync. |
| Cloud progress restore | `GET /api/me/progress` | Bearer (any user) | Current response wraps saved data in `payload` plus `updated_at`; account clients also accept legacy direct/progress maps and encoded envelopes. Restore preserves existing study snapshots and ignores responses from a previous session. Per-entry merging and safe concurrent uploads remain separate work. |
| Self LLM | `POST /api/me/translator-token` | Bearer (contributor, teacher, editor or admin) | Issues personal `pg_agent_` token scoped to `translations:read,translations:write`. |
| Self Personal LLM | `POST /api/me/contrib-token`, `GET /api/me/contrib-tokens`, `POST /api/me/contrib-tokens/:id/revoke` | Bearer (any user, incl. `student`) | Issues/lists/revokes personal `pg_pat_` token for Codex/LLM community contributions. |
| Contrib Pipeline | `GET /api/contrib/guide`, `GET /api/contrib/tasks`, `POST /api/contrib/submit`, `GET /api/contrib/submissions`, `POST /api/contrib/submissions/:id/vote`, `POST /api/contrib/submissions/:id/decision` | Public (`guide`) / `pg_pat_*` or session / teacher, editor or admin (`decision`) | CC BY 4.0 batch validation, weighted crowd voting, teacher verdict settling author + voters + Elo + 2-hop trust chain. |
| Review confidence | `GET /api/review/verdict?record_id=x&record_id=y`, local `GET /verdicts/confidence` | Reviewer or authenticated local staff | Up to 100 record IDs per request. Returns `items` with weighted vote totals, latest reviewer verdict totals, and `reliability_score`. |
| Reputation Ledger | `GET /api/reputation/me`, `GET /api/reputation/ledger` | Bearer (session or `pg_pat_*`) | Returns `reputation`, `elo` (`rating`, `matches`, `wins`, `losses`, `chain_bonus`, `vote_weight`), and append-only event ledger. |
| Admin Users | `GET /api/admin/users?q=` | Bearer (admin or moderator) | Lists users with `ruoli`, legacy `ruolo`, `trusted`, `suspended`, `xp`, `level`. |
| Admin Users | `POST /api/admin/users/:id/role` | Bearer (`admin`) | Updates assigned roles via `ruoli` or legacy `ruolo`. |
| Admin Users | `GET /api/admin/users/:id/activity` | Bearer (admin or moderator) | Returns `content_revisions`, `teacher_verdicts`, `editorial_changes`. |
| Admin Users | `DELETE /api/admin/users/:id` | Bearer (`admin`) | Hard-deletes clean users; anonymizes + suspends users with FK history. |
| Admin Editors | `GET /api/editors`, `POST /api/editors/:id` | Bearer (`admin`) | Suspend or reinstate accounts via append-only `editor_events`. |
| Admin Revisions | `GET /api/revisions`, `POST /api/revisions/:id/rollback` | Bearer (`admin`) | Lists revisions and restores `prev_payload` with reason. |
| Agent Advisory | `GET /api/agent/manifest`, `GET /api/agent/reports`, `GET/POST /api/agent/reviews` | `pg_agent_*` | Advisory-only non-binding reviews. |
| Agent Translations | `GET/POST /api/agent/translations` | `translations:read/write` | Reads approved source items; submits pending drafts for human review. |
| Agent Moderation | `GET /api/agent/users`, `GET /api/agent/users/:id/activity` | `moderation:read` | Lists users and inspects revisions/verdicts/editorial changes. |
| Agent Moderation | `POST /api/agent/revisions/:id/rollback`, `.../users/:id/promote`, `.../users/:id/bonus` | `moderation:write` | Audited rollback, non-admin promotion, bounded XP/credibility adjustment. |

### Concurrent Draft Edits & Conflict Recovery (HTTP 409)
- **Local review verdicts (`base_verdict_id` / `current_verdict_id`)**: When a record opens in the loopback Editorial Console, `localVerdicts.capture()` fetches the latest `base_verdict_id` (`empty` before the first save). Submitting a verdict sends that baseline; if another tab or reviewer changed the verdict meanwhile, the server returns HTTP `409` with both `current` and proposed payloads and `showVerdictConflict()` displays them side by side without overwriting either.
- **Cloud D1 content (`ETag` / `If-Match` / `base_revision` / `current_revision`)**: When a signed-in staff session opens a record, `cloudContent.capture()` fetches the latest `ETag` from `/api/items/:slug` or `/api/questions/:slug`. Saving calls `saveCloudContentWithConflict()`, sending both `If-Match: "<rev>"` and `base_revision`. If the remote revision hash changed, D1 returns HTTP `409` containing `{ conflict: true, base_revision, current_revision, current, proposed }`, and `showContentConflict()` keeps both payloads safely rendered as text until the reviewer explicitly chooses **Refresh comparison** (`GET` new `ETag`) and **Save my version** (retry with the refreshed baseline).
- **Zero silent overwrites**: Both dialogs keep user drafts in local version history, never auto-retry a conflicting write, support all 15 UI locales (including Arabic RTL), and keep every payload escaped via DOM `textContent`.

---

## 6. Status Ledger & Remaining Milestones

### Completed & Verified
- Learning Path stage sorting inside `chapterStages()` before `displayOrder` and 2+1 `.chapters-grid.triple` layout.
- Review Console overhaul: fixed top-right `Modifica`/`Annulla modifica` toggle, zero auto-scroll, select-based language comparison (up to 2), equidistant 1–5 status pills, `G`/`X`/`E`/`1–5`/`0`/`Esc`/`←`/`→` shortcuts, logout SVG icon, `Corso:` label & tooltip.
- Word-like WYSIWYG editor (`versions.js`): live `contenteditable` editing, plain-text paste, inline lesson title editing, per-field modified dot + quick look-back + restore original, mandatory edit reason, manual JSON backup/restore removed.
- Staff users can open the Dashboard from the study header and return to study through a dedicated link. The study session remains active.
- Admin User Management tab (`Utenti`, admin write and moderator read access + `activity` + safe `DELETE`/anonymize APIs).
- Contributor self-service LLM translator token (`POST /api/me/translator-token` + account dialog UI) and scoped LLM moderation API (`moderation:read/write`).
- Shared Design System components stylesheet (`scripts/ui/components.css`) wired into Landing, Portal, Learning Path, Review/Admin Console, and Downloads; duplicated pill, badge, kbd, progress bar, and toast rules removed from `studio.css` and `portal.css`.
- Contributor LLM translation workflow end-to-end: locale-filtered `GET /api/agent/translations?locale=<code>`, batch CLI `scripts/dev/translation-agent.mjs` (`manifest`, `jobs --locale`, `submit`, `submit-batch`), human approval in `/api/editorial/decision`, and automatic `+25 XP` / `+0.02` credibility reward to the token owner.
- Automated architectural contract tests (`apps/site/test/contracts.test.ts`).
- Full Editorial Authoring Studio overhaul: `multi-gap` schema/grading/pack/UI support, shared `scripts/studio/editor-fields.js` helpers, editable exercise `Titolo` / `Traccia`, unified `.editor-submit-panel` (required reason) with red-flash validation, redesigned `.version-timeline` with `↺ Riparti da questa versione`, `+ Nuovo elemento` authoring persisted via `GET/POST /items/new`, and deduplicated `portal.css`.
- Multi-format, provenance-separated assessment & durability hardening: `scripts/studio/assessment-banks.mjs` (framework-agnostic validator & telemetry), `sources/en/assessments/poliglotta-en.json` (180 original CC BY 4.0 English items across `A1`–`C2` with bilingual 4-step didactic feedback) separated from `universalcefr-en.json` (default-deny, `learner_display_allowed: false`), `scripts/studio/question-ui.js` (zero-DOM-HTML renderer for 4-option MCQ, drag/click & inline-select `multi-gap`, typed `gap`, and clickable-token `error-id`), Readiness Hub (`Quick 25`/`Standard 50`/`Full 100`, `Fresh`/`Set A–C`), `question_type_stats` in SQLite/SCORECARD/Admin Scorecard, versioned backup migrator (`BACKUP_SCHEMA_VERSION` + `migrateProgressBackup()` + dynamic multi-course collection export), and CI-enforced `assessment:check` + append-only `catalog:check`.
- Infrastructure hardening & Rich Content Engine: D1-backed fixed-window rate limiting (`apps/admin/src/rate-limit.ts`) on `/api/auth/register`, `login`, `recover`, and `/api/reports`, `GET /api/health` readiness check, security headers (`X-Content-Type-Options`, `Referrer-Policy`), local demo account seeder (`npm run admin:seed-demo`), debounced automatic cloud sync (`poliglotta:progress` + non-destructive login pull) and local Admin console launch in `scripts/ui/account.js`, unified English/German studio (`A1`–`C2` with preserved level on course switch, single `Studia` button, disabled empty levels, `session-banner` resume/discard, global `Ctrl+K` curriculum search, end-of-chapter/level progression bridges), and zero-`innerHTML` rich content engine (`scripts/studio/rich-content.js`) supporting tables, lists, callouts, safe figures, inline formatting, and Web Speech pronunciation across Studio and Admin Console.

### Interface translation suggestions

On Downloads and Roadmap, a missing string opens a suggestion dialog. Registered learners
submit through the community API with their session. For assisted batches, use a personal
contribution token from the account panel and declare the tool in provenance. Never share
the account password or session with an agent.

Use `kind=translation`, `course=ui`, a `ui.downloads.*` or `ui.roadmap.*` target,
and `fields.source` plus `fields.text`. The current D1 schema requires a CEFR level,
so these records use A1 as a compatibility value. They have no teaching level.
A different teacher, editor or admin reviews proposals in the staff translation tab.
Retrieve accepted entries through `GET /api/contrib/submissions?course=ui&status=approved`.
Check each original against the current source, then apply approved strings together
in a reviewed localization change. Approval alone never changes the static site.

### Contributor LLM Translation Workflow (4 Steps)
1. **Issue personal token**: A `contributor` (or staff user) opens the account dialog → **Dona token LLM (Traduzioni)** → **Genera token traduttore** (`POST /api/me/translator-token`, scoped strictly to `translations:read,translations:write`).
2. **Fetch missing items for one language**:
   `POLIGLOTTA_AGENT_TOKEN=pg_agent_... node scripts/dev/translation-agent.mjs jobs --locale hi`
3. **Submit translations** (single or array via stdin; always stored as `pending`, never auto-published):
   `POLIGLOTTA_AGENT_TOKEN=pg_agent_... node scripts/dev/translation-agent.mjs submit-batch < drafts.json`
4. **Human approval & automatic reward**: An admin/reviewer approves the draft via `/api/editorial/decision`. The contributor automatically receives `+25 XP`, `+0.02` credibility, and `+1 teacher_agreements`.

### Remaining Milestones (One Feature at a Time)
| Milestone | Area | Definition of Done | Priority |
|---|---|---|---|
| **A. Cloud Admin Deploy** | `apps/admin` + Cloudflare D1 | `staff.poliglotta.org` live with D1 migrations, CORS, backup schedule, and rate limiting on registration/reports. Single login across Landing, Courses, and Console. | **P0** |
| **B. English A1 Editorial QA & Pilot Calibration** | `content/en/`, `sources/en/assessments/` | 100% of English A1 lessons, didactic explanations, and exam pools reviewed by human teachers with zero critical open reports; pilot calibration run on learner cohorts. | **P1** |
| **E. Full Multi-Language Course Parity** | `content/de/`, `content/es/`, ... | Remove remaining `de` preview branches so every CEFR course runs through the exact same data-driven build pipeline as English. | **P2** |

### Learning leagues and exercise codes

Profile learning points use synchronized Studio progress across languages. Each lesson with a score of at least 95% earns one point, each chapter test five, and each level final ten. A grade advances every 25 points, through five grades each in copper, bronze, silver, gold and platinum. Every language badge requires all lessons, chapter tests and final assessments at 95% or above in all six CEFR levels. Assessment history counts qualifying attempts. Contribution XP remains a separate reputation measure. Exercises display their existing question code (or the chapter-exam slug and index) in quizzes and results. Paste an exact exercise code into Studio search to open the individual exercise, including links across available levels and courses.

### Assessment reference policy

Use [UniversalCEFR](UNIVERSALCEFR.md) as the first reference inventory for evaluating language difficulty. Text-level CEFR labels do not establish question difficulty, answer correctness, learner mastery or exam equivalence. Keep existing quizzes available as practice during calibration. Hold back generated additions until reference coverage, rights and human review have been documented. Separate reference and learner samples, freeze a held-out evaluation set and version each approved bank before rollout. The active [Kanban](kanban.json) records acceptance criteria under the `cefr-` IDs.

The shared level hub shows lessons, vocabulary, external listening and assessments. Total completion counts activities, independently of pass marks. Media cards only link out. No remote players, streaming files or film artwork are required.
