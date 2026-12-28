var ARCHIVED_OPEN_STORAGE_KEY = 'dsh-schedule-archive:section-open'
var ARCHIVED_GROUPS_STORAGE_KEY = 'dsh-schedule-archive:groups'

function readStoredBool(key, fallback) {
  try {
    var raw = window.localStorage.getItem(key)
    if (raw === '1') return true
    if (raw === '0') return false
  } catch {
    // Ignore storage restrictions.
  }
  return fallback
}

function writeStoredBool(key, value) {
  try {
    window.localStorage.setItem(key, value ? '1' : '0')
  } catch {
    // Ignore storage restrictions.
  }
}

function readStoredSet(key) {
  var set = new Set()
  try {
    var raw = window.localStorage.getItem(key)
    if (raw) {
      var parsed = JSON.parse(raw)
      if (Array.isArray(parsed)) {
        for (var i = 0; i < parsed.length; i += 1) set.add(String(parsed[i]))
      }
    }
  } catch {
    // Ignore storage restrictions.
  }
  return set
}

function writeStoredSet(key, set) {
  try {
    window.localStorage.setItem(key, JSON.stringify(Array.from(set)))
  } catch {
    // Ignore storage restrictions.
  }
}

function isZhLocale() {
  var lang = typeof document !== 'undefined' && document.documentElement
    ? String(document.documentElement.lang || '')
    : ''
  return /^zh/i.test(lang)
}

function archivedLabel(zhText, enText) {
  return isZhLocale() ? zhText : enText
}

export function pathBasename(pathValue) {
  var raw = String(pathValue || '').replace(/[\\/]+$/, '')
  if (!raw) return ''
  var parts = raw.split(/[\\/]/)
  return parts[parts.length - 1] || raw
}

export function formatShortDate(timestamp, referenceNow) {
  if (!timestamp || typeof timestamp !== 'number') return ''
  var date = new Date(timestamp)
  if (Number.isNaN(date.getTime())) return ''
  var now = referenceNow !== undefined ? new Date(referenceNow) : new Date()
  if (
    date.getFullYear() === now.getFullYear()
    && date.getMonth() === now.getMonth()
    && date.getDate() === now.getDate()
  ) {
    var hh = String(date.getHours()).padStart(2, '0')
    var mm = String(date.getMinutes()).padStart(2, '0')
    return hh + ':' + mm
  }
  var m = String(date.getMonth() + 1)
  var d = String(date.getDate())
  return m + '/' + d
}

export function currentMainSessionId(sessionList) {
  if (!sessionList || !sessionList.byId) return undefined
  var values = Object.values(sessionList.byId)
  var active
  for (var i = 0; i < values.length; i += 1) {
    var row = values[i]
    if (row && row.retainedBy && (row.retainedBy.mainView || 0) > 0) {
      active = row
      break
    }
  }
  var seen = new Set()
  while (
    active
    && (active.origin === 'subagent' || active.origin === 'side')
    && active.parentId !== undefined
    && !seen.has(active.id)
  ) {
    seen.add(active.id)
    var parent = sessionList.byId[active.parentId]
    if (!parent) break
    active = parent
  }
  return active ? active.id : undefined
}

