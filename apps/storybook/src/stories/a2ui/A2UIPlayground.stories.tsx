import { JsonRenderDevtools } from "@json-render/devtools-react";
import {
  A2UISurfaceRenderer,
  UnknownComponentRenderer,
  appCatalog,
} from "@ui-atom/generative-ui";
import {
  A2UIActionMessageSchema,
  A2UIRendererDataModelSchema,
  A2UISurfaceManager,
  compileSurfaceToSpec,
  type A2UIActionMessage,
  type A2UIAgentMessage,
  type A2UIRendererDataModel,
} from "@ui-atom/generative-ui/a2ui";
import { ALLOWED_COMPONENT_NAMES } from "@ui-atom/generative-ui/catalog";
import {
  CHINESE_FORM_SURFACE_ID,
  REQUIREMENT_FORM_SURFACE_ID,
  STREAMING_SURFACE_ID,
  chineseRequirementFormCreateSurface,
  fullRequirementFormCreateSurface,
  streamingPatchSequence,
  unknownComponentSurfaceMessage,
} from "@ui-atom/generative-ui/fixtures";
import type { RegistryActionAuditEntry } from "@ui-atom/generative-ui/registry";
import type { A2UISurfaceManager as Manager } from "@ui-atom/generative-ui/a2ui";
import { expect, userEvent, waitFor } from "storybook/test";
import preview from "../../../.storybook/preview";

const meta = preview.meta({
  title: "A2UI Playground",
  tags: ["autodocs"],
  parameters: {
    docs: {
      subtitle: "严格 A2UI v1.0 协议 ↔ json-render 渲染链路联调沙盒",
    },
  },
});

/**
 * 惰性单例：Storybook 的 render 与 play 是两个独立闭包，
 * 通过模块级单例共享同一个 manager（surface 生命周期跨闭包持久）。
 */
const managerCache = new Map<string, Manager>();
function getManager(
  key: string,
  seed?: (manager: Manager) => void,
): Manager {
  let manager = managerCache.get(key);
  if (!manager) {
    manager = new A2UISurfaceManager();
    seed?.(manager);
    managerCache.set(key, manager);
  }
  return manager;
}

function writeEnvelopePreview(
  actionMessage: A2UIActionMessage | undefined,
  dataModelEnvelope: A2UIRendererDataModel | undefined,
): void {
  const box = document.querySelector('[data-testid="a2ui-action-envelope"]');
  if (box) {
    box.textContent = JSON.stringify(
      { actionMessage, dataModelEnvelope },
      null,
      2,
    );
  }
}

/** Story 1 · 全量黄金样本渲染 + @path 双向绑定验证 */
export const FullSpecRender = meta.story({
  render: () => {
    const manager = getManager("full-form", (m) => {
      m.applyMessage(fullRequirementFormCreateSurface);
    });
    return (
      <div className="max-w-2xl" data-testid="full-spec-render">
        <A2UISurfaceRenderer
          manager={manager}
          surfaceId={REQUIREMENT_FORM_SURFACE_ID}
          fallback={UnknownComponentRenderer}
          renderDevtools={(spec) => (
            <JsonRenderDevtools
              spec={spec}
              catalog={appCatalog}
              initialOpen={false}
            />
          )}
        />
      </div>
    );
  },
  play: async ({ canvas }) => {
    const manager = getManager("full-form");

    // 卡片结构完整渲染
    await expect(
      canvas.getByText("Product Requirement Confirmation"),
    ).toBeInTheDocument();
    await expect(
      canvas.getByText("Pending Confirmation"),
    ).toBeInTheDocument();

    // @path 双向绑定：初始 dataModel 注入输入框
    const titleInput = canvas.getByLabelText(/Requirement Title/);
    await expect(titleInput).toHaveValue("A2UI v1.0 Protocol Adapter");

    // 用户编辑 -> useBoundProp 写回 A2UI surface dataModel（RFC 6901）
    await userEvent.clear(titleInput);
    await userEvent.type(titleInput, "Edited via Storybook");
    await waitFor(() => {
      expect(manager.getDataModelValue(REQUIREMENT_FORM_SURFACE_ID, "/form/title")).toBe(
        "Edited via Storybook",
      );
    });
  },
});

