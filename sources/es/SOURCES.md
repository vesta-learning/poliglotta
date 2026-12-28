# Spanish Course (`es`) — Sources, Provenance & A1 Syllabus Skeleton

Status: **Planned (`ready: false`)** — not yet published in the Studio engine.

## Licensing & Provenance

All original lesson explanations, examples, and exercises authored for Poliglotta will be licensed under **CC BY 4.0** (`docs/LICENSE-CONTENT.md`). No copyrighted textbooks, exam banks, or NonCommercial corpora (`CC BY-NC-*`) may be copied into `content/es/` or public exports.

| Area | Reference | License / Scope |
|---|---|---|
| Framework | Council of Europe — CEFR Companion Volume | Reference descriptors only (structure & level goals) |
| Core frequency list | FrequencyWords Spanish (`hermitdave/FrequencyWords`, OpenSubtitles derived) | CC BY-SA 4.0 — frequency ordering reference only; glosses & examples written fresh |
| Grammar scope cross-check | Plan Curricular del Instituto Cervantes (PCIC) — public syllabus index | Structural topic reference only (no copied text) |
| Calibration research (private only) | `UniversalCEFR/caes_es`, `hablacultura_es`, `kwiqiz_es` | `CC BY-NC-4.0` — see `docs/universalcefr-rights.json`; never redistributed |

## Unpublished A1 DAG Skeleton

1. `es-pronouns` — Subject pronouns (`yo`, `tú`, `usted`, `él/ella`, …)
2. `es-ser` — `ser` (identity, origin, profession) *(req: `es-pronouns`)*
3. `es-estar` — `estar` (location & temporary states) *(req: `es-ser`)*
4. `es-gender-articles` — Noun gender & definite/indefinite articles (`el/la`, `un/una`)
5. `es-plurals` — Regular plural formation *(req: `es-gender-articles`)*
6. `es-present-ar` — Regular `-ar` present tense *(req: `es-pronouns`)*
7. `es-present-er-ir` — Regular `-er` / `-ir` present tense *(req: `es-present-ar`)*
8. `es-negation-questions` — Negation with `no` & basic `¿…?` questions *(req: `es-present-er-ir`)*
9. `es-numbers-time` — Numbers 0–100, clock time, days *(req: `es-ser`)*
10. `es-hay` — Existence with `hay` vs `está` *(req: `es-estar`, `es-gender-articles`)*

## First A1 Pilot Lesson (Draft)

- File: [`a1-pilot-lesson.json`](a1-pilot-lesson.json) (`id: es-ser`, `level: A1`, `status: draft`, `ready: false`, `license: CC-BY-4.0`)
- Scope: subject pronouns & `ser` present tense, profession article rule, summary table, 4 original examples, 6 four-option MCQs with accepted variants and structured bilingual IT/EN feedback.
- Remains **unpublished** (`ready: false` in `scripts/ui/courses.mjs`) pending human teacher review.
