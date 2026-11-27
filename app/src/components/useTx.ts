"use client";

import { useCallback, useState } from "react";
import { useConnection, useWallet } from "@solana/wallet-adapter-react";
import type { TransactionInstruction } from "@solana/web3.js";
import { FrenTxError, decodeError, sendIxs, type FrenErrorInfo } from "@/lib/fren";
import { useToast } from "./Toasts";

/** Wraps "build ixs → simulate → wallet sign → confirm" with busy state and toasts. */
export function useTx() {
  const { connection } = useConnection();
  const { publicKey, sendTransaction } = useWallet();
  const { push } = useToast();
  const [busy, setBusy] = useState<string | null>(null);

  const run = useCallback(
    async (
      key: string,
      label: string,
      build: () => Promise<TransactionInstruction[]>,
      opts: { onError?: (e: FrenErrorInfo) => boolean | void } = {},
    ): Promise<string | null> => {
      if (!publicKey) {
        push({ kind: "err", title: "Connect a wallet first" });
        return null;
      }
      setBusy(key);
      let sent: string | undefined;
      try {
        const ixs = await build();
        const sig = await sendIxs(connection, publicKey, sendTransaction, ixs, { onSent: (s) => (sent = s) });
        push({ kind: "ok", title: `${label} confirmed`, sig });
        return sig;
      } catch (err) {
        const decoded = err instanceof FrenTxError ? err.info : decodeError(err);
        // Once the wallet handed back a signature, always keep the Explorer link.
        const info = { ...decoded, signature: decoded.signature ?? sent };
        const handled = opts.onError?.(info);
        if (!handled) push({ kind: "err", title: `${label} failed: ${info.name}`, body: info.message, sig: info.signature });
        return null;
      } finally {
        setBusy(null);
      }
    },
    [connection, publicKey, sendTransaction, push],
  );

  return { run, busy, publicKey, connection };
}
