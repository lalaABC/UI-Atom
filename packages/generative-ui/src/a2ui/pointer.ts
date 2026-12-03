/**
 * RFC 6901 JSON Pointer engine & A2UI v1.0 dynamic value resolver.
 *
 * Per A2UI v1.0 `updateDataModel` semantics, both `""` and `"/"` target the
 * root data model object. All mutations (`setByPointer`, `deleteByPointer`)
 * are strictly immutable with structural sharing and prototype-pollution guards.
 */

export interface A2UIDataBinding {
  "@path": string;
}

export interface A2UIFunctionCall {
  "@call": string;
  catalogId?: string;
  args?: Record<string, unknown>;
}

export interface ResolveDynamicValueOptions {
  /** Optional evaluator invoked when encountering `{ "@call": ... }` expressions. */
  evaluateFunction?: (
    call: A2UIFunctionCall,
    resolvedArgs: Record<string, unknown>,
  ) => unknown;
}

const ARRAY_INDEX_REGEX = /^(0|[1-9][0-9]*)$/;
const FORBIDDEN_KEYS = new Set(["__proto__", "constructor", "prototype"]);
const FUNCTION_CALL_KEYS = new Set(["@call", "catalogId", "args"]);

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return false;
  }
  const proto = Object.getPrototypeOf(value) as unknown;
  return proto === Object.prototype || proto === null;
}

function isArrayIndex(token: string): boolean {
  return ARRAY_INDEX_REGEX.test(token);
}

function isArrayToken(token: string | undefined): boolean {
  return token !== undefined && (token === "-" || isArrayIndex(token));
}

function hasForbiddenToken(tokens: readonly string[]): boolean {
  return tokens.some((token) => FORBIDDEN_KEYS.has(token));
}

/**
 * RFC 6901 section 3: escape `~` as `~0` and `/` as `~1`.
 */
