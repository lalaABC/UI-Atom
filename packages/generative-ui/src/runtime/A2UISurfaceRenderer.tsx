import {
  JSONUIProvider,
  Renderer,
  type ComponentRenderer,
  type SetState,
} from "@json-render/react";
import type { ReactNode } from "react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Spec } from "@json-render/core";
import {
  compileSurfaceToSpec,
  type A2UISurfaceManager,
  type CompileSurfaceResult,
} from "../a2ui/index.js";
import {
  ALLOWED_COMPONENT_NAMES,
  DEFAULT_TWO_WAY_BIND_PROPS,
} from "../catalog.js";
import {
  createAppRegistry,
  type CreateAppRegistryOptions,
  type RegistryActionAuditEntry,
} from "../registry.js";

export interface A2UISurfaceRendererProps {
  /** The A2UI v1.0 surface manager owning the surface lifecycle & data model. */
  manager: A2UISurfaceManager;
  /** The surface to render. */
  surfaceId: string;
  /** Audit callback fired after a catalog action handler resolves. */
  onActionExecuted?: (entry: RegistryActionAuditEntry) => void;
  /** Custom fallback renderer for components outside the catalog allowlist. */
  fallback?: ComponentRenderer;
  /**
   * Optional devtools slot rendered inside the provider with the live spec,
   * e.g. `(spec) => <JsonRenderDevtools spec={spec} catalog={appCatalog} />`.
   * Kept as a slot so host apps decide which devtools build to ship.
   */
  renderDevtools?: (spec: Spec | null) => ReactNode;
}

function compileSurface(
  manager: A2UISurfaceManager,
  surfaceId: string,
): CompileSurfaceResult {
  const surface = manager.getSurface(surfaceId);
  if (!surface) {
    return { spec: null, diagnostics: [], unknownComponents: [] };
  }
  return compileSurfaceToSpec(surface, {
    allowedComponents: ALLOWED_COMPONENT_NAMES,
    twoWayBindProps: DEFAULT_TWO_WAY_BIND_PROPS,
  });
}

/**
 * Bridge an A2UI v1.0 surface managed by {@link A2UISurfaceManager} into the
 * `@json-render` React runtime:
 * - Spec compilation (flat adjacency map -> Spec) re-runs on every manager
 *   notification, so agent streaming patches render incrementally.
 * - The surface's `StateStore` keeps React two-way bindings and the A2UI
 *   data model synchronized in BOTH directions.
 * - Catalog actions execute through the registry and surface the audit entry
 *   so hosts can wrap them as A2UI v1.0 `action` envelopes.
 */
export function A2UISurfaceRenderer({
  manager,
  surfaceId,
  onActionExecuted,
  fallback,
  renderDevtools,
}: A2UISurfaceRendererProps) {
  const [compiled, setCompiled] = useState<CompileSurfaceResult>(() =>
    compileSurface(manager, surfaceId),
  );

  useEffect(() => {
    const update = () => setCompiled(compileSurface(manager, surfaceId));
    update();
    return manager.subscribe(update);
  }, [manager, surfaceId]);

  const onActionRef = useRef<CreateAppRegistryOptions["onActionExecuted"]>(
    onActionExecuted,
  );
  onActionRef.current = onActionExecuted;

  const { registry, handlers: createHandlers } = useMemo(
    () =>
      createAppRegistry({
        onActionExecuted: (entry) => onActionRef.current?.(entry),
      }),
    [],
  );

  const store = manager.getStateStore(surfaceId);

  const getSetState = useCallback((): SetState | undefined => {
    return (updater) => {
      const prev = store.getSnapshot();
      const next = updater(prev);
      const updates: Record<string, unknown> = {};
      const keys = new Set([...Object.keys(prev), ...Object.keys(next)]);
      for (const key of keys) {
        if (!Object.is(prev[key], next[key])) {
          updates[key] = next[key];
        }
      }
      if (Object.keys(updates).length > 0) {
        store.update(updates);
      }
    };
  }, [store]);

  const getState = useCallback(() => store.getSnapshot(), [store]);

  const actionHandlers = useMemo(
    () => createHandlers(getSetState, getState),
    [createHandlers, getSetState, getState],
  );

  return (
    <JSONUIProvider
      registry={registry}
      store={store}
      handlers={actionHandlers}
    >
      {renderDevtools?.(compiled.spec)}
      <Renderer spec={compiled.spec} registry={registry} fallback={fallback} />
    </JSONUIProvider>
  );
}
