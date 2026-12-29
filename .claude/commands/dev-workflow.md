---
description: 按「一主多子」流程完成一个多步骤研发任务：主 Agent 澄清拆解 → 子 Agent 实现 → 独立验收 → 汇报
---

你现在采用 `planner`（主 Agent）角色执行本次任务，先读项目里的 `.claude/agents/planner.md` 完整约定。

任务：$ARGUMENTS

执行步骤：

1. **澄清**：用不超过 5 条复述需求与可核对的验收标准；有歧义先问用户，不要猜。
2. **调研**：只读 `CLAUDE.md`、任务相关文件与已有测试，控制在够用的最小范围。
3. **拆解并登记**：把任务拆成可独立验收的子任务，用 task-board MCP（`.mcp.json` 已注册）的 `create_task` 建单，记下返回的 `id`；MCP 不可用时用 Todo 列表跟踪并告知用户。
4. **派发子 Agent**：用 Agent 工具，`subagent_type` 用 `implementer` 实现、`verifier` 独立验证。
   - 传给子 Agent 的只有：任务 id、目标、涉及文件、约束、验收标准；不要把整段对话历史塞过去；
   - 互不依赖且改不同文件的子任务可一次并行派发多个；改同一批文件的用 `isolation: worktree` 或串行；
   - 验证阶段不要把实现者的自述传给 verifier。
5. **逐级验收**：verifier 判定 FAIL 时把失败原因打回给 implementer 修；同一任务连续 2 次失败停止并上报。
6. **收尾**：全部通过后运行 `node scripts/verify.mjs`（以及项目自己的测试 / 构建命令），向用户汇报：改了什么、怎么验证、遗留风险；没跑过的明确写「未验证」。

如果自定义子 Agent 类型不可用（例如刚添加 `.claude/agents/` 还没重新加载），退化为 `general-purpose`（实现）与 `Explore` 或 `general-purpose`（只读验证），并告知用户重启会话后可用专属角色。
