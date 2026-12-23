# Guide: Adding a New Study Language & Sourcing Standards

This guide is for contributors and AI/LLM agents who want to add a **brand-new study language** (from scratch) or expand an existing course in Poliglotta.

## 1. Official Target Languages & Proficiency Frameworks

Poliglotta focuses on a curated catalog of **9 target study languages**, each using its **native internationally recognized proficiency framework**:

| Code | Language | Framework | Levels |
| --- | --- | --- | --- |
| `en` | English | CEFR | `A1`, `A2`, `B1`, `B2`, `C1`, `C2` *(live)* |
| `de` | Deutsch (German) | CEFR | `A1` *(preview)*, `A2`–`C2` |
| `it` | Italiano (Italian) | CEFR | `A1`–`C2` |
| `es` | Español (Spanish) | CEFR | `A1`–`C2` |
| `fr` | Français (French) | CEFR | `A1`–`C2` |
| `pt` | Português (Portuguese) | CEFR | `A1`–`C2` |
| `ru` | Русский (Russian) | TRKI (ТРКИ) | `Элементарный (A1)`, `Базовый (A2)`, `ТРКИ-1 (B1)`, `ТРКИ-2 (B2)`, `ТРКИ-3 (C1)`, `ТРКИ-4 (C2)` |
| `ja` | 日本語 (Japanese) | JLPT | `N5`, `N4`, `N3`, `N2`, `N1` |
| `zh` | 中文 (Chinese) | HSK | `HSK 1`–`HSK 6` (or HSK 3.0 mapping) |

> **Important:** Never force European CEFR labels (`A1`–`C2`) onto non-European frameworks without documenting the official mapping. For Russian (`TRKI`), Japanese (`JLPT`), and Chinese (`HSK`), display the native level code prominently and note the approximate CEFR equivalence only as secondary metadata.

---

## 2. Mandatory Source Attribution (`SOURCES.md`)

Every new language **must** include a `content/<iso>/SOURCES.md` file documenting where the syllabus order, grammar scope, and level assignments come from. **Do not copy copyrighted textbook prose or exam banks verbatim.** Use open reference standards and write original explanations and example sentences.

### Template for `content/<iso>/SOURCES.md`

```markdown
# <Language> Curriculum Sources & Provenance

- **Language code (ISO 639-1):** `<iso>`
- **Framework:** `CEFR` | `TRKI` | `JLPT` | `HSK`
- **Last updated:** `YYYY-MM-DD`
- **License of authored content:** Same as repository license (original text only)

## Primary Syllabus References
- **Level descriptors & can-do statements:** <Title, Organization, URL>
  - Example (English CEFR): Council of Europe — *Common European Framework of Reference for Languages (CEFR) Companion Volume*
  - Example (English syllabus): *English Grammar Profile* (Cambridge, reference for level placement)
- **Grammar order & prerequisites:** <Reference grammar / university syllabus / official exam blueprint>

## Level-by-Level Provenance
- **Level 1 (`A1` / `N5` / `HSK 1` / `Элементарный`):**
  - Topics covered: ...
  - Reference used: ...
- **Level 2 (...):**
  - ...

## Verification Notes
- What has been reviewed by a human fluent speaker?
- Which parts are AI-drafted and awaiting native/teacher review?
```

### Reference Standards by Language (Recommended Starting Points)
- **English (`en`) / German (`de`) / Italian (`it`) / Spanish (`es`) / French (`fr`) / Portuguese (`pt`):**
  - Council of Europe CEFR Companion Volume (official descriptors)
  - Language-specific open inventories (e.g., *Profile Deutsch*, *Plan Curricular del Instituto Cervantes*, *Referentiel FLE*, *Quadro di riferimento per la lingua italiana*)
- **Russian (`ru`):**
  - Official TRKI (Test of Russian as a Foreign Language / ТРКИ) standards (Ministry of Science and Higher Education / St. Petersburg State University / Pushkin Institute)
- **Japanese (`ja`):**
  - Official JLPT (Japan Foundation / JEES) test specifications + open grammar references
- **Chinese (`zh`):**
  - Official HSK (Chinese Testing International / Center for Language Education and Cooperation) vocabulary and grammar syllabus

---

## 3. Repository Structure for a New Language

Keep all language data normalized and compatible with **dataset schema v1** (`schema_version: 1`):

```text
content/<iso>/
  SOURCES.md              # Mandatory provenance & framework mapping
  <level>/                # e.g., a1/, n5/, hsk1/
    ...                   # Original lessons, explanations, exercise pools
sources/<iso>/            # Optional split banks for upper levels (pilot/, practice/, application/)
locales/<iso>.json        # Interface strings (must contain ZERO "⚑" placeholders)
```

---

## 4. Workflow for Local Contributors & AI Agents

1. **Research & Document First:**
   - Choose one target language from Section 1.
   - Create `content/<iso>/SOURCES.md` listing the official framework and syllabus references.
2. **Start Small (Minimum Viable Level):**
   - Build **Level 1** first (`A1`, `N5`, `HSK 1`, or `ТРКИ Элементарный`) with at least 5–10 well-structured lessons, bilingual explanations (`en` + one native/interface language), and MCQ exercises.
3. **Keep Output Normalized (`schema_version: 1`):**
   - Ensure every lesson has: `slug`, `chapter_it`/`chapter_en`, `order`, `status` (`preview` or `draft`), `title_*`, `body_*`, `prerequisites`, and `questions[]`.
   - Ensure dataset exports (`scripts/dev/export-datasets.mjs`) include `schema_version: 1` in both JSON and SQLite `meta` table.
4. **Update UI Locales:**
   - Make sure `locales/<iso>.json` exists and passes `python3 scripts/i18n.py check`.
   - Never commit `"⚑ XX"` placeholder strings in `locales/*.json`.
5. **Verify Locally:**
   ```bash
   npm run verify
   ```
   All checks (`studio`, `validate`, `typecheck`, `vitest`, `audit:public`, and CSS token parity) must pass before opening a Pull Request.
6. **Human Review Disclaimer:**
   - Clearly mark AI-generated drafts with `status: "preview"` or `status: "draft"` in your PR description. Only human editorial review promotes items to verified public content.
