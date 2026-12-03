import { expect, fn } from "storybook/test";
import { Button } from "@ui-atom/ui";
import preview from "../../../.storybook/preview";

const meta = preview.meta({
  title: "Atoms/Button",
  component: Button,
  tags: ["autodocs"],
  args: {
    label: "提交需求",
    variant: "primary",
    onClick: fn(),
  },
});

export const Primary = meta.story({
  play: async ({ canvas, userEvent, args }) => {
    const button = canvas.getByRole("button", { name: "提交需求" });
    await userEvent.click(button);
    await expect(args.onClick).toHaveBeenCalledTimes(1);
  },
});

export const Secondary = meta.story({
  args: {
    label: "重置表单",
    variant: "secondary",
  },
});

export const Destructive = meta.story({
  args: {
    label: "删除 Surface",
    variant: "destructive",
  },
});

export const LoadingState = meta.story({
  args: {
    label: "正在回传 Agent...",
    variant: "primary",
    loading: true,
  },
  play: async ({ canvas, args }) => {
    const button = canvas.getByRole("button");
    await expect(button).toBeDisabled();
    await expect(button).toHaveAttribute("aria-busy", "true");
    await expect(args.onClick).not.toHaveBeenCalled();
  },
});
