import { PublicKey } from "@solana/web3.js";
import idlJson from "@/idl/fren.json";

const DEFAULT_RPC = "https://api.devnet.solana.com";
const RPC_OVERRIDE = (process.env.NEXT_PUBLIC_RPC_URL || "").trim();

/**
 * Wallet adapters infer the cluster from the RPC URL text: Wallet Standard uses /\bdevnet\b/ and falls
 * back to MAINNET otherwise (wallet-standard-util getChainForEndpoint), MWA's default the same.
 * So an override must visibly say "devnet" (e.g. https://devnet.helius-rpc.com/?api-key=…); anything else
 * is ignored in favour of the public devnet RPC, and the header shows a warning.
 */
export const RPC_OVERRIDE_REJECTED = !!RPC_OVERRIDE && !/\bdevnet\b/i.test(RPC_OVERRIDE);

/** Devnet RPC. Override with NEXT_PUBLIC_RPC_URL (a private devnet endpoint avoids rate limits). */
export const RPC_URL = RPC_OVERRIDE && !RPC_OVERRIDE_REJECTED ? RPC_OVERRIDE : DEFAULT_RPC;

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
