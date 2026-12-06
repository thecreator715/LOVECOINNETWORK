/**
 * Cross-chain LOVE portfolio data. Talks straight to each chain's nodes over a short-lived
 * WebSocket (independent of the active-chain switch), so one connected wallet can be read on
 * XRPL and LUMA at the same time. Accounts are the same 20-byte ID on both chains (r… on the
 * wire, L… shown to LUMA users).
 */
import { CHAIN_INFO } from './chain';

export type PChain = 'XRPL' | 'LUMA';
export const LOVE_HEX = '4C4F564500000000000000000000000000000000';

export interface LoveTx { hash: string; date: number | null; dir: 'in' | 'out'; amount: number; peer: string; type: string; ok: boolean; }
export interface ChainPortfolio {
  chain: PChain;
  status: 'ok' | 'offline';
  node?: string;
  ledger?: number;
  activated: boolean;
  nativeBalance: number;
  ownerCount: number;
  trustline: boolean;
  loveBalance: number;
  loveLimit: number;
  frozen: boolean;
  /** native coin per 1 LOVE from the AMM pool, 0 when no pool. */
  price: number;
  poolLove: number;
  poolNative: number;
  hasPool: boolean;
  txs: LoveTx[];
  received: number;
  sent: number;
  fetchedAt: number;
}

const empty = (chain: PChain): ChainPortfolio => ({
  chain, status: 'offline', activated: false, nativeBalance: 0, ownerCount: 0, trustline: false, loveBalance: 0, loveLimit: 0,
  frozen: false, price: 0, poolLove: 0, poolNative: 0, hasPool: false, txs: [], received: 0, sent: 0, fetchedAt: Date.now(),
});

type Rpc = (command: string, params?: Record<string, any>) => Promise<any>;

export function openNode(url: string, timeoutMs = 4500): Promise<{ rpc: Rpc; close: () => void }> {
  return new Promise((resolve, reject) => {
    let ws: WebSocket;
    try { ws = new WebSocket(url); } catch (e) { reject(e); return; }
    let n = 0; const waiting = new Map<number, { res: (v: any) => void; rej: (e: any) => void }>();
    const timer = setTimeout(() => { try { ws.close(); } catch {} reject(new Error('timeout')); }, timeoutMs);
    ws.onerror = () => { clearTimeout(timer); reject(new Error('socket error')); };
    ws.onclose = () => { waiting.forEach(w => w.rej(new Error('closed'))); };
    ws.onmessage = (ev) => {
      try {
        const m = JSON.parse(ev.data as string);
        const w = waiting.get(m.id);
        if (w) { waiting.delete(m.id); m.status === 'error' || m.error ? w.rej(Object.assign(new Error(m.error_message || m.error || 'error'), { code: m.error })) : w.res(m.result ?? m); }
      } catch {}
    };
    ws.onopen = () => {
      clearTimeout(timer);
      const rpc: Rpc = (command, params = {}) => new Promise((res, rej) => {
        const id = ++n; waiting.set(id, { res, rej });
        ws.send(JSON.stringify({ id, command, ...params }));
        setTimeout(() => { if (waiting.has(id)) { waiting.delete(id); rej(new Error('rpc timeout')); } }, 9000);
      });
      resolve({ rpc, close: () => { try { ws.close(); } catch {} } });
    };
  });
}

const num = (v: any) => { const x = parseFloat(v); return Number.isFinite(x) ? x : 0; };
const isLove = (c: string) => c === 'LOVE' || c === LOVE_HEX;

