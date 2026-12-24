# <img src="docs/logo.svg" alt="Poliglotta" height="42" align="absmiddle"> Poliglotta

[![CI](https://github.com/vesta-learning/poliglotta/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/vesta-learning/poliglotta/actions/workflows/ci.yml) [![Release & Deploy](https://github.com/vesta-learning/poliglotta/actions/workflows/release.yml/badge.svg)](https://github.com/vesta-learning/poliglotta/actions/workflows/release.yml) [![Release](https://img.shields.io/github/v/release/vesta-learning/poliglotta?label=release&sort=semver&cacheSeconds=300)](https://github.com/vesta-learning/poliglotta/releases/latest) [![Site](https://img.shields.io/badge/site-poliglotta.org-152c53)](https://poliglotta.org) [![License: MIT + CC BY 4.0](https://img.shields.io/badge/license-MIT%20%2B%20CC%20BY%204.0-176b4f)](docs/LICENSE.md)

[![GitHub Sponsors](https://img.shields.io/badge/Sponsor-%E2%9D%A4-ea4aaa?logo=github&style=flat)](https://github.com/sponsors/pierspad) [![Buy Me a Coffee](https://img.shields.io/badge/Buy%20Me%20A%20Coffee-Donate-yellow?logo=buymeacoffee)](https://buymeacoffee.com/pierspad) [![Ko-fi](https://img.shields.io/badge/Ko--fi-Support-ff5e5b?logo=ko-fi)](https://ko-fi.com/pierspad)

**Poliglotta** is a free, open-source platform to **learn languages** ([poliglotta.org](https://poliglotta.org)). Study calmly and at your own pace—with zero ads, zero paywalls, and no account required.

**Want to contribute?** [Open the Kanban](docs/kanban.json) or run `npm run -s kanban -- next`. [Follow the clone-to-PR guide for people and coding agents](CONTRIBUTING.md).

## What you can do

- **Structured courses by proficiency level:** follow ordered learning paths organized with each language's official framework (`CEFR`, `JLPT`, `HSK 3.0`, `TRKI`), with prerequisites, clear explanations, examples, and tests.
- **Grammar, Vocabulary & Immersive Listening:** every level hub combines grammar lessons, high-frequency core word lists with pronunciation audio, and short dialogues plus curated free listening resources.
- **Privacy-first study:** progress, ratings, and theme stay locally in your browser. Export or restore a JSON backup, generate Anki TSV decks, or create an optional **email-free** account (`username` + `password` + one-time recovery code) to sync across devices.
- **Comfortable interface:** switch freely between light, paper, and dark themes, RTL-ready layouts, and 15 interface languages while keeping your UI language, explanation language, and studied language independent.
- **Open datasets:** download structured **JSON** and **SQLite** dumps (with schema guides) directly from the **Downloads** page.

## Want to help?

- **Report a bug or content issue:** open an issue on [GitHub Issues](https://github.com/vesta-learning/poliglotta/issues).
- **Improve lessons or translations:** browse [`content/`](content) and [`locales/`](locales), then open a Pull Request.
- **Add or expand a language:** follow the standardized [New Language & Sourcing Guide](docs/NEW_LANGUAGE_GUIDE.md).
- **Run locally:** `./0_start.sh` starts both the learner site (`127.0.0.1:4173`) and local teacher console (`127.0.0.1:8791`).

## Documentation

| Document | Description |
| --- | --- |
| [Development & Contributing Guide](docs/DEVELOPMENT.md) | Local setup, scripts, repository map, API endpoints, and deployment. |
| [Architecture](docs/ARCHITECTURE.md) | Canonical pages, decoupled layers, invariants, and API contracts. |
| [New Language & Sourcing Guide](docs/NEW_LANGUAGE_GUIDE.md) | Step-by-step blueprint for humans and LLMs to add or expand any language. |
| [Sources & Attributions](sources/common/ATTRIBUTIONS.md) | Provenance, frequency-list credits, and external listening links. |
| [Assessment Guide](docs/ASSESSMENT_GUIDE.md) | How practice, chapter checks, final level tests, rotation, and backups work. |
| [Scorecard & Roadmap](docs/SCORECARD.md) | Auto-generated translation coverage, rich-content progress, and open tasks. |
| [Reputation System](docs/REPUTATION.md) | Weighted voting, teacher verdicts, XP, credibility, and avatar rings. |
| [Licensing Guide](docs/LICENSE.md) | Full dual-license terms (**MIT** for code, **CC BY 4.0** for content & datasets). |
| [Credits](docs/CREDITS.md) | Teachers, translators, and contributors who help build Poliglotta. |
| [Agent Instructions](AGENTS.md) | Token-saving tracker workflow, design-token rules, and safety gates. |

## License

- **Software & tooling** (`apps/`, `packages/`, `scripts/`): [**MIT License**](LICENSE).
- **Educational content, curricula, translations & datasets** (`content/`, `locales/`, `sources/`, `dist/downloads/`): [**Creative Commons Attribution 4.0 International (CC BY 4.0)**](docs/LICENSE-CONTENT.md).
- **Third-party references:** documented with upstream licenses in [`sources/common/ATTRIBUTIONS.md`](sources/common/ATTRIBUTIONS.md).
