/** Coin Rewards: vault config (display only; the payout Worker holds the authoritative rates) + chain reads. */
import { CHAIN } from './chain';
import { openNode } from './portfolio';
import { FAUCET_URL, payoutAddress } from './faucet';

export interface Vault { sym: string; name: string; apy: number; issuer: string; names: string[]; blurb: string; base?: boolean; }
const XR: Vault[] = [
  { sym: 'LOVE', name: 'LoveCoin', apy: 25, issuer: 'rDpdyF9LtYpwRdHZs8sghaPscE8rH9sgfs', names: ['LOVE'], blurb: 'The base holder reward for the whole network.', base: true },
  { sym: 'UNIONCOIN', name: 'UnionCoin', apy: 100, issuer: 'rMYeffeDZeJtMWDM7StFj3hQxpB5KL6hfa', names: ['UnionCoin', 'UNIONCOIN'], blurb: 'Charity peace protocol and liquidity pillar.' },
  { sym: 'DRIPPED', name: 'Dripped', apy: 10, issuer: 'rKtfM2S7EVkp3vF5WVM44L8RyGjrmE4ZG5', names: ['DRIPPED'], blurb: 'Digital art canvas for collectors.' },
  { sym: 'JOY', name: 'JOY AI', apy: 100, issuer: 'rLPDd1bGyfJT4DFq95aP825mJbLpTczpnc', names: ['JOY'], blurb: 'Emotional-intelligence sanctuary assistant.' },
  { sym: 'ROBIN', name: 'RobinGPT', apy: 100, issuer: 'r3T5NyAWDbH4cWqnN7beRjESyyH3HpDwXS', names: ['ROBIN'], blurb: 'Sentiment analysis and data protocol.' },
  { sym: 'GOLDPEPE', name: 'GoldPepe', apy: 100, issuer: 'rsVBF9xgCCWJuNWkMn7qa4KZovtWnpPF4G', names: ['GOLDPEPE'], blurb: 'The meme-fi gold standard on XRPL.' },
];
const LU: Vault[] = [
  { sym: 'LOVE', name: 'LoveCoin', apy: 5, issuer: 'rf4D8RCwu3GsMtguZdM4xEE87Kwg2mFNV', names: ['LOVE'], blurb: 'The base holder reward on LUMA.', base: true },
  { sym: 'AIX', name: 'AIX', apy: 5, issuer: 'rEzKBPVZT3tJcRdqsYXM31CFVBuxsBTuBE', names: ['AIX'], blurb: 'AI platform token on LUMA.' },
  { sym: 'UNION', name: 'UnionCoin', apy: 5, issuer: 'rGKK4SmaEmbjWNAtQVTtUd5PRawCkMmGs4', names: ['UNION'], blurb: 'UnionCoin on LUMA.' },
  { sym: 'BONSAI', name: 'BONSAI', apy: 5, issuer: 'rQf1oGMAWkAfCpGmiVkVEri4NgdPzn8FdF', names: ['BONSAI'], blurb: 'BONSAI studio and finance token.' },
];
export const VAULTS: Vault[] = CHAIN.isLuma ? LU : XR;
export const hexName = (n: string) => n.length === 40 ? n.toUpperCase() : Array.from(n).map(c => c.charCodeAt(0).toString(16).padStart(2, '0')).join('').toUpperCase().padEnd(40, '0');
const matches = (l: any, v: Vault) => l.account === v.issuer && v.names.some(n => String(l.currency).toUpperCase() === n.toUpperCase() || String(l.currency).toUpperCase() === hexName(n));

