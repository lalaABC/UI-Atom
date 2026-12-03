import {
  defineRegistry,
  useBoundProp,
  type ComponentRenderer,
} from "@json-render/react";
import {
  Badge,
  Button,
  Card,
  Text,
  TextInput,
  UnknownFallback,
} from "@ui-atom/ui";
import { appCatalog } from "./catalog.js";

export interface RegistryActionAuditEntry {
  action: "submit_requirement" | "reset_form";
  params: Record<string, unknown> | undefined;
  stateSnapshot: Record<string, unknown>;
  timestamp: string;
}

export interface CreateAppRegistryOptions {
  onActionExecuted?: (entry: RegistryActionAuditEntry) => void;
}

export function createAppRegistry(options: CreateAppRegistryOptions = {}) {
  return defineRegistry(appCatalog, {
    components: {
      Card: ({ props, children }) => (
        <Card title={props.title} description={props.description}>
          {children}
        </Card>
      ),
      TextInput: ({ props, bindings }) => {
        const [value, setValue] = useBoundProp<string>(
          props.value,
          bindings?.value,
        );
        return (
          <TextInput
            label={props.label}
            value={value ?? ""}
            onChange={(nextValue) => setValue(nextValue)}
            placeholder={props.placeholder}
            description={props.description}
            error={props.error}
            disabled={props.disabled}
            required={props.required}
          />
        );
      },
      Button: ({ props, emit }) => (
        <Button
          label={props.label}
          variant={props.variant}
          disabled={props.disabled}
          loading={props.loading}
          onClick={() => emit("press")}
        />
      ),
      Text: ({ props }) => (
        <Text content={props.content} variant={props.variant} />
      ),
      Badge: ({ props }) => <Badge label={props.label} tone={props.tone} />,
    },
    actions: {
      submit_requirement: async (params, _setState, state) => {
        options.onActionExecuted?.({
          action: "submit_requirement",
          params: params ? { ...params } : undefined,
          stateSnapshot: { ...state },
          timestamp: new Date().toISOString(),
        });
      },
      reset_form: async (params, setState, state) => {
        const formPath = params?.formPath ?? "/form";
        const rootKey = formPath.replace(/^\//, "").split("/")[0];
        if (rootKey) {
          setState((prev) => ({
            ...prev,
            [rootKey]: {},
          }));
        }
        options.onActionExecuted?.({
          action: "reset_form",
          params: params ? { ...params } : undefined,
          stateSnapshot: { ...state },
          timestamp: new Date().toISOString(),
        });
      },
    },
  });
}

export const { registry, handlers, executeAction } = createAppRegistry();

export const UnknownComponentRenderer: ComponentRenderer = ({ element }) => (
  <UnknownFallback
    componentType={element.type}
    rawProps={element.props}
    reason="该组件未在 appCatalog 白名单中注册，已降级为安全诊断占位视图。"
  />
);
