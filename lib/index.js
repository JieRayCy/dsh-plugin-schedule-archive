import { registerScheduleAutoArchive } from '../src/host/auto-archive.js'
import { registerSessionTitleTool } from '../src/host/session-title-tool.js'

export const name = 'schedule-archive'

export function apply(ctx) {
  ctx.inject(['workspaceRegistry', 'sessionPersistence', 'schedule'], (scope) => {
    registerScheduleAutoArchive(scope)
  })
  ctx.inject(['tools', 'sessionTitle'], (scope) => {
    registerSessionTitleTool(scope)
  })
}
