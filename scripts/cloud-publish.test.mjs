// node --test scripts/cloud-publish.test.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';

import {
  HTML_MAX_BYTES,
  addRecord,
  listRecords,
  readConfig,
  stageHtml,
  updateRecord,
  validateRecord,
} from './cloud-publish.mjs';

async function tempDir(t) {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'pd-cloud-publish-test-'));
  t.after(() => fs.rm(dir, { recursive: true, force: true }));
  return dir;
}

const baseRecord = () => ({
  name: '微光清单原型',
  html: 'demos/simple-todo/design-prototype.html',
  targets: [
    {
      platform: 'feishu',
      carrier: 'feishu-miaoda',
      name: '微光清单原型',
      remoteId: 'app_test_1',
      url: 'https://my.feishu.cn/page/test-page',
    },
    {
      platform: 'feishu',
      carrier: 'feishu-drive',
      name: '微光清单原型.html',
      remoteId: 'file_test_1',
      url: 'https://my.feishu.cn/file/file_test_1',
      version: 'v1',
    },
  ],
});

test('stageHtml 把主 HTML 复制为 index.html 且不改源文件', async (t) => {
  const dir = await tempDir(t);
  const src = path.join(dir, 'design-prototype.html');
  const out = path.join(dir, 'stage');
  const body = '<!doctype html><title>原型</title><p>hello</p>';
  await fs.writeFile(src, body, 'utf8');
  const result = await stageHtml(src, out);
  assert.equal(result.entry, path.join(out, 'index.html'));
  assert.equal(result.bytes, Buffer.byteLength(body));
  assert.equal(await fs.readFile(result.entry, 'utf8'), body);
  assert.equal(await fs.readFile(src, 'utf8'), body);
});

test('stageHtml 拒绝非 html、空文件、缺失文件与超过 10MB 的 HTML', async (t) => {
  const dir = await tempDir(t);
  const good = path.join(dir, 'good.html');
  await fs.writeFile(good, '<html></html>', 'utf8');

  const txt = path.join(dir, 'good.txt');
  await fs.writeFile(txt, 'text', 'utf8');
  await assert.rejects(() => stageHtml(txt, path.join(dir, 'o1')), { code: 'invalid_html_type' });
  await assert.rejects(() => stageHtml(path.join(dir, 'missing.html'), path.join(dir, 'o2')), { code: 'html_not_found' });

  const empty = path.join(dir, 'empty.html');
  await fs.writeFile(empty, '', 'utf8');
  await assert.rejects(() => stageHtml(empty, path.join(dir, 'o3')), { code: 'html_empty' });

  const big = path.join(dir, 'big.html');
  await fs.writeFile(big, 'x', 'utf8');
  await fs.truncate(big, HTML_MAX_BYTES + 1);
  await assert.rejects(() => stageHtml(big, path.join(dir, 'o4')), { code: 'html_too_large' });
});

test('addRecord 创建配置并写入 publishRecords，保留已有字段', async (t) => {
  const dir = await tempDir(t);
  await fs.writeFile(
    path.join(dir, '.prototype-designer.json'),
    JSON.stringify({ schemaVersion: '1.0', shellVariant: 'B', tokensSource: 'design.md' }),
    'utf8'
  );
  const record = await addRecord(dir, baseRecord(), new Date('2026-12-18T08:00:00.000Z'));
  assert.match(record.id, /^pub_[a-z0-9]+_[0-9a-f]{8}$/);
  assert.equal(record.createdAt, '2026-12-18T08:00:00.000Z');
  assert.equal(record.updatedAt, '2026-12-18T08:00:00.000Z');

  const config = await readConfig(dir);
  assert.equal(config.shellVariant, 'B');
  assert.equal(config.tokensSource, 'design.md');
  assert.ok(Array.isArray(config.publishRecords));
  assert.equal(config.publishRecords.length, 1);
  assert.equal((await listRecords(dir)).length, 1);
});

test('addRecord 在配置不存在时创建最小配置', async (t) => {
  const dir = await tempDir(t);
  const record = await addRecord(dir, baseRecord());
  const config = await readConfig(dir);
  assert.equal(config.schemaVersion, '1.0');
  assert.equal(config.publishRecords[0].id, record.id);
  assert.equal(await listRecords(dir).then((x) => x.length), 1);
});

test('updateRecord 浅合并字段、保留 id/createdAt，且不重复追加', async (t) => {
  const dir = await tempDir(t);
  const created = await addRecord(dir, baseRecord(), new Date('2026-12-18T08:00:00.000Z'));
  const next = await updateRecord(
    dir,
    created.id,
    { targets: baseRecord().targets.map((x) => (x.carrier === 'feishu-drive' ? { ...x, version: 'v2' } : x)) },
    new Date('2026-12-18T09:00:00.000Z')
  );
  assert.equal(next.id, created.id);
  assert.equal(next.createdAt, '2026-12-18T08:00:00.000Z');
  assert.equal(next.updatedAt, '2026-12-18T09:00:00.000Z');
  assert.equal(next.targets.find((x) => x.carrier === 'feishu-drive').version, 'v2');
  assert.equal((await listRecords(dir)).length, 1);
  await assert.rejects(() => updateRecord(dir, 'missing-id', {}), { code: 'record_not_found' });
});

test('validateRecord 校验平台/载体映射、必填字段与同记录唯一载体', () => {
  assert.doesNotThrow(() => validateRecord(baseRecord()));
  const badPlatform = baseRecord();
  badPlatform.targets[0].platform = 'other';
  assert.throws(() => validateRecord(badPlatform), { code: 'invalid_record' });

  const mismatched = baseRecord();
  mismatched.targets[0].carrier = 'tencent-aipage';
  assert.throws(() => validateRecord(mismatched), { code: 'invalid_record' });

  const badUrl = baseRecord();
  badUrl.targets[0].url = 'not-a-url';
  assert.throws(() => validateRecord(badUrl), { code: 'invalid_record' });

  const duplicated = baseRecord();
  duplicated.targets.push({ ...duplicated.targets[1] });
  assert.throws(() => validateRecord(duplicated), { code: 'invalid_record' });

  assert.throws(() => validateRecord({ name: '无 targets', targets: [] }), { code: 'invalid_record' });
});

test('配置损坏时 readConfig 报 config_invalid，addRecord 不覆盖原文件', async (t) => {
  const dir = await tempDir(t);
  const file = path.join(dir, '.prototype-designer.json');
  await fs.writeFile(file, '{broken', 'utf8');
  await assert.rejects(() => readConfig(dir), { code: 'config_invalid' });
  await assert.rejects(() => addRecord(dir, baseRecord()), { code: 'config_invalid' });
  assert.equal(await fs.readFile(file, 'utf8'), '{broken');
});
