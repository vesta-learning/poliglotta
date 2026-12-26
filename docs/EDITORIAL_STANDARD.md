# Poliglotta — Editorial Standard & Governance

This document defines how Poliglotta moves from unreviewed drafts to authoritative, verifiable, community-trusted open educational resources — **without sacrificing transparency, open licensing, or learner autonomy**.

## 1. Editorial Lifecycle States

Every lesson, vocabulary entry, listening resource, and assessment item carries an explicit editorial state:

| State | Badge | Meaning |
| --- | --- | --- |
| **`draft`** | **Bozza · Draft** | Initial draft content (including AI-assisted drafts). Open to community proposals, corrections, and verifiable source citations. |
| **`sourced`** | **Verificato · Fonti (N)** | Supported by one or more verified, open/checkable linguistic references (`## Fonti` or structured `sources[]`), independently checked for accuracy and license compatibility. |
| **`verified` / `reviewed`** | **Verificato** | Explicitly approved by at least one manually verified human teacher/editor (with zero unresolved critical errors). |
| **`calibrated`** | **Calibrato** | Assessment item validated empirically on learner cohorts (item difficulty & discrimination index measured on held-out samples). |

> **Honesty rule:** Unrated levels never display a misleading neutral `50%` confidence score. Weighted confidence averages only over items with at least one real verdict or crowd vote; otherwise it explicitly displays **`Unverified (0 rated)`**.

## 2. Who Reviews What & Manual Teacher Verification

| Role | Permissions | How granted |
| --- | --- | --- |
| **Student / Guest** | Study, export backups & Anki TSV, propose edits & sources (login required to submit online) | Public / self-signup |
| **Contributor** | Vote on proposals, earn reputation, issue scoped translator token | 5 independently confirmed aligned votes or admin grant |
| **Moderator** | Read user activity, triage reports queue, moderate abuse | Admin grant |
| **Editor** | Edit Markdown content, link verifiable sources, review formatting & citations | Admin grant |
| **Teacher** | Verify linguistic accuracy, issue authoritative verdicts, settle disputes | **Manual verification by the project administrator** (credentials / identity reviewed privately before role assignment) |
| **Administrator** | Manage roles, manually approve teachers, oversee D1/backups & public releases | Project maintainer |

## 3. Acceptance & Rejection Criteria

### Grammar Explanations
- **Accept when:** rule is concise and accurate, includes 3–5 authentic examples in the target language, highlights common L1 traps and contrasts, and cites verifiable references (`## Fonti`: open grammars, CEFR Council of Europe descriptors, public corpora).
- **Reject when:** copied from copyrighted textbooks, vague/contradictory rules, untranslated silent fallbacks, or uncited claims presented as verified fact.

### Assessment Items (`MCQ` = Multiple-Choice Question)
- **4–5 options standard:** Exam MCQs must provide **at least 4 (ideally 5) plausible options** — one unambiguous key and 3–4 realistic distractors based on genuine learner errors. **2-option MCQs are being retired from all exams** (50% random guess rate makes them unreliable for measuring mastery).
- **Format diversity:** Combine 4–5 option MCQs (recognition), drag/select `multi-gap` (controlled use), typed `gap` and `error-id` (active production).
- **Didactic feedback:** Every assessment item should provide structured 4-step feedback (*Why it works*, *Common trap*, *Key rule*, *Quick tip*).
- **Rights separation:** Original CC BY 4.0 items (`Poliglotta`) stay physically separated from research-only corpora (`UniversalCEFR`, default-deny pending explicit author permission).

### Sources & Citations
- Accepted sources: official CEFR Companion Volume descriptors, open-licensed grammars (`CC BY` / `CC0`), peer-reviewed linguistics papers (metadata/citations, never copied NC text), Wiktionary/open frequency lists with recorded licenses.
- Every URL must use `https://` and include author/work, section, and license where applicable.

## 4. Free-Culture Commitments & Longevity

- **Guest-first study:** zero account required, zero ads, zero paywalls, zero dark patterns.
- **Open data portability:** versioned JSON progress backups (with migration registry), Anki TSV exports, and public `/downloads/` JSON + SQLite datasets under **CC BY 4.0** (code under **MIT**).
- **Semantic dataset versioning & future DOI:** dataset releases follow SemVer; publishing annual snapshots on **Zenodo** (free, CERN-hosted DOI) is tracked in the Kanban (`dataset-semver-and-zenodo-doi`) for future academic citability.
- **UniversalCEFR collaboration:** all provenance, rights audits (`default-deny`), and calibration plans are tracked publicly so Poliglotta can approach researchers transparently once `EN A1` reaches full human verification.
