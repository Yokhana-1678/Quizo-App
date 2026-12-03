"use client";

import { Button } from "@/components/Button";

/**
 * EmptyState
 * Clean placeholder for empty history, notifications, or search results.
 */
export function EmptyState({ icon: Icon, title, description, actionLabel, onAction }) {
  return (
    <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-border-strong bg-surface px-6 py-10 text-center">
      {Icon && (
        <div className="mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-subtle text-ink-secondary">
          <Icon className="h-7 w-7" />
        </div>
      )}
      <h3 className="text-[16px] font-bold text-ink">{title}</h3>
      {description && (
        <p className="mt-1.5 max-w-65 text-[13px] leading-relaxed text-ink-secondary">
          {description}
        </p>
      )}
      {actionLabel && onAction && (
        <div className="mt-4">
          <Button size="sm" variant="plum" onClick={onAction}>
            {actionLabel}
          </Button>
        </div>
      )}
    </div>
  );
}
