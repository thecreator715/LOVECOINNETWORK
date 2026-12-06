import React from 'react';
import { Activity, BarChart3, Coins, Droplets, Gauge as GaugeIcon, Layers, Percent, Timer, TrendingUp, Waves } from 'lucide-react';
import { useNetwork } from '../services/network';
import { fmtNum, fmtPrice, useLoveMarket } from '../services/market';
import { BarChart, Gauge, MetricTile, Sparkline } from './charts';

export type TileKey = 'ledger' | 'close' | 'fee' | 'reserve' | 'txn' | 'price' | 'tvl' | 'circ' | 'pool' | 'poolfee';

/** Picks live tiles by key. Every value comes from the active network's node. */
export const LiveTiles: React.FC<{ keys: TileKey[]; cols?: string }> = ({ keys, cols }) => {
  const { stats, history, cfg } = useNetwork();
  const mk = useLoveMarket();
  const n = cfg.native;
  const closeSeries = history.map(h => h.closeSec).filter((x): x is number => x != null);
  const txSeries = history.map(h => h.txn);
  const priceSeries = mk.priceSeries.map(p => p.v);
  const loading = mk.status === 'loading' || mk.status === 'idle';
  const noPool = mk.status !== 'idle' && mk.status !== 'loading' && mk.priceNative == null;
  const poolHint = noPool ? 'no LOVE pool found on this node' : undefined;

  const map: Record<TileKey, React.ReactNode> = {
    ledger: <MetricTile key="ledger" label="Validated ledger" icon={<Layers size={16} />} value={stats.ledgerIndex != null ? `#${stats.ledgerIndex.toLocaleString()}` : '—'} hint={stats.status === 'online' ? 'live from the node' : stats.status === 'offline' ? 'node unreachable' : 'connecting…'} series={history.map(h => h.seq)} pending={stats.ledgerIndex == null} />,
    close: <MetricTile key="close" label="Avg close time" icon={<Timer size={16} />} value={stats.avgCloseSeconds != null ? `${stats.avgCloseSeconds.toFixed(1)}s` : '—'} hint="rolling, from the live stream" series={closeSeries} pending={stats.avgCloseSeconds == null} />,
    fee: <MetricTile key="fee" label="Base fee" icon={<Waves size={16} />} value={stats.baseFee != null ? `${stats.baseFee} ${n}` : '—'} hint="per transaction" pending={stats.baseFee == null} />,
    reserve: <MetricTile key="reserve" label="Account reserve" icon={<GaugeIcon size={16} />} value={stats.reserveBase != null ? `${stats.reserveBase} ${n}` : '—'} hint={stats.reserveInc != null ? `+${stats.reserveInc} per object` : undefined} pending={stats.reserveBase == null} />,
    txn: <MetricTile key="txn" label="Txns / ledger" icon={<Activity size={16} />} value={txSeries.length ? Math.round(txSeries.slice(-10).reduce((a, b) => a + b, 0) / Math.min(10, txSeries.length)).toLocaleString() : '—'} hint="avg of the last 10 ledgers" series={txSeries} pending={!txSeries.length} />,
    price: <MetricTile key="price" label={`LOVE price (${n})`} icon={<TrendingUp size={16} />} value={fmtPrice(mk.priceNative)} hint={poolHint ?? 'from the LOVE AMM pool'} series={priceSeries} pending={loading || mk.priceNative == null} />,
    tvl: <MetricTile key="tvl" label="Pool value" icon={<Coins size={16} />} value={mk.tvlNative != null ? `${fmtNum(mk.tvlNative)} ${n}` : '—'} hint={poolHint ?? 'both sides of the pool, in ' + n} pending={loading || mk.tvlNative == null} />,
    circ: <MetricTile key="circ" label="LOVE issued" icon={<Droplets size={16} />} value={mk.circulating != null ? fmtNum(mk.circulating, 0) : '—'} hint="total obligations of the issuer" pending={loading || mk.circulating == null} />,
    pool: <MetricTile key="pool" label="Pool depth" icon={<BarChart3 size={16} />} value={mk.poolLove != null ? `${fmtNum(mk.poolLove, 0)} LOVE` : '—'} hint={mk.poolNative != null ? `+ ${fmtNum(mk.poolNative)} ${n}` : poolHint} pending={loading || mk.poolLove == null} />,
    poolfee: <MetricTile key="poolfee" label="Pool trading fee" icon={<Percent size={16} />} value={mk.feePct != null ? `${mk.feePct}%` : '—'} hint="AMM fee charged on swaps" pending={loading || mk.feePct == null} />,
  };

  return <div className={cols ?? 'grid grid-cols-2 lg:grid-cols-4 gap-4'}>{keys.map(k => map[k])}</div>;
};

