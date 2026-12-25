---
name: prototype-designer
slug: prototype-designer
displayName: prototype-designer

version: 5.9.0
description: 页面设计 Skill，支持 pen.dev（原 Pencil）、Axure 与 Figma。可创建/修改 .pen、管理组件库、生成可交互 HTML 原型；也可经 zee-rp 的 CLI/MCP 生成和修改可在 Axure RP 中继续编辑的原生 .rp；或通过 Figma Remote MCP 读取/创建云端设计（写操作需 Full/Dev 席位，只读席位自动降级）。进入设计前先检查 PRD.md、标准控件库与设计规范（design.md、tokens.json、variables.css、UI Design.pen/rp/html 或 Figma 文件），已有资产强制复用，缺失则询问或建默认并标注「默认值待确认」。随后确认产出形态：「原生设计文件 + 可交互 HTML」或「仅 HTML」；选择原生后再由本 Skill 询问 Pen / Axure / Figma / 墨刀 Modao（OpenDesign planned，当前禁用）。（仅 HTML 跳过原生工具环境校验，但保留 PRD/控件库/设计规范/组件库流程）。生成 HTML 原型时首次询问外壳变体（A 顶部导航 / B 三栏标注评审 / C 直出）并记住选择，后续默认沿用直到用户明确更换；配色与字体由项目令牌区按项目前端/UI 规范注入，不绑定视觉预设。Axure 子技能进入前先告知 zee-rp 第三方工具风险，默认 CLI 模式不接管鼠标/键盘，原生验收需逐项目开启 gui-acceptance；墨刀子技能经官方生成型 MCP 异步产出单文件 HTML（continue_task 迭代）。CLI Agent 快速出图，MCP execute 精细控制，browser 网页转设计。用户提到 Pencil/pen.dev、生成 .pen、Figma、Figma MCP、墨刀、MockingBot、modao、页面/UI 设计、组件库、网页转设计、HTML 原型、Axure、.rp、RP/1 或 zee-rp 时应使用此 skill。HTML 原型交付后，可按用户确认经本机已授权连接器发布或更新到飞书（妙搭应用 + 云盘存档双轨）或腾讯文档 AIPage。
author: AI Agent Team
created: 2026-03-31
updated: 2026-12-25
tags: [design, ui, pencil, pen-dev, axure, zee-rp, figma, figma-mcp, cli, mcp, page-design, component-library, interactive-prototype, browser-import, cloud-publishing]
triggers: [设计页面, 创建 UI, 生成 .pen 文件, Pencil 设计, pen.dev 设计, Axure 设计, 墨刀设计, 墨刀原型, MockingBot, 生成 .rp, RP/1, zee-rp, Figma 设计, Figma MCP, 界面设计, 页面布局, 组件库管理, 生成可交互原型, 导出 HTML 原型, 交互原型, 原型上云, 发布原型到飞书, 发布原型到腾讯文档, 网页转设计, 参考某个网站设计]
---

# pen.dev Designer - Skill 指令

> 对齐 pen.dev CLI **0.3.16**（schema 2.22），支持 Pen / Axure / Figma / 墨刀四种适配器；zee-rp 是非官方独立实验项目；Figma 写入依赖 Remote MCP + Full/Dev 席位。

## 0. 版本对齐（必读）

- Pencil 已更名 pen.dev：`pencil` → `pen`，`@pencil.dev/cli` → `@pen.dev/cli`，`PENCIL_*` → `PEN_*`。对照：CLI `pen`、npm 包 `@pen.dev/cli`、后端 `api.pen.dev`、变量 `PEN_CLI_KEY` / `PEN_AGENT_API_KEY` / `PEN_API_BASE`。
- v3.x 旧工具（`batch_design` / `batch_get` / `get_editor_state` / `get_screenshot` / `export_nodes` / `get_variables` / `set_variables` / `snapshot_layout` / `get_guidelines`）已全部移除，改用 `execute`（含 `Get` / `TakeScreenshot` / `Export` / `GetVariables` / `SetVariables` / `Update` / `Insert`）、`get_app_state`、`get_style`、`read_skill`、`browser`；旧写法直接报错。
- 详细变化见 [adapters/pen/SKILL.md](adapters/pen/SKILL.md)；zee-rp 证据边界见 [axure-mode.md](adapters/axure/references/axure-mode.md)；Figma 席位见 [adapters/figma/SKILL.md](adapters/figma/SKILL.md)。

## 0.5 前置检查与产出形式选择（进入流程前必做）

固定顺序：**PRD.md → 标准控件库 → 设计规范文档 → 产出形式确认**。四项完成前只做检测与询问，不创建 `.pen`、控件库、设计规范或原型文件（G1，硬规则见 §0.6.1）。

### 0.5.0 提问协议（跨客户端）

本 skill 不绑定单一客户端：Claude Code 用 `AskUserQuestion`（一次合并 1–3 问）；opencode 用 `question`（推荐项第一）；无提问工具时输出编号选项并**停止等待回复**，不得自问自答（G3）。用户回复前不继续不可逆操作；下文「提问」均指本节协议。

### 0.5.0.1 客户端能力探测（先于提问）

先探测：本地 shell（`node`/`python3`/`pen` 可执行）、持久文件系统（项目目录跨轮可读写）、原生 MCP（Pen/Figma/墨刀工具可用）、交互提问工具。缺失即**自动降级**，不要求用户安装本地工具或登录 CLI：

- **无 shell / 无持久文件系统 / 无原生 MCP**（如 ChatGPT 网页版、临时沙箱）→ 强制「仅 HTML」：接受用户粘贴的 PRD、设计规范或控件清单，不要求文件路径、不写 `components.json`；只输出单文件自包含 HTML（CSS/JS 内联），由用户自行保存；不尝试 Pen/Axure/Figma/墨刀，不执行 `skillhub login`，不引导安装 CLI；明确告知产物不会持久化到本机。
- **有 shell 但无对应原生工具** → 只提供「仅 HTML」，不引导安装 pen / zee-rp / Axure。
- **有持久文件系统且 MCP 可用** → 按 §0.5.4 正常提供原生与仅 HTML 选项。

