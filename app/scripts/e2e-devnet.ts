// Run from app/: npx tsx scripts/e2e-devnet.ts
import assert from "node:assert/strict";
import { mkdir, mkdtemp, readFile, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import { join } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { fileURLToPath } from "node:url";
import {
  Connection,
  Keypair,
  LAMPORTS_PER_SOL,
  SystemProgram,
  TransactionMessage,
  VersionedTransaction,
  type PublicKey,
  type TransactionInstruction,
} from "@solana/web3.js";
import { explorerAddress, explorerTx, PROGRAM_ID, RPC_URL } from "../src/lib/config";
import {
  approveIx,
  cancelIx,
  decodeError,
  executeIx,
  fetchChainClock,
  fetchVault,
  initVaultIxs,
  isDevnetRpc,
  normalizeSignature,
  requestWithdrawIx,
  rescueIx,
  solToLamports,
  withTimeout,
} from "../src/lib/fren";

const connection = new Connection(RPC_URL, "confirmed");
const deposit = solToLamports(0.1);
const withdrawal = solToLamports(0.05);
const delaySecs = 15;

async function getVault(address: PublicKey) {
  const vault = await fetchVault(connection, address);
  assert.ok(vault, "Confirmed vault account must exist");
  return vault;
}

async function send(
  label: string,
  payer: Keypair,
  instructions: TransactionInstruction[],
  expectedError?: "NotYetUnlocked",
) {
  const { blockhash } = await connection.getLatestBlockhash("confirmed");
  const message = new TransactionMessage({
    payerKey: payer.publicKey,
    recentBlockhash: blockhash,
    instructions,
  }).compileToV0Message();
  const transaction = new VersionedTransaction(message);
  transaction.sign([payer]);
  const signature = normalizeSignature(transaction.signatures[0]);
  console.log(`${label}: ${explorerTx(signature)}`);
  assert.equal(await withTimeout(connection.sendRawTransaction(transaction.serialize(), {
    skipPreflight: expectedError !== undefined,
    preflightCommitment: "confirmed",
    maxRetries: 5,
  }), 20_000, label), signature);

  const deadline = Date.now() + 45_000;
  do {
    const record = await withTimeout(connection.getTransaction(signature, {
      commitment: "confirmed",
      maxSupportedTransactionVersion: 0,
    }), 10_000, label);
    if (record?.meta) {
      if (expectedError) {
        assert.deepEqual(record.meta.err, { InstructionError: [0, { Custom: 6000 }] });
        assert.equal(decodeError(JSON.stringify(record.meta.err), record.meta.logMessages ?? []).name, expectedError);
      } else {
        assert.equal(record.meta.err, null, `${label} failed: ${JSON.stringify(record.meta.err)}`);
      }
      return { ...record, meta: record.meta };
    }
    await sleep(400);
  } while (Date.now() < deadline);
  throw new Error(`${label} did not confirm: ${explorerTx(signature)}`);
}

async function createVault(label: string, owner: Keypair, guardian: PublicKey, recovery: PublicKey) {
  const { vault, ixs } = await initVaultIxs(connection, owner.publicKey, {
    guardian,
    recovery,
    delaySecs,
    depositSol: deposit / LAMPORTS_PER_SOL,
  });
  await send(label, owner, ixs);
  const view = await getVault(vault);
  assert.ok(view.owner.equals(owner.publicKey));
  assert.ok(view.guardian.equals(guardian));
  assert.ok(view.recovery.equals(recovery));
  assert.equal(view.delaySecs, delaySecs);
  assert.equal(view.withdrawable, deposit);
  assert.equal(view.pending, null);
  console.log(`${label} address: ${explorerAddress(vault.toBase58())}`);
  return view;
}

async function main() {
  assert.ok(await isDevnetRpc(connection), "Fren E2E requires a devnet RPC");
  assert.equal(PROGRAM_ID.toBase58(), "BjWnCnvk9Kr5fk7KRC58hCu34cEMqmHFPGHx7jxGPa9s");
  assert.ok((await connection.getAccountInfo(PROGRAM_ID))?.executable, "Fren must be deployed");
  const deployerPath = join(homedir(), ".config/solana/fren-devnet.json");
  const deployer = Keypair.fromSecretKey(Uint8Array.from(JSON.parse(await readFile(deployerPath, "utf8"))));
  const keysRoot = fileURLToPath(new URL("../../ekip/e2e-keys/", import.meta.url));
  await mkdir(keysRoot, { recursive: true, mode: 0o700 });
  const keysDir = await mkdtemp(join(keysRoot, "run-"));
  const roles = ["owner", "guardian", "recovery", "attacker"] as const;
  const [owner, guardian, recovery, attacker] = await Promise.all(roles.map(async (role) => {
    const key = Keypair.generate();
    await writeFile(join(keysDir, `${role}-keypair.json`), JSON.stringify(Array.from(key.secretKey)), {
      flag: "wx",
      mode: 0o600,
    });
    return key;
  }));

  const funding = [0.208, 0.002, 0.002, 0.002].map(solToLamports);
  assert.ok(funding.reduce((sum, amount) => sum + amount, 0) <= solToLamports(0.3));
  await send("Fund test wallets", deployer, [owner, guardian, recovery, attacker].map((key, i) =>
    SystemProgram.transfer({ fromPubkey: deployer.publicKey, toPubkey: key.publicKey, lamports: funding[i] }),
  ));
  const balance = (key: Keypair) => connection.getBalance(key.publicKey, "confirmed");
  const recoveryBefore = await balance(recovery);
  assert.equal(recoveryBefore, solToLamports(0.002));

  const safeVault = await createVault("Create vault 1 and deposit 0.1 SOL", owner, guardian.publicKey, recovery.publicKey);
  const request = async (label: string, vault: typeof safeVault) => {
    await send(label, owner, [await requestWithdrawIx(connection, owner.publicKey, vault, withdrawal, attacker.publicKey)]);
    const updated = await getVault(vault.address);
    assert.ok(updated.pending);
    assert.equal(updated.pending.amount, withdrawal);
    assert.ok(updated.pending.destination.equals(attacker.publicKey));
    assert.equal(updated.pending.approved, false);
    return { ...updated, pending: updated.pending };
  };
  const first = await request("Request 0.05 SOL on vault 1", safeVault);
  await send("Early execute rejected with NotYetUnlocked", attacker, [
    await executeIx(connection, attacker.publicKey, first),
  ], "NotYetUnlocked");
  const stillPending = await getVault(first.address);
  assert.equal(stillPending.withdrawable, deposit);
  assert.equal(stillPending.pending?.requestNonce, first.pending.requestNonce);

  await send("Guardian cancels", guardian, [await cancelIx(connection, guardian.publicKey, stillPending)]);
  const cancelled = await getVault(first.address);
  assert.equal(cancelled.pending, null);
  assert.equal(cancelled.withdrawable, deposit);
  const replacement = await request("Request 0.05 SOL again", cancelled);
  assert.equal(replacement.pending.requestNonce, first.pending.requestNonce + 1);
  await send("Guardian rescues", guardian, [await rescueIx(connection, guardian.publicKey, replacement)]);
  const rescued = await getVault(replacement.address);
  assert.equal(rescued.withdrawable, 0);
  assert.equal(rescued.pending, null);
  assert.equal(await balance(recovery), recoveryBefore + deposit);

  const timedVault = await createVault("Create vault 2 and deposit 0.1 SOL", owner, guardian.publicKey, recovery.publicKey);
  const timed = await request("Request 0.05 SOL on vault 2", timedVault);
  const attackerBefore = await balance(attacker);
  await sleep(16_000);
  const clockDeadline = Date.now() + 30_000;
  while (await fetchChainClock(connection) < timed.pending.unlockTs) {
    assert.ok(Date.now() < clockDeadline, "Devnet clock did not reach unlock time");
    await sleep(500);
  }
  await send("Execute after delay", owner, [await executeIx(connection, owner.publicKey, timed)]);
  const unlocked = await getVault(timed.address);
  assert.equal(unlocked.pending, null);
  assert.equal(unlocked.withdrawable, deposit - withdrawal);
  assert.equal(await balance(attacker), attackerBefore + withdrawal);

  const toApprove = await request("Request 0.05 SOL for nonce approval", unlocked);
  assert.equal(toApprove.pending.requestNonce, timed.pending.requestNonce + 1);
  await send(`Guardian approves nonce ${toApprove.pending.requestNonce}`, guardian, [
    await approveIx(connection, guardian.publicKey, toApprove),
  ]);
  const early = await send("Execute immediately after approval", owner, [
    await executeIx(connection, owner.publicKey, toApprove),
  ]);
  assert.ok(early.blockTime != null && early.blockTime < toApprove.pending.unlockTs, "Approved execute must land before unlock");
  const emptied = await getVault(toApprove.address);
  assert.equal(emptied.pending, null);
  assert.equal(emptied.withdrawable, 0);
  assert.equal(await balance(attacker), attackerBefore + 2 * withdrawal);
  console.log(`Recovery gained ${deposit / LAMPORTS_PER_SOL} SOL and vault 1 has 0 withdrawable SOL`);
  console.log(`Approved execute landed ${toApprove.pending.unlockTs - early.blockTime}s before unlock`);
  console.log("DEVNET E2E PASSED");
}

main().catch((error: unknown) => {
  // RPC errors can include the endpoint URL, whose query string may contain a key.
  const message = error instanceof Error ? error.message : String(error);
  console.error("DEVNET E2E FAILED:", message.split(RPC_URL).join("[devnet RPC]"));
  process.exitCode = 1;
});
