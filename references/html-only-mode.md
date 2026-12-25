# 仅 HTML 模式 — 参考手册

> 对应 [SKILL.md](../SKILL.md) §4.5「模式 2：仅可交互 HTML 原型」。
> 进入前已完成 §0.5 前置检查：PRD.md → 标准控件库 → 设计规范 → 产出形式确认；外壳变体与项目令牌已在 §0.5.5 确认。
> 核心原则：**只跳过 pen CLI/MCP 环境校验与 `.pen` 产物，不跳过 PRD 检查、控件库检查、设计规范检查与组件库管理。**

## 一、适用场景

- 用户只需要可交互 HTML 原型，不打算在 pen.dev 中继续编辑图层；或本机未安装/未登录 pen.dev、无法使用 MCP。
- 需求验证、演示、快速评审优先于设计稿资产沉淀；或客户端无 shell / 无持久文件系统（见 SKILL.md §0.5.0.1，仅输出单文件 HTML、不写 `components.json`）。
- 不适用：需要交付 `.pen` 设计稿、需要图层级精细控制、需要设计稿与开发双向协作。

## 二、产物清单（同一目录，最终单文件自包含）

| 文件 | 作用 |
|---|---|
| `UI Design.html` | 设计规范（色彩、字体、间距、圆角、阴影的 CSS 变量与示例） |
| `component-library.html` | HTML 组件库（`<template data-component>` 片段 + 可视化预览） |
| `components.json` | 组件注册表（HTML 条目带 `source: "html"`、`snippetId`、`className`、`dependencies`） |
| `design-pages.html` | 页面片段集合（每页带 `data-page` / `data-route`，交互节点带 `data-context`） |
| `design-prototype.html` | 最终单文件可交互原型（评审外壳 + 页面 + 内嵌 `#prototype-manifest`） |
| `.prototype-designer.json` | 项目级记忆：`shellVariant`（A/B/C）、`tokensSource`，必要时含 `publishRecords` |

## 三、设计规范：UI Design.html

规范来源按 [SKILL.md](../SKILL.md) §0.5.3 全部收集并合并（规则 → 令牌 → 示例）：

- `design.md` / `tokens.json` / `variables.css` 全部存在时都要用；同一令牌多来源冲突时列出冲突表请用户确认。
- 令牌必须来自上述来源，不另行编造；无任何来源时用中性默认并标注「默认值待确认」。
- 已有 `UI Design.pen` 但无 pen 环境：先尝试向用户获取品牌色/字体，无法获取时按 PRD 生成默认规范并标注「默认值待确认」。
- 页面与组件禁止写死颜色、字号、间距，必须引用变量；变量命名保持稳定，后续迭代只扩展不重命名。

结构要求（骨架可自行精简）：

```html
<!DOCTYPE html><html lang="zh-CN"><head><meta charset="UTF-8"><title>UI Design</title>
<style>
  :root { --color-primary: #1890ff; --color-text: #1f2329; --color-bg: #ffffff;
          --font-family: -apple-system, "PingFang SC", sans-serif;
          --radius-md: 8px; --space-4: 16px; /* 其余令牌按来源补齐 */ }
</style></head>
<body>
  <!-- 色板 / 字号阶梯 / 间距刻度 / 圆角 / 阴影展示区 + 1 个最小示例区块 -->
</body></html>
```

## 四、HTML 组件库：component-library.html

```html
<template data-component="btn-primary" data-category="basic">
  <button class="btn btn-primary"
    data-context='{"trigger":"click","action":"submit","loading":true,"onSuccess":"toast:操作成功","onError":"toast:操作失败"}'>
    保存
  </button>
</template>
```

规则：

- 每个组件一个 `<template data-component="{name}" data-category="{category}">`；名称遵循 [component-naming.md](component-naming.md) 前缀（`btn-`/`input-`/`select-`/`switch-`/`nav-`/`tab-`/`card-`/`table-` 等）。
- 组件内交互节点必须内联 `data-context`；组件不依赖外部 CSS/JS，类名用组件名前缀；预览区与模板保持同步。
- 查找与复用：读 `components.json` 筛 `source === "html"` → 按 `categories[].prefix` 缩小 → 按 `data-component="{snippetId}"` 定位模板 → 复制结构与 `className` → `usageCount += 1`、更新 `lastUpdated`。
- 未命中 → 先新建并注册到组件库与 `components.json`，再在页面使用（禁止先写死再补登记）。
- `components.json` 完整字段与校验见 [config-management.md](config-management.md)；额外校验：每个模板内交互节点都有 `data-context`，引用的 CSS 变量都能在 `UI Design.html` 的 `:root` 找到；发现差异时展示报告交用户选择以配置为准 / 以库为准 / 手动合并。

