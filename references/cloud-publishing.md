# 原型 HTML 云端发布与更新（飞书 / 腾讯文档）

> 所属：[`prototype-designer`](../SKILL.md) §9.5。自 v5.8.0（2026-12-18）起。
> 目标：HTML 原型交付时，经本机已授权的连接器发布到飞书或腾讯文档；用户从接口列出的目录中选择目标位置，后续可原地更新或新建。

---

## 一、一句话流程

`HTML 交付检查点 → 用户同意 → 连接器/授权前检 → 平台选择 → 目录选择 → 飞书双轨发布或腾讯文档 AIPage 发布 → 写发布记录 → 回执`

发布是**可选的后置步骤**：不改变 PRD 检查、设计规范、组件库、原型生成等主流程，也不得在用户同意前执行任何云端写操作。

---

## 二、触发与硬性规则

- **触发时机**：任意模式的可交互 HTML 已生成并通过 HTML 交付自检后，在交付检查点询问：
  ```text
  要发布这份 HTML 原型吗？
  1. 飞书（妙搭应用 + 云盘存档）
  2. 腾讯文档（AIPage）
  3. 两端都发
  4. 暂不发布
  ```
- 用户拒绝或取消 → 不调用任何上传/创建/覆盖接口，交付说明不得写「已发布」。
- 同一会话同一份 HTML 只询问一次；用户说「暂不发布」后不要反复追问。
- 发布对象默认是 `prototype-designer` 生成的主 HTML 原型（如 `design-prototype.html`）。只发布该 HTML 及同目录必要资源，不打包 `.git`、`.env`、密钥等文件。
- 每次写云端前都要有用户确认：新建对象、覆盖已有对象、移动文件都要说明对象名与目标位置。
- **每次询问新建还是更新**：本项目已有发布记录时，进入 §9.5 后必须显式问「新建一份 / 更新已有发布」，不得默认沿用上次选择。
- **权限**：保持平台默认；不调用 `access-scope-set` 或权限设置，不自动改成公开 / 企业内 / 指定人。
- **目录范围**：只支持飞书云盘 / 腾讯文档首页文件夹，**不含**知识库（Wiki）或知识空间。
- **跨客户端**：仅在当前客户端存在并已授权相应连接器时执行；缺连接器或未授权，说明并给出接入指引，**不静默改用其他平台 / 不用 bot 身份冒充用户**。
- **凭据**：只复用本机已授权连接器；不保存、不打印、不写入仓库 / 发布记录 / 回执。

---

## 三、连接器与授权前检

| 平台 | 连接器 | 探测与授权 |
|---|---|---|
| 飞书 | 飞书插件自带的 `lark-cli`（DSH 中按运行时给出的绝对路径调用；其他客户端以实际可用的 `lark-cli` 为准） | `lark-cli auth status --json --verify` 或 `lark-cli whoami` → 必须是 **user / verified / ready** 且 `--as user` 可用。需要 `drive`、`apps` 两个业务域。缺失 scope → `lark-cli auth login --domain drive --domain apps --no-wait --json`，按 split-flow 把 `verification_url` + 二维码发给用户，等用户完成后再用 `--device-code` 收尾 |
| 腾讯文档 | 当前客户端的腾讯文档连接器（DSH 的 Tencent Docs plugin / `mcp__tencent-docs__*` 工具；其他客户端以工具列表为准） | 工具可列出且调用不返回连接断开 / 未授权。至少需要 `manage.folder_list`、`manage.pre_import`、`manage.async_import`、`manage.import_progress`、`manage.move_file`、`aicanvas.reimport_page`（具体签名以当时工具 schema 为准） |

前检失败时按实际状态分别说明：

- **连接器缺失**：提示用户到当前客户端的 Plugins / 连接器页面连接对应插件（DSH 的飞书插件页 / 腾讯文档插件页），不尝试安装 CLI，也不静默改用另一个平台。
- **只有 bot 身份**：不算已授权。不要用 `--as bot` 操作用户的云盘；提示用户连接并完成用户身份授权。
- **未授权 / 缺 scope**：给出上述授权指引；用户未完成前不执行写操作。
- **工具名不确定**：先查工具列表 / schema，**不要凭记忆猜工具名或参数名**。

