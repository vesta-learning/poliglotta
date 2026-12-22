# Poliglotta — Agent Instructions

This repository may be public. Never commit credentials, tokens, personal email addresses, local filesystem paths, private databases, or unreviewed drafts into tracked files or public builds. Run `npm run audit:public` before publishing changes.

## Read First
- Read `README.md` and `docs/PROJECT.md` before making structural changes.
- Update the existing roadmap/decision sections in `docs/PROJECT.md` when behavior or requirements change. Do not duplicate status reports.
- Record linguistic sources under `sources/common/` or `sources/<language>/`.

## Core Invariants
- User-facing brand and domain: **Poliglotta** (`poliglotta.org`). Keep legacy package names (`@poliglotta/*`) and storage keys (`polyglotta.*`) untouched for learner progress compatibility.
- Keep **student UI language**, **explanation language** (`polyglotta.explain.en.v1`), and **studied language** independent, while persisting user choices across pages.
- Keep **guest study**, **local JSON progress backup**, and **GitHub open-dataset links** available.
- Preserve append-only IDs (`content/en/ids.log`), save-code compatibility, and reviewed-only publishing (`apps/site/dist`).
- Never render user or editorial content as HTML (`innerHTML` is forbidden).
- Keep static theory pages in `apps/site` free of client JavaScript.

## Architecture & Shared UI
- Shared design tokens, layout shell (header/footer), controls (language picker, theme toggle, reading prefs), and pre-paint theme bootstrap live in `scripts/ui/`.
- Do not duplicate palette hex values or header/footer shell CSS across landing and studio; keep `apps/site/src/stili/globale.css` synchronized with `scripts/ui/tokens.css` (checked by `npm run verify`).
- Keep `scripts/landing/home.css` and `scripts/studio/studio.css` focused strictly on view-specific styling.

## Reusable Scripts & Verification
- Use `npm run verify` to run studio build, content validation, typecheck, i18n checks/tests, Vitest, and CSS token parity in one command.
- Use `npm run screenshots -- --out <dir>` for headless Chromium desktop (light/dark) and mobile visual checks.
- Use `npm run audit:public` to catch accidental local paths, emails, keys, or secret files before committing.
- Verify responsive layouts and RTL when changing UI.

## Git & Safety
- Commit focused changes locally using English Conventional Commits compatible with `semantic-release`.
- Never push, publish, change repository visibility, create external repositories, or configure paid services without explicit user permission.
