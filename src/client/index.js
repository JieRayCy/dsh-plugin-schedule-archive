import React from 'react'
import ReactDOM from 'react-dom'
import {
  createArchivedHostComponent,
  createArchivedOpenController,
  createArchivedSectionComponent,
} from './archived-tree.js'
import { ARCHIVED_CSS } from './styles.js'

export var inject = ['slots', 'workspaces', 'sessions', 'uiWorkspace']

export function apply(ctx) {
  var navGuard = createArchivedOpenController(ctx.uiWorkspace, ctx.workspaces)
  var ArchivedTreeSection = createArchivedSectionComponent(React, ctx, navGuard.openArchivedSession)
  var ArchivedTreeHost = createArchivedHostComponent(React, ReactDOM, ArchivedTreeSection)

  ctx.effect(function () {
    return navGuard.install()
  }, 'schedule-archive: archived navigation guard')

  ctx.effect(function () {
    var style = document.createElement('style')
    style.setAttribute('data-schedule-archive-style', '')
    style.textContent = ARCHIVED_CSS
    document.head.appendChild(style)
    return function () {
      style.remove()
    }
  }, 'schedule-archive: sidebar styles')

  ctx.slots.inject('sidebar.footer.action', function () {
    return ctx.slots.register({
      name: 'sidebar.footer.action',
      id: 'schedule-archive-tree',
      order: 900,
    }, ArchivedTreeHost)
  })
}
