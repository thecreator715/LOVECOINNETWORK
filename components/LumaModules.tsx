import React, { useCallback, useEffect, useState } from 'react';
import { Search, ExternalLink, Wallet, Repeat, Coins, Droplets, PawPrint, Gamepad2, Banknote, ShieldCheck } from 'lucide-react';
import { AppView } from '../types';
import { useNetwork } from '../services/network';
import { useLoveMarket, fmtNum, fmtPrice, LOVE_HEX } from '../services/market';
import { CopyField, PageHeader, SectionTitle } from './ui';

type Mod = { title: string; sub: string; icon: any; does: string[]; signs: string };
const MODS: Partial<Record<AppView, Mod>> = {
  [AppView.WALLET]: { title: 'Wallet', sub: 'Look up any LUMA address: LUMA and LOVE balances plus recent activity, read live from the node.', icon: Wallet, does: ['Balances and trust lines', 'Recent transactions', 'Your LOVE holding'], signs: 'Sending and receiving is done in Starsky.' },
  [AppView.TRADE_SWAP]: { title: 'Trade & Swap', sub: 'The live LOVE/LUMA market on the LUMA ledger: AMM pool and order book.', icon: Repeat, does: ['AMM pool depth and fee', 'Order book bids and asks', 'Live LOVE price'], signs: 'Placing swaps and offers is done in Starsky.' },
  [AppView.STAKING]: { title: 'Coin Rewards', sub: 'Check a LUMA address’s LOVE holding and the supply it is part of.', icon: Coins, does: ['Your LOVE balance', 'Circulating supply', 'Issuer details'], signs: 'Reward claims need a signing wallet — use Starsky.' },
  [AppView.LOVEDOLLARS]: { title: 'LoveBonds', sub: 'LOVE-backed bonds on LUMA. Check holdings and issuer details here.', icon: Banknote, does: ['Your LOVE balance', 'Issuer details', 'Network status'], signs: 'Buying or redeeming bonds is done in Starsky.' },
  [AppView.LOVE_FAUCET]: { title: 'LOVE Faucet', sub: 'See whether an address is ready to receive LOVE on LUMA.', icon: Droplets, does: ['Is the account funded?', 'Is there a LOVE trust line?', 'Current LOVE balance'], signs: 'Claims are signed in Starsky.' },
  [AppView.PETPALS]: { title: 'PetPals', sub: 'PetPals runs with LOVE on LUMA. Check an address’s LOVE balance here.', icon: PawPrint, does: ['Your LOVE balance', 'Network status', 'Issuer details'], signs: 'Adopting and feeding use a signing wallet — Starsky.' },
  [AppView.LOVE_GAMES]: { title: 'LOVE Games', sub: 'Games that use LOVE on LUMA. Check you hold enough LOVE before you play.', icon: Gamepad2, does: ['Your LOVE balance', 'Network status', 'Issuer details'], signs: 'Wagers are signed in Starsky.' },
};
MODS[AppView.LOVEPRIZE] = MODS[AppView.BLACKJACK_LOVE] = MODS[AppView.PLINKO_LOVE] = MODS[AppView.ASTROID_LOVE] = MODS[AppView.LOVE_GAMES];

const cur = (a: any) => (typeof a === 'string' ? 'LUMA' : (a?.currency === LOVE_HEX ? 'LOVE' : a?.currency));
const amt = (a: any) => (typeof a === 'string' ? Number(a) / 1e6 : Number(a?.value));
const KEY = 'luma_lookup_addr_v1';

