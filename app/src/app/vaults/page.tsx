"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useConnection, useWallet } from "@solana/wallet-adapter-react";
import { Card, describeDelay, formatDuration, shortKey } from "@/components/ui";
import { WalletButton } from "@/components/WalletButton";
import { useChainNow } from "@/components/useChainNow";
import { lamportsToSol, listVaults, type VaultView } from "@/lib/fren";

export default function VaultsPage() {
  const { connection } = useConnection();
  const { publicKey } = useWallet();
  const [data, setData] = useState<{ owned: VaultView[]; guarded: VaultView[] } | null>(null);
  const [err, setErr] = useState("");
  const clock = useChainNow(connection);

  useEffect(() => {
    if (!publicKey) return;
    setData(null);
    setErr("");
    listVaults(connection, publicKey)
      .then(setData)
      .catch((e) => setErr(String(e?.message ?? e)));
  }, [connection, publicKey]);

  if (!publicKey)
    return (
      <Card className="text-center">
        <h1 className="text-2xl font-bold">My vaults</h1>
        <p className="mt-2 text-muted">Connect a wallet to see vaults you own or guard.</p>
        <div className="mt-5 flex justify-center">
          <WalletButton />
        </div>
      </Card>
    );

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-2xl font-bold sm:text-3xl">My vaults</h1>
        <Link href="/create" className="inline-flex min-h-11 items-center rounded-xl bg-accent px-4 font-semibold text-accent-ink">
          + New vault
        </Link>
      </div>
      {err && <Card className="border-danger/60 text-sm text-danger">Could not load vaults: {err}</Card>}
      {!data && !err && <Card className="animate-pulse text-muted">Searching devnet…</Card>}
      {data && (
        <>
          <Section title="Guarding" empty="You are not the guardian of any vault." vaults={data.guarded} clock={clock} highlight />
          <Section title="Owned" empty="You have no vaults yet." vaults={data.owned} clock={clock} />
        </>
      )}
    </div>
  );
}

function Section({
  title,
  empty,
  vaults,
  highlight,
  clock,
}: {
  title: string;
  empty: string;
  vaults: VaultView[];
  highlight?: boolean;
  clock: { now: number; synced: boolean };
}) {
  const { now, synced } = clock;
  const status = (p: NonNullable<VaultView["pending"]>) =>
    p.approved ? " · guardian approved" : !synced ? " · reading chain clock…" : p.unlockTs > now ? ` · unlocks in ${formatDuration(p.unlockTs - now)}` : " · unlocked";
  return (
    <section>
      <h2 className="mb-2 text-lg font-semibold text-muted">{title}</h2>
      {vaults.length === 0 ? (
        <p className="text-sm text-muted">{empty}</p>
      ) : (
        <ul className="space-y-2">
          {vaults.map((v) => (
            <li key={v.address.toBase58()}>
              <Link href={`/vault/${v.address.toBase58()}`}>
                <Card className={`transition hover:border-accent/60 ${highlight && v.pending ? "border-danger/60" : ""}`}>
                  <div className="flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="font-mono text-sm">{shortKey(v.address.toBase58(), 6)}</p>
                      <p className="text-sm text-muted">Delay {describeDelay(v.delaySecs)}</p>
                    </div>
                    <p className="shrink-0 text-xl font-bold tabular-nums">{lamportsToSol(v.withdrawable).toFixed(3)} SOL</p>
                  </div>
                  {v.pending && (
                    <p className="mt-2 text-sm font-semibold text-danger">
                      Pending: {lamportsToSol(v.pending.amount)} SOL → {shortKey(v.pending.destination.toBase58())}
                      {status(v.pending)}
                    </p>
                  )}
                </Card>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
