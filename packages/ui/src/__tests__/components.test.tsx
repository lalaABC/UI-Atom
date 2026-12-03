import { useState } from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import {
  Badge,
  Button,
  Card,
  Text,
  TextInput,
  UnknownFallback,
  cn,
} from "../index";
import type { BadgeTone, ButtonVariant, TextVariant } from "../index";

describe("cn", () => {
  it("merges conditional classes and resolves conflicting Tailwind utilities", () => {
    expect(cn("px-2 py-1", false && "hidden", "px-4")).toBe("py-1 px-4");
  });
});

describe("Card", () => {
  it("renders title, optional description, and nested children", () => {
    render(
      <Card
        title="Billing Summary"
        description="Review your current usage and seats."
        className="max-w-md"
      >
        <p>Active seats: 12</p>
        <Button label="Manage Plan" />
      </Card>,
    );

    const region = screen.getByRole("region", { name: "Billing Summary" });
    expect(region).toBeInTheDocument();
    expect(region).toHaveClass("max-w-md");
    expect(
      screen.getByRole("heading", { name: "Billing Summary" }),
    ).toBeInTheDocument();
    expect(
      screen.getByText("Review your current usage and seats."),
    ).toBeInTheDocument();
    expect(screen.getByText("Active seats: 12")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Manage Plan" }),
    ).toBeInTheDocument();
  });

  it("omits description when not provided and preserves falsy numeric children", () => {
    const { container } = render(<Card title="Counter">{0}</Card>);

    expect(container.querySelector("header p")).toBeNull();
    expect(screen.getByText("0")).toBeInTheDocument();
  });
});

describe("TextInput", () => {
  it("links label to input via accessible name and fires onChange while typing", async () => {
    const user = userEvent.setup();
    const handleChange = vi.fn();

    render(
      <TextInput
        label="Workspace Name"
        name="workspace"
        placeholder="acme-corp"
        onChange={handleChange}
      />,
    );

    const input = screen.getByLabelText("Workspace Name");
    expect(input).toBeInstanceOf(HTMLInputElement);
    expect(input).toHaveAttribute("name", "workspace");
    expect(input).toHaveAttribute("placeholder", "acme-corp");
    expect(input).not.toHaveAttribute("aria-invalid");
    expect(input).not.toHaveAttribute("aria-describedby");

    await user.type(input, "atom");
    expect(handleChange).toHaveBeenNthCalledWith(1, "a");
    expect(handleChange).toHaveBeenLastCalledWith("atom");
    expect(input).toHaveValue("atom");
  });

  it("supports controlled state updates and custom id", async () => {
    const user = userEvent.setup();

    function ControlledInput() {
      const [val, setVal] = useState("init");
      return (
        <TextInput
          id="custom-email"
          label="Email"
          required
          value={val}
          onChange={setVal}
        />
      );
    }

    render(<ControlledInput />);

    const input = screen.getByRole("textbox", { name: "Email" });
    expect(input).toHaveAttribute("id", "custom-email");
    expect(input).toBeRequired();
    expect(input).toHaveValue("init");

    await user.clear(input);
    await user.type(input, "dev@ui-atom.dev");
    expect(input).toHaveValue("dev@ui-atom.dev");
  });

  it("exposes aria-invalid and aria-describedby when error and description are set", () => {
    render(
      <TextInput
        id="api-key"
        label="API Key"
        description="Starts with sk_live_"
        error="API key is required"
      />,
    );

    const input = screen.getByLabelText("API Key");
    expect(input).toHaveAttribute("aria-invalid", "true");
    expect(input).toHaveAttribute(
      "aria-describedby",
      "api-key-description api-key-error",
    );

    const descriptionEl = screen.getByText("Starts with sk_live_");
    expect(descriptionEl).toHaveAttribute("id", "api-key-description");

    const errorEl = screen.getByRole("alert");
    expect(errorEl).toHaveTextContent("API key is required");
    expect(errorEl).toHaveAttribute("id", "api-key-error");
  });

  it("links only description via aria-describedby when no error exists", () => {
    render(
      <TextInput
        id="slug"
        label="Slug"
        description="Lowercase letters and hyphens only"
      />,
    );

    const input = screen.getByLabelText("Slug");
    expect(input).not.toHaveAttribute("aria-invalid");
    expect(input).toHaveAttribute("aria-describedby", "slug-description");
  });

  it("respects disabled state", async () => {
    const user = userEvent.setup();
    const handleChange = vi.fn();

    render(<TextInput label="Readonly Field" disabled onChange={handleChange} />);

    const input = screen.getByLabelText("Readonly Field");
    expect(input).toBeDisabled();
    await user.type(input, "blocked");
    expect(handleChange).not.toHaveBeenCalled();
  });
});

