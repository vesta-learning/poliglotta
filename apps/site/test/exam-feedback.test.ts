import {it,expect} from 'vitest'
import {examFeedback} from '../../../scripts/studio/exam-feedback.js'
const lessons={it:{'subject-pronouns':{corpo:'Regola'}},en:{'subject-pronouns':{corpo:'Rule'}}}
it('preserves editorial explanations and adds targeted hints before using the lesson rule',()=>{
  const result=examFeedback('subject-pronouns',0,'He',{it:'Testo già verificato.'},lessons)
  expect(result.it).toBe('Testo già verificato.')
  expect(result.en).toContain('subject form')
  expect(examFeedback('subject-pronouns',2,'It',{},lessons)).toEqual({it:'Regola',en:'Rule'})
})
