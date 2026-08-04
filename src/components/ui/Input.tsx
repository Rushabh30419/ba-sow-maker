"use client";

import React from "react";

interface InputProps extends Omit<React.InputHTMLAttributes<HTMLInputElement>, "id"> {
  label?: string;
  hint?: string;
  error?: string;
  id: string;
}

export default function Input({
  label,
  hint,
  error,
  id,
  required,
  className = "",
  ...props
}: InputProps) {
  return (
    <div className="flex flex-col gap-1.5">
      {label && (
        <label
          htmlFor={id}
          className="text-sm font-medium text-primary"
        >
          {label}
          {required && <span className="text-[var(--danger)] ml-0.5" aria-hidden="true">*</span>}
        </label>
      )}
      {hint && !error && (
        <p className="text-xs text-muted">{hint}</p>
      )}
      <input
        id={id}
        aria-invalid={!!error}
        aria-describedby={error ? `${id}-error` : hint ? `${id}-hint` : undefined}
        className={`input-base ${error ? "!border-[var(--danger)] focus:!ring-[var(--danger)]/20" : ""} ${className}`}
        required={required}
        {...props}
      />
      {error && (
        <p id={`${id}-error`} className="text-xs text-[var(--danger)]" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
