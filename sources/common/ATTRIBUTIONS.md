# Sources, Provenance & Attributions

This document is the master register of linguistic standards, frequency-list references, grammar scope benchmarks, and external listening links used across **Poliglotta**.

Poliglotta's original content is released under [CC BY 4.0](../../docs/LICENSE-CONTENT.md). Third-party references listed below keep their own upstream terms.

## 1. Core Proficiency Frameworks (Editorial Reference Only)

| ID | Reference | Organization / Authors | URL | Reuse Scope |
| --- | --- | --- | --- | --- |
| `cefr` | *Common European Framework of Reference for Languages (CEFR) & Companion Volume* | Council of Europe | https://www.coe.int/en/web/common-european-framework-reference-languages | Editorial reference for level can-do descriptors (`A1`–`C2`). No copyrighted prose copied. |
| `rld` | *Reference Level Descriptions (RLD)* | Council of Europe | https://www.coe.int/en/web/common-european-framework-reference-languages/reference-level-descriptions | Orientation for language-specific grammar/lexical inventories. |
| `jlpt` | *Japanese-Language Proficiency Test (JLPT) Specifications* | Japan Foundation / JEES | https://www.jlpt.jp/e/ | Planned framework reference for Japanese (`N5`–`N1`). |
| `hsk` | *HSK 3.0 Syllabus* | Center for Language Education and Cooperation / CTI | https://www.chinesetest.cn/ | Planned framework reference for Chinese (`HSK 3.0 · 1–6`). |
| `trki` | *TRKI (ТРКИ) Standards* | St. Petersburg State University / Pushkin Institute | https://www.coe.int/en/web/common-european-framework-reference-languages | Planned framework reference for Russian (`TRKI`). |

## 2. Open Frequency Lists (Vocabulary References)

| ID | Dataset | Authors | URL | Upstream License | How Poliglotta Uses It |
| --- | --- | --- | --- | --- | --- |
| `ngsl-1.2` | *New General Service List (NGSL) 1.2* | Charles Browne, Brent Culligan, Joseph Phillips (2013–2023) | https://www.newgeneralservicelist.com | **CC BY-SA 4.0** | Corpus-frequency reference for selecting high-utility English A1–A2 core lemmas. Definitions, Italian glosses, and example sentences in Poliglotta are authored originally. |
| `freqwords` | *FrequencyWords (OpenSubtitles 2018)* | Hermit Dave | https://github.com/hermitdave/FrequencyWords | MIT (code) / **CC BY-SA 4.0** (wordlists) | Cross-language spoken-frequency reference for English and German core vocabulary selection. |
| `goethe-a1` | *Start Deutsch 1 / A1 Wortliste* | Goethe-Institut | https://www.goethe.de/en/spr/kup/prf/prf/sd1/inf.html | Reference only (copyrighted document) | Editorial scope check for German A1 starter vocabulary. Zero excerpts copied. |

Recommended APA citation for NGSL 1.2:

> Browne, C., Culligan, B., & Phillips, J. (2013). *The New General Service List*. Retrieved from https://www.newgeneralservicelist.com

## 3. Grammar Scope Benchmarks (Comparison Only)

| ID | Source | URL | Purpose |
| --- | --- | --- | --- |
| `en-egp` | Cambridge — *Introducing English Grammar Profile* | https://www.cambridge.org/elt/blog/2015/11/11/introducing-english-grammar-profile-1-building-profile/ | Distinguish grammatical form vs. communicative function across CEFR bands. |
| `en-bc` | British Council — *LearnEnglish Grammar* | https://learnenglish.britishcouncil.org/grammar | Topic benchmark (especially C1 emphasis/inversion). |
| `en-te` | Test-English — *Grammar Points (A1–C1)* | https://test-english.com/grammar-points/ | Cross-check lesson sequencing and granularity. |
| `en-track` | TrackTest — *English Grammar CEFR Requirements* | https://tracktest.eu/english-grammar-cef-level-requirements/ | Gap check per CEFR level. |

