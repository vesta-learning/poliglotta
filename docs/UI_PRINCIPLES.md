# Poliglotta — UI & Design Principles

Concise, enforceable rules shared across Landing, Course Catalog, Study Studio, Downloads, Anki Guide, and Roadmap.

## 1. Visual Restraint & Scannability
- Keep copy minimal and purposeful: prefer crisp labels, pills, and short one-line descriptions over explanatory paragraphs.
- Never repeat the same label twice on the same screen (for example, don't duplicate course/level context in both an eyebrow and the `<h1>`).
- Keep empty or future sections honest with a clear *Coming soon / In divenire* pill instead of misleading `0 / 0 · 0%` counters.

## 2. Full-Surface Card Affordance
- Every clickable card must be clickable across its entire surface (stretched-link `a::after` or card-level handler that ignores nested controls), not just its text.
- Elevate nested interactive controls (`▶`, flip pills, audio buttons) with `position: relative; z-index: 2` so they act independently without blocking the card.
- Use true 3D Y-axis flips (`perspective`, `transform-style: preserve-3d`, `rotateY(180deg)`, `backface-visibility: hidden`) with an explicit flip button on **both** faces.

## 3. Uniform Component Rhythm
- Align sibling card footers at the bottom (`margin-top: auto`) and keep primary/single footer buttons balanced (`flex: 1` on `.hub-card-foot > button:first-child`).
- Never let global element selectors (`section { border-top }`, `section .link { border-bottom }`) leak into modern card/panel layouts — reset explicitly when needed.
- Single source of truth: palette and CEFR tokens (`--cefr-a1`..`--cefr-c2`) live only in `scripts/ui/tokens.css`; `[data-level]` mappings live only in `scripts/ui/components.css`; `<select>` styling lives only in `scripts/ui/controls.css`.

## 4. Deterministic Navigation & Truthful Breadcrumbs
- Level cards always route deterministically to `<level>/index.html?view=hub`; `▶` play buttons always route to `<level>/index.html?start=1`.
- Breadcrumbs must always reflect the active view (Hub, Grammar, Vocabulary, Listening, Search, Progress, Anki & Backup) and return cleanly to the caller view.

## 5. Strict Separation: UI Chrome vs. Course Content Localization
- Every public page, including informational pages such as the Manifesto, must expose the shared bottom-left language picker and theme control. Preserve the shared UI language and reading theme across navigation. The Manifesto must translate its entire content in all 15 UI locales, including headings, links and footer labels; Arabic sets RTL direction. Test every locale and inspect desktop/mobile screenshots before finishing.
- **Shared UI chrome** (header `Sign in`, buttons, tabs, Hub cards, search UI, footer labels, missing-translation banner) **must** be localized across all 15 supported ISO locales — never fall back silently to English.
- **Course content** uses the explanation language for lesson and chapter titles, guidance and feedback. Keep assessed sentences and answer options in the studied language. Surface missing fields with explicit localized badges even when a lesson body is available. See the [editorial plan](PIANO_EDITORIALE.md) for current coverage gaps.

## 6. High-Efficiency Search & Keyboard Ergonomics
- Pre-index normalized search haystacks (`NFD` diacritic-stripping, lowercase) for instant multi-token matching across grammar and vocabulary.
- Rank results deterministically (exact/prefix title match > substring > chapter > example) with safe DOM `<mark>` highlighting (`createElement` + `createTextNode`, never `innerHTML`).
- Provide 1-click CEFR level filter pills, scope filters, an inline clear (`×`) control, and full keyboard navigation (`ArrowDown`/`ArrowUp`, `Escape`).

## 7. Visual Verification Gate
- After UI, layout, or CSS changes, capture and visually inspect headless Chromium screenshots (`npm run screenshots`) across light/dark desktop and mobile viewports before finishing.
- Fix any alignment, contrast, overflow, or stray-border defects caught in the screenshots and re-capture to confirm.

## 8. Monochrome Icon Convention
- Neutral structural icons (section headings, card titles, form field labels, navigation buttons) use **`var(--ink)`** or **`var(--muted)`** so they adapt automatically to both dark and light surfaces.
- Reserve accent/semantic colors (`--accent`, `--good`, `--bad`, `--cefr-*`) strictly for status pills, active highlights, and destructive actions (e.g., Delete account).
