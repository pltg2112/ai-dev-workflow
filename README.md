# ai-dev-workflow

把 AI 编程工具（Claude Code / Codex）用进日常研发的一套工作流模板：
**CLAUDE.md 项目约定 + 可复用 Skills + 主从 Agent 角色定义 + 任务板 MCP Server + 验收检查**。

所有内容都是与业务无关的通用示例，不包含任何公司代码与内部信息。

## 仓库结构

```
ai-dev-workflow/
├── CLAUDE.md                         # 项目约定模板：命令、规范、完成定义、禁止事项
├── .mcp.json                         # 注册任务板 MCP Server
├── verify.json                       # 验收检查的步骤清单
├── .claude/
│   ├── agents/
│   │   ├── planner.md                # 主 Agent：澄清、拆解、分发、审查、汇报
│   │   ├── implementer.md            # 子 Agent：在隔离上下文中实现单个任务
│   │   └── verifier.md               # 子 Agent：独立验证，不信任实现者自述
│   ├── commands/
│   │   └── dev-workflow.md           # /dev-workflow 命令：一句话触发一主多子完整流程
│   └── skills/
│       ├── frontend-ui-spec/SKILL.md # Vue 3 + Element Plus 后台页面开发规范
│       └── browser-verify/SKILL.md   # 用无头 Chrome 做真实页面验证
├── mcp/task-board/
│   ├── server.mjs                     # 零依赖 MCP stdio 服务（任务新增/列表/认领/完成）
│   ├── smoke.mjs                     # 冒烟测试：真实 stdio 走完整流程
│   └── README.md                     # 工具说明与注册方式
├── scripts/
│   ├── verify.mjs                    # 按 verify.json 顺序跑验收检查
│   └── check-skills.mjs              # 检查每个 SKILL.md 的 frontmatter 是否合法
└── docs/
    ├── workflow.md                   # 主从 Agent 协作流程与取舍
    └── demo-run.md                   # 一次真实运行记录：大文件分片上传（断点续传）
```

## 快速开始

```bash
git clone https://github.com/pltg2112/ai-dev-workflow.git
cd ai-dev-workflow
node scripts/verify.mjs   # Skills 结构检查 + 任务板 MCP 冒烟测试
```

在 Claude Code 中打开仓库即可生效：`.mcp.json` 会自动注册 `task-board` 服务，
`.claude/agents/`、`.claude/commands/` 与 `.claude/skills/` 会被自动发现。

接到一个多步骤任务时直接输入 `/dev-workflow` 触发：

```text
/dev-workflow 给 xxx 模块加 yyy 功能，并补测试
```

主 Agent 会按 `.claude/agents/planner.md` 澄清需求、建任务单、派发 `implementer` / `verifier` 子 Agent、
逐级验收，最后跑 `node scripts/verify.mjs` 并汇报。详见 [.claude/commands/dev-workflow.md](.claude/commands/dev-workflow.md)。

## 五块内容

### 1. CLAUDE.md：把约定写进项目

`CLAUDE.md` 是 AI 每次进入项目都会读到的固定上下文，只写四类东西：

- 常用命令（安装、启动、测试、构建、统一验收检查）
- 代码规范（其余细则指向对应 skill）
- 完成定义：验收标准逐条有证据、`verify.mjs` 通过、无无关改动
- 禁止事项：不提交推送、不写密钥、不删测试、不扩大范围

模板见 [CLAUDE.md](CLAUDE.md)，占位符换成项目真实信息即可。

### 2. Skills：把规范沉淀成可触发的能力

- [frontend-ui-spec](.claude/skills/frontend-ui-spec/SKILL.md)：页面骨架、弹窗、按钮、表单、筛选栏、表格、分页、空态、
  查询防重与竞态、主题变量、注释规范，末尾附完成前自检清单。
- [browser-verify](.claude/skills/browser-verify/SKILL.md)：无头 Chrome 启动、接口拦截与 mock、断言方式、
  验证生产构建产物时的注意点、收尾报告要求。

写法要点（`check-skills.mjs` 会检查）：

- `description` 写清"什么时候用"并带触发词，AI 靠它判断是否加载这个 skill。
- 规则写成可执行、可检查的条目；能用代码示例表达的就给代码。
- 每条规则注明原因或验证方法，AI 才会在边界情况下做对。

