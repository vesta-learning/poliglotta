import { describe, expect, it } from 'vitest'
import { reconcilePromptBlanks } from '../../../scripts/studio/editor-fields.js'

describe('editor prompt blanks', () => {
  const first = { accept: ['is', 'was'], options: ['were'] }
  const second = { accept: ['cold'], options: ['hot'] }
  it('keeps choices with the surviving blank when the first marker is deleted', () => {
    const result = reconcilePromptBlanks('It ___ very ___.', 'It  very ___.', [first, second])
    expect(result.blanks).toEqual([second])
    expect(result.removed).toEqual([first])
  })
  it('inserts a new blank ahead of an existing blank without resetting its choices', () => {
    const result = reconcilePromptBlanks('It was very ___.', 'It ___ very ___.', [second])
    expect(result.blanks).toEqual([{ accept: [''], options: [] }, second])
  })
  it('retains the choices of a removed marker when it is inserted elsewhere', () => {
    const result = reconcilePromptBlanks('It ___ very ___.', 'It  very ___.', [first, second])
    const moved = reconcilePromptBlanks('It  very ___.', 'It  very ___ ___ .', result.blanks, result.removed)
    expect(moved.blanks).toEqual([second, first])
  })
})
