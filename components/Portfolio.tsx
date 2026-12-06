import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  RefreshCw, Copy, Download, Wallet as WalletIcon, ShieldCheck, ShieldAlert, Heart, Coins, TrendingUp,
  Award, Activity, ArrowDownLeft, ArrowUpRight, ExternalLink, Layers, Droplets, CheckCircle2, CircleDashed,
} from 'lucide-react';
import * as xrpl from 'xrpl';
import { AppView } from '../types';
import { CHAIN, CHAIN_INFO } from '../services/chain';
import { lumaToR, rToL } from '../services/lumaAddr';
import { ChainPortfolio, PChain, fetchChainPortfolio, tierFor, TIERS } from '../services/portfolio';
import { LiveDot } from './ui';
import { saveBal, readBal } from '../services/balanceCache';

const fmt = (n: number, d = 2) => n.toLocaleString('en-US', { maximumFractionDigits: d });
const short = (a: string) => (a ? `${a.slice(0, 7)}…${a.slice(-6)}` : '');
const APY: Record<PChain, number> = { XRPL: 25, LUMA: 5 };

const Ring: React.FC<{ pct: number; label: string; sub: string }> = ({ pct, label, sub }) => {
  const r = 52, c = 2 * Math.PI * r;
  return (
    <div className="relative w-36 h-36 shrink-0" data-keep-chain>
      <svg viewBox="0 0 128 128" className="w-full h-full -rotate-90">
        <circle cx="64" cy="64" r={r} fill="none" stroke="rgba(255,255,255,.07)" strokeWidth="12" />
        <circle cx="64" cy="64" r={r} fill="none" stroke="url(#pg)" strokeWidth="12" strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - pct / 100)} style={{ transition: 'stroke-dashoffset 1s cubic-bezier(.2,.8,.2,1)' }} />
        <defs><linearGradient id="pg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="rgb(var(--primary-rgb))" /><stop offset="1" stopColor="rgb(var(--accent-rgb))" /></linearGradient></defs>
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <div className="text-2xl font-black text-white num">{Math.round(pct)}%</div>
        <div className="text-[9px] font-extrabold uppercase tracking-[0.2em] text-zinc-500">{sub}</div>
        <div className="text-[10px] font-bold text-zinc-300 mt-0.5">{label}</div>
      </div>
    </div>
  );
};

const Tile: React.FC<{ label: string; value: React.ReactNode; hint?: React.ReactNode; icon?: React.ReactNode }> = ({ label, value, hint, icon }) => (
  <div className="surface p-4 md:p-5 min-w-0">
    <div className="flex items-center justify-between gap-2 text-[9px] font-extrabold uppercase tracking-[0.2em] text-zinc-500"><span className="truncate">{label}</span><span className="text-primary shrink-0">{icon}</span></div>
    <div className="text-xl md:text-2xl font-black text-white mt-2 num truncate">{value}</div>
    {hint && <div className="text-[11px] text-zinc-500 mt-0.5 truncate">{hint}</div>}
  </div>
);

interface Props { onNavigate: (v: AppView) => void; }

