import { it, expect } from 'vitest'
import { itemFeedback } from '../../../scripts/studio/item-feedback.js'

it('explains why the answer changes with the cue in the same lesson', () => {
  expect(itemFeedback('duration', 'I have lived here ___ 2020.', 'since', 'for', '', 'en')).toContain(
    'starting point',
  )
  expect(itemFeedback('duration', 'I have lived here ___ six years.', 'for', 'since', '', 'en')).toContain(
    'duration',
  )
  expect(itemFeedback('third-person-y', 'He ___ fruit.', 'buys', 'buies', '', 'it')).toContain('vocale u')
  expect(itemFeedback('third-person-y', 'He ___ a bag.', 'carries', 'carrys', '', 'it')).toContain(
    'consonante r',
  )
})
