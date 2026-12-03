import { z } from "zod";

/**
 * Strict A2UI v1.0 protocol schemas (`a2ui-project/a2ui` specification/v1_0).
 *
 * Enforces:
 * - `"version": "1.0"` on every envelope
 * - Exactly one operation key per message (`z.strictObject` per union branch)
 * - Strict rejection of legacy v0.8 keys (`surfaceUpdate`, `userAction`, etc.)
 * - Reserved component name `"Surface"` rejection
 * - Required `value` (including explicit `null` for deletion) in `updateDataModel`
 * - Strict XOR constraints on function responses and generic errors
 */

export const A2UI_PROTOCOL_VERSION = "1.0" as const;

export const A2UIVersionSchema = z.literal(A2UI_PROTOCOL_VERSION);

/**
 * Any defined JSON-compatible value (including `null`, excluding `undefined`).
 */
export type A2UIDefinedValue = NonNullable<unknown> | null;

export const A2UIDefinedValueSchema = z.custom<A2UIDefinedValue>(
  (val) => val !== undefined,
  {
    message: "Value is required (use explicit null to delete)",
  },
);

export const A2UIMetadataSchema = z.strictObject({
  extensions: z.record(z.string(), z.unknown()).optional(),
});

export type A2UIMetadata = z.infer<typeof A2UIMetadataSchema>;

export const A2UIDataBindingSchema = z.strictObject({
  "@path": z.string(),
});

export const A2UIFunctionCallSchema = z.strictObject({
  "@call": z.string().min(1),
  catalogId: z.string().min(1).optional(),
  args: z.record(z.string(), z.unknown()).optional(),
});

export const A2UICatalogFunctionCallSchema = z.strictObject({
  "@call": z.string().min(1),
  catalogId: z.string().min(1),
  args: z.record(z.string(), z.unknown()).optional(),
});

export type A2UICatalogFunctionCall = z.infer<typeof A2UICatalogFunctionCallSchema>;

export const A2UIDynamicStringSchema = z.union([
  z.string(),
  A2UIDataBindingSchema,
  A2UIFunctionCallSchema,
]);

export type A2UIDynamicString = z.infer<typeof A2UIDynamicStringSchema>;

export const A2UIDynamicNumberSchema = z.union([
  z.number(),
  A2UIDataBindingSchema,
  A2UIFunctionCallSchema,
]);

export type A2UIDynamicNumber = z.infer<typeof A2UIDynamicNumberSchema>;

export const A2UIDynamicBooleanSchema = z.union([
  z.boolean(),
  A2UIDataBindingSchema,
  A2UIFunctionCallSchema,
]);

export type A2UIDynamicBoolean = z.infer<typeof A2UIDynamicBooleanSchema>;

export const A2UIDynamicValueSchema = z.unknown();

export const A2UIChildListTemplateSchema = z.strictObject({
  componentId: z.string().min(1),
  path: z.string().min(1),
});

export type A2UIChildListTemplate = z.infer<typeof A2UIChildListTemplateSchema>;

export const A2UIChildrenSchema = z.union([
  z.array(z.string().min(1)),
  A2UIChildListTemplateSchema,
]);

export type A2UIChildren = z.infer<typeof A2UIChildrenSchema>;

export const A2UIEventActionPayloadSchema = z.strictObject({
  name: z.string().min(1),
  userMessage: A2UIDynamicStringSchema.optional(),
  context: z.record(z.string(), z.unknown()).optional(),
});

export type A2UIEventActionPayload = z.infer<typeof A2UIEventActionPayloadSchema>;

export const A2UIEventActionSchema = z.strictObject({
  event: A2UIEventActionPayloadSchema,
});

export type A2UIEventAction = z.infer<typeof A2UIEventActionSchema>;

export const A2UIFunctionCallActionSchema = z.strictObject({
  functionCall: A2UIFunctionCallSchema,
});

export type A2UIFunctionCallAction = z.infer<typeof A2UIFunctionCallActionSchema>;

export const A2UIActionSchema = z.union([
  A2UIEventActionSchema,
  A2UIFunctionCallActionSchema,
]);

export type A2UIAction = z.infer<typeof A2UIActionSchema>;

export const A2UIAccessibilitySchema = z.looseObject({
  label: A2UIDynamicStringSchema.optional(),
  description: A2UIDynamicStringSchema.optional(),
});

export type A2UIAccessibility = z.infer<typeof A2UIAccessibilitySchema>;

export const A2UICheckRuleSchema = z.strictObject({
  condition: A2UIDynamicBooleanSchema,
  message: A2UIDynamicStringSchema,
});

