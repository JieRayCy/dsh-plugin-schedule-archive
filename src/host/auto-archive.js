const REMINDER_TEXT_PREFIX = '[SCHEDULE REMINDER]'
const RETRY_DELAY_MS = 15_000
const MAX_RETRY_ATTEMPTS = 40

/** Whether a stored event is the user message that a scheduled task delivered. */
function isScheduleReminder(event) {
  if (event?.type !== 'user/message') return false
  const data = event.data
  if (data?.source?.kind !== 'schedule') return false
  const content = data.content
  return Array.isArray(content) && content.some(
    part => part?.type === 'text' && typeof part.text === 'string' && part.text.startsWith(REMINDER_TEXT_PREFIX),
  )
}

/** Whether a schedule task reuses this session as a fixed delivery target. */
async function isFixedTarget(ctx, sessionId) {
  const entries = await ctx.schedule.catalog()
  return entries.some(entry =>
    (entry.target.kind === 'session' || entry.target.kind === 'new_once')
    && entry.target.sessionId === sessionId)
}

export function registerScheduleAutoArchive(ctx) {
  /** Sessions that belong to a scheduled run and should be archived once inactive. */
  const pending = new Map()
  let retryTimer
  let stopped = false

  const stopRetryingIfDone = () => {
    if (pending.size === 0 && retryTimer !== undefined) {
      clearTimeout(retryTimer)
      retryTimer = undefined
    }
  }

  const drop = (sessionId) => {
    pending.delete(sessionId)
    stopRetryingIfDone()
  }

  const scheduleRetry = () => {
    if (stopped || retryTimer !== undefined || pending.size === 0) return
    retryTimer = setTimeout(() => {
      retryTimer = undefined
      for (const sessionId of [...pending.keys()]) void attemptArchive(sessionId)
    }, RETRY_DELAY_MS)
  }

  const defer = (sessionId, error) => {
    const attempts = (pending.get(sessionId) ?? 0) + 1
    if (attempts >= MAX_RETRY_ATTEMPTS) {
      drop(sessionId)
      ctx.logger.warn(`schedule-auto-archive: could not archive session ${sessionId}`, error)
      return
    }
    pending.set(sessionId, attempts)
    scheduleRetry()
  }

  const attemptArchive = async (sessionId) => {
    if (stopped) return
    if (ctx.workspaceRegistry.archivedSessionIds.includes(sessionId)) {
      drop(sessionId)
      return
    }
    let fixed
    try {
      fixed = await isFixedTarget(ctx, sessionId)
    } catch (error) {
      defer(sessionId, error)
      return
    }
    if (fixed) {
      drop(sessionId)
      return
    }
    try {
      await ctx.workspaceRegistry.archiveSession(sessionId)
      drop(sessionId)
      ctx.logger.info(`schedule-auto-archive: archived scheduled session ${sessionId}`)
    } catch (error) {
      if (error?.name === 'WorkspaceActiveSessionError') {
        defer(sessionId, error)
        return
      }
      drop(sessionId)
      ctx.logger.warn(`schedule-auto-archive: could not archive session ${sessionId}`, error)
    }
  }

  const sweepExisting = async () => {
    let snapshots
    try {
      snapshots = await ctx.sessionPersistence.list()
    } catch (error) {
      ctx.logger.warn('schedule-auto-archive: could not list stored sessions', error)
      return
    }
    for (const snapshot of snapshots) {
      if (stopped) return
      const sessionId = snapshot.header.id
      if (ctx.workspaceRegistry.archivedSessionIds.includes(sessionId)) continue
      if (snapshot.formatStatus !== undefined && snapshot.formatStatus !== 'current') continue
      let handle
      try {
        handle = await ctx.sessionPersistence.open(sessionId, 'read')
        const { events } = await handle.read()
        if (!events.some(isScheduleReminder)) continue
        if (!pending.has(sessionId)) pending.set(sessionId, 0)
        await attemptArchive(sessionId)
      } catch (error) {
        ctx.logger.warn(`schedule-auto-archive: could not inspect session ${sessionId}`, error)
      } finally {
        if (handle !== undefined) {
          try {
            await handle.close()
          } catch {
            // Closing a read handle is best-effort during the sweep.
          }
        }
      }
    }
  }

  ctx.effect(() => {
    const offEvent = ctx.on('session/event', (session, event) => {
      if (stopped || !isScheduleReminder(event)) return
      if (!pending.has(session.id)) pending.set(session.id, 0)
    })
    const offStatus = ctx.on('agent/status', ({ agent, status }) => {
      if (stopped || status !== 'idle') return
      const sessionId = agent.session.id
      if (pending.has(sessionId)) void attemptArchive(sessionId)
    })
    void sweepExisting()
    return () => {
      stopped = true
      if (retryTimer !== undefined) clearTimeout(retryTimer)
      retryTimer = undefined
      offEvent()
      offStatus()
    }
  }, 'schedule-auto-archive')
}
