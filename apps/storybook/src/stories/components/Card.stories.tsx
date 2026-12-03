import { expect } from "storybook/test";
import { Badge, Button, Card, Text } from "@ui-atom/ui";
import preview from "../../../.storybook/preview";

const meta = preview.meta({
  title: "Atoms/Card",
  component: Card,
  tags: ["autodocs"],
  args: {
    title: "需求确认单",
    description: "用于组织生成式表单与状态摘要的原子容器卡片",
  },
});

export const Default = meta.story({
  render: (args) => (
    <div className="max-w-lg">
      <Card {...args}>
        <div className="flex items-center gap-2">
          <Badge label="A2UI v1.0" tone="info" />
          <Badge label="已就绪" tone="success" />
        </div>
        <Text content="卡片内部支持任意嵌套原子组件，用于承载 Agent 生成的结构化区块。" />
        <div className="pt-1">
          <Button label="确认方案" variant="primary" />
        </div>
      </Card>
    </div>
  ),
  play: async ({ canvas }) => {
    await expect(canvas.getByText("需求确认单")).toBeInTheDocument();
    await expect(canvas.getByText("A2UI v1.0")).toBeInTheDocument();
  },
});

export const Minimal = meta.story({
  args: {
    title: "无副标题卡片",
    description: undefined,
  },
  render: (args) => (
    <div className="max-w-md">
      <Card {...args}>
        <Text content="仅展示标题与正文内容。" variant="caption" />
      </Card>
    </div>
  ),
});
