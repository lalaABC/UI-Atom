import React from "react";
import { act, render, screen } from "@testing-library/react";
import { resolveBindings, resolveElementProps } from "@json-render/core";
import { StateProvider, useStateStore, useStateValue } from "@json-render/react";
import { describe, expect, it, vi } from "vitest";
import {
  A2UIActionMessageSchema,
  A2UIAgentMessageSchema,
  A2UIErrorMessageSchema,
  A2UIRendererDataModelSchema,
  A2UIRendererMessageSchema,
  A2UISurfaceManager,
  A2UISurfaceStateStore,
  A2UISurfaceStore,
  buildActionEnvelope,
  compileSurfaceToSpec,
  parseA2UIAgentMessage,
  parseA2UIJsonl,
  safeParseA2UIAgentMessage,
  safeParseA2UIRendererMessage,
} from "../a2ui";
import type { A2UIAgentMessage } from "../a2ui";
import {
  REQUIREMENT_FORM_SURFACE_ID,
  STREAMING_SURFACE_ID,
  duplicateCreateSurfaceSequence,
  fullRequirementFormCreateSurface,
  legacyV08SurfaceUpdatePayload,
  legacyV08UserActionPayload,
  missingValueUpdateDataModelPayload,
  multiOperationAgentPayload,
  reservedSurfaceComponentPayload,
  streamingPatchSequence,
  unknownComponentSurfaceMessage,
  updateDataModelOnMissingSurfaceMessage,
} from "../fixtures";