describe("Button", () => {
  it("defaults to primary variant and type=button, and fires onClick", async () => {
    const user = userEvent.setup();
    const handleClick = vi.fn();

    render(<Button label="Save Changes" onClick={handleClick} />);

    const button = screen.getByRole("button", { name: "Save Changes" });
    expect(button).toHaveAttribute("type", "button");
    expect(button).toHaveAttribute("data-variant", "primary");
    expect(button).not.toBeDisabled();

    await user.click(button);
    expect(handleClick).toHaveBeenCalledTimes(1);
  });

  it("renders all 3 variants with distinct classes and supports children", () => {
    const variants: ButtonVariant[] = ["primary", "secondary", "destructive"];
    const classNames = new Set<string>();

    for (const variant of variants) {
      const { unmount } = render(
        <Button variant={variant} type="submit">
          {`Action ${variant}`}
        </Button>,
      );

      const button = screen.getByRole("button", { name: `Action ${variant}` });
      expect(button).toHaveAttribute("data-variant", variant);
      expect(button).toHaveAttribute("type", "submit");
      classNames.add(button.className);
      unmount();
    }

    expect(classNames.size).toBe(3);
  });

  it("does not fire onClick when disabled", async () => {
    const user = userEvent.setup();
    const handleClick = vi.fn();

    render(<Button label="Disabled Action" disabled onClick={handleClick} />);

    const button = screen.getByRole("button", { name: "Disabled Action" });
    expect(button).toBeDisabled();
    expect(button).toHaveAttribute("aria-disabled", "true");

    await user.click(button);
    fireEvent.click(button);
    expect(handleClick).not.toHaveBeenCalled();
  });

  it("does not fire onClick when loading and exposes aria-busy", async () => {
    const user = userEvent.setup();
    const handleClick = vi.fn();

    render(<Button label="Submitting" loading onClick={handleClick} />);

    const button = screen.getByRole("button", { name: "Submitting" });
    expect(button).toBeDisabled();
    expect(button).toHaveAttribute("aria-busy", "true");

    await user.click(button);
    fireEvent.click(button);
    expect(handleClick).not.toHaveBeenCalled();
  });
});

describe("Text", () => {
  it("renders the expected semantic tag for each variant", () => {
    const cases: Array<{ variant: TextVariant | undefined; expectedTag: string; content: string }> = [
      { variant: undefined, expectedTag: "P", content: "Default body copy" },
      { variant: "body", expectedTag: "P", content: "Explicit body copy" },
      { variant: "heading", expectedTag: "H4", content: "Section Heading" },
      { variant: "caption", expectedTag: "P", content: "Helper caption" },
      { variant: "code", expectedTag: "CODE", content: "pnpm test" },
    ];

    for (const item of cases) {
      const { unmount } = render(
        <Text content={item.content} variant={item.variant} />,
      );

      const el = screen.getByText(item.content);
      expect(el.tagName).toBe(item.expectedTag);
      expect(el).toHaveAttribute("data-variant", item.variant ?? "body");
      unmount();
    }
  });
});

describe("Badge", () => {
  it("renders label with default neutral tone and distinct styling across all tones", () => {
    const { unmount: unmountDefault } = render(<Badge label="Default" />);
    const defaultBadge = screen.getByText("Default");
    expect(defaultBadge).toHaveAttribute("data-tone", "neutral");
    unmountDefault();

    const tones: BadgeTone[] = [
      "neutral",
      "info",
      "success",
      "warning",
      "danger",
    ];
    const classNames = new Set<string>();

    for (const tone of tones) {
      const { unmount } = render(<Badge label={`Status ${tone}`} tone={tone} />);
      const badge = screen.getByText(`Status ${tone}`);
      expect(badge).toHaveAttribute("data-tone", tone);
      classNames.add(badge.className);
      unmount();
    }

    expect(classNames.size).toBe(5);
  });
});

describe("UnknownFallback", () => {
  it("renders componentType, elementId, reason, and rawProps with status role", () => {
    render(
      <UnknownFallback
        componentType="AcmeChart"
        elementId="el_42"
        reason="Component is not registered in the active catalog."
        rawProps={{ series: [1, 2, 3], stacked: true }}
      />,
    );

    const box = screen.getByTestId("unknown-component-fallback");
    expect(box).toHaveAttribute("role", "status");
    expect(box).toHaveTextContent("AcmeChart");
    expect(box).toHaveTextContent("el_42");
    expect(box).toHaveTextContent(
      "Component is not registered in the active catalog.",
    );
    expect(box).toHaveTextContent('"stacked": true');
  });

  it("never throws when rawProps contains circular references, BigInt, Symbols, functions, or throwing getters", () => {
    const circular: Record<string, unknown> = {
      label: "node",
      count: 9007199254740993n,
      sym: Symbol("token"),
      handler: function onSelect() {
        return true;
      },
      notANumber: Number.NaN,
      nullProto: Object.assign(Object.create(null) as Record<string, unknown>, {
        nested: "ok",
      }),
    };
    circular["self"] = circular;
    Object.defineProperty(circular, "exploding", {
      enumerable: true,
      get() {
        throw new Error("getter exploded");
      },
    });

    expect(() =>
      render(
        <UnknownFallback
          componentType="WeirdWidget"
          elementId="el_weird"
          rawProps={circular}
        />,
      ),
    ).not.toThrow();

    const box = screen.getByTestId("unknown-component-fallback");
    expect(box).toHaveTextContent("WeirdWidget");
    expect(box).toHaveTextContent("[Circular]");
    expect(box).toHaveTextContent("9007199254740993n");
    expect(box).toHaveTextContent("Symbol(token)");
    expect(box).toHaveTextContent("[Function: onSelect]");
    expect(box).toHaveTextContent("[Unreadable]");
  });

  it("never throws when rawProps is a hostile Proxy that throws on key enumeration", () => {
    const hostileProxy = new Proxy(
      {},
      {
        ownKeys() {
          throw new Error("ownKeys denied");
        },
      },
    ) as Record<string, unknown>;

    expect(() =>
      render(
        <UnknownFallback
          componentType="HostileWidget"
          rawProps={hostileProxy}
        />,
      ),
    ).not.toThrow();

    const box = screen.getByTestId("unknown-component-fallback");
    expect(box).toHaveTextContent("HostileWidget");
    expect(box).toHaveTextContent("[Unserializable props]");
  });
});
