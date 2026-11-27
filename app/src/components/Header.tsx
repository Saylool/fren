"use client";

import Link from "next/link";
import { WalletButton } from "./WalletButton";

export default function Header() {
  return (
    <header className="sticky top-0 z-40 border-b border-line/60 bg-ink/90 backdrop-blur">
      <div className="mx-auto flex max-w-3xl items-center justify-between gap-3 px-4 py-3">
        <Link href="/" className="flex items-center gap-2">
          <Logo />
          <span className="text-xl font-bold tracking-tight">Fren</span>
          <span className="hidden rounded-md border border-accent/40 px-1.5 py-0.5 text-[11px] font-semibold uppercase tracking-wide text-accent sm:inline">
            devnet
          </span>
        </Link>
        <nav className="flex items-center gap-3">
          <Link href="/vaults" className="hidden text-sm text-muted hover:text-text sm:inline">
            My vaults
          </Link>
          <WalletButton />
        </nav>
      </div>
    </header>
  );
}

export function Logo({ size = 28 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden>
      <rect x="2" y="2" width="28" height="28" rx="8" fill="#13223f" stroke="#f6b73c" strokeWidth="2" />
      <circle cx="16" cy="16" r="7" fill="none" stroke="#f6b73c" strokeWidth="2.5" />
      <rect x="14.5" y="6" width="3" height="7" rx="1.5" fill="#f6b73c" />
    </svg>
  );
}
