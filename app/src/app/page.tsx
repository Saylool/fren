"use client";

import Link from "next/link";
import { useWallet } from "@solana/wallet-adapter-react";
import { Card } from "@/components/ui";
import { WalletButton } from "@/components/WalletButton";
import { PROGRAM_ID, explorerAddress, IDL_IS_PLACEHOLDER } from "@/lib/config";

const steps = [
  {
    title: "Lock your savings in a vault",
    body: "Pick a guardian key (your phone) and a recovery address. Both are fixed forever once the vault exists.",
  },
  {
    title: "Every withdrawal waits",
    body: "A withdrawal request only executes after the delay you chose — 30 seconds for the demo, 24 hours or more for real life.",
  },
  {
    title: "Your guardian can pull the brake",
    body: "If a thief requests a withdrawal, the guardian cancels it or rescues everything to your recovery address. The guardian can never send funds anywhere else.",
  },
];

export default function Home() {
  const { publicKey } = useWallet();
  return (
    <div className="space-y-8">
      <section className="pt-4 sm:pt-10">
        <p className="mb-3 text-sm font-semibold uppercase tracking-widest text-accent">The brake for your Solana savings</p>
        <h1 className="text-3xl font-bold leading-tight sm:text-5xl">
          Your wallet got drained? <span className="text-accent">Not with Fren</span> — every withdrawal waits, and your guardian can stop it.
        </h1>
        <div className="mt-7 flex flex-col gap-3 sm:flex-row sm:items-center">
          {publicKey ? (
            <>
              <Link href="/create" className="inline-flex min-h-12 items-center justify-center rounded-xl bg-accent px-6 text-base font-semibold text-accent-ink hover:brightness-110">
                Create vault
              </Link>
              <Link href="/vaults" className="inline-flex min-h-12 items-center justify-center rounded-xl border border-line bg-panel-2 px-6 text-base font-semibold hover:border-accent/60">
                My vaults
              </Link>
            </>
          ) : (
            <>
              <WalletButton />
              <span className="text-sm text-muted">Connect a devnet wallet to create a vault or open the ones you guard.</span>
            </>
          )}
        </div>
      </section>

      <section>
        <h2 className="mb-4 text-xl font-bold">How it works</h2>
        <ol className="grid gap-3 sm:grid-cols-3">
          {steps.map((s, i) => (
            <li key={s.title}>
              <Card className="h-full">
                <span className="mb-3 flex h-9 w-9 items-center justify-center rounded-full bg-accent font-bold text-accent-ink">{i + 1}</span>
                <h3 className="text-lg font-semibold">{s.title}</h3>
                <p className="mt-1 text-muted">{s.body}</p>
              </Card>
            </li>
          ))}
        </ol>
      </section>

      <Card>
        <h2 className="text-lg font-semibold">What Fren is not</h2>
        <p className="mt-1 text-muted">
          Not a wallet, and it cannot bring back funds that already left. It protects savings you put in the vault — and only if the
          guardian key lives on a different device and someone notices during the delay.
        </p>
      </Card>

      <div className="space-y-1 text-sm text-muted">
        <p>
          Program:{" "}
          <a className="font-mono text-text hover:text-accent" href={explorerAddress(PROGRAM_ID.toBase58())} target="_blank" rel="noreferrer">
            {PROGRAM_ID.toBase58()}
          </a>{" "}
          (devnet)
        </p>
        <p>
          Need devnet SOL?{" "}
          <a className="text-accent underline" href="https://faucet.solana.com" target="_blank" rel="noreferrer">
            faucet.solana.com
          </a>
        </p>
        {IDL_IS_PLACEHOLDER && <p className="text-danger">Dev build: using a placeholder IDL — run `npm run sync-idl` after the program is built.</p>}
      </div>
    </div>
  );
}
