# Poliglotta — Assessment & Progress Guide

A learner-friendly reference describing how Poliglotta structures chapter checks, final level tests, exercise rotation, scoring denominators, and offline progress backups. Every rule below matches the live studio engine (`scripts/studio/assessment.js`, `scripts/studio/session.js`, `scripts/studio/rotation.js`, `scripts/studio/scorecard.js`, and `scripts/studio/client.js`).

> **Note:** All Poliglotta scores describe your practice history inside the browser. They are formative self-study indicators and do not certify an official CEFR level.

## 1. Practice, Chapter Checks, and Final Level Assessments

Poliglotta separates formative lesson practice from checkpoint assessments so you can practise freely without spoiling test items:

| Mode | Scope | How the queue is built | Default size |
| --- | --- | --- | --- |
| **Lesson practice** (`practice`) | Single lesson | Pulls from the lesson's practice bank via `practice()`, prioritizing unseen items and rotating formats | Up to `10` items (or full bank if smaller) |
| **Review errors** (`review`) | Pending topics (`state.pending`) | Up to `5` pending topics, `2` items per topic | Up to `10` items |
| **Scheduled review** (`scheduled`) | Due calendar topics | Up to `5` due topics from the fixed review calendar, `2` items per topic | Up to `10` items |
| **Chapter check** (`chapter`) | Single chapter | `2` dedicated exam items per lesson (`exam[slug]` indices `0` and `1`) + rotated practice items to reach `4` items per lesson | `lessons × 4` (for English; non-English courses currently use up to `2` dedicated exam items per lesson) |
| **Final level test** (`final`) | Entire level | Both final-only exam items per lesson (`exam[slug]` indices `2` and `3`) + extra questions rotated across lessons and exercise families without duplicates | `max(100, lessons × 2)` (fallback: full level practice bank when a level has fewer than `4` exam items per lesson) |

Placement assessments (`sample()` and `assess()` in `scripts/studio/assessment.js`) also evaluate both multiple-choice and typed items separately: a level passes when overall accuracy reaches at least `85%` (with typed items present) or `80%` (multiple-choice only), and each question category (multiple-choice vs. typed) individually meets `80%`. If a chapter has at least `3` placement questions, includes at least `1` typed item, and all are answered correctly, its lessons can be credited.

## 2. Final-Only Assessment Items vs. Practice Pools

Each lesson that ships a full exam bank provides **4 dedicated exam items** (`exam[slug]`):

- **Indices `0` and `1`** — reserved for **chapter checks** (`chapterQueue` in `scripts/studio/session.js`).
- **Indices `2` and `3`** — **final-only items**, reserved exclusively for the **final level test** (`finalQueue` in `scripts/studio/assessment.js`).

Keeping indices `2` and `3` out of lesson practice and chapter checks ensures your final level test always contains fresh, unseen items alongside rotated questions from the broader bank. During both chapter checks and final tests, multiple-choice option order is randomly flipped (`flip: Math.random() < 0.5`).

## 3. How Exercise Families Rotate Across Attempts

To prevent memorizing a single sentence or question format, Poliglotta rotates items across attempts using three mechanisms:

1. **Exposure-first selection (`practice()` in `scripts/studio/session.js`)**: Questions are grouped by how many times you have attempted them (`state.attempts[q.id]`). Unseen questions (`0` attempts) are always picked before previously attempted ones.
2. **Family and format balancing**:
   - When items share a `family` ID (for example, template variants generated in `scripts/studio/practice.mjs` or grouped A1 base patterns via `a1Families()`), the scheduler spreads selections across different **families** first, and within ties prefers question **formats** (`task` or `type`, such as `mcq`, `gap`, `order`, `transform`, or `error-id`) you have practised less often in the current session.
   - When items do not declare a `family`, they are round-robined across formats (`task || type`).
   - In **final level tests**, extra items beyond the `2` final-only questions per lesson are drawn round-robin across lessons and `family` groups without padding with duplicates. (An error is thrown if a level lacks enough unique questions to reach `max(100, lessons × 2)`.)
3. **Fixed spaced review calendar (`scripts/studio/rotation.js`)**: After practice, topics enter a fixed review ladder of **`1`, `3`, `7`, `14`, and `30` days** (marked in code as fixed intervals for practice rather than a calibrated memory model).
   - Completing a **scheduled** review correctly advances the topic one step (capped at `30` days).
   - Answering any question wrong in a session returns the topic to immediate review (`state.pending`) and resets its step to `0`.
   - For long-term retention tuned by FSRS, export Poliglotta TSV decks to Anki (see `/anki-guide/`).

## 4. Score Denominators & Mastery Rules

Understanding how Poliglotta displays scores and progress:

- **Last test wins for displayed scores**:
  - `state.scores[slug]` stores the **most recent** practice score as `"<correct> / <total>"` (for English, denominator `10`; for other courses, `min(10, lesson.questions.length)`).
  - `state.tests[chapter]` stores the **most recent** chapter check score (denominator `chapterLessons × 4` for English, or legacy/non-English `chapterLessons × 2` / `chapterLessons`).
  - `state.tests.final` stores the **most recent** final level test score (denominator `max(100, totalLessons × 2)`, with backup compatibility for legacy `totalLessons × 2` and `totalLessons`).
- **Completed lessons count once**: On your progress scorecard (`studyReport()` in `scripts/studio/scorecard.js`), a lesson is counted as practised once `state.scores[slug]` exists. Chapter readiness triggers the next chapter test once every lesson in that chapter has a score and no `state.tests[chapter]` has been recorded yet.
- **First-encounter & delayed accuracy (`evidence()` in `scripts/studio/scorecard.js`)**:
  - Only the **first recorded attempt** for each practice ID is saved (`state.first[id] = { at, ok }`), without storing the text you typed.
  - **Correct on first encounter** looks at up to `20` recent question groups (by `family` or `id`) with complete evidence and reports how many were answered right on the very first try.
  - **Correct after a delay** checks only groups where a *new* variant was attempted at least **`7` days** (`7 × 86,400,000 ms`) after the first encounter, using up to `20` recent groups.
