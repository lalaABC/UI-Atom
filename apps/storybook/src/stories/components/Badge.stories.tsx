import { Badge } from "@ui-atom/ui";
import preview from "../../../.storybook/preview";

const meta = preview.meta({
  title: "Atoms/Badge",
  component: Badge,
  tags: ["autodocs"],
  args: {
    label: "A2UI v1.0",
    tone: "info",
  },
});

export const TonePalette = meta.story({
  render: () => (
    <div className="flex flex-wrap items-center gap-2">
      <Badge label="Neutral" tone="neutral" />
      <Badge label="Info · 流式同步" tone="info" />
      <Badge label="Success · 已验证" tone="success" />
      <Badge label="Warning · 降级渲染" tone="warning" />
      <Badge label="Danger · 协议错误" tone="danger" />
    </div>
  ),
});