### 0.5.1 检查 PRD.md

在当前及上级目录查找 `PRD.md`：存在 → 读取并提取项目概述、功能模块、数据字段、业务流程；不存在 → 按 §0.5.0 提问：「未找到 PRD.md，是否跳过？[1] 跳过继续 [2] 先提供 PRD.md [3] 按描述直接设计」。

### 0.5.2 检查标准控件库

产出形式未定，四种载体都探测：

| 载体 | 文件名（按优先级） | 注册表 |
|---|---|---|
| `.pen` | `控件库.pen` > `lib.pen` > `component.lib` > `*.lib.pen` | `components.json` 的 `libraryFile` |
| HTML | `component-library.html` | `components.json` 的 `htmlLibraryFile` |
| Axure | `控件库.rp` / `控件库.rplib` > `*.rplib` > 含 `masters` 的 `.rp` | `components.json` 的 `axureLibraryFile` / `axureMasterFile` |
| Figma | 云端 library / 已发布组件（`get_libraries` / `search_design_system` / `get_library_items`） | `components.json` 的 `figmaFileKey` / `componentKey` |

命中 → 记录库文件、组件数量与分类，后续设计**强制复用与遵循**（G4）。未命中 → 按 §0.5.0 询问路径；未提供则记录缺失，待 §0.5.4 确认产出形式后新建对应载体默认控件库并标注「默认值待确认」。

### 0.5.3 检查设计规范文档与设计令牌

在当前及上级目录收集**所有存在**的规范来源（可多来源合并，不是只取第一个）：

| 类型 | 文件名（含常见变体） | 用途 |
|---|---|---|
| 规范说明 | `design.md` / `DESIGN.md` / `design-system.md` | 设计原则、组件规则、文案与交互约定 |
| 令牌 JSON | `tokens.json` / `design-tokens.json` / `theme.json` | 机器可读令牌（支持 W3C `$value`） |
| 令牌 CSS | `variables.css` / `design-tokens.css` / `theme.css` | `:root` 变量（颜色/字体/字号/间距/圆角/阴影） |
| 本 skill 载体 | `UI Design.pen` / `UI Design.rp` / `UI Design.html` | 可视化规范与令牌沉淀 |
| Axure 主题 | `theme.rp1.json` / RP/1 源码内 `theme` + `variables` | Axure 主题与变量事实来源 |
| Figma 文件 | Figma URL / `file_key` + `get_variable_defs` | 云端规范、变量与组件事实来源 |

命中 → 记录来源；`design.md` 提供规则，令牌文件提供具体值，`UI Design.*` 提供示例，后续设计**强制引用**（G4）。同一令牌多来源不一致 → 生成冲突表交用户确认，不自动覆盖。均未命中 → 按 §0.5.0 询问路径；未提供则记录缺失，待 §0.5.4 确认后按所选载体建默认规范并标注「默认值待确认」。

### 0.5.4 确认产出形态与工具（必须询问）

汇总前三步结果后再询问；用户未明确选择时不创建任何产物（G1、G3、G5）：

```text
已检测：PRD.md ✅｜控件库 N 个组件｜设计规范 ✅（或「未找到，将建默认」）
本次需要哪种产出？ 1. 原生设计文件 + 可交互 HTML  2. 仅可交互 HTML
选 1 再选原生工具：1. pen.dev（.pen + HTML） 2. Axure（.rp + 可选 HTML，先告知 zee-rp 第三方风险） 3. Figma（云端 + 可选 HTML，写需 Full/Dev 席位） 4. 墨刀 Modao（生成型 MCP，异步单文件 HTML + 云端预览） 5. OpenDesign（planned，不可用）
```

- 只选产出形态时不得替用户选工具；OpenDesign 选择后返回 `blocked`，只提供「仅 HTML」或停止，不静默换工具（G3、G6）。
- 由 `requirement-analysis` T8 进入时 `output` 已确定：跳过产出形态问题，只确认原生工具；`output=html` 不询问工具，直接进入公共 HTML 流程。
- Figma 先 `whoami()` 探测席位；View / Collab 自动只读降级，需要写时先说明限制。

| 模式 | 工具 / 核心产物 | 页面设计入口 | Context 与原型 |
|---|---|---|---|
| 1 | pen.dev：`design.pen` + `design-prototype.html` | CLI Agent / MCP `execute` | 节点 `context`；HTML 外壳按 `shellVariant` |
| 2 | 仅 HTML：`design-prototype.html` | 直接写 `design-pages.html`（`data-page` / `data-context`） | 写作时内联 `data-context` |
| 3 | Axure：`design.rp` + 可选 HTML | RP/1 `proto.mjs check/generate`；已有 `.rp` 用 writer / MCP | RP/1 `on`；HTML 阶段转 `data-context` |
| 4 | Figma：云端 URL + 可选 HTML | `create_new_file` / `use_figma`（先加载 `figma-use`） | Figma 不写 context，HTML 阶段由 PRD / 连线转 `data-context` |
| 5 | 墨刀：预览链接 + `design-prototype.html` | `generate_html` 异步生成，迭代一律 `continue_task` | 交互意图并入 query |

五种模式只是载体不同：**PRD、控件库、设计规范检查与组件库管理一个都不能少**（G4、G12）。环境校验：模式 1 §1；模式 3 §1.1；模式 4 §1.2；模式 5 墨刀 MCP 挂载 + `get_account_status` 权益检查；模式 2 跳过工具链校验。详细规格见 [html-only-mode.md](references/html-only-mode.md)、[axure-mode.md](adapters/axure/references/axure-mode.md)、[adapters/figma/SKILL.md](adapters/figma/SKILL.md)、[adapters/modao/SKILL.md](adapters/modao/SKILL.md)。

### 0.5.5 HTML 原型外壳变体选择与项目令牌（仅生成 HTML 时）

