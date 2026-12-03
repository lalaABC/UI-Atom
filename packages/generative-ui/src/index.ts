export {
  CATALOG_ID,
  ALLOWED_COMPONENT_NAMES,
  DEFAULT_TWO_WAY_BIND_PROPS,
  appCatalog,
} from "./catalog.js";
export type { AppCatalog } from "./catalog.js";

export {
  createAppRegistry,
  registry,
  handlers,
  executeAction,
  UnknownComponentRenderer,
} from "./registry.js";
export type {
  CreateAppRegistryOptions,
  RegistryActionAuditEntry,
} from "./registry.js";

export { A2UISurfaceRenderer } from "./runtime/A2UISurfaceRenderer.js";
export type { A2UISurfaceRendererProps } from "./runtime/A2UISurfaceRenderer.js";
