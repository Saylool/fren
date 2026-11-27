"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { PublicKey } from "@solana/web3.js";
import { QRCodeSVG } from "qrcode.react";
import { Address, Button, Card, describeDelay, formatDuration, shortKey } from "@/components/ui";
import { WalletButton } from "@/components/WalletButton";
import { useTx } from "@/components/useTx";
import { useChainNow } from "@/components/useChainNow";
import { explorerTx } from "@/lib/config";
import {
  approveIx,
  cancelIx,
  depositIx,
  executeIx,
  fetchActivity,
  fetchVaultAtSlot,
  hasInstruction,
  lamportsToSol,
  recipientRentCheck,
  requestWithdrawIx,
  rescueIx,
  simulateIxs,
  solToLamports,
  vaultFromAccountInfo,
  type Activity,
  type FrenErrorInfo,
  type VaultView,
} from "@/lib/fren";

const inputCls =
  "w-full rounded-xl border border-line bg-panel-2 px-4 py-3 font-mono text-[15px] text-text placeholder:text-muted/60 focus:border-accent focus:outline-none";

const RETRY_MS = [1000, 2000, 4000, 8000];
const POLL_MS = 5000;
const HISTORY_MS = 30000;
/** What changes on-chain when something happened to the vault (triggers a history reload). */
const fingerprint = (v: VaultView | null) =>
  v ? `${v.lamports}|${v.pending ? `${v.pending.requestNonce}:${v.pending.approved}:${v.pending.amount}` : "-"}` : "none";
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

type RentIssue = { who: "recovery" | "destination"; address: string; balance: number; rentMin: number; amount: number };

