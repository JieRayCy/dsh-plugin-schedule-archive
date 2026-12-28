# dsh-plugin-schedule-archive

[中文](#中文说明) | [English](#english)

---

## 中文说明

DeepSeek Harness（`dsh`）插件，打通「定时任务运行 -> 会话自动归档 -> 侧边栏浏览归档记录」完整闭环：

### 功能特性

- **`set_session_title` 宿主工具**：允许定时任务在运行结束时将当前会话重命名为简洁的任务结论或摘要标题。
- **完成后自动归档**：监听由定时任务触发的运行（`[SCHEDULE REMINDER]`），在会话进入空闲状态后自动将其归档（跳过固定目标会话，并在启动时扫描补齐此前未归档的定时任务会话）。
- **侧边栏归档目录树**：在展开侧边栏的 **Workspaces** 下方渲染无边框的 **Archived / 已归档** 分组区，按「工作区 → 日期（近 7 天按日、7 天前按月）」三级阶梯右缩进聚合，支持行内筛选搜索、只读查看与一键取消归档（`↩`）。

### 目录结构

```text
├── lib/                 # 插件入口与构建产物（lib/index.js、lib/client.js）
├── scripts/
│   └── build-client.mjs # 零依赖脚本，打包 src/client/*.js -> lib/client.js
├── src/
│   ├── host/            # 宿主工具（set_session_title）与自动归档控制器
│   └── client/          # 侧边栏归档树 UI 与样式模块
└── tests/               # 单元测试（tests/*.test.mjs）
```

### 开发与测试

```sh
npm run build   # 打包 src/client/*.js -> lib/client.js
npm test        # 运行 tests/*.test.mjs 单元测试
```

### 安装与卸载

从 GitHub 安装：

```sh
dsh plugin --profile web add github:newCman1/dsh-plugin-schedule-archive
```

或从本地目录安装：

```sh
dsh plugin --profile web add /path/to/dsh-plugin-schedule-archive
```

通过命令行卸载：

```sh
dsh plugin --profile web remove dsh-plugin-schedule-archive
```

---

## English

DeepSeek Harness (`dsh`) plugin that closes the loop on scheduled task runs and archived session browsing:

### Features

- **`set_session_title` host tool**: lets scheduled runs rename their session to a concise task result or summary.
- **Auto-archive on completion**: watches scheduled task runs (`[SCHEDULE REMINDER]`) and archives each session once idle (skipping fixed target sessions, sweeping unarchived scheduled sessions on startup).
- **Sidebar archived tree**: renders a borderless **Archived / 已归档** section directly below **Workspaces** in the expanded sidebar, grouped by workspace and date (daily for the last 7 days, monthly beyond 7 days) with stepped indentation, inline search, read-only viewing, and one-click unarchive (`↩`).

### Project Structure

```text
├── lib/                 # Plugin entry & built client bundle (lib/index.js, lib/client.js)
├── scripts/
│   └── build-client.mjs # Zero-dependency bundler: src/client/*.js -> lib/client.js
├── src/
│   ├── host/            # Host tool (set_session_title) and auto-archive controller
│   └── client/          # Sidebar archived tree UI and styles
└── tests/               # Unit tests (tests/*.test.mjs)
```

### Development

```sh
npm run build   # bundles src/client/*.js -> lib/client.js
npm test        # runs unit tests in tests/*.test.mjs
```

### Install

From GitHub:

```sh
dsh plugin --profile web add github:newCman1/dsh-plugin-schedule-archive
```

Or from a local directory:

```sh
dsh plugin --profile web add /path/to/dsh-plugin-schedule-archive
```

Remove via CLI:

```sh
dsh plugin --profile web remove dsh-plugin-schedule-archive
```
