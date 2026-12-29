# Guide: Adding or Expanding a Study Language (Humans & LLMs)

This guide is the standardized blueprint for adding a **new study language** or expanding an existing course in Poliglotta so every language shares the exact same UI, design tokens, licensing, provenance, and SQLite tracking.

## 1. Official Target Languages & Proficiency Frameworks

Each target language uses its **native internationally recognized proficiency framework**:

| Code | Language | Framework | Levels |
| --- | --- | --- | --- |
| `en` | English | CEFR | `A1`, `A2`, `B1`, `B2`, `C1`, `C2` |
| `de` | Deutsch (German) | CEFR | `A1`–`C2` |
| `it` | Italiano (Italian) | CEFR | `A1`–`C2` |
| `es` | Español (Spanish) | CEFR | `A1`–`C2` |
| `fr` | Français (French) | CEFR | `A1`–`C2` |
| `pt` | Português (Portuguese) | CEFR | `A1`–`C2` |
| `ru` | Русский (Russian) | TRKI (ТРКИ) | `Элементарный (A1)` – `ТРКИ-4 (C2)` |
| `ja` | 日本語 (Japanese) | JLPT | `N5`, `N4`, `N3`, `N2`, `N1` |
| `zh` | 中文 (Chinese) | HSK 3.0 | `HSK 3.0 · 1–6` |

> **Important:** Display the native level code prominently for non-European frameworks (`TRKI`, `JLPT`, `HSK 3.0`) and keep any CEFR equivalence as secondary metadata only.

---

## 2. Mandatory Provenance (`sources/<iso>/SOURCES.md`)

Before writing lessons or vocabulary lists, document every reference in `sources/<iso>/SOURCES.md` and register shared corpora/publishers in [`sources/common/ATTRIBUTIONS.md`](../sources/common/ATTRIBUTIONS.md).

**Rules:**
- Never copy copyrighted textbooks, exam banks, or third-party transcripts.
- Use open frequency references (e.g., **NGSL 1.2** or **FrequencyWords / OpenSubtitles** — both **CC BY-SA 4.0**) for lemma selection, then author **original** glosses, definitions, and example sentences under Poliglotta's [**CC BY 4.0**](LICENSE-CONTENT.md) license.
- External listening resources are **linked out only** (never mirrored).

### Template for `sources/<iso>/SOURCES.md`

```markdown
# <Language> (`<iso>`) — Sources & Provenance

- **Language code (ISO 639-1):** `<iso>`
- **Framework:** `CEFR` | `TRKI` | `JLPT` | `HSK 3.0`
- **Last updated:** `YYYY-MM-DD`
- **License of original Poliglotta content:** [CC BY 4.0](../../docs/LICENSE-CONTENT.md)
- **Master attribution register:** [`sources/common/ATTRIBUTIONS.md`](../common/ATTRIBUTIONS.md)

## 1. Grammar Curriculum Provenance
- Official descriptors / syllabus benchmarks consulted (URL, organization, date).

## 2. Vocabulary & Frequency List Provenance
- Exact frequency list URL(s), authors, upstream license, and note confirming original glosses/examples.

## 3. Immersive Listening Resources
- Level-by-level table of original TTS dialogues and linked free external publishers.

## 4. Verification Notes
- Status of human native/teacher review vs. AI-assisted drafts (`status: preview` / `draft`).
```

---

## 3. Standardized Architecture (Never Fork Templates or CSS)

Every ready course **must** reuse the shared engine and single-source design tokens:

1. **Course catalog (`scripts/ui/courses.mjs`):** register `code`, `ready: true`, and `readyLevels: ['a1', ...]`. Empty levels stay visible in the Portal grid as disabled cards.
2. **Unified Studio engine (`scripts/studio/build.mjs`):** feed every course through `renderStudioPage` — never create a standalone HTML/CSS template per language.
3. **Single-source CSS tokens:**
   - Palette & CEFR level colors (`--cefr-a1`..`--cefr-c2`): `scripts/ui/tokens.css` (+ synced `apps/site/src/stili/globale.css`).
   - `[data-level='a1' i]`..`[data-level='c2' i]` → `--cefr-color`: `scripts/ui/components.css`.
   - All `<select>` controls: `scripts/ui/controls.css` (never add bare `select` overrides in feature stylesheets).
4. **Four-card Level Hub (`scripts/studio/level-modules.mjs`):** populate `vocabulary` (high-frequency words with original `it`, `en`, `example`), `listening` (curated external HTTPS links with stable IDs and an audio, video or film category), and `attribution` metadata pointing to `sources/<iso>/SOURCES.md`.
5. **UI Locales (`locales/<iso>.json`):** ensure zero missing keys and zero placeholder flags (`python3 scripts/i18n.py check`).

---

## 4. Rich Content Markdown Standard

Lessons are rendered safely via DOM APIs by `scripts/studio/rich-content.js` (zero raw HTML injection):

- **Subheadings:** `### Pattern overview`
- **Tables:** standard Markdown pipe tables (`| Col A | Col B |` + `|---|---|`)
- **Lists:** `- item` or `1. step`
- **Inline styling:** `**bold**`, `*italic*`, `` `code` ``
- **Callouts (standalone lines):**
  ```markdown
  [!TIP] Helpful learner memory trick.
  [!WARNING] Common mistake or false friend.
  [!NOTE] Additional grammar context.
  [!COMPARE] Contrast with the learner's native language.
  ```
- **English A1 invariant:** keep line 1 intact and **never add, edit, or delete lines starting with `> `** (`examples.size === 92`).

---

## 5. Token-Saving Workflow for LLMs & Contributors

Define stable IDs for chapters, lessons, questions and answer options. Separate text in the studied language from localized guidance. Consult the [editorial plan](PIANO_EDITORIALE.md) before extending translation coverage to new fields or locales.

Use `docs/tracker.sqlite` so you never have to scan the repository manually:

```bash
# 1. Rebuild tracker from repository sources
npm run tracker:sync

# 2. Query only the next items that need work
npm run tracker:next -- --kind rich --course en --level A1 --limit 15
npm run tracker:next -- --kind vocab --course en --limit 12
npm run tracker:next -- --kind listening --course de --limit 12
npm run tracker:missing -- --locale de --level A1 --limit 25

# 3. After making edits, sync tracker and run the full verification gate
npm run tracker:sync && npm run verify
```

All checks (`studio`, `review-english`, `validate`, `typecheck`, Python `i18n`, Vitest, `audit:public`, and CSS token/select drift checks) must pass before committing.

---

## 6. Multi-Language Assessment Banks (`sources/<iso>/assessments/`)

Every language course uses the same language- and framework-agnostic assessment engine (`scripts/studio/assessment-banks.mjs`):

```bash
# Scaffold provenance-separated banks (poliglotta-<iso>.json & universalcefr-<iso>.json)
npm run assessment:init -- --lang de --framework cefr
npm run assessment:init -- --lang ja --framework jlpt
npm run assessment:init -- --lang zh --framework hsk

# Validate every assessment bank across all languages
npm run assessment:check

# Print per-course × per-level × per-type question coverage and gaps
npm run assessment:stats
```

Keep original Poliglotta items (`CC BY 4.0`) strictly separate from UniversalCEFR research/partner items (`learner_display_allowed: false` until rights are cleared). The Studio build (`scripts/studio/build.mjs`), SQLite tracker (`question_type_stats`), `docs/SCORECARD.md`, and Admin Scorecard read the same single source of truth automatically.
