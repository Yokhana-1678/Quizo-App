"use client";

import { createContext, useCallback, useContext, useState } from "react";
import { AlertTriangle, CheckCircle2, Info, X, XCircle } from "lucide-react";

const ToastContext = createContext({
  toast: () => {},
});

const VARIANT_CONFIG = {
  info: {
    icon: Info,
    style: "bg-surface text-ink border-border-subtle",
    iconColor: "text-state-info",
  },
  success: {
    icon: CheckCircle2,
    style: "bg-surface text-ink border-state-success/30",
    iconColor: "text-state-success",
  },
  warning: {
    icon: AlertTriangle,
    style: "bg-surface text-ink border-state-warning/35",
    iconColor: "text-state-warning",
  },
  error: {
    icon: XCircle,
    style: "bg-surface text-ink border-state-error/35",
    iconColor: "text-state-error",
  },
};

export function ToastProvider({ children }) {
  const [items, setItems] = useState([]);

  const dismiss = useCallback((id) => {
    setItems((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const toast = useCallback(
    ({ title, description, variant = "info", duration = 2800 }) => {
      const id = `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      setItems((prev) => [...prev.slice(-2), { id, title, description, variant }]);
      setTimeout(() => dismiss(id), duration);
    },
    [dismiss]
  );

  return (
    <ToastContext.Provider value={{ toast }}>
      {children}
      {/* Mobile-friendly floating toast stack */}
      <div
        aria-live="polite"
        className="pointer-events-none fixed inset-x-0 top-3 z-50 mx-auto flex max-w-107.5 flex-col gap-2 px-4 safe-top"
      >
        {items.map((item) => {
          const cfg = VARIANT_CONFIG[item.variant] || VARIANT_CONFIG.info;
          const Icon = cfg.icon;
          return (
            <div
              key={item.id}
              className={`pointer-events-auto animate-fade-up flex items-start gap-3 rounded-2xl border px-3.5 py-3 shadow-float ${cfg.style}`}
            >
              <Icon className={`mt-0.5 h-5 w-5 shrink-0 ${cfg.iconColor}`} />
              <div className="min-w-0 flex-1">
                {item.title && <p className="text-[13px] font-semibold leading-snug">{item.title}</p>}
                {item.description && (
                  <p className="mt-0.5 text-[12px] text-ink-secondary">{item.description}</p>
                )}
              </div>
              <button
                type="button"
                onClick={() => dismiss(item.id)}
                aria-label="Dismiss notification"
                className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-ink-muted transition hover:bg-subtle"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  return useContext(ToastContext);
}