### 3. 主从 Agent：任务拆解、上下文隔离、逐级验收

| 角色 | 职责 | 上下文 |
| --- | --- | --- |
| `planner` | 澄清需求、拆任务、建单、分发给子 Agent、逐级验收、最终汇报 | 只有需求、任务清单、验收结论 |
| `implementer` | 实现单个任务并自测，提交改动摘要与验证输出 | 只有该任务说明和相关文件 |
| `verifier` | 按验收标准重新验证并判定 PASS / FAIL | 只有验收标准和改动文件列表 |

完整流程与取舍见 [docs/workflow.md](docs/workflow.md)；日常用 [.claude/commands/dev-workflow.md](.claude/commands/dev-workflow.md)
（`/dev-workflow <任务>`）一句话触发整条流程。

### 4. 任务板 MCP Server：零依赖、可运行的 MCP 实现

`mcp/task-board/server.mjs` 用纯 Node.js 实现 MCP stdio 协议（newline-delimited JSON-RPC 2.0），
没有任何 npm 依赖，提供 5 个工具：

| 工具 | 作用 |
| --- | --- |
| `create_task` | 主 Agent 登记子任务，`description` 写验收标准 |
| `list_tasks` | 按状态 / 负责人过滤 |
| `get_task` | 查看单个任务 |
| `claim_task` | 子 Agent 认领，状态变为 `in_progress` |
| `complete_task` | 子 Agent 提交改动摘要与验证结果，状态变为 `done` |

覆盖 `initialize`（协议版本协商）、`notifications/initialized`、`ping`、`tools/list`、`tools/call`，
未知方法返回 `-32601`，非法 JSON 返回 `-32700`。任务持久化到 `.taskboard.json`。
详见 [mcp/task-board/README.md](mcp/task-board/README.md)。

### 5. 验收检查脚本

`node scripts/verify.mjs` 按 `verify.json` 顺序执行检查，任一步失败即整体失败（exit 1）：

1. `check-skills.mjs`：每个 skill 的 frontmatter 含 `name`（与目录名一致）、`description`（含使用时机或触发词）
2. `task-board` 冒烟测试：真实 stdio 走完 initialize → tools/list → create → list → claim → complete → 持久化

它只是一个需要主动运行的本地检查脚本，本身不拦截任何操作；要变成真正的"门禁"，需要把它挂到 git hook 或 CI 必过项，
或者像本项目一样写进 `CLAUDE.md` 的完成定义，由 Agent 每次交付前执行。

## 实测输出

```text
> Skills 结构检查
  ok   browser-verify
  ok   frontend-ui-spec

全部 2 个 skill 通过检查

> 任务板 MCP 冒烟测试
  ok - initialize 返回 serverInfo
  ok - initialize 协商协议版本
  ok - tools/list 返回 5 个工具
  ...
smoke ok (12 checks)

全部 2 个验收步骤通过
```

## 设计取舍

- **只用文件与标准协议**：任务板是单个 JSON 文件 + stdio JSON-RPC，不依赖数据库、不依赖厂商 SDK，换任何 MCP 客户端都能跑。
- **子 Agent 不继承对话历史**：只传任务说明与文件路径，避免把主 Agent 的探索过程带进去；
  主 Agent 用任务板而不是对话记忆跟踪进度。
- **验证者独立于实现者**：不读实现者的自述，只看验收标准与证据；同一任务连续 2 次失败即停止上报。
- **规范同步校验**：skill 的 frontmatter 被脚本检查，避免新增 skill 时格式写错导致 AI 不加载。
- **不包含**：具体业务代码、公司内部 API、内部组件库名称与任何密钥。

## 对应能力

| 能力 | 对应文件 |
| --- | --- |
| 用 CLAUDE.md / skills 定制开发工作流 | `CLAUDE.md`、`.claude/skills/` |
| 把开发规范沉淀为可复用的 skill | `frontend-ui-spec`、`check-skills.mjs` |
| 基于工具协议发现、描述并执行工具 | `mcp/task-board/server.mjs` |
| 主从 Agent 任务拆解、上下文隔离、逐级验收 | `.claude/agents/`、`.claude/commands/dev-workflow.md`、`docs/workflow.md` |
| 审查 AI 生成代码、保障交付质量 | `verifier.md`、`verify.mjs`、`browser-verify` |

## License

[MIT](LICENSE)
