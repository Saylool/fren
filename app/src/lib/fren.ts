/**
 * Everything that knows about the on-chain Fren program lives in this file.
 *
 * The program is written in parallel (see ekip/brief-program-codex.md). To stay robust
 * against small naming differences, instructions, arguments and accounts are looked up
 * by name from the IDL with a short alias list. When the real IDL is synced
 * (`npm run sync-idl`) nothing else in the app should need to change.
 */
import {
  AnchorError,
  BN,
  EventParser,
  Program,
  utils,
  type Idl,
} from "@anchor-lang/core";
import {
  Connection,
  LAMPORTS_PER_SOL,
  PublicKey,
  SendTransactionError,
  SystemProgram,
  SYSVAR_CLOCK_PUBKEY,
  TransactionInstruction,
  TransactionMessage,
  VersionedTransaction,
  type TransactionError,
  type GetProgramAccountsFilter,
} from "@solana/web3.js";
import idlJson from "@/idl/fren.json";
import { PROGRAM_ID } from "./config";

// ---------------------------------------------------------------------------
// Program + IDL helpers
// ---------------------------------------------------------------------------

type AnyIdl = Idl & { address: string };
type IdlIx = {
  name: string;
  accounts: Array<{ name: string; signer?: boolean; writable?: boolean; address?: string; accounts?: unknown[] }>;
  args: Array<{ name: string; type: unknown }>;
};

const RAW_IDL = { ...(idlJson as unknown as AnyIdl), address: PROGRAM_ID.toBase58() } as AnyIdl;

const programCache = new WeakMap<Connection, Program>();
export function getProgram(connection: Connection): Program {
  let p = programCache.get(connection);
  if (!p) {
    // Read-only provider: we only build instructions and decode accounts; the wallet adapter signs.
    p = new Program(RAW_IDL, { connection } as never);
    programCache.set(connection, p);
  }
  return p;
}

const norm = (s: string) => s.replace(/[_\s-]/g, "").toLowerCase();

/** Canonical instruction name → names the program might use. */
const IX_ALIASES: Record<string, string[]> = {
  initVault: ["initVault", "initializeVault", "createVault", "init", "initialize"],
  deposit: ["deposit"],
  requestWithdraw: ["requestWithdraw", "requestWithdrawal", "request"],
  cancel: ["cancel", "cancelWithdraw", "cancelRequest"],
  execute: ["execute", "executeWithdraw", "executeWithdrawal"],
  rescue: ["rescue", "rescueFunds"],
  approve: ["approve", "approveWithdraw", "approveEarly"],
};

/** Canonical argument name → names the program might use. */
const ARG_ALIASES: Record<string, string[]> = {
  vaultId: ["vaultId", "id"],
  guardian: ["guardian"],
  recovery: ["recovery", "recoveryAddress"],
  delaySecs: ["delaySecs", "delay", "delaySeconds"],
  amount: ["amount", "lamports"],
  destination: ["destination", "to", "recipient"],
  expectedNonce: ["expectedNonce", "nonce", "requestNonce"],
};

/** Account roles we can fill in. Signer accounts always get the connected wallet. */
const ACCOUNT_ALIASES: Record<string, string[]> = {
  vault: ["vault"],
  destination: ["destination", "to", "recipient"],
  recovery: ["recovery", "recoveryAccount"],
  owner: ["owner"],
  guardian: ["guardian"],
};

function findIx(program: Program, canonical: string): IdlIx {
  const wanted = (IX_ALIASES[canonical] ?? [canonical]).map(norm);
  const ix = (program.idl.instructions as unknown as IdlIx[]).find((i) => wanted.includes(norm(i.name)));
  if (!ix) throw new Error(`Instruction "${canonical}" is not in the Fren IDL`);
  return ix;
}

export function hasInstruction(connection: Connection, canonical: string) {
  try {
    findIx(getProgram(connection), canonical);
    return true;
  } catch {
    return false;
  }
}

function canonicalFor(name: string, table: Record<string, string[]>): string | undefined {
  const n = norm(name);
  return Object.keys(table).find((k) => table[k].map(norm).includes(n));
}

