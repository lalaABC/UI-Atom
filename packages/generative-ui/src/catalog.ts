import { defineCatalog } from "@json-render/core";
import { schema } from "@json-render/react/schema";
import { z } from "zod";

export const CATALOG_ID = "ui-atom.dev:core-v1";

export const appCatalog = defineCatalog(schema, {
  components: {
    Card: {
      props: z.object({
        title: z.string().describe("卡片标题"),
        description: z.string().optional().describe("可选的副标题或说明文案"),
      }),
      slots: ["default"],
      description: "用于分组展示信息、状态或表单字段的容器卡片",
    },
    TextInput: {
      props: z.object({
        label: z.string().describe("输入框标签"),
        value: z.string().optional().describe("当前值，支持通过 $bindState / A2UI @path 双向绑定"),
        placeholder: z.string().optional().describe("占位提示文案"),
        description: z.string().optional().describe("字段辅助说明"),
        error: z.string().optional().describe("校验错误提示"),
        disabled: z.boolean().optional().describe("是否禁用输入"),
        required: z.boolean().optional().describe("是否为必填项"),
      }),
      description: "单行文本输入框，支持双向数据绑定与无障碍校验提示",
    },
    Button: {
      props: z.object({
        label: z.string().describe("按钮文案"),
        variant: z
          .enum(["primary", "secondary", "destructive"])
          .default("primary")
          .describe("按钮视觉层级"),
        disabled: z.boolean().optional().describe("是否禁用按钮"),
        loading: z.boolean().optional().describe("是否处于提交中状态"),
      }),
      description: "触发交互事件（press）并回传 A2UI v1.0 action 的按钮",
    },
    Text: {
      props: z.object({
        content: z.string().describe("要展示的文本内容，支持单向状态绑定"),
        variant: z
          .enum(["body", "heading", "caption", "code"])
          .default("body")
          .describe("文本语义层级"),
      }),
      description: "用于展示标题、正文、辅助说明或等宽代码片段的文本原子",
    },
    Badge: {
      props: z.object({
        label: z.string().describe("徽章短文案"),
        tone: z
          .enum(["neutral", "info", "success", "warning", "danger"])
          .default("neutral")
          .describe("语义色板"),
      }),
      description: "用于标识状态、优先级或分类的紧凑徽章组件",
    },
  },
  actions: {
    submit_requirement: {
      params: z.object({
        surfaceId: z.string().describe("触发提交的 A2UI Surface ID"),
        formPath: z.string().default("/form").describe("表单数据在 dataModel 中的根 JSON Pointer"),
      }),
      description: "提交当前需求确认表单并回传 A2UI v1.0 action 给后端 Agent",
    },
    reset_form: {
      params: z.object({
        surfaceId: z.string().describe("目标 A2UI Surface ID"),
        formPath: z.string().default("/form").describe("需要重置的表单路径"),
      }),
      description: "重置表单字段为初始空值或默认值",
    },
  },
});

export type AppCatalog = typeof appCatalog;

export const ALLOWED_COMPONENT_NAMES: ReadonlySet<string> = new Set(
  appCatalog.componentNames,
);

export const DEFAULT_TWO_WAY_BIND_PROPS: Readonly<Record<string, readonly string[]>> = {
  TextInput: ["value"],
};
