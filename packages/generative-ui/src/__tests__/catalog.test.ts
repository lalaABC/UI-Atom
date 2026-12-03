import { describe, expect, it } from "vitest";
import { validateSpec } from "@json-render/core";
import {
  ALLOWED_COMPONENT_NAMES,
  appCatalog,
  CATALOG_ID,
  DEFAULT_TWO_WAY_BIND_PROPS,
} from "../catalog.js";

describe("appCatalog 单一事实来源契约", () => {
  it("包含预期的核心原子组件与业务动作白名单", () => {
    expect(CATALOG_ID).toBe("ui-atom.dev:core-v1");
    expect(appCatalog.componentNames).toEqual(
      expect.arrayContaining(["Card", "TextInput", "Button", "Text", "Badge"]),
    );
    expect(appCatalog.actionNames).toEqual(
      expect.arrayContaining(["submit_requirement", "reset_form"]),
    );
    expect(ALLOWED_COMPONENT_NAMES.has("Card")).toBe(true);
    expect(ALLOWED_COMPONENT_NAMES.has("TextInput")).toBe(true);
    expect(ALLOWED_COMPONENT_NAMES.has("SparklineChart")).toBe(false);
    expect(DEFAULT_TWO_WAY_BIND_PROPS.TextInput).toEqual(["value"]);
  });

  it("prompt() 动态生成包含组件清单与动作定义的系统提示词", () => {
    const prompt = appCatalog.prompt();
    expect(prompt).toContain("Card");
    expect(prompt).toContain("TextInput");
    expect(prompt).toContain("Button");
    expect(prompt).toContain("submit_requirement");
  });

  it("validateSpec() 校验 Spec 结构完整性（root 引用与子元素引用）", () => {
    const valid = appCatalog.validate({
      root: "root",
      elements: {
        root: {
          type: "Card",
          props: { title: "需求单" },
          children: ["submit"],
        },
        submit: {
          type: "Button",
          props: { label: "提交", variant: "primary" },
          children: [],
        },
      },
    });
    expect(valid.success).toBe(true);
    // Zod 层只校验 shape（root: string + elements: record），不校验引用完整性
    expect(
      appCatalog.validate({ root: "root", elements: {} }).success,
    ).toBe(true);

    // 结构完整性契约由 core 的 validateSpec() 承担
    const complete = validateSpec({
      root: "root",
      elements: {
        root: { type: "Card", props: { title: "需求单" }, children: [] },
      },
    });
    expect(complete.valid).toBe(true);

    const broken = validateSpec({ root: "root", elements: {} });
    expect(broken.valid).toBe(false);
    expect(broken.issues.map((issue) => issue.code)).toContain(
      "root_not_found",
    );
  });

  it("组件 props 由各自 Zod schema 深度校验（缺必填 title 必须被拦截）", () => {
    // 注：多组件 catalog 下 validate() 的 propsOf 退化为 record(string, unknown)，
    // 这是 @json-render/core 的设计行为；逐组件 props 校验走 catalog 内的 Zod schema。
    const cardPropsSchema = appCatalog.data.components.Card.props;
    expect(cardPropsSchema.safeParse({}).success).toBe(false);
    expect(cardPropsSchema.safeParse({ title: "需求单" }).success).toBe(true);
    expect(
      cardPropsSchema.safeParse({ title: "需求单", description: "副标题" })
        .success,
    ).toBe(true);
    expect(cardPropsSchema.safeParse({ title: 123 }).success).toBe(false);
  });
});