export function buildArchivedGroups(workspaceSnapshot, sessionList, query, ungroupedLabelOverride) {
  if (!workspaceSnapshot || !sessionList || !sessionList.byId) {
    return { groups: [], totalCount: 0 }
  }
  var archivedIds = Array.isArray(workspaceSnapshot.archivedSessionIds)
    ? workspaceSnapshot.archivedSessionIds
    : []
  if (archivedIds.length === 0) return { groups: [], totalCount: 0 }

  var archivedSet = new Set(archivedIds)
  var accounted = new Set()
  var byId = sessionList.byId
  var workspaces = Array.isArray(workspaceSnapshot.items) ? workspaceSnapshot.items : []
  var q = String(query || '').trim().toLowerCase()
  var groups = []
  var totalCount = 0

  function includeSummary(summary, workspaceLabel) {
    if (!summary || summary.blank) return false
    if (summary.origin === 'subagent' || summary.origin === 'side') return false
    if (!q) return true
    var title = String(summary.displayTitle || summary.title || summary.id || '').toLowerCase()
    var wsText = String(workspaceLabel || '').toLowerCase()
    var idText = String(summary.id || '').toLowerCase()
    return title.indexOf(q) !== -1 || wsText.indexOf(q) !== -1 || idText.indexOf(q) !== -1
  }

  for (var w = 0; w < workspaces.length; w += 1) {
    var ws = workspaces[w]
    if (!ws) continue
    var label = ws.title || pathBasename(ws.path) || ws.workspaceId
    var wsSessionIds = Array.isArray(ws.sessionIds) ? ws.sessionIds : []
    var members = []
    var rawCount = 0
    for (var s = 0; s < wsSessionIds.length; s += 1) {
      var sid = wsSessionIds[s]
      var summary = byId[sid]
      if (!summary) continue
      accounted.add(sid)
      if (!archivedSet.has(sid)) continue
      if (summary.blank || summary.origin === 'subagent' || summary.origin === 'side') continue
      rawCount += 1
      if (includeSummary(summary, label)) members.push(summary)
    }
    totalCount += rawCount
    if (members.length === 0) continue
    members.sort(function (a, b) { return (b.updatedAt || 0) - (a.updatedAt || 0) })
    groups.push({
      key: ws.workspaceId,
      label: label,
      sessions: members,
    })
  }

  var ungroupedLabel = ungroupedLabelOverride || archivedLabel('未归属工作区', 'Ungrouped')
  var ungrouped = []
  for (var a = 0; a < archivedIds.length; a += 1) {
    var aid = archivedIds[a]
    if (accounted.has(aid)) continue
    var uSummary = byId[aid]
    if (!uSummary || uSummary.blank) continue
    if (uSummary.origin === 'subagent' || uSummary.origin === 'side') continue
    totalCount += 1
    if (includeSummary(uSummary, ungroupedLabel)) ungrouped.push(uSummary)
  }
  if (ungrouped.length > 0) {
    ungrouped.sort(function (a, b) { return (b.updatedAt || 0) - (a.updatedAt || 0) })
    groups.push({
      key: '__ungrouped__',
      label: ungroupedLabel,
      sessions: ungrouped,
    })
  }

  return { groups: groups, totalCount: totalCount }
}

function useObservableSnapshot(React, observable) {
  var subscribe = React.useCallback(function (listener) {
    if (!observable || typeof observable.subscribe !== 'function') return function () {}
    return observable.subscribe(listener)
  }, [observable])
  var getSnapshot = React.useCallback(function () {
    return observable && typeof observable.getSnapshot === 'function'
      ? observable.getSnapshot()
      : undefined
  }, [observable])
  return React.useSyncExternalStore(subscribe, getSnapshot, getSnapshot)
}

function makeSvgIcon(React, className, viewBox, children) {
  return React.createElement(
    'svg',
    {
      className: className,
      viewBox: viewBox,
      width: 14,
      height: 14,
      fill: 'none',
      stroke: 'currentColor',
      strokeWidth: 1.5,
      strokeLinecap: 'round',
      strokeLinejoin: 'round',
      'aria-hidden': 'true',
    },
    children
  )
}