export function escapePointerToken(token: string): string {
  return token.replace(/~/g, "~0").replace(/\//g, "~1");
}

/**
 * RFC 6901 section 4: unescape `~1` to `/` first, then `~0` to `~`.
 * Order is load-bearing so `~01` becomes `~1` rather than `/`.
 */
export function unescapePointerToken(token: string): string {
  return token.replace(/~1/g, "/").replace(/~0/g, "~");
}

/**
 * Parse a JSON Pointer (absolute or relative) into unescaped reference tokens.
 * Both `""` and `"/"` target root and return `[]`.
 */
export function parsePointer(pointer: string): string[] {
  if (pointer === "" || pointer === "/") {
    return [];
  }
  const raw = pointer.startsWith("/") ? pointer.slice(1) : pointer;
  return raw.split("/").map(unescapePointerToken);
}

/**
 * Format an array of unescaped reference tokens into an RFC 6901 JSON Pointer.
 * Empty token list formats to `"/"` (A2UI v1.0 root).
 */
export function formatPointer(tokens: readonly string[]): string {
  if (tokens.length === 0) {
    return "/";
  }
  return `/${tokens.map(escapePointerToken).join("/")}`;
}

/**
 * Join one or more JSON Pointer fragments into a canonical leading-slash pointer.
 * Preserves already-escaped RFC 6901 tokens inside fragments.
 */
export function joinPointer(...parts: readonly string[]): string {
  const segments: string[] = [];
  for (const part of parts) {
    if (part === "" || part === "/") {
      continue;
    }
    const trimmedLeading = part.startsWith("/") ? part.slice(1) : part;
    if (trimmedLeading === "") {
      continue;
    }
    for (const seg of trimmedLeading.split("/")) {
      segments.push(seg);
    }
  }
  return segments.length === 0 ? "/" : `/${segments.join("/")}`;
}

/**
 * Read a value by RFC 6901 JSON Pointer.
 * Returns `undefined` when any intermediate or target segment does not exist.
 */
export function getByPointer(target: unknown, pointer: string): unknown {
  if (pointer === "" || pointer === "/") {
    return target;
  }
  const tokens = parsePointer(pointer);
  let current: unknown = target;

  for (const token of tokens) {
    if (current === null || current === undefined || typeof current !== "object") {
      return undefined;
    }
    if (Array.isArray(current)) {
      if (!isArrayIndex(token)) {
        return undefined;
      }
      const index = Number(token);
      if (index >= current.length) {
        return undefined;
      }
      current = current[index];
    } else if (Object.hasOwn(current, token)) {
      current = (current as Record<string, unknown>)[token];
    } else {
      return undefined;
    }
  }

  return current;
}

/**
 * Check whether a JSON Pointer target exists on `target` (distinguishes
 * an explicit `undefined` value from a missing key/index).
 */
export function hasByPointer(target: unknown, pointer: string): boolean {
  if (pointer === "" || pointer === "/") {
    return target !== undefined;
  }
  const tokens = parsePointer(pointer);
  let current: unknown = target;

  for (let i = 0; i < tokens.length; i++) {
    const token = tokens[i];
    if (token === undefined) {
      return false;
    }
    if (current === null || current === undefined || typeof current !== "object") {
      return false;
    }
    if (Array.isArray(current)) {
      if (!isArrayIndex(token)) {
        return false;
      }
      const index = Number(token);
      if (index >= current.length) {
        return false;
      }
      current = current[index];
    } else if (Object.hasOwn(current, token)) {
      current = (current as Record<string, unknown>)[token];
    } else {
      return false;
    }
  }

  return true;
}

function setAtDepth(
  current: unknown,
  tokens: readonly string[],
  depth: number,
  value: unknown,
): unknown {
  const token = tokens[depth];
  if (token === undefined) {
    return value;
  }

  const isLeaf = depth === tokens.length - 1;
  const nextToken = tokens[depth + 1];

  if (Array.isArray(current)) {
    if (token === "-") {
      if (isLeaf) {
        return [...current, value];
      }
      const container = isArrayToken(nextToken) ? [] : {};
      const nextChild = setAtDepth(container, tokens, depth + 1, value);
      return [...current, nextChild];
    }

    if (!isArrayIndex(token)) {
      return current;
    }

    const index = Number(token);
    if (isLeaf) {
      if (index < current.length && Object.is(current[index], value)) {
        return current;
      }
      const nextArray = current.slice();
      nextArray[index] = value;
      return nextArray;
    }

    const existingChild = index < current.length ? current[index] : undefined;
    const childContainer =
      existingChild !== null && typeof existingChild === "object"
        ? existingChild
        : isArrayToken(nextToken)
          ? []
          : {};
    const nextChild = setAtDepth(childContainer, tokens, depth + 1, value);
    if (index < current.length && nextChild === existingChild) {
      return current;
    }
    const nextArray = current.slice();
    nextArray[index] = nextChild;
    return nextArray;
  }

  const baseRecord: Record<string, unknown> = isPlainRecord(current) ? current : {};

  if (isLeaf) {
    if (Object.hasOwn(baseRecord, token) && Object.is(baseRecord[token], value)) {
      return current;
    }
    return {
      ...baseRecord,
      [token]: value,
    };
  }

  const hasExisting = Object.hasOwn(baseRecord, token);
  const existingChild = hasExisting ? baseRecord[token] : undefined;
  const childContainer =
    existingChild !== null && typeof existingChild === "object"
      ? existingChild
      : isArrayToken(nextToken)
        ? []
        : {};
  const nextChild = setAtDepth(childContainer, tokens, depth + 1, value);

  if (hasExisting && nextChild === existingChild && isPlainRecord(current)) {
    return current;
  }

  return {
    ...baseRecord,
    [token]: nextChild,
  };
}

/**
 * Immutably set a value at an RFC 6901 JSON Pointer, creating intermediate
 * objects or arrays as needed.
 *
 * - Root `""` or `"/"` replaces the entire root object (must be a plain object).
 * - Preserves structural sharing for untouched branches.
 * - Blocks prototype-pollution segments (`__proto__`, `constructor`, `prototype`).
 */
export function setByPointer(
  root: Record<string, unknown>,
  pointer: string,
  value: unknown,
): Record<string, unknown> {
  if (pointer === "" || pointer === "/") {
    if (!isPlainRecord(value)) {
      throw new TypeError(
        'Cannot replace root data model with a non-object value; use deleteByPointer(root, "/") to reset.',
      );
    }
    return { ...value };
  }

  const tokens = parsePointer(pointer);
  if (tokens.length === 0 || hasForbiddenToken(tokens)) {
    return root;
  }

  return setAtDepth(root, tokens, 0, value) as Record<string, unknown>;
}

function deleteAtDepth(
  current: unknown,
  tokens: readonly string[],
  depth: number,
): unknown {
  const token = tokens[depth];
  if (token === undefined) {
    return current;
  }
  if (current === null || current === undefined || typeof current !== "object") {
    return current;
  }

  const isLeaf = depth === tokens.length - 1;

  if (Array.isArray(current)) {
    if (!isArrayIndex(token)) {
      return current;
    }
    const index = Number(token);
    if (index < 0 || index >= current.length) {
      return current;
    }
    if (isLeaf) {
      return [...current.slice(0, index), ...current.slice(index + 1)];
    }
    const existingChild = current[index];
    const nextChild = deleteAtDepth(existingChild, tokens, depth + 1);
    if (nextChild === existingChild) {
      return current;
    }
    const nextArray = current.slice();
    nextArray[index] = nextChild;
    return nextArray;
  }

  if (!Object.hasOwn(current, token)) {
    return current;
  }

  const record = current as Record<string, unknown>;
  if (isLeaf) {
    const nextRecord: Record<string, unknown> = { ...record };
    delete nextRecord[token];
    return nextRecord;
  }

  const existingChild = record[token];
  const nextChild = deleteAtDepth(existingChild, tokens, depth + 1);
  if (nextChild === existingChild) {
    return current;
  }

  return {
    ...record,
    [token]: nextChild,
  };
}

/**
 * Immutably delete a key or splice an array element at an RFC 6901 JSON Pointer.
 *
 * - Root `""` or `"/"` resets to an empty object `{}`.
 * - Returns `root` unchanged (same reference) if the target path does not exist.
 * - Blocks prototype-pollution segments (`__proto__`, `constructor`, `prototype`).
 */
export function deleteByPointer(
  root: Record<string, unknown>,
  pointer: string,
): Record<string, unknown> {
  if (pointer === "" || pointer === "/") {
    return {};
  }

  const tokens = parsePointer(pointer);
  if (tokens.length === 0 || hasForbiddenToken(tokens)) {
    return root;
  }

  return deleteAtDepth(root, tokens, 0) as Record<string, unknown>;
}

/**
 * Strictly checks A2UI v1.0 data binding shape: `{ "@path": string }` with
 * exact single key `"@path"`.
 */
export function isDataBinding(value: unknown): value is A2UIDataBinding {
  if (!isPlainRecord(value)) {
    return false;
  }
  const keys = Object.keys(value);
  return keys.length === 1 && keys[0] === "@path" && typeof value["@path"] === "string";
}

/**
 * Strictly checks A2UI v1.0 function call shape:
 * `{ "@call": string, catalogId?: string, args?: Record<string, unknown> }`.
 */
export function isFunctionCall(value: unknown): value is A2UIFunctionCall {
  if (!isPlainRecord(value)) {
    return false;
  }
  const keys = Object.keys(value);
  if (keys.length === 0 || typeof value["@call"] !== "string" || value["@call"].length === 0) {
    return false;
  }
  for (const key of keys) {
    if (!FUNCTION_CALL_KEYS.has(key)) {
      return false;
    }
  }
  if (
    Object.hasOwn(value, "catalogId") &&
    value["catalogId"] !== undefined &&
    typeof value["catalogId"] !== "string"
  ) {
    return false;
  }
  if (
    Object.hasOwn(value, "args") &&
    value["args"] !== undefined &&
    !isPlainRecord(value["args"])
  ) {
    return false;
  }
  return true;
}

/**
 * Recursively resolves A2UI v1.0 dynamic values against `dataModel` and an
 * optional `itemScope` (for template/repeat item contexts).
 *
 * - `{ "@path": "/..." }` resolves against `dataModel` root.
 * - `{ "@path": "" }` resolves to `itemScope` if provided, else `dataModel`.
 * - `{ "@path": "relative/path" }` resolves against `itemScope` if provided, else `dataModel`.
 * - Arrays and plain objects are resolved recursively.
 */
export function resolveA2UIDynamicValue(
  value: unknown,
  dataModel: Record<string, unknown>,
  itemScope?: unknown,
  options?: ResolveDynamicValueOptions,
): unknown {
  if (isDataBinding(value)) {
    const path = value["@path"];
    if (path.startsWith("/")) {
      return getByPointer(dataModel, path);
    }
    if (path === "") {
      return itemScope !== undefined ? itemScope : dataModel;
    }
    const base = itemScope !== undefined ? itemScope : dataModel;
    return getByPointer(base, path);
  }

  if (isFunctionCall(value)) {
    const resolvedArgs: Record<string, unknown> = {};
    if (value.args !== undefined) {
      for (const [argKey, argVal] of Object.entries(value.args)) {
        resolvedArgs[argKey] = resolveA2UIDynamicValue(argVal, dataModel, itemScope, options);
      }
    }
    if (options?.evaluateFunction) {
      return options.evaluateFunction(value, resolvedArgs);
    }
    return value;
  }

  if (Array.isArray(value)) {
    return value.map((item) =>
      resolveA2UIDynamicValue(item, dataModel, itemScope, options),
    );
  }

  if (isPlainRecord(value)) {
    const resolved: Record<string, unknown> = {};
    for (const [key, entry] of Object.entries(value)) {
      resolved[key] = resolveA2UIDynamicValue(entry, dataModel, itemScope, options);
    }
    return resolved;
  }

  return value;
}
