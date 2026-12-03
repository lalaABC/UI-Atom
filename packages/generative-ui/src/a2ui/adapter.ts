import type {
  ActionBinding,
  DynamicValue,
  RepeatStatePath,
  Spec,
  StateModel,
  StateStore,
  UIElement,
} from "@json-render/core";
import type { z } from "zod";
import {
  deleteByPointer,
  escapePointerToken,
  getByPointer,
  hasByPointer,
  isDataBinding,
  resolveA2UIDynamicValue,
  setByPointer,
} from "./pointer";
import type { A2UIDataBinding } from "./pointer";
import {
  A2UI_PROTOCOL_VERSION,
  A2UIActionMessageSchema,
  A2UIErrorMessageSchema,
  A2UIRendererDataModelSchema,
  safeParseA2UIAgentMessage,
} from "./schema";
import type {
  A2UIAction,
  A2UIActionMessage,
  A2UIAgentMessage,
  A2UIChildListTemplate,
  A2UIComponent,
  A2UIDynamicString,
  A2UIErrorMessage,
  A2UIEventAction,
  A2UIMetadata,
  A2UIRendererDataModel,
} from "./schema";

const EMPTY_DATA_MODEL: Record<string, unknown> = Object.freeze({});

const RESERVED_COMPONENT_PROPS = new Set([
  "id",
  "component",
  "child",
  "children",
  "action",
  "@catalogId",
  "@accessibility",
  "@metadata",
  "@checks",
]);

export const DEFAULT_TWO_WAY_BIND_PROPS: Readonly<Record<string, readonly string[]>> = {
  TextInput: ["value"],
};

export interface A2UISurfaceState {
  readonly surfaceId: string;
  readonly catalogId?: string;
  readonly sendDataModel: boolean;
  readonly metadata?: A2UIMetadata;
  readonly components: ReadonlyMap<string, A2UIComponent>;
  readonly actions: ReadonlyMap<string, A2UIAction>;
  readonly dataModel: Record<string, unknown>;
}

export interface A2UISurfaceManagerOptions {
  onError?: (error: A2UIErrorMessage) => void;
}

export interface A2UIApplyResult {
  readonly ok: boolean;
  readonly surfaceId?: string;
  readonly surface?: A2UISurfaceState;
  readonly error?: A2UIErrorMessage;
}

export interface A2UIIngestResult extends A2UIApplyResult {
  readonly schemaError?: z.ZodError;
}

export interface CompileSurfaceOptions {
  /** Root component ID in the flat adjacency map (defaults to `"root"`). */
  rootId?: string;
  /** Optional catalog allowlist; components outside this set emit `VALIDATION_FAILED`. */
  allowedComponents?: ReadonlySet<string>;
  /** Component props compiled as two-way `$bindState` / `$bindItem` expressions. */
  twoWayBindProps?: Readonly<Record<string, readonly string[]>>;
}

export interface CompileSurfaceResult {
  readonly spec: Spec | null;
  readonly diagnostics: A2UIErrorMessage[];
  readonly unknownComponents: Array<{ id: string; component: string }>;
}

export type A2UIActionOverride =
  | (A2UIEventAction & {
      metadata?: A2UIMetadata;
      itemScope?: unknown;
    })
  | {
      name: string;
      userMessage?: A2UIDynamicString;
      context?: Record<string, unknown>;
      metadata?: A2UIMetadata;
      itemScope?: unknown;
    };

export interface BuildActionEnvelopeResult {
  readonly actionMessage: A2UIActionMessage;
  readonly dataModelEnvelope?: A2UIRendererDataModel;
}

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return false;
  }
  const proto = Object.getPrototypeOf(value) as unknown;
  return proto === Object.prototype || proto === null;
}

function isChildListTemplate(
  children: A2UIComponent["children"],
): children is A2UIChildListTemplate {
  return (
    children !== undefined &&
    !Array.isArray(children) &&
    typeof children === "object" &&
    "componentId" in children &&
    "path" in children
  );
}

