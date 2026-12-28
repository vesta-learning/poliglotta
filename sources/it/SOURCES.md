# Italian Course (`it`) — Sources, Provenance & A1 Syllabus Skeleton

Status: **Planned (`ready: false`)** — not yet published in the Studio engine.

## Licensing & Provenance

All original lesson explanations, examples, and exercises authored for Poliglotta will be licensed under **CC BY 4.0** (`docs/LICENSE-CONTENT.md`). No copyrighted textbooks, exam banks, or incompatible corpora may be copied into `content/it/` or public exports.

| Area | Reference | License / Scope |
|---|---|---|
| Framework | Council of Europe — CEFR Companion Volume | Reference descriptors only (structure & level goals) |
| Core frequency list | FrequencyWords Italian (`hermitdave/FrequencyWords`, OpenSubtitles derived) | CC BY-SA 4.0 — frequency ordering reference only; glosses & examples written fresh |
| Basic lexicon cross-check | Nuovo Vocabolario di Base (metadata reference only) | Topic/level prioritization only; zero copied definitions |
| Calibration research (held pending SA review) | `UniversalCEFR/merlin_it` | `CC BY-SA 4.0` — see `docs/universalcefr-rights.json`; excluded from CC BY 4.0 downloads |

## Unpublished A1 DAG Skeleton

1. `it-pronouns` — Subject pronouns & formal `Lei`
2. `it-essere` — `essere` (identity, origin, descriptions) *(req: `it-pronouns`)*
3. `it-avere` — `avere` (possession, age, states) *(req: `it-pronouns`)*
4. `it-articles` — Noun gender & articles (`il/lo/la/l'`, `un/uno/una`)
5. `it-plurals` — Regular noun plurals (`-o/-i`, `-a/-e`, `-e/-i`) *(req: `it-articles`)*
6. `it-present-are` — Regular `-are` verbs *(req: `it-pronouns`)*
7. `it-present-ere-ire` — Regular `-ere` / `-ire` verbs *(req: `it-present-are`)*
8. `it-negation-questions` — Negation with `non` & intonation questions *(req: `it-present-ere-ire`)*
9. `it-ce-ci-sono` — Existence with `c'è` / `ci sono` *(req: `it-essere`, `it-articles`)*
10. `it-numbers-time` — Numbers 0–100, clock time, days *(req: `it-essere`, `it-avere`)*

## First A1 Pilot Lesson (Draft)

- File: [`a1-pilot-lesson.json`](a1-pilot-lesson.json) (`id: it-essere`, `level: A1`, `status: draft`, `ready: false`, `license: CC-BY-4.0`)
- Scope: subject pronouns & `essere` present tense, summary table, 4 original examples, 6 four-option MCQs with accepted variants and structured bilingual IT/EN feedback.
- Remains **unpublished** (`ready: false` in `scripts/ui/courses.mjs`) pending human teacher review.