const LumaModule: React.FC<{ view: AppView }> = ({ view }) => {
  const m = MODS[view]; const { cfg, request, stats } = useNetwork(); const mk = useLoveMarket();
  const [addr, setAddr] = useState(() => { try { return localStorage.getItem(KEY) || ''; } catch { return ''; } });
  const [acct, setAcct] = useState<any>(null); const [msg, setMsg] = useState(''); const [busy, setBusy] = useState(false);
  const [txs, setTxs] = useState<any[]>([]); const [book, setBook] = useState<{ bids: any[]; asks: any[] } | null>(null);
  const Icon = m?.icon ?? Wallet;

  const lookup = useCallback(async () => {
    const a = addr.trim(); if (!a) return;
    if (!a.startsWith(cfg.addressPrefix)) { setMsg(`LUMA addresses start with “${cfg.addressPrefix}”.`); setAcct(null); return; }
    setBusy(true); setMsg(''); setAcct(null); setTxs([]);
    try { localStorage.setItem(KEY, a); } catch {}
    try {
      const info = await request('account_info', { account: a, ledger_index: 'validated' }).catch((e: any) => ({ error: e?.message || 'error' }));
      if (info?.error || !info?.account_data) { setMsg(info?.error === 'actNotFound' ? 'Account not found on LUMA (not funded yet).' : 'Could not read this account right now.'); setBusy(false); return; }
      const lines = await request('account_lines', { account: a, ledger_index: 'validated' }).catch(() => ({ lines: [] }));
      const love = (lines?.lines || []).find((l: any) => l.currency === LOVE_HEX || l.currency === 'LOVE');
      setAcct({ native: Number(info.account_data.Balance) / 1e6, lines: lines?.lines || [], love });
      if (view === AppView.WALLET) {
        const t = await request('account_tx', { account: a, limit: 8 }).catch(() => ({ transactions: [] }));
        setTxs(t?.transactions || []);
      }
    } catch (e: any) { setMsg(e?.message || 'Lookup failed.'); }
    setBusy(false);
  }, [addr, cfg.addressPrefix, request, view]);

  useEffect(() => {
    if (view !== AppView.TRADE_SWAP || stats.status !== 'online') return;
    let dead = false;
    const love = { currency: LOVE_HEX, issuer: cfg.loveIssuer }, nat = { currency: 'XRP' };
    Promise.all([
      request('book_offers', { taker_gets: love, taker_pays: nat, limit: 6 }).catch(() => null),
      request('book_offers', { taker_gets: nat, taker_pays: love, limit: 6 }).catch(() => null),
    ]).then(([a, b]) => { if (!dead) setBook({ asks: a?.offers || [], bids: b?.offers || [] }); });
    return () => { dead = true; };
  }, [view, stats.status, request, cfg.loveIssuer]);

  if (!m) return null;
  const offline = stats.status !== 'online';
  const showLookup = true;

  return (
    <div className="space-y-10 pb-24 max-w-5xl mx-auto w-full">
      <PageHeader
        eyebrow={<><Icon size={12} /> {cfg.short} · LOVE</>}
        title={<>{m.title} <span className="red-gradient-text">on LUMA</span></>}
        subtitle={m.sub}
        actions={<a href={cfg.walletUrl} target="_blank" rel="noreferrer" className="btn-primary"><Wallet size={15} /> Open {cfg.walletLabel} <ExternalLink size={13} /></a>}
      />

      {offline && <div className="surface hairline p-4 text-sm text-zinc-400">The LUMA node is {stats.status}. Live data will appear when it connects.</div>}

      <section className="grid md:grid-cols-3 gap-4">
        {[
          ['LOVE price', mk.priceNative != null ? `${fmtPrice(mk.priceNative)} ${cfg.native}` : '—'],
          ['Circulating', mk.circulating != null ? fmtNum(mk.circulating) : '—'],
          ['Ledger', stats.ledgerIndex != null ? `#${stats.ledgerIndex.toLocaleString()}` : '—'],
        ].map(([k, v]) => (
          <div key={k} className="surface hairline p-5"><div className="text-[10px] font-extrabold uppercase tracking-[0.2em] text-zinc-500">{k}</div><div className="text-xl font-extrabold text-white num mt-2">{v}</div></div>
        ))}
      </section>

      {showLookup && (
        <section className="surface hairline p-6">
          <SectionTitle kicker="Address" title="Check a LUMA account" />
          <form className="mt-4 flex flex-col sm:flex-row gap-3" onSubmit={e => { e.preventDefault(); lookup(); }}>
            <input value={addr} onChange={e => setAddr(e.target.value)} placeholder={`${cfg.addressPrefix}… address`} className="flex-1 h-12 px-4 rounded-2xl bg-black/35 border border-white/10 text-sm font-mono outline-none focus:border-primary/50" />
            <button type="submit" disabled={busy || offline} className="btn-primary h-12 px-6 cursor-pointer disabled:opacity-50"><Search size={15} /> {busy ? 'Reading…' : 'Look up'}</button>
          </form>
          {msg && <p className="mt-3 text-sm text-zinc-400">{msg}</p>}
          {acct && (
            <div className="mt-5 grid sm:grid-cols-2 gap-3">
              <div className="rounded-2xl bg-black/35 border border-white/[0.06] p-4"><div className="text-[10px] font-extrabold uppercase tracking-[0.2em] text-zinc-500">{cfg.native}</div><div className="text-lg font-extrabold text-white num mt-1">{fmtNum(acct.native, 6)}</div></div>
              <div className="rounded-2xl bg-black/35 border border-white/[0.06] p-4"><div className="text-[10px] font-extrabold uppercase tracking-[0.2em] text-zinc-500">LOVE</div><div className="text-lg font-extrabold text-white num mt-1">{acct.love ? fmtNum(Number(acct.love.balance), 4) : 'No LOVE trust line'}</div></div>
              {view === AppView.LOVE_FAUCET && <div className="sm:col-span-2 text-sm text-zinc-400">{acct.love ? 'Ready to receive LOVE.' : 'Add a LOVE trust line in Starsky first.'}</div>}
              {view === AppView.WALLET && acct.lines.length > 0 && (
                <div className="sm:col-span-2 rounded-2xl bg-black/35 border border-white/[0.06] p-4 text-sm">
                  <div className="text-[10px] font-extrabold uppercase tracking-[0.2em] text-zinc-500 mb-2">Trust lines</div>
                  {acct.lines.slice(0, 12).map((l: any, i: number) => <div key={i} className="flex justify-between py-1 border-b border-white/[0.05] last:border-0"><span className="text-zinc-300">{l.currency === LOVE_HEX ? 'LOVE' : l.currency}</span><span className="num text-zinc-400">{fmtNum(Number(l.balance), 4)}</span></div>)}
                </div>
              )}
            </div>
          )}
          {txs.length > 0 && (
            <div className="mt-5 text-sm">
              <div className="text-[10px] font-extrabold uppercase tracking-[0.2em] text-zinc-500 mb-2">Recent transactions</div>
              {txs.map((t, i) => { const tx = t.tx_json || t.tx || {}; return <div key={i} className="flex justify-between gap-4 py-1.5 border-b border-white/[0.05] last:border-0"><span className="text-zinc-300">{tx.TransactionType}</span><a className="text-zinc-500 hover:text-primary font-mono text-xs break-all" target="_blank" rel="noreferrer" href={`${cfg.explorer}/tx/${t.hash || tx.hash}`}>{String(t.hash || tx.hash || '').slice(0, 14)}…</a></div>; })}
            </div>
          )}
        </section>
      )}

      {view === AppView.TRADE_SWAP && (
        <section className="grid lg:grid-cols-2 gap-6">
          <div className="surface hairline p-6">
            <SectionTitle kicker="AMM" title="LOVE / LUMA pool" />
            <div className="mt-4 text-sm space-y-2.5">
              {[['LOVE in pool', mk.poolLove != null ? fmtNum(mk.poolLove) : '—'], [`${cfg.native} in pool`, mk.poolNative != null ? fmtNum(mk.poolNative) : '—'], ['Pool value', mk.tvlNative != null ? `${fmtNum(mk.tvlNative)} ${cfg.native}` : '—'], ['Trading fee', mk.feePct != null ? `${mk.feePct}%` : '—']].map(([k, v]) => <div key={k} className="flex justify-between"><span className="text-zinc-500">{k}</span><span className="text-white num">{v}</span></div>)}
            </div>
            {mk.status !== 'ok' && <p className="mt-3 text-xs text-zinc-500">No LOVE/{cfg.native} pool found on LUMA yet, or the node is unreachable.</p>}
          </div>
          <div className="surface hairline p-6">
            <SectionTitle kicker="Order book" title="Offers" />
            {(['bids', 'asks'] as const).map(side => (
              <div key={side} className="mt-4"><div className="text-[10px] font-extrabold uppercase tracking-[0.2em] text-zinc-500 mb-1.5">{side === 'bids' ? 'Buying LOVE' : 'Selling LOVE'}</div>
                {(book?.[side] || []).length === 0 ? <div className="text-sm text-zinc-500">No open offers.</div> :
                  (book![side]).map((o: any, i: number) => <div key={i} className="flex justify-between text-sm py-1 border-b border-white/[0.05] last:border-0"><span className="text-zinc-300 num">{fmtNum(amt(o.TakerGets), 4)} {cur(o.TakerGets)}</span><span className="text-zinc-500 num">for {fmtNum(amt(o.TakerPays), 4)} {cur(o.TakerPays)}</span></div>)}
              </div>
            ))}
          </div>
        </section>
      )}

      <section className="grid md:grid-cols-2 gap-6">
        <div className="surface hairline p-6">
          <SectionTitle kicker="LOVE on LUMA" title="Issuer" />
          <div className="mt-4"><CopyField label="$LOVE issuer on LUMA" value={cfg.loveIssuer} /></div>
          <p className="mt-3 text-xs text-zinc-500 flex gap-2"><ShieldCheck size={14} className="text-primary shrink-0" />Always check the issuer before adding a trust line.</p>
        </div>
        <div className="surface hairline p-6">
          <SectionTitle kicker="This page" title="What you can do here" />
          <ul className="mt-4 space-y-2 text-sm text-zinc-300 list-disc pl-5">{m.does.map(d => <li key={d}>{d}</li>)}</ul>
          <p className="mt-3 text-xs text-zinc-500">{m.signs}</p>
        </div>
      </section>
    </div>
  );
};
export const hasLumaModule = (v: AppView) => !!MODS[v];
export default LumaModule;
