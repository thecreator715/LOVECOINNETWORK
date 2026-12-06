import { useEffect, useRef, useState } from 'react';
import { useNetwork } from './network';

/** $LOVE currency code as hex (the form every XRPL-protocol node accepts). */
export const LOVE_HEX = '4C4F564500000000000000000000000000000000';

export interface LoveMarket {
  status: 'idle' | 'loading' | 'ok' | 'partial' | 'error';
  circulating: number | null;   // total LOVE issued (gateway_balances obligations)
  poolLove: number | null;      // LOVE in the AMM pool
  poolNative: number | null;    // XRP/LUMA in the AMM pool
  priceNative: number | null;   // native units per 1 LOVE
  tvlNative: number | null;     // 2 x native side
  feePct: number | null;        // AMM trading fee, %
  lpTokens: number | null;
  updatedAt: number | null;
  error: string | null;
  priceSeries: { t: number; v: number }[]; // prices observed in this browser session
}

const EMPTY: LoveMarket = {
  status: 'idle', circulating: null, poolLove: null, poolNative: null, priceNative: null,
  tvlNative: null, feePct: null, lpTokens: null, updatedAt: null, error: null, priceSeries: [],
};

// survive page navigation within a session
const seriesStore: Record<string, { t: number; v: number }[]> = {};

const num = (v: any): number | null => {
  const n = typeof v === 'string' ? parseFloat(v) : typeof v === 'number' ? v : NaN;
  return Number.isFinite(n) ? n : null;
};

/** Live $LOVE market stats read straight from the active network's node. Nothing here is mocked. */
export function useLoveMarket(pollMs = 30000): LoveMarket {
  const { network, cfg, request, stats } = useNetwork();
  const [m, setM] = useState<LoveMarket>(EMPTY);
  const alive = useRef(true);

  useEffect(() => {
    alive.current = true;
    setM({ ...EMPTY, priceSeries: seriesStore[network] || [] });
    if (stats.status !== 'online') return () => { alive.current = false; };

    const load = async () => {
      if (typeof document !== 'undefined' && document.hidden) return;
      setM(p => ({ ...p, status: p.updatedAt ? p.status : 'loading' }));
      const next: Partial<LoveMarket> = {};
      let failures = 0;
      let lastErr: string | null = null;

      try {
        const gb = await request('gateway_balances', { account: cfg.loveIssuer, ledger_index: 'validated' });
        const ob = gb?.obligations || {};
        const key = Object.keys(ob).find(k => k === 'LOVE' || k.toUpperCase() === LOVE_HEX) ?? Object.keys(ob)[0];
        next.circulating = key ? num(ob[key]) : null;
      } catch (e: any) { failures++; lastErr = e.message; }

      try {
        const ammQ = (nat: string) => request('amm_info', {
          asset: { currency: LOVE_HEX, issuer: cfg.loveIssuer },
          asset2: { currency: nat },
          ledger_index: 'validated',
        });
        // Native is "XRP" on the wire for XRPL; try "LUMA" as a fallback for LUMA nodes that rename it.
        const amm = await ammQ('XRP').catch(async (e: any) => { if (cfg.id === 'LUMA') return ammQ('LUMA'); throw e; });
        const a = amm?.amm;
        if (a) {
          const sides = [a.amount, a.amount2];
          const native = sides.find(x => typeof x === 'string');
          const love = sides.find(x => x && typeof x === 'object');
          const nativeUnits = native != null ? Number(native) / 1_000_000 : null;
          const loveUnits = love ? num(love.value) : null;
          next.poolNative = nativeUnits;
          next.poolLove = loveUnits;
          if (nativeUnits && loveUnits) {
            next.priceNative = nativeUnits / loveUnits;
            next.tvlNative = nativeUnits * 2;
          }
          next.feePct = a.trading_fee != null ? Number(a.trading_fee) / 1000 : null;
          next.lpTokens = a.lp_token ? num(a.lp_token.value) : null;
        }
      } catch (e: any) { failures++; lastErr = e.message; }

      if (!alive.current) return;
      const now = Date.now();
      setM(p => {
        let series = p.priceSeries;
        if (next.priceNative != null) {
          series = [...series, { t: now, v: next.priceNative }].slice(-120);
          seriesStore[network] = series;
        }
        return {
          ...p, ...next, priceSeries: series, updatedAt: now,
          status: failures === 2 ? 'error' : failures === 1 ? 'partial' : 'ok',
          error: failures ? lastErr : null,
        };
      });
    };

    load();
    const iv = setInterval(load, pollMs);
    return () => { alive.current = false; clearInterval(iv); };
  }, [network, cfg.loveIssuer, request, stats.status === 'online', pollMs]);

  return m;
}

export const fmtNum = (n: number | null | undefined, d = 2) =>
  n == null ? '—' : n >= 1e9 ? `${(n / 1e9).toFixed(2)}B` : n >= 1e6 ? `${(n / 1e6).toFixed(2)}M` : n >= 1e4 ? `${(n / 1e3).toFixed(1)}K` : n.toLocaleString(undefined, { maximumFractionDigits: d });

export const fmtPrice = (n: number | null | undefined) =>
  n == null ? '—' : n < 0.0001 ? n.toExponential(2) : n < 1 ? n.toFixed(6) : n.toFixed(4);
