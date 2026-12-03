import { useId } from "react";
import type { ReactNode } from "react";
import { cn } from "../utils/cn";

export interface CardProps {
  title: string;
  description?: string;
  children?: ReactNode;
  className?: string;
}

export function Card({ title, description, children, className }: CardProps) {
  const titleId = useId();
  const hasChildren =
    children !== undefined && children !== null && typeof children !== "boolean";

  return (
    <section
      aria-labelledby={titleId}
      className={cn(
        "rounded-xl border border-border bg-surface p-5 text-ink shadow-card",
        className,
      )}
    >
      <header className="space-y-1">
        <h3
          id={titleId}
          className="text-base font-semibold leading-snug tracking-tight text-ink"
        >
          {title}
        </h3>
        {description ? (
          <p className="text-sm leading-relaxed text-ink-secondary">
            {description}
          </p>
        ) : null}
      </header>

      {hasChildren ? <div className="mt-4 space-y-3">{children}</div> : null}
    </section>
  );
}