function isEventAction(action: A2UIAction): action is A2UIEventAction {
  return "event" in action;
}

function normalizeAbsolutePath(path: string): string {
  if (path === "" || path === "/") {
    return "/";
  }
  return path.startsWith("/") ? path : `/${path}`;
}

function cloneDataModel(dataModel: Record<string, unknown>): Record<string, unknown> {
  if (typeof structuredClone === "function") {
    return structuredClone(dataModel);
  }
  return JSON.parse(JSON.stringify(dataModel)) as Record<string, unknown>;
}

/**
 * Single-surface `@json-render/core` `StateStore` backed by an `A2UISurfaceManager`.
 *
 * Keeps React `<StateProvider store={store}>` synchronized in both directions:
 * - Agent `updateDataModel` -> updates snapshot & notifies React subscribers
 * - React `useBoundProp` / `store.set` / `store.update` -> updates `surface.dataModel`
 */
export class A2UISurfaceStateStore implements StateStore {
  readonly surfaceId: string;
  private readonly manager: A2UISurfaceManager;

  constructor(manager: A2UISurfaceManager, surfaceId: string) {
    this.manager = manager;
    this.surfaceId = surfaceId;
  }

  get = (path: string): unknown => {
    return this.manager.getDataModelValue(this.surfaceId, path);
  };

  set = (path: string, value: unknown): void => {
    this.manager.setDataModelValue(this.surfaceId, path, value);
  };

  update = (updates: Record<string, unknown>): void => {
    this.manager.updateDataModelValues(this.surfaceId, updates);
  };

  getSnapshot = (): StateModel => {
    return this.manager.getDataModelSnapshot(this.surfaceId);
  };

  getServerSnapshot = (): StateModel => {
    return this.manager.getDataModelSnapshot(this.surfaceId);
  };

  subscribe = (listener: () => void): (() => void) => {
    return this.manager.subscribeSurfaceDataModel(this.surfaceId, listener);
  };
}

/** Alias for `A2UISurfaceStateStore`. */
export { A2UISurfaceStateStore as A2UISurfaceStore };

/**
 * Manages A2UI v1.0 surface lifecycle, adjacency component maps, action metadata,
 * RFC 6901 data models, and protocol error reporting.
 */
export class A2UISurfaceManager {
  private readonly surfaces = new Map<string, A2UISurfaceState>();
  private readonly errors: A2UIErrorMessage[] = [];
  private readonly errorListeners = new Set<(error: A2UIErrorMessage) => void>();
  private readonly surfaceDataListeners = new Map<string, Set<() => void>>();
  private readonly globalListeners = new Set<() => void>();
  private readonly stores = new Map<string, A2UISurfaceStateStore>();

  constructor(options?: A2UISurfaceManagerOptions) {
    if (options?.onError) {
      this.errorListeners.add(options.onError);
    }
  }

  private recordError(error: A2UIErrorMessage): A2UIErrorMessage {
    const validated = A2UIErrorMessageSchema.parse(error);
    this.errors.push(validated);
    for (const listener of this.errorListeners) {
      listener(validated);
    }
    return validated;
  }

  private notifyGlobal(): void {
    for (const listener of this.globalListeners) {
      listener();
    }
  }

  private notifySurfaceData(surfaceId: string): void {
    const listeners = this.surfaceDataListeners.get(surfaceId);
    if (listeners) {
      for (const listener of listeners) {
        listener();
      }
    }
  }

  /**
   * Strictly validate an unknown payload against A2UI v1.0 before applying it.
   */
  ingestMessage(raw: unknown): A2UIIngestResult {
    const parsed = safeParseA2UIAgentMessage(raw);
    if (!parsed.success) {
      return {
        ok: false,
        schemaError: parsed.error,
      };
    }
    return this.applyMessage(parsed.data);
  }

