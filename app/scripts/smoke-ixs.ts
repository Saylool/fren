// Offline smoke test: builds every Fren instruction from the synced IDL, decodes a vault account and events,
// and checks the wallet-signature normaliser. Exits non-zero on any failed assertion.
// Run: npx tsx scripts/smoke-ixs.ts
import assert from "node:assert/strict";
import { BN, BorshEventCoder, utils } from "@anchor-lang/core";
import { Connection, Keypair, PublicKey, SendTransactionError } from "@solana/web3.js";
import {
  rentFor, sendIxs, FrenTxError, checkSentTx,
  approveIx, cancelIx, executeIx, getProgram, initVaultIxs, normalizeSignature, requestWithdrawIx, rescueIx, decodeError,
  vaultFromAccountInfo, vaultPda, RpcTimeoutError, type VaultView,
} from "../src/lib/fren";
import { PROGRAM_ID } from "../src/lib/config";
import { clearAttemptId, clearPendingCreate, loadAttemptId, loadPendingCreate, saveAttemptId, savePendingCreate } from "../src/lib/pendingCreate";

const c = new Connection("http://127.0.0.1:1"); // never contacted (rent is stubbed below)
(c as unknown as { getMinimumBalanceForRentExemption: (n: number) => Promise<number> }).getMinimumBalanceForRentExemption = async (n) =>
  (n + 128) * 6960;
const [owner, guardian, recovery, dest] = [0, 1, 2, 3].map(() => Keypair.generate().publicKey);
const keyStr = (ks: { pubkey: PublicKey; isSigner: boolean }[]) => ks.map((k) => k.pubkey.toBase58().slice(0, 4) + (k.isSigner ? "*" : "")).join(" ");

