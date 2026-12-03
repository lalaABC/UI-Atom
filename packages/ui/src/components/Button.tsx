import type { ReactNode } from "react";
import { cn } from "../utils/cn";

export type ButtonVariant = "primary" | "secondary" | "destructive";

export interface ButtonProps {
  label?: string;
  children?: ReactNode;
  variant?: ButtonVariant;
  disabled?: boolean;
  loading?: boolean;
  onClick?: () => void;
  type?: "button" | "submit" | "reset";
  className?: string;
}

const variantClasses: Record<ButtonVariant, string> = {
  primary:
    "bg-accent text-accent-foreground border border-transparent shadow-control hover:bg-accent-hover active:translate-y-px focus-visible:ring-accent/35",
  secondary:
    "bg-surface text-ink border border-border-strong shadow-control hover:bg-surface-subtle active:bg-surface-muted focus-visible:ring-accent/25",
  destructive:
    "bg-danger text-white border border-transparent shadow-control hover:bg-danger-hover active:translate-y-px focus-visible:ring-danger/35",
};

export function Button({
  label,
  children,
  variant = "primary",
  disabled = false,
  loading = false,
  onClick,
  type = "button",
  className,
}: ButtonProps) {
  const isDisabled = disabled || loading;

  const handleClick = () => {
    if (isDisabled) {
      return;
    }
    onClick?.();
  };

  return (
    <button
      type={type}
      disabled={isDisabled}
      aria-disabled={isDisabled || undefined}
      aria-busy={loading || undefined}
      data-variant={variant}
      onClick={handleClick}
      className={cn(
        "inline-flex h-9 items-center justify-center gap-2 rounded-lg px-3.5 text-sm font-medium leading-none transition-colors",
        "cursor-pointer select-none",
        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-offset-surface",
        "disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-50",
        variantClasses[variant],
        className,
      )}
    >
      {loading ? (
        <svg
          aria-hidden="true"
          className="h-3.5 w-3.5 shrink-0 animate-spin"
          viewBox="0 0 24 24"
          fill="none"
        >
          <circle
            className="opacity-25"
            cx="12"
            cy="12"
            r="10"
            stroke="currentColor"
            strokeWidth="3"
          />
          <path
            className="opacity-85"
            fill="currentColor"
            d="M4 12a8 8 0 0 1 8-8v3a5 5 0 0 0-5 5H4Z"
          />
        </svg>
      ) : null}
      <span>{children ?? label}</span>
    </button>
  );
}
