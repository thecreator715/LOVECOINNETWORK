/**
 * Live market stats per token, per chain: AMM spot price, 24h change (amm_info at a past ledger),
 * 24h AMM volume (native-coin movement of the pool account over the last 24h), supply from the
 * issuer's obligations and market cap. Anything that can't be read (token not minted, no pool,
 * history not available on the node) comes back null and the UI shows "-".
 */
import { CHAIN_INFO } from './chain';
import { openNode, PChain } from './portfolio';

export interface TokenStat {
  minted: boolean;
  hasPool: boolean;
  priceNative: number | null;
  change24h: number | null;     // percent
  volNative24h: number | null;  // native-coin volume through the AMM in 24h
  volApprox: boolean;           // true when the history window was capped
  supply: number | null;
  mcapNative: number | null;
  poolNative: number | null;
}
export interface TokenReq { key: string; currency: string; issuer: string; }

export const toHexCurrency = (c: string) => c.length === 40 ? c.toUpperCase() : Array.from(c).map(ch => ch.charCodeAt(0).toString(16).padStart(2, '0')).join('').toUpperCase().padEnd(40, '0');
const num = (v: any) => { const x = parseFloat(v); return Number.isFinite(x) ? x : 0; };

const blank = (): TokenStat => ({ minted: false, hasPool: false, priceNative: null, change24h: null, volNative24h: null, volApprox: false, supply: null, mcapNative: null, poolNative: null });

export async function fetchTokenStats(chain: PChain, tokens: TokenReq[]): Promise<Record<string, TokenStat>> {
  const out: Record<string, TokenStat> = {};
  tokens.forEach(t => { out[t.key] = blank(); });
  const info = CHAIN_INFO[chain];
  const natives = chain === 'LUMA' ? ['XRP', 'LUMA'] : ['XRP'];

  for (const url of info.nodes.slice(0, 3)) {
    let conn: Awaited<ReturnType<typeof openNode>> | null = null;
    try {
      conn = await openNode(url, 4500);
      const { rpc } = conn;
      const si = await rpc('server_info');
      const seq: number = si.info.validated_ledger.seq;
      const closeSecs = chain === 'LUMA' ? 4 : 3.7;
      const pastSeq = Math.max(1, seq - Math.round(86400 / closeSecs));
      const obCache: Record<string, any> = {};

      const one = async (t: TokenReq) => {
        const st = out[t.key]; const hex = toHexCurrency(t.currency);
        // supply
        try {
          if (!obCache[t.issuer]) obCache[t.issuer] = await rpc('gateway_balances', { account: t.issuer, ledger_index: 'validated' });
          const ob = obCache[t.issuer].obligations || {};
          const v = ob[hex] ?? ob[t.currency];
          if (v != null) { st.minted = true; st.supply = num(v); }
        } catch (e: any) { /* issuer not found => not minted */ }
        // pool
        let nat = '';
        let amm: any = null;
        for (const n of natives) {
          try { const r = await rpc('amm_info', { asset: { currency: n }, asset2: { currency: hex, issuer: t.issuer } }); if (r.amm) { amm = r.amm; nat = n; break; } } catch {}
        }
        if (!amm) return;
        const read = (a: any) => {
          const x = amm.amount, y = amm.amount2;
          const drops = typeof x === 'string' ? num(x) : typeof y === 'string' ? num(y) : 0;
          const tok = typeof x === 'object' ? num(x?.value) : typeof y === 'object' ? num(y?.value) : 0;
          return { native: drops / 1e6, tok };
        };
        const cur = read(amm);
        if (cur.native > 0 && cur.tok > 0) {
          st.hasPool = true; st.minted = true;
          st.priceNative = cur.native / cur.tok; st.poolNative = cur.native;
          if (st.supply != null) st.mcapNative = st.supply * st.priceNative;
        } else return;
        // 24h ago
        try {
          const past: any = await rpc('amm_info', { asset: { currency: nat }, asset2: { currency: hex, issuer: t.issuer }, ledger_index: pastSeq });
          const p = past.amm ? (() => { const x = past.amm.amount, y = past.amm.amount2; const d = typeof x === 'string' ? num(x) : num(y); const k = typeof x === 'object' ? num(x?.value) : num(y?.value); return d > 0 && k > 0 ? (d / 1e6) / k : 0; })() : 0;
          if (p > 0 && st.priceNative) st.change24h = ((st.priceNative - p) / p) * 100;
        } catch {}
        // 24h AMM volume
        try {
          const cutoff = Date.now() - 86400000; const ammAcct = amm.account as string;
          let marker: any; let pages = 0; let vol = 0; let reached = false;
          while (pages < 4 && !reached) {
            const r: any = await rpc('account_tx', { account: ammAcct, limit: 100, ledger_index_min: -1, ledger_index_max: -1, ...(marker ? { marker } : {}) });
            for (const tr of r.transactions || []) {
              const tx = tr.tx || tr.tx_json || {}; const meta = tr.meta || {};
              const ms = tx.date != null ? (tx.date + 946684800) * 1000 : (tr.close_time_iso ? Date.parse(tr.close_time_iso) : 0);
              if (ms && ms < cutoff) { reached = true; break; }
              if (/^AMM/.test(tx.TransactionType || '') || meta.TransactionResult !== 'tesSUCCESS') continue;
              for (const n of meta.AffectedNodes || []) {
                const m = n.ModifiedNode; if (!m || m.LedgerEntryType !== 'AccountRoot' || m.FinalFields?.Account !== ammAcct || !m.PreviousFields?.Balance) continue;
                vol += Math.abs(num(m.FinalFields.Balance) - num(m.PreviousFields.Balance)) / 1e6;
              }
            }
            marker = r.marker; pages++; if (!marker) reached = true;
          }
          st.volNative24h = vol; st.volApprox = !reached;
        } catch {}
      };

      // modest concurrency on one socket
      const queue = [...tokens]; const workers = Array.from({ length: 3 }, async () => { while (queue.length) { const t = queue.shift()!; try { await one(t); } catch {} } });
      await Promise.all(workers);
      conn.close();
      return out;
    } catch { try { conn?.close(); } catch {} }
  }
  return out;
}

/** LUMA price in USD from a LUMA/USD pool (USD token on LUMA), or null. */
export async function fetchLumaUsd(usdIssuerR: string): Promise<number | null> {
  for (const url of CHAIN_INFO.LUMA.nodes.slice(0, 3)) {
    let conn: Awaited<ReturnType<typeof openNode>> | null = null;
    try {
      conn = await openNode(url, 4500);
      for (const n of ['XRP', 'LUMA']) {
        try {
          const r = await conn.rpc('amm_info', { asset: { currency: n }, asset2: { currency: toHexCurrency('USD'), issuer: usdIssuerR } });
          const x = r.amm.amount, y = r.amm.amount2;
          const d = typeof x === 'string' ? num(x) / 1e6 : num(y) / 1e6; const u = typeof x === 'object' ? num(x.value) : num(y.value);
          if (d > 0 && u > 0) { conn.close(); return u / d; }
        } catch {}
      }
      conn.close(); return null;
    } catch { try { conn?.close(); } catch {} }
  }
  return null;
}
