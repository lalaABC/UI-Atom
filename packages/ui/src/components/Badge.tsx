import { cn } from "../utils/cn";

export type BadgeTone = "neutral" | "info" | "success" | "warning" | "danger";

export interface BadgeProps {
  label: string;
  tone?: BadgeTone;
  className?: string;
}

const toneClasses: Record<BadgeTone, string> = {
  neutral: "border-border bg-surface-muted text-ink-secondary",
  info: "border-info-border bg-info-subtle text-info-ink",
  success: "border-success-border bg-success-subtle text-success-ink",
  warning: "border-warning-border bg-warning-subtle text-warning-ink",
  danger: "border-danger-border bg-danger-subtle text-danger-ink",
};

export function Badge({ label, tone = "neutral", className }: BadgeProps) {
  return (
    <span
      data-tone={tone}
      className={cn(
        "inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium leading-4 tracking-tight whitespace-nowrap",
        toneClasses[tone],
        className,
      )}
    >
      {label}
    </span>
  );
}
