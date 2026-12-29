/**
 * Skills 结构检查：每个 .claude/skills/<name>/SKILL.md 必须有合法 frontmatter。
 * 运行：node scripts/check-skills.mjs
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '.claude', 'skills');
const folders = existsSync(root)
  ? readdirSync(root, { withFileTypes: true }).filter((entry) => entry.isDirectory())
  : [];

if (folders.length === 0) {
  console.error(`没有找到 skill：${root}`);
  process.exit(1);
}

let failed = 0;

for (const folder of folders) {
  const problems = [];
  const file = join(root, folder.name, 'SKILL.md');

  if (!existsSync(file)) {
    problems.push('缺少 SKILL.md');
  } else {
    const content = readFileSync(file, 'utf8');
    const frontmatter = content.match(/^---\r?\n([\s\S]*?)\r?\n---/);
    if (!frontmatter) {
      problems.push('缺少 frontmatter');
    } else {
      const front = frontmatter[1];
      const name = front.match(/^name:\s*(.+)$/m)?.[1]?.trim();
      const description = front.match(/^description:\s*(.+)$/m)?.[1]?.trim() ?? '';

      if (name !== folder.name) {
        problems.push(`name 应等于目录名 ${folder.name}，实际 ${name ?? '(空)'}`);
      }
      if (description.length < 10) {
        problems.push('description 过短，写清用途和触发时机');
      }
      if (!/触发词|使用|use when/i.test(description)) {
        problems.push('description 缺少使用时机或触发词');
      }
      if (!/^#\s+.+/m.test(content)) {
        problems.push('正文缺少一级标题');
      }
    }
  }

  if (problems.length > 0) {
    failed += 1;
    console.error(`  FAIL ${folder.name}: ${problems.join('; ')}`);
  } else {
    console.log(`  ok   ${folder.name}`);
  }
}

if (failed > 0) {
  console.error(`\n${failed}/${folders.length} 个 skill 未通过检查`);
  process.exit(1);
}
console.log(`\n全部 ${folders.length} 个 skill 通过检查`);
