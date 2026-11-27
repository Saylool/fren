"use client";

import { useState, type ButtonHTMLAttributes, type ReactNode } from "react";
import { explorerAddress } from "@/lib/config";

export function shortKey(k: string, n = 4) {
  return k.length > 2 * n + 1 ? `${k.slice(0, n)}…${k.slice(-n)}` : k;
}

export function Card({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <section className={`rounded-2xl border border-line bg-panel p-5 ${className}`}>{children}</section>;
}

type BtnProps = ButtonHTMLAttributes<HTMLButtonElement> & { variant?: "primary" | "secondary" | "danger" | "ghost"; busy?: boolean };
export function Button({ variant = "primary", busy, className = "", children, disabled, ...rest }: BtnProps) {
  const styles = {
    primary: "bg-accent text-accent-ink hover:brightness-110",
    secondary: "border border-line bg-panel-2 text-text hover:border-accent/60",
    danger: "bg-danger text-ink hover:brightness-110",
    ghost: "text-muted hover:text-text",
  }[variant];
  return (
    <button
      {...rest}
      disabled={disabled || busy}
      className={`inline-flex min-h-12 items-center justify-center gap-2 rounded-xl px-5 py-3 text-base font-semibold transition disabled:cursor-not-allowed disabled:opacity-45 ${styles} ${className}`}
    >
      {busy && <span className="h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent" />}
      {children}
    </button>
  );
}

export function Address({ value, label, full = false }: { value: string; label?: string; full?: boolean }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="flex min-w-0 items-center justify-between gap-2">
      {label && <span className="shrink-0 text-sm text-muted">{label}</span>}
      <span className="flex min-w-0 items-center gap-2">
        <a
          href={explorerAddress(value)}
          target="_blank"
          rel="noreferrer"
          className={`font-mono text-sm hover:text-accent ${full ? "break-all" : "truncate"}`}
          title={value}
        >
          {full ? value : shortKey(value, 5)}
        </a>
        <button
          type="button"
          onClick={() => {
            navigator.clipboard?.writeText(value);
            setCopied(true);
            setTimeout(() => setCopied(false), 1200);
          }}
          className="shrink-0 rounded-md border border-line px-2 py-0.5 text-xs text-muted hover:text-text"
        >
          {copied ? "Copied" : "Copy"}
        </button>
      </span>
    </div>
  );
}

export function formatDuration(totalSecs: number) {
  const s = Math.max(0, Math.floor(totalSecs));
  const d = Math.floor(s / 86400);
  const h = Math.floor((s % 86400) / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  if (d > 0) return `${d}d ${h}h ${m}m`;
  if (h > 0) return `${h}h ${String(m).padStart(2, "0")}m ${String(sec).padStart(2, "0")}s`;
  return `${String(m).padStart(2, "0")}:${String(sec).padStart(2, "0")}`;
}

export function describeDelay(secs: number) {
  if (secs < 60) return `${secs} seconds`;
  if (secs < 3600) return `${Math.round(secs / 60)} minutes`;
  if (secs < 86400) return `${+(secs / 3600).toFixed(1)} hours`;
  return `${+(secs / 86400).toFixed(1)} days`;
}