产出形式确定后、页面设计前执行一次。**视觉与外壳解耦**：配色 / 字体 / 圆角不绑定预设，由「项目令牌区」按项目前端与 UI 规范注入（合并 §0.5.3 来源；无规范用中性默认并标「默认值待确认」；无明暗切换）。

1. 从项目根（输出目录向上找 `.git` 或 `PRD.md` 所在目录）读 `.prototype-designer.json` 的 `shellVariant`
2. 已有合法值 A / B / C → 直接沿用不再询问，交付说明写「本次沿用外壳：{A/B/C}」
3. 无值 → 按 §0.5.0 询问一次，推荐项第一（逐节点评审→B；页面少说明按页→A；演示走查→C）：「本次可交互 HTML 原型使用哪种外壳方案？1. A 顶部导航版（顶部页面切换 + 页面级备注，最轻） 2. B 三栏标注评审版（水滴 + 连线逐节点标注） 3. C 直出版（页面直出 + 右下角说明面板）（确认后默认沿用；说「换外壳 / 用 X 方案」随时更换）」
4. 用户确认 → 写入项目根 `.prototype-designer.json`；明确说「只这次」则不写；用户说「换外壳 / 用 X 方案」→ 重新确认并更新配置，**换外壳仅重组装评审壳，页面内容与 `data-*` 契约不变**
5. 用户拒绝选择 → 停止，不生成 HTML（G5）

原生文件不需要外壳配置；旧 `prototypeStyle`（project / editorial-ink）迁移见 [prototype-styles.md](references/prototype-styles.md) §二 / §七；配置结构、各外壳应用规则、令牌合并与自检同见该文件。

### 0.5.6 旧模式兼容（保留一版）

新调用优先 `output` / `adapter`；旧模式仅作兼容别名：模式 1 = `output=native,adapter=pen,html=true`；模式 2 = `output=html,adapter=null,html=true`；模式 3 = `output=native,adapter=axure,html=true`（可选）；Figma = `output=native,adapter=figma,html=true`（可选）。T8 不传 `adapter`，由本 Skill 在原生工具步骤询问填入；OpenDesign 无旧别名。

## 0.6 不可逆操作与交付检查点（必须确认）

以下动作前说明范围并取得确认（G2）：安装/升级全局依赖（命令、版本、影响范围，优先项目内 venv）；覆盖已有文件（原路径、备份或新文件名，默认不覆盖）；接管 GUI（仅 Axure `gui-acceptance`：应用与版本、目标文件、将执行的点击/输入/保存/关闭，`cli` 模式不触发）；删除/移动资产（文件、引用次数、可恢复方式）；云端发布/更新（平台、目标目录、对象名、新建还是更新，覆盖线上对象前确认）；最终交付（输出文件、目标版本、验证层级、已知限制）。

**交付前自检（缺一不可，G16）**：`□ 输出文件存在且未覆盖原稿、临时文件已清理` `□ 目标模式/版本正确（.pen / HTML / RP9 / RP11）` `□ 结构校验通过（.pen problems / .rp 三零 / HTML 自检）` `□ 交互或预览证据已记录，未把结构通过说成预览通过` `□ 交付说明含验证层级、已知限制、下一步` `□ HTML 交付已询问云端发布（拒绝不再追问），回执与 publishRecords 一致且无凭据`。

### 0.6.1 强规则与正反例（每条强规则只在此处定义权威表述）

| # | 强规则 | ✅ 正例 | ❌ 反例 |
|---|---|---|---|
| G1 | 前置四项按顺序完成前只检测询问，不创建设计产物 | 检查完 PRD/控件库/规范并选定产出形态后再建 `design.pen` | 用户说「做个登录页」就直接生成 `.pen` |
| G2 | 不可逆操作先说明范围并确认，默认不覆盖原稿 | 覆盖前告知原路径并改写 `design-v2.pen` | 直接覆盖已有 `design.pen` |
| G3 | 不替用户选工具；无提问工具时给编号选项并等回复；OpenDesign 返回 `blocked` | 用户只答「原生 + HTML」时追问 Pen/Axure/Figma/墨刀 | 用户未点名就默认用 Pen |
| G4 | 命中的控件库、设计规范、组件一律复用遵循 | 命中 `控件库.pen` 后先 `Get` 现有组件再 `Insert` | 放着现成控件库不用，另造 `btn-primary` |
| G5 | 门禁未过即停：环境校验未过不设计；用户拒绝选外壳不生成 HTML；Axure `check` 未过不 `generate` | `pen status` 未登录 → 先引导登录再设计 | 用户拒绝选外壳仍硬生成 HTML |
| G6 | 各模式只用自己的工具链；适配器 `blocked` 时按 `nextActions` 回退仅 HTML 或停止，不静默换工具 | Figma MCP 未挂载 → 返回 `blocked` 并给接入指引 | Figma 写失败后悄悄改用 Pen 生成 |
| G7 | `.pen` 加密只走 MCP；禁自设 id、编造图片 URL、CSS 思维；每次 `execute` 传 `description`；失败用 `edits`+`editId` 修补 | 用 `execute({description, input})` 的 `Get` 读节点 | 用 Read 打开 `design.pen` 或重发整个 snippet |
| G8 | Axure 先告知 zee-rp 第三方风险；默认 `cli` 不接管 GUI；`gui-acceptance` 逐项目确认；RP/1 只出 RP9；不覆盖原工程 | 默认跑 `axure-preflight.mjs --mode cli`，输出新 `.rp` | 未经确认启动 Axure 并发 System Events 点击 |
| G9 | Figma 写前加载 `figma-use`；只读席位只读且不称已写入；无 `file_key` 不假设；首次写前说明 beta 可能计费并确认；不伪造本地 `.fig` | View 席位仅调 `get_design_context` / `get_metadata` / `get_screenshot` | 未加载 `figma-use` 就调 `use_figma` |
| G10 | 墨刀生成前 `get_account_status`；异步轮询到 `completed`；迭代一律 `continue_task`；不声称节点级编辑 | 改标题用 `continue_task(task_id, query)` | 为改标题重新 `generate_html` 新任务 |
| G11 | 原型保留 `data-page` / `data-route` / `data-context` / `#prototype-manifest`；样式引用令牌变量不写死颜色字号；无规范标「默认值待确认」 | `<section class="page" data-page="登录" data-route="/login">`，按钮内联 `data-context` | 页面写死 `#fff`、按钮无 `data-context` |
| G12 | 四种模式都维护组件库；先入库注册再使用；不因不生成 `.pen` 跳过 | 先写 `component-library.html` 与 `components.json` 再在页面复用 | 页面先写死按钮，事后补登记 |
| G13 | 交互节点必须有 `context` / `data-context`；PRD 未记录的交互先按 §0.5.0 确认再写 | 发现新交互 → 询问「[1] 全部写入 [2] 仅指定项 [3] 跳过」 | 擅自把新交互写进原型和 PRD |
| G14 | 云端发布先获同意；每次问新建或更新；目录只从连接器接口逐层选；不猜 ID、不手填 token；权限保持默认；不存凭据、不静默换平台；腾讯文档更新走 `reimport_page` | 已有 `publishRecords` 时先问「新建一份 / 更新已有发布」 | 上次发过飞书，这次直接覆盖同一 `app_id` |
| G15 | 结构通过不宣称预览/交互通过；未完成层级写 `limitations`；生成结果用 Read 读 PNG 展示 | CLI 出图后展示 PNG，并注明「结构已验证，Axure 预览待验收」 | `problems=0` 就告诉用户「交互已验收」 |
| G16 | 交付前逐项完成 §0.6 自检；HTML 交付时询问是否云端发布（默认不发） | 交付说明列出验证层级、已知限制、下一步，并问是否发布 | 只甩文件路径，不提限制也不问发布 |

