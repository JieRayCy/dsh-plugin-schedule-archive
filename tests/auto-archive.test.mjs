import assert from 'node:assert/strict'
import test from 'node:test'
import { registerScheduleAutoArchive } from '../src/host/auto-archive.js'

test('registerScheduleAutoArchive archives non-fixed scheduled session when agent goes idle', async () => {
  const listeners = {}
  const archived = []
  const ctx = {
    workspaceRegistry: {
      archivedSessionIds: [],
      async archiveSession(sessionId) {
        archived.push(sessionId)
      },
    },
    sessionPersistence: {
      async list() { return [] },
    },
    schedule: {
      async catalog() {
        return [{ target: { kind: 'session', sessionId: 'fixed-1' } }]
      },
    },
    logger: {
      info() {},
      warn() {},
    },
    on(event, fn) {
      listeners[event] = fn
      return () => {}
    },
    effect(fn) {
      return fn()
    },
  }

  registerScheduleAutoArchive(ctx)

  listeners['session/event']({ id: 'sched-1' }, {
    type: 'user/message',
    data: {
      source: { kind: 'schedule' },
      content: [{ type: 'text', text: '[SCHEDULE REMINDER] run check' }],
    },
  })
  listeners['session/event']({ id: 'fixed-1' }, {
    type: 'user/message',
    data: {
      source: { kind: 'schedule' },
      content: [{ type: 'text', text: '[SCHEDULE REMINDER] fixed run' }],
    },
  })

  listeners['agent/status']({ agent: { session: { id: 'fixed-1' } }, status: 'idle' })
  listeners['agent/status']({ agent: { session: { id: 'sched-1' } }, status: 'idle' })

  await new Promise(resolve => setTimeout(resolve, 20))
  assert.deepEqual(archived, ['sched-1'])
})
