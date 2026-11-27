"use client";

import { createContext, useCallback, useContext, useState, type ReactNode } from "react";
import { explorerTx } from "@/lib/config";

type Toast = { id: number; kind: "ok" | "err" | "info"; title: string; body?: string; sig?: string; sticky?: boolean };
type Ctx = { push: (t: Omit<Toast, "id">) => void };

const ToastCtx = createContext<Ctx>({ push: () => {} });
export const useToast = () => useContext(ToastCtx);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const push = useCallback((t: Omit<Toast, "id">) => {
    const id = Date.now() + Math.random();
    setToasts((xs) => [...xs.slice(-3), { ...t, id }]);
    if (!t.sticky) setTimeout(() => setToasts((xs) => xs.filter((x) => x.id !== id)), t.kind === "err" ? 12000 : 8000);
  }, []);

  return (
    <ToastCtx.Provider value={{ push }}>
      {children}
      <div className="pointer-events-none fixed inset-x-0 bottom-3 z-50 flex flex-col items-center gap-2 px-3">
        {toasts.map((t) => (
          <div
            key={t.id}
            role="status"
            className={`pointer-events-auto w-full max-w-md rounded-xl border px-4 py-3 shadow-xl backdrop-blur ${
              t.kind === "ok"
                ? "border-ok/50 bg-panel/95"
                : t.kind === "err"
                  ? "border-danger/60 bg-panel/95"
                  : "border-line bg-panel/95"
            }`}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className={`font-semibold ${t.kind === "ok" ? "text-ok" : t.kind === "err" ? "text-danger" : "text-text"}`}>
                  {t.title}
                </p>
                {t.body && <p className="mt-0.5 text-sm text-muted">{t.body}</p>}
                {t.sig && (
                  <a className="mt-1 inline-block text-sm text-accent underline" href={explorerTx(t.sig)} target="_blank" rel="noreferrer">
                    View on Solana Explorer ↗
                  </a>
                )}
              </div>
              <button
                aria-label="Dismiss"
                className="text-muted hover:text-text"
                onClick={() => setToasts((xs) => xs.filter((x) => x.id !== t.id))}
              >
                ×
              </button>
            </div>
          </div>
        ))}
      </div>
    </ToastCtx.Provider>
  );
}
