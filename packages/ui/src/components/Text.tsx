import { cn } from "../utils/cn";

export type TextVariant = "body" | "heading" | "caption" | "code";

export interface TextProps {
  content: string;
  variant?: TextVariant;
  className?: string;
}

const variantClasses: Record<TextVariant, string> = {
  heading: "text-base font-semibold leading-snug tracking-tight text-ink",
  body: "text-sm leading-relaxed text-ink",
  caption: "text-xs leading-normal text-ink-secondary",
  code: "inline-block rounded-md border border-border bg-surface-muted px-1.5 py-0.5 font-mono text-xs text-ink",
};

export function Text({ content, variant = "body", className }: TextProps) {
  const classes = cn(variantClasses[variant], className);

  if (variant === "heading") {
    return (
      <h4 data-variant={variant} className={classes}>
        {content}
      </h4>
    );
  }

  if (variant === "code") {
    return (
      <code data-variant={variant} className={classes}>
        {content}
      </code>
    );
  }

  return (
    <p data-variant={variant} className={classes}>
      {content}
    </p>
  );
}
