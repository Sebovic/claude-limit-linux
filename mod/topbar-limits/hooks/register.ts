import type { EngineInterface, Register, Timer } from 'claude-code'

const HEARTBEAT_MS = 30000
const BUSY_FOR_MS = 90000

type Activity = {
  turns: Set<string>
  waiting: number
  heartbeat: Timer | undefined
}

async function stateFolder($: EngineInterface) {
  const folder = await $.env.get('XDG_STATE_HOME')

  if (folder) {
    return `${folder}/claude-usage`
  }

  const home = await $.env.get('HOME')

  return `${home}/.local/state/claude-usage`
}

async function markActivity($: EngineInterface, activity: Activity, session: string) {
  const folder = await stateFolder($)
  const now = await $.clock.now()
  let busyUntil = 0

  if (activity.turns.size > activity.waiting) {
    busyUntil = now + BUSY_FOR_MS
  }

  await $.fs.write(`${folder}/activity/${session}.json`, JSON.stringify({ busyUntil }))
}

async function markCurrent($: EngineInterface, activity: Activity) {
  const session = await $.session.id()
  await markActivity($, activity, session)
}

async function renewMark($: EngineInterface, activity: Activity) {
  try {
    await markCurrent($, activity)
  } catch {
    return
  }
}

function startHeartbeat($: EngineInterface, activity: Activity) {
  if (activity.heartbeat === undefined) {
    activity.heartbeat = $.clock.every(HEARTBEAT_MS, () => {
      renewMark($, activity)
    })
  }
}

function stopHeartbeat(activity: Activity) {
  activity.heartbeat?.cancel()
  activity.heartbeat = undefined
}

export const register: Register = on => {
  const activity: Activity = { turns: new Set<string>(), waiting: 0, heartbeat: undefined }

  on('session.measure', async ($, e, next) => {
    const result = await next(e)

    if (!e.changed.includes('rateLimits') || e.rateLimits.length === 0) {
      return result
    }

    const folder = await stateFolder($)
    const reading = { measuredAt: await $.clock.now(), rateLimits: e.rateLimits }
    await $.fs.write(`${folder}/limits.json`, JSON.stringify(reading))

    return result
  })

  on('turn.start', async ($, e, next) => {
    const result = await next(e)
    activity.turns.add(e.turnId)
    startHeartbeat($, activity)
    await markCurrent($, activity)

    return result
  })

  on('turn.complete', async ($, e, next) => {
    const result = await next(e)

    if (!activity.turns.delete(e.turnId)) {
      return result
    }

    if (activity.turns.size === 0) {
      stopHeartbeat(activity)
    }

    await markCurrent($, activity)

    return result
  })

  on('tool.call', { tool: ['AskUserQuestion', 'ExitPlanMode'] }, async ($, e, next) => {
    activity.waiting += 1

    try {
      await markCurrent($, activity)

      return await next(e)
    } finally {
      activity.waiting -= 1
      await markCurrent($, activity)
    }
  })

  on('session.end', async ($, e, next) => {
    if (activity.turns.size > 0) {
      activity.turns.clear()
      stopHeartbeat(activity)
      await markActivity($, activity, e.sessionId)
    }

    return next(e)
  })
}