## 1. 前置条件：环境校验（模式 1；模式 3 见 §1.1；模式 4 见 §1.2；模式 5 见墨刀适配器）

```bash
which pen || npm install -g @pen.dev/cli   # Node >= 18
pen status                                  # 认证状态
pen version && npm view @pen.dev/cli version   # 每次会话首次设计前比对，不一致提示升级
pen signup --email you@example.com --username johndoe --name "John Doe"   # 注册
pen login --email you@example.com --code 123456   # 非交互；交互登录直接 pen login
export PEN_CLI_KEY=...                             # CI/CD
```

Agent 认证：`claude` 依赖已认证 Claude Code；`codex`/`gpt-*` 需 `pen codex-login`；Pi provider（`google`/`xai`/`openrouter`）需对应 API Key；都不可用则说明并协助配置。模式 1 校验未通过不进入设计（G5）；模式 2 跳过本节，不检查 pen CLI/MCP/登录状态。

- **§1.1 模式 3 Axure**：`node adapters/axure/scripts/axure-preflight.mjs`（默认 `--mode cli`，原生验收加 `--mode gui`）。`ZEE_RP_HOME`、venv、RP9/RP11 空白模板、MCP 与版本口径见 [adapters/axure/SKILL.md](adapters/axure/SKILL.md) 与 [axure-mode.md](adapters/axure/references/axure-mode.md) 第三章；校验未过不生成 `.rp`，不绕过 `check`，不覆盖原工程（G5、G8）。
- **§1.2 模式 4 Figma**：`whoami()` → 未挂载 MCP 返回 `blocked` 并给 `https://mcp.figma.com/mcp` 指引，不猜工具名；Full/Dev 可读写（首次写前提示 beta 可能计费并确认）；View/Collab 自动只读降级（仅 `get_design_context` / `get_metadata` / `get_screenshot`）；写前加载 `figma-use`；无 `file_key` 让用户给 URL 或确认后 `create_new_file`。完整规则见 [adapters/figma/SKILL.md](adapters/figma/SKILL.md)、[figma-mcp.md](adapters/figma/references/figma-mcp.md)（G9、G15）。

## 2. 工具速查

| 模式 | 首选 | 精修/兜底 |
|---|---|---|
| 1 `.pen` | `pen --out ... --prompt "<用户原话>"`（透传不扩写，超时≥600000ms） | `pen interactive` + `execute` |
| 2 HTML | 直接编写 HTML | — |
| 3 Axure | RP/1 `check` → `generate` | `rp-read` / writer / MCP |
| 4 Figma | `create_new_file` / `use_figma` | `get_design_context` / `get_metadata` / `get_screenshot` |
| 5 墨刀 | `generate_html`（query 按 [modao-mcp.md](adapters/modao/references/modao-mcp.md) §4 模板） | `continue_task` + `get_task_result` + `download_generated_content` |
| OpenDesign | planned，当前禁用 | 返回 `blocked`；仅 HTML 或停止 |

**CLI 示例**：`pen --out design.pen --prompt "..." --export design.png --export-scale 2`；改稿 `pen --in design.pen --out design-v2.pen --prompt "把主色改成绿色" --export v2.png`；载库 `--library 控件库.pen`（可重复，内置 `pencil:shadcn.lib.pen`）；`--agent codex` 需先 `pen codex-login`；参考图 `--prompt-file ./ref.png`；批处理 `--tasks batch.json`（§10）；排障 `--verbose-mcp`、`--max-failed-calls`。生成后用 Read 读 PNG 展示用户（G15）。

**MCP Interactive（官方推荐）**：`pen interactive -i input.pen -o output.pen`；首次先 `get_app_state()`、`read_skill({path:"pen-schema.md"})`、`read_skill({path:"execute.md"})`；headless 改动 `save()` 落盘。工具：`get_app_state`（状态/选择）、`execute`（增删查改/变量/截图/导出，需 `description`）、`get_style`、`read_skill`、`browser`。`.pen` 加密只走 MCP（G7）。

**模式 3**（`$ZEE_RP_HOME` 下）：`node scripts/proto.mjs check --spec /abs/design.rp1.json` → `node scripts/proto.mjs generate --spec ... --out-dir /abs/outputs --out-rp /abs/design.rp`；已有 `.rp` 用 `node bin/axure.mjs rp-read /abs/design.rp --json`。见 [axure-mode.md](adapters/axure/references/axure-mode.md)。

