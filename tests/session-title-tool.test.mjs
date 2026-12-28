import assert from 'node:assert/strict'
import test from 'node:test'
import { registerSessionTitleTool } from '../src/host/session-title-tool.js'

test('registerSessionTitleTool registers set_session_title and trims title', async () => {
  let registered = null
  const renamed = []
  const ctx = {
    tools: {
      register(def) { registered = def },
    },
    sessionTitle: {
      rename(session, title) {
        renamed.push({ session, title })
        return { title }
      },
    },
  }

  registerSessionTitleTool(ctx)
  assert.equal(registered.name, 'set_session_title')

  const result = await registered.execute({ title: '  Task #42  ' }, { agent: { session: { id: 's1' } } })
  assert.deepEqual(result, { title: 'Task #42' })
  assert.equal(renamed.length, 1)
  assert.equal(renamed[0].title, 'Task #42')
  assert.deepEqual(registered.output.render({}, result), [{ type: 'text', text: 'Task #42' }])

  await assert.rejects(() => registered.execute({ title: '   ' }, { agent: { session: {} } }), /non-whitespace/)
  await assert.rejects(() => registered.execute({ title: 'Task #1' }, {}), /calling agent/)
})
