import { PublicKey } from "@solana/web3.js";
import idlJson from "@/idl/fren.json";

/** Devnet RPC. Override with NEXT_PUBLIC_RPC_URL (a private devnet endpoint avoids rate limits). */
export const RPC_URL =
  process.env.NEXT_PUBLIC_RPC_URL || "https://api.devnet.solana.com";

/** Program ID: NEXT_PUBLIC_PROGRAM_ID, falling back to the address in the IDL. */
export const PROGRAM_ID = new PublicKey(
  process.env.NEXT_PUBLIC_PROGRAM_ID || (idlJson as { address: string }).address,
);

/** True while app/src/idl/fren.json is the hand-written placeholder (no real build synced yet). */
export const IDL_IS_PLACEHOLDER = String(
  (idlJson as { metadata?: { description?: string } }).metadata?.description ?? "",
).startsWith("PLACEHOLDER");

export const CLUSTER = "devnet";

export function explorerTx(sig: string) {
  return `https://explorer.solana.com/tx/${sig}?cluster=${CLUSTER}`;
}
export function explorerAddress(addr: string) {
  return `https://explorer.solana.com/address/${addr}?cluster=${CLUSTER}`;
}
