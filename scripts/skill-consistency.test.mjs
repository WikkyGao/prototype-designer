// node --test scripts/skill-consistency.test.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => fs.readFile(path.join(ROOT, rel), 'utf8');

test('版本号在 package.json / _meta.json / SKILL.md / README.md 一致', async () => {
  const pkg = JSON.parse(await read('package.json'));
  const meta = JSON.parse(await read('_meta.json'));
  const skill = await read('SKILL.md');
  const readme = await read('README.md');
  const frontmatterVersion = skill.match(/^---\n[\s\S]*?\nversion: ([\d.]+)/m)?.[1];
  const readmeVersion = readme.match(/- 版本号: ([\d.]+)/)?.[1];
  const readmeBannerVersion = readme.match(/本 Skill v([\d.]+)/)?.[1];

  assert.equal(pkg.version, meta.version);
  assert.equal(pkg.version, frontmatterVersion);
  assert.equal(pkg.version, readmeVersion);
  assert.equal(pkg.version, readmeBannerVersion);
});

test('当前版本 changelog 出现在 package / _meta / README / SKILL', async () => {
  const pkg = JSON.parse(await read('package.json'));
  const meta = JSON.parse(await read('_meta.json'));
  const skill = await read('SKILL.md');
  const readme = await read('README.md');

  const v = pkg.version.replace(/\./g, '\\.');
  assert.equal(pkg.changelog[0].version, pkg.version);
  assert.equal(meta.changelog[0].version, pkg.version);
  assert.match(readme, new RegExp(`^### v${v} `, 'm'));
  assert.match(skill, new RegExp(`^- \\*\\*v${v}\\*\\*: `, 'm'));
  assert.equal(skill.match(/- \*\*Skill\*\*: ([\d.]+)/)?.[1], pkg.version);
});

test('云端发布文档与脚本已接入 SKILL.md', async () => {
  const skill = await read('SKILL.md');
  const doc = await read('references/cloud-publishing.md');
  const contract = await read('references/design-contract.md');
  const styles = await read('references/prototype-styles.md');

  assert.match(skill, /^## 9\.5 步骤 9：原型 HTML 云端发布/m);
  assert.match(skill, /\[cloud-publishing\.md\]\(references\/cloud-publishing\.md\)/);
  assert.match(skill, /scripts\/cloud-publish\.mjs/);
  assert.match(skill, /publishRecords/);
  assert.match(skill, /飞书 = 双轨|飞书.*双轨/);
  assert.match(contract, /publish\.status/);
  assert.match(styles, /publishRecords/);

  for (const word of ['飞书', '腾讯文档', '妙搭', 'AIPage', 'publishRecords', '新建', '更新', '目录', 'reimport_page']) {
    assert.ok(doc.includes(word), `cloud-publishing.md 缺少关键字：${word}`);
  }
  await fs.access(path.join(ROOT, 'scripts/cloud-publish.mjs'));
  await fs.access(path.join(ROOT, 'scripts/cloud-publish.test.mjs'));
});

test('cloud-publishing.md 的相对链接均存在', async () => {
  const doc = await read('references/cloud-publishing.md');
  const links = [...doc.matchAll(/\]\(([^)]+)\)/g)].map((m) => m[1]);
  for (const link of links) {
    if (/^https?:|^#/.test(link)) continue;
    const target = path.resolve(ROOT, 'references', link.split('#')[0]);
    await assert.doesNotReject(() => fs.access(target), `断链：${link}`);
  }
});

test('test-prompts.json 是合法 JSON，id 唯一且覆盖云端发布', async () => {
  const prompts = JSON.parse(await read('test-prompts.json'));
  const ids = prompts.map((item) => item.id);
  assert.equal(new Set(ids).size, ids.length);
  assert.ok(prompts.length >= 30);
  const text = prompts.slice(-8).map((item) => `${item.prompt} ${item.expected}`).join('\n');
  for (const word of ['飞书', '腾讯文档', 'publishRecords', '新建', '更新']) {
    assert.ok(text.includes(word), `新增 test prompt 缺少：${word}`);
  }
});

test('README、_meta 与 package 都有云发布能力说明', async () => {
  const pkg = JSON.parse(await read('package.json'));
  const meta = JSON.parse(await read('_meta.json'));
  const readme = await read('README.md');
  assert.match(readme, /云端发布/);
  assert.ok(JSON.stringify(pkg.features).includes('云端发布'));
  assert.ok(meta.features.some((item) => item.includes('云端发布')));
  assert.ok(meta.triggers.includes('发布原型到飞书'));
  assert.ok(pkg.scripts.test.includes('scripts/cloud-publish.test.mjs'));
});
