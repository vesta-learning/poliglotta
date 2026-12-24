// Retain the baseline captured when a record is opened, never refresh it silently on save.
export function createVerdictSync(fetcher = fetch) {
  const baselines = new Map()
  async function read(recordId) {
    const response = await fetcher('/verdicts?record_id=' + encodeURIComponent(recordId))
    if (!response.ok) throw new Error('Unable to load verdict baseline')
    const data = await response.json()
    if (typeof data.base_verdict_id !== 'string' || !data.base_verdict_id) throw new Error('Invalid verdict baseline')
    return data
  }
  function capture(recordId) {
    if (!baselines.has(recordId)) baselines.set(recordId, read(recordId))
    return baselines.get(recordId)
  }
  async function save(payload, expected) {
    const baseline = expected ?? (await capture(payload.record_id)).base_verdict_id
    const response = await fetcher('/verdicts', {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({...payload, base_verdict_id: baseline}),
    })
    const data = await response.json().catch(() => ({}))
    if (response.ok && typeof data.verdict_id === 'string') {
      baselines.set(payload.record_id, Promise.resolve({base_verdict_id: data.verdict_id, current: payload}))
    }
    return {ok: response.ok, status: response.status, data}
  }
  return {capture, read, save}
}
