// History stores navigation only. Answers and progress stay in the live session.
export function levelRoute(state) {
  const {page, slug} = state
  return {
    page, slug,
    scenario: page === 'scenario' ? state.scenario : undefined,
    runId: page === 'quiz' ? state.run?.id : undefined,
  }
}

export function changesView(state, page, slug) {
  return page !== state.page || (page === 'lesson' && slug !== state.slug) || page === 'scenario'
}

export function restoreLevelRoute(state, entry) {
  const stale = entry.page === 'quiz' && (!state.run || state.run.id !== entry.runId)
  state.page = stale ? 'map' : entry.page
  state.slug = entry.slug
  if (entry.scenario) state.scenario = entry.scenario
}