**模式 4**（先读后写）：`whoami()` → `get_variable_defs` / `get_libraries` → `get_design_context` →（加载 `figma-use` 后）`use_figma` → `get_screenshot`；工具名与参数以当前 MCP schema 为准，见 [figma-mcp.md](adapters/figma/references/figma-mcp.md)。

## 3. 完整设计流程

`Step0 PRD → Step1 标准控件库 → Step2 设计规范 → Step3 产出形态+工具+外壳变体/令牌 → Step4 环境校验（模式 1/3/4）→ Step5 页面设计 → Step6 组件库（四模式必做）→ Step7 Context 补录 → Step8 可交互原型 → Step9 云端发布（可选）→ 交付自检`

步骤权威位置：Step0–2 见 §0.5.1–0.5.3、§4；Step3 见 §0.5.4–0.5.6；Step4 见 §1（模式 2 跳过）；Step5 见 §4.5 / §5 / §5.5 / §5.6 / §5.7；Step6 见 §7、[config-management.md](references/config-management.md)；Step7 见 §8、[context-templates.md](references/context-templates.md)；Step8 见 §9、[prototype-generation.md](references/prototype-generation.md)；Step9 见 §9.5、[cloud-publishing.md](references/cloud-publishing.md)。

**策略：CLI 优先，MCP 兜底**：模式 1 先用 CLI Agent 产出整体，不理想或需精确控制时切 MCP；模式 3 先 RP/1 `check` + `generate`，已有工程用 writer / MCP 精修；模式 4 先读设计系统再写；各模式只用自己的工具链（G6）。

## 4. 步骤 0–2：通过后的落地规则

- **PRD**：提取项目概述、功能模块、数据字段、业务流程；缺失按 §0.5.1。
- **控件库**：命中则复用并按现有命名/分类登记，禁止重复造组件（G4）；未命中按 §7 建默认库并标「默认值待确认」。
- **设计规范**：合并顺序 `design.md` → `tokens.json` / `variables.css` → `UI Design.*`；冲突列冲突表请用户确认，未确认以令牌文件为准并标 `⚠️ 待确认`。
- **落地**：模式 1 写 `.pen` 变量；模式 2 写 `UI Design.html` 的 `:root`；模式 3 映射 `theme` / `variables` / `#RRGGBB`；模式 4 读 `get_variable_defs` 并复用已发布变量与组件。命名见 [component-naming.md](references/component-naming.md)，同步见 [config-management.md](references/config-management.md)。

## 4.5 模式 2：仅 HTML 页面设计

不调用 pen CLI/MCP，按页编写语义化 HTML 落到 `design-pages.html`（供 §9 组装）：

- 每页一个容器：`<section class="page" data-page="页面名称" data-route="/path">`；`data-page` 唯一并与 PRD 页面名一致
- 交互节点内联 `data-context`（单引号包裹 JSON）：`<button class="btn btn-primary" data-context='{"trigger":"click","action":"submit","loading":true}'>保存</button>`（G13）
- 复制 `component-library.html` 组件片段（结构与类名），不引入外部依赖；样式只用项目令牌区 CSS 变量与组件库内联 CSS，不写死颜色/字号（G11）
- 页面跳转、弹窗、Toast、Loading 等按 `data-context` 与 [prototype-generation.md](references/prototype-generation.md) 实现；context 写作时内联，无需 §7 二次补录，仅自检完整性
- 外壳按 `shellVariant` 对应结构编写（§9、[prototype-styles.md](references/prototype-styles.md)），页面数据契约不变
- 产物仍需 `UI Design.html`、`component-library.html`、`components.json`；页面结构与自检清单见 [html-only-mode.md](references/html-only-mode.md)。

## 5. 步骤 5：.pen 页面设计（execute 核心规则）

完整操作、硬性禁令、标准骨架与验证由 [adapters/pen/SKILL.md](adapters/pen/SKILL.md) 定义；API 见 [execute-api.md](adapters/pen/references/execute-api.md)，schema 见 [pen-schema.md](adapters/pen/references/pen-schema.md)。

**必须记住（G7、G15）**：`.pen` 加密，禁止 Read/Grep；禁止自设 id、编造图片 URL、用 CSS 思维建模；每次 `execute` 传 `description`；失败用 `edits` + `editId` 修补；`Get` + `ctx.problems` 做结构校验，`TakeScreenshot` 做视觉验收，两者分开。

## 5.5 模式 3：Axure 页面设计（RP/1 + zee-rp）

不使用 pen.dev。RP/1 是唯一事实来源，zee-rp 编译为原生 `.rp`；已有 `.rp` 先读后改、输出新文件。执行顺序与验收标准由 [adapters/axure/SKILL.md](adapters/axure/SKILL.md) 定义，RP/1 骨架、命令、多版本与 GUI 边界见 [axure-mode.md](adapters/axure/references/axure-mode.md)。

**必须记住（G5、G8、G15）**：默认 `cli` 模式——生成、读取、修改、结构校验全走文件命令，不启动 Axure、不发 System Events/CGEvent、不写剪贴板、不抢焦点，仅用户逐项目明确要求原生验收时才进 `gui-acceptance`；`check` 未过不得 `generate`；结构三零不等于预览通过；生成/修改后追加 `version-lint --version 9|11`；RP/1 只产 RP9，RP11 走模板 + `--version 11` 或升级副本；Axure 11 只开验证副本；未做原生验收标注「结构已验证，Axure 预览待验收」。版本差异见 [version-matrix.md](adapters/axure/references/version-matrix.md)。

## 5.6 模式 4：Figma 页面设计（Remote MCP）

使用 Figma 云端文件，不是本地 `.pen`/`.rp`。先 `whoami()` 判席位：Full/Dev 可写，View/Collab 只读降级；写前加载 `figma-use` 再调 `use_figma`；新建用 `create_new_file`，已有文件从 URL 解析 `file_key`。