export async function fetchChainPortfolio(chain: PChain, rAddr: string): Promise<ChainPortfolio> {
  const info = CHAIN_INFO[chain];
  const out = empty(chain);
  for (const url of info.nodes.slice(0, 3)) {
    let conn: { rpc: Rpc; close: () => void } | null = null;
    try {
      conn = await openNode(url);
      const { rpc } = conn;
      const si = await rpc('server_info').catch(() => null);
      out.ledger = si?.info?.validated_ledger?.seq;
      out.status = 'ok'; out.node = url;

      try {
        const ai = await rpc('account_info', { account: rAddr, ledger_index: 'validated' });
        out.activated = true;
        out.nativeBalance = num(ai.account_data.Balance) / 1e6;
        out.ownerCount = ai.account_data.OwnerCount || 0;
      } catch (e: any) { if (e.code !== 'actNotFound') throw e; }

      if (out.activated) {
        const lines: any[] = []; let marker: any;
        do {
          const r = await rpc('account_lines', { account: rAddr, ledger_index: 'validated', limit: 400, ...(marker ? { marker } : {}) });
          lines.push(...(r.lines || [])); marker = r.marker;
        } while (marker);
        const l = lines.find(x => x.account === info.loveIssuer && isLove(x.currency));
        if (l) { out.trustline = true; out.loveBalance = num(l.balance); out.loveLimit = num(l.limit); out.frozen = !!(l.freeze || l.freeze_peer); }

        try {
          const tx = await rpc('account_tx', { account: rAddr, limit: 60, ledger_index_min: -1, ledger_index_max: -1 });
          for (const t of tx.transactions || []) {
            const x = t.tx || t.tx_json || {}; const meta = t.meta || {};
            const amt = meta.delivered_amount && typeof meta.delivered_amount === 'object' ? meta.delivered_amount : x.Amount;
            if (x.TransactionType !== 'Payment' || !amt || typeof amt !== 'object' || !isLove(amt.currency) || amt.issuer !== info.loveIssuer) continue;
            const dir: 'in' | 'out' = x.Destination === rAddr ? 'in' : 'out';
            const v = num(amt.value);
            out.txs.push({ hash: x.hash || t.hash, date: x.date != null ? (x.date + 946684800) * 1000 : null, dir, amount: v, peer: dir === 'in' ? x.Account : x.Destination, type: x.TransactionType, ok: meta.TransactionResult === 'tesSUCCESS' });
            if (meta.TransactionResult === 'tesSUCCESS') { if (dir === 'in') out.received += v; else out.sent += v; }
          }
        } catch {}
      }

      // AMM pool LOVE / native (LUMA may name its native coin "XRP" or "LUMA")
      const hex = LOVE_HEX;
      for (const nat of chain === 'LUMA' ? ['XRP', 'LUMA'] : ['XRP']) {
        try {
          const r = await rpc('amm_info', { asset: { currency: nat }, asset2: { currency: hex, issuer: info.loveIssuer } });
          const a = r.amm?.amount, b = r.amm?.amount2;
          const nativeDrops = typeof a === 'string' ? num(a) : typeof b === 'string' ? num(b) : 0;
          const love = typeof a === 'object' ? num(a?.value) : typeof b === 'object' ? num(b?.value) : 0;
          if (nativeDrops > 0 && love > 0) { out.hasPool = true; out.poolNative = nativeDrops / 1e6; out.poolLove = love; out.price = out.poolNative / love; }
          break;
        } catch {}
      }
      out.fetchedAt = Date.now();
      conn.close();
      return out;
    } catch {
      try { conn?.close(); } catch {}
      out.status = 'offline';
    }
  }
  out.fetchedAt = Date.now();
  return out;
}

export const TIERS = [
  { name: 'Seed', min: 1 },
  { name: 'Bronze', min: 1_000 },
  { name: 'Silver', min: 10_000 },
  { name: 'Gold', min: 100_000 },
  { name: 'Diamond', min: 1_000_000 },
];

export function tierFor(total: number) {
  let idx = -1;
  TIERS.forEach((t, i) => { if (total >= t.min) idx = i; });
  const cur = idx >= 0 ? TIERS[idx] : null;
  const next = TIERS[idx + 1] || null;
  const pct = !next ? 100 : Math.max(0, Math.min(100, ((total - (cur?.min ?? 0)) / (next.min - (cur?.min ?? 0))) * 100));
  return { cur, next, pct, level: idx + 1 };
}