## 4. Curated External Listening Resources (Linked Only)

Poliglotta **links out** to these free public resources and never mirrors, scrapes, or redistributes their audio or transcripts:

| Language | Publisher | Resource | URL |
| --- | --- | --- | --- |
| `en` | BBC | BBC Learning English & 6 Minute English | https://www.bbc.co.uk/learningenglish/ |
| `en` | BBC | BBC Radio 4 Podcasts | https://www.bbc.co.uk/sounds/podcasts |
| `en` | Voice of America | VOA Learning English | https://learningenglish.voanews.com/ |
| `en` | British Council | LearnEnglish Listening (A2–C1) | https://learnenglish.britishcouncil.org/skills/listening |
| `en` | NPR | Short Wave & Planet Money | https://www.npr.org/podcasts/510351/short-wave |
| `en` | TED-Ed | TED-Ed Lessons | https://ed.ted.com/ |
| `en` | TED | TED Talks | https://www.ted.com/talks |
| `de` | Deutsche Welle | Nicos Weg (A1) | https://learngerman.dw.com/en/nicos-weg/c-36519789 |
| `de` | Slow German | Slow German Podcast | https://slowgerman.com/ |

## 5. Policy for Contributors & LLMs

Every time you add a language course, vocabulary list, or listening module:

1. Create or update `sources/<iso>/SOURCES.md` with exact URLs, access date, license, and reuse scope.
2. Add any new shared corpus or publisher to this file (`sources/common/ATTRIBUTIONS.md`).
3. Write **original** learner explanations, glosses, dialogues, and exercises — never paste copyrighted textbook text or exam banks.
4. Keep verbatim imports from **CC BY-SA 4.0** corpora explicitly labeled so ShareAlike obligations remain transparent.

## Local pronunciation builds

