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

| Document | Description |
| --- | --- |
| [Stato del progetto](docs/STATO_PROGETTO.md) | Controlli riproducibili, rischi e passi prima di invitare i revisori. |
| [Database](docs/DATABASE.md) | Confini tra browser, D1, simulazione e dataset pubblici, dati in chiaro e schemi verificati. |
| [XP e classifiche](docs/XP.md) | Come cambiano XP personali, reputazione pubblica e punti lega. |
| [Flusso editoriale](docs/FLUSSO_EDITORIALE.md) | Revisioni, query e propagazione automatica per lingua. |
| [Etimologia](docs/ETIMOLOGIA.md) | Come scegliere un confronto utile e verificare la voce di dizionario. |
| [Development & Contributing Guide](docs/DEVELOPMENT.md) | Local setup, scripts, repository map, API endpoints, and deployment. |
| [Architecture](docs/ARCHITECTURE.md) | Canonical pages, decoupled layers, invariants, and API contracts. |
| [New Language & Sourcing Guide](docs/NEW_LANGUAGE_GUIDE.md) | Step-by-step blueprint for humans and LLMs to add or expand any language. |
| [Sources & Attributions](sources/common/ATTRIBUTIONS.md) | Provenance, frequency-list credits, and external listening links. |
| [Assessment Guide](docs/ASSESSMENT_GUIDE.md) | How practice, chapter checks, final level tests, rotation, and backups work. |
| [Editorial Standard & Governance](docs/EDITORIAL_STANDARD.md) | Draft/Sourced/Verified lifecycle, manual teacher approval, 4–5 option MCQ rule, and open-culture guarantees. |
| [Editorial plan](docs/PIANO_EDITORIALE.md) · [Lesson review guide](docs/REVISIONE_LEZIONI.md) | English course inventory, proposed local revision tracking and worked review examples (Italian). |
| [Scorecard & Roadmap](docs/SCORECARD.md) | Auto-generated question-type coverage, translation matrix, rich-content progress, and open tasks. |
| [Reputation System](docs/REPUTATION.md) | Weighted voting, teacher verdicts, XP, credibility, and avatar rings. |
| [Licensing Guide](docs/LICENSE.md) | Full dual-license terms (**MIT** for code, **CC BY 4.0** for content & datasets). |
| [Contributors](CONTRIBUTORS.md) | Opt-in list of people who directly contribute to Poliglotta. |
| [Credits](CREDITS.md) | Research references, external resources, and software acknowledgements. |
| [Agent Instructions](AGENTS.md) | Token-saving tracker workflow, design-token rules, and safety gates. |

## License

- **Software & tooling** (`apps/`, `packages/`, `scripts/`): [**MIT License**](LICENSE).
- **Educational content, curricula, translations & datasets** (`content/`, `locales/`, `sources/`, `dist/downloads/`): [**Creative Commons Attribution 4.0 International (CC BY 4.0)**](docs/LICENSE-CONTENT.md).
- **Third-party references:** documented with upstream licenses in [`sources/common/ATTRIBUTIONS.md`](sources/common/ATTRIBUTIONS.md).
