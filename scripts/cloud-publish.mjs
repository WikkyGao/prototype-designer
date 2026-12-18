#!/usr/bin/env node
/**
 * prototype-designer 云端发布辅助脚本（v5.8.0）
 *
 * 只做本地、确定性的事：
 *   1. 管理项目根 `.prototype-designer.json` 的 `publishRecords`（新建/更新/列出发布记录）；
 *   2. 把主 HTML 原型的副本暂存为 `index.html`，并检查妙搭单文件大小上限。
 *
 * 真正的云端上传/创建/更新由连接器完成（飞书 lark-cli / 腾讯文档连接器），
 * 本脚本不调用网络、不保存任何凭据。
 *
 * 用法（stdout 均为 JSON）：
 *   node scripts/cloud-publish.mjs records list   --project-root <dir>
 *   node scripts/cloud-publish.mjs records add    --project-root <dir> < record.json
 *   node scripts/cloud-publish.mjs records update --project-root <dir> --id <record-id> < patch.json
 *   node scripts/cloud-publish.mjs stage          --html <file.html> --out-dir <dir>
 */
import { randomBytes } from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';

export const CONFIG_FILENAME = '.prototype-designer.json';
export const CONFIG_SCHEMA_VERSION = '1.0';
export const HTML_MAX_BYTES = 10 * 1024 * 1024;

export const PLATFORMS = Object.freeze(['feishu', 'tencent-docs']);
export const CARRIERS = Object.freeze(['feishu-miaoda', 'feishu-drive', 'tencent-aipage']);

const CARRIER_PLATFORM = Object.freeze({
  'feishu-miaoda': 'feishu',
  'feishu-drive': 'feishu',
  'tencent-aipage': 'tencent-docs',
});

/** 可预期的业务错误：带稳定 code，CLI 会输出 { ok:false, error:<code>, message }。 */
export class PublishError extends Error {
  constructor(code, message) {
    super(message);
    this.name = 'PublishError';
    this.code = code;
  }
}

function requireString(value, label) {
  if (typeof value !== 'string' || !value.trim()) {
    throw new PublishError('invalid_record', `${label} 必须是非空字符串`);
  }
  return value.trim();
}

function assertHttpUrl(value, label) {
  let parsed;
  try {
    parsed = new URL(value);
  } catch {
    throw new PublishError('invalid_record', `${label} 必须是合法 URL`);
  }
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    throw new PublishError('invalid_record', `${label} 必须是 http(s) URL`);
  }
}


/**
 * 校验一条发布记录（一次发布 = 一条记录，targets 可含多个载体）。
 * 必填：name、targets[]；每个 target 必填 platform / carrier / remoteId / url。
 */
export function validateRecord(record) {
  if (!record || typeof record !== 'object' || Array.isArray(record)) {
    throw new PublishError('invalid_record', '发布记录必须是 JSON 对象');
  }
  requireString(record.name, 'name');
  if (!Array.isArray(record.targets) || record.targets.length === 0) {
    throw new PublishError('invalid_record', 'targets 必须是非空数组');
  }
  const seen = new Set();
  record.targets.forEach((target, index) => {
    if (!target || typeof target !== 'object' || Array.isArray(target)) {
      throw new PublishError('invalid_record', `targets[${index}] 必须是对象`);
    }
    if (!PLATFORMS.includes(target.platform)) {
      throw new PublishError('invalid_record', `targets[${index}].platform 必须是 ${PLATFORMS.join(' / ')}`);
    }
    if (!CARRIERS.includes(target.carrier)) {
      throw new PublishError('invalid_record', `targets[${index}].carrier 必须是 ${CARRIERS.join(' / ')}`);
    }
    if (CARRIER_PLATFORM[target.carrier] !== target.platform) {
      throw new PublishError(
        'invalid_record',
        `targets[${index}] 的 platform=${target.platform} 与 carrier=${target.carrier} 不匹配`
      );
    }
    requireString(target.remoteId, `targets[${index}].remoteId`);
    requireString(target.url, `targets[${index}].url`);
    assertHttpUrl(target.url, `targets[${index}].url`);
    if (seen.has(target.carrier)) {
      throw new PublishError('invalid_record', `同一条记录中 carrier 重复：${target.carrier}`);
    }
    seen.add(target.carrier);
  });
  return record;
}

function configPath(projectRoot) {
  return path.join(path.resolve(projectRoot), CONFIG_FILENAME);
}

/**
 * 读取并解析项目配置。
 * 文件不存在时返回 null；存在但不是合法对象时抛 config_invalid（不覆盖原文件）。
 */
