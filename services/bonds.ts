/** Love Bonds: LOVE-backed redeemable NFTs on XRPL and LUMA. The vault Worker is the only authority on face value. */
import { CHAIN } from './chain';
import { openNode } from './portfolio';
import { FAUCET_URL, XRPL_PAYOUT_WALLET } from './faucet';
import { lumaToR } from './lumaAddr';
import { LUMA_GENESIS_WALLET } from './network';

export const BOND_TAXON = 777;
export const LOVE_HEX = '4C4F564500000000000000000000000000000000';
export const hexStr = (s: string) => Array.from(new TextEncoder().encode(s), b => b.toString(16).padStart(2, '0')).join('').toUpperCase();
export const unhexStr = (h: string) => { try { const a = h.match(/../g) || []; return new TextDecoder().decode(new Uint8Array(a.map(x => parseInt(x, 16)))); } catch { return ''; } };

export const bondUri = (serial: string, amount: number) => `lovebond://v2?s=${serial}&a=${amount}&c=${CHAIN.id}`;
export const newSerial = () => { const a = new Uint8Array(8); crypto.getRandomValues(a); const al = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; return 'LB-' + Array.from(a, x => al[x % al.length]).join(''); };
export const parseUri = (hex: string): { serial: string | null; claimed: number | null; legacy: boolean } => {
  const u = unhexStr(hex || '');
  const m = u.match(/[?&]s=(LB-[A-Z0-9]+)/);
  if (m) { const a = u.match(/[&?]a=([\d.]+)/); return { serial: m[1], claimed: a ? parseFloat(a[1]) : null, legacy: false }; }
  return { serial: null, claimed: null, legacy: u.startsWith('lovedollars://') };
};

export async function reserveWallet(): Promise<string> { return CHAIN.isLuma ? (await lumaToR(LUMA_GENESIS_WALLET)) || '' : XRPL_PAYOUT_WALLET; }

export interface Bond { serial: string; nftId: string; amount: number; owner: string; ts: number; status: 'active' | 'redeeming' | 'redeemed' | 'refunded'; payHash: string; redeemedAt?: number; payoutHash?: string; redeemedBy?: string; }
export interface HeldNft { nftId: string; serial: string | null; claimed: number | null; legacy: boolean; issuer: string; bond: Bond | null; }
export interface BondStats { totals: { issued: { count: number; amount: number }; redeemed: { count: number; amount: number }; refunded: { count: number; amount: number }; since?: number }; outstanding: number; reserve: number | null; wallet: string; reserveRatio: number | null; }
export interface FeedItem { ts: number; type: 'mint' | 'redeem' | 'refund'; serial: string; address: string; amount: number; hash: string; }

const call = async (path: string, body?: any): Promise<any> => {
  if (!FAUCET_URL) return { error: 'The vault service is not connected.' };
  try {
    const r = await fetch(`${FAUCET_URL}${path}`, body ? { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ chain: CHAIN.id, ...body }) } : undefined);
    const j: any = await r.json().catch(() => ({})); return r.ok ? j : { error: j.error || `Vault service returned ${r.status}` };
  } catch { return { error: 'Could not reach the vault service. Try again in a moment.' }; }
};
export const bondStats = async (): Promise<BondStats | null> => { const j = await call(`/lc/bond/stats?chain=${CHAIN.id}`); return j.ok ? j : null; };
export const bondFeed = async (): Promise<FeedItem[]> => { const j = await call(`/lc/bond/feed?chain=${CHAIN.id}`); return j.items || []; };
export const bondGet = async (q: { serial?: string; id?: string }): Promise<Bond | null> => { const j = await call(`/lc/bond/get?chain=${CHAIN.id}${q.serial ? `&serial=${encodeURIComponent(q.serial)}` : ''}${q.id ? `&id=${encodeURIComponent(q.id)}` : ''}`); return j.bond || null; };
export const bondLookup = async (ids: string[]): Promise<Record<string, Bond>> => { if (!ids.length) return {}; const j = await call(`/lc/bond/lookup?chain=${CHAIN.id}&ids=${ids.join(',')}`); return j.bonds || {}; };
export const bondRegister = (address: string, serial: string, payHash: string) => call('/lc/bond/register', { address, serial, payHash });
export const bondRedeem = (address: string, nftId: string, burnHash: string) => call('/lc/bond/redeem', { address, nftId, burnHash });
export const bondRefund = (address: string, serial: string, payHash: string) => call('/lc/bond/refund', { address, serial, payHash });

export interface ChainRead { love: number; trust: boolean; native: number | null; nfts: HeldNft[]; reserveInc: number | null; baseReserve: number | null; feeDrops: number | null; ok: boolean; }
export async function readChain(address: string): Promise<ChainRead> {
  const out: ChainRead = { love: 0, trust: false, native: null, nfts: [], reserveInc: null, baseReserve: null, feeDrops: null, ok: false };
  for (const url of CHAIN.nodes) {
    let c: Awaited<ReturnType<typeof openNode>> | null = null;
    try {
      c = await openNode(url, 5000); const { rpc } = c;
      try { const si: any = await rpc('server_info', {}); const v = si.info?.validated_ledger; if (v) { out.reserveInc = v.reserve_inc_xrp ?? null; out.baseReserve = v.reserve_base_xrp ?? null; } } catch {}
      try { const f: any = await rpc('fee', {}); out.feeDrops = parseFloat(f.drops?.open_ledger_fee ?? f.drops?.base_fee ?? '10'); } catch {}
      try { const ai: any = await rpc('account_info', { account: address, ledger_index: 'validated' }); out.native = parseFloat(ai.account_data.Balance) / 1e6; } catch (e: any) { if (e?.code !== 'actNotFound') throw e; out.native = 0; }
      try {
        let m: any, ls: any[] = []; do { const r: any = await rpc('account_lines', { account: address, ledger_index: 'validated', limit: 400, ...(m ? { marker: m } : {}) }); ls = ls.concat(r.lines || []); m = r.marker; } while (m && ls.length < 4000);
        const l = ls.find(x => x.account === CHAIN.loveIssuer && (x.currency === 'LOVE' || x.currency === LOVE_HEX)); if (l) { out.trust = true; out.love = Math.max(0, parseFloat(l.balance)); }
      } catch {}
      let m: any, all: any[] = []; do { const r: any = await rpc('account_nfts', { account: address, limit: 400, ...(m ? { marker: m } : {}) }); all = all.concat(r.account_nfts || []); m = r.marker; } while (m && all.length < 2000);
      const mine = all.filter(n => Number(n.NFTokenTaxon) === BOND_TAXON).map(n => { const p = parseUri(n.URI); return { nftId: n.NFTokenID as string, serial: p.serial, claimed: p.claimed, legacy: p.legacy, issuer: n.Issuer as string, bond: null as Bond | null }; });
      const known = await bondLookup(mine.filter(x => x.serial).map(x => x.nftId)); mine.forEach(x => { x.bond = known[x.nftId.toUpperCase()] || null; });
      out.nfts = mine; out.ok = true; c.close(); return out;
    } catch { try { c?.close(); } catch {} }
  }
  return out;
}