[eSpeak NG](https://github.com/espeak-ng/espeak-ng) (GPL-3.0-or-later) synthesizes original lesson examples and vocabulary during the build. [LAME](https://lame.sourceforge.io/) (LGPL) optionally encodes the output. Only generated audio is served. No executable or voice database is bundled.

The additional English A1–C2 vocabulary cards, glosses, examples and A1 practice items are original Poliglotta material (CC BY 4.0). Levels are editorial estimates pending review.

## External Media & Attribution Examples

Use the copy-paste templates below when adding entries to `sources/<iso>/SOURCES.md` or this register.

### 1. Link-Only External Resource (Copyrighted Media)

Use this template for podcasts, radio broadcasts, YouTube videos, or editorial websites where Poliglotta **links out only** and never mirrors audio, video, thumbnails, or transcripts:

```markdown
- **Title:** <Exact resource or episode title>
- **URL:** https://example.org/resource
- **Owner / Publisher:** <Organization or creator name>
- **Access type:** Link-only (free public web access; no login or paywall required)
- **Rights note:** All rights reserved by the publisher. Poliglotta links externally only — zero audio, video, or transcript excerpts are mirrored or copied.
- **Verified date:** YYYY-MM-DD
```

### 2. Reusable CC-Compatible Resource (CC BY 4.0 / CC0 / Public Domain)

Use this template whenever importing, adapting, or deriving structured data from an open-licensed corpus, wordlist, image, or text:

```markdown
- **Source URL:** https://example.org/dataset
- **License (SPDX / URL):** CC-BY-4.0 (https://creativecommons.org/licenses/by/4.0/) | CC0-1.0 | Public Domain
- **Author / Attribution text:** <Creator / Organization (Year). *Work Title*.>
- **Modification note:** <What Poliglotta changed, e.g. "Selected A1 subset, added original Italian glosses and example sentences" or "Unmodified">
- **Reuse scope:** <Where used, e.g. "English A1 vocabulary lemma selection; verified compatible with Poliglotta CC BY 4.0 content license">
```

## English A1 explanation translation drafts

The German, Spanish and French drafts for `be-positive`, `be-negative` and `be-questions` adapt Poliglotta's own English explanations and preserve their English example lines. Original source: [Poliglotta English A1 explanations](https://github.com/vesta-learning/poliglotta/tree/main/content/en/in/en/taxonomy/foundations), CC BY 4.0. Reuse scope: translated explanations and adapted summary tables under `sources/en/translations/`; no third-party textbook material. These AI-assisted drafts require human linguistic review and remain unpublished as reviewed theory.


## English media and OER reference leads

Review date: 2026-12-24. Reuse scope for all the following entries is **link-only** (editorial selection and optional learner resources). No third-party audio, video, exercises, scripts, transcripts, thumbnails or book excerpts are imported. Free access can vary by location or publisher; individual films may require purchase or a subscription.

| Source | URL | Rights status and selection purpose |
| --- | --- | --- |
| Learn English With Movies | https://learnenglishwithmovies.net/ | Proprietary resource packages; no open reuse license established. Film selection reference. |
| KotoEnglish | https://learn.kotoenglish.com/blog/best-movies-to-learn-english/ | Editorial website; no open reuse license established. Film difficulty comparison. |
| Magoosh | https://magoosh.com/english-speaking/how-to-learn-english-with-movies-tips-and-movies-for-all-levels/ | Editorial website; no open reuse license established. Film difficulty comparison. |
| Movies by Levels | https://moviesbylevels.wordpress.com/ | Editorial website; no open reuse license established. Film difficulty comparison. |
| Langu | https://heylangu.com/blog/best-movies-to-learn-english-top-20-films-for-every-level | Editorial website; no open reuse license established. Published article also found at https://learn.heylangu.com/best-movies-to-learn-english-top-20-films-for-every-level/. |
| British Council | https://learnenglish.britishcouncil.org/free-resources/general/video-series | Free learner access; publisher rights retained. Level-labelled video series. |
| British Council | https://learnenglish.britishcouncil.org/free-resources/listening | Free learner access; publisher rights retained. Level-labelled listening lessons A1–C1. |
| English Listening Lesson Library Online (ELLLO) | https://www.elllo.org/ | Free learner access; no blanket open reuse license confirmed. Level-organized listening lessons. |
| BBC Learning English | https://www.bbc.co.uk/learningenglish/ | BBC and third-party rights; publisher [terms](https://downloads.bbc.co.uk/usingthebbc/bbc_terms_of_use_19September2022english.pdf). Listening practice. |
| VOA Learning English | https://learningenglish.voanews.com/ | Mixed public-domain VOA material and licensed third-party content under [VOA terms](https://learningenglish.voanews.com/p/5374.html). Listening practice. |
| IMDb | https://www.imdb.com/ | Commercial catalog and copyrighted films; title-page links only. Individual title URLs and placements in [English sources](../en/SOURCES.md). |
| BCcampus OER by Discipline Directory: ELL | https://pressbooks.bccampus.ca/vccoerdiscipline/chapter/ell/ | Directory listing individual resource licenses, used to identify OER candidates. |

### Individual OER candidates

| Work | URL | Edition license / verification |
| --- | --- | --- |
| A Digital Workbook for Beginning ESOL (Eric Dodson, Davida Jordan and Tim Krause, 2018) | https://pressbooks.pub/esl31/ | CC BY 4.0, except otherwise stated, confirmed in the linked edition. |
| Advanced Academic Grammar for ESL Students (2021) | https://drive.google.com/drive/folders/14QU2N191byzVgxRDosK1TMYMk8qYkYTG | CC BY 4.0 according to BCcampus; individual document rights pending verification. |
| Home and School (2018) | https://openoregon.pressbooks.pub/homeandschool/ | CC BY 4.0 according to BCcampus; direct edition rights pending verification. |
| Common American English Pronunciation Patterns | https://openwa.pressbooks.pub/commonamericanenglishpronunciationpatterns/ | CC BY 4.0 according to BCcampus; direct edition rights pending verification. |

[CC BY 4.0 license text](https://creativecommons.org/licenses/by/4.0/). The directory's license labels apply to the identified OER editions; embedded third-party material can have separate terms.

### UniversalCEFR reference inventory

[Imperial et al., EMNLP 2025](https://aclanthology.org/2025.emnlp-main.491/) · [paper PDF](https://aclanthology.org/2025.emnlp-main.491.pdf) · [project](https://universalcefr.github.io/). Bibliographic metadata and reference links only. See the [per-repository credits and licence declarations](../../docs/universalcefr-catalog.json) and [review policy](../../docs/UNIVERSALCEFR.md). Each source retains its own terms.

### English listening destinations by level

Publisher and third-party rights retained. Only external links and original guidance are used. Film pages provide metadata. Viewing may require a separate subscription.

- **A1** [British Council — A1 Listening](https://learnenglish.britishcouncil.org/skills/listening/a1-listening) · [VOA Learning English — Let's Learn English (Level 1)](https://learningenglish.voanews.com/p/5609.html) · [BBC Learning English — Beginner Course](https://www.bbc.co.uk/learningenglish/english/easy_course) · [British Council — Starting Out](https://learnenglish.britishcouncil.org/free-resources/general/video-series/starting-out) · [Finding Nemo (2003)](https://www.imdb.com/title/tt0266543/)
- **A2** [British Council — A2 Listening](https://learnenglish.britishcouncil.org/skills/listening/a2-listening) · [VOA Learning English — Let’s Learn English (Level 2)](https://learningenglish.voanews.com/p/6765.html) · [BBC Learning English — The English We Speak](https://www.bbc.co.uk/learningenglish/english/features/the-english-we-speak) · [ELLLO — Listening lessons](https://www.elllo.org/) · [Toy Story (1995)](https://www.imdb.com/title/tt0114709/)
- **B1** [British Council — B1 Listening](https://learnenglish.britishcouncil.org/skills/listening/b1-listening) · [BBC Learning English — 6 Minute English](https://www.bbc.co.uk/learningenglish/english/features/6-minute-english) · [VOA Learning English — As It Is](https://learningenglish.voanews.com/z/3521) · [British Council — Word on the Street](https://learnenglish.britishcouncil.org/free-resources/general/video-series/word-street) · [The Terminal (2004)](https://www.imdb.com/title/tt0362227/)
- **B2** [British Council — B2 Listening](https://learnenglish.britishcouncil.org/skills/listening/b2-listening) · [BBC Learning English — News Review](https://www.bbc.co.uk/learningenglish/english/course/newsreview) · [TED-Ed — Animated Lessons](https://ed.ted.com/lessons) · [British Council — Britain is GREAT](https://learnenglish.britishcouncil.org/free-resources/general/video-series/britain-great) · [The King's Speech (2010)](https://www.imdb.com/title/tt1504320/)
- **C1** [British Council — C1 Listening](https://learnenglish.britishcouncil.org/skills/listening/c1-listening) · [NPR — Short Wave](https://www.npr.org/podcasts/510351/short-wave) · [TED-Ed — Science & Technology Lessons](https://ed.ted.com/lessons?category=science-technology) · [BBC Learning English](https://www.bbc.co.uk/learningenglish/) · [The Social Network (2010)](https://www.imdb.com/title/tt1285016/)
- **C2** [NPR — Podcasts Directory](https://www.npr.org/podcasts-and-shows) · [BBC Learning English — Podcasts Hub](https://www.bbc.co.uk/learningenglish/english/podcasts) · [BBC Radio 4 Podcasts](https://www.bbc.co.uk/sounds/podcasts) · [TED Talks](https://www.ted.com/talks) · [Tinker Tailor Soldier Spy (2011)](https://www.imdb.com/title/tt1340800/)

## Dictionary lookup candidates

[Wiktionary entry layout](https://en.wiktionary.org/wiki/Wiktionary:Entry_layout) and language-edition links (`https://<locale>.wiktionary.org/wiki/<lemma>`). External reference only. Original site terms and per-entry licenses apply. No dictionary text, audio or example is imported or relicensed. Check the exact sense, revision and reuse terms before recording an approved source. See [word origins](../../docs/ETIMOLOGIA.md).