describe("A2UI v1.0 Strict Schema Contracts", () => {
  it("accepts all 6 official Agent -> Renderer v1.0 message types", () => {
    const validMessages: unknown[] = [
      fullRequirementFormCreateSurface,
      {
        version: "1.0",
        updateComponents: {
          surfaceId: "s1",
          components: [{ id: "root", component: "Text", text: "Hello" }],
        },
      },
      {
        version: "1.0",
        updateDataModel: {
          surfaceId: "s1",
          path: "/form/note",
          value: null,
        },
      },
      {
        version: "1.0",
        deleteSurface: { surfaceId: "s1" },
      },
      {
        version: "1.0",
        callRendererFunction: {
          surfaceId: "s1",
          functionCallId: "fn-1",
          callFunction: {
            "@call": "scrollTo",
            catalogId: "ui-atom.v1",
            args: { id: "root" },
          },
        },
      },
      {
        version: "1.0",
        agentFunctionResponse: {
          functionCallId: "fn-2",
          value: { ok: true },
        },
      },
      {
        version: "1.0",
        agentFunctionResponse: {
          functionCallId: "fn-3",
          error: { code: "TIMEOUT", message: "Upstream tool timed out" },
        },
      },
    ];

    for (const msg of validMessages) {
      expect(() => parseA2UIAgentMessage(msg)).not.toThrow();
    }
  });

  it("strictly rejects v0.8 legacy payloads, reserved Surface component, missing value, and multi-op envelopes", () => {
    const invalidPayloads: Array<[string, unknown]> = [
      ["legacy v0.8 surfaceUpdate", legacyV08SurfaceUpdatePayload],
      ["legacy v0.8 userAction", legacyV08UserActionPayload],
      ["reserved component 'Surface'", reservedSurfaceComponentPayload],
      ["updateDataModel missing value", missingValueUpdateDataModelPayload],
      ["multi-operation envelope", multiOperationAgentPayload],
      [
        "wrong version 0.8",
        {
          version: "0.8",
          deleteSurface: { surfaceId: "s1" },
        },
      ],
      [
        "extra unknown top-level key",
        {
          version: "1.0",
          deleteSurface: { surfaceId: "s1" },
          extraKey: true,
        },
      ],
      [
        "empty updateComponents.components array (minItems: 1)",
        {
          version: "1.0",
          updateComponents: { surfaceId: "s1", components: [] },
        },
      ],
      [
        "agentFunctionResponse with BOTH value and error (violates XOR)",
        {
          version: "1.0",
          agentFunctionResponse: {
            functionCallId: "fn-1",
            value: 1,
            error: { code: "ERR", message: "bad" },
          },
        },
      ],
      [
        "agentFunctionResponse with NEITHER value nor error (violates XOR)",
        {
          version: "1.0",
          agentFunctionResponse: {
            functionCallId: "fn-1",
          },
        },
      ],
    ];

    for (const [label, payload] of invalidPayloads) {
      const parsed = safeParseA2UIAgentMessage(payload);
      expect(parsed.success, `Expected rejection for: ${label}`).toBe(false);
    }
  });

  it("validates Renderer -> Agent messages including validation error, generic error XOR, and rejects v0.8 userAction", () => {
    expect(
      safeParseA2UIRendererMessage({
        version: "1.0",
        action: {
          name: "submit_requirement",
          surfaceId: "s1",
          sourceComponentId: "btn-1",
          timestamp: "2026-12-03T12:00:00.000Z",
          context: { ok: true },
        },
      }).success,
    ).toBe(true);

    expect(
      A2UIErrorMessageSchema.safeParse({
        version: "1.0",
        error: {
          code: "VALIDATION_FAILED",
          surfaceId: "s1",
          path: "/components/chart/component",
          message: "Unknown component",
        },
      }).success,
    ).toBe(true);

    expect(
      A2UIErrorMessageSchema.safeParse({
        version: "1.0",
        error: {
          code: "SURFACE_NOT_FOUND",
          surfaceId: "missing",
          message: "Missing surface",
        },
      }).success,
    ).toBe(true);

    expect(
      A2UIErrorMessageSchema.safeParse({
        version: "1.0",
        error: {
          code: "FUNCTION_EXECUTION_FAILED",
          functionCallId: "fn-9",
          message: "Failed",
        },
      }).success,
    ).toBe(true);

    // Rejects VALIDATION_FAILED without required path
    expect(
      A2UIErrorMessageSchema.safeParse({
        version: "1.0",
        error: {
          code: "VALIDATION_FAILED",
          surfaceId: "s1",
          message: "Missing path",
        },
      }).success,
    ).toBe(false);

    // Rejects generic error with BOTH surfaceId and functionCallId (XOR violation)
    expect(
      A2UIErrorMessageSchema.safeParse({
        version: "1.0",
        error: {
          code: "CUSTOM_ERROR",
          surfaceId: "s1",
          functionCallId: "fn-1",
          message: "Both present",
        },
      }).success,
    ).toBe(false);

    // Rejects generic error with NEITHER surfaceId nor functionCallId (XOR violation)
    expect(
      A2UIErrorMessageSchema.safeParse({
        version: "1.0",
        error: {
          code: "CUSTOM_ERROR",
          message: "Neither present",
        },
      }).success,
    ).toBe(false);

    // Rejects v0.8 legacy userAction
    expect(A2UIRendererMessageSchema.safeParse(legacyV08UserActionPayload).success).toBe(
      false,
    );

    // Accepts callAgentFunction and rendererFunctionResponse (XOR value/error)
    expect(
      safeParseA2UIRendererMessage({
        version: "1.0",
        callAgentFunction: {
          surfaceId: "s1",
          functionCallId: "agent-fn-1",
          callFunction: {
            "@call": "lookupOwner",
            catalogId: "ui-atom.v1",
            args: { query: "platform" },
          },
        },
      }).success,
    ).toBe(true);

    expect(
      safeParseA2UIRendererMessage({
        version: "1.0",
        rendererFunctionResponse: {
          functionCallId: "fn-1",
          value: true,
        },
      }).success,
    ).toBe(true);

    expect(
      safeParseA2UIRendererMessage({
        version: "1.0",
        rendererFunctionResponse: {
          functionCallId: "fn-1",
          value: true,
          error: { code: "ERR", message: "conflict" },
        },
      }).success,
    ).toBe(false);
  });

  it("parses JSONL streams and reports invalid lines with 1-based line numbers without dropping valid lines", () => {
    const jsonl = [
      JSON.stringify(streamingPatchSequence[0]),
      "",
      "{not valid json",
      JSON.stringify(legacyV08SurfaceUpdatePayload),
      JSON.stringify(streamingPatchSequence[1]),
    ].join("\n");

    const result = parseA2UIJsonl(jsonl);
    expect(result.messages).toHaveLength(2);
    expect(result.errors).toHaveLength(2);
    expect(result.errors[0]?.line).toBe(3);
    expect(result.errors[1]?.line).toBe(4);
  });
});

