import { mkdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { homedir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { Connection, Keypair, SystemProgram, Transaction } from '@solana/web3.js';
import bs58 from 'bs58';

const keyDir = new URL('./keys/', import.meta.url);
mkdirSync(keyDir, { recursive: true, mode: 0o700 });
const wallets = Object.fromEntries(['owner', 'guardian', 'recovery', 'attacker'].map(role => {
  const path = new URL(`${role}-keypair.json`, keyDir);
  if (existsSync(path)) return [role, Keypair.fromSecretKey(Uint8Array.from(JSON.parse(readFileSync(path, 'utf8'))))];
  const wallet = Keypair.generate();
  writeFileSync(path, JSON.stringify([...wallet.secretKey]), { mode: 0o600, flag: 'wx' });
  return [role, wallet];
}));

const rpc = new Connection('https://api.devnet.solana.com', 'confirmed');
if (await rpc.getGenesisHash() !== 'EtWTRABZaYq6iMfeYKouRu166VU2xqa1wcaWoxPkrZBG') throw new Error('Expected devnet');
const recordPath = new URL('funding.json', keyDir);
let record;
if (existsSync(recordPath)) {
  record = JSON.parse(readFileSync(recordPath, 'utf8'));
  const result = await rpc.getSignatureStatus(record.signature, { searchTransactionHistory: true });
  if (result.value?.err) throw new Error('Existing funding transaction failed');
  if (!result.value) {
    const height = await rpc.getBlockHeight();
    if (height > record.lastValidBlockHeight) throw new Error('Existing funding transaction expired; inspect before retrying');
    if (!record.signed) throw new Error('Missing signed funding transaction');
    await rpc.sendRawTransaction(Buffer.from(record.signed, 'base64'));
  }
} else {
  const funder = Keypair.fromSecretKey(Uint8Array.from(JSON.parse(
    readFileSync(fileURLToPath(new URL(`file://${homedir()}/.config/solana/fren-devnet.json`)), 'utf8'),
  )));
  const amounts = { owner: 160000000, guardian: 4000000, recovery: 2000000 };
  const latest = await rpc.getLatestBlockhash('confirmed');
  const tx = new Transaction({ feePayer: funder.publicKey, ...latest });
  for (const [role, lamports] of Object.entries(amounts)) {
    tx.add(SystemProgram.transfer({ fromPubkey: funder.publicKey, toPubkey: wallets[role].publicKey, lamports }));
  }
  tx.sign(funder);
  const signed = tx.serialize();
  record = { signature: bs58.encode(tx.signature), ...latest, amounts, signed: signed.toString('base64') };
  writeFileSync(recordPath, JSON.stringify(record, null, 2), { mode: 0o600, flag: 'wx' });
  await rpc.sendRawTransaction(signed);
}
const confirmation = await rpc.confirmTransaction({
  signature: record.signature,
  blockhash: record.blockhash,
  lastValidBlockHeight: record.lastValidBlockHeight,
}, 'confirmed');
if (confirmation.value.err) throw new Error('Funding failed');
delete record.signed;
writeFileSync(recordPath, JSON.stringify(record, null, 2), { mode: 0o600 });
console.log('Funding confirmed:', record.signature);
