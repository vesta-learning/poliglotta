// Local assignments are workflow constraints, not proof of identity.
export function assign(rows, selected, byId, agent, now = Date.now()) {
  if (!/^[a-z0-9_-]{1,48}$/i.test(agent) || !selected.size || selected.size > 20)
    throw Error('Invalid assignment')
  const id = crypto.randomUUID()
  const items = rows.filter((x) => selected.has(x.uid))
  if (
    items.length !== selected.size ||
    items.some(
      (x) => (x.job?.state === 'open' && x.job.until > now) || byId.get(x.id)?.revision !== x.revision,
    )
  )
    throw Error('Stale or busy')
  const job = { id, agent, until: now + 72 * 3600000, state: 'open' }
  return rows.map((x) => (selected.has(x.uid) ? { ...x, job } : x))
}
export function batch(rows, id, byId, now = Date.now()) {
  const assigned = rows.filter((x) => x.job?.id === id)
  const job = assigned[0]?.job
  if (
    !job ||
    job.state !== 'open' ||
    now >= job.until ||
    assigned.some((x) => byId.get(x.id)?.revision !== x.revision)
  )
    throw Error('Unavailable')
  return {
    format: 'polyglotta-batch-1',
    id,
    agent: job.agent,
    until: job.until,
    cases: assigned.map(({ uid, id, text, vote, revision }) => ({
      proposal: { uid, id, text, vote, revision },
      record: byId.get(id),
    })),
  }
}
export function validateReplies(task, doc) {
  if (
    task.format !== 'polyglotta-batch-1' ||
    doc?.format !== 'polyglotta-opinions-1' ||
    doc.id !== task.id ||
    !Array.isArray(doc.items) ||
    doc.items.length !== task.cases.length
  )
    throw Error('Incomplete')
  const items = new Map(doc.items.map((x) => [x.uid, x]))
  if (items.size !== doc.items.length) throw Error('Duplicate')
  return task.cases.map(({ proposal }) => {
    const item = items.get(proposal.uid)
    if (
      !item ||
      ['id', 'revision', 'text', 'vote'].some((k) => item[k] !== proposal[k]) ||
      !['support', 'oppose', 'uncertain'].includes(item.opinion) ||
      typeof item.reason !== 'string' ||
      !item.reason.trim() ||
      item.reason.length > 3000
    )
      throw Error('Invalid reply')
    return { ...proposal, opinion: item.opinion, reason: item.reason }
  })
}
export function collect(rows, doc, byId, now = Date.now()) {
  const task = batch(rows, doc.id, byId, now)
  const result = new Map(validateReplies(task, doc).map((x) => [x.uid, x]))
  return rows.map((x) => {
    if (!result.has(x.uid)) return x
    const { opinion, reason } = result.get(x.uid)
    return {
      ...x,
      job: { ...x.job, state: 'closed' },
      advice: [...(x.advice || []), { opinion, reason, agent: task.agent, batch: task.id }],
    }
  })
}
