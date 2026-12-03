import { Text } from "@ui-atom/ui";
import preview from "../../../.storybook/preview";

const meta = preview.meta({
  title: "Atoms/Text",
  component: Text,
  tags: ["autodocs"],
  args: {
    content: "生成式 UI 原子文本示例",
    variant: "body",
  },
});

export const AllVariants = meta.story({
  render: () => (
    <div className="space-y-3 max-w-xl">
      <Text variant="heading" content="Heading · 区块小标题" />
      <Text
        variant="body"
        content="Body · 用于承载说明文字、表单上下文和 Agent 推送的状态摘要。"
      />
      <Text
        variant="caption"
        content="Caption · 辅助元信息，如更新时间戳或 Surface 标识。"
      />
      <Text
        variant="code"
        content='{"version":"1.0","updateDataModel":{"surfaceId":"req-1","path":"/form/title","value":"UI-Atom"}}'
      />
    </div>
  ),
});
