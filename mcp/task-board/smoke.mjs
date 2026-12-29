/**
 * task-board 冒烟测试：按真实 MCP 客户端的方式通过 stdio 驱动 server.mjs。
 * 运行：node mcp/task-board/smoke.mjs
 */
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createInterface } from 'node:readline';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const dir = mkdtempSync(join(tmpdir(), 'task-board-'));
const storePath = join(dir, 'tasks.json');

const child = spawn(process.execPath, [join(here, 'server.mjs')], {
  env: { ...process.env, TASK_BOARD_FILE: storePath },
  stdio: ['pipe', 'pipe', 'pipe'],
});

let stderr = '';
child.stderr.on('data', (chunk) => {
  stderr += chunk;
});

const pending = new Map();
createInterface({ input: child.stdout }).on('line', (line) => {
  if (!line.trim()) return;
  const msg = JSON.parse(line);
  const resolve = pending.get(msg.id);
  if (resolve) {
    pending.delete(msg.id);
    resolve(msg);
  }
});

let nextId = 1;

function request(method, params) {
  const id = nextId++;
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`请求超时：${method}`)), 5000);
    pending.set(id, (msg) => {
      clearTimeout(timer);
      resolve(msg);
    });
    child.stdin.write(`${JSON.stringify({ jsonrpc: '2.0', id, method, params })}\n`);
  });
}

function notify(method, params) {
  child.stdin.write(`${JSON.stringify({ jsonrpc: '2.0', method, params })}\n`);
}

function tryParse(text) {
  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
}

let checks = 0;
function check(condition, label) {
  assert.ok(condition, label);
  checks += 1;
  console.log(`  ok - ${label}`);
}

let failed = false;
try {
  const init = await request('initialize', {
    protocolVersion: '2025-06-18',
    capabilities: {},
    clientInfo: { name: 'smoke', version: '0.0.1' },
  });
  check(init.result?.serverInfo?.name === 'task-board', 'initialize 返回 serverInfo');
  check(init.result?.protocolVersion === '2025-06-18', 'initialize 协商协议版本');
  notify('notifications/initialized');

  const list = await request('tools/list', {});
  check(list.result?.tools?.length === 5, 'tools/list 返回 5 个工具');
  check(
    list.result.tools.every((t) => t.name && t.description && t.inputSchema),
    '每个工具都有 name / description / inputSchema',
  );

  const callTool = async (name, args) => {
    const res = await request('tools/call', { name, arguments: args });
    const text = res.result?.content?.[0]?.text;
    return { isError: res.result?.isError === true, data: text ? tryParse(text) : undefined };
  };

  const created = await callTool('create_task', {
    title: '实现登录页',
    description: '验收：表单校验通过、错误提示可见',
    assignee: 'implementer',
  });
  check(!created.isError && String(created.data.id).startsWith('T-'), 'create_task 返回新任务 ID');
  const taskId = created.data.id;

  const todo = await callTool('list_tasks', { status: 'todo' });
  check(Array.isArray(todo.data) && todo.data.length === 1, 'list_tasks(status=todo) 返回 1 条');

  const claimed = await callTool('claim_task', { id: taskId, assignee: 'implementer' });
  check(claimed.data.status === 'in_progress', 'claim_task 状态变为 in_progress');

  const done = await callTool('complete_task', {
    id: taskId,
    summary: '已完成，npm test 通过',
  });
  check(
    done.data.status === 'done' && done.data.summary.includes('npm test'),
    'complete_task 记录结果摘要',
  );

  const todoAfter = await callTool('list_tasks', { status: 'todo' });
  check(todoAfter.data.length === 0, '完成后不再出现在 todo 列表');

  const missing = await callTool('get_task', { id: 'T-not-exist' });
  check(missing.isError === true, '不存在的任务返回 isError');

  const unknown = await request('unknown/method', {});
  check(unknown.error?.code === -32601, '未知方法返回 -32601');

  const persisted = JSON.parse(readFileSync(storePath, 'utf8'));
  check(
    persisted.tasks.length === 1 && persisted.tasks[0].status === 'done',
    '任务已持久化到 JSON 文件',
  );

  console.log(`\nsmoke ok (${checks} checks)`);
} catch (err) {
  failed = true;
  console.error(`\nsmoke failed: ${err.message}`);
  if (stderr) console.error(stderr);
} finally {
  child.kill();
  rmSync(dir, { recursive: true, force: true });
}

process.exit(failed ? 1 : 0);