  /**
   * Apply a validated A2UI v1.0 Agent -> Renderer message.
   */
  applyMessage(message: A2UIAgentMessage): A2UIApplyResult {
    if ("createSurface" in message) {
      const payload = message.createSurface;
      const { surfaceId } = payload;

      if (this.surfaces.has(surfaceId)) {
        const error = this.recordError({
          version: A2UI_PROTOCOL_VERSION,
          error: {
            code: "SURFACE_ALREADY_EXISTS",
            surfaceId,
            message: `Surface "${surfaceId}" already exists and cannot be overwritten`,
          },
        });
        return { ok: false, surfaceId, error };
      }

      const components = new Map<string, A2UIComponent>();
      const actions = new Map<string, A2UIAction>();
      if (payload.components) {
        for (const comp of payload.components) {
          components.set(comp.id, comp);
          if (comp.action) {
            actions.set(comp.id, comp.action);
          }
        }
      }

      const surface: A2UISurfaceState = {
        surfaceId,
        ...(payload.catalogId !== undefined ? { catalogId: payload.catalogId } : {}),
        sendDataModel: payload.sendDataModel ?? false,
        ...(payload.metadata !== undefined ? { metadata: payload.metadata } : {}),
        components,
        actions,
        dataModel: payload.dataModel ? { ...payload.dataModel } : {},
      };

      this.surfaces.set(surfaceId, surface);
      this.notifySurfaceData(surfaceId);
      this.notifyGlobal();
      return { ok: true, surfaceId, surface };
    }

    if ("updateComponents" in message) {
      const { surfaceId, components: incoming } = message.updateComponents;
      const existing = this.surfaces.get(surfaceId);
      if (!existing) {
        const error = this.recordError({
          version: A2UI_PROTOCOL_VERSION,
          error: {
            code: "SURFACE_NOT_FOUND",
            surfaceId,
            message: `Cannot update components: surface "${surfaceId}" does not exist`,
          },
        });
        return { ok: false, surfaceId, error };
      }

      const nextComponents = new Map(existing.components);
      const nextActions = new Map(existing.actions);

      for (const comp of incoming) {
        nextComponents.set(comp.id, comp);
        if (comp.action) {
          nextActions.set(comp.id, comp.action);
        } else {
          nextActions.delete(comp.id);
        }
      }

      const surface: A2UISurfaceState = {
        ...existing,
        components: nextComponents,
        actions: nextActions,
      };

      this.surfaces.set(surfaceId, surface);
      this.notifyGlobal();
      return { ok: true, surfaceId, surface };
    }

    if ("updateDataModel" in message) {
      const { surfaceId, path, value } = message.updateDataModel;
      const existing = this.surfaces.get(surfaceId);
      if (!existing) {
        const error = this.recordError({
          version: A2UI_PROTOCOL_VERSION,
          error: {
            code: "SURFACE_NOT_FOUND",
            surfaceId,
            message: `Cannot update dataModel: surface "${surfaceId}" does not exist`,
          },
        });
        return { ok: false, surfaceId, error };
      }

      const targetPath = path ?? "/";
      let nextDataModel: Record<string, unknown>;

      if (value === null) {
        nextDataModel = deleteByPointer(existing.dataModel, targetPath);
      } else if ((targetPath === "" || targetPath === "/") && !isPlainRecord(value)) {
        const error = this.recordError({
          version: A2UI_PROTOCOL_VERSION,
          error: {
            code: "VALIDATION_FAILED",
            surfaceId,
            path: targetPath || "/",
            message: "Root dataModel replacement must be a JSON object or null",
          },
        });
        return { ok: false, surfaceId, error };
      } else {
        nextDataModel = setByPointer(existing.dataModel, targetPath, value);
      }

      if (nextDataModel === existing.dataModel) {
        return { ok: true, surfaceId, surface: existing };
      }

      const surface: A2UISurfaceState = {
        ...existing,
        dataModel: nextDataModel,
      };
      this.surfaces.set(surfaceId, surface);
      this.notifySurfaceData(surfaceId);
      this.notifyGlobal();
      return { ok: true, surfaceId, surface };
    }

    if ("deleteSurface" in message) {
      const { surfaceId } = message.deleteSurface;
      if (!this.surfaces.has(surfaceId)) {
        const error = this.recordError({
          version: A2UI_PROTOCOL_VERSION,
          error: {
            code: "SURFACE_NOT_FOUND",
            surfaceId,
            message: `Cannot delete surface: surface "${surfaceId}" does not exist`,
          },
        });
        return { ok: false, surfaceId, error };
      }

      this.surfaces.delete(surfaceId);
      this.notifySurfaceData(surfaceId);
      this.notifyGlobal();
      return { ok: true, surfaceId };
    }

    if ("callRendererFunction" in message) {
      return {
        ok: true,
        ...(message.callRendererFunction.surfaceId !== undefined
          ? { surfaceId: message.callRendererFunction.surfaceId }
          : {}),
      };
    }

    // agentFunctionResponse
    return { ok: true };
  }

