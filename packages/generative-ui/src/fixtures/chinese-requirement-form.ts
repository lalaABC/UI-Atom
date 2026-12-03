import type { A2UICreateSurfaceMessage } from "../a2ui/schema";

export const CHINESE_FORM_SURFACE_ID = "requirement-confirmation-card-zh";

/**
 * 全中文 A2UI v1.0 黄金样本：中文需求确认单。
 *
 * 验证渲染层对中文内容的完整支持：
 * - 中文卡片标题/描述、中文输入框标签与双向绑定（{"@path": "/form/..."}）
 * - 中文徽章动态绑定（{"@path": "/meta/status"}）
 * - 中文按钮 + `submit_requirement` 事件（中文 userMessage 与 context）
 */
export const chineseRequirementFormCreateSurface: A2UICreateSurfaceMessage = {
  version: "1.0",
  createSurface: {
    surfaceId: CHINESE_FORM_SURFACE_ID,
    catalogId: "ui-atom.generative-ui.v1",
    sendDataModel: true,
    metadata: {
      extensions: {
        domain: "产品管理",
        scenario: "需求确认",
      },
    },
    dataModel: {
      meta: {
        status: "待确认",
        priority: "P1",
      },
      form: {
        title: "A2UI v1.0 协议适配器",
        owner: "平台架构组",
        summary: "提供严格的 v1.0 Schema 校验与数据模型双向同步能力。",
        targetRelease: "2026-Q4",
      },
    },
    components: [
      {
        id: "root",
        component: "Card",
        title: "产品需求确认单",
        description: "确认以下需求细节后即可锁定交付范围。",
        children: [
          "status-badge",
          "intro-text",
          "title-input",
          "owner-input",
          "summary-input",
          "release-input",
          "submit-button",
        ],
      },
      {
        id: "status-badge",
        component: "Badge",
        label: { "@path": "/meta/status" },
        tone: "info",
      },
      {
        id: "intro-text",
        component: "Text",
        content: "请在下方确认目标字段，所有修改都会实时同步到 Surface 数据模型。",
        "@accessibility": {
          label: "需求确认操作说明",
        },
      },
      {
        id: "title-input",
        component: "TextInput",
        label: "需求标题",
        placeholder: "请输入简洁的需求标题",
        value: { "@path": "/form/title" },
      },
      {
        id: "owner-input",
        component: "TextInput",
        label: "负责团队",
        placeholder: "指定责任团队",
        value: { "@path": "/form/owner" },
      },
      {
        id: "summary-input",
        component: "TextInput",
        label: "范围摘要",
        placeholder: "描述验收范围",
        value: { "@path": "/form/summary" },
      },
      {
        id: "release-input",
        component: "TextInput",
        label: "目标版本",
        placeholder: "例如 2026-Q4",
        value: { "@path": "/form/targetRelease" },
      },
      {
        id: "submit-button",
        component: "Button",
        label: "确认并提交需求",
        variant: "primary",
        action: {
          event: {
            name: "submit_requirement",
            userMessage: { "@path": "/form/title" },
            context: {
              surfaceId: CHINESE_FORM_SURFACE_ID,
              formPath: "/form",
              priority: { "@path": "/meta/priority" },
              requirement: {
                title: { "@path": "/form/title" },
                owner: { "@path": "/form/owner" },
                summary: { "@path": "/form/summary" },
                targetRelease: { "@path": "/form/targetRelease" },
              },
              confirmed: true,
            },
          },
        },
      },
    ],
  },
};
