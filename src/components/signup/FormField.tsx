"use client";

// Sign-up form field: same look as `Field` in ../ui, but wires the control to its hint / error with
// aria-describedby + aria-invalid so screen readers read the error with the field. The error is also
// announced as it appears (role="alert").

import type { ReactNode } from "react";

export interface FieldControlProps {
  id: string;
  "aria-describedby"?: string;
  "aria-invalid"?: true;
  "aria-required"?: true;
}

export function FormField({
  id,
  label,
  required,
  hint,
  error,
  children,
}: {
  id: string;
  label: string;
  required?: boolean;
  hint?: ReactNode;
  error?: string | null;
  children: (control: FieldControlProps) => ReactNode;
}) {
  const hintId = `${id}-hint`;
  const errorId = `${id}-error`;
  const describedBy = error ? errorId : hint ? hintId : undefined;
  return (
    <div className="block text-sm">
      {/* The "*" sits outside <label> so the field's accessible name stays exactly the label text
          (screen readers get "required" from aria-required instead). */}
      <div className="mb-1.5 text-[0.8125rem] font-semibold tracking-[0.01em] text-foreground-2">
        <label htmlFor={id}>{label}</label>
        {required && <span aria-hidden="true"> *</span>}
      </div>
      {children({ id, "aria-describedby": describedBy, "aria-invalid": error ? true : undefined, "aria-required": required ? true : undefined })}
      {hint && !error && (
        <span id={hintId} className="mt-1.5 block text-[0.8125rem] leading-snug text-muted-foreground">
          {hint}
        </span>
      )}
      {error && (
        <span id={errorId} role="alert" className="mt-1.5 block animate-fade-in text-[0.8125rem] font-medium text-danger">
          {error}
        </span>
      )}
    </div>
  );
}