export function createArchivedSectionComponent(React, ctx) {
  return function ArchivedTreeSection() {
    var workspaceSnapshot = useObservableSnapshot(React, ctx.workspaces.list)
    var sessionList = useObservableSnapshot(React, ctx.sessions.list)
    var [sectionOpen, setSectionOpen] = React.useState(function () {
      return readStoredBool(ARCHIVED_OPEN_STORAGE_KEY, true)
    })
    var [expandedGroups, setExpandedGroups] = React.useState(function () {
      return readStoredSet(ARCHIVED_GROUPS_STORAGE_KEY)
    })
    var [searchOpen, setSearchOpen] = React.useState(false)
    var [query, setQuery] = React.useState('')
    var [restoringIds, setRestoringIds] = React.useState(function () { return new Set() })
    var searchInputRef = React.useRef(null)

    var currentId = React.useMemo(function () {
      return currentMainSessionId(sessionList)
    }, [sessionList])

    var derived = React.useMemo(function () {
      return buildArchivedGroups(workspaceSnapshot, sessionList, searchOpen ? query : '')
    }, [workspaceSnapshot, sessionList, searchOpen, query])

    var currentGroupKey = React.useMemo(function () {
      if (!currentId) return undefined
      for (var i = 0; i < derived.groups.length; i += 1) {
        var list = derived.groups[i].sessions
        for (var j = 0; j < list.length; j += 1) {
          if (list[j].id === currentId) return derived.groups[i].key
        }
      }
      return undefined
    }, [derived.groups, currentId])

    React.useEffect(function () {
      if (searchOpen && searchInputRef.current) {
        searchInputRef.current.focus()
      }
    }, [searchOpen])

    if (derived.totalCount === 0) return null

    var toggleSection = function () {
      setSectionOpen(function (prev) {
        var next = !prev
        writeStoredBool(ARCHIVED_OPEN_STORAGE_KEY, next)
        return next
      })
    }

    var toggleGroup = function (key) {
      setExpandedGroups(function (prev) {
        var next = new Set(prev)
        if (next.has(key)) next.delete(key)
        else next.add(key)
        writeStoredSet(ARCHIVED_GROUPS_STORAGE_KEY, next)
        return next
      })
    }

    var handleUnarchive = function (event, sessionId) {
      event.stopPropagation()
      if (restoringIds.has(sessionId)) return
      setRestoringIds(function (prev) {
        var next = new Set(prev)
        next.add(sessionId)
        return next
      })
      Promise.resolve(ctx.uiWorkspace.unarchiveSession(sessionId))
        .catch(function (err) {
          if (ctx.logger && typeof ctx.logger.warn === 'function') {
            ctx.logger.warn('schedule-archive: unarchive failed', err)
          }
        })
        .finally(function () {
          setRestoringIds(function (prev) {
            var next = new Set(prev)
            next.delete(sessionId)
            return next
          })
        })
    }

    var isSearching = searchOpen && query.trim().length > 0

    return React.createElement(
      'div',
      { className: 'dsh-schedule-archive-section' },
      React.createElement(
        'div',
        { className: 'dsh-schedule-archive-header' },
        React.createElement(
          'button',
          {
            type: 'button',
            className: 'dsh-schedule-archive-heading',
            'aria-expanded': sectionOpen,
            onClick: toggleSection,
          },
          React.createElement('span', null, archivedLabel('已归档', 'Archived')),
          React.createElement('span', { className: 'dsh-schedule-archive-total' }, String(derived.totalCount))
        ),
        React.createElement(
          'div',
          { className: 'dsh-schedule-archive-actions' },
          React.createElement(
            'button',
            {
              type: 'button',
              className: 'dsh-schedule-archive-icon-btn' + (searchOpen ? ' is-active' : ''),
              title: archivedLabel('筛选已归档对话', 'Filter archived'),
              'aria-label': archivedLabel('筛选已归档对话', 'Filter archived'),
              onClick: function () {
                setSearchOpen(function (prev) {
                  if (prev) setQuery('')
                  else if (!sectionOpen) {
                    setSectionOpen(true)
                    writeStoredBool(ARCHIVED_OPEN_STORAGE_KEY, true)
                  }
                  return !prev
                })
              },
            },
            makeSvgIcon(React, null, '0 0 16 16', [
              React.createElement('circle', { key: 'c', cx: '7', cy: '7', r: '4.5' }),
              React.createElement('path', { key: 'p', d: 'M10.4 10.4 13.5 13.5' }),
            ])
          ),
          React.createElement(
            'button',
            {
              type: 'button',
              className: 'dsh-schedule-archive-icon-btn',
              title: sectionOpen ? archivedLabel('收起已归档', 'Collapse archived') : archivedLabel('展开已归档', 'Expand archived'),
              'aria-label': sectionOpen ? archivedLabel('收起已归档', 'Collapse archived') : archivedLabel('展开已归档', 'Expand archived'),
              onClick: toggleSection,
            },
            makeSvgIcon(React, 'dsh-schedule-archive-chevron' + (sectionOpen ? ' is-open' : ''), '0 0 16 16', [
              React.createElement('path', { key: 'p', d: 'M6 4l4 4-4 4' }),
            ])
          )
        )
      ),
      sectionOpen && searchOpen && React.createElement(
        'div',
        { className: 'dsh-schedule-archive-search' },
        makeSvgIcon(React, null, '0 0 16 16', [
          React.createElement('circle', { key: 'c', cx: '7', cy: '7', r: '4.5' }),
          React.createElement('path', { key: 'p', d: 'M10.4 10.4 13.5 13.5' }),
        ]),
        React.createElement('input', {
          ref: searchInputRef,
          type: 'text',
          value: query,
          placeholder: archivedLabel('搜索已归档对话…', 'Filter archived…'),
          onChange: function (e) { setQuery(e.target.value) },
          onKeyDown: function (e) {
            if (e.key === 'Escape') {
              setQuery('')
              setSearchOpen(false)
            }
          },
        }),
        query && React.createElement(
          'button',
          {
            type: 'button',
            className: 'dsh-schedule-archive-unarchive',
            style: { display: 'inline-flex' },
            'aria-label': archivedLabel('清空', 'Clear'),
            onClick: function () { setQuery('') },
          },
          makeSvgIcon(React, null, '0 0 16 16', [
            React.createElement('path', { key: 'p', d: 'M4.5 4.5l7 7M11.5 4.5l-7 7' }),
          ])
        )
      ),
      sectionOpen && derived.groups.length === 0 && React.createElement(
        'div',
        { className: 'dsh-schedule-archive-empty' },
        archivedLabel('无匹配的已归档对话', 'No matching archived sessions')
      ),
      sectionOpen && derived.groups.map(function (group) {
        var isExpanded = isSearching || expandedGroups.has(group.key) || group.key === currentGroupKey
        return React.createElement(
          'div',
          { key: group.key },
          React.createElement(
            'button',
            {
              type: 'button',
              className: 'dsh-schedule-archive-group',
              'aria-expanded': isExpanded,
              onClick: function () { toggleGroup(group.key) },
            },
            makeSvgIcon(React, 'dsh-schedule-archive-chevron' + (isExpanded ? ' is-open' : ''), '0 0 16 16', [
              React.createElement('path', { key: 'p', d: 'M6 4l4 4-4 4' }),
            ]),
            makeSvgIcon(React, 'dsh-schedule-archive-folder', '0 0 16 16', [
              React.createElement('path', { key: 'p', d: 'M1.8 4.2A1.4 1.4 0 0 1 3.2 2.8h3.2l1.6 1.6h4.8a1.4 1.4 0 0 1 1.4 1.4v6a1.4 1.4 0 0 1-1.4 1.4H3.2a1.4 1.4 0 0 1-1.4-1.4z' }),
            ]),
            React.createElement('span', { className: 'dsh-schedule-archive-group-label', title: group.label }, group.label),
            React.createElement('span', { className: 'dsh-schedule-archive-group-count' }, String(group.sessions.length))
          ),
          isExpanded && React.createElement(
            'div',
            { className: 'dsh-schedule-archive-list', role: 'group', 'aria-label': group.label },
            group.sessions.map(function (session) {
              var selected = session.id === currentId
              var label = session.displayTitle || session.title || session.id
              var restoring = restoringIds.has(session.id)
              return React.createElement(
                'div',
                {
                  key: session.id,
                  role: 'button',
                  tabIndex: 0,
                  className: 'dsh-schedule-archive-row' + (selected ? ' is-selected' : ''),
                  title: label,
                  onClick: function () { ctx.uiWorkspace.openSession(session.id) },
                  onKeyDown: function (e) {
                    if (e.target !== e.currentTarget) return
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault()
                      ctx.uiWorkspace.openSession(session.id)
                    }
                  },
                },
                React.createElement('span', { className: 'dsh-schedule-archive-title' }, label),
                React.createElement('span', { className: 'dsh-schedule-archive-time' }, formatShortDate(session.updatedAt)),
                React.createElement(
                  'button',
                  {
                    type: 'button',
                    className: 'dsh-schedule-archive-unarchive',
                    disabled: restoring,
                    title: archivedLabel('取消归档', 'Unarchive'),
                    'aria-label': archivedLabel('取消归档', 'Unarchive'),
                    onClick: function (e) { handleUnarchive(e, session.id) },
                  },
                  makeSvgIcon(React, null, '0 0 16 16', [
                    React.createElement('path', { key: 'p1', d: 'M4.5 5.5H10a3 3 0 0 1 0 6H6.5' }),
                    React.createElement('path', { key: 'p2', d: 'M6.2 3.4 3.8 5.5l2.4 2.1' }),
                  ])
                )
              )
            })
          )
        )
      })
    )
  }
}

