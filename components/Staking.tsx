import React, { useCallback, useEffect, useMemo, useState } from 'react';
import * as xrpl from 'xrpl';
import { Coins, Gift, Clock, ShieldCheck, RefreshCw, Zap, TrendingUp, Layers, Calculator, History, CheckCircle2, AlertCircle, ExternalLink, Percent, HelpCircle, Sparkles, Wallet as WalletIcon, Repeat, Activity as ActIcon, Landmark } from 'lucide-react';
import { CHAIN } from '../services/chain';
import { useNetwork, NETWORKS } from '../services/network';
import { executeWithXrplFailover } from '../services/xrplClient';
import { FAUCET_URL } from '../services/faucet';
import { VAULTS, Vault, VaultState, readVaults, claimReward, startVault, hexName, fetchMe, fetchActivity, fetchPayStats, saveAuto, MeInfo, Activity, PayStats } from '../services/rewards';
import { payoutAddress } from '../services/faucet';

const tint = (a: number) => `rgb(var(--primary-rgb) / ${a})`;
const DAY = 86400000;
const fmt = (n: number, d = 2) => n >= 1e9 ? `${(n / 1e9).toFixed(2)}B` : n >= 1e6 ? `${(n / 1e6).toFixed(2)}M` : n.toLocaleString('en-US', { maximumFractionDigits: d });

interface Props { externalBalance: number; onUpdateBalance: (n: number) => void; }
interface Log { id: string; sym: string; amount: number; ts: number; hash?: string; }

const Stat: React.FC<{ icon: any; label: string; value: React.ReactNode; hint?: string }> = ({ icon: I, label, value, hint }) => (
  <div className="surface surface-hover p-5 relative overflow-hidden">
    <I className="absolute -right-3 -bottom-3 text-primary opacity-[0.07]" size={84} />
    <div className="w-9 h-9 rounded-xl flex items-center justify-center text-primary mb-3" style={{ background: tint(0.12), border: `1px solid ${tint(0.28)}` }}><I size={16} /></div>
    <div className="text-[10px] font-extrabold uppercase tracking-[0.18em] text-zinc-500">{label}</div>
    <div className="text-2xl font-black text-white num tracking-tight mt-0.5">{value}</div>
    {hint && <div className="text-[11px] text-zinc-500 font-semibold mt-0.5">{hint}</div>}
  </div>
);