- **Unscored activities**: Situational scenarios (`In context`) and standalone rule applications (`Apply the rule`) are tracked separately (`state.applications[slug]` stores `{ revision, ok }`) and never alter lesson, chapter, or final test scores.

## 5. Provenance Capsules & Physical Bank Separation

Every English assessment question and didactic feedback card displays a compact provenance capsule in its corner:

- **`Poliglotta`** — original Poliglotta item (`CC BY 4.0`) from `sources/en/assessments/poliglotta-en.json` (`180` multi-format items: `30` per CEFR level `A1`–`C2`), dedicated curriculum exam items (`sources/en/assessment.json` and `sources/en/practice/*.txt`), or practice pools.
- **`UniversalCEFR`** — reserved for future author-approved partner/research items stored separately in `sources/en/assessments/universalcefr-en.json`. Under the current default-deny rights matrix (`docs/universalcefr-rights.json`), `learner_display_allowed` is `false` and `0` UniversalCEFR items are redistributed in public `CC BY 4.0` builds.

### Interactive Question Formats (`scripts/studio/question-ui.js`)

| Format | Interaction | Skill Bucket |
| --- | --- | --- |
| **4-option `mcq`** | Single choice with `A`/`B`/`C`/`D` badges and per-distractor notes | Recognition |
| **`multi-gap` (`mode: "select"`)** | Inline `<select>` dropdown per blank inside the sentence | Recognition |
| **`multi-gap` (`mode: "bank"`)** | Drag-and-drop (or 1-click/tap) word chips into numbered blanks, with distractor chips | Controlled |
| **`order`** | Click-to-assemble sentence chunks with removable answer tray | Controlled |
| **`gap` / `multi-gap` (`mode: "type"`)** | Inline typed input(s) directly inside the sentence with cue pills | Production |
| **`error-id`** | Click the wrong token in the sentence and type its correction | Production |

### Level Readiness Modes & Subsets

Inside each level's **Assessments** view and the **English Placement Test** (`/en/placement/`):

- **Studio Level Readiness**: `Quick check` (`25` items), `Level exam` (`50` items, recommended), and `Full final` (`100` items), with subset modes **`Fresh mix`** (unseen-first) and deterministic partitioned subsets **`Set A`**, **`Set B`**, and **`Set C`**.
- **Readiness Threshold**: **`Ready`** requires at least **`85%` overall** and at least **`80%` on active items** (controlled drag/order + written production). Scores between `70%–84%` (or `≥ 85%` with active accuracy `< 80%`) are labelled **`Almost ready`**.
- **Placement Test (`/en/placement/`)**: Choose `Quick` (`60` items), `Standard` (`120` items), `Full` (`180` items), or a focused **Single-level check (`30` items)** for any CEFR band `A1`–`C2`, all ending with structured 4-step didactic feedback (*Why it works*, *Common trap*, *Key rule*, *Quick tip*).

## 6. Local JSON Backup & Privacy (Zero Account Required)

Guest study works completely offline with no account required. Your browser stores per-level progress locally under `polyglotta.studio.<level>.v1` (English) or `polyglotta.studio.<course>.<level>.v1` (other courses).

To move or safeguard your progress, open **My progress → Progress backup** and choose **Save JSON** / **Import JSON**.

### What the backup JSON includes
Produced by `backup()` in `scripts/studio/session.js` with format tag `polyglotta-<course>-<level>-1` and `schemaVersion` (`BACKUP_SCHEMA_VERSION`, currently `1`):
- `scores` — latest practice score per lesson
- `tests` — latest chapter check and final test scores
- `attempts` — per-question attempt counts (including Readiness assessment bank IDs such as `pg-*`)
- `pending` — topics queued for immediate mistake review
- `first` — first-attempt timestamps and pass/fail booleans (for first-encounter & 7-day delayed stats)
- `applications` — latest revision-scoped result for rule-application items
- `schedule` — fixed review-calendar timestamps and interval steps (`0`–`4`)
- `vocab`, `testHistory`, `bookmarks`, `readiness` — optional fields included when present

### Versioned migration & multi-course exports
- Every import passes through `migrateProgressBackup()` in `scripts/studio/session.js` before validation: legacy v1 files without `schemaVersion` migrate transparently, and future incompatible `schemaVersion` values are rejected cleanly without touching local data.
- Multi-course footer exports (`scripts/landing/progress.js`) emit `polyglotta-progress-collection-1` dynamically across all `polyglotta.studio.*` keys (including `vocab`, `testHistory`, `bookmarks`, and `readiness`), so learners can archive all studied languages in one file.

### What stays strictly on your device
- Typed answers and raw drafts
- Any paused/active quiz session (`state.run`)
- Reading/UI preferences (theme, font size, UI language, explanation language)

### Safe merge rules (`mergeProgress()`)
When you import a JSON backup (or a multi-course `polyglotta-progress-collection-1` export):
- The entire file is schema-validated before anything is modified (format tag, valid lesson slugs, valid score denominators, integer bounds, and safe timestamps). Invalid files are rejected without touching local data.
- **Local scores take precedence** on conflict (`{ ...file.scores, ...state.scores }` and `{ ...file.tests, ...state.tests }`).
- Attempt counts keep the maximum (`Math.max`), pending review topics are unioned, first-attempt records keep the earliest timestamp, and schedule timings keep the most recent timestamp.
- An imported file cannot alter course content, preferences, or an in-progress quiz session.
