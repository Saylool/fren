"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { PublicKey } from "@solana/web3.js";
import { Button, Card, describeDelay } from "@/components/ui";
import { WalletButton } from "@/components/WalletButton";
import { useTx } from "@/components/useTx";
import { explorerTx } from "@/lib/config";
import { checkSentTx, initVaultIxs, lamportsToSol, recipientRentCheck, solToLamports, vaultPda } from "@/lib/fren";
import { BN } from "@anchor-lang/core";
import {
  clearAttemptId, clearPendingCreate, loadAttemptId, loadPendingCreate, saveAttemptId, savePendingCreate, type PendingCreate,
} from "@/lib/pendingCreate";

const PRESETS = [
  { label: "30 s (demo)", secs: 30 },
  { label: "1 hour", secs: 3600 },
  { label: "24 hours", secs: 86400 },
  { label: "7 days", secs: 7 * 86400 },
];
const MIN_DELAY = 10;
const MAX_DELAY = 30 * 86400;

function parseKey(s: string): PublicKey | null {
  try {
    const k = new PublicKey(s.trim());
    return k;
  } catch {
    return null;
  }
}

const inputCls =
  "w-full rounded-xl border border-line bg-panel-2 px-4 py-3 font-mono text-[15px] text-text placeholder:text-muted/60 focus:border-accent focus:outline-none";