describe("A2UISurfaceManager Lifecycle & Streaming Contracts", () => {
  it("refuses duplicate createSurface overwrite and emits SURFACE_ALREADY_EXISTS", () => {
    const emitted: unknown[] = [];
    const manager = new A2UISurfaceManager({
      onError: (err) => emitted.push(err),
    });

    const results = manager.applyMessages(duplicateCreateSurfaceSequence);
    expect(results[0]?.ok).toBe(true);
    expect(results[1]?.ok).toBe(false);
    expect(results[1]?.error?.error.code).toBe("SURFACE_ALREADY_EXISTS");

    // Original state must remain intact
    const surface = manager.getSurface("dup-surface");
    expect(surface?.dataModel).toEqual({ preserved: true });
    expect(surface?.components.get("root")?.["title"]).toBe("Original");

    expect(emitted).toHaveLength(1);
    expect(manager.getErrors()).toHaveLength(1);
  });

  it("emits SURFACE_NOT_FOUND on updateComponents, updateDataModel, and deleteSurface for missing surfaces", () => {
    const manager = new A2UISurfaceManager();

    const r1 = manager.applyMessage(updateDataModelOnMissingSurfaceMessage);
    const r2 = manager.applyMessage({
      version: "1.0",
      updateComponents: {
        surfaceId: "ghost",
        components: [{ id: "root", component: "Card" }],
      },
    });
    const r3 = manager.applyMessage({
      version: "1.0",
      deleteSurface: { surfaceId: "ghost" },
    });

    expect(r1.ok).toBe(false);
    expect(r1.error?.error.code).toBe("SURFACE_NOT_FOUND");
    expect(r2.ok).toBe(false);
    expect(r2.error?.error.code).toBe("SURFACE_NOT_FOUND");
    expect(r3.ok).toBe(false);
    expect(r3.error?.error.code).toBe("SURFACE_NOT_FOUND");
    expect(manager.getErrors()).toHaveLength(3);
  });

  it("applies ordered streaming patches incrementally including RFC 6901 null deletion", () => {
    const manager = new A2UISurfaceManager();

    // Validate every streaming fixture message strictly first
    for (const msg of streamingPatchSequence) {
      expect(A2UIAgentMessageSchema.safeParse(msg).success).toBe(true);
    }

    // Step 1: createSurface (no root component yet -> compiled spec is null)
    manager.applyMessage(streamingPatchSequence[0]!);
    const initialSurface = manager.getSurface(STREAMING_SURFACE_ID)!;
    expect(compileSurfaceToSpec(initialSurface).spec).toBeNull();
    expect(initialSurface.dataModel).toEqual({
      status: "Streaming",
      form: {
        title: "",
        draftNote: "Temporary placeholder note to be removed once finalized",
      },
    });

    // Steps 2..6: incremental component updates + dataModel patches + null deletion
    for (const msg of streamingPatchSequence.slice(1)) {
      const res = manager.applyMessage(msg);
      expect(res.ok).toBe(true);
    }

    const finalSurface = manager.getSurface(STREAMING_SURFACE_ID)!;
    expect(finalSurface.dataModel).toEqual({
      status: "Ready",
      form: {
        title: "Incremental Patch Verification",
      },
    });
    expect(Object.hasOwn(finalSurface.dataModel["form"] as object, "draftNote")).toBe(
      false,
    );

    const compiled = compileSurfaceToSpec(finalSurface);
    expect(compiled.spec?.root).toBe("root");
    expect(Object.keys(compiled.spec?.elements ?? {})).toEqual(
      expect.arrayContaining([
        "root",
        "stream-badge",
        "stream-hint",
        "stream-title-input",
        "stream-submit-btn",
      ]),
    );
  });

  it("deletes active surface cleanly and notifies StateStore subscribers", () => {
    const manager = new A2UISurfaceManager();
    manager.applyMessage(fullRequirementFormCreateSurface);

    const store = manager.getStateStore(REQUIREMENT_FORM_SURFACE_ID);
    const listener = vi.fn();
    store.subscribe(listener);

    const del = manager.applyMessage({
      version: "1.0",
      deleteSurface: { surfaceId: REQUIREMENT_FORM_SURFACE_ID },
    });

    expect(del.ok).toBe(true);
    expect(manager.hasSurface(REQUIREMENT_FORM_SURFACE_ID)).toBe(false);
    expect(listener).toHaveBeenCalledTimes(1);
    // Snapshot falls back to stable empty object after deletion
    expect(store.getSnapshot()).toEqual({});
    expect(store.getSnapshot()).toBe(store.getSnapshot());
  });
});