> 授权完成后，可以在同一轮继续发布；不要复用过期的一次性授权链接。

---

## 四、平台与目录选择

### 4.1 选择平台

按 §二 的四个选项提问；选「两端都发」时分别执行两端流程，分别回执，一端失败不得抹掉另一端的成功。

### 4.2 通过接口列目录，让用户逐层选择

**禁止**：让用户手填 folder token、按文本路径自动搜索、猜测 ID、默默传到根目录、把参数传成绝对路径。

**飞书云盘**（`lark-cli` 1.0.100 实测字段）：

```bash
# 根目录（不传 --folder-token）
lark-cli drive files list --as user --page-size 200 --json
# 进入某个文件夹
lark-cli drive files list --as user --folder-token <selected_folder_token> --page-size 200 --json
```

- 返回：`data.files[]`，每项有 `name`、`token`、`type`、`url`；**`type === "folder"` 才是可选文件夹**，`token` 就是它的 folder token。
- 每屏展示：`进入 <子文件夹>`、`选择当前文件夹`、`返回上一级`、`取消`。
- 选中的文件夹要有回显：**名称 + token**；用户确认后才用于上传。
- 根目录也可被选择（作为「我的云盘根目录」）。

**腾讯文档首页文件夹**（参数以工具 schema 为准）：

```json
{"folder_id": "<可选；空表示根目录>", "start": 0}
```

- 工具 `manage.folder_list` 返回 `list[]`：`id` / `title` / `url` / `is_folder`；只展示 `is_folder === true` 的目录，`finish` 控制是否继续翻页。
- 选中的是首页文件夹的 `id`（不是知识空间节点，也不用 `query_space_list` / `query_space_node`）。
- **不要**列出或移动到知识库 / 知识空间（本能力不包含）。

### 4.3 记住上次目录（默认值待确认）

默认把「最近一次成功发布的目录」作为下次的首选，但**每次仍让用户确认**，可改选；不能跳过目录确认。

---

## 五、新建发布

### 5.1 飞书：双轨发布

飞书一次「新建」= 两个目标（同一个发布记录里的两个 `targets`）：

1. **妙搭 HTML 应用** → 可交互主入口（实测刷新仍保留状态）
2. **所选云盘文件夹里的 HTML 存档** → 可在目录中发现（实测预览刷新可能丢状态）

必须先做 HTML 暂存与大小预检。用脚本的 stage 子命令（不修改源 HTML）：

```bash
node scripts/cloud-publish.mjs stage --html <主HTML路径> --out-dir <临时目录>
# → {"ok":true,"entry":"<...>/index.html","bytes":79350,"maxBytes":10485760}
```

#### ① 妙搭应用

```bash
# 1. 创建 HTML 应用：只创建一次，拿 data.app.app_id
lark-cli apps +create --as user --name "<应用名>" --app-type html --json

# 2. 发布 HTML：--path 必须是相对路径；入口必须叫 index.html
lark-cli apps +html-publish --as user --app-id <app_id> --path <含 index.html 的相对目录> --json
# → data.release_id

# 3. 轮询到 finished，取 data.online_url
lark-cli apps +release-get --as user --app-id <app_id> --release-id <release_id> --json
```

- `apps +html-publish` 返回 `release_id` 不是最终 URL；必须轮询 `apps +release-get`，`data.status === "finished"` 后取 `data.online_url`。
- 上限（客户端硬校验，超限直接停止报告，不绕过）：单 `.html` ≤ 10MB、tar.gz ≤ 20MB、未压缩总量 ≤ 200MB。
- 入口必须 `index.html`（stage 已复制好）；**不改写原始本地 HTML**。
- 首次发布不要传 `--allow-sensitive`。先检查暂存目录里没有 `.env`、`.npmrc`、密钥等凭据文件。
- 创建应用时使用：原型标题 / 项目名作为应用名（默认值待确认），默认以用户身份。
- **不调用** `apps +access-scope-set`（权限保持平台默认）。

