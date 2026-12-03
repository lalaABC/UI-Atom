import { describe, expect, it } from "vitest";
import {
  deleteByPointer,
  escapePointerToken,
  formatPointer,
  getByPointer,
  hasByPointer,
  isDataBinding,
  isFunctionCall,
  joinPointer,
  parsePointer,
  resolveA2UIDynamicValue,
  setByPointer,
  unescapePointerToken,
} from "../a2ui/pointer";

describe("RFC 6901 JSON Pointer Engine", () => {
  describe("escaping and parsing contracts", () => {
    it("escapes ~ to ~0 and / to ~1 and preserves RFC 6901 unescape order (~01 -> ~1)", () => {
      expect(escapePointerToken("a/b")).toBe("a~1b");
      expect(escapePointerToken("m~n")).toBe("m~0n");
      expect(escapePointerToken("~1/a~0")).toBe("~01~1a~00");

      // RFC 6901 §4: ~1 MUST be decoded before ~0 so "~01" becomes "~1", NOT "/"
      expect(unescapePointerToken("~01")).toBe("~1");
      expect(unescapePointerToken("a~1b")).toBe("a/b");
      expect(unescapePointerToken("m~0n")).toBe("m~n");

      const original = "foo/bar~baz~1~0/end";
      expect(unescapePointerToken(escapePointerToken(original))).toBe(original);
    });

    it("parses root pointers '' and '/' to empty token lists and decodes nested tokens", () => {
      expect(parsePointer("")).toEqual([]);
      expect(parsePointer("/")).toEqual([]);
      expect(parsePointer("/form/user~1name/a~0b/0")).toEqual([
        "form",
        "user/name",
        "a~b",
        "0",
      ]);
      expect(parsePointer("relative/a~1b")).toEqual(["relative", "a/b"]);
    });

    it("formats unescaped tokens and joins pointer fragments canonically", () => {
      expect(formatPointer([])).toBe("/");
      expect(formatPointer(["components", "a/b", "m~n"])).toBe(
        "/components/a~1b/m~0n",
      );

      expect(joinPointer()).toBe("/");
      expect(joinPointer("", "/")).toBe("/");
      expect(joinPointer("/", "form", "title")).toBe("/form/title");
      expect(joinPointer("/items/0", "meta/tags")).toBe("/items/0/meta/tags");
      expect(joinPointer("/a~1b", "/c~0d")).toBe("/a~1b/c~0d");
    });
  });

  describe("getByPointer and hasByPointer contracts", () => {
    const doc = {
      foo: ["bar", "baz"],
      "a/b": 1,
      "m~n": 8,
      "~1": 99,
      nested: { explicitUndefined: undefined, nullVal: null, zero: 0, flag: false },
    };

    it("resolves RFC 6901 escaped keys, arrays, and root pointers", () => {
      expect(getByPointer(doc, "")).toBe(doc);
      expect(getByPointer(doc, "/")).toBe(doc);
      expect(getByPointer(doc, "/foo/0")).toBe("bar");
      expect(getByPointer(doc, "/foo/1")).toBe("baz");
      expect(getByPointer(doc, "/a~1b")).toBe(1);
      expect(getByPointer(doc, "/m~0n")).toBe(8);
      expect(getByPointer(doc, "/~01")).toBe(99);
      expect(getByPointer(doc, "/nested/nullVal")).toBeNull();
      expect(getByPointer(doc, "/nested/zero")).toBe(0);
      expect(getByPointer(doc, "/nested/flag")).toBe(false);
    });

    it("enforces strict RFC 6901 array indices and blocks prototype chain lookup", () => {
      expect(getByPointer(doc, "/foo/01")).toBeUndefined();
      expect(getByPointer(doc, "/foo/-1")).toBeUndefined();
      expect(getByPointer(doc, "/foo/-")).toBeUndefined();
      expect(getByPointer(doc, "/foo/length")).toBeUndefined();
      expect(getByPointer(doc, "/foo/2")).toBeUndefined();
      expect(getByPointer(doc, "/toString")).toBeUndefined();
      expect(getByPointer(doc, "/constructor")).toBeUndefined();
      expect(getByPointer(doc, "/__proto__")).toBeUndefined();
    });

    it("distinguishes existing keys from missing paths via hasByPointer", () => {
      expect(hasByPointer(doc, "/nested/explicitUndefined")).toBe(true);
      expect(hasByPointer(doc, "/nested/missing")).toBe(false);
      expect(hasByPointer(doc, "/foo/1")).toBe(true);
      expect(hasByPointer(doc, "/foo/5")).toBe(false);
    });
  });

  describe("setByPointer immutability and intermediate creation contracts", () => {
    it("immutably updates nested values while preserving structural sharing", () => {
      const original = {
        form: { title: "Old", owner: "Core" },
        untouched: { keep: true },
      };

      const next = setByPointer(original, "/form/title", "New");

      expect(next).not.toBe(original);
      expect(next.form).not.toBe(original.form);
      expect(next.untouched).toBe(original.untouched);
      expect(original.form.title).toBe("Old");
      expect(getByPointer(next, "/form/title")).toBe("New");
      expect(getByPointer(next, "/form/owner")).toBe("Core");
    });

    it("creates intermediate objects and arrays automatically and supports '-' array append", () => {
      const empty: Record<string, unknown> = {};
      const withNested = setByPointer(empty, "/items/0/tags/0", "urgent");
      expect(withNested).toEqual({ items: [{ tags: ["urgent"] }] });
      expect(empty).toEqual({});

      const appended = setByPointer(withNested, "/items/0/tags/-", "p1");
      expect(appended).toEqual({ items: [{ tags: ["urgent", "p1"] }] });
      expect(getByPointer(withNested, "/items/0/tags")).toEqual(["urgent"]);
    });

    it("replaces entire root object when pointer is '' or '/' and rejects non-object root replacement", () => {
      const original = { a: 1, b: 2 };
      const replacement = { c: 3 };

      const replacedSlash = setByPointer(original, "/", replacement);
      expect(replacedSlash).toEqual({ c: 3 });
      expect(replacedSlash).not.toBe(replacement);
      expect(original).toEqual({ a: 1, b: 2 });

      const replacedEmpty = setByPointer(original, "", { d: 4 });
      expect(replacedEmpty).toEqual({ d: 4 });

      expect(() => setByPointer(original, "/", "invalid-primitive")).toThrow(TypeError);
    });

    it("blocks prototype pollution segments cleanly", () => {
      const original = { safe: true };
      const attempt = setByPointer(original, "/__proto__/polluted", "yes");
      expect(attempt).toBe(original);
      expect(({} as Record<string, unknown>)["polluted"]).toBeUndefined();
    });
  });

  describe("deleteByPointer immutability contracts", () => {
    it("immutably deletes object keys and splices array elements without leaving sparse holes", () => {
      const original = {
        form: { title: "Spec", draftNote: "remove me" },
        tags: ["alpha", "beta", "gamma"],
        untouched: { ok: 1 },
      };

      const withoutDraft = deleteByPointer(original, "/form/draftNote");
      expect(withoutDraft).not.toBe(original);
      expect(withoutDraft.untouched).toBe(original.untouched);
      expect(Object.hasOwn(withoutDraft.form as object, "draftNote")).toBe(false);
      expect(original.form.draftNote).toBe("remove me");

      const spliced = deleteByPointer(withoutDraft, "/tags/1");
      expect(spliced.tags).toEqual(["alpha", "gamma"]);
      expect((spliced.tags as unknown[]).length).toBe(2);
      expect(original.tags).toEqual(["alpha", "beta", "gamma"]);
    });

    it("resets root to {} on '/' or '' and preserves reference when deleting missing paths", () => {
      const original = { a: { b: 1 } };
      expect(deleteByPointer(original, "/")).toEqual({});
      expect(deleteByPointer(original, "")).toEqual({});
      expect(original).toEqual({ a: { b: 1 } });

      expect(deleteByPointer(original, "/a/missing")).toBe(original);
      expect(deleteByPointer(original, "/nope/deep")).toBe(original);
    });
  });

  describe("A2UI dynamic value guards and resolver contracts", () => {
    it("strictly validates isDataBinding (exact single @path key) and isFunctionCall", () => {
      expect(isDataBinding({ "@path": "/form/title" })).toBe(true);
      expect(isDataBinding({ "@path": "" })).toBe(true);
      expect(isDataBinding({ "@path": "/a", extra: true })).toBe(false);
      expect(isDataBinding({ "@path": 123 })).toBe(false);
      expect(isDataBinding(null)).toBe(false);
      expect(isDataBinding([])).toBe(false);

      expect(isFunctionCall({ "@call": "formatDate" })).toBe(true);
      expect(
        isFunctionCall({
          "@call": "formatCurrency",
          catalogId: "std",
          args: { amount: 10 },
        }),
      ).toBe(true);
      expect(isFunctionCall({ "@call": "" })).toBe(false);
      expect(isFunctionCall({ "@call": "fn", unknownKey: 1 })).toBe(false);
      expect(isFunctionCall({ "@call": "fn", args: "not-an-object" })).toBe(false);
    });

    it("recursively resolves absolute paths, relative itemScope paths, arrays, and nested objects", () => {
      const dataModel = {
        currency: "USD",
        form: {
          title: "Launch Plan",
          owner: "Core",
        },
      };
      const itemScope = {
        id: "item-1",
        meta: { label: "Milestone A" },
      };

      const resolved = resolveA2UIDynamicValue(
        {
          globalTitle: { "@path": "/form/title" },
          itemLabel: { "@path": "meta/label" },
          wholeItem: { "@path": "" },
          list: [{ "@path": "/currency" }, { "@path": "id" }, "literal"],
          staticCount: 3,
        },
        dataModel,
        itemScope,
      );

      expect(resolved).toEqual({
        globalTitle: "Launch Plan",
        itemLabel: "Milestone A",
        wholeItem: itemScope,
        list: ["USD", "item-1", "literal"],
        staticCount: 3,
      });
    });

    it("invokes optional evaluateFunction with pre-resolved args", () => {
      const dataModel = { count: 4 };
      const result = resolveA2UIDynamicValue(
        { "@call": "double", args: { n: { "@path": "/count" } } },
        dataModel,
        undefined,
        {
          evaluateFunction: (call, resolvedArgs) =>
            call["@call"] === "double" ? Number(resolvedArgs["n"]) * 2 : undefined,
        },
      );
      expect(result).toBe(8);
    });
  });
});