(async () => {
  const { vault, ixs } = await initVaultIxs(c, owner, { guardian, recovery, delaySecs: 30, depositSol: 0.5 });
  console.log("init_vault", keyStr(ixs[0].keys), "| deposit ix", ixs.length);
  assert.ok(ixs[0].keys[0].pubkey.equals(owner) && ixs[0].keys[0].isSigner);

  // Account layout (program fix 1: Pending.request_nonce + Vault.request_nonce).
  const p = getProgram(c);
  const name = p.idl.accounts![0].name;
  const data = await p.coder.accounts.encode(name, {
    owner, guardian, recovery, delaySecs: new BN(30), vaultId: new BN(1), bump: 255,
    pending: { amount: new BN(1e8), destination: dest, unlockTs: new BN(123), approved: false, requestNonce: new BN(7) },
    createdTs: new BN(100), requestNonce: new BN(7),
  });
  const view = await vaultFromAccountInfo(c, vault, { owner: PROGRAM_ID, lamports: 1e9, data });
  assert.ok(view, "vault decodes");
  assert.equal(view.createdTs, 100, "createdTs must not be confused with the nonce");
  assert.ok(view.owner.equals(owner) && view.guardian.equals(guardian) && view.recovery.equals(recovery));
  assert.equal(view.pending?.requestNonce, 7);
  assert.equal(view.pending?.amount, 1e8);
  assert.ok(view.pending?.destination.equals(dest));
  assert.equal(view.pending?.unlockTs, 123);
  // memcmp offsets used by listVaults
  assert.ok(new PublicKey(data.subarray(8, 40)).equals(owner), "owner @8");
  assert.ok(new PublicKey(data.subarray(40, 72)).equals(guardian), "guardian @40");
  console.log("vault decode ok: createdTs", view.createdTs, "nonce", view.pending?.requestNonce);

  const v: VaultView = view;
  for (const [n, ix] of [
    ["request", await requestWithdrawIx(c, owner, v, 1e8, dest)],
    ["cancel", await cancelIx(c, guardian, v)],
    ["approve", await approveIx(c, guardian, v)],
    ["execute", await executeIx(c, owner, v)],
    ["rescue", await rescueIx(c, guardian, v)],
  ] as const) {
    console.log(n.padEnd(8), keyStr(ix.keys));
  }
  // approve must carry expected_nonce = pending.request_nonce (u64 LE after the 8-byte discriminator)
  const ap = await approveIx(c, guardian, v);
  assert.equal(ap.data.length, 16);
  assert.equal(new BN(ap.data.subarray(8), "le").toNumber(), 7, "approve passes the pending nonce");
  assert.ok(ap.keys[0].pubkey.equals(guardian) && ap.keys[0].isSigner);

  // WithdrawRequested event: amount / destination decode from the right bytes after the new `owner` field.
  const evCoder = new BorshEventCoder(p.idl);
  const evIdl = p.idl.events!.find((e) => e.name.toLowerCase().includes("withdrawrequested"))!;
  const disc = Buffer.from(evIdl.discriminator);
  // borsh: vault, owner, amount, destination, unlock_ts, request_nonce
  const body = Buffer.concat([vault.toBuffer(), owner.toBuffer(), new BN(1e8).toArrayLike(Buffer, "le", 8), dest.toBuffer(),
    new BN(123).toArrayLike(Buffer, "le", 8), new BN(7).toArrayLike(Buffer, "le", 8)]);
  const ev = evCoder.decode(Buffer.concat([disc, body]).toString("base64"));
  assert.ok(ev, "event decodes");
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const d = ev.data as any;
  assert.equal(d.amount.toString(), "100000000");
  assert.ok(d.destination.equals(dest));
  console.log("WithdrawRequested decode ok:", ev.name, d.amount.toString(), d.destination.toBase58().slice(0, 4));

  // Errors
  assert.equal(decodeError('{"InstructionError":[0,{"Custom":6000}]}', []).name, "NotYetUnlocked");
  assert.equal(decodeError('{"InstructionError":[0,{"Custom":6013}]}', []).name, "StaleApproval");
  assert.equal(decodeError('{"InsufficientFundsForRent":{"account_index":2}}', []).name, "RecipientNeedsRent");

  // MWA returns base64, Wallet Standard returns base58: both must come out as base58.
  const sig = Buffer.from(Keypair.generate().secretKey); // 64 arbitrary bytes
  const b58 = utils.bytes.bs58.encode(sig);
  assert.equal(normalizeSignature(sig.toString("base64")), b58);
  assert.equal(normalizeSignature(b58), b58);
  assert.equal(normalizeSignature(new Uint8Array(sig)), b58);
  assert.throws(() => normalizeSignature("nope"));
  console.log("signature normalise ok (base64 → base58, base58 kept)");
  // Round 2: rent 0 from a JSON-RPC error is rejected and not cached.
  const c0 = new Connection("http://127.0.0.1:1");
  let rentCalls = 0;
  (c0 as unknown as { getMinimumBalanceForRentExemption: () => Promise<number> }).getMinimumBalanceForRentExemption = async () => (rentCalls++ ? 890880 : 0);
  await assert.rejects(rentFor(c0, 77), /invalid rent/);
  assert.equal(await rentFor(c0, 77), 890880, "bad rent is not cached");

  // Round 2: sign-only path broadcasts through the app connection; a missed confirm that the cluster
  // reports as confirmed resolves as success; an unknown one is "Unconfirmed" with the signature kept.
  const fakeSig = utils.bytes.bs58.encode(Buffer.alloc(64, 7));
  const mk = (status: unknown) =>
    ({
      getLatestBlockhash: async () => ({ blockhash: utils.bytes.bs58.encode(Buffer.alloc(32, 1)), lastValidBlockHeight: 1 }),
      simulateTransaction: async () => ({ value: { err: null, logs: [] } }),
      sendRawTransaction: async () => fakeSig,
      confirmTransaction: async () => { throw new Error("block height exceeded"); },
      getSignatureStatus: async () => ({ context: { slot: 1 }, value: status }),
      getBlockHeight: async () => 0,
    }) as unknown as Connection;
  const ix = (await initVaultIxs(c, owner, { guardian, recovery, delaySecs: 30, depositSol: 0 })).ixs;
  const neverSend = async () => { throw new Error("wallet send must not be used on the sign-only path"); };
  // A "wallet" that signs: puts 64 bytes of 7s in the fee-payer slot, so the signature is fakeSig.
  const signTx = async (t: import("@solana/web3.js").VersionedTransaction) => {
    t.signatures[0] = new Uint8Array(64).fill(7);
    return t;
  };
  assert.equal(await sendIxs(mk({ err: null, confirmationStatus: "confirmed" }), owner, neverSend, ix, { signTx }), fakeSig);
  await assert.rejects(sendIxs(mk(null), owner, neverSend, ix, { signTx }), (e: unknown) =>
    e instanceof FrenTxError && e.info.name === "Unconfirmed" && e.info.signature === fakeSig && /awaiting confirmation/.test(e.info.message));
  console.log("rent guard, sign-only send, confirm fallback ok");

  // Round 3 / finding 1: send reply lost. The signature comes from the signed tx and is reported BEFORE
  // broadcast; an ambiguous send error is resolved by querying that signature, never by a fresh submit.
  const lost = (status: unknown, height = 0, sendErr: Error = new Error("fetch failed")) => {
    let sends = 0;
    const conn = Object.assign(mk(status), {
      sendRawTransaction: async () => { sends++; throw sendErr; },
      getBlockHeight: async () => height,
    }) as unknown as Connection;
    return { conn, sends: () => sends };
  };
  const signedBefore: string[] = [];
  const onSigned = (p: { signature: string; lastValidBlockHeight: number }) => signedBefore.push(`${p.signature}@${p.lastValidBlockHeight}`);
  let L = lost(null);
  await assert.rejects(sendIxs(L.conn, owner, neverSend, ix, { signTx, onSigned }), (e: unknown) =>
    e instanceof FrenTxError && e.info.name === "Unconfirmed" && e.info.signature === fakeSig && e.info.lastValidBlockHeight === 1);
  assert.deepEqual(signedBefore, [`${fakeSig}@1`], "signature + lastValidBlockHeight persisted before send");
  assert.equal(L.sends(), 2, "ambiguous send: only the SAME signed bytes are re-broadcast");
  L = lost({ err: null, confirmationStatus: "confirmed" });
  assert.equal(await sendIxs(L.conn, owner, neverSend, ix, { signTx }), fakeSig, "lost reply but landed → success");
  const rejected = new SendTransactionError({ action: "simulate", signature: "", transactionMessage: "Transaction simulation failed: Blockhash not found", logs: [] });
  L = lost(null, 0, rejected);
  await assert.rejects(sendIxs(L.conn, owner, neverSend, ix, { signTx }), (e: unknown) => e instanceof FrenTxError && e.info.name !== "Unconfirmed");
  assert.equal(L.sends(), 1, "a definite RPC rejection is not re-broadcast");
  await assert.rejects(sendIxs(mk(null), owner, neverSend, ix, { signTx: async (t) => t }), (e: unknown) =>
    e instanceof FrenTxError && e.info.name === "NotSigned");
  console.log("lost send reply → signature kept, resolved by status ok");

  // Round 3 / finding 2: confirmation that never returns is capped; pending vs expired by block height.
  const hang = (height: number) =>
    Object.assign(mk(null), { confirmTransaction: () => new Promise(() => {}), getBlockHeight: async () => height }) as unknown as Connection;
  const t0 = Date.now();
  await assert.rejects(sendIxs(hang(1), owner, neverSend, ix, { signTx, confirmTimeoutMs: 50 }), (e: unknown) =>
    e instanceof FrenTxError && e.info.name === "Unconfirmed"); // height 1 <= lastValidBlockHeight 1: may still land
  await assert.rejects(sendIxs(hang(2), owner, neverSend, ix, { signTx, confirmTimeoutMs: 50 }), (e: unknown) =>
    e instanceof FrenTxError && e.info.name === "Expired" && e.info.signature === fakeSig);
  assert.ok(Date.now() - t0 < 5000, "hanging confirm returns on the app timeout");
  const acct = (exists: boolean, status: unknown, height: number) =>
    Object.assign(mk(status), {
      getAccountInfo: async () => (exists ? { owner: PROGRAM_ID, lamports: 1, data: Buffer.alloc(0) } : null),
      getBlockHeight: async () => height,
    }) as unknown as Connection;
  assert.equal((await checkSentTx(acct(true, null, 99), fakeSig, vault, 10)).state, "landed", "vault exists → landed");
  assert.equal((await checkSentTx(acct(false, null, 10), fakeSig, vault, 10)).state, "pending", "height <= lvbh → pending");
  assert.equal((await checkSentTx(acct(false, null, 11), fakeSig, vault, 10)).state, "expired", "height > lvbh → expired");
  assert.equal((await checkSentTx(acct(false, { err: null, confirmationStatus: "processed" }, 11), fakeSig, vault, 10)).state, "pending");
  assert.equal((await checkSentTx(acct(false, { err: { InstructionError: [0, { Custom: 1 }] } }, 0), fakeSig, vault, 10)).state, "failed");
  assert.equal((await checkSentTx(acct(false, null, 11), undefined, vault)).state, "pending", "no lvbh → never claims expired");

  // Pending create survives a reload (persisted per owner), and a throwing storage is never fatal.
  const mem = new Map<string, string>();
  const ls = { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, v), removeItem: (k: string) => void mem.delete(k) };
  const pend = { owner: owner.toBase58(), vault: vault.toBase58(), sig: fakeSig, lastValidBlockHeight: 10, at: 1 };
  savePendingCreate(pend, ls);
  assert.deepEqual(loadPendingCreate(owner.toBase58(), ls), pend, "restored after reload");
  assert.equal(loadPendingCreate(guardian.toBase58(), ls), null, "other wallet sees nothing");
  clearPendingCreate(owner.toBase58(), ls);
  assert.equal(loadPendingCreate(owner.toBase58(), ls), null);
  const bad = { getItem: () => { throw new Error("denied"); }, setItem: () => { throw new Error("denied"); }, removeItem: () => { throw new Error("denied"); } };
  savePendingCreate(pend, bad);
  assert.equal(loadPendingCreate(owner.toBase58(), bad), null);
  clearPendingCreate(owner.toBase58(), bad);
  console.log("confirm timeout, pending/expired, pending-create persistence ok");

  // Round 4 / finding 1: MWA (signAndSend) with an ambiguous reply. The attempt is reported before the wallet
  // opens, a reply without signature is "Unconfirmed" (never a plain failure), and retries reuse the same vault_id.
  const order: string[] = [];
  const mwaLost = async () => { order.push("wallet"); throw new Error("Session closed / websocket dropped"); };
  await assert.rejects(
    sendIxs(mk(null), owner, mwaLost, ix, { onBeforeWallet: (p) => order.push(`before@${p.lastValidBlockHeight}`) }),
    (e: unknown) => e instanceof FrenTxError && e.info.name === "Unconfirmed" && !e.info.signature && e.info.lastValidBlockHeight === 1,
  );
  assert.deepEqual(order, ["before@1", "wallet"], "attempt persisted BEFORE the wallet opens");
  const mwaDecline = async () => { throw new Error("User rejected the request."); };
  await assert.rejects(sendIxs(mk(null), owner, mwaDecline, ix), (e: unknown) => e instanceof FrenTxError && e.info.name === "Rejected");
  const id = "1764200000000";
  const a1 = await initVaultIxs(c, owner, { guardian, recovery, delaySecs: 30, depositSol: 0.1, vaultId: id });
  const a2 = await initVaultIxs(c, owner, { guardian, recovery, delaySecs: 30, depositSol: 0.1, vaultId: id });
  assert.ok(a1.vault.equals(a2.vault) && a1.vault.equals(vaultPda(owner, new BN(id))) && a1.vaultId === id, "retry → same vault PDA");
  saveAttemptId(owner.toBase58(), id, ls);
  assert.equal(loadAttemptId(owner.toBase58(), ls), id, "attempt id survives reload");
  assert.equal(loadAttemptId(guardian.toBase58(), ls), null);
  clearAttemptId(owner.toBase58(), ls);
  assert.equal(loadAttemptId(owner.toBase58(), ls), null);
  assert.equal(loadAttemptId(owner.toBase58(), bad), null);
  saveAttemptId(owner.toBase58(), id, bad);
  // PDA query with no signature: landed if the vault exists, else pending/expired by block height.
  assert.equal((await checkSentTx(acct(true, null, 0), undefined, vault, 10)).state, "landed");
  assert.equal((await checkSentTx(acct(false, null, 11), undefined, vault, 10)).state, "expired");
  console.log("MWA ambiguous reply → Unconfirmed, persisted before wallet, same vault_id ok");

  // Round 4 / finding 2: hung sendRawTransaction and hung status queries are capped.
  const never = () => new Promise<never>(() => {});
  const t1 = Date.now();
  let rawSends = 0;
  const hungSend = Object.assign(mk(null), { sendRawTransaction: () => (rawSends++, never()), confirmTransaction: never, getBlockHeight: async () => 1 }) as unknown as Connection;
  await assert.rejects(sendIxs(hungSend, owner, neverSend, ix, { signTx, confirmTimeoutMs: 50, rpcTimeoutMs: 50 }), (e: unknown) =>
    e instanceof FrenTxError && e.info.name === "Unconfirmed" && e.info.signature === fakeSig);
  assert.equal(rawSends, 2, "hung send: same bytes re-broadcast once, then resolved by status");
  const hungStatus = Object.assign(mk(null), { getAccountInfo: async () => null, getSignatureStatus: never, getBlockHeight: never }) as unknown as Connection;
  await assert.rejects(checkSentTx(hungStatus, fakeSig, vault, 10, 50), (e: unknown) => e instanceof RpcTimeoutError);
  const hungAcct = Object.assign(mk(null), { getAccountInfo: never }) as unknown as Connection;
  await assert.rejects(checkSentTx(hungAcct, undefined, vault, undefined, 50), (e: unknown) => e instanceof RpcTimeoutError);
  const hungHeight = Object.assign(mk(null), { getAccountInfo: async () => null, getBlockHeight: never }) as unknown as Connection;
  assert.equal((await checkSentTx(hungHeight, fakeSig, vault, 10, 50)).state, "pending", "height unknown → never claims expired");
  const hungAll = Object.assign(mk(null), { sendRawTransaction: never, confirmTransaction: never, getSignatureStatus: never, getBlockHeight: never }) as unknown as Connection;
  await assert.rejects(sendIxs(hungAll, owner, neverSend, ix, { signTx, confirmTimeoutMs: 50, rpcTimeoutMs: 50 }), (e: unknown) =>
    e instanceof FrenTxError && e.info.name === "Unconfirmed" && e.info.signature === fakeSig);
  assert.ok(Date.now() - t1 < 5000, "every hung RPC returns on its timeout");
  console.log("send / status timeouts ok");
  console.log("SMOKE OK");
})().catch((e) => {
  console.error("SMOKE FAILED", e);
  process.exit(1);
});
