import React, { useCallback, useEffect, useMemo, useState } from 'react';
import * as xrpl from 'xrpl';
import { Droplets, Sparkles, Clock, ShieldCheck, RefreshCw, ExternalLink, Crown, Coins, Users, Activity, Flame, CheckCircle2, AlertCircle, Wallet as WalletIcon, Zap, Gauge, History, HelpCircle } from 'lucide-react';
import { CHAIN } from '../services/chain';
import { useNetwork, NETWORKS } from '../services/network';
import { executeWithXrplFailover } from '../services/xrplClient';
import { openNode } from '../services/portfolio';
import { rToL } from '../services/lumaAddr';
import { FAUCET_URL, STANDARD_CLAIM, PREMIUM_CLAIM, COOLDOWN_MS, LOVE_HEX, XRPL_PAYOUT_WALLET, payoutAddress, fetchFaucetStats, requestClaim, FaucetStats } from '../services/faucet';
import { saveBal } from '../services/balanceCache';
import { CopyField } from './ui';

const tint = (a: number) => `rgb(var(--primary-rgb) / ${a})`;
const compact = (n: number) => n >= 1e9 ? `${(n / 1e9).toFixed(2)}B` : n >= 1e6 ? `${(n / 1e6).toFixed(2)}M` : n >= 1e4 ? `${(n / 1e3).toFixed(1)}K` : n.toLocaleString('en-US', { maximumFractionDigits: 2 });
const short = (a: string) => a ? `${a.slice(0, 7)}…${a.slice(-5)}` : '';
const ago = (ts: number) => { const s = Math.max(0, (Date.now() - ts) / 1000); return s < 60 ? 'just now' : s < 3600 ? `${Math.floor(s / 60)}m ago` : s < 86400 ? `${Math.floor(s / 3600)}h ago` : `${Math.floor(s / 86400)}d ago`; };

interface Props { onUpdateBalance: (n: number) => void; }

const Tile: React.FC<{ icon: any; label: string; value: React.ReactNode; hint?: string }> = ({ icon: I, label, value, hint }) => (
  <div className="surface surface-hover p-5 relative overflow-hidden">
    <I className="absolute -right-3 -bottom-3 text-primary opacity-[0.07]" size={84} />
    <div className="w-9 h-9 rounded-xl flex items-center justify-center text-primary mb-3" style={{ background: tint(0.12), border: `1px solid ${tint(0.28)}` }}><I size={16} /></div>
    <div className="text-[10px] font-extrabold uppercase tracking-[0.18em] text-zinc-500">{label}</div>
    <div className="text-2xl font-black text-white num tracking-tight mt-0.5">{value}</div>
    {hint && <div className="text-[11px] text-zinc-500 font-semibold mt-0.5">{hint}</div>}
  </div>
);

