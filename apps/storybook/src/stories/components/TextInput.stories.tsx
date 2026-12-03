import { useState } from "react";
import { expect, fn } from "storybook/test";
import { TextInput } from "@ui-atom/ui";
import preview from "../../../.storybook/preview";

const meta = preview.meta({
  title: "Atoms/TextInput",
  component: TextInput,
  tags: ["autodocs"],
  args: {
    label: "项目名称",
    placeholder: "请输入项目或模块名称",
    description: "该字段将通过 A2UI @path 与后端数据模型同步",
    onChange: fn(),
  },
});

export const Interactive = meta.story({
  render: (args) => {
    const [val, setVal] = useState(args.value ?? "");
    return (
      <div className="max-w-md">
        <TextInput
          {...args}
          value={val}
          onChange={(next) => {
            setVal(next);
            args.onChange?.(next);
          }}
        />
      </div>
    );
  },
  play: async ({ canvas, userEvent, args }) => {
    const input = canvas.getByLabelText(/项目名称/);
    await userEvent.type(input, "UI-Atom 工作台");
    await expect(input).toHaveValue("UI-Atom 工作台");
    await expect(args.onChange).toHaveBeenLastCalledWith("UI-Atom 工作台");
  },
});

export const WithValidationError = meta.story({
  args: {
    label: "负责人邮箱",
    value: "invalid-email",
    required: true,
    error: "请输入有效的邮箱地址",
  },
  play: async ({ canvas }) => {
    const input = canvas.getByLabelText(/负责人邮箱/);
    await expect(input).toHaveAttribute("aria-invalid", "true");
    await expect(canvas.getByRole("alert")).toHaveTextContent(
      "请输入有效的邮箱地址",
    );
  },
});
