// Single source of truth for the shared site footer styles.
// Consumed by every surface: static pages and Studio (via readSharedUiCss),
// the local teacher console, the cloud staff Worker (/admin) and the Astro site.
// Surface-specific palettes are bridged through fallback chains, so no surface
// needs to redefine footer rules.
export const FOOTER_CSS = `
.site-footer,
.downloads-footer {
  --footer-rule: var(--rule, var(--border, var(--riga-colore, #bcc4ce)));
  --footer-muted: var(--muted, var(--inchiostro-tenue, #465570));
  --footer-accent: var(--accent, var(--accento, #ad371e));
  --footer-ink: var(--ink, var(--text, var(--inchiostro, #152c53)));
  --footer-panel: var(--panel, var(--card, var(--carta-alta, #ffffff)));
  --footer-pad: var(--pad-x, clamp(1.1rem, 5vw, 4rem));
  --footer-max: var(--max-width, 76rem);
  container-type: inline-size;
  box-sizing: border-box;
  width: 100%;
  max-width: none;
  margin: auto 0 0;
  padding: 1.25rem max(var(--footer-pad), calc((100% - var(--footer-max)) / 2 + var(--footer-pad))) 1.5rem;
  border-top: 1px solid var(--footer-rule);
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.9rem 1.25rem;
  flex-wrap: wrap;
}

/* Keep clear of the floating theme/language dock on wide screens. */
body:has(> .floating-controls) > .site-footer {
  padding-inline: max(5.5rem, calc((100% - var(--footer-max)) / 2 + var(--footer-pad)));
}

.footer-links {
  display: flex;
  align-items: center;
  gap: 0.7rem 1.45rem;
  flex-wrap: wrap;
}

.footer-sep {
  display: inline-block;
  width: 1px;
  height: 1rem;
  background: var(--footer-rule);
  opacity: 0.65;
  flex-shrink: 0;
  margin-inline: 0.15rem;
}

/* One row whenever all links fit; balanced 2×4 grid only when they do not. */
.site-footer:not(:has(.footer-actions)) .footer-links {
  width: 100%;
  display: flex;
  flex-wrap: nowrap;
  justify-content: center;
  align-items: center;
  gap: 0.55rem clamp(0.75rem, 1.5cqi, 1.5rem);
}

.footer-avatar {
  width: 1.15rem;
  height: 1.15rem;
  border-radius: 50%;
  object-fit: cover;
  flex-shrink: 0;
  border: 1px solid var(--footer-rule);
}

.footer-link {
  display: inline-flex;
  align-items: center;
  gap: 0.45rem;
  font-size: 0.9rem;
  font-weight: 500;
  color: var(--footer-muted);
  text-decoration: none;
  white-space: nowrap;
  padding: 0.25rem 0;
  transition: color 0.15s;
}

.footer-link:hover {
  color: var(--footer-accent);
  text-decoration: underline;
}

.footer-link svg {
  width: 1.1rem;
  height: 1.1rem;
  flex-shrink: 0;
}

.footer-credit {
  width: 100%;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: center;
  gap: 0.4rem 0.65rem;
  font-size: 0.78rem;
  color: var(--footer-muted);
  opacity: 0.88;
}

.footer-credit-author {
  display: inline-flex;
  align-items: center;
  gap: 0.35rem;
  color: var(--footer-ink);
  font-weight: 600;
  text-decoration: none;
}

.footer-credit-author:hover {
  color: var(--footer-accent);
  text-decoration: underline;
}

.footer-actions {
  display: flex;
  align-items: center;
  gap: 0.65rem;
  flex-wrap: wrap;
  margin-inline-start: auto;
}

.site-footer button,
.downloads-footer button {
  display: inline-flex;
  align-items: center;
  gap: 0.45rem;
  min-height: 2.5rem;
  font: 500 0.88rem var(--font-sans, system-ui, sans-serif);
  color: var(--footer-ink);
  background: var(--footer-panel);
  border: 1px solid var(--footer-rule);
  border-radius: 0.45rem;
  padding: 0.45rem 0.9rem;
  cursor: pointer;
  transition: background 0.15s, border-color 0.15s;
}

.site-footer button:hover,
.downloads-footer button:hover {
  border-color: var(--footer-accent);
}

@container (max-width: 62rem) {
  .footer-sep {
    display: none;
  }
  .site-footer:not(:has(.footer-actions)) .footer-links {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, max-content));
    justify-content: center;
    justify-items: center;
    gap: 0.55rem clamp(1.35rem, 3.2cqi, 3rem);
  }
}

@container (max-width: 34rem) {
  .site-footer:not(:has(.footer-actions)) .footer-links {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, max-content));
    justify-content: center;
    justify-items: center;
    gap: 0.55rem 1.75rem;
  }
}

@container (max-width: 48rem) {
  .footer-sep {
    display: none;
  }
  .footer-links,
  .site-footer:not(:has(.footer-actions)) .footer-links {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, max-content));
    justify-content: center;
    justify-items: center;
    gap: 0.55rem 1.5rem;
  }
}

@media (max-width: 50rem) {
  .footer-sep {
    display: none;
  }
  .site-footer,
  .downloads-footer,
  body:has(> .floating-controls) > .site-footer {
    flex-direction: column;
    align-items: center;
    padding-inline: var(--footer-pad);
    padding-bottom: max(1.5rem, calc(1rem + env(safe-area-inset-bottom)));
  }
  .footer-links,
  .site-footer:not(:has(.footer-actions)) .footer-links {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, max-content));
    justify-content: center;
    justify-items: center;
    gap: 0.55rem 1.5rem;
  }
  .footer-actions {
    margin-inline-start: 0;
  }
}
`