成功回执要素：`carrier: "feishu-miaoda"`、`remoteId: app_id`、`releaseId`、`url: online_url`。

#### ② 云盘 HTML 存档

```bash
lark-cli drive +upload --as user \
  --file <HTML 的相对路径> \
  --folder-token <用户选择的 folder token> \
  --name "<文件名>.html" --json
# → data.file_token / data.url / data.version
```

- `--file` 只接受相对路径；用当前工作目录下的相对路径（可先 `cd` 到项目根）。
- 回执记录 `carrier: "feishu-drive"`、`remoteId: file_token`、`url`、`version`。
- **交付说明必须写清区别**：妙搭链接是可交互主链接；云盘 HTML 是目录存档，预览刷新可能丢状态。
- 部分成功：例如妙搭成功、云盘上传失败 → 报「部分成功」，保留已成功项，不宣称双轨成功；用户确认后可只重试失败项。

### 5.2 腾讯文档：AIPage 新建发布

> ⚠️ 截至 2026-12-18 本机腾讯文档连接器断开，以下链路依据腾讯文档公开技能资料；**接入时需先连上连接器并补实测**。

**必须使用腾讯文档连接器规定的 `.aipage` 打包与导入链路**，不自造压缩包、不猜工具名。

1. 打包（连接器自带 `aipage_pack.js`）：
   ```bash
   node <tencent-docs-skill>/aipage_pack.js --html <HTML路径> --title "<标题>"
   # 输出 AIPAGE_PATH= / AIPAGE_SIZE= / AIPAGE_MD5= / AIPAGE_TITLE=
   ```
2. `manage.pre_import`，入参 `{file_name, file_size, file_md5}` → 得 `upload_url`、`file_key`、`task_id`
3. 把 `.aipage` PUT 到 `upload_url`（优先用连接器自带 `import_file.py` 等封装）
4. `manage.async_import`：`{task_id, file_key, file_name, file_md5, file_size}`
5. 轮询 `manage.import_progress` `{task_id}`，直到 `progress=100`，取 `file_id`、`file_url`
6. 移动到用户选择的首页文件夹（**`manage.move_file`**）：
   ```json
   {"file_id": "<file_id>", "target_folder_id": "<用户选择 folder_id>"}
   ```
   根目录可用 `/`；**不能用 `manage.move_file_to_space`**（那是知识空间）。
7. 按连接器文档独立调用 `preview_url` 验证可访问，再回执。
8. 记录 `platform: "tencent-docs"`、`carrier: "tencent-aipage"`、`remoteId: file_id`、`url: file_url`。

若连接器缺失 / 断开 / 未授权 → 按 §三 处理，不降级为手工上传。

### 5.3 写一条发布记录（新建）

一次发布动作写 **一条** `publishRecords` 记录；`targets` 可以同时包含妙搭 + 云盘（飞书双轨）或 AIPage。只记录成功的目标；部分成功时先用成功 targets 建记录，之后用 `records update` 补上或更新。

```bash
node scripts/cloud-publish.mjs records add --project-root <项目根> <<'JSON'
{
  "name": "微光清单原型",
  "html": "demos/simple-todo/design-prototype.html",
  "targets": [
    {"platform":"feishu","carrier":"feishu-miaoda","name":"微光清单原型","remoteId":"app_xxx","releaseId":"772...","url":"https://my.feishu.cn/page/..."},
    {"platform":"feishu","carrier":"feishu-drive","name":"微光清单原型.html","remoteId":"<file_token>","url":"https://my.feishu.cn/file/...","version":"772..."}
  ]
}
JSON
```

成功输出 `{ "ok": true, "record": { "id": "pub_...", ... } }`；记下返回的 `id` 供未来更新选择。

---

## 六、更新已有发布

### 6.1 必须每次询问

项目已有 `publishRecords` 时，每次进入 §9.5 都要问：

```text
这次是：1. 新建一份   2. 更新已有发布
```

选择「更新」后，用 `node scripts/cloud-publish.mjs records list --project-root <项目根>` 列出**本项目**的发布记录，让用户选要更新的一条（显示名称、载体、URL、更新时间）。不许按同名匹配、猜 ID 或跨项目混用记录。

