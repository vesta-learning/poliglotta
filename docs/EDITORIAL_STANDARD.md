# Poliglotta — Editorial Standard & Governance

This standard describes editorial acceptance criteria. For implemented checks see [the current workflow](FLUSSO_EDITORIALE.md).

## 1. Editorial Lifecycle States

Use these states when reviewing a revision. Older material may lack an explicit state. A citation count or a generated translation never proves approval.

| State | Badge | Meaning |
| --- | --- | --- |
| **`draft`** | **Bozza · Draft** | Initial draft content (including AI-assisted drafts). Open to community proposals, corrections, and verifiable source citations. |
| **`sourced`** | **Fonti (N)** | Supported by one or more verified, open/checkable linguistic references (`## Fonti` or structured `sources[]`), independently checked for accuracy and license compatibility. |
| **`verified` / `reviewed`** | **Verificato** | Explicitly approved for this revision by a verified teacher or authorized administrator with zero unresolved critical errors. |
| **`calibrated`** | **Calibrato** | Assessment item validated empirically on learner cohorts (item difficulty & discrimination index measured on held-out samples). |

Report the number of evidenced items alongside confidence. Unrated material must be visibly unverified.

## 2. Who Reviews What & Manual Teacher Verification (Wikipedia Model)

Poliglotta follows a **Wikipedia-inspired** tiered review workflow: anyone can study and propose edits/sources, routine patrolling is separated from authoritative linguistic verification, and binding verdicts require manually verified teachers or the administrator.

| Role | Vote Weight | Permissions | How granted |
| --- | :---: | --- | --- |
| **Student / Guest** | `1.0` | Study, export backups & Anki TSV, propose edits & sources (login required to submit online) | Public / self-signup |
| **Contributor** | `1.5` | Vote on community proposals, earn reputation, issue scoped translator token | 5 independently confirmed aligned votes or admin grant |
| **Moderator** | `1.5` | Read user activity (emails redacted), triage/resolve/delete reports queue, protect against abuse | Admin grant |
| **Editor** *(Patroller / Pending Changes Reviewer)* | `2.0` | Edit Markdown drafts, verify citations & formatting, triage routine community submissions and priority queues — **cannot publish directly or issue binding linguistic verdicts** | Admin grant |
| **Teacher** *(Verified Subject Reviewer)* | `3.0` | Issue binding linguistic verdicts in `teacher_verdicts`, settle disputes, approve academic accuracy | **Manual verification by the project administrator** (credentials / identity reviewed privately before role assignment) |
| **Administrator** | `3.0` | Manage roles, manually approve teachers, final publication/rollback, oversee D1/backups & public releases (protected by Zero Trust) | Project maintainer |

## 3. Study and community XP

Read [XP](XP.md) for the current scoring rules. Study totals refresh on demand, normally after 24 hours. A public contribution ranking excludes self-reported study XP. A badge cannot grant a teaching role.

## 4. Acceptance & Rejection Criteria

Use the [worked lesson review guide](REVISIONE_LEZIONI.md) for the pilot, per-choice feedback and handoff. Track presence, alignment with the source and human approval separately as described in the [editorial plan](PIANO_EDITORIALE.md).

### Grammar Explanations
- **Accept when:** rule is concise and accurate, includes 3–5 authentic examples in the target language, highlights common L1 traps and contrasts, and cites verifiable references (`## Fonti`: open grammars, CEFR Council of Europe descriptors, public corpora).
- **Reject when:** copied from copyrighted textbooks, vague/contradictory rules, untranslated silent fallbacks, or uncited claims presented as verified fact.

### Assessment Items (`MCQ` = Multiple-Choice Question)
- **4–5 options standard:** Exam MCQs must provide **at least 4 (ideally 5) plausible options** — one unambiguous key and 3–4 realistic distractors based on genuine learner errors. **2-option MCQs are being retired from all exams** (50% random guess rate makes them unreliable for measuring mastery).
- **Format diversity:** Combine 4–5 option MCQs (recognition), drag/select `multi-gap` (controlled use), typed `gap` and `error-id` (active production).
- For each wrong option, cite the relevant clue and explain the correction. Check that the feedback still matches after shuffling. Use a written task if three plausible distractors cannot be justified.
- **Didactic feedback:** Every assessment item should provide structured 4-step feedback (*Why it works*, *Common trap*, *Key rule*, *Quick tip*).
- **Rights separation:** Original CC BY 4.0 items (`Poliglotta`) stay physically separated from research-only corpora (`UniversalCEFR`, default-deny pending explicit author permission).

### Sources & Citations

Use enough direct evidence to support every substantive claim. See [lesson review](REVISIONE_LEZIONI.md) and [word origins](ETIMOLOGIA.md).
- Choose references by the claims they support. There is no fixed count. Record a precise section and what it establishes. A framework overview can motivate curriculum placement but cannot by itself substantiate a grammar rule. Keep unsupported claims open for review.
- Accepted sources: official CEFR Companion Volume descriptors, open-licensed grammars (`CC BY` / `CC0`), peer-reviewed linguistics papers (metadata/citations, never copied NC text), Wiktionary/open frequency lists with recorded licenses.
- Every URL must use `https://` and include author/work, section, and license where applicable.

## 5. Free-Culture Commitments & Longevity

- **Guest-first study:** zero account required, zero ads, zero paywalls, zero dark patterns.
- **Open data portability:** versioned JSON progress backups (with migration registry), Anki TSV exports, and public `/downloads/` JSON + SQLite datasets under **CC BY 4.0** (code under **MIT**).
- **Semantic dataset versioning & future DOI:** dataset releases follow SemVer; publishing annual snapshots on **Zenodo** (free, CERN-hosted DOI) is tracked in the Kanban (`dataset-semver-and-zenodo-doi`) for future academic citability.
- **UniversalCEFR collaboration:** all provenance, rights audits (`default-deny`), and calibration plans are tracked publicly so Poliglotta can approach researchers transparently once `EN A1` reaches full human verification.