  applyMessages(messages: readonly A2UIAgentMessage[]): A2UIApplyResult[] {
    return messages.map((msg) => this.applyMessage(msg));
  }

  getSurface(surfaceId: string): A2UISurfaceState | undefined {
    return this.surfaces.get(surfaceId);
  }

  hasSurface(surfaceId: string): boolean {
    return this.surfaces.has(surfaceId);
  }

  getSurfaces(): ReadonlyMap<string, A2UISurfaceState> {
    return this.surfaces;
  }

  getErrors(): readonly A2UIErrorMessage[] {
    return this.errors;
  }

  clearErrors(): void {
    this.errors.length = 0;
  }

  onError(listener: (error: A2UIErrorMessage) => void): () => void {
    this.errorListeners.add(listener);
    return () => {
      this.errorListeners.delete(listener);
    };
  }

  subscribe(listener: () => void): () => void {
    this.globalListeners.add(listener);
    return () => {
      this.globalListeners.delete(listener);
    };
  }

  subscribeSurfaceDataModel(surfaceId: string, listener: () => void): () => void {
    let listeners = this.surfaceDataListeners.get(surfaceId);
    if (!listeners) {
      listeners = new Set();
      this.surfaceDataListeners.set(surfaceId, listeners);
    }
    listeners.add(listener);
    return () => {
      const current = this.surfaceDataListeners.get(surfaceId);
      if (!current) {
        return;
      }
      current.delete(listener);
      if (current.size === 0) {
        this.surfaceDataListeners.delete(surfaceId);
      }
    };
  }

  getDataModelSnapshot(surfaceId: string): Record<string, unknown> {
    const surface = this.surfaces.get(surfaceId);
    return surface ? surface.dataModel : EMPTY_DATA_MODEL;
  }

  getDataModelValue(surfaceId: string, path: string): unknown {
    const surface = this.surfaces.get(surfaceId);
    if (!surface) {
      return undefined;
    }
    return getByPointer(surface.dataModel, path);
  }

  setDataModelValue(surfaceId: string, path: string, value: unknown): void {
    const existing = this.surfaces.get(surfaceId);
    if (!existing) {
      return;
    }

    if (hasByPointer(existing.dataModel, path)) {
      const currentValue = getByPointer(existing.dataModel, path);
      if (Object.is(currentValue, value)) {
        return;
      }
    }

    const nextDataModel = setByPointer(existing.dataModel, path, value);
    if (nextDataModel === existing.dataModel) {
      return;
    }

    this.surfaces.set(surfaceId, {
      ...existing,
      dataModel: nextDataModel,
    });
    this.notifySurfaceData(surfaceId);
    this.notifyGlobal();
  }

  updateDataModelValues(surfaceId: string, updates: Record<string, unknown>): void {
    const existing = this.surfaces.get(surfaceId);
    if (!existing) {
      return;
    }

    let nextDataModel = existing.dataModel;
    for (const [path, value] of Object.entries(updates)) {
      if (hasByPointer(nextDataModel, path)) {
        const currentValue = getByPointer(nextDataModel, path);
        if (Object.is(currentValue, value)) {
          continue;
        }
      }
      nextDataModel = setByPointer(nextDataModel, path, value);
    }

    if (nextDataModel === existing.dataModel) {
      return;
    }

    this.surfaces.set(surfaceId, {
      ...existing,
      dataModel: nextDataModel,
    });
    this.notifySurfaceData(surfaceId);
    this.notifyGlobal();
  }