export type A2UICheckRule = z.infer<typeof A2UICheckRuleSchema>;

export const A2UIComponentSchema = z.looseObject({
  id: z.string().min(1),
  component: z
    .string()
    .min(1)
    .refine((name) => name !== "Surface", {
      message: 'Component type "Surface" is reserved and not allowed in A2UI v1.0',
    }),
  "@catalogId": z.string().min(1).optional(),
  "@accessibility": A2UIAccessibilitySchema.optional(),
  "@metadata": z.record(z.string(), z.unknown()).optional(),
  "@checks": z.array(A2UICheckRuleSchema).optional(),
  child: z.string().min(1).optional(),
  children: A2UIChildrenSchema.optional(),
  action: A2UIActionSchema.optional(),
});

export type A2UIComponent = z.infer<typeof A2UIComponentSchema>;

// ---------------------------------------------------------------------------
// Shared Function Call / Function Response Payloads
// ---------------------------------------------------------------------------

export const A2UIFunctionErrorSchema = z.strictObject({
  code: z.string().min(1),
  message: z.string().min(1),
});

export type A2UIFunctionError = z.infer<typeof A2UIFunctionErrorSchema>;

export const A2UIFunctionResponsePayloadSchema = z
  .strictObject({
    functionCallId: z.string().min(1),
    value: z.unknown().optional(),
    error: A2UIFunctionErrorSchema.optional(),
  })
  .superRefine((data, ctx) => {
    const hasValue = Object.hasOwn(data, "value") && data.value !== undefined;
    const hasError = data.error !== undefined;
    if (hasValue === hasError) {
      ctx.addIssue({
        code: "custom",
        message:
          'Function response must contain exactly one of "value" or "error" (XOR)',
      });
    }
  });

export type A2UIFunctionResponsePayload = z.infer<
  typeof A2UIFunctionResponsePayloadSchema
>;

// ---------------------------------------------------------------------------
// Agent -> Renderer Messages (`agent_to_renderer.json`)
// ---------------------------------------------------------------------------

export const A2UICreateSurfacePayloadSchema = z.strictObject({
  surfaceId: z.string().min(1),
  catalogId: z.string().min(1).optional(),
  sendDataModel: z.boolean().optional(),
  components: z.array(A2UIComponentSchema).optional(),
  dataModel: z.record(z.string(), z.unknown()).optional(),
  metadata: A2UIMetadataSchema.optional(),
});

export type A2UICreateSurfacePayload = z.infer<typeof A2UICreateSurfacePayloadSchema>;

export const A2UICreateSurfaceMessageSchema = z.strictObject({
  version: A2UIVersionSchema,
  createSurface: A2UICreateSurfacePayloadSchema,
});

export type A2UICreateSurfaceMessage = z.infer<typeof A2UICreateSurfaceMessageSchema>;

export const A2UIUpdateComponentsPayloadSchema = z.strictObject({
  surfaceId: z.string().min(1),
  components: z.array(A2UIComponentSchema).min(1),
});

export type A2UIUpdateComponentsPayload = z.infer<
  typeof A2UIUpdateComponentsPayloadSchema
>;

export const A2UIUpdateComponentsMessageSchema = z.strictObject({
  version: A2UIVersionSchema,
  updateComponents: A2UIUpdateComponentsPayloadSchema,
});

export type A2UIUpdateComponentsMessage = z.infer<
  typeof A2UIUpdateComponentsMessageSchema
>;

export const A2UIUpdateDataModelPayloadSchema = z
  .strictObject({
    surfaceId: z.string().min(1),
    path: z
      .string()
      .refine((p) => p === "" || p.startsWith("/"), {
        message: 'updateDataModel.path must be "" or start with "/" (RFC 6901)',
      })
      .optional(),
    value: A2UIDefinedValueSchema,
  })
  .refine((obj) => Object.hasOwn(obj, "value") && obj.value !== undefined, {
    path: ["value"],
    message: "updateDataModel.value is required (use explicit null to delete)",
  });

export type A2UIUpdateDataModelPayload = z.infer<
  typeof A2UIUpdateDataModelPayloadSchema
>;

export const A2UIUpdateDataModelMessageSchema = z.strictObject({
  version: A2UIVersionSchema,
  updateDataModel: A2UIUpdateDataModelPayloadSchema,
});

export type A2UIUpdateDataModelMessage = z.infer<
  typeof A2UIUpdateDataModelMessageSchema
>;

export const A2UIDeleteSurfacePayloadSchema = z.strictObject({
  surfaceId: z.string().min(1),
});

export type A2UIDeleteSurfacePayload = z.infer<typeof A2UIDeleteSurfacePayloadSchema>;

