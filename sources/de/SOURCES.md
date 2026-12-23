# German (`de`) — Sources & Provenance

- **Language code (ISO 639-1):** `de`
- **Framework:** `CEFR` (`A1`–`C2`; 5 starter A1 grammar lessons active, A2–C2 planned)
- **Last updated:** `2026-12-23`
- **License of original Poliglotta content:** [CC BY 4.0](../../docs/LICENSE-CONTENT.md)
- **Master attribution register:** [`sources/common/ATTRIBUTIONS.md`](../common/ATTRIBUTIONS.md)

## 1. Grammar Curriculum Provenance

- **Current location:** `scripts/landing/german-preview.mjs` (feeds the exact same unified Studio engine as English via `buildGermanCourses(...)` in `scripts/studio/build.mjs`).
- **Planned migration:** Move full A1–C2 German syllabus into `sources/de/rules.csv` and `content/de/` mirroring English once A1 expands beyond the 5 starter lessons.
- **Reference standards consulted (editorial scope only):**
  - Council of Europe — *CEFR Companion Volume* (`https://www.coe.int/en/web/common-european-framework-reference-languages`)
  - *Profile Deutsch* — structural reference for German A1–C2 scope

## 2. Vocabulary & Frequency List Provenance

Core vocabulary cards rendered in the 3-card Level Hub (`scripts/studio/level-modules.mjs`) currently cover **A1 (16 words)**.

- **Selection references:**
  - **Goethe-Institut — *Start Deutsch 1 / A1 Wortliste*** (`https://www.goethe.de/en/spr/kup/prf/prf/sd1/inf.html`, reference only — zero copied excerpts)
  - **FrequencyWords (OpenSubtitles 2018 — German)** — Hermit Dave (`https://github.com/hermitdave/FrequencyWords`, MIT code / **CC BY-SA 4.0** wordlists)
- **Authorship:** All learner glosses (`it`, `en`), grammatical gender articles (`der`/`die`/`das`), and example sentences are authored originally for Poliglotta.

## 3. Immersive Listening Resources

- **A1:** Original slow TTS dialogues (`Im Café`, `Sich vorstellen`) + external links to:
  - [Deutsche Welle — Nicos Weg (A1)](https://learngerman.dw.com/en/nicos-weg/c-36519789) (DW, linked only)
  - [Slow German](https://slowgerman.com/) (linked only)
- **A2–C2:** Pending expansion; query gaps with `npm run tracker:next -- --kind listening --course de`.

## 4. Verification Notes

- Current German A1 lessons and vocabulary cards are starter AI-assisted drafts (`status: preview`) awaiting full native German teacher review.
- Keep `richIt`/`richEn` tables, lists, and callouts synchronized whenever adding German lessons so `docs/tracker.sqlite` stays accurate.

## Local pronunciation builds

[eSpeak NG](https://github.com/espeak-ng/espeak-ng) (GPL-3.0-or-later) synthesizes original lesson examples and vocabulary during the build. [LAME](https://lame.sourceforge.io/) (LGPL) optionally encodes the output. Only generated audio is served. No executable or voice database is bundled.