  getStateStore(surfaceId: string): A2UISurfaceStateStore {
    let store = this.stores.get(surfaceId);
    if (!store) {
      store = new A2UISurfaceStateStore(this, surfaceId);
      this.stores.set(surfaceId, store);
    }
    return store;
  }

  buildActionEnvelope(
    surfaceId: string,
    sourceComponentId: string,
    actionOverride?: A2UIActionOverride,
    now?: Date | string,
  ): BuildActionEnvelopeResult {
    const surface = this.surfaces.get(surfaceId);
    if (!surface) {
      throw new Error(`Cannot build action envelope: surface "${surfaceId}" does not exist`);
    }
    return buildActionEnvelope(surface, sourceComponentId, actionOverride, now);
  }
}

// ---------------------------------------------------------------------------
// Surface -> @json-render/core Spec Compiler
// ---------------------------------------------------------------------------

function collectTemplateScopedIds(
  components: ReadonlyMap<string, A2UIComponent>,
): Set<string> {
  const scoped = new Set<string>();
  const queue: string[] = [];

  for (const comp of components.values()) {
    if (isChildListTemplate(comp.children)) {
      const rootTemplateId = comp.children.componentId;
      if (!scoped.has(rootTemplateId)) {
        scoped.add(rootTemplateId);
        queue.push(rootTemplateId);
      }
    }
  }

  while (queue.length > 0) {
    const currentId = queue.shift();
    if (currentId === undefined) {
      continue;
    }
    const comp = components.get(currentId);
    if (!comp) {
      continue;
    }

    if (comp.child !== undefined && !scoped.has(comp.child)) {
      scoped.add(comp.child);
      queue.push(comp.child);
    }

    if (Array.isArray(comp.children)) {
      for (const childId of comp.children) {
        if (!scoped.has(childId)) {
          scoped.add(childId);
          queue.push(childId);
        }
      }
    } else if (isChildListTemplate(comp.children)) {
      const nestedTemplateId = comp.children.componentId;
      if (!scoped.has(nestedTemplateId)) {
        scoped.add(nestedTemplateId);
        queue.push(nestedTemplateId);
      }
    }
  }

  return scoped;
}

function convertDataBinding(
  binding: A2UIDataBinding,
  inTemplateScope: boolean,
  twoWay: boolean,
): Record<string, string> {
  const rawPath = binding["@path"];
  if (rawPath.startsWith("/")) {
    return twoWay ? { $bindState: rawPath } : { $state: rawPath };
  }
  if (inTemplateScope) {
    return twoWay ? { $bindItem: rawPath } : { $item: rawPath };
  }
  const absolutePath = normalizeAbsolutePath(rawPath);
  return twoWay ? { $bindState: absolutePath } : { $state: absolutePath };
}

function convertPropValue(value: unknown, inTemplateScope: boolean): unknown {
  if (isDataBinding(value)) {
    return convertDataBinding(value, inTemplateScope, false);
  }
  if (Array.isArray(value)) {
    return value.map((item) => convertPropValue(item, inTemplateScope));
  }
  if (isPlainRecord(value)) {
    const converted: Record<string, unknown> = {};
    for (const [key, entry] of Object.entries(value)) {
      converted[key] = convertPropValue(entry, inTemplateScope);
    }
    return converted;
  }
  return value;
}

/**
 * Compile an A2UI v1.0 surface adjacency map into a `@json-render/core` `Spec`.
 *
 * - Returns `spec: null` when `rootId` (default `"root"`) is not yet present.
 * - Components outside `options.allowedComponents` emit a `VALIDATION_FAILED`
 *   diagnostic at `/components/<id>/component` AND remain in `spec.elements`
 *   so `<Renderer fallback={...} />` can render a safe fallback without crashing.
 */