**必须记住（G9、G15）**：没有 `file_key` 不得假设；只读席位不得声称写入；`get_design_context` 默认 React + Tailwind 仅作结构参考；`get_screenshot` 只证明视觉不证明交互；不伪造本地 `.fig`，不静默换工具。完整规则见 [adapters/figma/SKILL.md](adapters/figma/SKILL.md)、[figma-mcp.md](adapters/figma/references/figma-mcp.md)。

## 5.7 模式 5：墨刀页面设计（生成型 MCP）

不使用 pen.dev / zee-rp / Figma。墨刀 MCP 是官方**生成型 AI 服务**：自然语言 `query` → 异步生成单文件 HTML + 云端预览链接，**无节点级编辑与回读**。接入、工具签名、query 模板与验收见 [adapters/modao/SKILL.md](adapters/modao/SKILL.md)。

**必须记住（G10）**：生成前 `get_account_status` 确认权益；`generate_*` 异步，必须 `get_task_result` 轮询到 `completed`；改设计一律 `continue_task`，禁重开新任务；文案需简体中文时在 `query` 声明；产物无节点树，节点级精修回 Pen / Figma；交付说明标「墨刀生成，可能需 continue_task 迭代」。

## 6. browser：真实网页 → 可编辑设计

桌面端专属（需 Pen.app）：先 `load-page`，再按需 `import-to-canvas` / `return-element` / `return-screenshot`；`target` 优先 `query` / `selection`，避免 `full-page` 撑爆上下文。CDP 仅开放 `DOM` / `Input` / `Page` / `Runtime` / `Emulation` / `CSS` / `Accessibility`，不要发 `Escape`。导入后是普通画布节点，用 `execute` 编辑（G7）。

```text
browser({ action:"load-page", url:"https://example.com" })
browser({ action:"import-to-canvas", target:"query", querySelector:"header.hero" })
browser({ action:"cdp", method:"Runtime.evaluate", params:{expression:"document.title",returnByValue:true} })
```

完整参数见 [mcp-tools.md](adapters/pen/references/mcp-tools.md)。

## 7. 步骤 6：组件库管理（四种模式都必须执行）

§0.5.2 已定位控件库。强制复用已有组件、按令牌取值，缺失才新建并登记（G4、G12）。可复用性满足 3 条以上（多页面通用 / 独立完整 / 可参数定制 / 结构完整）标 `reusable: true`。

| 模式 | 操作 |
|---|---|
| 1 `.pen` | 打开 `控件库.pen` 等；`Insert` 设 `reusable:true` 按规范命名；写 `components.json` 并更新 `lastUpdated`；按需双向同步；查已有 `Get(n => n.reusable && Print(n.id, n.name))` |
| 2 HTML | 读 `components.json` 的 `source:"html"`；按 `categories[].prefix` 过滤，按 `snippetId` 找 `<template data-component>`；缺失按 [component-naming.md](references/component-naming.md) 新建并注册 |
| 3 Axure | RP/1 `components`（编译期展开）或 `masters`（仅基础元件）；原生 `.rplib` 用 `clone-library-widget`；增量登记并加 `axureLibraryFile` / `axureMasterFile` |
| 4 Figma | 用 `get_libraries` / `search_design_system` / `get_library_items` 查已发布组件；优先实例化而非重画；登记 `source:"figma"`、`figmaFileKey`、`componentKey` / `nodeId` |

新增前按名称/分类查重；删除前按 §0.5.0 确认使用次数（G2）；不得因不生成 `.pen` 跳过组件查找或维护（G12）。格式与同步见 [axure-mode.md](adapters/axure/references/axure-mode.md)、[config-management.md](references/config-management.md)、[figma-mcp.md](adapters/figma/references/figma-mcp.md)。

## 8. 步骤 7：Context 补录（模式 1 可选；模式 3/4 通常不需要）

默认跳过。触发：需要生成可交互原型 / 交付开发 / 用户要求。模式 2 写作时已内联，本节仅校验；模式 3 原生交互在 RP/1 `on` 中，生成 HTML 时转 `data-context`；模式 4 不写 Figma 节点，生成 HTML 时从 PRD、原型连线或用户补充转 `data-context`。

`context` 是节点元数据（交互行为、数据绑定、导航目标），开发阶段可直接读取；模式 2 载体为 HTML 节点 `data-context` 属性，JSON 内容一致（G13）。识别规则：名含 `btn-`/`input-`/`select-`/`switch-`/`nav-`/`tab-`/`icon-btn` 及可点击卡片需补录，纯展示元素不需。写入：`Get(pageId, n => /^btn-|^input-|^select-/.test(n.name) && !n.context && Update(n.id, {context:"..."}))`；验证清单：`□ btn-* □ input-* □ select-* □ switch-* □ nav-*/tab-* □ icon-btn □ 可点击卡片`。发现 PRD 未记录的交互按 §0.5.0 确认（G13）。模板与优先级见 [context-templates.md](references/context-templates.md)。

## 9. 步骤 8：可交互原型生成

**触发**：模式 1 用户要求时；模式 2 默认执行；模式 3 可选（`.rp` 为主交付）；模式 4 可选（Figma 文件为主交付）；模式 5 产物交公共核心组装。

> `execute` 的 `Export(...,"html-tailwind",...)` 是官方静态 HTML 导出；本步骤生成带页面切换、备注、交互模拟的评审原型；外壳由 `shellVariant`（A/B/C）决定，视觉来自项目令牌区。

**流程**：读取页面与 context（模式 1 `Get`；模式 2 解析 `design-pages.html`；模式 3 `design.rp1.json` 或 `rp-read --json`；模式 4 `get_design_context` / `get_metadata` + PRD）→ 建立交互映射 → 按外壳变体生成单文件 HTML（G11）。

按 `shellVariant` 组装评审外壳（详见 [prototype-styles.md](references/prototype-styles.md) §四）：