/** Story 2 · 流式增量补丁（createSurface -> updateComponents -> updateDataModel -> null 删除） */
export const StreamingPatchTest = meta.story({
  render: () => {
    const manager = getManager("streaming");
    return (
      <div className="max-w-2xl" data-testid="streaming-patch-test">
        <A2UISurfaceRenderer
          manager={manager}
          surfaceId={STREAMING_SURFACE_ID}
          fallback={UnknownComponentRenderer}
        />
      </div>
    );
  },
  play: async ({ canvas }) => {
    const manager = getManager("streaming");
    const apply = (msg: A2UIAgentMessage) => {
      const result = manager.applyMessage(msg);
      expect(result.ok).toBe(true);
    };

    // 第 1 步：createSurface（无内联组件）—— 尚无 root，渲染为空且不崩溃
    apply(streamingPatchSequence[0]!);
    await expect(
      canvas.getByTestId("streaming-patch-test"),
    ).toBeInTheDocument();

    // 第 2 步：增量组件块 1 —— Card 外壳 + Badge + Text 渐进出现
    apply(streamingPatchSequence[1]!);
    await waitFor(() => {
      expect(
        canvas.getByText("Streaming Requirement Draft"),
      ).toBeInTheDocument();
    });

    // 第 3 步：增量组件块 2 —— TextInput 与提交按钮补齐
    apply(streamingPatchSequence[2]!);
    const titleInput = await canvas.findByLabelText(/Requirement Title/);
    await expect(titleInput).toHaveValue("");

    // 第 4..6 步：dataModel 增量补丁（赋值 ×2 + 显式 null 删除 draftNote）
    for (const msg of streamingPatchSequence.slice(3)) {
      apply(msg);
    }
    await waitFor(() => {
      expect(titleInput).toHaveValue("Incremental Patch Verification");
    });

    const form = manager.getDataModelValue(STREAMING_SURFACE_ID, "/form") as
      | Record<string, unknown>
      | undefined;
    expect(form).toEqual({ title: "Incremental Patch Verification" });
    expect(Object.hasOwn(form ?? {}, "draftNote")).toBe(false);

    // 流式期间派生的提交按钮保持可用
    await expect(
      canvas.getByRole("button", { name: "Finalize Draft" }),
    ).toBeEnabled();
  },
});

/** Story 3 · 动作回传审计（点击 -> registry action -> A2UI v1.0 action 信封） */
export const ActionCallbackAudit = meta.story({
  render: () => {
    const manager = getManager("audit", (m) => {
      m.applyMessage(fullRequirementFormCreateSurface);
    });
    const handleAction = (entry: RegistryActionAuditEntry) => {
      const envelope = manager.buildActionEnvelope(
        REQUIREMENT_FORM_SURFACE_ID,
        String(entry.params?.__a2uiSourceComponentId ?? "submit-button"),
      );
      writeEnvelopePreview(envelope.actionMessage, envelope.dataModelEnvelope);
    };
    return (
      <div className="max-w-2xl" data-testid="action-callback-audit">
        <A2UISurfaceRenderer
          manager={manager}
          surfaceId={REQUIREMENT_FORM_SURFACE_ID}
          fallback={UnknownComponentRenderer}
          onActionExecuted={handleAction}
        />
        <pre
          data-testid="a2ui-action-envelope"
          tabIndex={0}
          aria-label="回传给 Agent 的 A2UI v1.0 信封（可滚动）"
          className="mt-4 max-h-72 overflow-auto rounded-lg bg-slate-950 p-3 font-mono text-xs leading-relaxed text-slate-100"
        >
          {`（点击提交按钮后，此处展示回传给 Agent 的 A2UI v1.0 信封）`}
        </pre>
      </div>
    );
  },
  play: async ({ canvas }) => {
    // 编辑表单后提交，验证回传的是“实时 dataModel 快照”
    const titleInput = canvas.getByLabelText(/Requirement Title/);
    await userEvent.clear(titleInput);
    await userEvent.type(titleInput, "Audited Requirement");

    await userEvent.click(
      canvas.getByRole("button", { name: /Confirm & Submit Requirement/ }),
    );

    // 信封必须严格通过 A2UI v1.0 官方 Schema
    await waitFor(() => {
      const raw = canvas.getByTestId("a2ui-action-envelope").textContent ?? "";
      const parsed = JSON.parse(raw) as {
        actionMessage?: A2UIActionMessage;
        dataModelEnvelope?: A2UIRendererDataModel;
      };
      expect(parsed.actionMessage).toBeDefined();
      expect(() =>
        A2UIActionMessageSchema.parse(parsed.actionMessage),
      ).not.toThrow();
      expect(parsed.actionMessage?.action.name).toBe("submit_requirement");
      expect(parsed.actionMessage?.action.userMessage).toBe(
        "Audited Requirement",
      );
      expect(parsed.actionMessage?.action.context.requirement).toMatchObject({
        title: "Audited Requirement",
      });

      // sendDataModel === true -> 必须附带 dataModel 快照信封
      expect(parsed.dataModelEnvelope).toBeDefined();
      expect(() =>
        A2UIRendererDataModelSchema.parse(parsed.dataModelEnvelope),
      ).not.toThrow();
      expect(
        parsed.dataModelEnvelope?.surfaces[REQUIREMENT_FORM_SURFACE_ID]?.form,
      ).toMatchObject({ title: "Audited Requirement" });
    });
  },
});