export function compileSurfaceToSpec(
  surface: A2UISurfaceState,
  options?: CompileSurfaceOptions,
): CompileSurfaceResult {
  const rootId = options?.rootId ?? "root";
  const allowedComponents = options?.allowedComponents;
  const twoWayBindProps = options?.twoWayBindProps ?? DEFAULT_TWO_WAY_BIND_PROPS;

  const diagnostics: A2UIErrorMessage[] = [];
  const unknownComponents: Array<{ id: string; component: string }> = [];

  if (!surface.components.has(rootId)) {
    return { spec: null, diagnostics, unknownComponents };
  }

  const templateScopedIds = collectTemplateScopedIds(surface.components);
  const elements: Record<string, UIElement> = {};

  for (const comp of surface.components.values()) {
    if (allowedComponents && !allowedComponents.has(comp.component)) {
      unknownComponents.push({ id: comp.id, component: comp.component });
      diagnostics.push(
        A2UIErrorMessageSchema.parse({
          version: A2UI_PROTOCOL_VERSION,
          error: {
            code: "VALIDATION_FAILED",
            surfaceId: surface.surfaceId,
            path: `/components/${escapePointerToken(comp.id)}/component`,
            message: `Component "${comp.component}" (id: "${comp.id}") is not registered in the allowed catalog`,
          },
        }),
      );
    }

    const inTemplateScope = templateScopedIds.has(comp.id);
    const twoWaySet = new Set(twoWayBindProps[comp.component] ?? []);
    const props: Record<string, unknown> = {};

    for (const [propKey, propVal] of Object.entries(comp)) {
      if (RESERVED_COMPONENT_PROPS.has(propKey)) {
        continue;
      }
      if (twoWaySet.has(propKey) && isDataBinding(propVal)) {
        props[propKey] = convertDataBinding(propVal, inTemplateScope, true);
      } else {
        props[propKey] = convertPropValue(propVal, inTemplateScope);
      }
    }

    let children: string[] | undefined;
    let repeat: UIElement["repeat"];

    if (comp.child !== undefined) {
      children = [comp.child];
    } else if (Array.isArray(comp.children)) {
      children = [...comp.children];
    } else if (isChildListTemplate(comp.children)) {
      children = [comp.children.componentId];
      const tplPath = comp.children.path;
      const statePath: RepeatStatePath = tplPath.startsWith("/")
        ? tplPath
        : inTemplateScope
          ? { $item: tplPath }
          : normalizeAbsolutePath(tplPath);
      repeat = { statePath };
    }

    let on: Record<string, ActionBinding> | undefined;
    if (comp.action) {
      if (isEventAction(comp.action)) {
        const convertedContext: Record<string, DynamicValue> = {};
        if (comp.action.event.context) {
          for (const [ctxKey, ctxVal] of Object.entries(comp.action.event.context)) {
            convertedContext[ctxKey] = convertPropValue(
              ctxVal,
              inTemplateScope,
            ) as DynamicValue;
          }
        }
        on = {
          press: {
            action: comp.action.event.name,
            params: {
              ...convertedContext,
              __a2uiSourceComponentId: comp.id,
              __a2uiSurfaceId: surface.surfaceId,
            },
          },
        };
      } else {
        const convertedArgs: Record<string, DynamicValue> = {};
        if (comp.action.functionCall.args) {
          for (const [argKey, argVal] of Object.entries(comp.action.functionCall.args)) {
            convertedArgs[argKey] = convertPropValue(
              argVal,
              inTemplateScope,
            ) as DynamicValue;
          }
        }
        on = {
          press: {
            action: comp.action.functionCall["@call"],
            params: {
              ...convertedArgs,
              __a2uiSourceComponentId: comp.id,
              __a2uiSurfaceId: surface.surfaceId,
            },
          },
        };
      }
    }

    const element: UIElement = {
      type: comp.component,
      props,
      ...(children !== undefined ? { children } : {}),
      ...(repeat !== undefined ? { repeat } : {}),
      ...(on !== undefined ? { on } : {}),
    };

    elements[comp.id] = element;
  }

  return {
    spec: {
      root: rootId,
      elements,
      state: surface.dataModel,
    },
    diagnostics,
    unknownComponents,
  };
}