- `A` 顶部导航版：顶部 `.proto` 页面切换 + `看全部备注` 展开页面级备注（`template[data-page-note]`，当前页高亮）；`.wrap` 居中舞台；无水滴无连线
- `B` 三栏标注评审版：左页面导航（可拖拽分割线）+ 中舞台（需求横幅 + 画布 + 销钉水滴）+ 右说明面板（类型筛选、双向定位）；连线细实线，**开关只保留右栏右上角**；水滴扁平销钉形、可拖拽、双击复位
- `C` 直出版：头部页面菜单 + 页面直出；右下角「需求说明」浮动面板，卡片头部展开/收起、可整体折叠；无水滴无连线

**下游契约（G11）**：预览容器保留 `data-page` / `data-route`，交互节点保留 `data-context`；外壳导航 `data-target="<data-page>"`；变体 B/C 标注数据内嵌 `window.PD_ANNOTATIONS`，标注与说明卡共享 `data-annotation-id`；内嵌 `#prototype-manifest`：

```json
{"schemaVersion":"1.0","generator":"prototype-designer","mode":"html-only","style":"project","shell":"A","tokensSource":"design.md+tokens.json+variables.css","pages":[{"name":"登录","route":"/login","selector":"[data-page=\"登录\"]","contextCount":3}],"shared":["top-nav"],"files":{"pages":"design-pages.html","designSpec":"UI Design.html","componentLibrary":"component-library.html","components":"components.json"}}
```

- `mode`：模式 1 `pen`（`files.design`→`.pen`）；模式 3 `axure`（`files.design`→`.rp`，`files.source`→RP/1）；模式 4 `figma`（`files.design`→Figma URL，`files.fileKey`→`file_key`）；模式 5 `modao`（`files.design`→墨刀预览链接，`files.nativeRef = { provider: "modao", taskId }`）。
- `style` 固定 `"project"`；`tokensSource` 为项目规范合并来源或 `neutral default`；`shell` 为 `"A" | "B" | "C"`；`pages[].selector` 必须唯一命中；不新增外部清单，保持单文件自包含。
- 输出：模式 1 `{原文件名}-prototype.html`；模式 2 `design-prototype.html`；模式 3 可选 `design-prototype.html`（与 `.rp` 同目录）；模式 4 可选 `design-prototype.html`；模式 5 墨刀预览链接 + `design-prototype.html`。

完整实现（水滴 SVG、拖拽、连线、localStorage）见 [prototype-generation.md](references/prototype-generation.md)。

## 9.5 步骤 9：原型 HTML 云端发布（可选，交付时询问）

**触发**：任一模式产出可交互 HTML 原型并通过交付自检后，在交付检查点询问是否发布（默认不发布）；用户拒绝或取消 → 不写云端，同一会话不再追问。**完整规范见 [cloud-publishing.md](references/cloud-publishing.md)**。

**连接器**：只复用本机已授权连接器——飞书用 `lark-cli` 的 `--as user`（`lark-cli auth status --json --verify` → user ready，需 `drive` + `apps` 域）；腾讯文档用当前客户端连接器。缺连接器/未授权/只有 bot → 说明并给 Plugins 或授权指引，不静默换平台、不猜工具名、不用 bot 操作用户云盘（G14）。

**平台与目录**：每次问平台（飞书 / 腾讯文档 / 两端都发）。目录只用连接器接口列出的已授权**云盘 / 首页文件夹**：飞书 `drive files list --as user [--folder-token <t>] --json`（取 `type=folder` 的 `token`）；腾讯文档 `manage.folder_list`（取 `is_folder=true`）。用户逐层选择，回显「名称 + token」确认后才上传；不含知识库/知识空间，不猜 ID、不按文本路径搜、不让用户手填 token（G14）。

**飞书 = 双轨**（新建时两个 target 写同一条记录）：
1. `node scripts/cloud-publish.mjs stage --html <主 HTML> --out-dir <临时目录>` → 复制为 `index.html`（不改源文件；单 HTML ≤10MB）。
2. 妙搭：`lark-cli apps +create --as user --app-type html` → `apps +html-publish --app-id` → 轮询 `apps +release-get` 至 `status=finished` → `data.online_url`（可交互主链接）。
3. 云盘存档：`lark-cli drive +upload --as user --file <相对路径> --folder-token <t> --name "<名称>.html"` → `file_token` / `url` / `version`（目录存档；刷新可能丢状态，回执须说明）。
4. 权限保持平台默认（不调 `access-scope-set`）；超限/命中凭据文件/发布失败 → 停止报告，不加 `--allow-sensitive`。

**腾讯文档**：`aipage_pack.js` → `manage.pre_import` → PUT → `manage.async_import` → 轮询 `manage.import_progress` 到 100 → `manage.move_file` 移到所选首页文件夹 → `preview_url` 验证 → 记录 `file_id` / `file_url`。连接器断开时阻塞并提示；该链路 2026-12-18 尚未真机实测，标「待实测」。

**新建还是更新**：已有 `publishRecords` 时**每次都必须问**「新建一份 / 更新已有发布」，不得默认沿用（G14）。更新从本项目记录选一条复用 remoteId：妙搭同 `app_id` 再发布、云盘同 `file_token` 覆盖、腾讯文档同 `file_id` 走 `aicanvas.reimport_page`（不要走 `async_import`）；更新后链接不变。

**记录**：`node scripts/cloud-publish.mjs records add|update|list --project-root <dir>` 维护 `.prototype-designer.json` 的 `publishRecords`（字段示例见 [cloud-publishing.md](references/cloud-publishing.md)）；不存 Token / Cookie / 密钥。

**回执**：逐平台/载体写清新建或更新、URL（区分可交互主链接与云盘存档）、部分成功/失败项、默认权限未改与已知限制。

## 10. 便签与批量处理

- **便签**：用于设计稿注释，类型与配色见 [note-styling.md](references/note-styling.md)；`noteId = Insert(pageId,{type:"note",name:"功能说明",content:"这是便签内容",x:100,y:100,width:300,color:"#E3F2FD"})`；`note` 不支持 `fill`，背景色用 `color`，需字号/行高时用 frame + text 包裹。
- **批量（模式 1）**：`pen --tasks batch.json`，字段 `out` / `prompt` 必填，`in` / `model` / `promptFiles` 可选，串行：`{"tasks":[{"out":"login.pen","prompt":"Create a login page"},{"in":"app.pen","out":"app-v2.pen","prompt":"Add a sidebar"}]}`。
- **批量（模式 3/4）**：模式 3 用 shell 循环 `proto.mjs check/generate` 或逐个 writer/MCP，每项输出新文件；模式 4 逐个 `create_new_file` / `use_figma`，每个文件单独确认 `file_key`，不覆盖已有 Figma 文件。

