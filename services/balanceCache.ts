/** Last-known on-chain balances per chain + address, shared by Trade & Swap, Dashboard and Portfolio
 *  so a momentarily unreachable node never makes an existing trustline/balance look missing. */
export interface CachedBal {
  at: number;
  native: number;
  love: number;
  loveTrust: boolean;
  /** every non-zero token line keyed by upper-case currency name */
  tokens: Record<string, number>;
  lines?: any[];
}
const key = (chain: string, addr: string) => `love_bal_cache_v1_${chain}_${addr}`;
export const saveBal = (chain: string, addr: string, b: Omit<CachedBal, 'at'>) => {
  try { localStorage.setItem(key(chain, addr), JSON.stringify({ ...b, at: Date.now() })); } catch {}
};
export const readBal = (chain: string, addr: string): CachedBal | null => {
  try { const v = localStorage.getItem(key(chain, addr)); return v ? JSON.parse(v) : null; } catch { return null; }
};