async function buildIx(
  connection: Connection,
  canonical: string,
  signer: PublicKey,
  args: Record<string, unknown>,
  accounts: Record<string, PublicKey>,
): Promise<TransactionInstruction> {
  const program = getProgram(connection);
  const ix = findIx(program, canonical);
  const argValues = ix.args.map((a) => {
    const key = canonicalFor(a.name, ARG_ALIASES);
    if (!key || !(key in args)) throw new Error(`Fren IDL expects argument "${a.name}" for ${ix.name}`);
    return args[key];
  });
  const accts: Record<string, PublicKey> = {};
  for (const acc of ix.accounts) {
    if (acc.address || acc.accounts) continue; // fixed (system program) or composite
    if (acc.signer) {
      accts[acc.name] = signer;
      continue;
    }
    const role = canonicalFor(acc.name, ACCOUNT_ALIASES);
    if (role && accounts[role]) accts[acc.name] = accounts[role];
  }
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const methods = program.methods as any;
  return methods[ix.name](...argValues).accountsPartial(accts).instruction();
}

// ---------------------------------------------------------------------------
// Vault account
// ---------------------------------------------------------------------------

export type Pending = {
  amount: number; // lamports
  destination: PublicKey;
  unlockTs: number; // unix seconds
  approved: boolean;
  /** Per-request nonce; the guardian's approve must echo it (program fix 1). 0 on older layouts. */
  requestNonce: number;
};

export type VaultView = {
  address: PublicKey;
  owner: PublicKey;
  guardian: PublicKey;
  recovery: PublicKey;
  delaySecs: number;
  vaultId: string;
  createdTs: number | null;
  pending: Pending | null;
  lamports: number;
  /** lamports above the rent-exempt minimum */
  withdrawable: number;
};

