# Japanese Course (`ja`) — Sources, Provenance & N5/A1 Syllabus Skeleton

Status: **Planned (`ready: false`)** — not yet published in the Studio engine.

## Licensing & Provenance

All original lesson explanations, examples, and exercises authored for Poliglotta will be licensed under **CC BY 4.0** (`docs/LICENSE-CONTENT.md`). No copyrighted textbooks, JLPT past exam papers, or NonCommercial corpora may be copied into `content/ja/` or public exports.

| Area | Reference | License / Scope |
|---|---|---|
| Native framework | JLPT N5–N1 (with approximate CEFR correspondence) | Structural level goals only; zero copied exam items |
| CEFR alignment reference | Council of Europe — CEFR Companion Volume | Reference descriptors only (A1 correspondence) |
| Core frequency reference | FrequencyWords Japanese (`hermitdave/FrequencyWords`, OpenSubtitles derived) | CC BY-SA 4.0 — frequency ordering reference only; glosses & examples written fresh |
| Dictionary / reading reference | Original kana + romaji glosses written fresh for Poliglotta | CC BY 4.0 |

## Unpublished N5 / A1 DAG Skeleton

1. `ja-pronouns` — Personal pronouns (`わたし`, `あなた`, `さん` suffix) & script orientation
2. `ja-wa-desu` — Topic particle `は` (`wa`) & polite copula `です` (`desu`) *(req: `ja-pronouns`)*
3. `ja-negation-questions` — Polite negative `ではありません` & question particle `か` *(req: `ja-wa-desu`)*
4. `ja-demonstratives` — Demonstratives (`これ` / `それ` / `あれ`, `この` / `その` / `あの`) *(req: `ja-wa-desu`)*
5. `ja-no-particle` — Possession & modification with `の` (`no`) *(req: `ja-wa-desu`)*
6. `ja-arimasu-imasu` — Existence with `あります` / `います` & `に` location *(req: `ja-wa-desu`)*
7. `ja-masu-present` — Polite verb forms (`ます` / `ません`) & direct object `を` *(req: `ja-pronouns`)*
8. `ja-i-adjectives` — `い`-adjectives (affirmative & negative polite) *(req: `ja-wa-desu`)*
9. `ja-na-adjectives` — `な`-adjectives with `です` *(req: `ja-i-adjectives`)*
10. `ja-numbers-time` — Basic counters, clock time & days of the week *(req: `ja-masu-present`)*

## First A1 Pilot Lesson (Draft)

- File: [`a1-pilot-lesson.json`](a1-pilot-lesson.json) (`id: ja-wa-desu`, `level: N5`, `cefrApprox: A1`, `status: draft`, `ready: false`, `license: CC-BY-4.0`)
- Scope: topic particle `は` (`wa`) vs `わ`, polite copula `です` / `ではありません` / `ですか`, summary table, 4 original kana+romaji examples, 6 four-option MCQs with accepted variants and structured bilingual IT/EN feedback.
- Remains **unpublished** (`ready: false` in `scripts/ui/courses.mjs`) pending human teacher review.
