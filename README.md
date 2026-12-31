<h1 align="center">
  <img src="docs/logo.svg" alt="" height="42" align="absmiddle" /> Poliglotta &nbsp;&nbsp;
  <a href="https://poliglotta.org">
    <img src="docs/cta-site.svg" width="265" align="absmiddle" alt="Open poliglotta.org" />
  </a>
</h1>

<p align="center">
  Free, open-source platform to <strong>learn languages</strong> calmly and at your own pace — zero ads, zero paywalls, and no account required.
</p>

<p align="center">
  <a href="https://github.com/vesta-learning/poliglotta/actions/workflows/ci.yml"><img src="https://github.com/vesta-learning/poliglotta/actions/workflows/ci.yml/badge.svg?branch=main" alt="CI" /></a>
  <a href="https://github.com/vesta-learning/poliglotta/actions/workflows/release.yml"><img src="https://github.com/vesta-learning/poliglotta/actions/workflows/release.yml/badge.svg" alt="Release &amp; Deploy" /></a>
  <a href="https://github.com/vesta-learning/poliglotta/releases/latest"><img src="https://img.shields.io/github/v/release/vesta-learning/poliglotta?label=release&sort=semver&cacheSeconds=300" alt="Release" /></a>
  <a href="docs/LICENSE.md"><img src="https://img.shields.io/badge/license-MIT%20%2B%20CC%20BY%204.0-176b4f" alt="License: MIT + CC BY 4.0" /></a>
</p>

<p align="center">
  <a href="https://github.com/sponsors/pierspad"><img src="https://img.shields.io/badge/Sponsor-%E2%9D%A4-ea4aaa?logo=github&style=flat" alt="GitHub Sponsors" /></a>
  <a href="https://buymeacoffee.com/pierspad"><img src="https://img.shields.io/badge/Buy%20Me%20A%20Coffee-Donate-yellow?logo=buymeacoffee" alt="Buy Me a Coffee" /></a>
  <a href="https://ko-fi.com/pierspad"><img src="https://img.shields.io/badge/Ko--fi-Support-ff5e5b?logo=ko-fi" alt="Ko-fi" /></a>
</p>

<p align="center">
  <strong>Want to contribute?</strong> <a href="docs/kanban.json">Open the Kanban</a> or run <code>npm run -s kanban -- next</code>.
  <a href="CONTRIBUTING.md">Follow the clone-to-PR guide for people and coding agents</a>.
</p>

## What you can do

- Study English from A1 through C2 or explore the German A1 preview. The other courses are planned. Published exercises and explanations still need independent review.
- Use grammar, vocabulary, listening links and assessments as a guest. Save a JSON backup or export an Anki TSV. An optional account synchronizes progress and lets you rate material and send reports.
- Choose among 15 interface languages. English lesson explanations are available in 15 languages, including drafts. Chapter titles, feedback and other labels have partial coverage. Study pages use a dark theme with reading adjustments.
- Download course extracts as JSON, SQLite or CSV. Each course manifest also lists gzip packages and checksums.

## Want to help?

- **Report a bug or content issue:** open an issue on [GitHub Issues](https://github.com/vesta-learning/poliglotta/issues).
- **Improve lessons or translations:** browse [`content/`](content) and [`locales/`](locales), then open a Pull Request.
- **Add or expand a language:** follow the standardized [New Language & Sourcing Guide](docs/NEW_LANGUAGE_GUIDE.md).
- **Run locally:** `./0_start.sh` starts both the learner site (`127.0.0.1:4173`) and local teacher console (`127.0.0.1:8791`).

## Documentation

### Status & Roadmap
| Document | Description |
| --- | --- |
| [Stato del progetto](docs/STATO_PROGETTO.md) | Reproducible checks, completed hardening, and remaining manual milestones. |
| [Scorecard & Roadmap](docs/SCORECARD.md) | Auto-generated question-type coverage, translation matrix, rich-content progress, and open tasks. |
| [Kanban](docs/kanban.json) | Live task board (`npm run -s kanban -- next`). |

### Teachers & Editorial Quality
| Document | Description |
| --- | --- |
| [Teacher Agreement (CC BY 4.0)](docs/ACCORDO_DOCENTI_CC_BY.md) | Bilingual IT/EN brief, 4-point QA checklist, and CC BY 4.0 release agreement template. |
| [Editorial Standard & Governance](docs/EDITORIAL_STANDARD.md) | Draft/Sourced/Verified lifecycle, manual teacher approval, 4–5 option MCQ rule, and open-culture guarantees. |
| [Flusso editoriale](docs/FLUSSO_EDITORIALE.md) | Revision ledger, tracker queries, and per-locale propagation workflow. |
| [Editorial plan](docs/PIANO_EDITORIALE.md) · [Lesson review guide](docs/REVISIONE_LEZIONI.md) | English course inventory, revision tracking, and worked review examples (Italian). |
| [Guida alla redazione](docs/REDAZIONE.md) | Editorial console workflow and translation agent guidance. |
| [New Language & Sourcing Guide](docs/NEW_LANGUAGE_GUIDE.md) | Step-by-step blueprint for humans and LLMs to add or expand any language. |
| [Etimologia](docs/ETIMOLOGIA.md) | Rules for choosing helpful comparisons and verifying dictionary entries. |
| [Assessment Guide](docs/ASSESSMENT_GUIDE.md) | Practice sets, chapter checks, final level tests, rotation, and backups. |
| [UniversalCEFR](docs/UNIVERSALCEFR.md) | Reference inventory, rights gate, and difficulty calibration policy. |

### Engineering & Data Architecture
| Document | Description |
| --- | --- |
| [Architecture](docs/ARCHITECTURE.md) | Canonical pages, decoupled layers, invariants, and API contracts. |
| [Development & Contributing Guide](docs/DEVELOPMENT.md) | Local setup, scripts, repository map, API endpoints, and deployment. |
| [Database](docs/DATABASE.md) | Boundaries across browser, D1, simulation, and public datasets, plus generated SQLite schemas. |
| [XP e classifiche](docs/XP.md) · [Reputation System](docs/REPUTATION.md) | Personal XP, Elo/credibility weighting, teacher verdicts, avatar rings, and leagues. |
| [UI Principles](docs/UI_PRINCIPLES.md) | Enforceable UI/UX, card-affordance, localization, search, and verification rules. |
| [Agent Instructions](AGENTS.md) | Token-saving tracker workflow, design-token rules, and safety gates. |

### Operations, Security & Legal
| Document | Description |
| --- | --- |
| [Continuity & Recovery Handbook](docs/CONTINUITY_HANDBOOK.md) | DNS, Cloudflare/R2 EU backups, secret rotation, quarterly restore drills, and cold-start rebuilds. |
| [Licensing Guide](docs/LICENSE.md) | Full dual-license terms (**MIT** for code, **CC BY 4.0** for content & datasets). |
| [Sources & Attributions](sources/common/ATTRIBUTIONS.md) | Provenance, frequency-list credits, and external listening links. |
| [Contributors](CONTRIBUTORS.md) · [Credits](CREDITS.md) | Opt-in contributors, research references, and software acknowledgements. |

## License

- **Software & tooling** (`apps/`, `packages/`, `scripts/`): [**MIT License**](LICENSE).
- **Educational content, curricula, translations & datasets** (`content/`, `locales/`, `sources/`, `dist/downloads/`): [**Creative Commons Attribution 4.0 International (CC BY 4.0)**](docs/LICENSE-CONTENT.md).
- **Third-party references:** documented with upstream licenses in [`sources/common/ATTRIBUTIONS.md`](sources/common/ATTRIBUTIONS.md).