## 五、页面片段：design-pages.html

```html
<section class="page" data-page="用户列表" data-route="/users">
  <header class="page__header">
    <h2>用户列表</h2>
    <button class="btn btn-primary" data-context='{"trigger":"click","action":"navigate","target":"用户新建"}'>新建用户</button>
  </header>
  <input class="input-search" type="search" placeholder="搜索用户" data-context='{"trigger":"input","action":"filter","debounce":300}'>
  <table class="table-data">
    <tr class="table-row" data-context='{"trigger":"click","action":"navigate","target":"用户详情"}'>
      <td>张三</td><td>管理员</td>
    </tr>
  </table>
</section>
```

规则：

- 一个 `<section class="page" data-page="...">` 对应一个页面；`data-page` 唯一并与 PRD 页面名一致，`data-route` 必须存在（PRD 未给时按页面名生成建议路由）。
- 交互节点（按钮、输入、选择、开关、表格行、标签页、卡片等）必须内联 `data-context`，单引号包裹 JSON、内部双引号。
- 页面之间不直接跳转，统一由 `data-context.action = "navigate"` + `target` 驱动；`target` 必须能匹配某个 `data-page` 或已定义弹窗。
- 页面 CSS 可写在 `design-pages.html` 中，组装时内联进最终单文件；仅引用令牌变量，不写死颜色/字号/间距。
- 需要页面级备注时，在 `section.page` 内放 `<template data-page-note>...</template>`（最多一个）。
- Context 默认模板与优先级（PRD 交互需求 > 节点命名推断 > 默认惯例）见 [prototype-generation.md](prototype-generation.md) 第一节与 [context-templates.md](context-templates.md)。

### 自检清单

```text
□ 每页都有 data-page 与 data-route，与 PRD 页面清单一一对应；data-page 唯一
□ 所有交互节点都有 data-context，JSON 可解析；navigate.target 均能命中页面或弹窗
□ 表单提交 / 删除 / 搜索 / 分页等关键交互均已声明；无写死的颜色、字号、间距
□ 复用组件结构与 component-library.html 一致；组件先入库再使用
□ design-prototype.html 内嵌 #prototype-manifest，pages 与 data-page 一一对应
□ 页面导航项 data-target 均能命中页面；外壳与 shellVariant 一致，无写死主题切换
```

## 六、组装最终原型（§9）

1. 解析 `design-pages.html`：收集 `data-page` 列表、每页 DOM、`data-context` 交互映射。
2. 校验 context 完整性；缺失项按默认模板补齐并回写 `design-pages.html`。
3. 将 `UI Design.html` 的 `:root` 变量与页面 / 组件 CSS 内联到最终文件。
4. 按已确认的 `shellVariant`（A 顶部导航 / B 三栏标注评审 / C 直出）套用评审外壳，视觉一律来自项目令牌区，规则见 [prototype-styles.md](prototype-styles.md) §四。
5. 实现交互：页面切换、备注展开 / 收起、提交、删除确认、搜索 debounce、Toast、Loading、Modal、localStorage 状态保存。
6. 输出 `design-prototype.html`（单文件自包含，内嵌 `#prototype-manifest`，`mode` 为 `"html-only"`，`shell` 为 A/B/C，`style` 固定 `"project"`）。

## 七、与模式 1 的对照

| 关注点 | 模式 1（.pen + HTML） | 模式 2（仅 HTML） |
|---|---|---|
| pen 安装/登录 | 必须 | 不需要 |
| 设计规范 | `UI Design.pen` | `UI Design.html` |
| 组件库 | `控件库.pen` + `components.json` | `component-library.html` + `components.json` |
| 交互描述 | 节点 `context` 属性 | 节点 `data-context` 属性 |
| 页面来源 | `.pen` 页面 frame | `design-pages.html` 的 `section.page` |
| 最终交付 | `design.pen` + `design-prototype.html` | `design-prototype.html` |

## 八、常见错误

| 错误 | 纠正 |
|---|---|
| 因为不生成 .pen 就跳过组件库 | 组件库是必需流程，改用 `component-library.html` + `components.json` 维护 |
| 页面里写死颜色 / 字号 | 引用 `UI Design.html` 的 CSS 变量 |
| 只在最终原型里补交互 | 交互必须在 `design-pages.html` 中以 `data-context` 声明 |
| 组件先写死、事后补登记 | 先入库注册，再在页面复用 |
| 最终 HTML 引用外部 CSS/JS | 必须内联，保持单文件自包含 |
| 每次生成都重复询问外壳 | 读取项目根 `.prototype-designer.json`，已有合法 `shellVariant` 直接沿用 |
