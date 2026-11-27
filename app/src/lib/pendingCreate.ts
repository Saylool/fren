/**
 * A vault create that was signed/sent but not confirmed, persisted per owner so a page reload cannot
 * drop the "do not create again" guard. Storage can be missing or throw (private mode): never fatal.
 */
export type PendingCreate = { owner: string; vault: string; sig?: string; lastValidBlockHeight?: number; at: number };

const key = (owner: string) => `fren.pendingCreate.v1.${owner}`;

type Store = Pick<Storage, "getItem" | "setItem" | "removeItem">;
const store = (): Store | null => {
  try {
    return typeof window !== "undefined" ? window.localStorage : null;
  } catch {
    return null;
  }
};

export function loadPendingCreate(owner: string, s: Store | null = store()): PendingCreate | null {
  try {
    const raw = s?.getItem(key(owner));
    if (!raw) return null;
    const p = JSON.parse(raw) as PendingCreate;
    return p && p.owner === owner && typeof p.vault === "string" ? p : null;
  } catch {
    return null;
  }
}

export function savePendingCreate(p: PendingCreate, s: Store | null = store()) {
  try {
    s?.setItem(key(p.owner), JSON.stringify(p));
  } catch {
    /* storage unavailable: in-memory state still guards this tab */
  }
}

export function clearPendingCreate(owner: string, s: Store | null = store()) {
  try {
    s?.removeItem(key(owner));
  } catch {
    /* ignore */
  }
}