const Portfolio: React.FC<Props> = ({ onNavigate }) => {
  const [seedAddr, setSeedAddr] = useState<string>('');
  const [viewInput, setViewInput] = useState('');
  const [rAddr, setRAddr] = useState<string>('');
  const [lAddr, setLAddr] = useState<string>('');
  const [data, setData] = useState<Record<PChain, ChainPortfolio | null>>({ XRPL: null, LUMA: null });
  const [loading, setLoading] = useState(false);
  const [copied, setCopied] = useState('');
  const [err, setErr] = useState('');

  // connected wallet (same seed the Wallet page stores)
  useEffect(() => {
    try {
      const seed = localStorage.getItem('xrpl_wallet_seed');
      if (seed) setSeedAddr(xrpl.Wallet.fromSeed(seed).address);
    } catch {}
  }, []);

  const setAddress = useCallback(async (input: string) => {
    setErr('');
    const t = input.trim();
    let r: string | null = null;
    if (/^L/.test(t)) r = await lumaToR(t);
    else if (xrpl.isValidClassicAddress(t)) r = t;
    if (!r) { setErr('Enter a valid XRPL (r…) or LUMA (L…) address.'); return; }
    setRAddr(r); setLAddr((await rToL(r)) || '');
  }, []);

  useEffect(() => { if (seedAddr) setAddress(seedAddr); }, [seedAddr, setAddress]);

  const load = useCallback(async () => {
    if (!rAddr) return;
    setLoading(true);
    const [x, l] = await Promise.all([fetchChainPortfolio('XRPL', rAddr), fetchChainPortfolio('LUMA', rAddr)]);
    const fix = (c: ChainPortfolio, ch: PChain): ChainPortfolio => {
      if (c.status === 'ok') { saveBal(ch, rAddr, { native: c.nativeBalance, love: c.loveBalance, loveTrust: c.trustline, tokens: { LOVE: c.loveBalance } }); return c; }
      const k = readBal(ch, rAddr);
      return k ? { ...c, activated: true, nativeBalance: k.native, loveBalance: k.love, trustline: k.loveTrust, loveLimit: k.loveTrust ? 1e9 : 0, cached: true } as any : c;
    };
    setData({ XRPL: fix(x, 'XRPL'), LUMA: fix(l, 'LUMA') });
    setLoading(false);
  }, [rAddr]);

  useEffect(() => { load(); }, [load]);
  useEffect(() => { if (!rAddr) return; const t = setInterval(load, 45000); return () => clearInterval(t); }, [rAddr, load]);

  const cached = (key: string) => { try { return parseFloat(localStorage.getItem(key) || '0') || 0; } catch { return 0; } };
  const inApp: Record<PChain, number> = { XRPL: cached('love_global_balance_v2'), LUMA: cached('love_global_balance_v2_luma') };

  const x = data.XRPL, l = data.LUMA;
  const onChainTotal = (x?.loveBalance ?? 0) + (l?.loveBalance ?? 0);
  const totalLove = onChainTotal + inApp.XRPL + inApp.LUMA;
  const tier = tierFor(totalLove);
  const trustCount = (x?.trustline ? 1 : 0) + (l?.trustline ? 1 : 0);
  const rewardsYr = (x?.loveBalance ?? 0) * APY.XRPL / 100 + (l?.loveBalance ?? 0) * APY.LUMA / 100 + inApp.XRPL * APY.XRPL / 100 + inApp.LUMA * APY.LUMA / 100;
  const poolValue = (c: ChainPortfolio | null) => (c && c.hasPool ? c.loveBalance * c.price : 0);

  const copy = (v: string, k: string) => { try { navigator.clipboard?.writeText(v); setCopied(k); setTimeout(() => setCopied(''), 1400); } catch {} };

  const exportJson = () => {
    const payload = { exported: new Date().toISOString(), addresses: { xrpl: rAddr, luma: lAddr }, totals: { love: totalLove, onChain: onChainTotal, tier: tier.cur?.name ?? 'None' }, chains: data, inApp };
    try {
      const url = URL.createObjectURL(new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' }));
      const a = document.createElement('a'); a.href = url; a.download = 'love-portfolio.json'; a.click(); setTimeout(() => URL.revokeObjectURL(url), 2000);
    } catch { copy(JSON.stringify(payload, null, 2), 'json'); }
  };

  const credentials = useMemo(() => {
    const rows: { label: string; detail: string; ok: boolean; chain: PChain | 'ALL' }[] = [];
    (['XRPL', 'LUMA'] as PChain[]).forEach(ch => {
      const c = data[ch]; const nat = CHAIN_INFO[ch].native;
      rows.push({ chain: ch, label: `${nat} account activated`, detail: c?.status === 'offline' ? 'Node unreachable' : c?.activated ? `${fmt(c.nativeBalance, 4)} ${nat} on ledger` : 'Not funded yet', ok: !!c?.activated });
      rows.push({ chain: ch, label: 'LOVE trustline', detail: c?.trustline ? `Limit ${fmt(c.loveLimit, 0)}` : 'Not set', ok: !!c?.trustline });
      rows.push({ chain: ch, label: 'Holds LOVE', detail: c && c.loveBalance > 0 ? `${fmt(c.loveBalance, 2)} LOVE` : 'No balance', ok: !!c && c.loveBalance > 0 });
      rows.push({ chain: ch, label: `Coin Rewards · ${APY[ch]}% APY`, detail: c && c.loveBalance > 0 ? `≈ ${fmt(c.loveBalance * APY[ch] / 100, 2)} LOVE / yr` : 'Hold LOVE to earn', ok: !!c && c.loveBalance > 0 });
    });
    rows.push({ chain: 'ALL', label: 'Multichain holder', detail: 'LOVE on both XRPL and LUMA', ok: (x?.loveBalance ?? 0) > 0 && (l?.loveBalance ?? 0) > 0 });
    return rows;
  }, [data, x, l]);

  const activity = useMemo(() => {
    const rows = [
      ...(x?.txs || []).map(t => ({ ...t, chain: 'XRPL' as PChain })),
      ...(l?.txs || []).map(t => ({ ...t, chain: 'LUMA' as PChain })),
    ];
    return rows.sort((a, b) => (b.date ?? 0) - (a.date ?? 0)).slice(0, 14);
  }, [x, l]);

  // ---------- no address yet ----------
  if (!rAddr) {
    return (
      <div className="space-y-8 pb-20 max-w-2xl mx-auto pt-6">
        <div className="surface p-8 text-center">
          <div className="w-14 h-14 mx-auto rounded-2xl flex items-center justify-center text-white mb-5" style={{ background: 'var(--primary-gradient)' }}><WalletIcon size={24} /></div>
          <h1 className="text-3xl font-black text-white tracking-tight">Portfolio</h1>
          <p className="text-zinc-400 mt-2 text-sm">Connect your wallet to see all your LOVE across XRPL and LUMA — balances, trustlines, credentials, rewards and activity.</p>
          <div className="mt-6 flex flex-col sm:flex-row gap-3 justify-center">
            <button onClick={() => onNavigate(AppView.WALLET)} className="btn-primary h-12 px-7 text-sm cursor-pointer"><WalletIcon size={16} /> Connect wallet</button>
          </div>
          <div className="mt-6 text-left">
            <div className="text-[10px] font-extrabold uppercase tracking-[0.22em] text-zinc-500 mb-2">Or view any address (read-only)</div>
            <div className="flex gap-2">
              <input value={viewInput} onChange={e => setViewInput(e.target.value)} placeholder="r… or L… address" className="flex-1 min-w-0 h-12 px-4 rounded-xl bg-black/40 border border-white/10 text-white mono text-sm outline-none focus:border-primary/50" />
              <button onClick={() => setAddress(viewInput)} className="btn-ghost h-12 px-5 text-xs cursor-pointer">View</button>
            </div>
            {err && <div className="text-[11px] text-red-400 mt-2">{err}</div>}
          </div>
        </div>
      </div>
    );
  }

  const chainCard = (ch: PChain, c: ChainPortfolio | null) => {
    const info = CHAIN_INFO[ch]; const addr = ch === 'LUMA' ? lAddr : rAddr;
    const state = !c ? 'connecting' : c.status === 'ok' ? 'online' : 'offline';
    return (
      <div className="surface p-5 min-w-0" data-keep-chain>
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5"><LiveDot state={state as any} /><span className="text-sm font-extrabold text-white">{ch === 'LUMA' ? 'LUMA Network' : 'XRP Ledger'}</span></div>
          <span className="text-[9px] font-extrabold uppercase tracking-[0.2em] text-zinc-500">{c ? (c.status === 'ok' ? `Ledger ${c.ledger ? '#' + c.ledger.toLocaleString() : 'live'}` : (c as any).cached ? 'last known' : 'offline') : 'loading'}</span>
        </div>
        <div className="grid grid-cols-2 gap-2.5 mt-4">
          <div className="rounded-xl bg-black/35 border border-white/5 p-3"><div className="text-[9px] font-extrabold uppercase tracking-widest text-zinc-500">{info.native}</div><div className="text-lg font-black text-white num">{c && (c.status === 'ok' || (c as any).cached) ? fmt(c.nativeBalance, 4) : '—'}</div></div>
          <div className="rounded-xl bg-black/35 border border-white/5 p-3"><div className="text-[9px] font-extrabold uppercase tracking-widest text-zinc-500">LOVE</div><div className="text-lg font-black text-white num">{c && (c.status === 'ok' || (c as any).cached) ? fmt(c.loveBalance, 2) : '—'}</div></div>
          <div className="rounded-xl bg-black/35 border border-white/5 p-3"><div className="text-[9px] font-extrabold uppercase tracking-widest text-zinc-500">Trustline</div><div className={`text-sm font-black ${c?.trustline ? 'text-emerald-400' : 'text-zinc-500'}`}>{c?.trustline ? 'Active' : c?.status === 'ok' ? 'Not set' : '—'}</div></div>
          <div className="rounded-xl bg-black/35 border border-white/5 p-3"><div className="text-[9px] font-extrabold uppercase tracking-widest text-zinc-500">LOVE pool</div><div className={`text-sm font-black ${c?.hasPool ? 'text-emerald-400' : 'text-zinc-500'}`}>{c?.hasPool ? `${c.price.toPrecision(4)} ${info.native}` : c?.status === 'ok' ? 'No pool yet' : '—'}</div></div>
        </div>
        <div className="mt-3 flex items-center justify-between gap-2">
          <span className="mono text-[11px] text-zinc-500 truncate">{short(addr)}</span>
          <a href={info.explorer + addr} target="_blank" rel="noreferrer" className="text-[10px] font-extrabold uppercase tracking-widest text-zinc-400 hover:text-white inline-flex items-center gap-1">Explorer <ExternalLink size={11} /></a>
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-6 pb-20">
      {/* Header + hero */}
      <section className="grid xl:grid-cols-[1.5fr_1fr] gap-5">
        <div className="surface p-6 md:p-8 relative overflow-hidden rise">
          <div className="absolute -top-24 -right-16 w-72 h-72 rounded-full blur-[90px] opacity-40" style={{ background: 'var(--primary-gradient)' }} />
          <div className="relative flex flex-col md:flex-row md:items-center gap-6 justify-between">
            <div className="min-w-0">
              <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full border border-primary/25 bg-primary/10 text-[10px] font-extrabold uppercase tracking-[0.22em] text-primary"><Layers size={12} /> LOVE Portfolio · XRPL + LUMA</div>
              <div className="text-[11px] font-bold uppercase tracking-[0.2em] text-zinc-500 mt-5">Total LOVE</div>
              <div className="text-5xl md:text-6xl font-black text-white tracking-tight num leading-none mt-1">{fmt(totalLove, 2)}</div>
              <div className="text-[12px] text-zinc-400 mt-3 mono">
                {fmt(x?.loveBalance ?? 0, 2)} on XRPL · {fmt(l?.loveBalance ?? 0, 2)} on LUMA{(inApp.XRPL + inApp.LUMA) > 0 ? ` · ${fmt(inApp.XRPL + inApp.LUMA, 2)} in-app` : ''}
              </div>
              <div className="text-[13px] text-zinc-300 mt-3 border-l-2 border-primary/60 pl-3">Holder tier: <b className="text-white">{tier.cur?.name ?? 'None yet'}</b>{tier.next ? <> — {fmt(tier.next.min - totalLove, 0)} LOVE to {tier.next.name}</> : ' — top tier'}</div>
              <div className="flex flex-wrap gap-2.5 mt-6">
                <button onClick={load} className="btn-primary h-11 px-5 text-xs cursor-pointer"><RefreshCw size={14} className={loading ? 'animate-spin' : ''} /> Refresh</button>
                <button onClick={() => copy(`${rAddr}${lAddr ? ' / ' + lAddr : ''}`, 'addr')} className="btn-ghost h-11 px-5 text-xs cursor-pointer"><Copy size={14} /> {copied === 'addr' ? 'Copied' : 'Copy addresses'}</button>
                <button onClick={exportJson} className="btn-ghost h-11 px-5 text-xs cursor-pointer"><Download size={14} /> Export</button>
              </div>
            </div>
            <Ring pct={tier.pct} label={tier.cur?.name ?? 'Unranked'} sub={`Tier ${tier.level}/${TIERS.length}`} />
          </div>
        </div>

        <div className="grid sm:grid-cols-2 xl:grid-cols-1 gap-5 rise rise-1">
          {chainCard('XRPL', x)}
          {chainCard('LUMA', l)}
        </div>
      </section>

      {/* Addresses */}
      <section className="surface p-5 grid md:grid-cols-2 gap-4 rise rise-2" data-keep-chain>
        <div className="min-w-0"><div className="text-[10px] font-extrabold uppercase tracking-[0.22em] text-zinc-500 mb-1.5">XRPL address</div><button onClick={() => copy(rAddr, 'r')} className="w-full text-left mono text-[12px] text-zinc-200 bg-black/40 border border-white/10 rounded-xl px-4 py-3 truncate cursor-pointer hover:border-primary/40">{rAddr} <span className="text-primary ml-2">{copied === 'r' ? 'copied' : ''}</span></button></div>
        <div className="min-w-0"><div className="text-[10px] font-extrabold uppercase tracking-[0.22em] text-zinc-500 mb-1.5">LUMA address</div><button onClick={() => copy(lAddr, 'l')} className="w-full text-left mono text-[12px] text-zinc-200 bg-black/40 border border-white/10 rounded-xl px-4 py-3 truncate cursor-pointer hover:border-primary/40">{lAddr || '—'} <span className="text-primary ml-2">{copied === 'l' ? 'copied' : ''}</span></button></div>
      </section>

      {/* Stat tiles */}
      <section className="grid grid-cols-2 md:grid-cols-4 gap-3 md:gap-4 rise rise-2">
        <Tile label="LOVE · XRPL" value={fmt(x?.loveBalance ?? 0, 2)} hint="on-chain" icon={<Heart size={14} />} />
        <Tile label="LOVE · LUMA" value={fmt(l?.loveBalance ?? 0, 2)} hint="on-chain" icon={<Heart size={14} />} />
        <Tile label="In-app LOVE" value={fmt(inApp.XRPL + inApp.LUMA, 2)} hint={`XRPL ${fmt(inApp.XRPL, 0)} · LUMA ${fmt(inApp.LUMA, 0)}`} icon={<Coins size={14} />} />
        <Tile label="Est. rewards / yr" value={fmt(rewardsYr, 2)} hint="25% XRPL · 5% LUMA" icon={<TrendingUp size={14} />} />
        <Tile label="XRP balance" value={fmt(x?.nativeBalance ?? 0, 4)} hint="XRP Ledger" icon={<Droplets size={14} />} />
        <Tile label="LUMA balance" value={fmt(l?.nativeBalance ?? 0, 4)} hint="LUMA Network" icon={<Droplets size={14} />} />
        <Tile label="Trustlines" value={`${trustCount} / 2`} hint="LOVE on both chains" icon={<ShieldCheck size={14} />} />
        <Tile label="LOVE value" value={x?.hasPool || l?.hasPool ? `${fmt(poolValue(x), 4)} XRP · ${fmt(poolValue(l), 4)} LUMA` : '—'} hint={x?.hasPool || l?.hasPool ? 'at pool price' : 'no AMM pool yet'} icon={<Activity size={14} />} />
      </section>

      {/* Credentials + rewards */}
      <section className="grid lg:grid-cols-[1.4fr_1fr] gap-5 rise rise-3">
        <div className="surface overflow-hidden">
          <header className="px-6 py-4 border-b border-white/5 flex items-center justify-between">
            <div><div className="text-[10px] font-extrabold uppercase tracking-[0.24em] text-zinc-500">LOVE credentials</div><div className="text-lg font-extrabold text-white tracking-tight">Verified from the ledgers</div></div>
            <Award size={18} className="text-primary" />
          </header>
          <div className="grid sm:grid-cols-2">
            {credentials.map((c, i) => (
              <div key={i} className="flex items-start gap-3 px-6 py-4 border-b border-white/5 sm:odd:border-r">
                <div className={`mt-0.5 ${c.ok ? 'text-emerald-400' : 'text-zinc-600'}`}>{c.ok ? <CheckCircle2 size={18} /> : <CircleDashed size={18} />}</div>
                <div className="min-w-0">
                  <div className="text-sm font-bold text-white flex items-center gap-2" data-keep-chain>{c.label} {c.chain !== 'ALL' && <span className="text-[9px] font-extrabold tracking-widest text-zinc-500 border border-white/10 rounded-full px-2 py-0.5">{c.chain}</span>}</div>
                  <div className="text-[11px] text-zinc-500 truncate" data-keep-chain>{c.detail}</div>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="surface p-6" data-keep-chain>
          <div className="text-[10px] font-extrabold uppercase tracking-[0.24em] text-zinc-500">Holder tiers</div>
          <div className="text-lg font-extrabold text-white tracking-tight mb-4">Progress</div>
          <div className="space-y-3">
            {TIERS.map(t => {
              const reached = totalLove >= t.min;
              return (
                <div key={t.name} className="flex items-center gap-3">
                  <div className={`w-8 h-8 rounded-full flex items-center justify-center text-[11px] font-black ${reached ? 'text-white' : 'text-zinc-600 border border-white/10'}`} style={reached ? { background: 'var(--primary-gradient)' } : undefined}>{reached ? '✓' : ''}</div>
                  <div className="flex-1"><div className={`text-sm font-bold ${reached ? 'text-white' : 'text-zinc-500'}`}>{t.name}</div><div className="text-[11px] text-zinc-500">{fmt(t.min, 0)}+ LOVE</div></div>
                </div>
              );
            })}
          </div>
          <div className="text-[10px] text-zinc-600 mt-4">Tiers count LOVE on both chains plus in-app balance.</div>
        </div>
      </section>

      {/* Holdings */}
      <section className="surface overflow-hidden rise rise-3" data-keep-chain>
        <header className="px-6 py-4 border-b border-white/5"><div className="text-[10px] font-extrabold uppercase tracking-[0.24em] text-zinc-500">Holdings</div><div className="text-lg font-extrabold text-white tracking-tight">LOVE by chain</div></header>
        <div className="overflow-x-auto">
          <table className="w-full text-sm min-w-[560px]">
            <thead><tr className="text-left text-[10px] font-extrabold uppercase tracking-widest text-zinc-500"><th className="px-6 py-3">Chain</th><th className="px-3 py-3">LOVE balance</th><th className="px-3 py-3">Trustline limit</th><th className="px-3 py-3">Pool price</th><th className="px-3 py-3">Received / Sent</th><th className="px-6 py-3">Issuer</th></tr></thead>
            <tbody>
              {(['XRPL', 'LUMA'] as PChain[]).map(ch => {
                const c = data[ch]; const info = CHAIN_INFO[ch];
                return (
                  <tr key={ch} className="border-t border-white/5">
                    <td className="px-6 py-4 font-extrabold text-white">{ch}</td>
                    <td className="px-3 py-4 num text-white font-bold">{c?.status === 'ok' ? fmt(c.loveBalance, 4) : '—'}</td>
                    <td className="px-3 py-4 num text-zinc-300">{c?.trustline ? fmt(c.loveLimit, 0) : '—'}</td>
                    <td className="px-3 py-4 num text-zinc-300">{c?.hasPool ? `${c.price.toPrecision(4)} ${info.native}` : 'no pool'}</td>
                    <td className="px-3 py-4 num text-zinc-300">{c ? `${fmt(c.received, 2)} / ${fmt(c.sent, 2)}` : '—'}</td>
                    <td className="px-6 py-4 mono text-[11px] text-zinc-500">{ch === 'LUMA' ? 'LKLK7zjVEZ4KJw2in6ceeyKrzggS8Pmnvo' : info.loveIssuer}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* Activity */}
      <section className="surface overflow-hidden rise rise-4" data-keep-chain>
        <header className="px-6 py-4 border-b border-white/5 flex items-center justify-between"><div><div className="text-[10px] font-extrabold uppercase tracking-[0.24em] text-zinc-500">Recent LOVE activity</div><div className="text-lg font-extrabold text-white tracking-tight">Payments on both chains</div></div><Activity size={18} className="text-primary" /></header>
        {activity.length === 0 ? (
          <div className="px-6 py-10 text-center text-sm text-zinc-500">{(x?.status === 'offline' && l?.status === 'offline') ? 'Nodes unreachable right now — try Refresh.' : 'No LOVE payments found in recent history.'}</div>
        ) : activity.map(t => (
          <div key={t.chain + t.hash} className="flex items-center gap-4 px-6 py-3.5 border-b border-white/5 last:border-0">
            <div className={`w-9 h-9 rounded-xl flex items-center justify-center ${t.dir === 'in' ? 'bg-emerald-500/10 text-emerald-400' : 'bg-primary/10 text-primary'}`}>{t.dir === 'in' ? <ArrowDownLeft size={16} /> : <ArrowUpRight size={16} />}</div>
            <div className="flex-1 min-w-0">
              <div className="text-sm font-bold text-white">{t.dir === 'in' ? '+' : '−'}{fmt(t.amount, 4)} LOVE <span className="text-[9px] font-extrabold tracking-widest text-zinc-500 border border-white/10 rounded-full px-2 py-0.5 ml-1">{t.chain}</span> {!t.ok && <span className="text-[10px] text-red-400 ml-1">failed</span>}</div>
              <div className="text-[11px] text-zinc-500 mono truncate">{t.dir === 'in' ? 'from' : 'to'} {short(t.peer)}</div>
            </div>
            <div className="text-[11px] text-zinc-500 shrink-0">{t.date ? new Date(t.date).toLocaleDateString() : ''}</div>
          </div>
        ))}
      </section>

      {(x?.status === 'offline' || l?.status === 'offline') && !loading && (
        <div className="surface p-4 flex items-center gap-3 text-[12px] text-zinc-400"><ShieldAlert size={16} className="text-amber-400 shrink-0" /> {x?.status === 'offline' ? 'XRPL' : 'LUMA'} node couldn't be reached from this browser, so that chain shows empty values. Browsers inside the artifact viewer block live connections — the same page on the GitHub site loads live data.</div>
      )}
    </div>
  );
};

export default Portfolio;
