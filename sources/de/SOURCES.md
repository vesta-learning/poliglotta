# German (`de`) — Sources & Provenance

- **Language code (ISO 639-1):** `de`
- **Framework:** `CEFR` (`A1`–`C2`; 10 starter A1 grammar lessons active, A2–C2 planned)
- **Last updated:** `2026-12-24`
- **License of original Poliglotta content:** [CC BY 4.0](../../docs/LICENSE-CONTENT.md)
- **Master attribution register:** [`sources/common/ATTRIBUTIONS.md`](../common/ATTRIBUTIONS.md)

## 1. Grammar Curriculum Provenance

- **Current location:** `scripts/landing/german-preview.mjs` (feeds the exact same unified Studio engine as English via `buildGermanCourses(...)` in `scripts/studio/build.mjs`).
- **Active A1 syllabus (10 lessons, CC BY 4.0, all examples original):**
  1. `de-pronouns` — Personal pronouns (`ich`, `du`, `er/sie/es`, `wir`, `ihr`, `sie/Sie`)
  2. `de-sein` — `sein` (to be) in the present
  3. `de-articles` — Definite articles (`der`/`die`/`das`) and common plural patterns
  4. `de-v2` — V2 word order in statements, W-questions, and yes/no (V1) questions
  5. `de-negation` — `nicht` vs. `kein`
  6. `de-haben` — `haben` (to have) in the present + accusative preview
  7. `de-regular-verbs` — Regular present tense endings (`-e`, `-st`, `-t`, `-en`)
  8. `de-accusative` — Nominative vs. accusative for masculine nouns (`der → den`, `ein → einen`)
  9. `de-numbers` — Numbers 0–20 and tens pattern (`einundzwanzig`)
  10. `de-time` — Telling time (`Uhr`, `halb`, `Viertel nach / vor`, `um`)
- **Assessment separation:** Every A1 lesson ships with independent `examItems` (2 chapter assessment prompts distinct from its primary and `practice` drill prompts). `de-articles` and `de-v2` include expanded 4-item practice banks.
- **Planned migration:** Move full A1–C2 German syllabus into `sources/de/rules.csv` and `content/de/` mirroring English once A1–A2 grow further.
- **Reference standards consulted (editorial scope only):**
  - Council of Europe — *CEFR Companion Volume* (`https://www.coe.int/en/web/common-european-framework-reference-languages`)
  - *Profile Deutsch* — structural reference for German A1–C2 scope

## 2. Assessment Bank Provenance

- **Original Poliglotta bank:** `sources/de/assessments/poliglotta-de.json` (`poliglotta-de-v1`, **CC BY 4.0**, **30 original A1 items**: 10 four-option MCQs, 6 drag-bank multi-gaps, 6 select multi-gaps, 4 typed gaps, and 4 error-identification items covering all 10 active A1 slugs evenly with bilingual `it`/`en` didactic feedback).
- **Rights-gated partner slot:** `sources/de/assessments/universalcefr-de.json` (empty, `status: awaiting_author_permission`, `learner_display_allowed: false`).

## 3. Vocabulary & Frequency List Provenance

Core vocabulary cards rendered in the 3-card Level Hub (`scripts/studio/level-modules.mjs`) currently cover **A1 (56 words)** and **A2 (20 words)**.

- **Selection references:**
  - **Goethe-Institut — *Start Deutsch 1 / A1 Wortliste*** (`https://www.goethe.de/en/spr/kup/prf/prf/sd1/inf.html`, reference only — zero copied excerpts)
  - **FrequencyWords (OpenSubtitles 2018 — German)** — Hermit Dave (`https://github.com/hermitdave/FrequencyWords`, MIT code / **CC BY-SA 4.0** wordlists)
- **Authorship:** All learner glosses (`it`, `en`), grammatical gender articles (`der`/`die`/`das`), and example sentences are authored originally for Poliglotta.

## 4. Immersive Listening Resources

- **A1:** Original slow TTS dialogues (`Im Café`, `Sich vorstellen`) + 6 verified free external links in `DE_LISTENING.A1` (`scripts/studio/level-modules.mjs`):
  - [Deutsche Welle — Nicos Weg (A1)](https://learngerman.dw.com/en/nicos-weg/c-36519789) (DW, linked only)
  - [Slow German — Absolute Beginners](https://slowgerman.com/category/absolute-beginners/) (Slow German, linked only)
  - [Goethe-Institut — Mein Weg nach Deutschland](https://www.goethe.de/prj/mwd/en/index.html) (Goethe-Institut, linked only)
  - [Deutsche Welle — Deutschtrainer](https://learngerman.dw.com/en/deutschtrainer/c-56705009) (DW, linked only)
  - [Deutsche Welle — Beginners Directory](https://learngerman.dw.com/en/beginners/s-62078399) (DW, linked only)
  - [Easy German — Street Interviews](https://www.youtube.com/@EasyGerman) (Easy German, linked only)
- **A2:** 3 verified free external links in `DE_LISTENING.A2` (`scripts/studio/level-modules.mjs`):
  - [Deutsche Welle — Nicos Weg (A2)](https://learngerman.dw.com/en/nicos-weg/c-36519797) (DW, linked only)
  - [The Easy German Podcast](https://www.easygerman.org/podcast) (Easy German, linked only)
  - [Slow German — Podcast Archive](https://slowgerman.com/) (Slow German, linked only)
- **B1–C2:** Pending expansion; query gaps with `npm run tracker:next -- --kind listening --course de`.

## 5. Verification Notes

- Current German A1 lessons and vocabulary cards are starter AI-assisted drafts (`status: preview`) awaiting full native German teacher review.
- Keep `richIt`/`richEn` tables, lists, and callouts synchronized whenever adding German lessons so `docs/tracker.sqlite` stays accurate.

## Local pronunciation builds

[eSpeak NG](https://github.com/espeak-ng/espeak-ng) (GPL-3.0-or-later) synthesizes original lesson examples and vocabulary during the build. [LAME](https://lame.sourceforge.io/) (LGPL) optionally encodes the output. Only generated audio is served. No executable or voice database is bundled.

## Dictionary lookup candidates

[Wiktionary entry layout](https://en.wiktionary.org/wiki/Wiktionary:Entry_layout) and language-edition links (`https://<locale>.wiktionary.org/wiki/<lemma>`). External reference only. Original site terms and per-entry licenses apply. No dictionary text, audio or example is imported or relicensed. Check the exact sense, revision and reuse terms before recording an approved source. See [word origins](../../docs/ETIMOLOGIA.md).
