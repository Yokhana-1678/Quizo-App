"use client";

import { useState } from "react";
import { AlertCircle, Eye, EyeOff } from "lucide-react";

/**
 * Input
 * Matches Reference Images 2 & 3: soft rounded field with leading icon + vertical divider,
 * optional password visibility toggle, and accessible inline validation error.
 */
export function Input({
  label,
  icon: Icon = null,
  type = "text",
  error = "",
  helper = "",
  rightElement = null,
  className = "",
  inputClassName = "",
  id,
  ...props
}) {
  const [showPassword, setShowPassword] = useState(false);
  const isPassword = type === "password";
  const resolvedType = isPassword ? (showPassword ? "text" : "password") : type;

  return (
    <div className={`w-full ${className}`}>
      {label && (
        <label htmlFor={id} className="mb-1.5 block text-[13px] font-semibold text-ink">
          {label}
        </label>
      )}

      <div
        className={`flex min-h-13.5 items-center rounded-2xl border-[1.5px] px-4 transition duration-150 ${
          error ? "quizo-input-wrap-error" : "quizo-input-wrap"
        }`}
      >
        {Icon && (
          <Icon className="mr-3 h-5 w-5 shrink-0 text-ink-secondary" />
        )}

        <input
          id={id}
          type={resolvedType}
          className={`quizo-input-field w-full min-w-0 bg-transparent py-3 text-[15px] focus:outline-none ${inputClassName}`}
          aria-invalid={Boolean(error)}
          {...props}
        />

        {isPassword && (
          <button
            type="button"
            onClick={() => setShowPassword((prev) => !prev)}
            aria-label={showPassword ? "Hide password" : "Show password"}
            className="-mr-1.5 ml-1 flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-ink-secondary transition hover:bg-subtle hover:text-ink"
          >
            {showPassword ? <Eye className="h-5 w-5" /> : <EyeOff className="h-5 w-5" />}
          </button>
        )}

        {!isPassword && rightElement}
      </div>

      {error ? (
        <p className="mt-1.5 flex items-center gap-1.5 text-[12px] font-medium text-state-error">
          <AlertCircle className="h-3.5 w-3.5 shrink-0" />
          <span>{error}</span>
        </p>
      ) : helper ? (
        <p className="mt-1.5 text-[12px] text-ink-secondary">{helper}</p>
      ) : null}
    </div>
  );
}