export function createArchivedHostComponent(React, ReactDOM, ArchivedTreeSection) {
  return function ArchivedTreeHost(props) {
    var wide = props && props.wide === true
    var [target, setTarget] = React.useState(null)

    React.useEffect(function () {
      if (!wide) {
        var stale = document.querySelectorAll('[data-schedule-archive-host]')
        for (var i = 0; i < stale.length; i += 1) stale[i].remove()
        setTarget(null)
        return undefined
      }

      var disposed = false
      var attachedHost = null

      var syncMount = function () {
        if (disposed) return
        if (attachedHost && attachedHost.isConnected && attachedHost.parentElement) return
        var scrollport = document.querySelector('[data-sidebar-scrollport]')
        if (!scrollport) return
        var wsHeader = scrollport.querySelector('[data-sidebar-workspace-header]')
        if (!wsHeader || !wsHeader.parentElement || !wsHeader.parentElement.parentElement) return
        var browserRoot = wsHeader.parentElement
        var regionArea = browserRoot.parentElement
        var existing = regionArea.querySelector(':scope > [data-schedule-archive-host]')
        if (!existing) {
          existing = document.createElement('div')
          existing.className = 'dsh-schedule-archive-host'
          existing.setAttribute('data-schedule-archive-host', '')
          regionArea.appendChild(existing)
        }
        attachedHost = existing
        setTarget(existing)
      }

      syncMount()
      var observer = new MutationObserver(syncMount)
      observer.observe(document.body, { childList: true, subtree: true })

      return function () {
        disposed = true
        observer.disconnect()
        if (attachedHost && attachedHost.isConnected) attachedHost.remove()
        setTarget(null)
      }
    }, [wide])

    if (!wide || !target) return null
    return ReactDOM.createPortal(React.createElement(ArchivedTreeSection), target)
  }
}
