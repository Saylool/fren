"use client";

import { Buffer } from "buffer";
import { useMemo, type ReactNode } from "react";
import { ConnectionProvider, WalletProvider } from "@solana/wallet-adapter-react";
import { WalletModalProvider } from "@solana/wallet-adapter-react-ui";
import { WalletAdapterNetwork } from "@solana/wallet-adapter-base";
import { SolflareWalletAdapter } from "@solana/wallet-adapter-wallets";
import {
  SolanaMobileWalletAdapter,
  createDefaultAddressSelector,
  createDefaultAuthorizationResultCache,
  createDefaultWalletNotFoundHandler,
} from "@solana-mobile/wallet-adapter-mobile";
import { RPC_URL } from "@/lib/config";
import { ToastProvider } from "./Toasts";

// Anchor + web3.js expect a global Buffer in the browser.
if (typeof window !== "undefined" && !(window as unknown as { Buffer?: unknown }).Buffer) {
  (window as unknown as { Buffer: typeof Buffer }).Buffer = Buffer;
}

export default function Providers({ children }: { children: ReactNode }) {
  const wallets = useMemo(() => {
    if (typeof window === "undefined") return [];
    return [
      // Android Chrome: Mobile Wallet Adapter opens Phantom / Solflare / Seed Vault on the phone.
      new SolanaMobileWalletAdapter({
        addressSelector: createDefaultAddressSelector(),
        appIdentity: { name: "Fren", uri: window.location.origin, icon: "/icon.svg" },
        authorizationResultCache: createDefaultAuthorizationResultCache(),
        chain: "solana:devnet",
        onWalletNotFound: createDefaultWalletNotFoundHandler(),
      }),
      // Phantom, Backpack etc. register themselves through Wallet Standard; Solflare added explicitly.
      // Network pinned: without it the Solflare SDK defaults to mainnet-beta for its own send path.
      new SolflareWalletAdapter({ network: WalletAdapterNetwork.Devnet }),
    ];
  }, []);

  return (
    <ConnectionProvider endpoint={RPC_URL} config={{ commitment: "confirmed" }}>
      <WalletProvider wallets={wallets} autoConnect>
        <WalletModalProvider>
          <ToastProvider>{children}</ToastProvider>
        </WalletModalProvider>
      </WalletProvider>
    </ConnectionProvider>
  );
}
