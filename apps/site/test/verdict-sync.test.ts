import { expect, it, vi } from 'vitest'
import { createVerdictSync } from '../../../scripts/studio/verdict-sync.js'

it('retains the opened baseline and advances it only after successful saves', async () => {
  const fetcher = vi.fn()
    .mockResolvedValueOnce(Response.json({base_verdict_id: 'first'}))
    .mockResolvedValueOnce(Response.json({current_verdict_id:'newer', current:{note:'remote'}}, {status:409}))
    .mockResolvedValueOnce(Response.json({verdict_id:'saved'}, {status:201}))
    .mockResolvedValueOnce(Response.json({verdict_id:'last'}, {status:201}))
  const client = createVerdictSync(fetcher)
  await client.capture('sample')
  const payload = {record_id:'sample',verdict:'edited',edited_payload:{it:'local'}}
  expect((await client.save(payload)).status).toBe(409)
  expect(fetcher.mock.calls.filter(call => !call[1])).toHaveLength(1)
  expect(JSON.parse(fetcher.mock.calls[1][1].body).base_verdict_id).toBe('first')
  expect((await client.save(payload, 'newer')).ok).toBe(true)
  await client.save(payload)
  expect(JSON.parse(fetcher.mock.calls[3][1].body).base_verdict_id).toBe('saved')
  expect(payload).not.toHaveProperty('base_verdict_id')
})

it('does not send an unguarded save when baseline loading fails', async () => {
  const fetcher = vi.fn().mockResolvedValue(Response.json({}, {status:503}))
  const client = createVerdictSync(fetcher)
  await expect(client.save({record_id:'sample',verdict:'correct'})).rejects.toThrow()
  expect(fetcher).toHaveBeenCalledTimes(1)
})

it('preserves the empty baseline on the first save', async () => {
  const fetcher = vi.fn()
    .mockResolvedValueOnce(Response.json({base_verdict_id:'empty'}))
    .mockResolvedValueOnce(Response.json({verdict_id:'first'}, {status:201}))
  await createVerdictSync(fetcher).save({record_id:'sample',verdict:'correct'})
  expect(JSON.parse(fetcher.mock.calls[1][1].body).base_verdict_id).toBe('empty')
})