export const A2UIDeleteSurfaceMessageSchema = z.strictObject({
  version: A2UIVersionSchema,
  deleteSurface: A2UIDeleteSurfacePayloadSchema,
});

export type A2UIDeleteSurfaceMessage = z.infer<typeof A2UIDeleteSurfaceMessageSchema>;

export const A2UICallRendererFunctionPayloadSchema = z.strictObject({
  surfaceId: z.string().min(1).optional(),
  functionCallId: z.string().min(1),
  callFunction: A2UICatalogFunctionCallSchema,
});

export type A2UICallRendererFunctionPayload = z.infer<
  typeof A2UICallRendererFunctionPayloadSchema
>;

export const A2UICallRendererFunctionMessageSchema = z.strictObject({
  version: A2UIVersionSchema,
  callRendererFunction: A2UICallRendererFunctionPayloadSchema,
});

export type A2UICallRendererFunctionMessage = z.infer<
  typeof A2UICallRendererFunctionMessageSchema
>;

export const A2UIAgentFunctionResponseMessageSchema = z.strictObject({
  version: A2UIVersionSchema,
  agentFunctionResponse: A2UIFunctionResponsePayloadSchema,
});

export type A2UIAgentFunctionResponseMessage = z.infer<
  typeof A2UIAgentFunctionResponseMessageSchema
>;

export const A2UIAgentMessageSchema = z.union([
  A2UICreateSurfaceMessageSchema,
  A2UIUpdateComponentsMessageSchema,
  A2UIUpdateDataModelMessageSchema,
  A2UIDeleteSurfaceMessageSchema,
  A2UICallRendererFunctionMessageSchema,
  A2UIAgentFunctionResponseMessageSchema,
]);

export type A2UIAgentMessage = z.infer<typeof A2UIAgentMessageSchema>;

// ---------------------------------------------------------------------------
// Renderer -> Agent Messages (`renderer_to_agent.json`)
// ---------------------------------------------------------------------------

export const A2UIActionPayloadSchema = z.strictObject({
  name: z.string().min(1),
  userMessage: z.string().optional(),
  surfaceId: z.string().min(1),
  sourceComponentId: z.string().min(1),
  timestamp: z.iso.datetime({ offset: true }),
  context: z.record(z.string(), z.unknown()),
  metadata: A2UIMetadataSchema.optional(),
});

export type A2UIActionPayload = z.infer<typeof A2UIActionPayloadSchema>;

export const A2UIActionMessageSchema = z.strictObject({
  version: A2UIVersionSchema,
  action: A2UIActionPayloadSchema,
});

export type A2UIActionMessage = z.infer<typeof A2UIActionMessageSchema>;

export const A2UI_VALIDATION_ERROR_CODES = [
  "VALIDATION_FAILED",
  "UNALLOWED_PARENT",
  "UNALLOWED_CHILD",
] as const;

const VALIDATION_ERROR_CODE_SET = new Set<string>(A2UI_VALIDATION_ERROR_CODES);

export const A2UIValidationErrorCodeSchema = z.enum(A2UI_VALIDATION_ERROR_CODES);

export type A2UIValidationErrorCode = z.infer<typeof A2UIValidationErrorCodeSchema>;

export const A2UIValidationErrorPayloadSchema = z.strictObject({
  code: A2UIValidationErrorCodeSchema,
  surfaceId: z.string().min(1),
  path: z.string().min(1),
  message: z.string().min(1),
});

export type A2UIValidationErrorPayload = z.infer<
  typeof A2UIValidationErrorPayloadSchema
>;

export const A2UIGenericErrorPayloadSchema = z
  .strictObject({
    code: z
      .string()
      .min(1)
      .refine((code) => !VALIDATION_ERROR_CODE_SET.has(code), {
        message:
          "Validation error codes (VALIDATION_FAILED, UNALLOWED_PARENT, UNALLOWED_CHILD) require surfaceId and path",
      }),
    message: z.string().min(1),
    surfaceId: z.string().min(1).optional(),
    functionCallId: z.string().min(1).optional(),
  })
  .superRefine((data, ctx) => {
    const hasSurfaceId = data.surfaceId !== undefined;
    const hasFunctionCallId = data.functionCallId !== undefined;
    if (hasSurfaceId === hasFunctionCallId) {
      ctx.addIssue({
        code: "custom",
        message:
          'Generic A2UI error must specify exactly one of "surfaceId" or "functionCallId" (XOR)',
      });
    }
  });

export type A2UIGenericErrorPayload = z.infer<typeof A2UIGenericErrorPayloadSchema>;