function vaultAccountName(program: Program) {
  const acc = (program.idl.accounts ?? []).find((a) => norm(a.name) === "vault");
  if (!acc) throw new Error("Vault account is not in the Fren IDL");
  return acc.name;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const get = (o: any, ...keys: string[]) => {
  for (const k of keys) if (o && o[k] !== undefined && o[k] !== null) return o[k];
  return undefined;
};
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const num = (v: any): number => (v === undefined || v === null ? 0 : typeof v === "number" ? v : Number(v.toString()));

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function normalizePending(raw: any): Pending | null {
  // Shape A (program brief): pending: Option<Pending{amount, destination, unlock_ts, approved}>
  const p = get(raw, "pending");
  if (p) {
    return {
      amount: num(get(p, "amount")),
      destination: get(p, "destination", "to") as PublicKey,
      unlockTs: num(get(p, "unlockTs", "unlock_ts", "eta")),
      approved: Boolean(get(p, "approved")),
      requestNonce: num(get(p, "requestNonce", "request_nonce", "nonce")),
    };
  }
  // Shape B (research report): flat pending_active / pending_to / pending_amount / pending_eta
  if (get(raw, "pendingActive", "pending_active")) {
    return {
      amount: num(get(raw, "pendingAmount", "pending_amount")),
      destination: get(raw, "pendingTo", "pending_to", "pendingDestination") as PublicKey,
      unlockTs: num(get(raw, "pendingEta", "pending_eta", "pendingUnlockTs")),
      approved: Boolean(get(raw, "pendingApproved", "pending_approved")),
      requestNonce: num(get(raw, "pendingNonce", "pending_nonce", "requestNonce")),
    };
  }
  return null;
}

/**
 * Rent-exempt minimum by data size. It never changes for a size, so one RPC call per size per session.
 * web3.js returns 0 (instead of throwing) on a JSON-RPC error response; rent is never 0 on Solana,
 * so 0 / non-finite is treated as a failure and never cached.
 */
const rentCache = new Map<number, Promise<number>>();
export function rentFor(connection: Connection, size: number): Promise<number> {
  let r = rentCache.get(size);
  if (!r) {
    r = connection.getMinimumBalanceForRentExemption(size).then((v) => {
      if (!Number.isFinite(v) || v <= 0) throw new Error("RPC returned an invalid rent-exempt minimum");
      return v;
    });
    r.catch(() => rentCache.delete(size));
    rentCache.set(size, r);
  }
  return r;
}

/** Devnet genesis hash: the only reliable way to know which cluster an RPC endpoint really serves. */
export const DEVNET_GENESIS = "EtWTRABZaYq6iMfeYKouRu166VU2xqa1wcaWoxPkrZBG";
const clusterCache = new WeakMap<Connection, Promise<boolean>>();
/** Resolves true when the RPC is devnet. Cached per connection; a failed lookup is retried next time. */
export function isDevnetRpc(connection: Connection): Promise<boolean> {
  let r = clusterCache.get(connection);
  if (!r) {
    r = connection.getGenesisHash().then((h) => h === DEVNET_GENESIS);
    r.catch(() => clusterCache.delete(connection));
    clusterCache.set(connection, r);
  }
  return r;
}

/** Chain unix time from the Clock sysvar (what the program compares unlock_ts against). */
export async function fetchChainClock(connection: Connection): Promise<number> {
  const info = await connection.getAccountInfo(SYSVAR_CLOCK_PUBKEY, "confirmed");
  if (!info || info.data.length < 40) throw new Error("Clock sysvar unavailable");
  // Clock: slot u64, epoch_start_timestamp i64, epoch u64, leader_schedule_epoch u64, unix_timestamp i64
  return Number(info.data.readBigInt64LE(32));
}

async function toView(
  connection: Connection,
  address: PublicKey,
  lamports: number,
  data: Buffer,
): Promise<VaultView> {
  const program = getProgram(connection);
  const raw = program.coder.accounts.decode(vaultAccountName(program), data);
  const rent = await rentFor(connection, data.length);
  return {
    address,
    owner: get(raw, "owner"),
    guardian: get(raw, "guardian"),
    recovery: get(raw, "recovery"),
    delaySecs: num(get(raw, "delaySecs", "delay_secs", "delay")),
    vaultId: String(get(raw, "vaultId", "vault_id") ?? ""),
    createdTs: get(raw, "createdTs", "created_ts") !== undefined ? num(get(raw, "createdTs", "created_ts")) : null,
    pending: normalizePending(raw),
    lamports,
    withdrawable: Math.max(0, lamports - rent),
  };
}

export async function fetchVault(connection: Connection, address: PublicKey): Promise<VaultView | null> {
  return (await fetchVaultAtSlot(connection, address)).vault;
}

/** Same as fetchVault, plus the slot the RPC read it at (so a late HTTP answer never overwrites a newer push). */
export async function fetchVaultAtSlot(connection: Connection, address: PublicKey): Promise<{ slot: number; vault: VaultView | null }> {
  const { context, value: info } = await connection.getAccountInfoAndContext(address, "confirmed");
  if (!info || !info.owner.equals(PROGRAM_ID)) return { slot: context.slot, vault: null };
  return { slot: context.slot, vault: await toView(connection, address, info.lamports, info.data) };
}

/** Decode the AccountInfo delivered by an onAccountChange notification (no extra account RPC). */
export async function vaultFromAccountInfo(
  connection: Connection,
  address: PublicKey,
  info: { owner: PublicKey; lamports: number; data: Buffer },
): Promise<VaultView | null> {
  if (!info.owner.equals(PROGRAM_ID) || info.data.length === 0) return null;
  return toView(connection, address, info.lamports, info.data);
}

/**
 * A plain (0-data) account must end any transfer at >= this many lamports, or the runtime rejects
 * the transfer (InsufficientFundsForRent). Matters for an unfunded recovery / destination address.
 */
export async function recipientRentCheck(connection: Connection, recipient: PublicKey, incomingLamports: number) {
  const [balance, rentMin] = await Promise.all([connection.getBalance(recipient, "confirmed"), rentFor(connection, 0)]);
  const after = balance + incomingLamports;
  return { balance, rentMin, ok: incomingLamports === 0 || after >= rentMin, shortBy: Math.max(0, rentMin - after) };
}

export function vaultPda(owner: PublicKey, vaultId: BN): PublicKey {
  return PublicKey.findProgramAddressSync(
    [Buffer.from("vault"), owner.toBuffer(), vaultId.toArrayLike(Buffer, "le", 8)],
    PROGRAM_ID,
  )[0];
}

const FIXED_SIZES: Record<string, number> = {
  bool: 1, u8: 1, i8: 1, u16: 2, i16: 2, u32: 4, i32: 4, u64: 8, i64: 8, u128: 16, i128: 16, pubkey: 32, publicKey: 32,
};

/** Byte offset of a top-level Vault field, or null if a variable-size field comes before it. */
function fieldOffset(fieldName: string): number | null {
  const types = (RAW_IDL.types ?? []) as Array<{ name: string; type: { kind: string; fields?: Array<{ name: string; type: unknown }> } }>;
  const vault = types.find((t) => norm(t.name) === "vault");
  if (!vault?.type.fields) return null;
  let off = 8; // account discriminator
  for (const f of vault.type.fields) {
    if (norm(f.name) === norm(fieldName)) return off;
    const size = typeof f.type === "string" ? FIXED_SIZES[f.type] : undefined;
    if (size === undefined) return null;
    off += size;
  }
  return null;
}

/** Vaults where `wallet` is the owner or the guardian. */
export async function listVaults(connection: Connection, wallet: PublicKey) {
  const program = getProgram(connection);
  const name = vaultAccountName(program);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const ns = (program.account as any)[name.charAt(0).toLowerCase() + name.slice(1)];
  const byRole = async (field: "owner" | "guardian") => {
    const offset = fieldOffset(field);
    const filters: GetProgramAccountsFilter[] =
      offset === null ? [] : [{ memcmp: { offset, bytes: wallet.toBase58() } }];
    const rows: Array<{ publicKey: PublicKey; account: unknown }> = await ns.all(filters);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    return rows.filter((r) => (r.account as any)[field]?.equals?.(wallet));
  };
  const [owned, guarded] = await Promise.all([byRole("owner"), byRole("guardian")]);
  const addrs = [...owned, ...guarded].map((r) => r.publicKey);
  // getMultipleAccounts accepts at most 100 keys per call.
  const infos: Awaited<ReturnType<Connection["getMultipleAccountsInfo"]>> = [];
  for (let i = 0; i < addrs.length; i += 100) {
    infos.push(...(await connection.getMultipleAccountsInfo(addrs.slice(i, i + 100), "confirmed")));
  }
  // Keep each view in its role bucket even if an account vanished between the two calls.
  const views = await Promise.all(
    addrs.map((a, i) => (infos[i] ? toView(connection, a, infos[i]!.lamports, infos[i]!.data) : Promise.resolve(null))),
  );
  const ok = (v: VaultView | null): v is VaultView => v !== null;
  return {
    owned: views.slice(0, owned.length).filter(ok),
    guarded: views.slice(owned.length).filter(ok),
  };
}

// ---------------------------------------------------------------------------
// Instruction builders
// ---------------------------------------------------------------------------

export const solToLamports = (sol: number) => Math.round(sol * LAMPORTS_PER_SOL);
export const lamportsToSol = (l: number) => l / LAMPORTS_PER_SOL;

export async function initVaultIxs(
  connection: Connection,
  owner: PublicKey,
  p: { guardian: PublicKey; recovery: PublicKey; delaySecs: number; depositSol: number; vaultId?: string },
) {
  // A retry passes the SAME vault_id: same PDA, so a second attempt can never create a second vault.
  const vaultId = new BN(p.vaultId ?? String(Date.now()));
  const vault = vaultPda(owner, vaultId);
  const ixs = [
    await buildIx(
      connection,
      "initVault",
      owner,
      { vaultId, guardian: p.guardian, recovery: p.recovery, delaySecs: new BN(p.delaySecs) },
      { vault, owner },
    ),
  ];
  if (p.depositSol > 0) ixs.push(depositIx(owner, vault, p.depositSol));
  return { vault, vaultId: vaultId.toString(), ixs };
}

/** Deposits are plain system transfers into the vault PDA (works with or without a deposit instruction). */
export function depositIx(from: PublicKey, vault: PublicKey, sol: number) {
  return SystemProgram.transfer({ fromPubkey: from, toPubkey: vault, lamports: solToLamports(sol) });
}

export const requestWithdrawIx = (c: Connection, owner: PublicKey, v: VaultView, lamports: number, destination: PublicKey) =>
  buildIx(c, "requestWithdraw", owner, { amount: new BN(lamports), destination }, { vault: v.address, owner: v.owner });

export const cancelIx = (c: Connection, signer: PublicKey, v: VaultView) =>
  buildIx(c, "cancel", signer, {}, { vault: v.address, owner: v.owner, guardian: v.guardian });

export const executeIx = (c: Connection, payer: PublicKey, v: VaultView) => {
  if (!v.pending) throw new Error("No pending request");
  return buildIx(c, "execute", payer, {}, { vault: v.address, destination: v.pending.destination, owner: v.owner });
};

export const rescueIx = (c: Connection, guardian: PublicKey, v: VaultView) =>
  buildIx(c, "rescue", guardian, {}, { vault: v.address, recovery: v.recovery, owner: v.owner });

/** Approves exactly the request the guardian is looking at: the program rejects a stale nonce (StaleApproval). */
export const approveIx = (c: Connection, guardian: PublicKey, v: VaultView) => {
  if (!v.pending) throw new Error("No pending request");
  return buildIx(c, "approve", guardian, { expectedNonce: new BN(v.pending.requestNonce) }, { vault: v.address, owner: v.owner });
};

// ---------------------------------------------------------------------------
// Sending + errors
// ---------------------------------------------------------------------------

export type FrenErrorInfo = { name: string; message: string; logs?: string[]; signature?: string; lastValidBlockHeight?: number };

export class FrenTxError extends Error {
  constructor(public info: FrenErrorInfo) {
    super(info.message);
  }
}

/** Turn program logs / RPC errors into { name, message } using the IDL error table. */
export function decodeError(err: unknown, logs?: string[]): FrenErrorInfo {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let e: any = err;
  const allLogs: string[] = [...(logs ?? [])];
  for (let i = 0; e && i < 4; i++) {
    if (Array.isArray(e.logs)) allLogs.push(...e.logs);
    if (Array.isArray(e.transactionLogs)) allLogs.push(...e.transactionLogs);
    if (e instanceof FrenTxError) return e.info;
    e = e.error ?? e.cause;
  }
  const anchorErr = allLogs.length ? AnchorError.parse(allLogs) : null;
  if (anchorErr) {
    return { name: anchorErr.error.errorCode.code, message: anchorErr.error.errorMessage, logs: allLogs };
  }
  const text = [String((err as Error)?.message ?? err), ...allLogs].join("\n");
  const hex = text.match(/custom program error: (0x[0-9a-f]+)/i);
  const codeFromJson = text.match(/"Custom":\s*(\d+)/);
  const code = hex ? parseInt(hex[1], 16) : codeFromJson ? Number(codeFromJson[1]) : null;
  if (code !== null) {
    const known = (RAW_IDL.errors ?? []).find((x) => x.code === code);
    if (known) return { name: known.name, message: known.msg ?? known.name, logs: allLogs };
    return { name: `Error ${code}`, message: `Program error ${code}`, logs: allLogs };
  }
  if (/InsufficientFundsForRent|insufficient funds for rent/i.test(text)) {
    return {
      name: "RecipientNeedsRent",
      message:
        "The receiving address is empty and this transfer is below Solana's rent minimum (~0.00089 SOL), so the runtime refused it. Nothing moved and the request is still pending. Send ~0.001 SOL to the receiving address, then retry.",
      logs: allLogs,
    };
  }
  if (/User rejected|rejected the request/i.test(text)) return { name: "Rejected", message: "You cancelled the request in your wallet." };
  return { name: "Error", message: String((err as Error)?.message ?? err).slice(0, 240), logs: allLogs };
}

type Sender = (tx: VersionedTransaction, connection: Connection, opts?: { skipPreflight?: boolean }) => Promise<string>;

/**
 * Wallets return the signature in different encodings: Wallet Standard / browser extensions give
 * base58, but Mobile Wallet Adapter's signAndSendTransaction (MWA 3.x on Android) gives base64.
 * web3.js confirmTransaction needs base58, so normalise every 64-byte signature here.
 */
export function normalizeSignature(sig: unknown): string {
  if (sig instanceof Uint8Array) {
    if (sig.length === 64) return utils.bytes.bs58.encode(Buffer.from(sig));
    throw new Error(`Wallet returned a ${sig.length}-byte signature`);
  }
  const s = String(sig).trim();
  try {
    if (utils.bytes.bs58.decode(s).length === 64) return s;
  } catch {
    /* not base58 */
  }
  if (/^[A-Za-z0-9+/]+={0,2}$/.test(s)) {
    const bytes = Buffer.from(s, "base64");
    if (bytes.length === 64) return utils.bytes.bs58.encode(bytes);
  }
  throw new Error(`Wallet returned an unrecognised signature: ${s.slice(0, 16)}…`);
}

function buildTx(payer: PublicKey, blockhash: string, ixs: TransactionInstruction[]) {
  const msg = new TransactionMessage({ payerKey: payer, recentBlockhash: blockhash, instructions: ixs }).compileToV0Message();
  return new VersionedTransaction(msg);
}

/** Simulation only: never touches a wallet and never sends. Returns the decoded program error, or null if it would succeed. */
export async function simulateIxs(connection: Connection, payer: PublicKey, ixs: TransactionInstruction[]): Promise<FrenErrorInfo | null> {
  const { blockhash } = await connection.getLatestBlockhash("confirmed");
  const sim = await connection.simulateTransaction(buildTx(payer, blockhash, ixs), {
    sigVerify: false,
    replaceRecentBlockhash: true,
    commitment: "confirmed",
  });
  return sim.value.err ? decodeError(JSON.stringify(sim.value.err), sim.value.logs ?? []) : null;
}

/** How long the app waits for a confirmation before asking the cluster itself (confirmTransaction can hang). */
export const CONFIRM_TIMEOUT_MS = 45_000;
/** Cap for every single RPC call around a send (broadcast, block height, status, account lookups). */
export const RPC_TIMEOUT_MS = 20_000;

export class RpcTimeoutError extends Error {}

/** Rejects with RpcTimeoutError after `ms`; the underlying request is left to settle on its own. */
export function withTimeout<T>(p: Promise<T>, ms: number, what: string): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  return Promise.race([
    p,
    new Promise<never>((_, rej) => {
      timer = setTimeout(() => rej(new RpcTimeoutError(`${what}: no RPC reply after ${Math.round(ms / 1000)} s`)), ms);
    }),
  ]).finally(() => clearTimeout(timer));
}

