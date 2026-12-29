#!/usr/bin/env node
/**
 * task-board MCP Server
 *
 * 零依赖的 MCP stdio 服务（newline-delimited JSON-RPC 2.0）。
 * 主 Agent 拆解需求后把子任务写进任务板，子 Agent 认领并提交结果，
 * 查看任务板即可知道每个子任务的进度与产出，不依赖任何外部服务。
 *
 * 环境变量：
 *   TASK_BOARD_FILE  任务文件路径，默认当前目录 .taskboard.json
 */
import { createInterface } from 'node:readline';
import { existsSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { randomUUID } from 'node:crypto';

const STORE_PATH = resolve(process.env.TASK_BOARD_FILE ?? '.taskboard.json');
const SERVER_INFO = { name: 'task-board', version: '0.1.0' };
const PROTOCOL_VERSIONS = ['2025-06-18', '2025-03-26', '2024-11-05'];

const TOOLS = [
  {
    name: 'create_task',
    description:
      '创建一个子任务。主 Agent 拆解需求后，为每个子任务调用一次，description 里写明验收标准。',
    inputSchema: {
      type: 'object',
      properties: {
        title: { type: 'string', description: '任务标题' },
        description: { type: 'string', description: '任务说明与验收标准' },
        assignee: { type: 'string', description: '负责的 Agent 角色，如 implementer / verifier' },
        parentId: { type: 'string', description: '父任务 ID（可选）' },
      },
      required: ['title'],
    },
  },
  {
    name: 'list_tasks',
    description: '列出任务，可按状态或负责人过滤。',
    inputSchema: {
      type: 'object',
      properties: {
        status: { type: 'string', enum: ['todo', 'in_progress', 'done'], description: '任务状态' },
        assignee: { type: 'string', description: '负责人角色' },
      },
    },
  },
  {
    name: 'get_task',
    description: '查看单个任务详情。',
    inputSchema: {
      type: 'object',
      properties: { id: { type: 'string', description: '任务 ID' } },
      required: ['id'],
    },
  },
  {
    name: 'claim_task',
    description: '子 Agent 开始处理任务时调用，状态变为 in_progress 并记录负责人。',
    inputSchema: {
      type: 'object',
      properties: {
        id: { type: 'string', description: '任务 ID' },
        assignee: { type: 'string', description: '认领人角色' },
      },
      required: ['id', 'assignee'],
    },
  },
  {
    name: 'complete_task',
    description: '子 Agent 完成任务后提交结果：summary 写明改动摘要、验证命令与输出、遗留风险。',
    inputSchema: {
      type: 'object',
      properties: {
        id: { type: 'string', description: '任务 ID' },
        summary: { type: 'string', description: '改动摘要与验证结果' },
      },
      required: ['id', 'summary'],
    },
  },
];

// ---------- 存储：单个 JSON 文件，先写临时文件再改名，避免半截文件 ----------

function loadDb() {
  if (!existsSync(STORE_PATH)) return { tasks: [] };
  try {
    const data = JSON.parse(readFileSync(STORE_PATH, 'utf8'));
    return { tasks: Array.isArray(data.tasks) ? data.tasks : [] };
  } catch (err) {
    console.error(`[task-board] 读取 ${STORE_PATH} 失败，按空任务板处理：${err.message}`);
    return { tasks: [] };
  }
}

function saveDb(db) {
  const tmp = `${STORE_PATH}.${process.pid}.tmp`;
  writeFileSync(tmp, `${JSON.stringify(db, null, 2)}\n`, 'utf8');
  renameSync(tmp, STORE_PATH);
}

function findTask(db, id) {
  const task = db.tasks.find((t) => t.id === id);
  if (!task) throw new Error(`任务不存在：${id}`);
  return task;
}

const HANDLERS = {
  create_task(args) {
    if (!args.title) throw new Error('title 必填');
    const db = loadDb();
    const now = new Date().toISOString();
    const task = {
      id: `T-${randomUUID().slice(0, 8)}`,
      title: args.title,
      description: args.description ?? '',
      assignee: args.assignee ?? '',
      parentId: args.parentId ?? null,
      status: 'todo',
      summary: '',
      createdAt: now,
      updatedAt: now,
    };
    db.tasks.push(task);
    saveDb(db);
    return task;
  },

  list_tasks(args = {}) {
    return loadDb().tasks.filter(
      (t) =>
        (!args.status || t.status === args.status) &&
        (!args.assignee || t.assignee === args.assignee),
    );
  },

  get_task(args) {
    return findTask(loadDb(), args.id);
  },

  claim_task(args) {
    const db = loadDb();
    const task = findTask(db, args.id);
    if (task.status === 'done') throw new Error(`任务已完成，不能再认领：${args.id}`);
    if (!args.assignee) throw new Error('assignee 必填');
    task.status = 'in_progress';
    task.assignee = args.assignee;
    task.updatedAt = new Date().toISOString();
    saveDb(db);
    return task;
  },

  complete_task(args) {
    const db = loadDb();
    const task = findTask(db, args.id);
    if (!args.summary) throw new Error('summary 必填：说明改动与验证结果');
    task.status = 'done';
    task.summary = args.summary;
    task.updatedAt = new Date().toISOString();
    task.completedAt = task.updatedAt;
    saveDb(db);
    return task;
  },
};

// ---------- MCP / JSON-RPC ----------

function send(payload) {
  process.stdout.write(`${JSON.stringify(payload)}\n`);
}

function reply(id, result) {
  send({ jsonrpc: '2.0', id, result });
}

function replyError(id, code, message) {
  send({ jsonrpc: '2.0', id, error: { code, message } });
}

function toolError(message) {
  return { content: [{ type: 'text', text: message }], isError: true };
}

function callTool(name, args) {
  if (!Object.hasOwn(HANDLERS, name)) return toolError(`未知工具：${name}`);
  try {
    const result = HANDLERS[name](args);
    return { content: [{ type: 'text', text: JSON.stringify(result, null, 2) }] };
  } catch (err) {
    return toolError(err instanceof Error ? err.message : String(err));
  }
}

async function handleMessage(message) {
  const { id, method, params } = message ?? {};
  const isNotification = id === undefined || id === null;

  try {
    switch (method) {
      case 'initialize': {
        const requested = params?.protocolVersion;
        const protocolVersion = PROTOCOL_VERSIONS.includes(requested)
          ? requested
          : PROTOCOL_VERSIONS[0];
        reply(id, {
          protocolVersion,
          capabilities: { tools: {} },
          serverInfo: SERVER_INFO,
        });
        return;
      }
      case 'notifications/initialized':
      case 'notifications/cancelled':
        return;
      case 'ping':
        if (!isNotification) reply(id, {});
        return;
      case 'tools/list':
        reply(id, { tools: TOOLS });
        return;
      case 'tools/call':
        reply(id, callTool(params?.name, params?.arguments ?? {}));
        return;
      default:
        if (!isNotification) replyError(id, -32601, `Method not found: ${method}`);
    }
  } catch (err) {
    if (!isNotification) {
      replyError(id, -32603, err instanceof Error ? err.message : String(err));
    }
  }
}

const rl = createInterface({ input: process.stdin, crlfDelay: Infinity });
rl.on('line', (line) => {
  const trimmed = line.trim();
  if (!trimmed) return;
  let message;
  try {
    message = JSON.parse(trimmed);
  } catch (err) {
    replyError(null, -32700, `Parse error: ${err instanceof Error ? err.message : err}`);
    return;
  }
  void handleMessage(message);
});

console.error(`[task-board] 已启动，任务文件：${STORE_PATH}`);