export const A2UIErrorPayloadSchema = z.union([
  A2UIValidationErrorPayloadSchema,
  A2UIGenericErrorPayloadSchema,
]);

export type A2UIErrorPayload = z.infer<typeof A2UIErrorPayloadSchema>;

export const A2UIErrorMessageSchema = z.strictObject({
  version: A2UIVersionSchema,
  error: A2UIErrorPayloadSchema,
});

export type A2UIErrorMessage = z.infer<typeof A2UIErrorMessageSchema>;

export const A2UICallAgentFunctionPayloadSchema = z.strictObject({
  surfaceId: z.string().min(1).optional(),
  functionCallId: z.string().min(1),
  callFunction: A2UICatalogFunctionCallSchema,
});

export type A2UICallAgentFunctionPayload = z.infer<
  typeof A2UICallAgentFunctionPayloadSchema
>;

export const A2UICallAgentFunctionMessageSchema = z.strictObject({
  version: A2UIVersionSchema,
  callAgentFunction: A2UICallAgentFunctionPayloadSchema,
});

export type A2UICallAgentFunctionMessage = z.infer<
  typeof A2UICallAgentFunctionMessageSchema
>;

export const A2UIRendererFunctionResponseMessageSchema = z.strictObject({
  version: A2UIVersionSchema,
  rendererFunctionResponse: A2UIFunctionResponsePayloadSchema,
});

export type A2UIRendererFunctionResponseMessage = z.infer<
  typeof A2UIRendererFunctionResponseMessageSchema
>;

export const A2UIRendererMessageSchema = z.union([
  A2UIActionMessageSchema,
  A2UIErrorMessageSchema,
  A2UICallAgentFunctionMessageSchema,
  A2UIRendererFunctionResponseMessageSchema,
]);

export type A2UIRendererMessage = z.infer<typeof A2UIRendererMessageSchema>;

// ---------------------------------------------------------------------------
// Renderer Data Model Envelope (`renderer_data_model.json`)
// ---------------------------------------------------------------------------

export const A2UIRendererDataModelSchema = z.strictObject({
  version: A2UIVersionSchema,
  surfaces: z.record(z.string().min(1), z.record(z.string(), z.unknown())),
});

export type A2UIRendererDataModel = z.infer<typeof A2UIRendererDataModelSchema>;

// ---------------------------------------------------------------------------
// Strict Parsing Helpers
// ---------------------------------------------------------------------------

export function parseA2UIAgentMessage(input: unknown): A2UIAgentMessage {
  return A2UIAgentMessageSchema.parse(input);
}

export function safeParseA2UIAgentMessage(input: unknown) {
  return A2UIAgentMessageSchema.safeParse(input);
}

export function parseA2UIRendererMessage(input: unknown): A2UIRendererMessage {
  return A2UIRendererMessageSchema.parse(input);
}

export function safeParseA2UIRendererMessage(input: unknown) {
  return A2UIRendererMessageSchema.safeParse(input);
}

export interface A2UIJsonlLineError {
  line: number;
  raw: string;
  message: string;
  cause?: unknown;
}

export interface ParseA2UIJsonlResult {
  messages: A2UIAgentMessage[];
  errors: A2UIJsonlLineError[];
}

/**
 * Parse newline-delimited JSON (JSONL) A2UI v1.0 Agent -> Renderer stream.
 * Blank lines are ignored; malformed JSON or non-v1.0 messages are collected
 * in `errors` with 1-based line numbers without aborting valid lines.
 */
export function parseA2UIJsonl(text: string): ParseA2UIJsonlResult {
  const messages: A2UIAgentMessage[] = [];
  const errors: A2UIJsonlLineError[] = [];
  const lines = text.split(/\r?\n/);

  for (let i = 0; i < lines.length; i++) {
    const rawLine = lines[i];
    if (rawLine === undefined) {
      continue;
    }
    const trimmed = rawLine.trim();
    if (trimmed.length === 0) {
      continue;
    }

    let parsedJson: unknown;
    try {
      parsedJson = JSON.parse(trimmed);
    } catch (err) {
      errors.push({
        line: i + 1,
        raw: trimmed,
        message: err instanceof Error ? err.message : "Invalid JSON",
        cause: err,
      });
      continue;
    }

    const result = A2UIAgentMessageSchema.safeParse(parsedJson);
    if (result.success) {
      messages.push(result.data);
    } else {
      errors.push({
        line: i + 1,
        raw: trimmed,
        message: result.error.issues
          .map((issue) => `${issue.path.join(".") || "<root>"}: ${issue.message}`)
          .join("; "),
        cause: result.error,
      });
    }
  }

  return { messages, errors };
}
