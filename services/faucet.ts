/**
 * Faucet payout + stats. Payouts are made by a server-side Worker that holds the payout key
 * (XRPL: the rphat… fee wallet, LUMA: the genesis wallet). No key ever ships in the browser.
 * Set VITE_FAUCET_URL to the deployed Worker; without it the faucet is read-only (stats still work).
 */
import { CHAIN } from './chain';
import { openNode } from './portfolio';
import { lumaToR } from './lumaAddr';
import { LUMA_GENESIS_WALLET } from './network';

export const FAUCET_URL: string = ((import.meta as any).env?.VITE_FAUCET_URL || 'https://lovecoin-payout.aixalpha.workers.dev').replace(/\/$/, '');
export const XRPL_PAYOUT_WALLET = 'rphatRpwXcPAo7CVm46dC78JAQ6kLMqb2M';
export const STANDARD_CLAIM = 5;
export const PREMIUM_CLAIM = 1000;
export const COOLDOWN_MS = 24 * 60 * 60 * 1000;
export const LOVE_HEX = '4C4F564500000000000000000000000000000000';

export async function payoutAddress(): Promise<string> {
  if (!CHAIN.isLuma) return XRPL_PAYOUT_WALLET;
  return (await lumaToR(LUMA_GENESIS_WALLET)) || '';
}

export interface Claim { hash: string; to: string; amount: number; ts: number; }
export interface FaucetStats {
  native: number | null; love: number | null; claims: Claim[];
  total: number; count: number; recipients: number; last24hCount: number; last24hVolume: number;
  largest: number; premiumCount: number; avg: number; hourly: number[]; sampled: boolean; ok: boolean;
}

const isLove = (a: any) => a && typeof a === 'object' && a.issuer === CHAIN.loveIssuer && (a.currency === 'LOVE' || a.currency === LOVE_HEX);
const RIPPLE_EPOCH = 946684800;

export async function fetchFaucetStats(): Promise<FaucetStats> {
  const empty: FaucetStats = { native: null, love: null, claims: [], total: 0, count: 0, recipients: 0, last24hCount: 0, last24hVolume: 0, largest: 0, premiumCount: 0, avg: 0, hourly: Array(24).fill(0), sampled: false, ok: false };
  const addr = await payoutAddress(); if (!addr) return empty;
  for (const url of CHAIN.nodes) {
    let conn: Awaited<ReturnType<typeof openNode>> | null = null;
    try {
      conn = await openNode(url, 5000);
      const { rpc } = conn;
      const out = { ...empty, hourly: Array(24).fill(0) };
      try { const ai = await rpc('account_info', { account: addr, ledger_index: 'validated' }); out.native = parseFloat(ai.account_data.Balance) / 1e6; } catch {}
      try {
        let marker: any; let lines: any[] = [];
        do { const r: any = await rpc('account_lines', { account: addr, ledger_index: 'validated', limit: 400, ...(marker ? { marker } : {}) }); lines = lines.concat(r.lines || []); marker = r.marker; } while (marker && lines.length < 2000);
        const m = lines.find(l => l.account === CHAIN.loveIssuer && (l.currency === 'LOVE' || l.currency === LOVE_HEX));
        out.love = m ? Math.abs(parseFloat(m.balance)) : 0;
      } catch {}
      const claims: Claim[] = []; let marker: any; let pages = 0;
      do {
        const r: any = await rpc('account_tx', { account: addr, ledger_index_min: -1, ledger_index_max: -1, limit: 200, forward: false, ...(marker ? { marker } : {}) });
        for (const it of r.transactions || []) {
          const tx = it.tx || it.tx_json || it.transaction; if (!tx) continue;
          if (tx.TransactionType !== 'Payment' || tx.Account !== addr || !isLove(tx.Amount)) continue;
          if (it.meta && typeof it.meta !== 'string' && it.meta.TransactionResult !== 'tesSUCCESS') continue;
          const v = parseFloat(tx.Amount.value); if (!(v > 0)) continue;
          claims.push({ hash: tx.hash || it.hash, to: tx.Destination, amount: v, ts: ((tx.date || it.tx_json?.date || 0) + RIPPLE_EPOCH) * 1000 });
        }
        marker = r.marker; pages++;
      } while (marker && pages < 3);
      out.sampled = !!marker;
      out.claims = claims; out.count = claims.length;
      out.total = claims.reduce((a, c) => a + c.amount, 0);
      out.recipients = new Set(claims.map(c => c.to)).size;
      out.largest = claims.reduce((a, c) => Math.max(a, c.amount), 0);
      out.premiumCount = claims.filter(c => c.amount >= PREMIUM_CLAIM).length;
      out.avg = out.count ? out.total / out.count : 0;
      const now = Date.now();
      claims.forEach(c => { const age = now - c.ts; if (age >= 0 && age < 864e5) { out.last24hCount++; out.last24hVolume += c.amount; out.hourly[23 - Math.min(23, Math.floor(age / 36e5))]++; } });
      out.ok = true; conn.close(); return out;
    } catch { try { conn?.close(); } catch {} }
  }
  return empty;
}

export interface ClaimResult { ok: boolean; hash?: string; amount?: number; error?: string; nextClaimAt?: number; }
export async function requestClaim(address: string, premium: boolean): Promise<ClaimResult> {
  if (!FAUCET_URL) return { ok: false, error: 'Payouts are not connected yet. The faucet payout service has not been deployed for this site.' };
  try {
    const r = await fetch(`${FAUCET_URL}/lc/faucet`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ chain: CHAIN.id, address, premium }) });
    const j: any = await r.json().catch(() => ({}));
    if (r.ok && j.hash) return { ok: true, hash: j.hash, amount: j.amount };
    return { ok: false, error: j.error || `Payout service returned ${r.status}`, nextClaimAt: j.nextClaimAt };
  } catch (e: any) { return { ok: false, error: 'Could not reach the payout service. Try again in a moment.' }; }
}
