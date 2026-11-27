"use client";

import { useCallback, useState } from "react";
import { useConnection, useWallet } from "@solana/wallet-adapter-react";
import { SolanaMobileWalletAdapterWalletName } from "@solana-mobile/wallet-adapter-mobile";
import type { TransactionInstruction } from "@solana/web3.js";
import { FrenTxError, RPC_TIMEOUT_MS, decodeError, isDevnetRpc, sendIxs, withTimeout, type FrenErrorInfo } from "@/lib/fren";
import { useToast } from "./Toasts";

/** Wraps "build ixs → simulate → wallet sign → confirm" with busy state and toasts. */
export function useTx() {
  const { connection } = useConnection();
  const { publicKey, sendTransaction, signTransaction, wallet } = useWallet();
  const { push } = useToast();
  const [busy, setBusy] = useState<string | null>(null);

  const run = useCallback(
    async (
      key: string,
      label: string,
      build: () => Promise<TransactionInstruction[]>,
      opts: {
        onError?: (e: FrenErrorInfo) => boolean | void;
        /** Signature known (sign-only path: before broadcast). Persist it to guard against resubmits. */
        onSigned?: (p: { signature: string; lastValidBlockHeight: number }) => void;
        /** Right before the wallet opens (after simulation). Persist the attempt here so a lost wallet reply cannot lose it. */
        onBeforeWallet?: (p: { lastValidBlockHeight: number }) => void;
      } = {},
    ): Promise<string | null> => {
      if (!publicKey) {
        push({ kind: "err", title: "Connect a wallet first" });
        return null;
      }
      setBusy(key);
      let sent: string | undefined;
      try {
        // Refuse before the wallet opens if the app's RPC is not devnet.
        const devnet = await withTimeout(isDevnetRpc(connection), RPC_TIMEOUT_MS, "getGenesisHash").catch(() => true); // unreachable RPC: simulation will surface it
        if (!devnet) {
          push({ kind: "err", title: "Wrong network", body: "The app's RPC is not Solana devnet. Nothing was sent. Fix NEXT_PUBLIC_RPC_URL." });
          return null;
        }
        const ixs = await build();
        // Desktop wallets only sign; the app broadcasts on devnet itself, so the wallet's own network setting
        // (e.g. Phantom left on mainnet) cannot redirect the transaction. MWA keeps signAndSend on solana:devnet.
        const isMwa = wallet?.adapter.name === SolanaMobileWalletAdapterWalletName;
        const signTx = !isMwa && signTransaction ? signTransaction : undefined;
        const sig = await sendIxs(connection, publicKey, sendTransaction, ixs, {
          onSent: (s) => (sent = s),
          onSigned: (p) => {
            sent = p.signature;
            opts.onSigned?.(p);
          },
          onBeforeWallet: opts.onBeforeWallet,
          signTx,
        });
        push({ kind: "ok", title: `${label} confirmed`, sig });
        return sig;
      } catch (err) {
        const decoded = err instanceof FrenTxError ? err.info : decodeError(err);
        // Once the wallet handed back a signature, always keep the Explorer link.
        const info = { ...decoded, signature: decoded.signature ?? sent };
        const handled = opts.onError?.(info);
        if (handled) return null;
        if (info.name === "Unconfirmed") {
          // Not a failure: it may well land. Keep the Explorer link visible and say so.
          push({ kind: "info", title: `${label}: sent, awaiting confirmation`, body: info.message, sig: info.signature, sticky: true });
        } else if (info.name === "Expired") {
          push({ kind: "info", title: `${label}: expired, nothing happened`, body: info.message, sig: info.signature });
        } else {
          push({ kind: "err", title: `${label} failed: ${info.name}`, body: info.message, sig: info.signature });
        }
        return null;
      } finally {
        setBusy(null);
      }
    },
    [connection, publicKey, sendTransaction, signTransaction, wallet, push],
  );

  return { run, busy, publicKey, connection };
}
