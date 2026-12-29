import assert from 'node:assert/strict'
import test from 'node:test'
import {
  buildArchivedGroups,
  createArchivedOpenController,
  currentMainSessionId,
  formatShortDate,
  groupSessionsByDate,
  pathBasename,
} from '../src/client/archived-tree.js'

test('buildArchivedGroups groups archived sessions by workspace, sorts by recency, and hides empty groups', () => {
  const workspaceSnapshot = {
    archivedSessionIds: ['s1', 's2', 's3', 's_sub', 's_blank', 's_orphan'],
    items: [
      {
        workspaceId: 'ws-app',
        title: 'my-app',
        path: '/home/user/my-app',
        sessionIds: ['s1', 's2', 's_active', 's_sub', 's_blank'],
      },
      {
        workspaceId: 'ws-empty',
        title: 'empty-ws',
        path: '/home/user/empty-ws',
        sessionIds: ['s_active_only'],
      },
      {
        workspaceId: 'ws-docs',
        title: '',
        path: '/home/user/docs',
        sessionIds: ['s3'],
      },
    ],
  }

  const sessionList = {
    byId: {
      s1: { id: 's1', displayTitle: 'Issue #142 Fix', updatedAt: 1000, blank: false },
      s2: { id: 's2', displayTitle: 'Daily Report', updatedAt: 3000, blank: false },
      s3: { id: 's3', displayTitle: 'Docs Refactor', updatedAt: 2000, blank: false },
      s_active: { id: 's_active', displayTitle: 'Active Chat', updatedAt: 4000, blank: false },
      s_active_only: { id: 's_active_only', displayTitle: 'Only Active', updatedAt: 4500, blank: false },
      s_sub: { id: 's_sub', displayTitle: 'Subagent', updatedAt: 5000, blank: false, origin: 'subagent' },
      s_blank: { id: 's_blank', displayTitle: 'Blank', updatedAt: 6000, blank: true },
      s_orphan: { id: 's_orphan', displayTitle: 'Orphaned Archive', updatedAt: 1500, blank: false },
    },
  }

  const full = buildArchivedGroups(workspaceSnapshot, sessionList, '', 'Ungrouped')
  assert.equal(full.totalCount, 4)
  assert.deepEqual(
    full.groups.map(g => ({ key: g.key, label: g.label, ids: g.sessions.map(s => s.id) })),
    [
      { key: 'ws-app', label: 'my-app', ids: ['s2', 's1'] },
      { key: 'ws-docs', label: 'docs', ids: ['s3'] },
      { key: '__ungrouped__', label: 'Ungrouped', ids: ['s_orphan'] },
    ],
  )

  const filteredByTitle = buildArchivedGroups(workspaceSnapshot, sessionList, 'Issue #142', 'Ungrouped')
  assert.equal(filteredByTitle.totalCount, 4)
  assert.equal(filteredByTitle.groups.length, 1)
  assert.deepEqual(filteredByTitle.groups[0].sessions.map(s => s.id), ['s1'])

  const filteredByWorkspace = buildArchivedGroups(workspaceSnapshot, sessionList, 'docs', 'Ungrouped')
  assert.equal(filteredByWorkspace.groups.length, 1)
  assert.equal(filteredByWorkspace.groups[0].key, 'ws-docs')
})

test('currentMainSessionId resolves parent root session for subagents', () => {
  const sessionList = {
    byId: {
      root: { id: 'root', retainedBy: {} },
      child: { id: 'child', origin: 'subagent', parentId: 'root', retainedBy: { mainView: 1 } },
    },
  }
  assert.equal(currentMainSessionId(sessionList), 'root')
})

test('formatShortDate formats same-day as HH:mm and older dates as M/D', () => {
  const ref = new Date(2026, 11, 28, 10, 30, 0).getTime()
  const sameDay = new Date(2026, 11, 28, 9, 5, 0).getTime()
  const earlier = new Date(2026, 11, 25, 18, 10, 0).getTime()

  assert.equal(formatShortDate(sameDay, ref), '09:05')
  assert.equal(formatShortDate(earlier, ref), '12/25')
  assert.equal(pathBasename('/home/user/docs/'), 'docs')
})