// ---------------------------------------------------------------------------
// Renderer -> Agent Action Envelope Builder
// ---------------------------------------------------------------------------

/**
 * Resolve an A2UI v1.0 component event action against the live `surface.dataModel`
 * and construct strictly validated `action` and (conditionally) `dataModel` envelopes.
 *
 * `dataModelEnvelope` is included ONLY when `surface.sendDataModel === true`.
 */
export function buildActionEnvelope(
  surface: A2UISurfaceState,
  sourceComponentId: string,
  actionOverride?: A2UIActionOverride,
  now: Date | string = new Date(),
): BuildActionEnvelopeResult {
  let eventName: string;
  let rawUserMessage: A2UIDynamicString | undefined;
  let rawContext: Record<string, unknown> | undefined;
  let metadata: A2UIMetadata | undefined;
  let itemScope: unknown;

  if (actionOverride !== undefined) {
    if ("event" in actionOverride) {
      eventName = actionOverride.event.name;
      rawUserMessage = actionOverride.event.userMessage;
      rawContext = actionOverride.event.context;
      metadata = actionOverride.metadata;
      itemScope = actionOverride.itemScope;
    } else {
      eventName = actionOverride.name;
      rawUserMessage = actionOverride.userMessage;
      rawContext = actionOverride.context;
      metadata = actionOverride.metadata;
      itemScope = actionOverride.itemScope;
    }
  } else {
    const storedAction =
      surface.actions.get(sourceComponentId) ??
      surface.components.get(sourceComponentId)?.action;

    if (!storedAction) {
      throw new Error(
        `Component "${sourceComponentId}" on surface "${surface.surfaceId}" has no action definition`,
      );
    }
    if (!isEventAction(storedAction)) {
      throw new Error(
        `Component "${sourceComponentId}" on surface "${surface.surfaceId}" declares a functionCall action, not an event action`,
      );
    }

    eventName = storedAction.event.name;
    rawUserMessage = storedAction.event.userMessage;
    rawContext = storedAction.event.context;
  }

  const resolvedContextRaw =
    rawContext !== undefined
      ? resolveA2UIDynamicValue(rawContext, surface.dataModel, itemScope)
      : {};
  const resolvedContext: Record<string, unknown> = isPlainRecord(resolvedContextRaw)
    ? resolvedContextRaw
    : {};

  let resolvedUserMessage: string | undefined;
  if (rawUserMessage !== undefined) {
    const resolved = resolveA2UIDynamicValue(
      rawUserMessage,
      surface.dataModel,
      itemScope,
    );
    if (typeof resolved === "string") {
      resolvedUserMessage = resolved;
    } else if (resolved !== undefined && resolved !== null) {
      resolvedUserMessage = String(resolved);
    }
  }

  const timestamp = now instanceof Date ? now.toISOString() : now;

  const actionMessage = A2UIActionMessageSchema.parse({
    version: A2UI_PROTOCOL_VERSION,
    action: {
      name: eventName,
      ...(resolvedUserMessage !== undefined
        ? { userMessage: resolvedUserMessage }
        : {}),
      surfaceId: surface.surfaceId,
      sourceComponentId,
      timestamp,
      context: resolvedContext,
      ...(metadata !== undefined ? { metadata } : {}),
    },
  });

  if (surface.sendDataModel) {
    const dataModelEnvelope = A2UIRendererDataModelSchema.parse({
      version: A2UI_PROTOCOL_VERSION,
      surfaces: {
        [surface.surfaceId]: cloneDataModel(surface.dataModel),
      },
    });
    return { actionMessage, dataModelEnvelope };
  }

  return { actionMessage };
}
