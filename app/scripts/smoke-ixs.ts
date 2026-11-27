// Offline smoke test: builds every Fren instruction from the synced IDL, decodes a vault account and events,
// and checks the wallet-signature normaliser. Exits non-zero on any failed assertion.
// Run: npx tsx scripts/smoke-ixs.ts
import assert from "node:assert/strict";
import { BN, BorshEventCoder, utils } from "@anchor-lang/core";
import { Connection, Keypair, PublicKey } from "@solana/web3.js";
import {
  rentFor, sendIxs, FrenTxError,
  approveIx, cancelIx, executeIx, getProgram, initVaultIxs, normalizeSignature, requestWithdrawIx, rescueIx, decodeError,
  vaultFromAccountInfo, type VaultView,
} from "../src/lib/fren";
import { PROGRAM_ID } from "../src/lib/config";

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
    }) as unknown as Connection;
  const ix = (await initVaultIxs(c, owner, { guardian, recovery, delaySecs: 30, depositSol: 0 })).ixs;
  const neverSend = async () => { throw new Error("wallet send must not be used on the sign-only path"); };
  const signTx = async (t: import("@solana/web3.js").VersionedTransaction) => t;
  assert.equal(await sendIxs(mk({ err: null, confirmationStatus: "confirmed" }), owner, neverSend, ix, { signTx }), fakeSig);
  await assert.rejects(sendIxs(mk(null), owner, neverSend, ix, { signTx }), (e: unknown) =>
    e instanceof FrenTxError && e.info.name === "Unconfirmed" && e.info.signature === fakeSig && /awaiting confirmation/.test(e.info.message));
  console.log("rent guard, sign-only send, confirm fallback ok");
  console.log("SMOKE OK");
})().catch((e) => {
  console.error("SMOKE FAILED", e);
  process.exit(1);
});
