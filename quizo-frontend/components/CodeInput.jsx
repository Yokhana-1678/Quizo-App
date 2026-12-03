"use client";

import { useRef } from "react";
import { triggerHaptic } from "@/lib/device";

/**
 * CodeInput
 * 6-digit OTP / Session Code input with separate boxes, auto-focus, backspace
 * navigation, and full-code paste support.
 * Supports "highlighted" (Home screen navy/soft-blue boxes with orange active focus),
 * "surface", and "lime" variants.
 */
export function CodeInput({
  value = "",
  onChange,
  length = 6,
  variant = "highlighted",
  error = "",
  disabled = false,
  onComplete,
}) {
  const refs = useRef([]);
  const digits = Array.from({ length }, (_, idx) => value[idx] || "");

  const updateValue = (nextDigits) => {
    const joined = nextDigits.join("").slice(0, length);
    onChange?.(joined);
    if (joined.length === length) {
      onComplete?.(joined);
    }
  };

  const handleChange = (idx, raw) => {
    const clean = raw.replace(/\D/g, "");
    if (!clean) {
      const next = [...digits];
      next[idx] = "";
      updateValue(next);
      return;
    }

    if (clean.length > 1) {
      const next = [...digits];
      for (let i = 0; i < clean.length && idx + i < length; i++) {
        next[idx + i] = clean[i];
      }
      triggerHaptic("light");
      updateValue(next);
      const focusIdx = Math.min(idx + clean.length, length - 1);
      refs.current[focusIdx]?.focus();
      return;
    }

    const next = [...digits];
    next[idx] = clean;
    triggerHaptic("light");
    updateValue(next);
    if (idx < length - 1) {
      refs.current[idx + 1]?.focus();
    }
  };

  const handleKeyDown = (idx, e) => {
    if (e.key === "Backspace") {
      if (digits[idx]) {
        const next = [...digits];
        next[idx] = "";
        updateValue(next);
      } else if (idx > 0) {
        const next = [...digits];
        next[idx - 1] = "";
        updateValue(next);
        refs.current[idx - 1]?.focus();
      }
    } else if (e.key === "ArrowLeft" && idx > 0) {
      refs.current[idx - 1]?.focus();
    } else if (e.key === "ArrowRight" && idx < length - 1) {
      refs.current[idx + 1]?.focus();
    }
  };

  const handlePaste = (e) => {
    const pasted = e.clipboardData?.getData("text")?.replace(/\D/g, "") || "";
    if (!pasted) return;
    e.preventDefault();
    const next = Array.from({ length }, (_, i) => pasted[i] || "");
    triggerHaptic("medium");
    updateValue(next);
    const focusIdx = Math.min(pasted.length, length - 1);
    refs.current[focusIdx]?.focus();
  };

  const isHighlighted = variant === "highlighted";
  const boxStyle = isHighlighted
    ? "home-code-box"
    : variant === "lime"
      ? "quizo-code-lime shadow-sm"
      : "quizo-code-surface";

  return (
    <div className="w-full">
      <div
        className={`grid gap-2 ${length === 4 ? "grid-cols-4" : "grid-cols-6"}`}
        onPaste={handlePaste}
      >
        {digits.map((digit, idx) => (
          <input
            key={idx}
            ref={(el) => {
              refs.current[idx] = el;
            }}
            type="text"
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={length}
            disabled={disabled}
            value={digit}
            aria-label={`Digit ${idx + 1} of ${length}`}
            placeholder="•"
            onChange={(e) => handleChange(idx, e.target.value)}
            onKeyDown={(e) => handleKeyDown(idx, e)}
            onFocus={(e) => e.target.select()}
            className={
              isHighlighted
                ? `num-tabular h-14 w-full text-center text-[22px] font-bold sm:text-[24px] focus:outline-none ${boxStyle} ${
                    digit ? "is-filled" : ""
                  } ${error ? "is-error" : ""}`
                : `num-tabular h-13 w-full rounded-xl border text-center text-[20px] font-bold transition duration-150 focus:outline-none ${boxStyle} ${
                    error ? "quizo-code-error" : ""
                  }`
            }
          />
        ))}
      </div>
      {error && (
        <p className="mt-2 text-[13px] font-semibold text-[#E5484D]">{error}</p>
      )}
    </div>
  );
}
