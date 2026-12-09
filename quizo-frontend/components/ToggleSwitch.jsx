"use client";

import { triggerHaptic } from "@/lib/device";

/**
 * ToggleSwitch
 * Accessible mobile switch with >=44px tap target for Settings preferences.
 */
export function ToggleSwitch({
  label,
  description,
  checked = false,
  onChange,
  icon: Icon = null,
}) {
  const handleToggle = () => {
    triggerHaptic("light");
    onChange?.(!checked);
  };

  return (
    <div className="flex min-h-14 items-center justify-between gap-3 py-2">
      <div className="flex min-w-0 items-center gap-3">
        {Icon && (
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-subtle text-ink">
            <Icon className="h-4.5 w-4.5" />
          </div>
        )}
        <div className="min-w-0">
          <p className="text-[14px] font-semibold text-ink">{label}</p>
          {description && <p className="text-[12px] text-ink-secondary">{description}</p>}
        </div>
      </div>

      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={label}
        onClick={handleToggle}
        className={`relative inline-flex h-8 w-14 shrink-0 cursor-pointer items-center rounded-full p-1 transition-colors duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#113B8B] ${
          checked ? "bg-[#0A1D4D] dark:bg-[#FF7A00]" : "bg-switch-off"
        }`}
      >
        <span
          className={`h-6 w-6 rounded-full bg-white shadow-sm transition-transform duration-200 ${
            checked ? "translate-x-6" : "translate-x-0"
          }`}
        />
      </button>
    </div>
  );
}
