# UI-Atom

面向智能体就绪（Agent-Ready）的生成式 UI 原子组件与协议联调工作台，基于 **pnpm Monorepo + React 19 + Zod 4 + Vercel `json-render` + 严格 A2UI v1.0 协议 + Storybook 11** 构建。

## Monorepo 结构

```text
UI-Atom/
├── packages/
│   ├── ui/                      # @ui-atom/ui：纯原子 UI 组件与 Tailwind v4 设计 Token
│   └── generative-ui/           # @ui-atom/generative-ui：Catalog / Registry / A2UI v1.0 适配层 / 黄金样本 / 契约测试
└── apps/
    └── storybook/               # @ui-atom/storybook：Storybook 11（CSF 4 + Addon Vitest + A11y + Devtools 沙盒）
```

## 核心协议与架构约束

1. **单一事实来源（Catalog）**：`packages/generative-ui/src/catalog.ts` 使用 `@json-render/core` + Zod 4 声明所有组件白名单与 Action 白名单，并通过 `appCatalog.prompt()` 为后端 Agent 注入最新提示词。
2. **严格 A2UI v1.0 协议适配**：对照 [`a2ui-project/a2ui` v1.0 官方 JSON Schema](https://github.com/a2ui-project/a2ui/tree/main/specification/v1_0/json)：
   - Agent → Renderer：`version: "1.0"` 信封，支持 `createSurface`、`updateComponents`、`updateDataModel`（RFC 6901 JSON Pointer，显式 `value: null` 删除键）、`deleteSurface`；严格拒绝 v0.8 旧字段（如 `surfaceUpdate`、`userAction`）。
   - Renderer → Agent：交互统一回传标准 A2UI v1.0 `action` 信封（含 `name`、`surfaceId`、`sourceComponentId`、`timestamp`、`context`），当且仅当 `createSurface.sendDataModel === true` 时同步输出 `renderer_data_model` 快照。
   - **安全降级**：未注册组件或异常节点自动降级为 `UnknownFallback` 诊断占位卡片并输出结构化错误，杜绝白屏。

## 常用命令

```bash
# 安装依赖
pnpm install

# 全仓 TypeScript 严格类型检查
pnpm typecheck

# 运行所有包单元测试（Vitest）
pnpm test

# 启动 Storybook 11 联调沙盒（端口 6006）
pnpm storybook

# 运行 Storybook 11 无头测试（Vitest + Play 函数）
pnpm test:storybook

# 构建 Storybook 静态站点
pnpm build-storybook

# 一键全量验收
pnpm verify
```
