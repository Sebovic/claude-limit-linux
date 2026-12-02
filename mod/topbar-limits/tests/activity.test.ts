import type { On } from 'claude-code'
import { expect, mock, test } from 'claude-code/testing'

const PATH = '/home/someone/.local/state/claude-usage/activity/session-1.json'

const QUESTION = {
  question: 'Which one?',
  header: 'Choice',
  multiSelect: false,
  options: [
    { label: 'First', description: 'The first one' },
    { label: 'Second', description: 'The second one' },
  ],
}

type Written = { path: string; text: string }

type Disk = { isFull: boolean }

function record(on: On, disk: Disk = { isFull: false }) {
  const written: Written[] = []
  on('fs.write', (_, e) => {
    if (disk.isFull) {
      throw new Error('disk is full')
    }

    written.push({ path: e.path, text: e.text })
    return { value: undefined }
  })
  on('session.id', () => ({ value: 'session-1' }))
  on('turn.start', (_, e) => ({ turnId: e.turnId }))
  on('turn.complete', (_, e) => ({ text: e.answer }))
  on('session.end', (_, e) => ({ sessionId: e.sessionId }))
  return written
}

function busyUntil(written: Written[]) {
  const last = written[written.length - 1]
  return JSON.parse(last?.text ?? '{}').busyUntil
}

function finished(turnId: string, agentId?: string) {
  return { turnId, agentId, answer: '', durationMs: 10, isAborted: false, reason: 'answer' as const }
}

test('a started turn marks the session busy', async ($, on) => {
  mock.env(on, { HOME: '/home/someone' })
  mock.clock(on, { now: 5000 })
  const written = record(on)

  await $.turn.start({ text: 'hello', turnId: 'main-1' })

  expect(written).toHaveLength(1)
  expect(written[0]?.path).toBe(PATH)
  expect(busyUntil(written)).toBe(95000)
})

test('a finished turn marks the session idle', async ($, on) => {
  mock.env(on, { HOME: '/home/someone' })
  mock.clock(on, { now: 5000 })
  const written = record(on)

  await $.turn.start({ text: 'hello', turnId: 'main-1' })
  await $.turn.complete(finished('main-1'))

  expect(busyUntil(written)).toBe(0)
})

test('the mark is renewed while a turn runs and not after it', async ($, on) => {
  mock.env(on, { HOME: '/home/someone' })
  const clock = mock.clock(on, { now: 5000 })
  const written = record(on)

  await $.turn.start({ text: 'hello', turnId: 'main-1' })
  await clock.advance(30000)

  expect(written).toHaveLength(2)
  expect(busyUntil(written)).toBe(125000)

  await $.turn.complete(finished('main-1'))
  await clock.advance(90000)

  expect(written).toHaveLength(3)
  expect(busyUntil(written)).toBe(0)
})

test('the session stays busy while a subagent still runs', async ($, on) => {
  mock.env(on, { HOME: '/home/someone' })
  mock.clock(on, { now: 5000 })
  const written = record(on)

  await $.turn.start({ text: 'hello', turnId: 'main-1' })
  await $.turn.start({ text: 'search', turnId: 'agent-1', agentId: 'a1' })
  await $.turn.complete(finished('main-1'))

  expect(busyUntil(written)).toBe(95000)

  await $.turn.complete(finished('agent-1', 'a1'))

  expect(busyUntil(written)).toBe(0)
})

test('waiting for an answer to a question is not work', async ($, on) => {
  mock.env(on, { HOME: '/home/someone' })
  mock.clock(on, { now: 5000 })
  const written = record(on)
  const whileAsking: number[] = []
  on('tool.call', () => {
    whileAsking.push(busyUntil(written))
    return { result: {} }
  })

  await $.turn.start({ text: 'hello', turnId: 'main-1' })
  await $.tool.call({ tool: 'AskUserQuestion', questions: [QUESTION] })

  expect(whileAsking).toEqual([0])
  expect(busyUntil(written)).toBe(95000)
})

test('other tools do not touch the mark', async ($, on) => {
  mock.env(on, { HOME: '/home/someone' })
  mock.clock(on, { now: 5000 })
  const written = record(on)
  on('tool.call', () => ({ result: {} }))

  await $.turn.start({ text: 'hello', turnId: 'main-1' })
  await $.tool.call({ tool: 'Bash', command: 'ls' })

  expect(written).toHaveLength(1)
})

test('a session ending mid turn is marked idle for good', async ($, on) => {
  mock.env(on, { HOME: '/home/someone' })
  const clock = mock.clock(on, { now: 5000 })
  const written = record(on)

  await $.turn.start({ text: 'hello', turnId: 'main-1' })
  await $.session.end({ reason: 'other', sessionId: 'session-1', resume: { id: 'session-1' } })
  await clock.advance(90000)

  expect(written).toHaveLength(2)
  expect(written[1]?.path).toBe(PATH)
  expect(busyUntil(written)).toBe(0)
})

test('ending an idle session writes nothing', async ($, on) => {
  mock.env(on, { HOME: '/home/someone' })
  mock.clock(on, { now: 5000 })
  const written = record(on)

  await $.session.end({ reason: 'other', sessionId: 'session-1', resume: { id: 'session-1' } })

  expect(written).toHaveLength(0)
})

test('a renewal that cannot be written is tried again', async ($, on) => {
  mock.env(on, { HOME: '/home/someone' })
  const clock = mock.clock(on, { now: 5000 })
  const disk = { isFull: false }
  const written = record(on, disk)

  await $.turn.start({ text: 'hello', turnId: 'main-1' })
  disk.isFull = true
  await clock.advance(30000)
  disk.isFull = false
  await clock.advance(30000)

  expect(written).toHaveLength(2)
  expect(busyUntil(written)).toBe(155000)

  await $.turn.complete(finished('main-1'))
})
