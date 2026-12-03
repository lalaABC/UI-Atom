import type { A2UIAgentMessage } from "../a2ui/schema";

export const STREAMING_SURFACE_ID = "req-streaming-card";

/**
 * Ordered A2UI v1.0 streaming message sequence:
 * 1. `createSurface` with empty components & initial seed dataModel
 * 2. Incremental `updateComponents` chunk 1 (Card shell + status Badge + Text)
 * 3. Incremental `updateComponents` chunk 2 (TextInputs + submit Button)
 * 4. Incremental `updateDataModel` patch 1 (populate title & transient draftNote)
 * 5. Incremental `updateDataModel` patch 2 (update status)
 * 6. Incremental `updateDataModel` patch 3 (`value: null` deletion of `/form/draftNote`)
 */
export const streamingPatchSequence: readonly A2UIAgentMessage[] = [
  {
    version: "1.0",
    createSurface: {
      surfaceId: STREAMING_SURFACE_ID,
      catalogId: "ui-atom.generative-ui.v1",
      sendDataModel: true,
      dataModel: {
        status: "Streaming",
        form: {
          title: "",
          draftNote: "Temporary placeholder note to be removed once finalized",
        },
      },
    },
  },
  {
    version: "1.0",
    updateComponents: {
      surfaceId: STREAMING_SURFACE_ID,
      components: [
        {
          id: "root",
          component: "Card",
          title: "Streaming Requirement Draft",
          children: ["stream-badge", "stream-hint"],
        },
        {
          id: "stream-badge",
          component: "Badge",
          label: { "@path": "/status" },
        },
        {
          id: "stream-hint",
          component: "Text",
          content: "Receiving incremental requirement fields...",
        },
      ],
    },
  },
  {
    version: "1.0",
    updateComponents: {
      surfaceId: STREAMING_SURFACE_ID,
      components: [
        {
          id: "root",
          component: "Card",
          title: "Streaming Requirement Draft",
          children: [
            "stream-badge",
            "stream-hint",
            "stream-title-input",
            "stream-submit-btn",
          ],
        },
        {
          id: "stream-title-input",
          component: "TextInput",
          label: "Requirement Title",
          value: { "@path": "/form/title" },
        },
        {
          id: "stream-submit-btn",
          component: "Button",
          label: "Finalize Draft",
          action: {
            event: {
              name: "submit_requirement",
              context: {
                surfaceId: STREAMING_SURFACE_ID,
                formPath: "/form",
                title: { "@path": "/form/title" },
                status: { "@path": "/status" },
              },
            },
          },
        },
      ],
    },
  },
  {
    version: "1.0",
    updateDataModel: {
      surfaceId: STREAMING_SURFACE_ID,
      path: "/form/title",
      value: "Incremental Patch Verification",
    },
  },
  {
    version: "1.0",
    updateDataModel: {
      surfaceId: STREAMING_SURFACE_ID,
      path: "/status",
      value: "Ready",
    },
  },
  {
    version: "1.0",
    updateDataModel: {
      surfaceId: STREAMING_SURFACE_ID,
      path: "/form/draftNote",
      value: null,
    },
  },
];