describe("compileSurfaceToSpec Contracts", () => {
  it("compiles flat A2UI components into @json-render/core Spec with $bindState vs $state and action bindings", () => {
    const manager = new A2UISurfaceManager();
    manager.applyMessage(fullRequirementFormCreateSurface);
    const surface = manager.getSurface(REQUIREMENT_FORM_SURFACE_ID)!;

    const allowed = new Set(["Card", "Badge", "Text", "TextInput", "Button"]);
    const { spec, diagnostics, unknownComponents } = compileSurfaceToSpec(surface, {
      allowedComponents: allowed,
    });

    expect(diagnostics).toHaveLength(0);
    expect(unknownComponents).toHaveLength(0);
    expect(spec).not.toBeNull();
    expect(spec?.root).toBe("root");
    expect(spec?.state).toBe(surface.dataModel);

    // One-way data binding on Badge -> $state
    expect(spec?.elements["status-badge"]?.props).toEqual({
      label: { $state: "/meta/status" },
      tone: "info",
    });

    // Two-way data binding on TextInput.value -> $bindState
    expect(spec?.elements["title-input"]?.props).toEqual({
      label: "Requirement Title",
      placeholder: "Enter concise requirement title",
      value: { $bindState: "/form/title" },
    });

    // Baseline mixins (@accessibility etc.) stripped from component props
    expect(spec?.elements["intro-text"]?.props).toEqual({
      content:
        "Confirm the target fields below. Edits sync live to the surface dataModel.",
    });

    // Verify @json-render/core runtime actually resolves both bindings and props
    const titleEl = spec!.elements["title-input"]!;
    const bindings = resolveBindings(titleEl.props, { stateModel: surface.dataModel });
    const resolvedProps = resolveElementProps(titleEl.props, {
      stateModel: surface.dataModel,
    });
    expect(bindings).toEqual({ value: "/form/title" });
    expect(resolvedProps["value"]).toBe("A2UI v1.0 Protocol Adapter");

    // Action binding mapped to on.press with A2UI metadata + converted context
    expect(spec?.elements["submit-button"]?.on).toEqual({
      press: {
        action: "submit_requirement",
        params: {
          surfaceId: REQUIREMENT_FORM_SURFACE_ID,
          formPath: "/form",
          priority: { $state: "/meta/priority" },
          requirement: {
            title: { $state: "/form/title" },
            owner: { $state: "/form/owner" },
            summary: { $state: "/form/summary" },
            targetRelease: { $state: "/form/targetRelease" },
          },
          confirmed: true,
          __a2uiSourceComponentId: "submit-button",
          __a2uiSurfaceId: REQUIREMENT_FORM_SURFACE_ID,
        },
      },
    });
  });

  it("maps dynamic template children to repeat + $item/$bindItem and preserves global $state inside templates", () => {
    const manager = new A2UISurfaceManager();
    const templateMsg: A2UIAgentMessage = {
      version: "1.0",
      createSurface: {
        surfaceId: "tasks-surface",
        dataModel: {
          currency: "USD",
          tasks: [
            { title: "Write Pointer Tests", done: false },
            { title: "Wire Adapter", done: true },
          ],
        },
        components: [
          {
            id: "root",
            component: "List",
            children: { componentId: "task-row", path: "/tasks" },
          },
          {
            id: "task-row",
            component: "Card",
            children: ["task-title-input", "task-currency-badge"],
          },
          {
            id: "task-title-input",
            component: "TextInput",
            value: { "@path": "title" },
          },
          {
            id: "task-currency-badge",
            component: "Badge",
            label: { "@path": "/currency" },
            tag: { "@path": "title" },
          },
        ],
      },
    };

    manager.applyMessage(templateMsg);
    const surface = manager.getSurface("tasks-surface")!;
    const { spec } = compileSurfaceToSpec(surface);

    expect(spec?.elements["root"]?.children).toEqual(["task-row"]);
    expect(spec?.elements["root"]?.repeat).toEqual({ statePath: "/tasks" });

    // Relative path inside template: TextInput.value -> $bindItem
    expect(spec?.elements["task-title-input"]?.props).toEqual({
      value: { $bindItem: "title" },
    });

    // Absolute path inside template -> $state; relative non-two-way -> $item
    expect(spec?.elements["task-currency-badge"]?.props).toEqual({
      label: { $state: "/currency" },
      tag: { $item: "title" },
    });

    // Verify @json-render/core runtime resolves $bindItem and $item seamlessly
    const itemCtx = {
      stateModel: surface.dataModel,
      repeatItem: (surface.dataModel["tasks"] as unknown[])[0],
      repeatBasePath: "/tasks/0",
      repeatIndex: 0,
    };
    const inputEl = spec!.elements["task-title-input"]!;
    expect(resolveBindings(inputEl.props, itemCtx)).toEqual({
      value: "/tasks/0/title",
    });
    expect(resolveElementProps(inputEl.props, itemCtx)).toEqual({
      value: "Write Pointer Tests",
    });
    expect(
      resolveElementProps(spec!.elements["task-currency-badge"]!.props, itemCtx),
    ).toEqual({
      label: "USD",
      tag: "Write Pointer Tests",
    });
  });

  it("emits VALIDATION_FAILED diagnostic for unknown components while preserving them in Spec for safe fallback rendering", () => {
    const manager = new A2UISurfaceManager();
    manager.applyMessage(unknownComponentSurfaceMessage);
    const surface = manager.getSurface("surface-with-unknown-component")!;

    const allowed = new Set(["Card", "Text", "Button"]);
    const { spec, diagnostics, unknownComponents } = compileSurfaceToSpec(surface, {
      allowedComponents: allowed,
    });

    expect(spec).not.toBeNull();
    expect(unknownComponents).toEqual([
      { id: "velocity-sparkline", component: "SparklineChart" },
    ]);
    expect(diagnostics).toHaveLength(1);
    expect(diagnostics[0]).toEqual({
      version: "1.0",
      error: {
        code: "VALIDATION_FAILED",
        surfaceId: "surface-with-unknown-component",
        path: "/components/velocity-sparkline/component",
        message: expect.stringContaining("SparklineChart"),
      },
    });
    expect(A2UIErrorMessageSchema.safeParse(diagnostics[0]).success).toBe(true);

    // Element MUST remain in Spec so <Renderer fallback={...} /> renders safely without white-screening
    expect(spec?.elements["velocity-sparkline"]).toEqual({
      type: "SparklineChart",
      props: {
        series: { $state: "/metrics/velocity" },
        strokeColor: "#0ea5e9",
      },
    });
    expect(spec?.elements["root"]?.children).toContain("velocity-sparkline");
  });
});

