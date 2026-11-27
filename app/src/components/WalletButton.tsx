"use client";

import dynamic from "next/dynamic";

// Rendered client-side only: the button depends on wallets detected in the browser.
export const WalletButton = dynamic(
  async () => (await import("@solana/wallet-adapter-react-ui")).WalletMultiButton,
  { ssr: false, loading: () => <div className="h-11 w-36 rounded-xl bg-panel-2" /> },
);
