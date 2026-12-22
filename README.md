# <img src="docs/logo.svg" alt="Poliglotta" height="42" align="absmiddle"> Poliglotta

[![CI](https://github.com/vesta-learning/poliglotta/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/vesta-learning/poliglotta/actions/workflows/ci.yml) [![Release & Deploy](https://github.com/vesta-learning/poliglotta/actions/workflows/release.yml/badge.svg)](https://github.com/vesta-learning/poliglotta/actions/workflows/release.yml) [![Release](https://img.shields.io/github/v/release/vesta-learning/poliglotta?label=release&sort=semver&cacheSeconds=300)](https://github.com/vesta-learning/poliglotta/releases/latest) [![Site](https://img.shields.io/badge/site-poliglotta.org-152c53)](https://poliglotta.org)

[![GitHub Sponsors](https://img.shields.io/badge/Sponsor-%E2%9D%A4-ea4aaa?logo=github&style=flat)](https://github.com/sponsors/pierspad) [![Buy Me a Coffee](https://img.shields.io/badge/Buy%20Me%20A%20Coffee-Donate-yellow?logo=buymeacoffee)](https://buymeacoffee.com/pierspad) [![Ko-fi](https://img.shields.io/badge/Ko--fi-Support-ff5e5b?logo=ko-fi)](https://ko-fi.com/pierspad)

**Poliglotta** is a free, open platform to **learn languages** ([poliglotta.org](https://poliglotta.org)), built for calm, focused study and practice—without ads, paywalls, or mandatory accounts.

English (**CEFR A1–C2**) is the first full course (180 topics). German (**A1 preview** inside a CEFR **A1–C2** structure) is live for testing, and Italian, Spanish, Japanese (**JLPT N5–N1**), Chinese (**HSK 1–6**), and more languages are planned next as the community grows.

## What you can do

- **Learn step by step by certification level:** ordered learning paths with prerequisites, clear explanations, commented examples, interactive practice, chapter checks, final tests, and large lesson navigation cards.
- **No account required (privacy-first):** your progress, votes, and theme stay right in your browser, with one-click JSON backup and Anki TSV exports. Optional accounts use **username + password + one-time recovery code**—no email required.
- **Comfortable reading:** switch smoothly between light, paper, and dark themes, adjust typography size, and toggle focus mode on desktop or mobile.
- **Rate & help translate:** rate any lesson with the 5-level bar, suggest corrections directly from the study view, or click explicit missing-translation badges to propose translations for your language.
- **Open downloads:** grab the entire corpus or individual CEFR levels as clean **JSON** or **SQLite** dumps (with interactive schema previews) from the site's **Downloads** page.

Follow translation coverage and upcoming language frameworks in the [Scorecard & Roadmap](docs/SCORECARD.md).

## Want to help?

Spotted a typo, a confusing explanation, or want to translate Poliglotta into your language?

- **Report an issue:** open a note on [GitHub Issues](https://github.com/vesta-learning/poliglotta/issues).
- **Suggest edits or translations:** browse [`content/`](content) and [`locales/`](locales), then open a Pull Request.
- **Run or develop locally:** see the [Development & Contributing Guide](docs/DEVELOPMENT.md).

## Documentation

- [Development & Contributing Guide](docs/DEVELOPMENT.md) — local scripts, architecture map, dataset exports, API reference, and deployment.
- [Agent Instructions](AGENTS.md) — invariants, verification gates, and workflow rules for automated contributors.
- [Reputation System](docs/REPUTATION.md) — how weighted voting, teacher verdicts, credibility, XP, and level rings work.
- [Credits](docs/CREDITS.md) — thank-you list for teachers, translators, and contributors.
- [Scorecard & Roadmap](docs/SCORECARD.md) — live translation coverage, curriculum status, and next milestones.
- [Project Notes](docs/PROJECT.md) — design history and architectural decisions.
- [Handoff Notes](docs/handoff-notes.md) — earlier architecture notes and checklist.

## LLM Disclosure

This project was developed with the assistance of Large Language Models, used to support code writing, UI polish, testing, and documentation. Editorial content undergoes review before public release.

## License

Source attribution and licensing notes are maintained in the repository docs while public redistribution terms are finalized.