export interface VaultState { trust: boolean; balance: number; currency?: string; reserve: number | null; }
export async function readVaults(address: string | null): Promise<{ states: Record<string, VaultState>; ok: boolean }> {
  const payout = await payoutAddress();
  const states: Record<string, VaultState> = {}; VAULTS.forEach(v => { states[v.sym] = { trust: false, balance: 0, reserve: null }; });
  const all = async (rpc: any, account: string) => { let m: any, out: any[] = []; do { const r = await rpc('account_lines', { account, ledger_index: 'validated', limit: 400, ...(m ? { marker: m } : {}) }); out = out.concat(r.lines || []); m = r.marker; } while (m && out.length < 4000); return out; };
  for (const url of CHAIN.nodes) {
    let c: Awaited<ReturnType<typeof openNode>> | null = null;
    try {
      c = await openNode(url, 5000);
      if (address) { try { const ls = await all(c.rpc, address); VAULTS.forEach(v => { const l = ls.find(x => matches(x, v)); if (l) states[v.sym] = { ...states[v.sym], trust: true, balance: Math.max(0, parseFloat(l.balance)), currency: l.currency }; }); } catch (e: any) { if (e?.code !== 'actNotFound') throw e; } }
      if (payout) { try { const ps = await all(c.rpc, payout); VAULTS.forEach(v => { const l = ps.find(x => matches(x, v)); states[v.sym].reserve = l ? Math.abs(parseFloat(l.balance)) : 0; }); } catch {} }
      c.close(); return { states, ok: true };
    } catch { try { c?.close(); } catch {} }
  }
  return { states, ok: false };
}

export interface RewardResult { ok: boolean; hash?: string; amount?: number; error?: string; nextClaimAt?: number; }
export async function claimReward(address: string, token: string): Promise<RewardResult> {
  if (!FAUCET_URL) return { ok: false, error: 'The rewards payout service is not deployed for this site yet.' };
  try {
    const r = await fetch(`${FAUCET_URL}/lc/rewards`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ chain: CHAIN.id, address, token }) });
    const j: any = await r.json().catch(() => ({}));
    if (r.ok && j.hash) return { ok: true, hash: j.hash, amount: j.amount };
    return { ok: false, error: j.error || `Payout service returned ${r.status}`, nextClaimAt: j.nextClaimAt };
  } catch { return { ok: false, error: 'Could not reach the payout service. Try again in a moment.' }; }
}

/** Register a vault on the server the first time you hold the token, so server and screen share one clock. */
export async function startVault(address: string, token: string): Promise<number | null> {
  if (!FAUCET_URL) return null;
  try {
    const r = await fetch(`${FAUCET_URL}/lc/rewards`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ chain: CHAIN.id, address, token, start: true }) });
    const j: any = await r.json().catch(() => ({}));
    return r.ok && j.nextClaimAt ? j.nextClaimAt : null;
  } catch { return null; }
}

export interface MeInfo { faucetLast: number | null; vaultLast: Record<string, number | null>; vaultNext: Record<string, number | null>; auto: { faucet: boolean; vaults: string[] }; }
export async function fetchMe(address: string): Promise<MeInfo | null> {
  if (!FAUCET_URL) return null;
  try { const j: any = await (await fetch(`${FAUCET_URL}/lc/me?chain=${CHAIN.id}&address=${encodeURIComponent(address)}`)).json(); return j.ok ? j : null; } catch { return null; }
}
export interface Activity { ts: number; kind: 'faucet' | 'reward'; token: string; to: string; amount: number; hash: string; }
export async function fetchActivity(): Promise<Activity[]> {
  if (!FAUCET_URL) return [];
  try { const j: any = await (await fetch(`${FAUCET_URL}/lc/activity?chain=${CHAIN.id}`)).json(); return j.items || []; } catch { return []; }
}
export interface PayStats { totals: Record<string, { count: number; amount: number; since?: number }>; autoEnrolled: number; }
export async function fetchPayStats(): Promise<PayStats | null> {
  if (!FAUCET_URL) return null;
  try { const j: any = await (await fetch(`${FAUCET_URL}/lc/stats?chain=${CHAIN.id}`)).json(); return j.ok ? { totals: j.totals || {}, autoEnrolled: j.autoEnrolled || 0 } : null; } catch { return null; }
}
export async function saveAuto(address: string, faucet: boolean, vaults: string[]): Promise<boolean> {
  if (!FAUCET_URL) return false;
  try { const r = await fetch(`${FAUCET_URL}/lc/auto`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ chain: CHAIN.id, address, faucet, vaults }) }); return r.ok; } catch { return false; }
}
