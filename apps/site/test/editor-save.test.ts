// @vitest-environment happy-dom
import {afterEach, expect, it, vi} from 'vitest'
import {versionPanel} from '../../../scripts/studio/versions.js'
afterEach(() => {vi.unstubAllGlobals()})

it('saves a lesson revision with a reason and no review decision', () => {
  const data = new Map<string,string>()
  vi.stubGlobal('localStorage', {getItem:(key:string)=>data.get(key) ?? null, setItem:(key:string,value:string)=>data.set(key,value)})
  const parent = document.createElement('div')
  const titleSlot = document.createElement('div')
  const onSaveVersion = vi.fn()
  function add(host: HTMLElement, tag: string, text = '', cls = '') {
    const node = document.createElement(tag)
    node.textContent = text
    node.className = cls
    host.append(node)
    return node
  }
  versionPanel({
    parent, titleSlot, add, onSaveVersion, onCancel: vi.fn(), ui: 'it',
    record: {id:'sample', revision:'1', type:'Lezione', prompt:'Titolo', it:'Testo della lezione'},
    button(host: HTMLElement, text: string, action: () => void, cls: string) {
      const btn = add(host, 'button', text, cls)
      btn.onclick = action
      return btn
    },
    renderRichText: (host: HTMLElement, text: string) => {host.textContent = text},
  })
  expect(parent.querySelector('.review-verdict-pills')).toBeNull()
  const title = titleSlot.querySelector<HTMLInputElement>('.editor-inline-title')!
  title.value = 'Titolo aggiornato'
  title.dispatchEvent(new Event('input'))
  parent.querySelector<HTMLInputElement>('.editor-reason-label input')!.value = 'Chiarezza'
  parent.querySelector<HTMLButtonElement>('.editor-submit-actions .primary')!.click()
  expect(onSaveVersion,parent.querySelector('.editor-validation-banner')?.textContent || '').toHaveBeenCalledOnce()
  const entry = onSaveVersion.mock.calls[0]![0]
  expect(entry.values.prompt).toBe(title.value)
  expect(entry.reason).toBe('Chiarezza')
  expect(entry).not.toHaveProperty('verdict')
})
