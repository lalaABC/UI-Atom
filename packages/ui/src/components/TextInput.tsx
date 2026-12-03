import { useId } from "react";
import type { ChangeEvent } from "react";
import { cn } from "../utils/cn";

export interface TextInputProps {
  label: string;
  value?: string;
  onChange?: (value: string) => void;
  placeholder?: string;
  description?: string;
  error?: string;
  disabled?: boolean;
  required?: boolean;
  id?: string;
  name?: string;
  className?: string;
}

export function TextInput({
  label,
  value,
  onChange,
  placeholder,
  description,
  error,
  disabled = false,
  required = false,
  id,
  name,
  className,
}: TextInputProps) {
  const generatedId = useId();
  const inputId = id ?? generatedId;
  const descriptionId = `${inputId}-description`;
  const errorId = `${inputId}-error`;

  const hasDescription = Boolean(description);
  const hasError = Boolean(error);

  const describedBy =
    [hasDescription ? descriptionId : null, hasError ? errorId : null]
      .filter((part): part is string => part !== null)
      .join(" ") || undefined;

  const handleChange = (event: ChangeEvent<HTMLInputElement>) => {
    onChange?.(event.target.value);
  };

  return (
    <div className={cn("flex flex-col gap-1.5", className)}>
      <label
        htmlFor={inputId}
        className="text-sm font-medium leading-none text-ink"
      >
        {label}
        {required ? (
          <span aria-hidden="true" className="ml-0.5 text-danger">
            *
          </span>
        ) : null}
      </label>

      <input
        id={inputId}
        name={name}
        type="text"
        value={value}
        onChange={handleChange}
        placeholder={placeholder}
        disabled={disabled}
        required={required}
        aria-invalid={hasError ? true : undefined}
        aria-describedby={describedBy}
        className={cn(
          "h-9 w-full rounded-lg border bg-surface px-3 text-sm text-ink shadow-control transition-colors",
          "placeholder:text-ink-muted",
          "focus-visible:outline-none focus-visible:ring-2",
          "disabled:cursor-not-allowed disabled:bg-surface-muted disabled:text-ink-muted disabled:opacity-75",
          hasError
            ? "border-danger focus-visible:border-danger focus-visible:ring-danger/25"
            : "border-border-strong hover:border-ink-muted focus-visible:border-accent focus-visible:ring-accent/25",
        )}
      />

      {hasDescription ? (
        <p id={descriptionId} className="text-xs leading-normal text-ink-secondary">
          {description}
        </p>
      ) : null}

      {hasError ? (
        <p
          id={errorId}
          role="alert"
          className="text-xs font-medium leading-normal text-danger-ink"
        >
          {error}
        </p>
      ) : null}
    </div>
  );
}
