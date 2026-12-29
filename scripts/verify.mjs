/**
 * 验收检查：按 verify.json 顺序执行检查步骤，任一步失败则整体失败（exit 1）。
 * 运行：node scripts/verify.mjs
 */
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const config = JSON.parse(readFileSync(join(root, 'verify.json'), 'utf8'));
const steps = Array.isArray(config.steps) ? config.steps : [];

if (steps.length === 0) {
  console.error('verify.json 里没有配置任何步骤');
  process.exit(1);
}

let failed = 0;
for (const step of steps) {
  console.log(`\n> ${step.name}`);
  const result = spawnSync(step.command, {
    cwd: root,
    shell: true,
    stdio: 'inherit',
  });
  if (result.status !== 0) {
    failed += 1;
    console.error(`FAIL ${step.name}（exit ${result.status ?? 'null'}）`);
  }
}

if (failed > 0) {
  console.error(`\n${failed}/${steps.length} 个验收步骤失败`);
  process.exit(1);
}
console.log(`\n全部 ${steps.length} 个验收步骤通过`);
