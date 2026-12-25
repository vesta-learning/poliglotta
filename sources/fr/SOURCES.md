# French Course (`fr`) — Sources, Provenance & A1 Syllabus Skeleton

Status: **Planned (`ready: false`)** — not yet published in the Studio engine.

## Licensing & Provenance

All original lesson explanations, examples, and exercises authored for Poliglotta will be licensed under **CC BY 4.0** (`docs/LICENSE-CONTENT.md`). No copyrighted textbooks, exam banks, or NonCommercial corpora (`CC BY-NC-*`) may be copied into `content/fr/` or public exports.

| Area | Reference | License / Scope |
|---|---|---|
| Framework | Council of Europe — CEFR Companion Volume | Reference descriptors only (structure & level goals) |
| Core frequency list | FrequencyWords French (`hermitdave/FrequencyWords`, OpenSubtitles derived) | CC BY-SA 4.0 — frequency ordering reference only; glosses & examples written fresh |
| Pronunciation & spelling reference | Public-domain / Wiktionary IPA metadata (checked per entry) | Metadata reference only; original example sentences |
| Calibration research (private only) | `UniversalCEFR/kwiqiz_fr`, `readme_fr` | `CC BY-NC-*` — see `docs/universalcefr-rights.json`; never redistributed |

## Unpublished A1 DAG Skeleton

1. `fr-pronouns` — Subject pronouns (`je`, `tu`, `il/elle/on`, `nous`, `vous`, `ils/elles`)
2. `fr-etre` — `être` (identity, nationality, descriptions) *(req: `fr-pronouns`)*
3. `fr-avoir` — `avoir` (possession, age, common expressions) *(req: `fr-pronouns`)*
4. `fr-articles` — Gender & articles (`le/la/l'/les`, `un/une/des`)
5. `fr-plurals` — Regular noun plurals *(req: `fr-articles`)*
6. `fr-present-er` — Regular `-er` verbs *(req: `fr-pronouns`)*
7. `fr-negation` — Basic negation `ne … pas` *(req: `fr-etre`, `fr-present-er`)*
8. `fr-questions` — Yes/no questions (`est-ce que`, intonation) *(req: `fr-negation`)*
9. `fr-il-y-a` — Existence with `il y a` *(req: `fr-articles`)*
10. `fr-numbers-time` — Numbers 0–100, clock time, days *(req: `fr-etre`, `fr-avoir`)*
