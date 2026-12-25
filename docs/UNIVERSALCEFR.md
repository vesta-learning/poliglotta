# UniversalCEFR research catalog

UniversalCEFR is a multilingual text-level proficiency and readability research resource introduced by Joseph Marvin Imperial and colleagues at EMNLP 2025. The published collection comprises 505,807 annotated texts across 13 languages: Arabic, Czech, Welsh, German, English, Spanish, Estonian, French, Hindi, Italian, Dutch, Portuguese and Russian. Reference materials and learner writing occur at sentence, paragraph, document and dialogue granularity.

- [Research paper, Imperial et al. (2025)](https://aclanthology.org/2025.emnlp-main.491/)
- [Project site and data directory](https://universalcefr.github.io/)
- [Hugging Face organization](https://huggingface.co/UniversalCEFR)
- [Pinned repository catalog](universalcefr-catalog.json)
- [Reuse rights matrix (default deny)](universalcefr-rights.json)

The catalog records the public dataset repositories exposed by the organization's Hugging Face API, their commit hashes, language tags, declared licenses, upstream repositories and bibliographic credits from the dataset cards. Refresh it from the repository root with:

```sh
python3 scripts/dev/universalcefr-catalog.py
```

The snapshot contains 25 repositories, including the later ComplexityMT translation benchmark. The project site reports 26 source corpora in the 2025 collection; repository and source-corpus counts have different scopes. ComplexityMT evaluates machine translation and text complexity, and includes machine-generated translations. The original paper describes human-authored text. Only bibliographic and licensing metadata are included in this catalog.

## Licensing and attribution

Consult each immutable card and its original repository before using any material. The transformation to JSON preserves the original license and the rights of the source creators. Cite UniversalCEFR and the original source paper or creator. In particular:

- Cambridge Exams (Xia, Kochmar and Briscoe, 2016) is [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/). Its exam-derived passages support readability research. The licensed corpus cannot be included in Poliglotta's CC BY 4.0 content export.
- Several repositories carry noncommercial and/or share-alike terms. Poliglotta's downloadable content has CC BY 4.0 terms; avoid mixing incompatible materials into the public build or downloadable datasets.
- ELLE and PEAPL2 present conflicting license information between their cards and API tags. Obtain confirmation from the source rights holders before reuse. Treat any missing or ambiguous terms as pending review.

## Research and assessment

UniversalCEFR classifies texts by established or expert-validated CEFR levels. A passage label indicates its annotated text complexity or the proficiency associated with a learner sample. It cannot certify an individual learner's CEFR proficiency, and the collection does not provide complete exam questions, answer keys, listening/speaking tasks or validated marking rubrics. Poliglotta's assessments need independently authored questions, answer explanations, curriculum coverage and human review.

The 2025 paper reports 494,491 in-scope instances after filtering, with 435,919 training, 54,107 development and 4,465 held-out test instances. The authors report deduplication and removal of out-of-scope labels such as NA and A+. They cap the test at 200 instances per language and granularity and use weighted F1 as the primary experiment metric. They compare linguistic feature classifiers, multilingual model fine-tuning and descriptor-based prompting.

For Poliglotta, use separately licensed local data to compare original passages against CEFR reference distributions. Keep evaluation samples disjoint from tuning data, retain provenance and categories, and report per-language/per-level support, weighted and macro F1 and ordinal level error. Review results with a qualified language teacher before using them to calibrate question difficulty or level boundaries. Corpus splits evaluate a text-level classifier, whereas learner assessments measure a person's performance on defined tasks.

## Coverage audit at the pinned revisions

Run `python3 scripts/dev/cefr-coverage.py` for the [aggregate report](universalcefr-coverage.json). This optional research step reads the public JSON files over HTTPS, processes them in memory and writes only grouped counts. It is separate from site generation, private databases and learner assessment. Keep the matching pinned catalog with the report. Do not equate these counts with deduplicated examples or reproduce the paper's totals from a different snapshot.

The 24 language repositories contain 65,037 JSON rows across 13 languages, including nonstandard and unassessed labels. The six English collections account for 14,663 rows. The separate ComplexityMT benchmark is excluded. These figures describe the files inspected, not all 505,807 instances reported in the paper. Reconcile source granularity, file formats, restricted sources and version differences before claiming complete coverage.

| English source | A1 | A2 | B1 | B2 | C1 | C2 | Other | Role |
|---|---:|---:|---:|---:|---:|---:|---:|---|
| Cambridge Exams | 0 | 64 | 60 | 71 | 67 | 69 | 0 | Reference |
| CEFR-SP | 124 | 1271 | 3305 | 3330 | 1744 | 230 | 0 | Reference |
| ELG | 24 | 110 | 158 | 140 | 97 | 69 | 114 | Reference |
| ReadMe | 182 | 673 | 623 | 896 | 377 | 71 | 0 | Reference |
| CEFR-ASAG | 18 | 59 | 113 | 74 | 30 | 5 | 0 | Learner |
| ICLE500 | 0 | 1 | 29 | 99 | 91 | 64 | 211 | Learner |

Cambridge provides no A1 evidence in this snapshot. Compare A1 sentence material with CEFR-SP and document material with suitable reference units after rights review. Keep learner samples out of model answers. Preserve plus labels separately. Do not adjust student thresholds from these counts alone.

## Rights Matrix Summary & Institutional Reference Reviewer

[`universalcefr-rights.json`](universalcefr-rights.json) classifies all 25 pinned repositories under a strict **default-deny** policy for Poliglotta's `CC BY 4.0` public build:

| Decision | Count | Meaning |
|---|---:|---|
| `research_only_nc` | **20** | NonCommercial (`CC BY-NC-*`): private difficulty calibration only; excluded from public builds & `/downloads/`. |
| `research_only_sa_review` | **3** | ShareAlike (`merlin_cs`, `merlin_de`, `merlin_it`): held pending legal compatibility review. |
| `deny_pending_clarification` | **2** | Conflicting license metadata (`elle_et`, `peapl2_pt`): denied even for internal calibration until confirmed. |
| `open_export_cc_by_allowed` | **0** | No UniversalCEFR corpus is currently cleared for direct `CC BY 4.0` redistribution. |

For internal difficulty calibration, `apps/admin/src/lib/reference-reviewer.ts` defines a reserved, **non-loginable** institutional reviewer identity **`universalcefr`** (`ref-universalcefr`):

- Role **`teacher`** (never `admin`), **max credibility (`3.0`)** and **max Elo (`2400`)**, **`xp = 0`**, **`public_profile = 0`** (never competes on the human leaderboard and never impersonates a human editor like `pierspad`).
- Password hash is `locked:no-login`, rejected immediately in `handleLogin` before PBKDF2.
- `buildReferenceVerdictRecord()` requires a pinned 40-char commit hash, accepts **only** `reference` corpora (never `learner` writing), and tags every verdict note as **text-level difficulty reference only** — answer keys, distractors, and explanations still require human teacher review.