## 11. 常见错误与最佳实践

| 症状 | 处理 |
|---|---|
| pen 环境/加密/execute/组件库 | 见 [adapters/pen/SKILL.md](adapters/pen/SKILL.md) 与 [execute-api.md](adapters/pen/references/execute-api.md) |
| Axure 环境/模板/版本/GUI/结构校验 | 见 [axure-mode.md](adapters/axure/references/axure-mode.md) §14 |
| Figma MCP/席位/file_key/写失败 | 见 [figma-mcp.md](adapters/figma/references/figma-mcp.md)；未挂载返回 `blocked`，只读席位降级 |
| OpenDesign 不可选/点名后无法执行 | 见 [adapters/opendesign/SKILL.md](adapters/opendesign/SKILL.md)；`planned` 返回 `blocked`，回退仅 HTML 或停止 |

- **优先复用**：先查现有组件与 `--library 控件库.pen` 再新建（G4）。
- **分块验证**：每完成一个 section 立即 `TakeScreenshot`，Interactive 模式定期 `save()`；用 `SetVariables` + `$name` 变量驱动。
- **验证后清理**：删除临时副本与误生成文件，不把 `Untitled`、`test.rp` 留在用户目录。

## 参考文件（完整清单）

| 类别 | 文件与用途 |
|---|---|
| Pen 适配器 | [adapters/pen/SKILL.md](adapters/pen/SKILL.md)（CLI/MCP、禁令、骨架、验证、回退）；[execute-api.md](adapters/pen/references/execute-api.md)（execute API 与失败修补）；[pen-schema.md](adapters/pen/references/pen-schema.md)（schema 与属性）；[mcp-tools.md](adapters/pen/references/mcp-tools.md)（五大工具与 CDP） |
| Axure 适配器 | [adapters/axure/SKILL.md](adapters/axure/SKILL.md)（执行顺序、验收、回退、GUI 边界）；[axure-mode.md](adapters/axure/references/axure-mode.md)（zee-rp、RP/1、`.rp` 读写、证据边界）；[version-matrix.md](adapters/axure/references/version-matrix.md)（RP9/RP11 差异） |
| Figma 适配器 | [adapters/figma/SKILL.md](adapters/figma/SKILL.md)（Remote MCP、席位、`file_key`、`figma-use`、回退）；[figma-mcp.md](adapters/figma/references/figma-mcp.md)（工具、降级、错误速查） |
| 墨刀适配器 | [adapters/modao/SKILL.md](adapters/modao/SKILL.md)（生成型 MCP、异步、`continue_task`、降级）；[modao-mcp.md](adapters/modao/references/modao-mcp.md)（接入、签名、query 模板） |
| OpenDesign | [adapters/opendesign/SKILL.md](adapters/opendesign/SKILL.md)（planned、`blocked`、启用门槛）；[research-checklist.md](adapters/opendesign/references/research-checklist.md)（调研与证据） |
| 公共参考 | [prototype-generation.md](references/prototype-generation.md)（HTML 实现）；[prototype-styles.md](references/prototype-styles.md)（外壳 A/B/C 与令牌）；[cloud-publishing.md](references/cloud-publishing.md)（云端发布）；[html-only-mode.md](references/html-only-mode.md)（仅 HTML）；[context-templates.md](references/context-templates.md)；[config-management.md](references/config-management.md)；[design-contract.md](references/design-contract.md)；[component-naming.md](references/component-naming.md)；[note-styling.md](references/note-styling.md) |
| 模板与脚本 | 原型模板 [main-prototype.html](assets/prototypes/main-prototype.html)；外壳预览 [shell-a-topnav.html](assets/prototypes/shell-a-topnav.html)｜[shell-b-three-column.html](assets/prototypes/shell-b-three-column.html)｜[shell-c-direct.html](assets/prototypes/shell-c-direct.html)（遗留 [style-editorial-ink.html](assets/prototypes/style-editorial-ink.html)）；[scripts/cloud-publish.mjs](scripts/cloud-publish.mjs)（本地发布记录/暂存）；[axure-preflight.mjs](adapters/axure/scripts/axure-preflight.mjs) |

## 版本信息

- **Skill**: 5.9.0 ｜ **更新**: 2026-12-25 ｜ **对齐**: pen.dev CLI 0.3.16（schema 2.22）/ Pen.app 1.2.5+ / zee-rp 0.2.0（RP9/RP11）/ Figma Remote MCP / 墨刀生成型 MCP / 飞书 lark-cli 1.0.100（apps + html-publish）/ 腾讯文档连接器（AIPage，待实测）
- **v5.9.0**: 精简 SKILL.md 至 339 行（原 704 行）：合并重复章节与工具速查，删去口号式说明与过期版本历史，强规则统一收口为 §0.6.1 G1–G16 正反例表；references/html-only-mode.md 按外壳变体 A/B/C 与项目令牌模型重写，prototype-generation.md 等清理过期视觉预设与旧工具示例并同步 shellVariant / execute API 表述；不改变技能定位与功能范围
- **v5.8.0**: 新增 §9.5 原型 HTML 云端发布：交付时按用户确认经本机连接器发布到飞书（妙搭应用 + 云盘存档双轨）或腾讯文档 AIPage；连接器接口列目录供用户逐层选择；`publishRecords` 项目级记录；每次询问新建或更新，妙搭同 app_id / 云盘同 file_token / 腾讯文档同 file_id（reimport_page）原地更新、链接不变；附 `references/cloud-publishing.md` 与 `scripts/cloud-publish.mjs`
- 历史版本（v4.3.0–v5.7.0）见 README.md 与 git 记录。
