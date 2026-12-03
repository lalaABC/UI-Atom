import { expect } from "storybook/test";
import { UnknownFallback } from "@ui-atom/ui";
import preview from "../../../.storybook/preview";

const meta = preview.meta({
  title: "Atoms/UnknownFallback",
  component: UnknownFallback,
  tags: ["autodocs"],
  args: {
    componentType: "SparklineChart",
    elementId: "chart-metric-01",
    reason: "未在 appCatalog 白名单中注册，已触发安全占位降级以防止白屏。",
    rawProps: {
      series: [12, 18, 26, 22, 35],
      unit: "ms",
    },
  },
});

export const UnregisteredComponent = meta.story({
  render: (args) => (
    <div className="max-w-lg">
      <UnknownFallback {...args} />
    </div>
  ),
  play: async ({ canvas }) => {
    const box = canvas.getByTestId("unknown-component-fallback");
    await expect(box).toHaveAttribute("role", "status");
    await expect(box).toHaveTextContent("SparklineChart");
  },
});
