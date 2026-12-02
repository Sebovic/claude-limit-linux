import type { On } from 'claude-code'
import { expect, mock, test } from 'claude-code/testing'

const WINDOWS = [
  { kind: 'five_hour', percentUsed: 6, resetsAt: '2026-11-30T17:00:00.000Z' },
  { kind: 'seven_day', percentUsed: 40.5, resetsAt: '2026-12-05T05:00:00.000Z' },
]

const CONTEXT = { window: 200000 }

type Written = { path: string; text: string }

function record(on: On) {
  const written: Written[] = []
  on('fs.write', (_, e) => {
    written.push({ path: e.path, text: e.text })
    return { value: undefined }
  })
  on('session.measure', (_, e) => ({ changed: e.changed }))
  return written
}

test('changed limits are written to the state folder', async ($, on) => {
  mock.env(on, { HOME: '/home/someone' })
  mock.clock(on, { now: 5000 })
  const written = record(on)

  await $.session.measure({ context: CONTEXT, rateLimits: WINDOWS, changed: ['rateLimits'] })

  expect(written).toHaveLength(1)
  expect(written[0]?.path).toBe('/home/someone/.local/state/claude-usage/limits.json')
  expect(JSON.parse(written[0]?.text ?? '')).toEqual({ measuredAt: 5000, rateLimits: WINDOWS })
})

test('XDG_STATE_HOME wins over the home folder', async ($, on) => {
  mock.env(on, { HOME: '/home/someone', XDG_STATE_HOME: '/var/state' })
  mock.clock(on, { now: 5000 })
  const written = record(on)

  await $.session.measure({ context: CONTEXT, rateLimits: WINDOWS, changed: ['context', 'rateLimits'] })

  expect(written[0]?.path).toBe('/var/state/claude-usage/limits.json')
})

test('nothing is written when the limits did not change', async ($, on) => {
  mock.env(on, { HOME: '/home/someone' })
  mock.clock(on, { now: 5000 })
  const written = record(on)

  await $.session.measure({ context: CONTEXT, rateLimits: WINDOWS, changed: ['context'] })

  expect(written).toHaveLength(0)
})

test('an empty reading never replaces stored limits', async ($, on) => {
  mock.env(on, { HOME: '/home/someone' })
  mock.clock(on, { now: 5000 })
  const written = record(on)

  await $.session.measure({ context: CONTEXT, rateLimits: [], changed: ['rateLimits'] })

  expect(written).toHaveLength(0)
})