export async function readConfig(projectRoot) {
  const file = configPath(projectRoot);
  let raw;
  try {
    raw = await fs.readFile(file, 'utf8');
  } catch (error) {
    if (error.code === 'ENOENT') return null;
    throw new PublishError('config_read_failed', `读取配置失败：${error.message}`);
  }
  let config;
  try {
    config = JSON.parse(raw);
  } catch (error) {
    throw new PublishError('config_invalid', `配置不是合法 JSON：${error.message}`);
  }
  if (!config || typeof config !== 'object' || Array.isArray(config)) {
    throw new PublishError('config_invalid', '配置根节点必须是 JSON 对象');
  }
  return config;
}

async function readConfigForWrite(projectRoot) {
  const config = await readConfig(projectRoot);
  if (config === null) {
    return { config: { schemaVersion: CONFIG_SCHEMA_VERSION, publishRecords: [] }, exists: false };
  }
  if (!Array.isArray(config.publishRecords)) {
    if (config.publishRecords !== undefined) {
      throw new PublishError('config_invalid', 'publishRecords 必须是数组');
    }
    config.publishRecords = [];
  }
  return { config, exists: true };
}

async function writeConfig(projectRoot, config) {
  const file = configPath(projectRoot);
  const dir = path.dirname(file);
  await fs.mkdir(dir, { recursive: true });
  const tmp = path.join(dir, `.prototype-designer.${process.pid}.${Date.now()}.tmp`);
  await fs.writeFile(tmp, `${JSON.stringify(config, null, 2)}\n`, 'utf8');
  try {
    await fs.rename(tmp, file);
  } catch (error) {
    await fs.rm(tmp, { force: true }).catch(() => {});
    throw new PublishError('config_write_failed', `写入配置失败：${error.message}`);
  }
}

export async function listRecords(projectRoot) {
  const config = await readConfig(projectRoot);
  if (config === null) return [];
  if (config.publishRecords === undefined) return [];
  if (!Array.isArray(config.publishRecords)) {
    throw new PublishError('config_invalid', 'publishRecords 必须是数组');
  }
  return config.publishRecords;
}

function newRecordId(records) {
  for (let attempt = 0; attempt < 20; attempt += 1) {
    const id = `pub_${Date.now().toString(36)}_${randomBytes(4).toString('hex')}`;
    if (!records.some((record) => record && record.id === id)) return id;
  }
  throw new PublishError('id_generation_failed', '无法生成不重复的发布记录 id');
}

/**
 * 新增一条发布记录；保留配置里其他字段（shellVariant、tokensSource 等）。
 */
export async function addRecord(projectRoot, record, now = new Date()) {
  const { config } = await readConfigForWrite(projectRoot);
  const records = config.publishRecords;
  if (!record || typeof record !== 'object' || Array.isArray(record)) {
    throw new PublishError('invalid_record', '发布记录必须是 JSON 对象');
  }
  const next = { ...record };
  if (next.id === undefined) next.id = newRecordId(records);
  requireString(next.id, 'id');
  if (records.some((item) => item && item.id === next.id)) {
    throw new PublishError('record_exists', `发布记录 id 已存在：${next.id}`);
  }
  const ts = now.toISOString();
  next.createdAt = next.createdAt || ts;
  next.updatedAt = ts;
  validateRecord(next);
  records.push(next);
  config.updatedAt = ts;
  await writeConfig(projectRoot, config);
  return next;
}

/**
 * 更新已有发布记录（浅合并 patch；id 与 createdAt 不可改）。
 * 不重新编排 targets 结构：要改 targets 时请传完整的新数组。
 */
export async function updateRecord(projectRoot, id, patch, now = new Date()) {
  if (!id) throw new PublishError('missing_id', '缺少 --id');
  if (!patch || typeof patch !== 'object' || Array.isArray(patch)) {
    throw new PublishError('invalid_record', 'patch 必须是 JSON 对象');
  }
  const config = await readConfig(projectRoot);
  if (config === null || !Array.isArray(config.publishRecords)) {
    throw new PublishError('record_not_found', `找不到发布记录：${id}`);
  }
  const index = config.publishRecords.findIndex((item) => item && item.id === id);
  if (index < 0) throw new PublishError('record_not_found', `找不到发布记录：${id}`);
  if (patch.id !== undefined && patch.id !== id) {
    throw new PublishError('invalid_record', 'patch 不能修改记录 id');
  }
  const current = config.publishRecords[index];
  const next = { ...current, ...patch, id: current.id, createdAt: current.createdAt, updatedAt: now.toISOString() };
  validateRecord(next);
  config.publishRecords[index] = next;
  config.updatedAt = next.updatedAt;
  await writeConfig(projectRoot, config);
  return next;
}

/**
 * 把主 HTML 复制为 `<outDir>/index.html`（妙搭要求的入口名），并检查单文件上限。
 * 只复制不删除 outDir 内其他文件；源文件不被修改。
 */