/** MWA errors that definitely mean nothing was signed/submitted (user declined, not authorised). */
function isDefiniteWalletRefusal(err: unknown): boolean {
  if (decodeError(err).name === "Rejected") return true;
  const t = String((err as Error)?.message ?? err) + String((err as { code?: unknown })?.code ?? "");
  return /declined|NOT_SIGNED|not signed|AUTHORIZATION_FAILED|not authori[sz]ed|WalletNotConnected|WalletNotReady/i.test(t);
}

/** A JSON-RPC error reply means the node refused the tx and did not forward it, except "already processed". */
function isDefiniteSendRejection(err: unknown): boolean {
  if (!(err instanceof SendTransactionError)) return false; // fetch failure / 5xx / timeout: it may have gone out
  return !/already been processed|AlreadyProcessed/i.test(String(err.message));
}

function unconfirmedError(signature: string | undefined, lastValidBlockHeight: number, why: string): FrenTxError {
  return new FrenTxError({
    name: "Unconfirmed",
    message: signature
      ? `Sent, awaiting confirmation (${why.slice(0, 100)}). It may still land until block height ${lastValidBlockHeight}: check Explorer before retrying.`
      : `The wallet gave no clear answer (${why.slice(0, 100)}), so it may have been sent. It can land until block height ${lastValidBlockHeight}: check status before retrying.`,
    signature,
    lastValidBlockHeight,
  });
}

