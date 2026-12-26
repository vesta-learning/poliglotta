// Re-export wrapper keeping backwards compatibility for callers referencing
// sources/en/assessments/schema.mjs. The canonical language-agnostic engine
// lives in scripts/studio/assessment-banks.mjs.

export {
  FRAMEWORK_LEVELS,
  SUPPORTED_ASSESSMENT_TYPES,
  VALID_LEVELS,
  collectCourseQuestionStats,
  isRenderableAssessmentItem,
  loadCourseAssessmentBanks,
  loadEnglishAssessmentBanks,
  validateAssessmentBank,
} from '../../../scripts/studio/assessment-banks.mjs'
