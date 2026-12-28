export var titleSchema = {
  type: 'object',
  additionalProperties: false,
  properties: {
    title: {
      type: 'string',
      description: 'New session title, e.g. "Issue #142" or "Daily build summary".',
    },
  },
  required: ['title'],
}

export function registerSessionTitleTool(ctx) {
  ctx.tools.register({
    name: 'set_session_title',
    description: 'Rename the current session title so the session list shows a concise summary of what this run handled.',
    parameters: titleSchema,
    output: {
      schema: {
        type: 'object',
        additionalProperties: false,
        properties: { title: { type: 'string' } },
        required: ['title'],
      },
      render: (_args, value) => [
        { type: 'text', text: String(value && value.title !== undefined ? value.title : '') },
      ],
    },
    async execute(args, exec) {
      const agent = exec && exec.agent
      if (agent === undefined) throw new Error('set_session_title requires a calling agent')
      const raw = args && typeof args === 'object' ? args.title : undefined
      const title = typeof raw === 'string' ? raw.trim() : ''
      if (title.length === 0) throw new Error('title must contain non-whitespace text')
      const snapshot = ctx.sessionTitle.rename(agent.session, title)
      return { title: snapshot.title }
    },
  })
}