describe("Bidirectional StateStore & React StateProvider Contracts", () => {
  it("synchronizes both directions (agent updateDataModel <-> UI StateStore) and exports A2UISurfaceStore alias", () => {
    expect(A2UISurfaceStore).toBe(A2UISurfaceStateStore);

    const manager = new A2UISurfaceManager();
    manager.applyMessage(fullRequirementFormCreateSurface);
    const store = manager.getStateStore(REQUIREMENT_FORM_SURFACE_ID);

    const listener = vi.fn();
    const unsub = store.subscribe(listener);

    // Initial read
    expect(store.get("/form/title")).toBe("A2UI v1.0 Protocol Adapter");

    // Direction 1: UI write via store.set -> mutates surface.dataModel & notifies
    store.set("/form/title", "Edited by User");
    expect(manager.getSurface(REQUIREMENT_FORM_SURFACE_ID)?.dataModel).toMatchObject({
      form: { title: "Edited by User" },
    });
    expect(listener).toHaveBeenCalledTimes(1);

    // No-op write with identical value must NOT notify or allocate new snapshot
    const snapshotBefore = store.getSnapshot();
    store.set("/form/title", "Edited by User");
    expect(store.getSnapshot()).toBe(snapshotBefore);
    expect(listener).toHaveBeenCalledTimes(1);

    // Batched store.update triggers exactly ONE notification
    store.update({
      "/form/owner": "Design Systems",
      "/form/targetRelease": "2027-Q1",
    });
    expect(listener).toHaveBeenCalledTimes(2);
    expect(store.get("/form/owner")).toBe("Design Systems");
    expect(store.get("/form/targetRelease")).toBe("2027-Q1");

    // Direction 2: Agent updateDataModel -> updates store snapshot & notifies
    manager.applyMessage({
      version: "1.0",
      updateDataModel: {
        surfaceId: REQUIREMENT_FORM_SURFACE_ID,
        path: "/meta/status",
        value: "Approved",
      },
    });
    expect(store.get("/meta/status")).toBe("Approved");
    expect(listener).toHaveBeenCalledTimes(3);

    unsub();
    store.set("/form/title", "After Unsub");
    expect(listener).toHaveBeenCalledTimes(3);
  });

  it("integrates seamlessly with @json-render/react StateProvider in controlled mode", () => {
    const manager = new A2UISurfaceManager();
    manager.applyMessage(fullRequirementFormCreateSurface);
    const store = manager.getStateStore(REQUIREMENT_FORM_SURFACE_ID);

    let setFromUi: ((path: string, value: unknown) => void) | undefined;

    function Probe() {
      const title = useStateValue<string>("/form/title");
      const status = useStateValue<string>("/meta/status");
      const ctx = useStateStore();
      setFromUi = ctx.set;
      return React.createElement(
        "div",
        null,
        React.createElement("span", { "data-testid": "title" }, title ?? ""),
        React.createElement("span", { "data-testid": "status" }, status ?? ""),
      );
    }

    render(
      React.createElement(StateProvider, {
        store,
        children: React.createElement(Probe),
      }),
    );

    expect(screen.getByTestId("title")).toHaveTextContent("A2UI v1.0 Protocol Adapter");
    expect(screen.getByTestId("status")).toHaveTextContent("Pending Confirmation");

    // UI -> Manager
    act(() => {
      setFromUi?.("/form/title", "Updated in React");
    });
    expect(screen.getByTestId("title")).toHaveTextContent("Updated in React");
    expect(store.get("/form/title")).toBe("Updated in React");

    // Agent -> Manager -> React
    act(() => {
      manager.applyMessage({
        version: "1.0",
        updateDataModel: {
          surfaceId: REQUIREMENT_FORM_SURFACE_ID,
          path: "/meta/status",
          value: "Locked",
        },
      });
    });
    expect(screen.getByTestId("status")).toHaveTextContent("Locked");
  });
});

