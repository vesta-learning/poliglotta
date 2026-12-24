# English (`en`) — Sources & Provenance

- **Language code (ISO 639-1):** `en`
- **Framework:** `CEFR` (`A1`–`C2`, 180 grammar objectives)
- **Last updated:** `2026-12-24`
- **License of original Poliglotta content:** [CC BY 4.0](../../docs/LICENSE-CONTENT.md)
- **Master attribution register:** [`sources/common/ATTRIBUTIONS.md`](../common/ATTRIBUTIONS.md)
- **Detailed legacy editorial notes (IT):** [`sources/en/README.md`](README.md)

## 1. Grammar Curriculum Provenance

- **Syllabus order & dependencies:** `sources/en/rules.csv` (34 A1, 36 A2, 33 B1, 32 B2, 25 C1, 20 C2 objectives).
- **A1 authored lessons & question banks:** `content/en/taxonomy/`, `content/en/questions/`, and bilingual explanations under `content/en/in/{it,en}/taxonomy/`.
- **A2–C2 pilot cards, practice banks & applications:** `sources/en/pilot/*.json`, `sources/en/practice/*.txt`, `sources/en/application/*.txt`, `sources/en/scenarios.txt`, and `sources/en/assessment.json`.
- **Scope benchmarks consulted (comparison only):**
  - Council of Europe CEFR & Companion Volume (2018, p. 143 for C2 propositional precision)
  - Cambridge *English Grammar Profile* introduction
  - British Council *LearnEnglish*, Test-English (A1–C1), TrackTest CEFR grammar checklist

## 2. Vocabulary & Frequency List Provenance

Core vocabulary cards rendered in the 3-card Level Hub (`scripts/studio/level-modules.mjs`) are currently populated for **A1 (40 words)** and **A2 (20 words)**.

- **Selection references:**
  - **New General Service List (NGSL) 1.2** — Browne, C., Culligan, B., & Phillips, J. (`https://www.newgeneralservicelist.com`, **CC BY-SA 4.0**)
  - **FrequencyWords (OpenSubtitles 2018)** — Hermit Dave (`https://github.com/hermitdave/FrequencyWords`, MIT code / **CC BY-SA 4.0** lists)
- **Authorship:** All learner glosses (`it`, `en`), part-of-speech labels, and example sentences are newly written for Poliglotta. No raw third-party wordlist file is copied into the repo without ShareAlike tagging.

## 3. Immersive Listening Resources (A1–C2)

