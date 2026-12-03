import type { A2UIAgentMessage, A2UICreateSurfaceMessage } from "../a2ui/schema";

export const REQUIREMENT_FORM_SURFACE_ID = "req-confirmation-card";
export const REQUIREMENT_FORM_CATALOG_ID = "ui-atom.generative-ui.v1";

/**
 * Complete A2UI v1.0 golden fixture: Product Requirement Confirmation Card.
 *
 * Exercises:
 * - Inline `components` + `dataModel` + `sendDataModel: true` on `createSurface`
 * - `Card`, `Badge`, `Text`, multiple two-way bound `TextInput`s (`{"@path": "/form/..."}`)
 * - `Button` with `action.event` (`submit_requirement`) resolving nested context & `userMessage`
 */
export const fullRequirementFormCreateSurface: A2UICreateSurfaceMessage = {
  version: "1.0",
  createSurface: {
    surfaceId: REQUIREMENT_FORM_SURFACE_ID,
    catalogId: REQUIREMENT_FORM_CATALOG_ID,
    sendDataModel: true,
    metadata: {
      extensions: {
        domain: "product-management",
        scenario: "requirement-confirmation",
      },
    },
    dataModel: {
      meta: {
        status: "Pending Confirmation",
        priority: "P1",
      },
      form: {
        title: "A2UI v1.0 Protocol Adapter",
        owner: "Platform Architecture",
        summary: "Provide strict v1.0 schema validation and bidirectional StateStore sync.",
        targetRelease: "2026-Q4",
      },
    },
    components: [
      {
        id: "root",
        component: "Card",
        title: "Product Requirement Confirmation",
        description: "Review and adjust requirement details before locking scope.",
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
        content:
          "Confirm the target fields below. Edits sync live to the surface dataModel.",
        "@accessibility": {
          label: "Requirement confirmation instructions",
        },
      },
      {
        id: "title-input",
        component: "TextInput",
        label: "Requirement Title",
        placeholder: "Enter concise requirement title",
        value: { "@path": "/form/title" },
      },
      {
        id: "owner-input",
        component: "TextInput",
        label: "Owner Team",
        placeholder: "Assign responsible team",
        value: { "@path": "/form/owner" },
      },
      {
        id: "summary-input",
        component: "TextInput",
        label: "Scope Summary",
        placeholder: "Describe acceptance scope",
        value: { "@path": "/form/summary" },
      },
      {
        id: "release-input",
        component: "TextInput",
        label: "Target Release",
        placeholder: "e.g. 2026-Q4",
        value: { "@path": "/form/targetRelease" },
      },
      {
        id: "submit-button",
        component: "Button",
        label: "Confirm & Submit Requirement",
        variant: "primary",
        action: {
          event: {
            name: "submit_requirement",
            userMessage: { "@path": "/form/title" },
            context: {
              surfaceId: REQUIREMENT_FORM_SURFACE_ID,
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

export const fullRequirementFormMessages: readonly A2UIAgentMessage[] = [
  fullRequirementFormCreateSurface,
];