const LoveFaucet: React.FC<Props> = ({ onUpdateBalance }) => {
  const { cfg } = useNetwork();
  const [wallet, setWallet] = useState<xrpl.Wallet | null>(null);
  const [shownAddr, setShownAddr] = useState('');
  const [payout, setPayout] = useState('');
  const [payoutShown, setPayoutShown] = useState('');
  const [stats, setStats] = useState<FaucetStats | null>(null);
  const [loadingStats, setLoadingStats] = useState(true);
  const [trust, setTrust] = useState<boolean | null>(null);
  const [myLove, setMyLove] = useState<number | null>(null);
  const [premium, setPremium] = useState(false);
  const [busy, setBusy] = useState(false);
  const [trustBusy, setTrustBusy] = useState(false);
  const [premBusy, setPremBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; t: string; hash?: string } | null>(null);
  const [last, setLast] = useState<number | null>(null);
  const [now, setNow] = useState(Date.now());
  const [tab, setTab] = useState<'all' | 'mine'>('all');

  const lsKey = (a: string) => `love_faucet_last_${CHAIN.id}_${a}`;
  const meKey = (a: string) => `love_faucet_me_${CHAIN.id}_${a}`;
  const [me, setMe] = useState<{ count: number; total: number }>({ count: 0, total: 0 });

  // wallet
  useEffect(() => {
    const seed = localStorage.getItem('xrpl_wallet_seed');
    if (!seed) return;
    try {
      const w = xrpl.Wallet.fromSeed(seed); setWallet(w);
      const l = parseInt(localStorage.getItem(lsKey(w.address)) || ''); setLast(Number.isFinite(l) ? l : null);
      try { setMe(JSON.parse(localStorage.getItem(meKey(w.address)) || '') || { count: 0, total: 0 }); } catch {}
      if (CHAIN.isLuma) rToL(w.address).then(a => setShownAddr(a || w.address)).catch(() => setShownAddr(w.address)); else setShownAddr(w.address);
    } catch {}
  }, []);
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(t); }, []);
  useEffect(() => { payoutAddress().then(a => { setPayout(a); if (CHAIN.isLuma && a) rToL(a).then(l => setPayoutShown(l || a)).catch(() => setPayoutShown(a)); else setPayoutShown(a); }); }, []);

  const loadStats = useCallback(async () => { setLoadingStats(true); setStats(await fetchFaucetStats()); setLoadingStats(false); }, []);
  useEffect(() => { loadStats(); const t = setInterval(loadStats, 45000); return () => clearInterval(t); }, [loadStats]);

  // account: trustline, LOVE balance, premium NFT (XRPL)
  const loadAccount = useCallback(async () => {
    if (!wallet) return;
    for (const url of CHAIN.nodes) {
      let c: Awaited<ReturnType<typeof openNode>> | null = null;
      try {
        c = await openNode(url, 5000);
        let marker: any; let lines: any[] = [];
        try { do { const r: any = await c.rpc('account_lines', { account: wallet.address, ledger_index: 'validated', limit: 400, ...(marker ? { marker } : {}) }); lines = lines.concat(r.lines || []); marker = r.marker; } while (marker && lines.length < 4000); setTrust(lines.some(l => l.account === CHAIN.loveIssuer && (l.currency === 'LOVE' || l.currency === LOVE_HEX))); const m = lines.find(l => l.account === CHAIN.loveIssuer && (l.currency === 'LOVE' || l.currency === LOVE_HEX)); setMyLove(m ? parseFloat(m.balance) : 0); if (m) saveBal(CHAIN.id, wallet.address, { native: 0, love: parseFloat(m.balance), loveTrust: true, tokens: { LOVE: parseFloat(m.balance) } } as any); } catch (e: any) { if (e?.code === 'actNotFound') { setTrust(false); setMyLove(0); } }
        if (!CHAIN.isLuma) { try { const r: any = await c.rpc('account_nfts', { account: wallet.address }); setPremium((r.account_nfts || []).some((n: any) => Number(n.NFTokenTaxon) === 1111)); } catch {} }
        c.close(); return;
      } catch { try { c?.close(); } catch {} }
    }
  }, [wallet]);
  useEffect(() => { loadAccount(); const t = setInterval(loadAccount, 20000); return () => clearInterval(t); }, [loadAccount]);

  // last claim also from chain feed
  const chainLast = useMemo(() => { if (!wallet || !stats) return null; const mine = stats.claims.filter(c => c.to === wallet.address); return mine.length ? Math.max(...mine.map(c => c.ts)) : null; }, [wallet, stats]);
  const lastClaim = Math.max(last || 0, chainLast || 0) || null;
  const nextAt = lastClaim ? lastClaim + COOLDOWN_MS : 0;
  const remain = Math.max(0, nextAt - now);
  const ready = !lastClaim || remain === 0;
  const hh = String(Math.floor(remain / 3.6e6)).padStart(2, '0'), mm = String(Math.floor((remain % 3.6e6) / 6e4)).padStart(2, '0'), ss = String(Math.floor((remain % 6e4) / 1e3)).padStart(2, '0');
  const pct = lastClaim ? Math.min(1, (COOLDOWN_MS - remain) / COOLDOWN_MS) : 1;
  const amount = premium ? PREMIUM_CLAIM : STANDARD_CLAIM;
  const live = !!FAUCET_URL;

  const addTrust = async () => {
    if (!wallet) return; setTrustBusy(true); setMsg(null);
    try {
      await executeWithXrplFailover(async (client: any) => {
        const tx: any = { TransactionType: 'TrustSet', Account: wallet.address, LimitAmount: { currency: LOVE_HEX, issuer: CHAIN.loveIssuer, value: '1000000000' } };
        const p = await client.autofill(tx); const r: any = await client.submitAndWait(wallet.sign(p).tx_blob);
        const code = r?.result?.meta?.TransactionResult; if (code !== 'tesSUCCESS') throw new Error(code || 'rejected');
      });
      setMsg({ ok: true, t: 'LOVE trustline added. You can claim now.' }); loadAccount();
    } catch (e: any) { setMsg({ ok: false, t: `Trustline failed: ${e?.message || e}` }); } finally { setTrustBusy(false); }
  };

  const claim = async () => {
    if (!wallet || busy) return; setBusy(true); setMsg(null);
    const r = await requestClaim(wallet.address, premium);
    if (r.ok) {
      const t = Date.now(); localStorage.setItem(lsKey(wallet.address), String(t)); setLast(t);
      const m = { count: me.count + 1, total: me.total + (r.amount || amount) }; setMe(m); localStorage.setItem(meKey(wallet.address), JSON.stringify(m));
      const gb = parseFloat(localStorage.getItem(CHAIN.balanceKey) || '0') || 0; onUpdateBalance(gb + (r.amount || amount));
      setMsg({ ok: true, t: `${(r.amount || amount).toLocaleString()} $LOVE sent to your wallet.`, hash: r.hash }); loadAccount(); setTimeout(loadStats, 4000);
    } else {
      if (r.nextClaimAt) { localStorage.setItem(lsKey(wallet.address), String(r.nextClaimAt - COOLDOWN_MS)); setLast(r.nextClaimAt - COOLDOWN_MS); }
      setMsg({ ok: false, t: r.error || 'Claim failed.' });
    }
    setBusy(false);
  };

  const buyPremium = async () => {
    if (!wallet || CHAIN.isLuma) return; setPremBusy(true); setMsg(null);
    try {
      await executeWithXrplFailover(async (client: any) => {
        const pay: any = { TransactionType: 'Payment', Account: wallet.address, Destination: XRPL_PAYOUT_WALLET, Amount: '1000000', Memos: [{ Memo: { MemoData: '5052454D49554D5F53455256494345', MemoType: '73657276696365', MemoFormat: '746578742F706C61696E' } }] };
        const r1: any = await client.submitAndWait(wallet.sign(await client.autofill(pay)).tx_blob);
        if (r1?.result?.meta?.TransactionResult !== 'tesSUCCESS') throw new Error(r1?.result?.meta?.TransactionResult || 'payment rejected');
        const uri = Array.from(`lovefaucet:premium&user=${wallet.address}`).map(c => c.charCodeAt(0).toString(16).padStart(2, '0')).join('').toUpperCase();
        const mint: any = { TransactionType: 'NFTokenMint', Account: wallet.address, NFTokenTaxon: 1111, URI: uri, Flags: 8 };
        await client.submitAndWait(wallet.sign(await client.autofill(mint)).tx_blob);
      });
      setPremium(true); setMsg({ ok: true, t: 'Premium unlocked. Your claims are now 1,000 $LOVE.' }); loadAccount();
    } catch (e: any) { setMsg({ ok: false, t: `Premium purchase failed: ${e?.message || e}` }); } finally { setPremBusy(false); }
  };

  const reserve = stats?.love ?? null;
  const claimsLeft = reserve != null ? Math.floor(reserve / STANDARD_CLAIM) : null;
  const feed = useMemo(() => (stats?.claims || []).filter(c => tab === 'all' || (wallet && c.to === wallet.address)).slice(0, 14), [stats, tab, wallet]);
  const maxH = Math.max(1, ...(stats?.hourly || [1]));
  const R = 54, C = 2 * Math.PI * R;
  const explorerTx = (h: string) => CHAIN.isLuma ? `${NETWORKS.LUMA.explorer}/tx/${h}` : `${NETWORKS.XRPL.explorer}/tx/${h}`;
  const dash = <span className="text-zinc-600">{loadingStats ? '…' : '-'}</span>;

  return (
    <div className="max-w-6xl mx-auto space-y-10 pb-24">
      {/* HERO */}
      <header className="rise flex flex-col md:flex-row md:items-end justify-between gap-5 pt-2 md:pt-6">
        <div>
          <span className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full text-[10px] font-extrabold uppercase tracking-[0.22em] text-primary" style={{ background: tint(0.1), border: `1px solid ${tint(0.28)}` }}><Droplets size={12} /> Faucet station · {cfg.short}</span>
          <h1 className="text-4xl md:text-6xl font-black tracking-tight text-white mt-4 leading-[1.02]">LOVE <span className="red-gradient-text">Faucet</span></h1>
          <p className="text-zinc-400 text-base md:text-lg font-light mt-3 max-w-2xl">Claim free LOVE every 24 hours, paid straight from the {CHAIN.isLuma ? 'LUMA genesis wallet' : 'rphat… faucet wallet'} to your connected wallet.</p>
        </div>
        <button onClick={() => { loadStats(); loadAccount(); }} className="btn-ghost h-11 px-5 text-xs cursor-pointer self-start md:self-auto"><RefreshCw size={13} className={loadingStats ? 'animate-spin' : ''} /> Refresh</button>
      </header>

      {/* CLAIM MODULE */}
      <section className="grid lg:grid-cols-[1.35fr_1fr] gap-6 rise rise-1">
        <div className="surface hairline p-7 md:p-9 relative overflow-hidden">
          <div className="absolute -top-24 -right-24 w-72 h-72 rounded-full blur-[90px] opacity-30" style={{ background: 'var(--primary-gradient)' }} />
          <div className="relative flex flex-col sm:flex-row items-center gap-8">
            <div className="relative shrink-0">
              <svg viewBox="0 0 140 140" className="w-44 h-44 -rotate-90">
                <circle cx="70" cy="70" r={R} fill="none" stroke="rgba(255,255,255,0.06)" strokeWidth="9" />
                <circle cx="70" cy="70" r={R} fill="none" stroke="url(#fg)" strokeWidth="9" strokeLinecap="round" strokeDasharray={C} strokeDashoffset={C * (1 - pct)} />
                <defs><linearGradient id="fg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="rgb(var(--primary-rgb))" /><stop offset="1" stopColor="#ff9a3c" /></linearGradient></defs>
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center">
                {ready ? <><Droplets className="text-primary mb-1" size={26} /><div className="text-[10px] font-extrabold uppercase tracking-[0.2em] text-emerald-400">Ready</div></> : <><div className="text-2xl font-black text-white num">{hh}:{mm}:{ss}</div><div className="text-[10px] font-extrabold uppercase tracking-[0.2em] text-zinc-500 mt-1">Next claim</div></>}
              </div>
            </div>
            <div className="flex-1 w-full text-center sm:text-left space-y-4">
              <div>
                <div className="text-[10px] font-extrabold uppercase tracking-[0.22em] text-zinc-500">{premium ? 'Premium claim' : 'Standard claim'}</div>
                <div className="text-5xl md:text-6xl font-black text-white num tracking-tight">{amount.toLocaleString()} <span className="text-2xl red-gradient-text">$LOVE</span></div>
              </div>
              {!wallet ? (
                <div className="text-sm text-zinc-400 font-semibold">Connect a wallet in the Wallet tab to claim.</div>
              ) : trust === false ? (
                <button onClick={addTrust} disabled={trustBusy} className="btn-primary h-12 px-7 text-sm cursor-pointer disabled:opacity-60 w-full sm:w-auto">{trustBusy ? 'Adding trustline…' : 'Add LOVE trustline to claim'}</button>
              ) : (
                <button onClick={claim} disabled={!ready || busy || !live} className="btn-primary h-12 px-7 text-sm cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed w-full sm:w-auto">{busy ? 'Sending…' : !live ? 'Payouts not connected' : ready ? `Claim ${amount.toLocaleString()} LOVE` : `Come back in ${hh}:${mm}:${ss}`}</button>
              )}
              {!live && <div className="text-[11px] text-amber-400/90 font-semibold leading-snug">The payout service is not deployed for this site yet, so claims are paused. Stats below are live from the chain.</div>}
              {msg && (
                <div className={`flex items-start gap-2 text-xs font-bold rounded-xl px-3.5 py-2.5 ${msg.ok ? 'text-emerald-300 bg-emerald-500/10 border border-emerald-500/25' : 'text-red-300 bg-red-500/10 border border-red-500/25'}`}>
                  {msg.ok ? <CheckCircle2 size={14} className="mt-0.5 shrink-0" /> : <AlertCircle size={14} className="mt-0.5 shrink-0" />}
                  <span className="min-w-0 break-words">{msg.t} {msg.hash && <a className="underline" href={explorerTx(msg.hash)} target="_blank" rel="noreferrer">View tx</a>}</span>
                </div>
              )}
            </div>
          </div>
        </div>

        <div className="surface p-7 space-y-5">
          <div className="flex items-center justify-between"><h3 className="text-lg font-black text-white tracking-tight">Your faucet</h3><span className="text-[10px] font-extrabold uppercase tracking-widest px-2.5 py-1 rounded-full" style={{ background: tint(0.12), color: 'rgb(var(--primary-rgb))' }}>{premium ? 'Premium' : 'Standard'}</span></div>
          <div className="rounded-2xl bg-black/30 border border-white/5 px-4 py-3">
            <div className="text-[10px] font-extrabold uppercase tracking-[0.18em] text-zinc-500">{CHAIN.isLuma ? 'LUMA' : 'XRPL'} wallet</div>
            <div className="text-sm font-mono font-bold text-zinc-200 truncate mt-0.5">{wallet ? short(shownAddr || wallet.address) : 'Not connected'}</div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            {[['LOVE balance', myLove != null ? compact(myLove) : '-'], ['Trustline', trust == null ? '-' : trust ? 'Active' : 'Missing'], ['Your claims', String(me.count)], ['Claimed total', compact(me.total)]].map(([k, v]) => (
              <div key={k} className="rounded-2xl bg-black/30 border border-white/5 px-4 py-3"><div className="text-[10px] font-extrabold uppercase tracking-[0.16em] text-zinc-500">{k}</div><div className="text-lg font-black text-white num mt-0.5">{v}</div></div>
            ))}
          </div>
          <div className="text-[11px] text-zinc-500 leading-relaxed">One claim per wallet every 24 hours. The cooldown is enforced by the payout service, so switching browsers will not reset it.</div>
        </div>
      </section>

      {/* STATS */}
      <section className="space-y-5 rise rise-2">
        <div className="flex items-end justify-between"><div><div className="text-[10px] font-extrabold uppercase tracking-[0.24em] text-zinc-500">Faucet statistics</div><h2 className="text-2xl md:text-3xl font-black text-white tracking-tight mt-1">Live from the ledger</h2></div>{stats?.sampled && <span className="text-[11px] text-zinc-500 font-semibold">Based on the latest 600 payouts</span>}</div>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <Tile icon={Coins} label="Reserve · LOVE" value={reserve != null ? compact(reserve) : dash} hint={claimsLeft != null ? `≈ ${claimsLeft.toLocaleString()} standard claims left` : undefined} />
          <Tile icon={Zap} label={`Reserve · ${CHAIN.native}`} value={stats?.native != null ? compact(stats.native) : dash} hint="Pays network fees" />
          <Tile icon={Flame} label="Total paid out" value={stats?.ok ? compact(stats.total) : dash} hint="LOVE in sampled payouts" />
          <Tile icon={Users} label="Unique wallets" value={stats?.ok ? stats.recipients.toLocaleString() : dash} hint={stats?.ok ? `${stats.count.toLocaleString()} payouts` : undefined} />
          <Tile icon={Activity} label="Claims · 24h" value={stats?.ok ? stats.last24hCount.toLocaleString() : dash} hint={stats?.ok ? `${compact(stats.last24hVolume)} LOVE` : undefined} />
          <Tile icon={Gauge} label="Average claim" value={stats?.ok ? compact(stats.avg) : dash} hint="LOVE per payout" />
          <Tile icon={Crown} label="Premium claims" value={stats?.ok ? stats.premiumCount.toLocaleString() : dash} hint={`${PREMIUM_CLAIM.toLocaleString()} LOVE tier`} />
          <Tile icon={Sparkles} label="Largest payout" value={stats?.ok ? compact(stats.largest) : dash} hint="LOVE" />
        </div>
        <div className="grid lg:grid-cols-[1.5fr_1fr] gap-5">
          <div className="surface p-6">
            <div className="flex items-center justify-between mb-5"><h3 className="text-base font-black text-white">Claims per hour · last 24h</h3><span className="text-[11px] text-zinc-500 font-bold num">peak {maxH}</span></div>
            <div className="flex items-end gap-1 h-32">
              {(stats?.hourly || Array(24).fill(0)).map((v, i) => (
                <div key={i} className="flex-1 rounded-t-md min-h-[3px]" title={`${23 - i}h ago: ${v}`} style={{ height: `${Math.max(3, (v / maxH) * 100)}%`, background: v ? 'var(--primary-gradient)' : 'rgba(255,255,255,0.06)' }} />
              ))}
            </div>
            <div className="flex justify-between text-[10px] font-extrabold uppercase tracking-widest text-zinc-600 mt-2"><span>24h ago</span><span>now</span></div>
          </div>
          <div className="surface p-6 space-y-4">
            <h3 className="text-base font-black text-white">Payout wallet</h3>
            <CopyField label={CHAIN.isLuma ? 'LUMA genesis wallet' : 'Faucet wallet (rphat…)'} value={payoutShown || '…'} />
            <div className="flex items-center justify-between text-sm"><span className="text-zinc-400 font-bold">Payout service</span><span className={`font-black ${live ? 'text-emerald-400' : 'text-amber-400'}`}>{live ? 'Online' : 'Not deployed'}</span></div>
            <div className="flex items-center justify-between text-sm"><span className="text-zinc-400 font-bold">Network</span><span className="font-black text-white">{cfg.name}</span></div>
            {payout && <a href={`${CHAIN.isLuma ? NETWORKS.LUMA.explorer + '/account/' : NETWORKS.XRPL.explorer + '/account/'}${payout}`} target="_blank" rel="noreferrer" className="btn-ghost h-10 px-4 text-xs w-full justify-center">View on {cfg.explorerLabel} <ExternalLink size={12} /></a>}
          </div>
        </div>
      </section>

      {/* PREMIUM (XRPL) */}
      {!CHAIN.isLuma && (
        <section className="surface hairline p-7 md:p-9 relative overflow-hidden rise rise-3">
          <Crown className="absolute -right-4 -bottom-4 text-primary opacity-[0.07]" size={170} />
          <div className="relative grid md:grid-cols-[1.3fr_1fr] gap-8 items-center">
            <div className="space-y-3">
              <div className="inline-flex items-center gap-2 text-[10px] font-extrabold uppercase tracking-[0.22em] text-primary"><Crown size={13} /> Premium access</div>
              <h3 className="text-2xl md:text-3xl font-black text-white tracking-tight">200x bigger claims for a one-time 1 XRP</h3>
              <p className="text-sm text-zinc-400 leading-relaxed">Pay 1 XRP once and a Premium Access NFT is minted to your wallet. From then on every daily claim is {PREMIUM_CLAIM.toLocaleString()} LOVE instead of {STANDARD_CLAIM}. Holding the NFT is what unlocks it, so it follows the wallet.</p>
            </div>
            <div className="space-y-3">
              {premium ? <div className="rounded-2xl p-5 text-center bg-emerald-500/10 border border-emerald-500/25"><ShieldCheck className="mx-auto text-emerald-400 mb-2" /><div className="font-black text-emerald-300">Premium active</div></div>
                : <button onClick={buyPremium} disabled={!wallet || premBusy} className="btn-primary h-12 px-7 text-sm w-full cursor-pointer disabled:opacity-50">{premBusy ? 'Processing…' : 'Unlock Premium · 1 XRP'}</button>}
              <div className="grid grid-cols-2 gap-3 text-center">
                <div className="rounded-xl bg-black/30 border border-white/5 py-3"><div className="text-xl font-black text-white">{STANDARD_CLAIM}</div><div className="text-[10px] font-extrabold uppercase tracking-widest text-zinc-500">Standard</div></div>
                <div className="rounded-xl py-3" style={{ background: tint(0.1), border: `1px solid ${tint(0.3)}` }}><div className="text-xl font-black text-white">{PREMIUM_CLAIM.toLocaleString()}</div><div className="text-[10px] font-extrabold uppercase tracking-widest text-primary">Premium</div></div>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* FEED */}
      <section className="surface overflow-hidden rise rise-3">
        <div className="px-6 py-4 border-b border-white/5 flex items-center justify-between gap-3 flex-wrap">
          <div className="flex items-center gap-2 text-white font-black"><History size={16} className="text-primary" /> Recent payouts</div>
          <div className="flex gap-1 p-1 rounded-full bg-black/40 border border-white/5">
            {(['all', 'mine'] as const).map(t => <button key={t} onClick={() => setTab(t)} className={`px-4 py-1.5 rounded-full text-[11px] font-extrabold uppercase tracking-widest cursor-pointer ${tab === t ? 'text-white' : 'text-zinc-500'}`} style={tab === t ? { background: 'var(--primary-gradient)' } : undefined}>{t === 'all' ? 'Everyone' : 'Mine'}</button>)}
          </div>
        </div>
        {feed.length === 0 ? <div className="px-6 py-10 text-center text-sm text-zinc-500 font-semibold">{loadingStats ? 'Loading payouts…' : tab === 'mine' ? 'No payouts to your wallet found yet.' : 'No payouts found.'}</div>
          : feed.map(c => (
            <a key={c.hash} href={explorerTx(c.hash)} target="_blank" rel="noreferrer" className="flex items-center justify-between gap-4 px-6 py-3.5 border-b border-white/5 last:border-0 hover:bg-white/[0.025] transition-colors">
              <div className="flex items-center gap-3 min-w-0"><div className="w-9 h-9 rounded-full flex items-center justify-center text-primary shrink-0" style={{ background: tint(0.12) }}>{c.amount >= PREMIUM_CLAIM ? <Crown size={15} /> : <Droplets size={15} />}</div><div className="min-w-0"><div className="text-sm font-mono font-bold text-zinc-200 truncate">{short(c.to)}</div><div className="text-[11px] text-zinc-500 font-semibold">{ago(c.ts)}</div></div></div>
              <div className="text-right shrink-0"><div className="text-sm font-black text-white num">+{c.amount.toLocaleString()} LOVE</div><div className="text-[10px] text-zinc-600 font-bold uppercase tracking-widest">View tx</div></div>
            </a>
          ))}
      </section>

      {/* HOW + FAQ */}
      <section className="grid md:grid-cols-2 gap-6 rise rise-4">
        <div className="surface p-7">
          <h3 className="text-lg font-black text-white mb-5 flex items-center gap-2"><WalletIcon size={16} className="text-primary" /> How it works</h3>
          <ol className="space-y-4">
            {[['Connect a wallet', 'Use the Wallet tab. One wallet works on XRPL and LUMA.'], ['Add the LOVE trustline', 'The faucet detects it and adds it for you in one click.'], ['Claim once a day', `You receive ${STANDARD_CLAIM} LOVE, or ${PREMIUM_CLAIM.toLocaleString()} with Premium on XRPL.`], ['Paid on-chain', `The ${CHAIN.isLuma ? 'LUMA genesis wallet' : 'rphat… wallet'} sends the payment and you get a transaction link.`]].map(([t, d], i) => (
              <li key={t} className="flex gap-4"><span className="w-8 h-8 rounded-full flex items-center justify-center text-sm font-black text-white shrink-0" style={{ background: 'var(--primary-gradient)' }}>{i + 1}</span><div><div className="font-extrabold text-white">{t}</div><div className="text-sm text-zinc-400">{d}</div></div></li>
            ))}
          </ol>
        </div>
        <div className="surface p-7">
          <h3 className="text-lg font-black text-white mb-5 flex items-center gap-2"><HelpCircle size={16} className="text-primary" /> Good to know</h3>
          <div className="space-y-4 text-sm text-zinc-400 leading-relaxed">
            <p><b className="text-zinc-200">Why can I not claim?</b> You need the LOVE trustline, an activated account and a finished 24 hour cooldown.</p>
            <p><b className="text-zinc-200">Is it safe?</b> Your key never leaves your device. The faucet only sends LOVE to your address and never asks you to sign anything to claim.</p>
            <p><b className="text-zinc-200">Reserve running low?</b> The reserve gauge above shows what is left. Claims pause automatically if it runs out.</p>
            <p><b className="text-zinc-200">LUMA vs XRPL.</b> Switch the network in the top bar. Each network pays from its own wallet and has its own cooldown.</p>
          </div>
        </div>
      </section>
    </div>
  );
};

export default LoveFaucet;
