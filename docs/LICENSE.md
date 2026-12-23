# Poliglotta Licensing Guide

Poliglotta uses a permissive **dual-license** model so anyone can reuse the software, adapt the lessons, translate the courses, or redistribute the open datasets with clear attribution.

## Summary

| Scope | Paths | License |
| --- | --- | --- |
| **Software & tooling** | `apps/`, `packages/`, `scripts/`, configuration | [**MIT License**](../LICENSE) |
| **Educational content & datasets** | `content/`, `locales/`, `sources/`, `dist/downloads/` | [**CC BY 4.0**](LICENSE-CONTENT.md) |
| **Third-party references** | Listed in [`sources/common/ATTRIBUTIONS.md`](../sources/common/ATTRIBUTIONS.md) | Upstream license of each source |

## Why MIT + CC BY 4.0?

- **MIT License** is a standard, ultra-permissive open-source license for code (allows personal, educational, and commercial use with attribution and warranty disclaimer).
- **Creative Commons Attribution 4.0 International (CC BY 4.0)** is specifically designed for educational materials, corpora, translations, and datasets (where copyright and database rights apply), allowing anyone to share, adapt, translate, and redistribute as long as credit is given.

## How to Attribute Poliglotta

When reusing Poliglotta content or datasets, include a short attribution such as:

> Based on [Poliglotta](https://poliglotta.org) (`https://github.com/vesta-learning/poliglotta`), licensed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).

## Third-Party Materials & ShareAlike Note

- Frequency-list research references such as **NGSL 1.2** and **FrequencyWords (OpenSubtitles)** are released upstream under **CC BY-SA 4.0**. Poliglotta writes original learner definitions, glosses, and example sentences rather than copying third-party textbooks or proprietary exam banks.
- If a contributor ever imports verbatim rows from an upstream **CC BY-SA 4.0** dataset, those rows must remain clearly tagged under their upstream license in `sources/<iso>/SOURCES.md` and `sources/common/ATTRIBUTIONS.md`.
- External listening links (BBC, VOA, British Council, NPR, TED-Ed, TED, Deutsche Welle, Slow German) are linked out only and remain the property of their respective publishers.