const Staking: React.FC<Props> = ({ externalBalance, onUpdateBalance }) => {
  const { cfg } = useNetwork();
  const [wallet, setWallet] = useState<xrpl.Wallet | null>(null);
  const [states, setStates] = useState<Record<string, VaultState>>({});
  const [loading, setLoading] = useState(true);
  const [now, setNow] = useState(Date.now());
  const [last, setLast] = useState<Record<string, number>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; t: string; hash?: string } | null>(null);
  const [logs, setLogs] = useState<Log[]>([]);
  const [calcSym, setCalcSym] = useState(VAULTS[0].sym);
  const [calcAmt, setCalcAmt] = useState('10000');
  const [compound, setCompound] = useState(false);
  const live = !!FAUCET_URL;
  const [me, setMe] = useState<MeInfo | null>(null);
  const [act, setAct] = useState<Activity[]>([]);
  const [pst, setPst] = useState<PayStats | null>(null);
  const [payAddr, setPayAddr] = useState('');
  const [autoBusy, setAutoBusy] = useState(false);
  useEffect(() => { payoutAddress().then(setPayAddr); }, []);
  const loadExtra = useCallback(async () => {
    const [m, a, st] = await Promise.all([wallet ? fetchMe(wallet.address) : Promise.resolve(null), fetchActivity(), fetchPayStats()]);
    setMe(m); setAct(a); setPst(st);
  }, [wallet]);
  useEffect(() => { loadExtra(); const t = setInterval(loadExtra, 45000); return () => clearInterval(t); }, [loadExtra]);
  const autoOn = (sym: string) => !!me?.auto.vaults.includes(sym);
  const toggleAuto = async (sym: string) => {
    if (!wallet || !live) return; setAutoBusy(true);
    const cur = me?.auto.vaults || []; const next = cur.includes(sym) ? cur.filter(x => x !== sym) : [...cur, sym];
    const ok = await saveAuto(wallet.address, !!me?.auto.faucet, next);
    if (ok) { setMe(p => p ? { ...p, auto: { ...p.auto, vaults: next } } : p); setMsg({ ok: true, t: `Auto-claim ${next.includes(sym) ? 'on' : 'off'} for ${sym}.` }); if (next.includes(sym)) startVault(wallet.address, sym); }
    else setMsg({ ok: false, t: 'Could not save auto-claim. Try again.' });
    setAutoBusy(false);
  };
  const autoAll = async (on: boolean) => {
    if (!wallet || !live) return; setAutoBusy(true);
    const next = on ? VAULTS.filter(v => states[v.sym]?.trust && (states[v.sym]?.balance || 0) > 0).map(v => v.sym) : [];
    const ok = await saveAuto(wallet.address, !!me?.auto.faucet, next);
    if (ok) { setMe(p => p ? { ...p, auto: { ...p.auto, vaults: next } } : p); next.forEach(x => startVault(wallet.address, x)); setMsg({ ok: true, t: on ? `Auto-claim on for ${next.length} vault${next.length === 1 ? '' : 's'}.` : 'Auto-claim off.' }); }
    else setMsg({ ok: false, t: 'Could not save auto-claim. Try again.' });
    setAutoBusy(false);
  };
  const lastClaimOf = (sym: string) => me?.vaultLast?.[sym] || logs.find(l => l.sym === sym)?.ts || null;
  const ago = (t: number | null) => { if (!t) return 'Never'; const d = now - t; return d < 6e4 ? 'Just now' : d < 3.6e6 ? `${Math.floor(d / 6e4)}m ago` : d < 864e5 ? `${Math.floor(d / 3.6e6)}h ago` : `${Math.floor(d / 864e5)}d ago`; };

  const kLast = (a: string, s: string) => `rw_last_${CHAIN.id}_${s}_${a}`;
  const kLog = (a: string) => `rw_logs_${CHAIN.id}_${a}`;

  useEffect(() => {
    const seed = localStorage.getItem('xrpl_wallet_seed'); if (!seed) return;
    try {
      const w = xrpl.Wallet.fromSeed(seed); setWallet(w);
      const m: Record<string, number> = {};
      VAULTS.forEach(v => { let t = parseInt(localStorage.getItem(kLast(w.address, v.sym)) || ''); if (!Number.isFinite(t)) { t = Date.now() - 8 * 3600e3; localStorage.setItem(kLast(w.address, v.sym), String(t)); } m[v.sym] = t; });
      setLast(m);
      try { setLogs(JSON.parse(localStorage.getItem(kLog(w.address)) || '[]')); } catch {}
    } catch {}
  }, []);
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 250); return () => clearInterval(t); }, []);

  const load = useCallback(async () => { setLoading(true); const r = await readVaults(wallet?.address || null); setStates(r.states); setLoading(false); }, [wallet]);
  useEffect(() => { load(); const t = setInterval(load, 30000); return () => clearInterval(t); }, [load]);

  // sync each held vault's clock with the payout service the first time it is seen
  useEffect(() => {
    if (!wallet || !live) return;
    VAULTS.forEach(async v => {
      const s = states[v.sym]; const fk = `rw_sync_${CHAIN.id}_${v.sym}_${wallet.address}`;
      if (!s?.trust || !(s.balance > 0) || localStorage.getItem(fk)) return;
      const next = await startVault(wallet.address, v.sym);
      if (next) { localStorage.setItem(fk, '1'); const lt = next - DAY; localStorage.setItem(kLast(wallet.address, v.sym), String(lt)); setLast(p => ({ ...p, [v.sym]: lt })); }
    });
  }, [states, wallet, live]);

  const calc = (v: Vault) => {
    const s = states[v.sym]; const bal = s?.balance || 0; const elapsed = Math.max(0, now - (last[v.sym] || now));
    const day = bal * (v.apy / 100) / 365;
    const accrued = day * Math.min(1, elapsed / DAY);
    return { bal, day, accrued, ready: !!wallet && !!s?.trust && bal > 0 && elapsed >= DAY, remain: Math.max(0, DAY - elapsed), pct: Math.min(1, elapsed / DAY) };
  };

  const addTrust = async (v: Vault) => {
    if (!wallet) return; setBusy(v.sym + ':t'); setMsg(null);
    try {
      await executeWithXrplFailover(async (client: any) => {
        const tx: any = { TransactionType: 'TrustSet', Account: wallet.address, LimitAmount: { currency: hexName(v.names[0]), issuer: v.issuer, value: '1000000000000' } };
        const r: any = await client.submitAndWait(wallet.sign(await client.autofill(tx)).tx_blob);
        const c = r?.result?.meta?.TransactionResult; if (c !== 'tesSUCCESS') throw new Error(c || 'rejected');
      });
      setMsg({ ok: true, t: `${v.sym} trustline added.` }); load();
    } catch (e: any) { setMsg({ ok: false, t: `Trustline failed: ${e?.message || e}` }); } finally { setBusy(null); }
  };

  const doClaim = async (v: Vault): Promise<boolean> => {
    if (!wallet) return false; setBusy(v.sym); setMsg(null);
    const r = await claimReward(wallet.address, v.sym);
    if (r.ok) {
      const t = Date.now(); localStorage.setItem(kLast(wallet.address, v.sym), String(t)); setLast(p => ({ ...p, [v.sym]: t }));
      const entry: Log = { id: `${t}`, sym: v.sym, amount: r.amount || 0, ts: t, hash: r.hash }; const nl = [entry, ...logs].slice(0, 40); setLogs(nl); localStorage.setItem(kLog(wallet.address), JSON.stringify(nl));
      if (v.sym === 'LOVE') onUpdateBalance(externalBalance + (r.amount || 0));
      setMsg({ ok: true, t: `${fmt(r.amount || 0, 4)} ${v.sym} sent to your wallet.`, hash: r.hash }); load(); loadExtra(); setBusy(null); return true;
    }
    if (r.nextClaimAt) { const lt = r.nextClaimAt - DAY; localStorage.setItem(kLast(wallet.address, v.sym), String(lt)); setLast(p => ({ ...p, [v.sym]: lt })); }
    setMsg({ ok: false, t: r.error || 'Claim failed.' }); setBusy(null); return false;
  };

  const claimAll = async () => { for (const v of VAULTS) { const c = calc(v); if (c.ready) { const ok = await doClaim(v); if (!ok) break; } } };

  const rows = VAULTS.map(v => ({ v, c: calc(v), s: states[v.sym] }));
  const readyN = rows.filter(r => r.c.ready).length;
  const activeN = rows.filter(r => r.c.bal > 0).length;
  const bestApy = Math.max(...VAULTS.map(v => v.apy));
  const loveEarned = logs.filter(l => l.sym === 'LOVE').reduce((a, l) => a + l.amount, 0);
  const cv = VAULTS.find(v => v.sym === calcSym) || VAULTS[0];
  const amt = parseFloat(calcAmt) || 0;
  const proj = (days: number) => compound ? amt * Math.pow(1 + cv.apy / 100 / 365, days) - amt : amt * (cv.apy / 100) * days / 365;
  const explorerTx = (h: string) => `${cfg.explorer}/tx/${h}`;
  const hms = (ms: number) => `${String(Math.floor(ms / 3.6e6)).padStart(2, '0')}:${String(Math.floor((ms % 3.6e6) / 6e4)).padStart(2, '0')}:${String(Math.floor((ms % 6e4) / 1e3)).padStart(2, '0')}`;

  return (
    <div className="max-w-6xl mx-auto space-y-10 pb-24">
      <header className="rise flex flex-col md:flex-row md:items-end justify-between gap-5 pt-2 md:pt-6">
        <div>
          <span className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full text-[10px] font-extrabold uppercase tracking-[0.22em] text-primary" style={{ background: tint(0.1), border: `1px solid ${tint(0.28)}` }}><Coins size={12} /> Reward vaults · {cfg.short}</span>
          <h1 className="text-4xl md:text-6xl font-black tracking-tight text-white mt-4 leading-[1.02]">Coin <span className="red-gradient-text">Rewards</span></h1>
          <p className="text-zinc-400 text-base md:text-lg font-light mt-3 max-w-2xl">Hold a token, earn it back. Each vault pays its APY on your balance and you collect once every 24 hours, paid on-chain from the {CHAIN.isLuma ? 'LUMA genesis wallet' : 'rphat… wallet'}.</p>
        </div>
        <div className="flex gap-3 self-start md:self-auto">
          <button onClick={load} className="btn-ghost h-11 px-5 text-xs cursor-pointer"><RefreshCw size={13} className={loading ? 'animate-spin' : ''} /> Refresh</button>
          <button onClick={claimAll} disabled={!readyN || !!busy || !live} className="btn-primary h-11 px-6 text-xs cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"><Gift size={13} /> Claim all ({readyN})</button>
        </div>
      </header>

      {!live && <div className="rise rounded-2xl px-5 py-3.5 text-sm font-semibold text-amber-300 bg-amber-500/10 border border-amber-500/25">The rewards payout service is not connected, so claims are paused. Your balances, accruals and the vault reserves below are live from the ledger.</div>}
      {msg && (
        <div className={`rise flex items-start gap-2 rounded-2xl px-5 py-3.5 text-sm font-bold ${msg.ok ? 'text-emerald-300 bg-emerald-500/10 border border-emerald-500/25' : 'text-red-300 bg-red-500/10 border border-red-500/25'}`}>
          {msg.ok ? <CheckCircle2 size={16} className="mt-0.5 shrink-0" /> : <AlertCircle size={16} className="mt-0.5 shrink-0" />}
          <span className="break-words min-w-0">{msg.t} {msg.hash && <a className="underline" href={explorerTx(msg.hash)} target="_blank" rel="noreferrer">View tx</a>}</span>
        </div>
      )}

      <section className="grid grid-cols-2 md:grid-cols-4 gap-4 rise rise-1">
        <Stat icon={Layers} label="Vaults earning" value={`${activeN} / ${VAULTS.length}`} hint="Tokens you hold" />
        <Stat icon={Gift} label="Ready to claim" value={readyN} hint="Vaults past 24h" />
        <Stat icon={TrendingUp} label="Best APY" value={`${bestApy}%`} hint={`Base LOVE rate ${VAULTS[0].apy}%`} />
        <Stat icon={Sparkles} label="LOVE earned" value={fmt(loveEarned, 2)} hint={`${logs.length} claims on this device`} />
      </section>

      <section className="grid grid-cols-2 md:grid-cols-4 gap-4 rise rise-1">
        <Stat icon={ActIcon} label="Network payouts" value={pst ? (pst.totals.all?.count || 0).toLocaleString() : '-'} hint="All claims paid by the service" />
        <Stat icon={Coins} label="Rewards paid" value={pst ? (Object.entries(pst.totals).filter(([k]) => k !== 'all' && k !== 'since' && k !== 'faucet').reduce((a, [, v]: any) => a + (v.count || 0), 0)).toLocaleString() : '-'} hint="Vault claims" />
        <Stat icon={Repeat} label="Auto-claim wallets" value={pst ? pst.autoEnrolled.toLocaleString() : '-'} hint={`${me?.auto.vaults.length || 0} vaults on for you`} />
        <Stat icon={Clock} label="Your last claim" value={ago(Math.max(0, ...VAULTS.map(v => lastClaimOf(v.sym) || 0)) || null)} hint="Across all vaults" />
      </section>

      <section className="space-y-5 rise rise-2">
        <div className="flex flex-wrap items-end justify-between gap-3"><div><div className="text-[10px] font-extrabold uppercase tracking-[0.24em] text-zinc-500">Reward vaults</div><h2 className="text-2xl md:text-3xl font-black text-white tracking-tight mt-1">Choose what to earn</h2></div>
          {wallet && live && <div className="flex gap-2"><button onClick={() => autoAll(true)} disabled={autoBusy} className="btn-primary h-10 px-4 text-[11px] cursor-pointer disabled:opacity-50"><Repeat size={12} /> Auto-claim all</button><button onClick={() => autoAll(false)} disabled={autoBusy || !me?.auto.vaults.length} className="btn-ghost h-10 px-4 text-[11px] cursor-pointer disabled:opacity-50">Turn off</button></div>}</div>
        {!wallet && <div className="surface p-6 flex items-center gap-3 text-sm font-semibold text-zinc-300"><WalletIcon size={16} className="text-primary" /> Connect a wallet in the Wallet tab to see your balances and claim.</div>}
        <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-5">
          {rows.map(({ v, c, s }) => {
            const resLow = s?.reserve != null && s.reserve < c.day * 50;
            return (
              <div key={v.sym} className="surface surface-hover p-6 relative overflow-hidden flex flex-col gap-4" style={c.ready ? { boxShadow: `0 0 0 1px ${tint(0.45)}` } : undefined}>
                <div className="absolute -top-16 -right-16 w-40 h-40 rounded-full blur-3xl opacity-20" style={{ background: 'var(--primary-gradient)' }} />
                <div className="relative flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-12 h-12 rounded-2xl flex items-center justify-center text-[11px] font-black text-white shrink-0" style={{ background: 'var(--primary-gradient)' }}>{v.sym.slice(0, 3)}</div>
                    <div className="min-w-0"><div className="text-lg font-black text-white tracking-tight truncate">{v.sym}</div><div className="text-[11px] text-zinc-500 font-semibold leading-snug">{v.blurb}</div></div>
                  </div>
                  <div className="text-right shrink-0"><div className="text-3xl font-black red-gradient-text num leading-none">{v.apy}%</div><div className="text-[9px] font-extrabold uppercase tracking-widest text-zinc-500">APY</div></div>
                </div>
                <div className="relative grid grid-cols-2 gap-3">
                  <div className="rounded-xl bg-black/30 border border-white/5 px-3.5 py-2.5"><div className="text-[9px] font-extrabold uppercase tracking-[0.16em] text-zinc-500">You hold</div><div className="text-base font-black text-white num">{s?.trust ? fmt(c.bal, 2) : '-'}</div></div>
                  <div className="rounded-xl bg-black/30 border border-white/5 px-3.5 py-2.5"><div className="text-[9px] font-extrabold uppercase tracking-[0.16em] text-zinc-500">Per day</div><div className="text-base font-black text-white num">{c.bal ? fmt(c.day, 4) : '-'}</div></div>
                </div>
                <div className="relative">
                  <div className="flex items-baseline justify-between mb-1.5"><span className="text-[10px] font-extrabold uppercase tracking-[0.18em] text-zinc-500">Accrued</span><span className="text-sm font-black text-white num">{c.bal ? c.accrued.toFixed(6) : '0'} <span className="text-zinc-500 text-[10px]">{v.sym}</span></span></div>
                  <div className="h-2 rounded-full bg-white/5 overflow-hidden"><div className="h-full rounded-full transition-[width] duration-300" style={{ width: `${(wallet ? c.pct : 0) * 100}%`, background: 'var(--primary-gradient)' }} /></div>
                  <div className="flex justify-between text-[10px] font-extrabold uppercase tracking-widest mt-1.5"><span className="text-zinc-600">{wallet ? (c.ready ? 'Ready' : `Unlocks in ${hms(c.remain)}`) : '24h cycle'}</span><span className="text-zinc-600">24h</span></div>
                </div>
                <div className="relative mt-auto">
                  {!wallet ? <button disabled className="btn-ghost h-11 w-full text-xs opacity-60">Connect wallet</button>
                    : !s?.trust ? <button onClick={() => addTrust(v)} disabled={!!busy} className="btn-ghost h-11 w-full text-xs cursor-pointer disabled:opacity-60">{busy === v.sym + ':t' ? 'Adding…' : `Add ${v.sym} trustline`}</button>
                    : c.bal <= 0 ? <a href="#" onClick={e => e.preventDefault()} className="btn-ghost h-11 w-full text-xs justify-center opacity-70">Hold {v.sym} to start earning</a>
                    : <button onClick={() => doClaim(v)} disabled={!c.ready || !!busy || !live} className="btn-primary h-11 w-full text-xs cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed">{busy === v.sym ? 'Sending…' : c.ready ? `Claim ${c.day.toFixed(4)} ${v.sym}` : 'Accruing'}</button>}
                </div>
                <div className="relative flex items-center justify-between text-[10px] font-extrabold uppercase tracking-widest">
                  <span className="text-zinc-600">Last claim</span><span className="text-zinc-300">{ago(lastClaimOf(v.sym))}</span>
                </div>
                {wallet && live && <button onClick={() => toggleAuto(v.sym)} disabled={autoBusy || !s?.trust} className="relative flex items-center justify-between text-[10px] font-extrabold uppercase tracking-widest cursor-pointer disabled:opacity-40">
                  <span className="text-zinc-600 flex items-center gap-1"><Repeat size={10} /> Auto-claim</span>
                  <span className={`px-2.5 py-1 rounded-full ${autoOn(v.sym) ? 'text-white' : 'text-zinc-500 border border-white/10'}`} style={autoOn(v.sym) ? { background: 'var(--primary-gradient)' } : undefined}>{autoOn(v.sym) ? 'On' : 'Off'}</span>
                </button>}
                <div className="relative flex items-center justify-between text-[10px] font-extrabold uppercase tracking-widest">
                  <span className="text-zinc-600">Reserve</span>
                  <span className={s?.reserve == null ? 'text-zinc-600' : resLow ? 'text-amber-400' : 'text-emerald-400'}>{s?.reserve == null ? (loading ? '…' : '-') : `${fmt(s.reserve, 0)} ${v.sym}`}</span>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      <section className="surface p-7 rise rise-3">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
          <div className="flex items-center gap-2 text-white font-black text-lg"><Landmark size={18} className="text-primary" /> {CHAIN.isLuma ? 'Genesis wallet' : 'rphat wallet'} reserves</div>
          {payAddr && <a href={`${cfg.explorer}/accounts/${payAddr}`} target="_blank" rel="noreferrer" className="text-[11px] font-bold text-zinc-400 hover:text-white flex items-center gap-1 num break-all">{payAddr} <ExternalLink size={11} /></a>}
        </div>
        <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-3">
          {VAULTS.map(v => { const r = states[v.sym]?.reserve; return (
            <div key={v.sym} className="rounded-2xl px-4 py-3.5 bg-black/30 border border-white/5">
              <div className="text-[10px] font-extrabold uppercase tracking-[0.16em] text-zinc-500">{v.sym}</div>
              <div className="text-lg font-black text-white num">{r == null ? (loading ? '…' : '-') : fmt(r, 0)}</div>
              <div className="text-[10px] font-bold text-zinc-600">{r != null && r > 0 ? `≈ ${Math.floor(r * 0.02).toLocaleString()} max/claim` : 'Empty'}</div>
            </div>); })}
        </div>
      </section>

      <section className="surface overflow-hidden rise rise-3">
        <div className="px-6 py-4 border-b border-white/5 flex items-center gap-2 text-white font-black"><ActIcon size={16} className="text-primary" /> Network activity</div>
        {act.length === 0 ? <div className="px-6 py-10 text-center text-sm text-zinc-500 font-semibold">No payouts recorded yet.</div>
          : act.slice(0, 10).map(a => (
            <a key={a.hash} href={explorerTx(a.hash)} target="_blank" rel="noreferrer" className="flex items-center justify-between gap-3 px-6 py-3 border-b border-white/5 last:border-0 hover:bg-white/[0.025] transition-colors">
              <div className="min-w-0"><div className="text-sm font-black text-white">{a.kind === 'faucet' ? 'Faucet' : 'Reward'} · {a.token}</div><div className="text-[11px] text-zinc-500 font-semibold truncate">{a.to.slice(0, 8)}…{a.to.slice(-5)} · {ago(a.ts)}</div></div>
              <div className="text-sm font-black text-emerald-400 num shrink-0">+{fmt(a.amount, 4)}</div>
            </a>))}
      </section>

      <section className="grid lg:grid-cols-[1.1fr_1fr] gap-6 rise rise-3">
        <div className="surface p-7 space-y-5">
          <div className="flex items-center gap-2 text-white font-black text-lg"><Calculator size={18} className="text-primary" /> Earnings calculator</div>
          <div className="flex flex-wrap gap-2">{VAULTS.map(v => <button key={v.sym} onClick={() => setCalcSym(v.sym)} className={`px-3.5 py-1.5 rounded-full text-[11px] font-extrabold uppercase tracking-widest cursor-pointer border ${calcSym === v.sym ? 'text-white border-transparent' : 'text-zinc-500 border-white/10'}`} style={calcSym === v.sym ? { background: 'var(--primary-gradient)' } : undefined}>{v.sym} · {v.apy}%</button>)}</div>
          <div className="flex items-center gap-3">
            <input value={calcAmt} onChange={e => setCalcAmt(e.target.value)} inputMode="decimal" className="flex-1 h-12 rounded-xl bg-black/40 border border-white/10 px-4 text-lg font-black text-white num focus:outline-none" />
            <span className="text-sm font-extrabold text-zinc-400">{cv.sym}</span>
          </div>
          <label className="flex items-center gap-2 text-xs font-bold text-zinc-400 cursor-pointer"><input type="checkbox" checked={compound} onChange={e => setCompound(e.target.checked)} /> Compound daily (re-hold every claim)</label>
          <div className="grid grid-cols-2 gap-3">
            {[['24 hours', 1], ['7 days', 7], ['30 days', 30], ['1 year', 365]].map(([k, d]: any) => (
              <div key={k} className="rounded-2xl px-4 py-3.5" style={d === 365 ? { background: tint(0.1), border: `1px solid ${tint(0.3)}` } : { background: 'rgba(0,0,0,.3)', border: '1px solid rgba(255,255,255,.05)' }}>
                <div className="text-[10px] font-extrabold uppercase tracking-[0.16em] text-zinc-500">{k}</div>
                <div className="text-lg font-black text-white num">+{fmt(proj(d), 4)} <span className="text-[10px] text-zinc-500">{cv.sym}</span></div>
              </div>
            ))}
          </div>
        </div>

        <div className="surface overflow-hidden">
          <div className="px-6 py-4 border-b border-white/5 flex items-center gap-2 text-white font-black"><History size={16} className="text-primary" /> Claim history</div>
          {logs.length === 0 ? <div className="px-6 py-12 text-center text-sm text-zinc-500 font-semibold">No claims yet on this device.</div>
            : logs.slice(0, 8).map(l => (
              <a key={l.id} href={l.hash ? explorerTx(l.hash) : undefined} target="_blank" rel="noreferrer" className="flex items-center justify-between gap-3 px-6 py-3.5 border-b border-white/5 last:border-0 hover:bg-white/[0.025] transition-colors">
                <div><div className="text-sm font-black text-white">{l.sym}</div><div className="text-[11px] text-zinc-500 font-semibold">{new Date(l.ts).toLocaleString()}</div></div>
                <div className="text-right"><div className="text-sm font-black text-emerald-400 num">+{fmt(l.amount, 4)}</div>{l.hash && <div className="text-[10px] text-zinc-600 font-bold uppercase tracking-widest flex items-center gap-1 justify-end">Tx <ExternalLink size={9} /></div>}</div>
              </a>
            ))}
        </div>
      </section>

      <section className="grid md:grid-cols-2 gap-6 rise rise-4">
        <div className="surface p-7">
          <h3 className="text-lg font-black text-white mb-5 flex items-center gap-2"><Zap size={16} className="text-primary" /> How rewards work</h3>
          <ol className="space-y-4">
            {[['Hold the token', 'Add its trustline, then hold any amount. There is no minimum.'], ['Accrue every second', 'Your reward grows continuously: balance × APY ÷ 365 per day.'], ['Claim every 24 hours', 'When the cycle completes, claim and the payout lands in your wallet on-chain.'], ['Per network', `You are on ${cfg.name}. Switch networks in the top bar for the other vaults.`]].map(([t, d], i) => (
              <li key={t} className="flex gap-4"><span className="w-8 h-8 rounded-full flex items-center justify-center text-sm font-black text-white shrink-0" style={{ background: 'var(--primary-gradient)' }}>{i + 1}</span><div><div className="font-extrabold text-white">{t}</div><div className="text-sm text-zinc-400">{d}</div></div></li>
            ))}
          </ol>
        </div>
        <div className="surface p-7">
          <h3 className="text-lg font-black text-white mb-5 flex items-center gap-2"><HelpCircle size={16} className="text-primary" /> Good to know</h3>
          <div className="space-y-4 text-sm text-zinc-400 leading-relaxed">
            <p><b className="text-zinc-200">Paid from a reserve.</b> Rewards come from the vault reserve shown on each card. If a reserve runs dry, that vault pauses until it is refilled.</p>
            <p><b className="text-zinc-200">Snapshot at claim.</b> The payout uses your balance at the moment you claim, once per vault per 24 hours, and the cooldown is enforced by the payout service.</p>
            <p><b className="text-zinc-200">Rates can change.</b> APYs are set per vault and are not guaranteed. Past payouts do not promise future ones.</p>
            <p><b className="text-zinc-200">New vaults.</b> A newly started vault begins with 8 hours already accrued, so the first claim opens in 16 hours.</p>
          </div>
        </div>
      </section>
    </div>
  );
};

export default Staking;