/**
 * Simulate first (so program errors like NotYetUnlocked show up before the wallet popup),
 * then ask the wallet to sign + send, then confirm (capped at CONFIRM_TIMEOUT_MS).
 * Sign-only path: the signature is read from the signed tx and reported via `onSigned` BEFORE it is
 * broadcast, so a lost send response can never lose it. A non-definite send error is resolved by asking
 * the cluster about that signature, never by allowing a resubmit.
 */
export async function sendIxs(
  connection: Connection,
  payer: PublicKey,
  send: Sender,
  ixs: TransactionInstruction[],
  opts: {
    onSent?: (signature: string) => void;
    /** Fires as soon as the signature is known (sign-only path: before broadcasting). */
    onSigned?: (p: { signature: string; lastValidBlockHeight: number }) => void;
    /** Fires after simulation, right BEFORE the wallet opens: persist anything a lost wallet reply must not lose. */
    onBeforeWallet?: (p: { lastValidBlockHeight: number }) => void;
    /**
     * Sign-only path. When given, the wallet only signs and the app submits through ITS devnet
     * connection, so a wallet left on mainnet can never broadcast the transaction elsewhere.
     */
    signTx?: (tx: VersionedTransaction) => Promise<VersionedTransaction>;
    confirmTimeoutMs?: number;
    rpcTimeoutMs?: number;
  } = {},
): Promise<string> {
  const rpcMs = opts.rpcTimeoutMs ?? RPC_TIMEOUT_MS;
  const { blockhash, lastValidBlockHeight } = await withTimeout(connection.getLatestBlockhash("confirmed"), rpcMs, "getLatestBlockhash");
  const tx = buildTx(payer, blockhash, ixs);
  const sim = await withTimeout(
    connection.simulateTransaction(tx, { sigVerify: false, replaceRecentBlockhash: true, commitment: "confirmed" }),
    rpcMs,
    "simulateTransaction",
  );
  if (sim.value.err) {
    throw new FrenTxError(decodeError(JSON.stringify(sim.value.err), sim.value.logs ?? []));
  }
  opts.onBeforeWallet?.({ lastValidBlockHeight });
  let signature: string;
  if (opts.signTx) {
    let signed: VersionedTransaction;
    try {
      signed = await opts.signTx(tx);
    } catch (err) {
      throw new FrenTxError(decodeError(err)); // wallet refused / failed: nothing was broadcast
    }
    const raw = signed.signatures[0];
    if (!raw || raw.every((b) => b === 0)) throw new FrenTxError({ name: "NotSigned", message: "The wallet returned an unsigned transaction. Nothing was sent." });
    signature = normalizeSignature(raw);
    opts.onSigned?.({ signature, lastValidBlockHeight });
    const bytes = signed.serialize();
    try {
      await withTimeout(
        connection.sendRawTransaction(bytes, { skipPreflight: false, preflightCommitment: "confirmed", maxRetries: 5 }),
        rpcMs,
        "sendRawTransaction",
      );
    } catch (err) {
      if (isDefiniteSendRejection(err)) throw new FrenTxError(decodeError(err));
      // Ambiguous (incl. timeout): it may be on its way. Re-broadcasting the SAME bytes is idempotent (same signature).
      await withTimeout(connection.sendRawTransaction(bytes, { skipPreflight: true, maxRetries: 5 }), rpcMs, "sendRawTransaction").catch(() => {});
    }
  } else {
    try {
      signature = normalizeSignature(await send(tx, connection, { skipPreflight: false }));
    } catch (err) {
      // MWA signs AND sends: without a signature we cannot tell whether it went out unless the wallet clearly refused.
      if (isDefiniteWalletRefusal(err)) throw new FrenTxError(decodeError(err));
      throw unconfirmedError(undefined, lastValidBlockHeight, String((err as Error)?.message ?? err));
    }
    opts.onSigned?.({ signature, lastValidBlockHeight });
  }
  opts.onSent?.(signature);
  let res: Awaited<ReturnType<Connection["confirmTransaction"]>>;
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    res = await Promise.race([
      connection.confirmTransaction({ signature, blockhash, lastValidBlockHeight }, "confirmed"),
      new Promise<never>((_, rej) => {
        timer = setTimeout(() => rej(new Error("no confirmation after 45 s")), opts.confirmTimeoutMs ?? CONFIRM_TIMEOUT_MS);
      }),
    ]);
  } catch (err) {
    // Websocket / poll may have missed it or hung: ask the cluster directly before giving up.
    const why = String((err as Error)?.message ?? err);
    const st = await checkSentTx(connection, signature, undefined, lastValidBlockHeight, rpcMs).catch(() => ({ state: "pending" as const, err: undefined }));
    if (st.state === "landed") return signature;
    if (st.state === "expired") {
      throw new FrenTxError({
        name: "Expired",
        message: "Not confirmed and its blockhash has expired, so it can no longer land. Nothing happened; it is safe to try again.",
        signature,
      });
    }
    if (st.state !== "failed") throw unconfirmedError(signature, lastValidBlockHeight, why);
    res = { context: { slot: 0 }, value: { err: (st.rawErr ?? "failed") as TransactionError } };
  } finally {
    clearTimeout(timer);
  }
  if (res.value.err) {
    const confirmErr = JSON.stringify(res.value.err);
    const logs = await withTimeout(connection.getTransaction(signature, { commitment: "confirmed", maxSupportedTransactionVersion: 0 }), rpcMs, "getTransaction")
      .then((t) => t?.meta?.logMessages ?? [])
      .catch(() => [] as string[]); // log lookup failing must not hide the real error code
    throw new FrenTxError({ ...decodeError(confirmErr, logs), signature });
  }
  return signature;
}