export async function stageHtml(htmlPath, outDir) {
  if (!htmlPath) throw new PublishError('missing_html', '缺少 --html');
  if (!outDir) throw new PublishError('missing_out_dir', '缺少 --out-dir');
  const source = path.resolve(htmlPath);
  const out = path.resolve(outDir);
  let stats;
  try {
    stats = await fs.stat(source);
  } catch (error) {
    if (error.code === 'ENOENT') throw new PublishError('html_not_found', `找不到 HTML 文件：${source}`);
    throw new PublishError('html_stat_failed', `无法读取 HTML：${error.message}`);
  }
  if (!stats.isFile()) throw new PublishError('html_not_file', `不是文件：${source}`);
  if (!/\.html?$/i.test(source)) throw new PublishError('invalid_html_type', '--html 必须是 .html / .htm 文件');
  if (stats.size === 0) throw new PublishError('html_empty', 'HTML 文件为空');
  if (stats.size > HTML_MAX_BYTES) {
    throw new PublishError('html_too_large', `单个 HTML ${stats.size} 字节，超过妙搭 10MB 上限`);
  }
  await fs.mkdir(out, { recursive: true });
  const entry = path.join(out, 'index.html');
  await fs.copyFile(source, entry);
  return { entry, bytes: stats.size, maxBytes: HTML_MAX_BYTES };
}

function parseArgs(argv) {
  const positional = [];
  const flags = {};
  for (let i = 0; i < argv.length; i += 1) {
    const token = argv[i];
    if (token === '--help' || token === '-h') {
      flags.help = true;
    } else if (token.startsWith('--')) {
      const eq = token.indexOf('=');
      if (eq >= 0) {
        flags[token.slice(2, eq)] = token.slice(eq + 1);
      } else if (i + 1 < argv.length && !argv[i + 1].startsWith('--')) {
        flags[token.slice(2)] = argv[i + 1];
        i += 1;
      } else {
        flags[token.slice(2)] = true;
      }
    } else {
      positional.push(token);
    }
  }
  return { positional, flags };
}

async function readStdinJson() {
  const chunks = [];
  for await (const chunk of process.stdin) chunks.push(chunk);
  const raw = Buffer.concat(chunks).toString('utf8').trim();
  if (!raw) throw new PublishError('empty_stdin', '需要从 stdin 传入 JSON');
  try {
    return JSON.parse(raw);
  } catch (error) {
    throw new PublishError('invalid_json', `stdin 不是合法 JSON：${error.message}`);
  }
}

const USAGE = `prototype-designer 云端发布辅助脚本

用法：
  node scripts/cloud-publish.mjs records list   --project-root <dir>
  node scripts/cloud-publish.mjs records add    --project-root <dir> < record.json
  node scripts/cloud-publish.mjs records update --project-root <dir> --id <record-id> < patch.json
  node scripts/cloud-publish.mjs stage          --html <file.html> --out-dir <dir>

scripts 只读写项目配置、复制 HTML 暂存；云端调用由连接器完成。
所有命令 stdout 输出 JSON：成功 { "ok": true, ... }，失败 { "ok": false, "error": "...", "message": "..." }。`;

export async function main(argv = process.argv.slice(2)) {
  const { positional, flags } = parseArgs(argv);
  if (flags.help || positional.length === 0) {
    console.log(USAGE);
    return 0;
  }
  const projectRoot = flags['project-root'] ? String(flags['project-root']) : process.cwd();
  try {
    if (positional[0] === 'records') {
      const action = positional[1];
      if (action === 'list') {
        const records = await listRecords(projectRoot);
        console.log(JSON.stringify({ ok: true, count: records.length, records }, null, 2));
        return 0;
      }
      if (action === 'add') {
        const record = await addRecord(projectRoot, await readStdinJson());
        console.log(JSON.stringify({ ok: true, record }, null, 2));
        return 0;
      }
      if (action === 'update') {
        if (!flags.id || flags.id === true) throw new PublishError('missing_id', '缺少 --id');
        const record = await updateRecord(projectRoot, String(flags.id), await readStdinJson());
        console.log(JSON.stringify({ ok: true, record }, null, 2));
        return 0;
      }
      throw new PublishError('unknown_command', `未知的 records 子命令：${action ?? '(空)'}`);
    }
    if (positional[0] === 'stage') {
      const result = await stageHtml(
        flags.html === true ? '' : flags.html,
        flags['out-dir'] === true ? '' : flags['out-dir']
      );
      console.log(JSON.stringify({ ok: true, ...result }, null, 2));
      return 0;
    }
    throw new PublishError('unknown_command', `未知命令：${positional[0]}`);
  } catch (error) {
    const payload = error instanceof PublishError
      ? { ok: false, error: error.code, message: error.message }
      : { ok: false, error: 'unexpected_error', message: String(error && error.message ? error.message : error) };
    console.error(JSON.stringify(payload, null, 2));
    return 1;
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const code = await main();
  process.exitCode = code;
}