/** Two live charts built from the ledger stream, with a close-time gauge. */
export const LedgerAnalytics: React.FC = () => {
  const { history, stats, cfg } = useNetwork();
  const closes = history.map(h => h.closeSec).filter((x): x is number => x != null);
  const labels = history.filter(h => h.closeSec != null).map(h => `#${h.seq}`);
  const txns = history.map(h => h.txn);
  const target = 4; // LUMA targets 3–5 s; XRPL ~3–4 s
  const avg = stats.avgCloseSeconds;
  return (
    <div className="grid lg:grid-cols-3 gap-4">
      <div className="surface p-6 lg:col-span-2">
        <div className="flex items-center justify-between mb-5">
          <div>
            <div className="text-[10px] font-extrabold uppercase tracking-[0.2em] text-zinc-500">Last {Math.min(60, closes.length)} ledgers</div>
            <div className="text-lg font-extrabold text-white tracking-tight">Close-time stability</div>
          </div>
          <div className="text-[11px] text-zinc-500 font-semibold num">{closes.length ? `min ${Math.min(...closes).toFixed(1)}s · max ${Math.max(...closes).toFixed(1)}s` : 'waiting for ledgers…'}</div>
        </div>
        <Sparkline data={closes} height={120} showLast />
        <div className="mt-6 pt-5 border-t border-white/5">
          <div className="text-[10px] font-extrabold uppercase tracking-[0.2em] text-zinc-500 mb-3">Transactions per ledger</div>
          <BarChart data={txns} labels={history.map(h => `#${h.seq}`)} height={96} />
        </div>
      </div>
      <div className="surface p-6 flex flex-col items-center justify-center text-center gap-4">
        <div className="text-[10px] font-extrabold uppercase tracking-[0.2em] text-zinc-500">{cfg.short} pace</div>
        <Gauge value={avg ?? 0} max={8} label={avg != null ? `${avg.toFixed(1)}s` : '—'} sub="avg close" size={150} />
        <p className="text-[12px] text-zinc-500 leading-relaxed max-w-[15rem]">
          {avg == null ? 'Measuring as ledgers close.' : avg <= 5.5 ? `Closing right on pace (target ≈ ${target}s).` : 'Slower than usual right now.'}
        </p>
        <div className="grid grid-cols-2 gap-3 w-full pt-2">
          <div className="rounded-xl bg-black/30 border border-white/5 py-2.5"><div className="text-[9px] font-extrabold uppercase tracking-[0.18em] text-zinc-500">Peers</div><div className="text-base font-extrabold text-white num">{stats.peers ?? '—'}</div></div>
          <div className="rounded-xl bg-black/30 border border-white/5 py-2.5"><div className="text-[9px] font-extrabold uppercase tracking-[0.18em] text-zinc-500">Latency</div><div className="text-base font-extrabold text-white num">{stats.latencyMs != null ? `${stats.latencyMs}ms` : '—'}</div></div>
        </div>
      </div>
    </div>
  );
};

export const MarketNote: React.FC = () => {
  const mk = useLoveMarket();
  const { stats } = useNetwork();
  if (stats.status !== 'online') return <p className="text-[12px] text-zinc-500 mt-3">Market figures appear once the node connection is live — nothing is estimated.</p>;
  if (mk.status === 'error') return <p className="text-[12px] text-amber-300/80 mt-3">The node didn't return LOVE market data ({mk.error}). It will retry automatically.</p>;
  if (mk.updatedAt) return <p className="text-[11px] text-zinc-600 mt-3">Read from the node at {new Date(mk.updatedAt).toLocaleTimeString()} · refreshes every 30s</p>;
  return null;
};
