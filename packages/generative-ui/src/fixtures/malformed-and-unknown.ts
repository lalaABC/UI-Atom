import type { A2UIAgentMessage, A2UICreateSurfaceMessage } from "../a2ui/schema";

/**
 * Valid A2UI v1.0 surface containing an unregistered component (`SparklineChart`)
 * alongside standard allowed components (`Card`, `Text`, `Button`).
 *
 * Used to verify safe fallback rendering + `VALIDATION_FAILED` diagnostic emission.
 */
export const unknownComponentSurfaceMessage: A2UICreateSurfaceMessage = {
  version: "1.0",
  createSurface: {
    surfaceId: "surface-with-unknown-component",
    catalogId: "ui-atom.generative-ui.v1",
    dataModel: {
      metrics: {
        velocity: [12, 19, 15, 24],
      },
    },
    components: [
      {
        id: "root",
        component: "Card",
        title: "Sprint Health",
        children: ["summary-text", "velocity-sparkline", "ack-button"],
      },
      {
        id: "summary-text",
        component: "Text",
        content: "Velocity trend over the last 4 sprints.",
      },
      {
        id: "velocity-sparkline",
        component: "SparklineChart",
        series: { "@path": "/metrics/velocity" },
        strokeColor: "#0ea5e9",
      },
      {
        id: "ack-button",
        component: "Button",
        label: "Acknowledge",
        action: {
          event: {
            name: "acknowledge_sprint_health",
          },
        },
      },
    ],
  },
};

/**
 * Legacy A2UI v0.8 `surfaceUpdate` payload — MUST be rejected by strict v1.0 parser.
 */
export const legacyV08SurfaceUpdatePayload: Record<string, unknown> = {
  surfaceUpdate: {
    surfaceId: "legacy-surface",
    components: [
      {
        id: "root",
        component: {
          Text: {
            text: { literalString: "Hello from v0.8" },
          },
        },
      },
    ],
  },
};

/**
 * Legacy A2UI v0.8 `userAction` payload — MUST be rejected by strict v1.0 parser.
 */
export const legacyV08UserActionPayload: Record<string, unknown> = {
  userAction: {
    name: "submit",
    surfaceId: "legacy-surface",
    sourceComponentId: "submit-btn",
    timestamp: "2026-12-03T12:00:00.000Z",
    context: {},
  },
};

/**
 * Component attempting reserved component name `"Surface"` — MUST be rejected by v1.0 schema.
 */
export const reservedSurfaceComponentPayload: Record<string, unknown> = {
  version: "1.0",
  createSurface: {
    surfaceId: "reserved-component-surface",
    components: [
      {
        id: "root",
        component: "Surface",
        title: "Illegal component type",
      },
    ],
  },
};

/**
 * Invalid `updateDataModel` missing required `value` field — MUST be rejected by v1.0 schema.
 */
export const missingValueUpdateDataModelPayload: Record<string, unknown> = {
  version: "1.0",
  updateDataModel: {
    surfaceId: "any-surface",
    path: "/form/title",
  },
};

/**
 * Invalid multi-operation Agent message (violates "exactly one top-level operation key").
 */
export const multiOperationAgentPayload: Record<string, unknown> = {
  version: "1.0",
  createSurface: {
    surfaceId: "multi-op",
  },
  deleteSurface: {
    surfaceId: "multi-op",
  },
};

/**
 * Valid v1.0 sequence with duplicate `createSurface` for the same `surfaceId`.
 * The second message MUST emit `SURFACE_ALREADY_EXISTS` and refuse overwrite.
 */
export const duplicateCreateSurfaceSequence: readonly A2UIAgentMessage[] = [
  {
    version: "1.0",
    createSurface: {
      surfaceId: "dup-surface",
      dataModel: { preserved: true },
      components: [{ id: "root", component: "Card", title: "Original" }],
    },
  },
  {
    version: "1.0",
    createSurface: {
      surfaceId: "dup-surface",
      dataModel: { preserved: false },
      components: [{ id: "root", component: "Card", title: "Overwrite Attempt" }],
    },
  },
];

/**
 * Valid v1.0 `updateDataModel` targeting a surface that has not been created.
 * MUST emit `SURFACE_NOT_FOUND`.
 */
export const updateDataModelOnMissingSurfaceMessage: A2UIAgentMessage = {
  version: "1.0",
  updateDataModel: {
    surfaceId: "non-existent-surface",
    path: "/form/title",
    value: "Orphan Update",
  },
};