// ---------------------------------------------------------------------------
// Activity feed
// ---------------------------------------------------------------------------

export type Activity = {
  signature: string;
  time: number | null;
  ok: boolean;
  label: string;
  detail?: string;
  /** Details (logs) could not be loaded; label is a best guess. */
  partial?: boolean;
};

type TxDetail = Awaited<ReturnType<Connection["getTransaction"]>>;
/** Confirmed transaction details never change, so they are cached by signature for the whole session. */
const txCache = new Map<string, NonNullable<TxDetail>>();

const EVENT_LABELS: Record<string, string> = {
  vaultcreated: "Vault created",
  deposited: "Deposit",
  withdrawrequested: "Withdrawal requested",
  cancelled: "Request cancelled",
  withdrawcancelled: "Request cancelled",
  executed: "Withdrawal executed",
  withdrawexecuted: "Withdrawal executed",
  rescued: "Funds rescued to recovery",
  approved: "Guardian approved early",
};

const IX_LABELS: Record<string, string> = {
  initvault: "Vault created",
  deposit: "Deposit",
  requestwithdraw: "Withdrawal requested",
  cancel: "Request cancelled",
  execute: "Withdrawal executed",
  rescue: "Funds rescued to recovery",
  approve: "Guardian approved early",
};

const short = (k: unknown) => {
  const s = String(k);
  return s.length > 12 ? `${s.slice(0, 4)}…${s.slice(-4)}` : s;
};