test('groupSessionsByDate buckets recent 7 days daily and older sessions by month', () => {
  const ref = new Date(2026, 11, 28, 19, 30, 0).getTime()
  const sessions = [
    { id: 't1', updatedAt: new Date(2026, 11, 28, 18, 0, 0).getTime() },
    { id: 'y1', updatedAt: new Date(2026, 11, 27, 15, 0, 0).getTime() },
    { id: 'd3', updatedAt: new Date(2026, 11, 25, 11, 0, 0).getTime() },
    { id: 'm1', updatedAt: new Date(2026, 11, 10, 9, 0, 0).getTime() },
    { id: 'm2', updatedAt: new Date(2026, 10, 20, 8, 0, 0).getTime() },
    { id: 'u1', updatedAt: 0 },
  ]

  const zhGroups = groupSessionsByDate(sessions, ref, true)
  assert.deepEqual(
    zhGroups.map(g => ({ key: g.key, label: g.label, kind: g.kind, ids: g.sessions.map(s => s.id) })),
    [
      { key: 'day:2026-12-28', label: '今天 · 12/28', kind: 'day', ids: ['t1'] },
      { key: 'day:2026-12-27', label: '昨天 · 12/27', kind: 'day', ids: ['y1'] },
      { key: 'day:2026-12-25', label: '12/25 · 周五', kind: 'day', ids: ['d3'] },
      { key: 'month:2026-12', label: '2026-12 (更早)', kind: 'month', ids: ['m1'] },
      { key: 'month:2026-11', label: '2026-11', kind: 'month', ids: ['m2'] },
      { key: 'unknown', label: '未知时间', kind: 'month', ids: ['u1'] },
    ],
  )

  const enGroups = groupSessionsByDate(sessions, ref, false)
  assert.deepEqual(
    enGroups.map(g => g.label),
    ['Today · 12/28', 'Yesterday · 12/27', '12/25 · Fri', '2026-12 (Earlier)', '2026-11', 'Unknown date'],
  )

  const future = [{ id: 'f1', updatedAt: new Date(2026, 11, 29, 8, 0, 0).getTime() }]
  assert.equal(groupSessionsByDate(future, ref, true)[0].label, '12/29 · 周二')
})

test('createArchivedOpenController keeps explicitly opened archived session open across immediate reconcile', () => {
  let archivedIds = ['arch-1']
  let clearCount = 0

  class MockUiWorkspace {
    constructor() {
      this.mainReference = { sessionId: 'active-1' }
    }

    openSession(id) {
      // Mirror UiWorkspaceService.replaceMain():
      // 1. sessions.retain(target) notifies sessions.list -> reconcile() -> clearArchivedCurrent()
      //    while mainReference still points to the previous session.
      this.clearArchivedCurrent()
      // 2. mainReference moves to target, then recentViews.show() and previous?.release()
      //    notify sessions.list -> reconcile() -> clearArchivedCurrent() again.
      this.mainReference = { sessionId: id }
      this.clearArchivedCurrent()
    }

    clearArchivedCurrent() {
      const current = this.mainReference && this.mainReference.sessionId
      if (current === undefined || !archivedIds.includes(current)) return false
      this.mainReference = undefined
      clearCount += 1
      return true
    }
  }

  const workspaces = { list: { getSnapshot: () => ({ archivedSessionIds: archivedIds }) } }
  const uiWorkspace = new MockUiWorkspace()
  const controller = createArchivedOpenController(uiWorkspace, workspaces)
  const dispose = controller.install()

  // First click on archived session while active session is open must keep it open.
  controller.openArchivedSession('arch-1')
  assert.equal(uiWorkspace.mainReference.sessionId, 'arch-1')
  assert.equal(clearCount, 0)

  // Subsequent background store updates keep viewing the archived session.
  assert.equal(uiWorkspace.clearArchivedCurrent(), false)
  assert.equal(uiWorkspace.mainReference.sessionId, 'arch-1')

  // Switching to an active session resets the guard; archiving it later still clears.
  uiWorkspace.openSession('active-2')
  assert.equal(uiWorkspace.mainReference.sessionId, 'active-2')
  archivedIds = ['arch-1', 'active-2']
  assert.equal(uiWorkspace.clearArchivedCurrent(), true)
  assert.equal(uiWorkspace.mainReference, undefined)
  assert.equal(clearCount, 1)

  // Unarchiving then re-archiving a viewed session clears it on re-archive.
  archivedIds = ['arch-1']
  controller.openArchivedSession('arch-1')
  archivedIds = []
  assert.equal(uiWorkspace.clearArchivedCurrent(), false)
  archivedIds = ['arch-1']
  assert.equal(uiWorkspace.clearArchivedCurrent(), true)
  assert.equal(uiWorkspace.mainReference, undefined)
  assert.equal(clearCount, 2)

  // Disposing restores the prototype behavior.
  dispose()
  uiWorkspace.openSession('arch-1')
  assert.equal(uiWorkspace.mainReference, undefined)
  assert.equal(clearCount, 3)
})