describe("buildActionEnvelope & Conditional sendDataModel Contracts", () => {
  it("resolves deeply nested action context and userMessage from live edited dataModel and includes dataModelEnvelope when sendDataModel === true", () => {
    const manager = new A2UISurfaceManager();
    manager.applyMessage(fullRequirementFormCreateSurface);

    // Simulate user editing the form via StateStore before clicking submit
    const store = manager.getStateStore(REQUIREMENT_FORM_SURFACE_ID);
    store.set("/form/title", "Strict A2UI v1.0 Shipped");
    store.set("/form/owner", "UI-Atom Team");

    const fixedNow = new Date("2026-12-03T10:30:00.000Z");
    const surface = manager.getSurface(REQUIREMENT_FORM_SURFACE_ID)!;
    const envelope = buildActionEnvelope(
      surface,
      "submit-button",
      undefined,
      fixedNow,
    );

    // Strictly conforms to A2UIActionMessageSchema
    expect(() => A2UIActionMessageSchema.parse(envelope.actionMessage)).not.toThrow();
    expect(envelope.actionMessage).toEqual({
      version: "1.0",
      action: {
        name: "submit_requirement",
        userMessage: "Strict A2UI v1.0 Shipped",
        surfaceId: REQUIREMENT_FORM_SURFACE_ID,
        sourceComponentId: "submit-button",
        timestamp: "2026-12-03T10:30:00.000Z",
        context: {
          surfaceId: REQUIREMENT_FORM_SURFACE_ID,
          formPath: "/form",
          priority: "P1",
          requirement: {
            title: "Strict A2UI v1.0 Shipped",
            owner: "UI-Atom Team",
            summary:
              "Provide strict v1.0 schema validation and bidirectional StateStore sync.",
            targetRelease: "2026-Q4",
          },
          confirmed: true,
        },
      },
    });

    // sendDataModel is true -> dataModelEnvelope MUST be present and strictly valid
    expect(envelope.dataModelEnvelope).toBeDefined();
    expect(() =>
      A2UIRendererDataModelSchema.parse(envelope.dataModelEnvelope),
    ).not.toThrow();
    expect(envelope.dataModelEnvelope).toEqual({
      version: "1.0",
      surfaces: {
        [REQUIREMENT_FORM_SURFACE_ID]: surface.dataModel,
      },
    });
    // Envelope dataModel must be an isolated snapshot, not a live mutable alias
    expect(envelope.dataModelEnvelope?.surfaces[REQUIREMENT_FORM_SURFACE_ID]).not.toBe(
      surface.dataModel,
    );
  });

  it("omits dataModelEnvelope when surface.sendDataModel is false or unspecified", () => {
    const manager = new A2UISurfaceManager();
    manager.applyMessage({
      version: "1.0",
      createSurface: {
        surfaceId: "quiet-surface",
        sendDataModel: false,
        dataModel: { secret: "do-not-attach" },
        components: [
          {
            id: "root",
            component: "Button",
            label: "Ping",
            action: {
              event: {
                name: "ping",
                context: { explicitOnly: "yes" },
              },
            },
          },
        ],
      },
    });

    const envelope = manager.buildActionEnvelope(
      "quiet-surface",
      "root",
      undefined,
      "2026-12-03T11:00:00.000Z",
    );

    expect(A2UIActionMessageSchema.safeParse(envelope.actionMessage).success).toBe(true);
    expect(envelope.actionMessage.action.context).toEqual({ explicitOnly: "yes" });
    expect("dataModelEnvelope" in envelope).toBe(false);
    expect(envelope.dataModelEnvelope).toBeUndefined();
  });

  it("supports single child mapping, root null reset, stale action cleanup, and actionOverride with itemScope", () => {
    const manager = new A2UISurfaceManager();
    manager.applyMessage({
      version: "1.0",
      createSurface: {
        surfaceId: "edge-surface",
        dataModel: { globalTag: "v1", keep: "yes" },
        components: [
          {
            id: "root",
            component: "Card",
            child: "action-btn",
          },
          {
            id: "action-btn",
            component: "Button",
            label: "Old Action",
            action: {
              event: { name: "old_event" },
            },
          },
        ],
      },
    });

    const initialSurface = manager.getSurface("edge-surface")!;
    expect(compileSurfaceToSpec(initialSurface).spec?.elements["root"]?.children).toEqual(
      ["action-btn"],
    );
    expect(initialSurface.actions.has("action-btn")).toBe(true);

    // Replacing action-btn without action must clear stale action metadata
    manager.applyMessage({
      version: "1.0",
      updateComponents: {
        surfaceId: "edge-surface",
        components: [
          {
            id: "action-btn",
            component: "Button",
            label: "Disabled Button",
          },
        ],
      },
    });
    expect(manager.getSurface("edge-surface")?.actions.has("action-btn")).toBe(false);

    // actionOverride with itemScope resolves both relative and absolute bindings
    const overrideEnvelope = manager.buildActionEnvelope(
      "edge-surface",
      "action-btn",
      {
        name: "select_row",
        userMessage: { "@path": "rowName" },
        context: {
          rowId: { "@path": "id" },
          globalTag: { "@path": "/globalTag" },
        },
        itemScope: { id: "row-7", rowName: "Row Seven" },
      },
      "2026-12-03T12:00:00.000Z",
    );
    expect(overrideEnvelope.actionMessage.action).toMatchObject({
      name: "select_row",
      userMessage: "Row Seven",
      context: { rowId: "row-7", globalTag: "v1" },
    });

    // updateDataModel with omitted path & value: null resets root dataModel to {} and notifies store
    const store = manager.getStateStore("edge-surface");
    const onDataChange = vi.fn();
    store.subscribe(onDataChange);
    manager.applyMessage({
      version: "1.0",
      updateDataModel: {
        surfaceId: "edge-surface",
        value: null,
      },
    });
    expect(store.getSnapshot()).toEqual({});
    expect(onDataChange).toHaveBeenCalledTimes(1);
  });
});