- **A1:** Original TTS dialogues (`At the café`, `Meeting a new colleague`) + links to [BBC Learning English](https://www.bbc.co.uk/learningenglish/) and [VOA Learning English](https://learningenglish.voanews.com/).
- **A2:** [British Council A2 Listening](https://learnenglish.britishcouncil.org/skills/listening/a2-listening), [BBC 6 Minute English](https://www.bbc.co.uk/learningenglish/english/features/6-minute-english).
- **B1:** [British Council B1 Listening](https://learnenglish.britishcouncil.org/skills/listening/b1-listening), [NPR Short Wave](https://www.npr.org/podcasts/510351/short-wave).
- **B2:** [British Council B2 Listening](https://learnenglish.britishcouncil.org/skills/listening/b2-listening), [TED-Ed Lessons](https://ed.ted.com/).
- **C1:** [British Council C1 Listening](https://learnenglish.britishcouncil.org/skills/listening/c1-listening), [TED Talks](https://www.ted.com/talks).
- **C2:** [BBC Radio 4 Podcasts](https://www.bbc.co.uk/sounds/podcasts), [NPR Planet Money](https://www.npr.org/sections/money/).

### Supplementary media and film selection (2026-12-24)

These are optional, link-only recommendations. CEFR film placements are editorial estimates for selected scenes with English subtitles as needed. Films are commercially copyrighted; the catalog links identify titles and do not guarantee free playback. Learners need lawful access through their own provider.

| Level | Film (IMDb title page) | Suggested listening focus | Supplementary audio/video (publisher page) |
| --- | --- | --- | --- |
| A1 | [Finding Nemo (2003)](https://www.imdb.com/title/tt0266543/) | Short, visually supported exchanges and everyday words | [British Council: Starting Out](https://learnenglish.britishcouncil.org/free-resources/general/video-series/starting-out) |
| A2 | [Toy Story (1995)](https://www.imdb.com/title/tt0114709/) | Simple requests, feelings and descriptions | [ELLLO](https://www.elllo.org/) beginner recordings |
| B1 | [The Terminal (2004)](https://www.imdb.com/title/tt0362227/) | Travel and practical interaction | [British Council: Word on the Street](https://learnenglish.britishcouncil.org/free-resources/general/video-series/word-street) |
| B2 | [The King's Speech (2010)](https://www.imdb.com/title/tt1504320/) | Formal dialogue, speech rhythm and register | [British Council: Britain is GREAT](https://learnenglish.britishcouncil.org/free-resources/general/video-series/britain-great) |
| C1 | [The Social Network (2010)](https://www.imdb.com/title/tt1285016/) | Rapid conversational exchanges, argumentation | [BBC Learning English](https://www.bbc.co.uk/learningenglish/) |
| C2 | [Tinker Tailor Soldier Spy (2011)](https://www.imdb.com/title/tt1340800/) | Implicit meaning, idiomatic dialogue and accents | [BBC Radio 4 Podcasts](https://www.bbc.co.uk/sounds/podcasts) |

Advanced film recommendations may contain adult themes and strong language. Publisher rights and editorial selection references are recorded in [the master register](../common/ATTRIBUTIONS.md#english-media-and-oer-reference-leads).

### Open educational resource leads

Use the OER directory and workbook entries in the master register as editorial references and external study links. These are discovery leads for future A1–C2 content work; any proposed import requires checking the specific edition, attribution and rights of embedded material first.

## 4. Rich Content Authoring Invariants (`content/en/in/{it,en}/`)

When enriching English A1 Markdown files for `scripts/studio/rich-content.js`:

1. **Preserve line 1** (used as the lesson lead by `scripts/dev/review-english.mjs`).
2. **Preserve every existing `> ` example line verbatim** and do **not** add new lines starting with `> ` (`apps/site/test/portal.test.ts` enforces `examples.size === 92` and `quotes('it') === quotes('en')`).
3. Use Markdown tables (`| ... |`), lists (`- ...` / `1. ...`), `###` subheadings, inline formatting (`**bold**`, `*italic*`, `` `code` ``), and **standalone** callout lines (`[!TIP]`, `[!NOTE]`, `[!WARNING]`, `[!COMPARE]` — without a leading `> `).
4. After editing, run `npm run tracker:sync && npm run verify`.

## 5. Verification Notes

- A1–C2 content includes AI-assisted drafts undergoing ongoing human teacher review (see live review counts in [`docs/SCORECARD.md`](../../docs/SCORECARD.md)).
- Only items marked `status: reviewed` publish into the static Astro theory pages (`apps/site`).

## Local pronunciation builds

[eSpeak NG](https://github.com/espeak-ng/espeak-ng) (GPL-3.0-or-later) synthesizes original lesson examples and vocabulary during the build. [LAME](https://lame.sourceforge.io/) (LGPL) optionally encodes the output. Only generated audio is served. No executable or voice database is bundled.

The additional English A1–C2 vocabulary cards, glosses, examples and A1 practice items are original Poliglotta material (CC BY 4.0). Levels are editorial estimates pending review.

## English A1 explanation translation drafts

The German, Spanish and French drafts for `be-positive`, `be-negative` and `be-questions` adapt Poliglotta's own English explanations and preserve their English example lines. Original source: [Poliglotta English A1 explanations](https://github.com/vesta-learning/poliglotta/tree/main/content/en/in/en/taxonomy/foundations), CC BY 4.0. Reuse scope: translated explanations and adapted summary tables under `sources/en/translations/`; no third-party textbook material. These AI-assisted drafts require human linguistic review and remain unpublished as reviewed theory.

## Assessment research

[Cambridge Exams via UniversalCEFR](https://huggingface.co/datasets/UniversalCEFR/cambridge_exams_en), Xia, Kochmar and Briscoe (2016), CC BY-NC-SA 4.0. Bibliographic reference only. No passages, exam questions or answer keys imported. See [UniversalCEFR](../../docs/UNIVERSALCEFR.md) for all corpus credits, review and calibration requirements.