### 6.2 按载体原地更新（链接不变）

| 载体 | 更新方式 | 结果 |
|---|---|---|
| `feishu-miaoda` | 复用记录的 `remoteId`（app_id）→ `apps +html-publish --app-id` → 轮询 `+release-get` | `online_url` 不变；新 `release_id` |
| `feishu-drive` | 复用 `remoteId`（file_token）→ `drive +upload --file <HTML> --file-token <file_token>` | URL 不变；`version` 变化 |
| `tencent-aipage` | 复用 `remoteId`（file_id）→ 重新打包 + `pre_import` + PUT → `aicanvas.reimport_page {file_id, file_key, file_name}` | file_id 与链接不变；返回新 `version` |

注意：

- **腾讯文档更新不要走 `manage.async_import`**：那会新建文档，导致 file_id 漂移；必须走 `aicanvas.reimport_page`。若该 Page 曾发布过，按连接器提示重新发布并验证。
- 更新时文件仍留在原来的文件夹；**每次更新前都要确认**要覆盖的是哪一条记录（写明名称、平台、URL）。
- 成功后用 `node scripts/cloud-publish.mjs records update --project-root <项目根> --id <record-id>` 回写 `targets`（完整新数组）、`updatedAt`；不要新增重复记录。
- 找不到记录 / 目标已删 / 无权限 → 报告原因并停止；不自动新建，也不覆盖别的对象。
- 更新失败 → 保留原记录并在回执标明失败项。

回写示例（`targets` 要传完整的新数组）：

```bash
node scripts/cloud-publish.mjs records update --project-root <项目根> --id <record-id> <<'JSON'
{"targets": [ ... 更新后的全部 targets ... ]}
JSON
```

---

## 七、发布记录（`.prototype-designer.json`）

在既有项目的 `.prototype-designer.json` 中**新增可选字段** `publishRecords`（`schemaVersion` 仍兼容 `1.0`；不覆盖已有的 `shellVariant` 等字段）：

```json
{
  "publishRecords": [
    {
      "id": "pub_xxx",
      "name": "微光清单原型",
      "html": "demos/simple-todo/design-prototype.html",
      "createdAt": "2026-12-18T07:00:00.000Z",
      "updatedAt": "2026-12-18T07:00:00.000Z",
      "targets": [
        {
          "platform": "feishu",
          "carrier": "feishu-miaoda",
          "name": "微光清单原型",
          "remoteId": "app_xxx",
          "releaseId": "7720530320832007464",
          "url": "https://my.feishu.cn/page/xxx"
        },
        {
          "platform": "feishu",
          "carrier": "feishu-drive",
          "name": "微光清单原型.html",
          "remoteId": "<file_token>",
          "url": "https://my.feishu.cn/file/<file_token>",
          "version": "7720524244752387304"
        }
      ]
    }
  ]
}
```

- 记录必填：`name`、`targets[]`；target 必填 `platform`、`carrier`、`remoteId`、`url`。
- `platform`：`feishu` / `tencent-docs`；`carrier`：`feishu-miaoda` / `feishu-drive` / `tencent-aipage`，必须与平台匹配。
- 可选：`releaseId`（妙搭）、`version`（云盘 / 腾讯文档）、`directory: {id,name}`、`html`、`updatedAt` 等。
- **不保存 Token、Cookie、API Key 等凭据**。`remoteId` 是对象 ID，不是凭据。
- 读写一律通过 `scripts/cloud-publish.mjs records ...`（它做校验、保留未知字段、原子写）；不要手改整个配置。配置损坏 → 报 `config_invalid`，不覆盖原文件。

`scripts/cloud-publish.mjs` 是纯本地工具：不调用网络，不保存凭据。

---

## 八、回执与交付说明

每个平台 / 载体分别回报，至少写：

```text
已发布：微光清单原型（飞书 · 双轨）
- 可交互主链接：https://...（妙搭应用；刷新保留状态）
- 云盘存档：https://...（所选文件夹：原型/2026-12；预览刷新可能丢状态）
- 操作：新建 / 已更新，同一链接
- 权限：保持平台默认（未修改分享范围）
```

