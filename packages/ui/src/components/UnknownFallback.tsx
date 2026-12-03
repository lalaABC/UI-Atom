import { cn } from "../utils/cn";

export interface UnknownFallbackProps {
  componentType: string;
  elementId?: string;
  reason?: string;
  rawProps?: Record<string, unknown>;
  className?: string;
}

const MAX_DEPTH = 4;
const MAX_ARRAY_ITEMS = 50;
const MAX_OBJECT_KEYS = 50;
const MAX_OUTPUT_CHARS = 1200;

function toSafeJsonValue(
  value: unknown,
  ancestors: Set<object>,
  depth: number,
): unknown {
  if (value === null) {
    return null;
  }

  switch (typeof value) {
    case "undefined":
      return "[undefined]";
    case "boolean":
    case "string":
      return value;
    case "number":
      return Number.isFinite(value) ? value : String(value);
    case "bigint":
      return `${value.toString()}n`;
    case "symbol":
      return value.toString();
    case "function": {
      const fnName = value.name ? `: ${value.name}` : "";
      return `[Function${fnName}]`;
    }
    case "object": {
      if (value instanceof Date) {
        return Number.isNaN(value.getTime())
          ? "[Invalid Date]"
          : value.toISOString();
      }
      if (value instanceof RegExp) {
        return value.toString();
      }
      if (value instanceof Error) {
        return `[${value.name}: ${value.message}]`;
      }
      if (ancestors.has(value)) {
        return "[Circular]";
      }
      if (depth >= MAX_DEPTH) {
        return Array.isArray(value) ? "[Array]" : "[Object]";
      }

      ancestors.add(value);
      try {
        if (Array.isArray(value)) {
          const sliceLen = Math.min(value.length, MAX_ARRAY_ITEMS);
          const result: unknown[] = [];
          for (let i = 0; i < sliceLen; i += 1) {
            try {
              result.push(toSafeJsonValue(value[i], ancestors, depth + 1));
            } catch {
              result.push("[Unreadable]");
            }
          }
          if (value.length > MAX_ARRAY_ITEMS) {
            result.push(`… (+${value.length - MAX_ARRAY_ITEMS} more)`);
          }
          return result;
        }

        let keys: string[];
        try {
          keys = Object.keys(value);
        } catch {
          return "[Unreadable object]";
        }

        const out: Record<string, unknown> = {};
        const limit = Math.min(keys.length, MAX_OBJECT_KEYS);
        const record = value as Record<string, unknown>;
        for (let i = 0; i < limit; i += 1) {
          const key = keys[i];
          if (key === undefined) {
            continue;
          }
          try {
            out[key] = toSafeJsonValue(record[key], ancestors, depth + 1);
          } catch {
            out[key] = "[Unreadable]";
          }
        }
        if (keys.length > MAX_OBJECT_KEYS) {
          out["…"] = `+${keys.length - MAX_OBJECT_KEYS} more keys`;
        }
        return out;
      } finally {
        ancestors.delete(value);
      }
    }
  }
}

function safeFormatProps(rawProps: Record<string, unknown>): string | null {
  try {
    let keys: string[];
    try {
      keys = Object.keys(rawProps);
    } catch {
      return "[Unserializable props]";
    }

    if (keys.length === 0) {
      return null;
    }

    const normalized = toSafeJsonValue(rawProps, new Set<object>(), 0);
    const serialized = JSON.stringify(normalized, null, 2);
    if (!serialized) {
      return null;
    }

    if (serialized.length > MAX_OUTPUT_CHARS) {
      return `${serialized.slice(0, MAX_OUTPUT_CHARS)}\n… (truncated)`;
    }

    return serialized;
  } catch {
    return "[Unserializable props]";
  }
}

export function UnknownFallback({
  componentType,
  elementId,
  reason,
  rawProps,
  className,
}: UnknownFallbackProps) {
  const formattedProps = rawProps ? safeFormatProps(rawProps) : null;

  return (
    <div
      role="status"
      data-testid="unknown-component-fallback"
      className={cn(
        "rounded-xl border border-dashed border-warning-border bg-warning-subtle/75 p-4 text-sm text-ink",
        className,
      )}
    >
      <div className="flex flex-wrap items-center gap-2">
        <span className="inline-flex items-center rounded-full border border-warning-border bg-surface px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide text-warning-ink">
          Unknown Component
        </span>
        <code className="rounded bg-surface/90 px-1.5 py-0.5 font-mono text-xs font-semibold text-warning-ink">
          {componentType}
        </code>
        {elementId ? (
          <span className="text-xs text-ink-secondary">
            ID:{" "}
            <code className="font-mono text-ink">{elementId}</code>
          </span>
        ) : null}
      </div>

      {reason ? (
        <p className="mt-2 text-xs leading-relaxed text-ink-secondary">
          {reason}
        </p>
      ) : null}

      {formattedProps ? (
        <pre
          tabIndex={0}
          aria-label="未知组件的原始 Props 数据（可滚动）"
          className="mt-2.5 max-h-44 overflow-auto rounded-lg border border-warning-border/70 bg-surface/85 p-2.5 font-mono text-xs leading-relaxed text-ink-secondary"
        >
          {formattedProps}
        </pre>
      ) : null}
    </div>
  );
}