export async function fetchActivity(connection: Connection, vault: PublicKey, limit = 15): Promise<Activity[]> {
  const program = getProgram(connection);
  const sigs = await connection.getSignaturesForAddress(vault, { limit }, "confirmed");
  if (!sigs.length) return [];
  const missing = sigs.map((s) => s.signature).filter((s) => !txCache.has(s));
  if (missing.length) {
    const opts = { commitment: "confirmed" as const, maxSupportedTransactionVersion: 0 };
    let got: TxDetail[];
    try {
      got = await connection.getTransactions(missing, opts);
    } catch {
      got = [];
      for (const s of missing) got.push(await connection.getTransaction(s, opts).catch(() => null));
    }
    missing.forEach((s, i) => {
      if (got[i]) txCache.set(s, got[i]!);
    });
  }
  const txs = sigs.map((s) => txCache.get(s.signature) ?? null);
  const parser = new EventParser(PROGRAM_ID, program.coder);
  return sigs.map((s, i) => {
    const logs = txs[i]?.meta?.logMessages ?? [];
    const base = { signature: s.signature, time: s.blockTime ?? null, ok: !s.err, partial: !txs[i] || undefined };
    if (s.err) {
      const e = decodeError(JSON.stringify(s.err), logs);
      return { ...base, label: e.name === "NotYetUnlocked" ? "Blocked by Fren: still locked" : `Rejected: ${e.name}`, detail: e.message };
    }
    try {
      for (const ev of parser.parseLogs(logs)) {
        const label = EVENT_LABELS[norm(ev.name)] ?? ev.name;
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const d: any = ev.data;
        const amount = get(d, "amount");
        const dest = get(d, "destination", "to", "recovery", "by");
        const detail = [amount !== undefined ? `${lamportsToSol(num(amount))} SOL` : null, dest ? `→ ${short(dest)}` : null]
          .filter(Boolean)
          .join(" ");
        return { ...base, label, detail: detail || undefined };
      }
    } catch {
      /* fall through to log-line parsing */
    }
    const ixLine = logs.find((l) => l.startsWith("Program log: Instruction: "));
    if (ixLine) {
      const n = norm(ixLine.replace("Program log: Instruction: ", ""));
      return { ...base, label: IX_LABELS[n] ?? ixLine.replace("Program log: Instruction: ", "") };
    }
    // No program instruction → most likely a plain SOL transfer into the vault.
    const pre = txs[i]?.meta?.preBalances;
    const post = txs[i]?.meta?.postBalances;
    const keys = txs[i]?.transaction.message.getAccountKeys?.().staticAccountKeys;
    const idx = keys?.findIndex((k) => k.equals(vault)) ?? -1;
    if (pre && post && idx >= 0 && post[idx] > pre[idx]) {
      return { ...base, label: "Deposit", detail: `${lamportsToSol(post[idx] - pre[idx])} SOL` };
    }
    return { ...base, label: "Transaction" };
  });
}

