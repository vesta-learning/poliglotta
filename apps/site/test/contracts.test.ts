import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

const read = (path: string) => readFileSync(path, 'utf8')

describe('architectural contracts and invariants', () => {
  it('documents canonical page names, 5 decoupled layers, and role/agent invariants in docs/ARCHITECTURE.md', () => {
    const doc = read('docs/ARCHITECTURE.md')
    for (const heading of [
      '## 1. Canonical Page Names',
      '## 2. The 5 Decoupled Layers',
      '## 3. Hard Invariants',
      '## 4. Role & Agent Scope Contract Matrix',
      '## 5. API Contract Reference',
      '## 6. Status Ledger & Remaining Milestones',
    ]) {
      expect(doc).toContain(heading)
    }
    for (const page of ['Landing', 'Portal', 'Learning Path', 'Review / Admin Console']) {
      expect(doc).toContain(page)
    }
    const agents = read('AGENTS.md')
    expect(agents).toContain('docs/ARCHITECTURE.md')
  })

  it('keeps shared Design System CSS wired across Landing, Portal, Studio, and Downloads builds', () => {
    const components = read('scripts/ui/components.css')
    for (const selector of ['.pg-card', '.pg-pill', '.pg-kbd', '.pg-progress-track', '.pg-toast']) {
      expect(components).toContain(selector)
    }
    for (const builder of [
      'scripts/studio/build.mjs',
      'scripts/landing/render.mjs',
      'scripts/landing/german-preview.mjs',
    ]) {
      const src = read(builder)
      expect(src, builder).toContain('scripts/ui/tokens.css')
      expect(src, builder).toContain('scripts/ui/shell.css')
      expect(src, builder).toContain('scripts/ui/controls.css')
      expect(src, builder).toContain('scripts/ui/components.css')
    }
    expect(read('scripts/dev/export-datasets.mjs')).toContain("readUi('components.css')")
  })

  it('sorts stage chapters before numbering displayOrder and renders triple stages as 2+1 grid', () => {
    const stages = read('scripts/studio/stages.js')
    expect(stages).toContain('export function chapterStages(')
    expect(stages).toContain('entries.sort(')

    const client = read('scripts/studio/client.js')
    expect(client).toContain("import {chapterStages} from './stages.js'")
    expect(client).toContain('const stages=chapterStages(')
    expect(client).toContain('const displayOrder=stages.flatMap(')
    expect(client).toContain("isTriple&&idx===2?' span-two':''")

    const studioCss = read('scripts/studio/studio.css')
    expect(studioCss).toMatch(/\.chapters-grid\.triple\s*>\s*\.span-two\s*\{[^}]*grid-column:\s*span 2/)
  })

  it('enforces Word-like WYSIWYG editor, quick look-back, mandatory reason, and no backup/draft banner', () => {
    const versions = read('scripts/studio/versions.js')
    expect(versions).toContain('function wysiwygToMarkdown(')
    expect(versions).toContain('function attachFieldTracker(')
    expect(versions).toContain('reason.required = true')
    expect(versions).toContain('editor-inline-title')
    expect(versions).not.toContain('La bozza si salva nel browser')
    expect(versions).not.toContain('Backup e ripristino')
  })

  it('preserves active tab on language switch, gates Utenti to admin, renders 6 CEFR cards, and uses safe shortcuts', () => {
    const portal = read('scripts/studio/portal.js')
    expect(portal).toContain('function currentTabHash()')
    expect(portal).toContain("usersTabBtn.hidden=true")
    expect(portal).toContain("const courseLevels=['A1','A2','B1','B2','C1','C2']")
    expect(portal).toContain("if(k==='g'&&currentConfirm)")
    expect(portal).toContain("else if(k==='x'&&currentWrong)")
    expect(portal).toContain("else if(k==='e'&&currentEdit)")
    expect(portal).toContain("else if(k>='1'&&k<='5'&&currentStatusSelect)")
    expect(portal).not.toContain('pierspadova@proton.me')
  })

  it('redirects local admin logout cleanly instead of halting on a dead-end message', () => {
    const server = read('scripts/studio/admin-server.mjs')
    const logoutBlock = server.slice(server.indexOf("if (post && path === '/logout')"), server.indexOf("if (path === '/verdicts'"))
    expect(logoutBlock).toContain('send(303)')
    expect(logoutBlock).not.toContain('Riavvia il server')
  })

  it('protects brand logo and floating language picker in RTL, localizes missing badges, and uses floating snackbar', () => {
    const shell = read('scripts/ui/shell.css')
    expect(shell).toMatch(/\.logo,\s*header strong\s*\{[^}]*direction:\s*ltr;[^}]*unicode-bidi:\s*isolate;/s)

    const controls = read('scripts/ui/controls.css')
    expect(controls).toMatch(/\.floating-controls \.language-picker input,\s*\.floating-controls \.language-options\s*\{[^}]*left:\s*0;/s)

    const langJs = read('scripts/landing/language.js')
    expect(langJs).toContain("fr:'Traduction manquante'")
    expect(langJs).not.toContain("· A1–C2")

    const client = read('scripts/studio/client.js')
    expect(client).toContain("noticeHost.className='lang-snackbar'")
    expect(client).toContain('document.body.append(noticeHost)')
    expect(client).not.toContain('main.before(noticeHost)')
    expect(client).not.toContain("add(mast,'div',t('level'),'meta')")
    expect(client).toContain("map-action-bar")
    expect(client).toContain("contribute-nav-btn")
    expect(client).toContain("function contribute()")
    expect(client).toContain("anki-flip-card")
  })
})