- 更新时写「**已更新，同一链接**」；新建写「新建链接」。
- 必须区分**可交互主链接**和**云盘存档**，不要只给一个链接让人误解。
- 部分成功 / 失败要逐项写明，不能宣称全部成功；留下可重试的下一步。
- 完成发布后，可把回执中的链接同步到 `#prototype-manifest`（若有）或交付说明的「云端发布」小节；不要改原 manifest 的既有字段。

---

## 九、异常与边界（必须遵守）

| 场景 | 处理 |
|---|---|
| 连接器缺失 / 未授权 | 按 §三 提示接入；停止，不静默换平台、不写云端 |
| 没有可写目录 / 目录为空 | 报告并停止；不要默默传到根目录（用户主动选择根目录才可） |
| 鉴权失败 / 权限错误 | 不重试；给授权或权限指引 |
| 限流 / 临时网络错误 | 按连接器建议有限重试（如最多 2 次、间隔 5s），仍失败则报告 |
| 结果不确定（超时） | 先回查本地记录 / 远端列表，不重复创建 |
| 部分成功 | 保留成功项、逐项标明；用户确认后只重试失败项 |
| 目标文件 / 应用被删 / 无权限 | 停止；不自动新建；让用户在「更新 / 新建」中重新选 |
| 体积超限 | 直接停止并转述数字；不截断、不绕过 |
| 命中 `.env` / 凭据文件 | 先清理产物或明确让用户决定；不擅自 `--allow-sensitive` |
| 尝试改权限 / 公开范围 | 不在本能力内；用户明确要求时另按平台权限规则确认 |

---

## 十、实测与已知限制（2026-12-18）

用 `demos/simple-todo/design-prototype.html`（79,350 字节）实测：

| 检查项 | 飞书云盘 HTML 预览 | 飞书妙搭 HTML 应用 |
|---|---|---|
| 渲染 / 切换页面 / 勾选 | ✅ 可用（今日完成 3→4） | ✅ 可用（3→4） |
| 刷新后状态 | ❌ 回到 3（本地 HTTP 对照能保留 4） | ✅ 保留 4 |
| 指定目录 | ✅ folder token 上传 | ❌ 无文件夹目录 / 无应用目录接口 |
| 原地更新 | ✅ `--file-token` 覆盖：URL 不变、version 变 | ✅ 同 app_id 再发布：online_url 不变 |
| 限制 | 官方 12MB 上限；部分 HTML 功能可能受限 | 入口须 index.html；单 HTML ≤10MB |

> **因此飞书是双轨**：妙搭承载可交互主链接，云盘 HTML 只作为目录存档；**不能把云盘预览说成完整可交互**。
>
> **腾讯文档**：当前本机连接器 `server disconnected`，AIPage 导入 / `manage.move_file` / `aicanvas.reimport_page` 尚未真机验证；以上链路来自腾讯文档公开技能资料，接入时需补测并在回执中标明实测状态。

---

## 十一、快速命令索引

```text
# 本地记录 / 暂存（不发网络）
node scripts/cloud-publish.mjs records list   --project-root <dir>
node scripts/cloud-publish.mjs records add    --project-root <dir> < record.json
node scripts/cloud-publish.mjs records update --project-root <dir> --id <id> < patch.json
node scripts/cloud-publish.mjs stage          --html <file.html> --out-dir <dir>

# 飞书
lark-cli auth status --json --verify
lark-cli drive files list --as user [--folder-token <t>] --page-size 200 --json
lark-cli apps +create --as user --name "<名字>" --app-type html --json
lark-cli apps +html-publish --as user --app-id <id> --path <相对目录> --json
lark-cli apps +release-get --as user --app-id <id> --release-id <rid> --json
lark-cli drive +upload --as user --file <相对路径> [--folder-token <t> | --file-token <ft>] --name "<name>.html" --json

# 腾讯文档（连接器工具；参数以 schema 为准）
manage.folder_list → manage.pre_import → PUT → manage.async_import
→ manage.import_progress → manage.move_file
更新：aicanvas.reimport_page（不是 async_import）
```