export default function CreatePage() {
  const router = useRouter();
  const { run, busy, publicKey, connection } = useTx();
  const [guardian, setGuardian] = useState("");
  const [recovery, setRecovery] = useState("");
  const [preset, setPreset] = useState<number | "custom">(30);
  const [customVal, setCustomVal] = useState("90");
  const [customUnit, setCustomUnit] = useState<1 | 60 | 3600 | 86400>(1);
  const [deposit, setDeposit] = useState("0.5");
  const [confirmed, setConfirmed] = useState(false);

  const delaySecs = preset === "custom" ? Math.round(Number(customVal) * customUnit) : preset;
  const g = parseKey(guardian);
  const r = parseKey(recovery);
  const dep = Number(deposit || 0);

  const errors = useMemo(() => {
    const e: Record<string, string> = {};
    if (guardian && !g) e.guardian = "Not a valid Solana address.";
    else if (g && g.equals(PublicKey.default)) e.guardian = "That is the empty default address; the program rejects it.";
    else if (g && !PublicKey.isOnCurve(g.toBytes()))
      e.guardian = "This is a program address (PDA), not a wallet: no wallet can sign as it, so the guardian buttons would never work.";
    else if (g && publicKey && g.equals(publicKey)) e.guardian = "The guardian must be a different key from the wallet you are using now.";
    if (recovery && !r) e.recovery = "Not a valid Solana address.";
    else if (r && r.equals(PublicKey.default)) e.recovery = "That is the empty default address; the program rejects it.";
    else if (r && publicKey && r.equals(publicKey)) e.recovery = "Use a separate, safe address — not the wallet that could be stolen.";
    if (!Number.isFinite(delaySecs) || delaySecs < MIN_DELAY || delaySecs > MAX_DELAY) e.delay = "Delay must be between 10 seconds and 30 days.";
    if (!Number.isFinite(dep) || dep < 0) e.deposit = "Enter an amount in SOL (0 or more).";
    return e;
  }, [guardian, recovery, g, r, publicKey, delaySecs, dep]);

  // The permanent-address confirmation only covers the exact values that were on screen.
  const pkStr = publicKey?.toBase58() ?? "";
  const gStr = g?.toBase58() ?? "";
  const rStr = r?.toBase58() ?? "";
  useEffect(() => setConfirmed(false), [pkStr, gStr, rStr]);

  // An empty recovery address can only receive a transfer that leaves it rent-exempt.
  const [recoveryRent, setRecoveryRent] = useState<{ balance: number; rentMin: number } | null>(null);
  useEffect(() => {
    setRecoveryRent(null);
    if (!rStr) return;
    let live = true;
    recipientRentCheck(connection, new PublicKey(rStr), 0)
      .then((c) => live && setRecoveryRent({ balance: c.balance, rentMin: c.rentMin }))
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [connection, rStr]);
  const recoveryUnfunded = !!recoveryRent && recoveryRent.balance < recoveryRent.rentMin;
  const smallRescueRisk = recoveryUnfunded && solToLamports(dep) < recoveryRent!.rentMin * 2;

  const ready = publicKey && g && r && Object.keys(errors).length === 0 && confirmed;

  /**
   * A create that was signed/sent but not confirmed. Re-submitting blindly could make a second vault + deposit.
   * Persisted per owner (localStorage) BEFORE broadcast, so neither a lost send reply nor a reload drops it.
   */
  const [pendingCreate, setPendingCreateState] = useState<PendingCreate | null>(null);
  const [checking, setChecking] = useState(false);
  const [checkMsg, setCheckMsg] = useState("");
  const setPending = (p: PendingCreate | null, owner: string) => {
    setPendingCreateState(p);
    if (p) savePendingCreate(p);
    else clearPendingCreate(owner);
  };

  /** true = safe to submit a new create; false = do not (landed → navigated, expired/failed → cleared, or still pending). */
  async function resolvePending(p: PendingCreate | null = pendingCreate): Promise<boolean> {
    if (!p) return true;
    setChecking(true);
    try {
      const res = await checkSentTx(connection, p.sig, new PublicKey(p.vault), p.lastValidBlockHeight);
      if (res.state === "landed") {
        setPending(null, p.owner);
        clearAttemptId(p.owner);
        attemptRef.current = null;
        router.push(`/vault/${p.vault}`);
        return false;
      }
      if (res.state === "failed") {
        setPending(null, p.owner);
        setCheckMsg(`The first attempt failed on-chain (${res.err?.name}). Nothing was created; you can submit again.`);
        return false;
      }
      if (res.state === "expired") {
        setPending(null, p.owner);
        setCheckMsg("The first attempt expired without landing (its blockhash is past its last valid block). Nothing was created; you can submit again.");
        return false;
      }
      setCheckMsg(
        p.lastValidBlockHeight
          ? `Still pending: it can land until block height ${p.lastValidBlockHeight} (about a minute after sending). Check again shortly.`
          : "Devnet does not know the first transaction yet. Wait ~1 minute and check again.",
      );
      return false;
    } catch (e) {
      // RPC down or timed out: the pending record stays, the card keeps a "Check status again" button.
      setCheckMsg(`Could not check right now (${String((e as Error).message ?? e).slice(0, 80)}). Nothing is lost; check status again in a moment.`);
      return false;
    } finally {
      setChecking(false);
    }
  }

  // Restore a pending create after a reload / wallet reconnect and check it once.
  useEffect(() => {
    if (!pkStr) return setPendingCreateState(null);
    const p = loadPendingCreate(pkStr);
    setPendingCreateState(p);
    if (p) void resolvePending(p);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pkStr]);

  /** vault_id of the current attempt (in-memory copy, in case storage is unavailable). */
  const attemptRef = useRef<{ owner: string; id: string } | null>(null);

  async function submit() {
    if (!publicKey || !g || !r) return;
    const owner = publicKey.toBase58();
    // Re-read storage: another tab may have started an attempt since this one loaded.
    const stored = loadPendingCreate(owner) ?? (pendingCreate?.owner === owner ? pendingCreate : null);
    if (stored) {
      setPendingCreateState(stored);
      if (!(await resolvePending(stored))) return;
    }
    setCheckMsg("");
    // Same vault_id for every retry of this create → same PDA → never a second vault.
    const vaultId =
      stored?.vaultId ?? (attemptRef.current?.owner === owner ? attemptRef.current.id : null) ?? loadAttemptId(owner) ?? String(Date.now());
    attemptRef.current = { owner, id: vaultId };
    saveAttemptId(owner, vaultId);
    const vault = vaultPda(publicKey, new BN(vaultId));
    const vaultStr = vault.toBase58();
    // A reused id whose vault already exists means an earlier attempt landed: go there instead of failing.
    try {
      if ((await checkSentTx(connection, undefined, vault)).state === "landed") {
        clearAttemptId(owner);
        attemptRef.current = null;
        router.push(`/vault/${vaultStr}`);
        return;
      }
    } catch (e) {
      setCheckMsg(`Could not reach devnet (${String((e as Error).message ?? e).slice(0, 80)}). Nothing was sent; try again.`);
      return;
    }
    const base = { owner, vault: vaultStr, vaultId, at: Date.now() };
    let current: PendingCreate = base;
    const sig = await run(
      "create",
      "Vault creation",
      async () => (await initVaultIxs(connection, publicKey, { guardian: g, recovery: r, delaySecs, depositSol: dep, vaultId })).ixs,
      {
        // Persisted BEFORE the wallet opens (MWA may never return a signature).
        onBeforeWallet: ({ lastValidBlockHeight }) => setPending((current = { ...base, lastValidBlockHeight }), owner),
        onSigned: ({ signature, lastValidBlockHeight }) => setPending((current = { ...current, sig: signature, lastValidBlockHeight }), owner),
        onError: (e) => {
          // Only "Unconfirmed" keeps the guard; any definite outcome (rejected, failed, expired) clears it.
          // The attempt id is kept either way, so the next try targets the same PDA.
          if (e.name !== "Unconfirmed") setPending(null, owner);
          else {
            current = { ...current, sig: e.signature ?? current.sig, lastValidBlockHeight: e.lastValidBlockHeight ?? current.lastValidBlockHeight };
            setPending(current, owner);
            // No signature (ambiguous MWA reply): ask devnet about the PDA right away.
            if (!current.sig) void resolvePending(current);
          }
          if (e.name === "Expired") setCheckMsg("The transaction expired without landing. Nothing was created; you can submit again.");
          return false;
        },
      },
    );
    if (sig) {
      setPending(null, owner);
      clearAttemptId(owner);
      attemptRef.current = null;
      router.push(`/vault/${vaultStr}`);
    }
  }

  if (!publicKey) {
    return (
      <Card className="text-center">
        <h1 className="text-2xl font-bold">Create a vault</h1>
        <p className="mt-2 text-muted">Connect the wallet that will own the vault. It pays the small devnet fee.</p>
        <div className="mt-5 flex justify-center">
          <WalletButton />
        </div>
      </Card>
    );
  }

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold sm:text-3xl">Create a vault</h1>
        <p className="mt-1 text-muted">These settings are permanent. Fren has no &quot;edit&quot; button — that is the point.</p>
      </div>

      <Card className="space-y-5">
        <Field label="Guardian address" hint="Your second key, ideally a wallet on your phone. It can only cancel, approve early, or rescue to the recovery address." error={errors.guardian}>
          <input className={inputCls} value={guardian} onChange={(e) => setGuardian(e.target.value)} placeholder="Paste the guardian wallet address" autoComplete="off" spellCheck={false} />
        </Field>

        <Field label="Recovery address" hint="Where the guardian's rescue sends everything. A cold wallet or another safe address you control." error={errors.recovery}>
          <input className={inputCls} value={recovery} onChange={(e) => setRecovery(e.target.value)} placeholder="Paste the recovery address" autoComplete="off" spellCheck={false} />
          {recoveryUnfunded && !errors.recovery && (
            <div className={`mt-2 rounded-xl border px-3 py-2 text-sm ${smallRescueRisk ? "border-danger/60 bg-danger/10" : "border-accent/40 bg-accent/10"}`}>
              <b className={smallRescueRisk ? "text-danger" : "text-accent"}>This recovery address is empty.</b> Solana only lets a transfer into an empty
              address go through if it leaves at least {lamportsToSol(recoveryRent!.rentMin)} SOL there, so a small rescue would be refused.{" "}
              <b>Fix:</b> send ~0.001 SOL to the recovery address once (before or after creating the vault).
            </div>
          )}
        </Field>

        <Field label="Withdrawal delay" hint={`Every withdrawal waits ${Number.isFinite(delaySecs) ? describeDelay(delaySecs) : "—"} before it can execute.`} error={errors.delay}>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
            {PRESETS.map((p) => (
              <button
                key={p.secs}
                type="button"
                onClick={() => setPreset(p.secs)}
                className={`min-h-11 rounded-xl border px-3 text-sm font-semibold ${preset === p.secs ? "border-accent bg-accent/15 text-accent" : "border-line bg-panel-2 text-text"}`}
              >
                {p.label}
              </button>
            ))}
            <button
              type="button"
              onClick={() => setPreset("custom")}
              className={`min-h-11 rounded-xl border px-3 text-sm font-semibold ${preset === "custom" ? "border-accent bg-accent/15 text-accent" : "border-line bg-panel-2 text-text"}`}
            >
              Custom
            </button>
          </div>
          {preset === "custom" && (
            <div className="mt-2 flex gap-2">
              <input className={inputCls} inputMode="decimal" value={customVal} onChange={(e) => setCustomVal(e.target.value)} />
              <select
                className="rounded-xl border border-line bg-panel-2 px-3 text-text"
                value={customUnit}
                onChange={(e) => setCustomUnit(Number(e.target.value) as 1 | 60 | 3600 | 86400)}
              >
                <option value={1}>seconds</option>
                <option value={60}>minutes</option>
                <option value={3600}>hours</option>
                <option value={86400}>days</option>
              </select>
            </div>
          )}
        </Field>

        <Field label="Initial deposit (SOL)" hint="Sent into the vault in the same transaction. You can deposit more later." error={errors.deposit}>
          <input className={inputCls} inputMode="decimal" value={deposit} onChange={(e) => setDeposit(e.target.value)} />
        </Field>
      </Card>

      {g && r && !errors.guardian && !errors.recovery && (
        <Card className="space-y-3 border-accent/40">
          <h2 className="text-lg font-semibold">Check these once more — they can never change</h2>
          <Summary label="Owner (you)" value={publicKey.toBase58()} />
          <Summary label="Guardian" value={g.toBase58()} />
          <Summary label="Recovery" value={r.toBase58()} />
          <p className="text-sm text-muted">
            Delay: <b className="text-text">{describeDelay(delaySecs)}</b> · Deposit: <b className="text-text">{dep} SOL</b>
          </p>
          <label className="flex items-start gap-3 text-sm">
            <input type="checkbox" className="mt-1 h-5 w-5 accent-[#f6b73c]" checked={confirmed} onChange={(e) => setConfirmed(e.target.checked)} />
            <span>I checked all three addresses. I understand they are permanent.</span>
          </label>
        </Card>
      )}

      {pendingCreate && (
        <Card className="space-y-2 border-accent/60">
          <p className="font-bold text-accent">Sent, awaiting confirmation</p>
          <p className="break-all font-mono text-xs text-muted">Vault {pendingCreate.vault}</p>
          <p className="text-sm text-muted">
            Your vault transaction was sent but devnet has not confirmed it yet. It may still land. Do not create again until it is checked.
          </p>
          <div className="flex flex-wrap gap-3 text-sm">
            {pendingCreate.sig && (
              <a className="text-accent underline" href={explorerTx(pendingCreate.sig)} target="_blank" rel="noreferrer">
                View on Solana Explorer ↗
              </a>
            )}
          </div>
          <Button variant="secondary" busy={checking} onClick={() => resolvePending()}>
            {checkMsg ? "Check status again" : "Check status"}
          </Button>
        </Card>
      )}
      {checkMsg && <p className="text-sm text-muted">{checkMsg}</p>}

      <Button className="w-full" disabled={!ready || checking} busy={busy === "create"} onClick={submit}>
        {pendingCreate ? "Check the first attempt" : `Create vault${dep > 0 ? ` and deposit ${dep} SOL` : ""}`}
      </Button>
    </div>
  );
}

function Field({ label, hint, error, children }: { label: string; hint?: string; error?: string; children: React.ReactNode }) {
  return (
    <div>
      <label className="mb-1.5 block font-semibold">{label}</label>
      {children}
      {error ? <p className="mt-1.5 text-sm text-danger">{error}</p> : hint && <p className="mt-1.5 text-sm text-muted">{hint}</p>}
    </div>
  );
}

function Summary({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className="text-xs uppercase tracking-wide text-muted">{label}</p>
      <p className="break-all font-mono text-sm">{value}</p>
    </div>
  );
}