/**
 * Where did a sent-but-unconfirmed transaction end up? Checks whether the account it creates already exists
 * (so the create flow never submits a second vault) and the signature status. With `lastValidBlockHeight`:
 * not found + finalized block height already past it = "expired" (can never land, safe to resubmit);
 * otherwise "pending" (may still land, do NOT resubmit).
 */
export async function checkSentTx(
  connection: Connection,
  signature: string | undefined,
  createdAccount?: PublicKey,
  lastValidBlockHeight?: number,
  timeoutMs = RPC_TIMEOUT_MS,
): Promise<{ state: "landed" | "failed" | "pending" | "expired"; err?: FrenErrorInfo; rawErr?: unknown }> {
  // Every query is capped: a hung RPC rejects with RpcTimeoutError, callers keep the pending record and let the user re-check.
  // Height is read FIRST: if it is already past the limit, anything not found below can never appear later.
  const height =
    lastValidBlockHeight != null ? await withTimeout(connection.getBlockHeight("finalized"), timeoutMs, "getBlockHeight").catch(() => null) : null;
  if (createdAccount) {
    const info = await withTimeout(connection.getAccountInfo(createdAccount, "confirmed"), timeoutMs, "getAccountInfo");
    if (info && info.owner.equals(PROGRAM_ID)) return { state: "landed" };
  }
  const st = signature
    ? (await withTimeout(connection.getSignatureStatus(signature, { searchTransactionHistory: true }), timeoutMs, "getSignatureStatus")).value
    : null;
  if (st?.err) return { state: "failed", err: { ...decodeError(JSON.stringify(st.err)), signature }, rawErr: st.err };
  if (st && st.confirmationStatus !== "processed") return { state: "landed" };
  if (!st && height != null && lastValidBlockHeight != null && height > lastValidBlockHeight) return { state: "expired" };
  return { state: "pending" };
}