/** Story 5 · 全中文界面（中文渲染 + 中文 @path 双向绑定 + 中文动作回传） */
export const ChineseUILiveDemo = meta.story({
  name: "全中文界面演示",
  render: () => {
    const manager = getManager("chinese-form", (m) => {
      m.applyMessage(chineseRequirementFormCreateSurface);
    });
    return (
      <div className="max-w-2xl" data-testid="chinese-ui-demo">
        <A2UISurfaceRenderer
          manager={manager}
          surfaceId={CHINESE_FORM_SURFACE_ID}
          fallback={UnknownComponentRenderer}
        />
      </div>
    );
  },
  play: async ({ canvas }) => {
    const manager = getManager("chinese-form");

    // 中文卡片与动态徽章完整渲染
    await expect(canvas.getByText("产品需求确认单")).toBeInTheDocument();
    await expect(canvas.getByText("待确认")).toBeInTheDocument();

    // 中文标签的双向绑定输入框
    const titleInput = canvas.getByLabelText(/需求标题/);
    await expect(titleInput).toHaveValue("A2UI v1.0 协议适配器");

    // 中文编辑实时写回 RFC 6901 路径
    await userEvent.clear(titleInput);
    await userEvent.type(titleInput, "中文生成式界面验收");
    await waitFor(() => {
      expect(
        manager.getDataModelValue(CHINESE_FORM_SURFACE_ID, "/form/title"),
      ).toBe("中文生成式界面验收");
    });

    // 中文提交按钮可用
    await expect(
      canvas.getByRole("button", { name: "确认并提交需求" }),
    ).toBeEnabled();
  },
});

/** Story 4 · 未知组件安全降级（未注册 SparklineChart 不白屏） */
export const UnknownComponentFallback = meta.story({
  render: () => {
    const manager = getManager("unknown", (m) => {
      m.applyMessage(unknownComponentSurfaceMessage);
    });
    return (
      <div className="max-w-2xl" data-testid="unknown-fallback-playground">
        <A2UISurfaceRenderer
          manager={manager}
          surfaceId={unknownComponentSurfaceMessage.createSurface.surfaceId}
          fallback={UnknownComponentRenderer}
        />
      </div>
    );
  },
  play: async ({ canvas }) => {
    const manager = getManager("unknown");

    // 未知组件渲染为诊断占位而非白屏
    const fallback = await canvas.findByTestId("unknown-component-fallback");
    await expect(fallback).toHaveAttribute("role", "status");
    await expect(fallback).toHaveTextContent("SparklineChart");

    // 编译层同时产出结构化 VALIDATION_FAILED 诊断
    const surface = manager.getSurface(
      unknownComponentSurfaceMessage.createSurface.surfaceId,
    );
    expect(surface).toBeDefined();
    const compiled = compileSurfaceToSpec(surface!, {
      allowedComponents: ALLOWED_COMPONENT_NAMES,
    });
    expect(
      compiled.diagnostics.some((d) => d.error.code === "VALIDATION_FAILED"),
    ).toBe(true);
    expect(
      compiled.unknownComponents.some(
        (u) => u.component === "SparklineChart",
      ),
    ).toBe(true);
    // 且未知组件仍保留在 spec.elements 中（供 fallback 安全渲染）
    expect(
      Object.keys(compiled.spec?.elements ?? {}),
    ).toContain("velocity-sparkline");
  },
});
