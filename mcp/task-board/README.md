# task-board MCP Server

零依赖的 MCP stdio 服务，用 JSON-RPC 2.0（按行分隔）实现，不需要安装 SDK 或任何 npm 包。
主 Agent 把拆好的子任务写进来，子 Agent 认领、提交结果，任务板就是协作状态的唯一来源。

## 工具

| 工具 | 作用 | 关键参数 |
| --- | --- | --- |
| `create_task` | 创建子任务 | `title`（必填）、`description`（验收标准）、`assignee`、`parentId` |
| `list_tasks` | 按状态 / 负责人过滤 | `status`（`todo` / `in_progress` / `done`）、`assignee` |
| `get_task` | 查看任务详情 | `id` |
| `claim_task` | 认领任务，状态变为 `in_progress` | `id`、`assignee` |
| `complete_task` | 提交结果，状态变为 `done` | `id`、`summary`（改动摘要 + 验证结果） |

## 运行

```bash
node mcp/task-board/smoke.mjs   # 冒烟测试：真实 stdio 走完整流程
```

在 Claude Code 中注册（仓库根目录已带 `.mcp.json`）：

```json
{
  "mcpServers": {
    "task-board": {
      "command": "node",
      "args": ["mcp/task-board/server.mjs"],
      "env": { "TASK_BOARD_FILE": ".taskboard.json" }
    }
  }
}
```

其他 MCP 客户端把 `command` / `args` 换成自己的配置格式即可。任务文件路径通过
`TASK_BOARD_FILE` 指定，默认是启动目录下的 `.taskboard.json`，建议加进 `.gitignore`。

## 协议覆盖

- `initialize`：协商协议版本（兼容 `2025-06-18` / `2025-03-26` / `2024-11-05`）
- `notifications/initialized`
- `ping`
- `tools/list`
- `tools/call`：未知工具或参数错误返回 `isError: true` 的文本结果，不中断连接
- 未知方法返回 JSON-RPC `-32601`，非法 JSON 返回 `-32700`

日志只写 stderr，stdout 仅输出协议消息。
