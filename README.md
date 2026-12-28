# dsh-plugin-schedule-archive

DeepSeek Harness (`dsh`) plugin that closes the loop on scheduled task runs and archived session browsing:

- **`set_session_title` host tool**: lets scheduled runs rename their session to a concise task result or summary.
- **Auto-archive on completion**: watches scheduled task runs (`[SCHEDULE REMINDER]`) and archives each session once idle (skipping fixed target sessions, sweeping unarchived scheduled sessions on startup).
- **Sidebar archived tree**: renders a borderless **Archived / 已归档** section directly below **Workspaces** in the expanded sidebar, grouped by workspace with inline search, read-only viewing, and one-click unarchive (`↩`).

## Development

```sh
npm run build   # bundles src/client/*.js -> lib/client.js
npm test        # runs unit tests in tests/*.test.mjs
```

## Install

```sh
dsh plugin --profile web add /path/to/dsh-plugin-schedule-archive
```

Remove via CLI:

```sh
dsh plugin --profile web remove dsh-plugin-schedule-archive
```