export default function VaultPage() {
  const params = useParams<{ address: string }>();
  const address = useMemo(() => {
    try {
      return new PublicKey(params.address);
    } catch {
      return null;
    }
  }, [params.address]);

  const { run, busy, publicKey, connection } = useTx();
  const { now, synced: clockSynced } = useChainNow(connection);
  const [vault, setVault] = useState<VaultView | null>(null);
  const [state, setState] = useState<"loading" | "ready" | "missing" | "error">("loading");
  const [loadErr, setLoadErr] = useState("");
  /** Last good vault is still shown, but the latest RPC read failed. */
  const [staleSince, setStaleSince] = useState<number | null>(null);
  const [activity, setActivity] = useState<Activity[]>([]);
  const [activityState, setActivityState] = useState<"loading" | "ok" | "error">("loading");
  const [blocked, setBlocked] = useState<FrenErrorInfo | null>(null);
  const [earlyOk, setEarlyOk] = useState(false);
  const [simulating, setSimulating] = useState(false);
  const [rentIssue, setRentIssue] = useState<RentIssue | null>(null);
  const [pageUrl, setPageUrl] = useState("");
  const hasVault = useRef(false);
  const inFlight = useRef(false);
  /** Highest slot applied so far: an HTTP answer or push from an older slot is dropped. */
  const lastSlot = useRef(-1);
  const lastPrint = useRef<string | null>(null);
  const historyInFlight = useRef(false);
  const historyAgain = useRef(false);
  const [recoveryWarn, setRecoveryWarn] = useState<{ rentMin: number } | null>(null);

  useEffect(() => setPageUrl(window.location.href), []);

  /** Returns true when the vault changed in a way that deserves a history reload. */
  const applyVault = useCallback((v: VaultView | null, slot: number) => {
    if (slot < lastSlot.current) return false; // stale: a newer state is already on screen
    lastSlot.current = slot;
    const print = fingerprint(v);
    const changed = print !== lastPrint.current;
    lastPrint.current = print;
    setVault(v);
    hasVault.current = !!v;
    setState(v ? "ready" : "missing");
    setStaleSince(null);
    if (v && !v.pending) {
      setBlocked(null);
      setEarlyOk(false);
    }
    return changed;
  }, []);

  /** History: one request in flight at a time; a call during a run schedules exactly one rerun. */
  const loadActivity = useCallback(async () => {
    if (!address) return;
    if (historyInFlight.current) {
      historyAgain.current = true;
      return;
    }
    historyInFlight.current = true;
    try {
      do {
        historyAgain.current = false;
        let ok = false;
        for (let i = 0; i <= 2 && !ok; i++) {
          try {
            setActivity(await fetchActivity(connection, address));
            setActivityState("ok");
            ok = true;
          } catch {
            await sleep(RETRY_MS[i]);
          }
        }
        if (!ok) setActivityState("error");
      } while (historyAgain.current);
    } finally {
      historyInFlight.current = false;
    }
  }, [address, connection]);

  /** Read the vault with short backoff; on failure keep the last good state and mark it stale. */
  const refresh = useCallback(async () => {
    if (!address || inFlight.current) return;
    inFlight.current = true;
    let lastErr: unknown;
    try {
      for (let i = 0; i < RETRY_MS.length; i++) {
        try {
          const { slot, vault: v } = await fetchVaultAtSlot(connection, address);
          if (applyVault(v, slot)) loadActivity();
          return;
        } catch (e) {
          lastErr = e;
          if (hasVault.current) setStaleSince((s) => s ?? Date.now());
          if (i < RETRY_MS.length - 1) await sleep(RETRY_MS[i]);
        }
      }
      setLoadErr(String((lastErr as Error)?.message ?? lastErr));
      if (hasVault.current) setStaleSince((s) => s ?? Date.now());
      else setState("error");
    } finally {
      inFlight.current = false;
    }
  }, [address, connection, applyVault, loadActivity]);

  // Initial load, live account subscription (uses the pushed data directly), and a poll as a fallback.
  useEffect(() => {
    if (!address) return;
    lastSlot.current = -1;
    lastPrint.current = null;
    refresh();
    const sub = connection.onAccountChange(
      address,
      (info, ctx) => {
        vaultFromAccountInfo(connection, address, info)
          .then((v) => {
            if (applyVault(v, ctx.slot)) loadActivity();
          })
          .catch(() => refresh());
      },
      "confirmed",
    );
    // Vault state polls fast; history only reloads on change plus a slow safety interval.
    const poll = setInterval(refresh, POLL_MS);
    const history = setInterval(loadActivity, HISTORY_MS);
    return () => {
      connection.removeAccountChangeListener(sub);
      clearInterval(poll);
      clearInterval(history);
    };
  }, [address, connection, refresh, applyVault, loadActivity]);

  // Proactive: warn the guardian before a demo if a rescue would hit the empty-recipient rent rule.
  const recoveryKey = vault?.recovery.toBase58();
  const rescueAmount = vault?.withdrawable ?? 0;
  useEffect(() => {
    if (!recoveryKey || rescueAmount === 0) return setRecoveryWarn(null);
    let live = true;
    recipientRentCheck(connection, new PublicKey(recoveryKey), rescueAmount)
      .then((c) => live && setRecoveryWarn(c.ok ? null : { rentMin: c.rentMin }))
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [connection, recoveryKey, rescueAmount]);

  if (!address) return <Card>That is not a valid vault address.</Card>;
  if (state === "loading") return <Card className="animate-pulse text-muted">Loading vault from devnet…</Card>;
  if (state === "missing")
    return (
      <Card>
        <h1 className="text-xl font-bold">Vault not found</h1>
        <p className="mt-1 text-muted">No Fren vault exists at {shortKey(address.toBase58(), 6)} on devnet (yet). If you just created it, wait a few seconds.</p>
        <Button variant="secondary" className="mt-4" onClick={refresh}>Retry</Button>
      </Card>
    );
  if (state === "error" || !vault)
    return (
      <Card>
        <h1 className="text-xl font-bold">Could not reach devnet</h1>
        <p className="mt-1 text-sm text-muted">Retrying every few seconds. Last error:</p>
        <p className="mt-1 break-all text-sm text-muted">{loadErr}</p>
        <Button variant="secondary" className="mt-4" onClick={refresh}>Retry now</Button>
      </Card>
    );

  const isOwner = !!publicKey && publicKey.equals(vault.owner);
  const isGuardian = !!publicKey && publicKey.equals(vault.guardian);
  const p = vault.pending;
  const remaining = p ? p.unlockTs - now : 0;
  // Never claim "unlocked" from the phone clock: wait for a Clock sysvar sample.
  const unlocked = !!p && (p.approved || (clockSynced && remaining <= 0));
  const suspicious = !!p && !p.destination.equals(vault.owner) && !p.destination.equals(vault.recovery);
  const role = isOwner && isGuardian ? "owner + guardian" : isOwner ? "owner" : isGuardian ? "guardian" : publicKey ? "visitor" : null;

  const after = async (sig: string | null) => {
    if (sig) {
      await refresh();
      loadActivity();
    }
  };

  const rentErrorHandler = (who: RentIssue["who"], addr: PublicKey, amount: number) => (e: FrenErrorInfo) => {
    if (e.name !== "RecipientNeedsRent") return false;
    recipientRentCheck(connection, addr, amount)
      .then((c) => setRentIssue({ who, address: addr.toBase58(), balance: c.balance, rentMin: c.rentMin, amount }))
      .catch(() => setRentIssue({ who, address: addr.toBase58(), balance: 0, rentMin: 890880, amount }));
    return true;
  };

  /** Checks an unfunded recipient against the rent minimum before asking the wallet to sign. */
  const rentPreflight = async (who: RentIssue["who"], addr: PublicKey, amount: number) => {
    try {
      const c = await recipientRentCheck(connection, addr, amount);
      if (!c.ok) {
        setRentIssue({ who, address: addr.toBase58(), balance: c.balance, rentMin: c.rentMin, amount });
        return false;
      }
    } catch {
      /* RPC hiccup: let simulation decide */
    }
    setRentIssue(null);
    return true;
  };

  /** Demo of the lock: SIMULATION ONLY. It never opens the wallet and can never move funds. */
  const simulateEarly = async () => {
    if (!publicKey || !p) return;
    setBlocked(null);
    setEarlyOk(false);
    setSimulating(true);
    try {
      const err = await simulateIxs(connection, publicKey, [await executeIx(connection, publicKey, vault)]);
      if (err) setBlocked(err);
      else setEarlyOk(true);
    } catch (e) {
      setBlocked({ name: "SimulationFailed", message: `Could not simulate right now (${String((e as Error).message ?? e).slice(0, 120)}). Try again.` });
    } finally {
      setSimulating(false);
    }
  };

  /** Real execute, offered only once unlocked or guardian-approved (and simulated again before signing). */
  const execute = async () => {
    if (!publicKey || !p || !unlocked) return;
    setBlocked(null);
    if (!(await rentPreflight("destination", p.destination, p.amount))) return;
    const sig = await run("execute", "Withdrawal", () => executeIx(connection, publicKey, vault).then((ix) => [ix]), {
      onError: (e) => {
        if (e.name === "NotYetUnlocked") {
          setBlocked(e);
          return true;
        }
        return rentErrorHandler("destination", p.destination, p.amount)(e);
      },
    });
    await after(sig);
  };

  return (
    <div className="space-y-5">
      {staleSince !== null && (
        <div className="rounded-xl border border-accent/50 bg-accent/10 px-4 py-2 text-sm">
          <b className="text-accent">Stale</b> · devnet RPC is not answering, showing the last good state from{" "}
          {Math.max(1, Math.round((Date.now() - staleSince) / 1000))}s ago. Retrying… Buttons still work (each one re-simulates first).
        </div>
      )}

      {rentIssue && (
        <div className="rounded-xl border border-danger/60 bg-danger/10 px-4 py-3 text-sm">
          <p className="font-bold text-danger">
            The {rentIssue.who} address is empty, so Solana refuses this {lamportsToSol(rentIssue.amount)} SOL transfer.
          </p>
          <p className="mt-1">
            An empty address must receive at least {lamportsToSol(rentIssue.rentMin)} SOL (rent minimum); it holds {lamportsToSol(rentIssue.balance)} SOL now.
            Nothing moved and the vault is unchanged. <b>Fix:</b> send ~0.001 SOL to <span className="break-all font-mono">{rentIssue.address}</span> from any
            wallet, then press the button again.
          </p>
          <div className="mt-2 flex flex-wrap gap-2">
            <Button variant="secondary" onClick={() => navigator.clipboard?.writeText(rentIssue.address)}>Copy address</Button>
            <Button variant="secondary" onClick={() => setRentIssue(null)}>Dismiss</Button>
          </div>
        </div>
      )}

      {recoveryWarn && !rentIssue && (
        <div className="rounded-xl border border-danger/60 bg-danger/10 px-4 py-3 text-sm">
          <b className="text-danger">Rescue would fail right now:</b> the recovery address is empty and {lamportsToSol(vault.withdrawable)} SOL is below
          Solana&apos;s {lamportsToSol(recoveryWarn.rentMin)} SOL minimum for a new account. <b>Fix:</b> send ~0.001 SOL to{" "}
          <span className="break-all font-mono">{vault.recovery.toBase58()}</span> first.
        </div>
      )}

      {/* Balance + role */}
      <Card>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="text-sm text-muted">Vault balance</p>
            <p className="text-4xl font-bold tabular-nums">
              {lamportsToSol(vault.withdrawable).toLocaleString(undefined, { maximumFractionDigits: 4 })} <span className="text-2xl text-muted">SOL</span>
            </p>
            <p className="mt-1 text-sm text-muted">Every withdrawal waits <b className="text-text">{describeDelay(vault.delaySecs)}</b>.</p>
          </div>
          {role && (
            <span className={`rounded-full px-3 py-1 text-sm font-semibold ${role === "visitor" ? "bg-panel-2 text-muted" : "bg-accent/15 text-accent"}`}>
              You: {role}
            </span>
          )}
        </div>
        <div className="mt-4 space-y-2 border-t border-line pt-4">
          <Address label="Vault" value={vault.address.toBase58()} />
          <Address label="Owner" value={vault.owner.toBase58()} />
          <Address label="Guardian" value={vault.guardian.toBase58()} />
          <Address label="Recovery" value={vault.recovery.toBase58()} />
        </div>
        {!publicKey && (
          <div className="mt-4 flex flex-wrap items-center gap-3 border-t border-line pt-4">
            <WalletButton />
            <span className="text-sm text-muted">Connect as owner or guardian to act on this vault.</span>
          </div>
        )}
      </Card>

      {/* Pending request */}
      {p ? (
        <Card className={suspicious ? "border-danger/60" : "border-accent/50"}>
          {suspicious && (
            <div className="mb-4 rounded-xl border border-danger/50 bg-danger/10 px-4 py-3 text-sm">
              <b className="text-danger">Demo mode:</b> pretend the owner&apos;s key was stolen — the thief asked for {lamportsToSol(p.amount)} SOL to an
              unknown address. Fren makes it wait, and the guardian can cancel it or rescue everything first.
            </div>
          )}
          <p className="text-sm font-semibold uppercase tracking-wide text-muted">Pending withdrawal</p>
          <p className="mt-1 text-2xl font-bold">
            {lamportsToSol(p.amount)} SOL <span className="text-muted">→</span> <span className="font-mono text-xl">{shortKey(p.destination.toBase58(), 4)}</span>
          </p>
          <div className="mt-1">
            <Address value={p.destination.toBase58()} />
          </div>
          <div className="mt-4 rounded-xl bg-panel-2 px-4 py-4 text-center">
            {p.approved ? (
              <p className="text-xl font-bold text-ok">Approved by guardian — can execute now</p>
            ) : !clockSynced ? (
              <p className="animate-pulse text-lg font-semibold text-muted">Reading the chain clock…</p>
            ) : remaining > 0 ? (
              <>
                <p className="text-sm text-muted">Unlocks in</p>
                <p className="font-mono text-5xl font-bold tabular-nums text-accent">{formatDuration(remaining)}</p>
              </>
            ) : (
              <p className="text-xl font-bold text-ok">Unlocked — anyone can execute it now</p>
            )}
          </div>

          {blocked && (
            <div className="mt-4 rounded-xl border border-danger/60 bg-danger/10 px-4 py-3">
              <p className="text-lg font-bold text-danger">
                {blocked.name === "NotYetUnlocked"
                  ? remaining > 0
                    ? `Blocked by Fren: still locked for ${formatDuration(remaining)}`
                    : "Blocked by Fren: the chain clock is a few seconds behind — try again in a moment"
                  : `Rejected: ${blocked.name}`}
              </p>
              <p className="mt-1 text-sm text-muted">
                {blocked.name === "NotYetUnlocked" ? (
                  <>
                    The Fren program answered <code>execute</code> with <code>NotYetUnlocked</code> (error 6000). This was a simulation: nothing was signed or
                    sent, no funds moved.
                  </>
                ) : (
                  blocked.message
                )}
                {blocked.signature && (
                  <>
                    {" "}
                    <a className="text-accent underline" href={explorerTx(blocked.signature)} target="_blank" rel="noreferrer">
                      view transaction ↗
                    </a>
                  </>
                )}
              </p>
              {blocked.logs && blocked.logs.some((l) => /NotYetUnlocked|Error Code|failed/i.test(l)) && (
                <pre className="mt-2 max-h-32 overflow-auto whitespace-pre-wrap rounded-lg bg-panel-2 p-2 font-mono text-[11px] text-muted">
                  {blocked.logs.filter((l) => /Program log: (AnchorError|Instruction)|failed/i.test(l)).join("\n")}
                </pre>
              )}
            </div>
          )}
          {earlyOk && !unlocked && (
            <p className="mt-4 rounded-xl border border-ok/50 bg-ok/10 px-4 py-3 text-sm">
              Simulation says the program would accept it now (the chain already considers it unlocked). Nothing was sent. Wait for the countdown, then use Execute.
            </p>
          )}

          <div className="mt-4 grid gap-2 sm:grid-cols-2">
            {isGuardian && (
              <Button variant="danger" busy={busy === "rescue"} onClick={() => confirmRescue()}>
                Rescue all to recovery
              </Button>
            )}
            {(isOwner || isGuardian) && (
              <Button variant={isGuardian ? "secondary" : "danger"} busy={busy === "cancel"} onClick={async () => after(await run("cancel", "Cancel", () => cancelIx(connection, publicKey!, vault).then((ix) => [ix])))}>
                Cancel request
              </Button>
            )}
            {isGuardian && !p.approved && hasInstruction(connection, "approve") && (
              <Button variant="secondary" busy={busy === "approve"} onClick={async () => after(await run("approve", "Early approval", () => approveIx(connection, publicKey!, vault).then((ix) => [ix])))}>
                Approve early
              </Button>
            )}
            {publicKey && (
              unlocked ? (
                <Button busy={busy === "execute"} onClick={execute}>
                  Execute withdrawal
                </Button>
              ) : (
                <Button variant="secondary" busy={simulating} onClick={simulateEarly} title="Simulation only: shows the program refusing. Never sends a transaction.">
                  Try to execute now (simulation)
                </Button>
              )
            )}
          </div>
        </Card>
      ) : (
        <Card>
          <p className="text-sm font-semibold uppercase tracking-wide text-muted">Pending withdrawal</p>
          <p className="mt-1 text-lg">None. Funds are resting.</p>
          {isGuardian && vault.withdrawable > 0 && (
            <Button variant="danger" className="mt-4 w-full sm:w-auto" busy={busy === "rescue"} onClick={() => confirmRescue()}>
              Rescue all to recovery
            </Button>
          )}
        </Card>
      )}

      {/* Owner actions */}
      {isOwner && <OwnerActions vault={vault} busy={busy} run={run} after={after} />}

      {/* Guardian pairing */}
      <Card>
        <h2 className="text-lg font-semibold">Guardian link</h2>
        <p className="mt-1 text-sm text-muted">Open this page on the guardian&apos;s phone (scan the code) and connect the guardian wallet. It sees every request live.</p>
        <div className="mt-4 flex flex-col items-center gap-4 sm:flex-row sm:items-start">
          {pageUrl && (
            <div className="rounded-xl bg-white p-3">
              <QRCodeSVG value={pageUrl} size={168} />
            </div>
          )}
          <div className="w-full min-w-0 space-y-2">
            <p className="break-all rounded-xl bg-panel-2 px-3 py-2 font-mono text-xs">{pageUrl}</p>
            <Button variant="secondary" className="w-full sm:w-auto" onClick={() => navigator.clipboard?.writeText(pageUrl)}>
              Copy link
            </Button>
          </div>
        </div>
      </Card>

      {/* Activity */}
      <Card>
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold">Activity</h2>
          <button className="text-sm text-muted hover:text-text" onClick={() => { refresh(); loadActivity(); }}>Refresh</button>
        </div>
        {activityState === "error" && (
          <p className="mt-2 text-sm text-danger">Could not load history from devnet. It retries with the next refresh.</p>
        )}
        {activity.length === 0 ? (
          activityState === "ok" ? (
            <p className="mt-2 text-sm text-muted">No transactions yet.</p>
          ) : activityState === "loading" ? (
            <p className="mt-2 animate-pulse text-sm text-muted">Loading history…</p>
          ) : null
        ) : (
          <ul className="mt-3 divide-y divide-line">
            {activity.map((a) => (
              <li key={a.signature} className="flex items-center justify-between gap-3 py-2.5">
                <div className="min-w-0">
                  <p className={`font-medium ${a.ok ? "" : "text-danger"}`}>{a.label}</p>
                  <p className="truncate text-xs text-muted">
                    {a.time ? new Date(a.time * 1000).toLocaleString() : "pending"}
                    {a.detail ? ` · ${a.detail}` : ""}
                    {a.partial ? " · details unavailable (RPC), retrying" : ""}
                  </p>
                </div>
                <a className="shrink-0 text-sm text-accent" href={explorerTx(a.signature)} target="_blank" rel="noreferrer">
                  {shortKey(a.signature, 4)} ↗
                </a>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <p className="text-center text-sm">
        <Link href="/vaults" className="text-muted hover:text-text">← All my vaults</Link>
      </p>
    </div>
  );

  async function confirmRescue() {
    if (!publicKey || !vault) return;
    const ok = window.confirm(
      `Rescue ${lamportsToSol(vault.withdrawable)} SOL to the recovery address ${vault.recovery.toBase58()}? Any pending request is cancelled.`,
    );
    if (!ok) return;
    if (!(await rentPreflight("recovery", vault.recovery, vault.withdrawable))) return;
    after(
      await run("rescue", "Rescue", () => rescueIx(connection, publicKey, vault).then((ix) => [ix]), {
        onError: rentErrorHandler("recovery", vault.recovery, vault.withdrawable),
      }),
    );
  }
}

function OwnerActions({
  vault,
  busy,
  run,
  after,
}: {
  vault: VaultView;
  busy: string | null;
  run: ReturnType<typeof useTx>["run"];
  after: (sig: string | null) => Promise<void>;
}) {
  const { publicKey, connection } = useTx();
  const [dep, setDep] = useState("0.5");
  const [amt, setAmt] = useState("");
  const [dest, setDest] = useState("");
  const destKey = useMemo(() => {
    try {
      return new PublicKey(dest.trim());
    } catch {
      return null;
    }
  }, [dest]);
  const amtLamports = solToLamports(Number(amt || 0));
  const amtErr = amt && (!(amtLamports > 0) || amtLamports > vault.withdrawable) ? `Up to ${lamportsToSol(vault.withdrawable)} SOL available.` : "";

  return (
    <div className="grid gap-5 sm:grid-cols-2">
      <Card>
        <h2 className="text-lg font-semibold">Deposit</h2>
        <p className="mt-1 text-sm text-muted">Deposits are instant. Only withdrawals wait.</p>
        <div className="mt-3 flex gap-2">
          <input className={inputCls} inputMode="decimal" value={dep} onChange={(e) => setDep(e.target.value)} aria-label="Deposit amount in SOL" />
          <Button
            busy={busy === "deposit"}
            disabled={!(Number(dep) > 0)}
            onClick={async () => after(await run("deposit", "Deposit", async () => [depositIx(publicKey!, vault.address, Number(dep))]))}
          >
            Deposit
          </Button>
        </div>
      </Card>

      <Card>
        <h2 className="text-lg font-semibold">Request withdrawal</h2>
        <p className="mt-1 text-sm text-muted">Starts the {describeDelay(vault.delaySecs)} timer. Your guardian can stop it.</p>
        <div className="mt-3 space-y-2">
          <div className="flex gap-2">
            <input className={inputCls} inputMode="decimal" placeholder="Amount (SOL)" value={amt} onChange={(e) => setAmt(e.target.value)} />
            <Button variant="secondary" onClick={() => setAmt(String(lamportsToSol(vault.withdrawable)))}>Max</Button>
          </div>
          <input className={inputCls} placeholder="Destination address" value={dest} onChange={(e) => setDest(e.target.value)} spellCheck={false} autoComplete="off" />
          <button type="button" className="text-xs text-muted underline" onClick={() => setDest(publicKey!.toBase58())}>
            Use my wallet
          </button>
          {amtErr && <p className="text-sm text-danger">{amtErr}</p>}
          {dest && !destKey && <p className="text-sm text-danger">Not a valid address.</p>}
          <Button
            className="w-full"
            busy={busy === "request"}
            disabled={!!vault.pending || !destKey || !(amtLamports > 0) || !!amtErr}
            onClick={async () => {
              const sig = await run("request", "Withdrawal request", () => requestWithdrawIx(connection, publicKey!, vault, amtLamports, destKey!).then((ix) => [ix]));
              if (sig) {
                setAmt("");
              }
              await after(sig);
            }}
          >
            {vault.pending ? "A request is already pending" : "Request withdrawal"}
          </Button>
        </div>
      </Card>
    </div>
  );
}
