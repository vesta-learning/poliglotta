# Chinese Course (`zh`) — Sources, Provenance & HSK 1/A1 Syllabus Skeleton

Status: **Planned (`ready: false`)** — not yet published in the Studio engine.

## Licensing & Provenance

All original lesson explanations, examples, and exercises authored for Poliglotta will be licensed under **CC BY 4.0** (`docs/LICENSE-CONTENT.md`). No copyrighted textbooks, HSK past exam papers, or NonCommercial corpora may be copied into `content/zh/` or public exports.

| Area | Reference | License / Scope |
|---|---|---|
| Native framework | HSK 3.0 · Levels 1–6 (with approximate CEFR correspondence) | Structural level goals only; zero copied exam items |
| CEFR alignment reference | Council of Europe — CEFR Companion Volume | Reference descriptors only (A1 correspondence) |
| Core frequency reference | FrequencyWords Simplified Chinese (`hermitdave/FrequencyWords`, OpenSubtitles derived) | CC BY-SA 4.0 — frequency ordering reference only; glosses & examples written fresh |
| Pinyin & tone notes | Standard Hanyu Pinyin with tone marks written fresh for Poliglotta | CC BY 4.0 |

## Unpublished HSK 1 / A1 DAG Skeleton

1. `zh-pronouns` — Personal pronouns (`我`, `你`, `他`/`她`, plural `-们`) & tones overview
2. `zh-shi` — Copula `是` (`shì`), negation `不是` (`bú shì`) & `吗` questions *(req: `zh-pronouns`)*
3. `zh-hen-adjectives` — Linking adjectives with `很` (`hěn`) without `是` *(req: `zh-shi`)*
4. `zh-you-mei` — Possession & existence with `有` / `没有` *(req: `zh-pronouns`)*
5. `zh-de-particle` — Possessive & modifier particle `的` (`de`) *(req: `zh-shi`)*
6. `zh-demonstratives` — Demonstratives (`这`, `那`) & measure word `个` *(req: `zh-shi`)*
7. `zh-numbers-time` — Numbers 0–100, clock time, dates & days *(req: `zh-demonstratives`)*
8. `zh-zai-location` — Location & existence with `在` (`zài`) *(req: `zh-you-mei`)*
9. `zh-ma-wh-questions` — Question words (`什么`, `谁`, `哪儿`, `几`) *(req: `zh-shi`)*
10. `zh-xiang-yao` — Expressing wants & simple plans with `想` / `要` *(req: `zh-pronouns`)*

## First A1 Pilot Lesson (Draft)

- File: [`a1-pilot-lesson.json`](a1-pilot-lesson.json) (`id: zh-shi`, `level: HSK 1`, `cefrApprox: A1`, `status: draft`, `ready: false`, `license: CC-BY-4.0`)
- Scope: personal pronouns & `是` / `不是` (including tone sandhi `bú shì`) / `吗` questions, summary table, 4 original Simplified Chinese + pinyin examples, 6 four-option MCQs with accepted variants and structured bilingual IT/EN feedback.
- Remains **unpublished** (`ready: false` in `scripts/ui/courses.mjs`) pending human teacher review.
