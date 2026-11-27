"use client";

import { useEffect, useState } from "react";
import type { Connection } from "@solana/web3.js";
import { fetchChainClock } from "@/lib/fren";

/**
 * Ticking "now" in chain time: local clock + offset sampled from the Clock sysvar (the value the
 * program compares unlock_ts against). `synced` stays false until one sample succeeded, so callers
 * never claim "Unlocked" from the phone clock alone.
 */
export function useChainNow(connection: Connection) {
  const [offset, setOffset] = useState<number | null>(null);
  const [local, setLocal] = useState(() => Math.floor(Date.now() / 1000));

  useEffect(() => {
    const t = setInterval(() => setLocal(Math.floor(Date.now() / 1000)), 500);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    let live = true;
    let timer: ReturnType<typeof setTimeout>;
    const sync = async () => {
      let ok = false;
      try {
        const chain = await fetchChainClock(connection);
        if (live) setOffset(chain - Math.floor(Date.now() / 1000));
        ok = true;
      } catch {
        /* keep previous offset */
      }
      // Retry fast until the first sample lands, then refresh every 30 s.
      if (live) timer = setTimeout(sync, ok ? 30000 : 3000);
    };
    sync();
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [connection]);

  return { now: local + (offset ?? 0), synced: offset !== null };
}
