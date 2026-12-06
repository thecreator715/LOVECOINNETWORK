import React, { useCallback, useEffect, useMemo, useState } from 'react';
import * as xrpl from 'xrpl';
import { Banknote, Flame, Gift, ShieldCheck, RefreshCw, Layers, Calculator, History, CheckCircle2, AlertCircle, ExternalLink, Lock, Send, QrCode, Copy, Check, Landmark, Sparkles, Wallet as WalletIcon, Scale, Coins, ArrowRight, Info, Hash, Download } from 'lucide-react';
import { CHAIN } from '../services/chain';
import { useNetwork } from '../services/network';
import { executeWithXrplFailover } from '../services/xrplClient';
import { useLoveMarket, fmtNum } from '../services/market';
import { FAUCET_URL } from '../services/faucet';
import { BOND_TAXON, LOVE_HEX, hexStr, bondUri, newSerial, reserveWallet, readChain, bondStats, bondFeed, bondGet, bondRegister, bondRedeem, bondRefund, ChainRead, BondStats, FeedItem, HeldNft, Bond } from '../services/bonds';
import { QrScannerModal } from './QrScannerModal';

const tint = (a: number) => `rgb(var(--primary-rgb) / ${a})`;
const fmt = (n: number, d = 2) => n >= 1e9 ? `${(n / 1e9).toFixed(2)}B` : n >= 1e6 ? `${(n / 1e6).toFixed(2)}M` : n.toLocaleString('en-US', { maximumFractionDigits: d });
type Tab = 'overview' | 'issue' | 'mine' | 'redeem' | 'calc' | 'ledger';
const TABS: { id: Tab; label: string; icon: any }[] = [
  { id: 'overview', label: 'Overview', icon: Layers }, { id: 'issue', label: 'Issue', icon: Flame }, { id: 'mine', label: 'My bonds', icon: Banknote },
  { id: 'redeem', label: 'Redeem', icon: Gift }, { id: 'calc', label: 'Estimates', icon: Calculator }, { id: 'ledger', label: 'Ledger', icon: History },
];
interface Props { globalBalance?: number; onUpdateGlobalBalance?: (n: number) => void; deepLinkParams?: { id: string; amount: number; serial: string; taxon: number; sender: string } | null; onClearDeepLinkParams?: () => void; }
interface Pending { serial: string; amount: number; payHash: string; ts: number; minted: boolean; }
interface BurnPending { nftId: string; burnHash: string; serial?: string; }

const Tile: React.FC<{ icon: any; label: string; value: React.ReactNode; hint?: React.ReactNode }> = ({ icon: I, label, value, hint }) => (
  <div className="surface surface-hover p-5 relative overflow-hidden">
    <I className="absolute -right-3 -bottom-3 text-primary opacity-[0.07]" size={84} />
    <div className="w-9 h-9 rounded-xl flex items-center justify-center text-primary mb-3" style={{ background: tint(0.12), border: `1px solid ${tint(0.28)}` }}><I size={16} /></div>
    <div className="text-[10px] font-extrabold uppercase tracking-[0.18em] text-zinc-500">{label}</div>
    <div className="text-2xl font-black text-white num tracking-tight mt-0.5">{value}</div>
    {hint && <div className="text-[11px] text-zinc-500 font-semibold mt-0.5">{hint}</div>}
  </div>
);

const Note: React.FC<{ ok: boolean; children: React.ReactNode }> = ({ ok, children }) => (
  <div className={`flex items-start gap-2 rounded-2xl px-5 py-3.5 text-sm font-bold ${ok ? 'text-emerald-300 bg-emerald-500/10 border border-emerald-500/25' : 'text-red-300 bg-red-500/10 border border-red-500/25'}`}>
    {ok ? <CheckCircle2 size={16} className="mt-0.5 shrink-0" /> : <AlertCircle size={16} className="mt-0.5 shrink-0" />}<span className="break-words min-w-0">{children}</span>
  </div>
);

const LoveBonds: React.FC<Props> = ({ onUpdateGlobalBalance, globalBalance, deepLinkParams, onClearDeepLinkParams }) => {
  const { cfg } = useNetwork();
  const mkt = useLoveMarket(60000);
  const [tab, setTab] = useState<Tab>('overview');
  const [wallet, setWallet] = useState<xrpl.Wallet | null>(null);
  const [chain, setChain] = useState<ChainRead | null>(null);
  const [stats, setStats] = useState<BondStats | null>(null);
  const [feed, setFeed] = useState<FeedItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [vault, setVault] = useState('');
  const [amount, setAmount] = useState('1000');
  const [busy, setBusy] = useState<string | null>(null);
  const [step, setStep] = useState(0);
  const [msg, setMsg] = useState<{ ok: boolean; t: string; hash?: string } | null>(null);
  const [pending, setPending] = useState<Pending[]>([]);
  const [burnPend, setBurnPend] = useState<BurnPending | null>(null);
  const [sendTo, setSendTo] = useState<{ id: string; to: string } | null>(null);
  const [redeemIn, setRedeemIn] = useState('');
  const [lookup, setLookup] = useState<{ bond: Bond | null; id: string; q: string } | null>(null);
  const [scan, setScan] = useState(false);
  const [copied, setCopied] = useState('');
  const [offers, setOffers] = useState<{ id: string; nftId: string; from: string }[]>([]);
  const [calcAmt, setCalcAmt] = useState('25000'); const [calcN, setCalcN] = useState('5');
  const live = !!FAUCET_URL;

  const kP = (a: string) => `lb_pending_${CHAIN.id}_${a}`; const kB = (a: string) => `lb_burn_${CHAIN.id}_${a}`;
  useEffect(() => { const seed = localStorage.getItem('xrpl_wallet_seed'); if (!seed) return; try { const w = xrpl.Wallet.fromSeed(seed); setWallet(w); try { setPending(JSON.parse(localStorage.getItem(kP(w.address)) || '[]')); } catch {} try { setBurnPend(JSON.parse(localStorage.getItem(kB(w.address)) || 'null')); } catch {} } catch {} }, []);
  useEffect(() => { reserveWallet().then(setVault); }, []);
  const savePending = (p: Pending[]) => { setPending(p); if (wallet) localStorage.setItem(kP(wallet.address), JSON.stringify(p)); };
  const saveBurn = (b: BurnPending | null) => { setBurnPend(b); if (wallet) { if (b) localStorage.setItem(kB(wallet.address), JSON.stringify(b)); else localStorage.removeItem(kB(wallet.address)); } };

  const load = useCallback(async () => {
    setLoading(true);
    const [c, s, f] = await Promise.all([wallet ? readChain(wallet.address) : Promise.resolve(null), bondStats(), bondFeed()]);
    setChain(c); setStats(s); setFeed(f); setLoading(false);
    if (c?.ok && onUpdateGlobalBalance && c.trust) onUpdateGlobalBalance(c.love);
  }, [wallet]);
  useEffect(() => { load(); const t = setInterval(load, 45000); return () => clearInterval(t); }, [load]);

  // deep links open the redeem tab with the bond filled in
  useEffect(() => { if (deepLinkParams) { setTab('redeem'); setRedeemIn(deepLinkParams.id || deepLinkParams.serial); onClearDeepLinkParams?.(); } }, [deepLinkParams]);

  const held = chain?.nfts || [];
  const backed = held.filter(h => h.bond && h.bond.status === 'active');
  const faceHeld = backed.reduce((a, h) => a + (h.bond?.amount || 0), 0);
  const unregistered = held.filter(h => h.serial && !h.bond);
  const legacy = held.filter(h => h.legacy);
  const priceN = mkt.priceNative;
  const explorerTx = (h: string) => `${cfg.explorer}/tx/${h}`;
  const amt = Math.floor(parseFloat(amount) || 0);
  const outstanding = stats?.outstanding ?? 0;
  const ratio = stats?.reserveRatio;
  const feeNative = chain?.feeDrops != null ? (chain.feeDrops * 3) / 1e6 : null;
  const reserveInc = chain?.reserveInc ?? null;
  const needNative = (reserveInc ?? 0.2) + (feeNative ?? 0.00003);

  const submit = async (tx: any): Promise<{ hash: string; meta: any }> => executeWithXrplFailover(async (client: any) => {
    const r: any = await client.submitAndWait(wallet!.sign(await client.autofill(tx)).tx_blob);
    const code = r?.result?.meta?.TransactionResult; if (code !== 'tesSUCCESS') throw new Error(code || 'Transaction rejected');
    return { hash: r.result.hash as string, meta: r.result.meta };
  });
  const register = async (serial: string, payHash: string, tries = 4) => {
    let last: any = null; for (let i = 0; i < tries; i++) { last = await bondRegister(wallet!.address, serial, payHash); if (last.ok) return last; if (i < tries - 1) await new Promise(r => setTimeout(r, 2500)); } return last;
  };
  const mintNft = (serial: string, a: number) => submit({ TransactionType: 'NFTokenMint', Account: wallet!.address, NFTokenTaxon: BOND_TAXON, URI: hexStr(bondUri(serial, a)), Flags: 8 });

  const issue = async () => {
    if (!wallet) return; setMsg(null);
    if (!live) { setMsg({ ok: false, t: 'The vault service is not connected, so bonds cannot be issued right now.' }); return; }
    if (!chain?.trust) { setMsg({ ok: false, t: 'Add the LOVE trustline first (Wallet tab).' }); return; }
    if (amt < 1) { setMsg({ ok: false, t: 'Enter a face value of at least 1 LOVE.' }); return; }
    if (amt > chain.love) { setMsg({ ok: false, t: `You hold ${fmt(chain.love)} LOVE, less than the ${fmt(amt)} you want to lock.` }); return; }
    if ((chain.native ?? 0) < needNative) { setMsg({ ok: false, t: `You need about ${needNative.toFixed(4)} ${CHAIN.native} free for the NFT reserve and fees.` }); return; }
    if (!vault) { setMsg({ ok: false, t: 'Reserve wallet unavailable.' }); return; }
    const serial = newSerial(); setBusy('issue'); setStep(1);
    try {
      const pay = await submit({ TransactionType: 'Payment', Account: wallet.address, Destination: vault, Amount: { currency: LOVE_HEX, issuer: CHAIN.loveIssuer, value: String(amt) }, Memos: [{ Memo: { MemoType: hexStr('lovebond'), MemoData: hexStr(`LB:${serial}`) } }] });
      savePending([{ serial, amount: amt, payHash: pay.hash, ts: Date.now(), minted: false }, ...pending]);
      setStep(2); await mintNft(serial, amt);
      savePending([{ serial, amount: amt, payHash: pay.hash, ts: Date.now(), minted: true }, ...pending]);
      setStep(3); const r = await register(serial, pay.hash);
      if (!r.ok) throw new Error(r.error || 'Registration failed');
      savePending(pending.filter(p => p.serial !== serial));
      setMsg({ ok: true, t: `Bond ${serial} issued: ${fmt(amt)} LOVE locked in the vault.`, hash: pay.hash }); setTab('mine'); load();
    } catch (e: any) { setMsg({ ok: false, t: `${e?.message || e}. Your LOVE is safe. Use "Resume" under pending bonds to finish or refund.` }); load(); }
    finally { setBusy(null); setStep(0); }
  };
  const resume = async (p: Pending) => {
    if (!wallet) return; setBusy('p' + p.serial); setMsg(null);
    try {
      let r = await register(p.serial, p.payHash, 2);
      if (!r.ok && /not found in your wallet/i.test(r.error || '')) { await mintNft(p.serial, p.amount); r = await register(p.serial, p.payHash); }
      if (!r.ok) throw new Error(r.error || 'Registration failed');
      savePending(pending.filter(x => x.serial !== p.serial)); setMsg({ ok: true, t: `Bond ${p.serial} is now active.` }); load();
    } catch (e: any) { setMsg({ ok: false, t: `${e?.message || e}` }); } finally { setBusy(null); }
  };
  const refund = async (p: Pending) => {
    if (!wallet) return; setBusy('r' + p.serial); setMsg(null);
    const r = await bondRefund(wallet.address, p.serial, p.payHash);
    if (r.ok) { savePending(pending.filter(x => x.serial !== p.serial)); setMsg({ ok: true, t: `${fmt(r.amount)} LOVE refunded.`, hash: r.hash }); load(); } else setMsg({ ok: false, t: r.error || 'Refund failed.' });
    setBusy(null);
  };

  const redeem = async (nftId: string) => {
    if (!wallet) return; setBusy('redeem'); setMsg(null); setStep(1);
    try {
      let bh = burnPend && burnPend.nftId === nftId ? burnPend.burnHash : '';
      if (!bh) {
        if (!(chain?.nfts || []).some(n => n.nftId === nftId)) throw new Error('That NFT is not in your connected wallet.');
        const b = await submit({ TransactionType: 'NFTokenBurn', Account: wallet.address, NFTokenID: nftId }); bh = b.hash; saveBurn({ nftId, burnHash: bh });
      }
      setStep(2); const r = await bondRedeem(wallet.address, nftId, bh);
      if (!r.ok) throw new Error(r.error || 'Redemption failed');
      saveBurn(null); setMsg({ ok: true, t: `${fmt(r.amount)} LOVE redeemed from bond ${r.serial}.`, hash: r.hash }); setLookup(null); setRedeemIn(''); load();
    } catch (e: any) { setMsg({ ok: false, t: `${e?.message || e}${burnPend ? ' Your burn is saved, press Redeem again to retry the payout.' : ''}` }); }
    finally { setBusy(null); setStep(0); }
  };

  const resolve = async (q0?: string) => {
    const q = (q0 ?? redeemIn).trim(); if (!q) return; setMsg(null);
    let id = '', serial = '';
    try { const u = new URL(q); id = u.searchParams.get('id') || ''; serial = u.searchParams.get('serial') || u.searchParams.get('s') || ''; } catch {}
    if (!id && !serial) { if (/^LB-/i.test(q)) serial = q.toUpperCase(); else id = q.toUpperCase(); }
    const b = await bondGet(serial ? { serial } : { id }); setLookup({ bond: b, id: b?.nftId || id, q });
    if (!b) setMsg({ ok: false, t: 'No registered Love Bond matches that code.' });
  };
  useEffect(() => { if (tab === 'redeem' && redeemIn && !lookup) resolve(); }, [tab, redeemIn]);

  const sendBond = async () => {
    if (!wallet || !sendTo) return; if (!/^r[1-9A-HJ-NP-Za-km-z]{24,34}$/.test(sendTo.to.trim())) { setMsg({ ok: false, t: 'Enter the recipient’s r… address.' }); return; }
    setBusy('send'); setMsg(null);
    try { const r = await submit({ TransactionType: 'NFTokenCreateOffer', Account: wallet.address, NFTokenID: sendTo.id, Amount: '0', Flags: 1, Destination: sendTo.to.trim() }); setMsg({ ok: true, t: 'Transfer offer created. The recipient accepts it under Redeem → Incoming offers.', hash: r.hash }); setSendTo(null); } catch (e: any) { setMsg({ ok: false, t: `${e?.message || e}` }); } finally { setBusy(null); }
  };
  const scanOffers = async () => {
    if (!wallet) return; setBusy('scan');
    try {
      const found: { id: string; nftId: string; from: string }[] = [];
      await executeWithXrplFailover(async (client: any) => {
        const r: any = await client.request({ command: 'account_tx', account: wallet.address, limit: 200 });
        for (const it of r.result.transactions || []) {
          const tx = it.tx || it.tx_json; if (!tx || tx.TransactionType !== 'NFTokenCreateOffer' || tx.Destination !== wallet.address) continue;
          const node = (it.meta?.AffectedNodes || []).find((n: any) => n.CreatedNode?.LedgerEntryType === 'NFTokenOffer'); const id = node?.CreatedNode?.LedgerIndex; if (!id) continue;
          try { await client.request({ command: 'ledger_entry', index: id, ledger_index: 'validated' }); found.push({ id, nftId: tx.NFTokenID, from: tx.Account }); } catch {}
        }
      });
      setOffers(found); if (!found.length) setMsg({ ok: true, t: 'No incoming bond transfers waiting.' });
    } catch (e: any) { setMsg({ ok: false, t: `${e?.message || e}` }); } finally { setBusy(null); }
  };
  const acceptOffer = async (id: string) => { setBusy('acc' + id); try { const r = await submit({ TransactionType: 'NFTokenAcceptOffer', Account: wallet!.address, NFTokenSellOffer: id }); setMsg({ ok: true, t: 'Bond received.', hash: r.hash }); setOffers(o => o.filter(x => x.id !== id)); load(); } catch (e: any) { setMsg({ ok: false, t: `${e?.message || e}` }); } finally { setBusy(null); } };

  const link = (h: HeldNft) => `${window.location.origin}${window.location.pathname}?view=lovedollars&id=${h.nftId}&serial=${h.serial}&amount=${h.bond?.amount ?? 0}&taxon=${BOND_TAXON}&sender=${h.issuer}`;
  const copy = (k: string, v: string) => { navigator.clipboard?.writeText(v); setCopied(k); setTimeout(() => setCopied(''), 1400); };
  const downloadBond = (h: HeldNft) => { const t = `LOVE BOND\nSerial: ${h.serial}\nFace value: ${h.bond?.amount} LOVE\nNetwork: ${cfg.name}\nNFT ID: ${h.nftId}\nRedeem: ${link(h)}\n`; const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([t], { type: 'text/plain' })); a.download = `${h.serial}.txt`; a.click(); };

  const calcA = parseFloat(calcAmt) || 0; const calcC = Math.max(1, Math.floor(parseFloat(calcN) || 1));
  const nativeVal = (v: number) => priceN != null ? `${fmtNum(v * priceN, 4)} ${CHAIN.native}` : '—';
  const steps = ['Lock LOVE', 'Mint NFT', 'Register'];

  return (
    <div className="max-w-6xl mx-auto space-y-8 pb-24">
      <header className="rise flex flex-col md:flex-row md:items-end justify-between gap-5 pt-2 md:pt-6">
        <div>
          <span className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full text-[10px] font-extrabold uppercase tracking-[0.22em] text-primary" style={{ background: tint(0.1), border: `1px solid ${tint(0.28)}` }}><Banknote size={12} /> Redeemable NFT bonds · {cfg.short}</span>
          <h1 className="text-4xl md:text-6xl font-black tracking-tight text-white mt-4 leading-[1.02]">Love <span className="red-gradient-text">Bonds</span></h1>
          <p className="text-zinc-400 text-base md:text-lg font-light mt-3 max-w-2xl">Lock LOVE in the vault and receive a transferable NFT bond worth exactly that face value. Whoever holds the bond can burn it and redeem the LOVE, once, on {cfg.name}.</p>
        </div>
        <div className="flex gap-3 self-start md:self-auto"><button onClick={load} className="btn-ghost h-11 px-5 text-xs cursor-pointer"><RefreshCw size={13} className={loading ? 'animate-spin' : ''} /> Refresh</button><button onClick={() => setTab('issue')} className="btn-primary h-11 px-6 text-xs cursor-pointer"><Flame size={13} /> Issue a bond</button></div>
      </header>

      {!live && <div className="rounded-2xl px-5 py-3.5 text-sm font-semibold text-amber-300 bg-amber-500/10 border border-amber-500/25">The vault service is not connected, so issuing and redeeming are paused. Holdings and reserves still read live from the ledger.</div>}
      {msg && <Note ok={msg.ok}>{msg.t} {msg.hash && <a className="underline" href={explorerTx(msg.hash)} target="_blank" rel="noreferrer">View tx</a>}</Note>}

      <nav className="flex gap-2 overflow-x-auto pb-1 rise rise-1">
        {TABS.map(t => <button key={t.id} onClick={() => setTab(t.id)} className={`shrink-0 px-4 h-10 rounded-full text-[11px] font-extrabold uppercase tracking-widest inline-flex items-center gap-2 cursor-pointer border ${tab === t.id ? 'text-white border-transparent' : 'text-zinc-500 border-white/10 hover:text-white'}`} style={tab === t.id ? { background: 'var(--primary-gradient)' } : undefined}><t.icon size={13} />{t.label}{t.id === 'mine' && backed.length > 0 && <span className="ml-1 opacity-80">{backed.length}</span>}</button>)}
      </nav>

      {tab === 'overview' && (<>
        <section className="grid grid-cols-2 md:grid-cols-4 gap-4 rise">
          <Tile icon={WalletIcon} label="Your LOVE" value={chain?.trust ? fmt(chain.love) : wallet ? '0' : '-'} hint={wallet ? `${fmt(chain?.native ?? 0, 3)} ${CHAIN.native} for fees` : 'Connect a wallet'} />
          <Tile icon={Banknote} label="Bonds you hold" value={backed.length} hint={`${fmt(faceHeld)} LOVE face value`} />
          <Tile icon={Layers} label="Outstanding network" value={stats ? fmt(outstanding) : '-'} hint={stats ? `${stats.totals.issued.count - stats.totals.redeemed.count - stats.totals.refunded.count} live bonds` : undefined} />
          <Tile icon={ShieldCheck} label="Reserve cover" value={ratio != null ? `${(ratio * 100).toFixed(0)}%` : outstanding === 0 && stats ? '100%' : '-'} hint={stats?.reserve != null ? `${fmt(stats.reserve)} LOVE in vault` : undefined} />
        </section>
        <section className="grid lg:grid-cols-[1.2fr_1fr] gap-6 rise rise-1">
          <div className="surface p-7 space-y-5">
            <div className="flex items-center gap-2 text-white font-black text-lg"><Scale size={18} className="text-primary" /> Proof of backing</div>
            <div className="h-3 rounded-full bg-white/5 overflow-hidden"><div className="h-full rounded-full" style={{ width: `${Math.min(100, (ratio ?? (outstanding === 0 ? 1 : 0)) * 100)}%`, background: 'var(--primary-gradient)' }} /></div>
            <div className="grid grid-cols-3 gap-3">
              {[['Issued', stats ? `${fmt(stats.totals.issued.amount)} LOVE` : '-', `${stats?.totals.issued.count ?? 0} bonds`], ['Redeemed', stats ? `${fmt(stats.totals.redeemed.amount)} LOVE` : '-', `${stats?.totals.redeemed.count ?? 0} bonds`], ['Outstanding', stats ? `${fmt(outstanding)} LOVE` : '-', 'must be in vault']].map(([k, v, h]) => <div key={k} className="rounded-2xl px-4 py-3.5 bg-black/30 border border-white/5"><div className="text-[10px] font-extrabold uppercase tracking-[0.16em] text-zinc-500">{k}</div><div className="text-base font-black text-white num">{v}</div><div className="text-[10px] font-bold text-zinc-600">{h}</div></div>)}
            </div>
            <p className="text-sm text-zinc-400 leading-relaxed">Every bond is paid for first: the LOVE you lock goes to the vault wallet {vault && <a className="underline text-zinc-300 num break-all" href={`${cfg.explorer}/accounts/${vault}`} target="_blank" rel="noreferrer">{vault}</a>}, and only then is the bond registered. The vault service reads the face value from its own record, never from the NFT text, so a forged NFT cannot redeem anything.</p>
          </div>
          <div className="surface p-7">
            <h3 className="text-lg font-black text-white mb-5 flex items-center gap-2"><Sparkles size={16} className="text-primary" /> How a bond works</h3>
            <ol className="space-y-4">{[['Lock', 'Send LOVE to the vault wallet with the bond serial in the memo.'], ['Mint', 'Your wallet mints a transferable NFT (taxon 777) that carries the serial.'], ['Register', 'The vault verifies the payment and links the NFT to its face value.'], ['Redeem', 'Burn the NFT. The vault verifies the burn and pays the face value to you.']].map(([t, d], i) => <li key={t} className="flex gap-4"><span className="w-8 h-8 rounded-full flex items-center justify-center text-sm font-black text-white shrink-0" style={{ background: 'var(--primary-gradient)' }}>{i + 1}</span><div><div className="font-extrabold text-white">{t}</div><div className="text-sm text-zinc-400">{d}</div></div></li>)}</ol>
          </div>
        </section>
        {(unregistered.length > 0 || legacy.length > 0) && <div className="rounded-2xl px-5 py-3.5 text-sm font-semibold text-amber-300 bg-amber-500/10 border border-amber-500/25">{unregistered.length > 0 && `${unregistered.length} bond NFT${unregistered.length > 1 ? 's' : ''} in your wallet are not registered with the vault. `}{legacy.length > 0 && `${legacy.length} older LoveDollar NFT${legacy.length > 1 ? 's' : ''} use the retired format and carry no vault backing. `}See My bonds.</div>}
      </>)}

      {tab === 'issue' && (
        <section className="grid lg:grid-cols-[1.1fr_1fr] gap-6 rise">
          <div className="surface p-7 space-y-5">
            <div className="flex items-center gap-2 text-white font-black text-lg"><Flame size={18} className="text-primary" /> Issue a bond</div>
            {!wallet && <div className="text-sm font-semibold text-zinc-300 flex items-center gap-2"><WalletIcon size={16} className="text-primary" /> Connect a wallet in the Wallet tab to issue.</div>}
            <label className="block"><div className="text-[10px] font-extrabold uppercase tracking-[0.18em] text-zinc-500 mb-1.5">Face value (LOVE)</div>
              <input value={amount} onChange={e => setAmount(e.target.value.replace(/[^\d]/g, ''))} inputMode="numeric" className="w-full h-14 rounded-xl bg-black/40 border border-white/10 px-4 text-2xl font-black text-white num focus:outline-none" /></label>
            <div className="flex flex-wrap gap-2">{[100, 1000, 10000, 100000, 1000000].map(v => <button key={v} onClick={() => setAmount(String(v))} className="px-3.5 py-1.5 rounded-full text-[11px] font-extrabold uppercase tracking-widest cursor-pointer border border-white/10 text-zinc-400 hover:text-white">{fmt(v, 0)}</button>)}{chain?.love ? <button onClick={() => setAmount(String(Math.floor(chain.love)))} className="px-3.5 py-1.5 rounded-full text-[11px] font-extrabold uppercase tracking-widest cursor-pointer border border-white/10 text-primary">Max</button> : null}</div>
            {busy === 'issue' && <div className="flex gap-2">{steps.map((s, i) => <div key={s} className={`flex-1 rounded-xl px-3 py-2 text-center text-[10px] font-extrabold uppercase tracking-widest ${step > i + 1 ? 'text-emerald-300 bg-emerald-500/10' : step === i + 1 ? 'text-white' : 'text-zinc-600 bg-white/5'}`} style={step === i + 1 ? { background: 'var(--primary-gradient)' } : undefined}>{i + 1}. {s}</div>)}</div>}
            <button onClick={issue} disabled={!wallet || !!busy || !live} className="btn-primary h-12 w-full text-sm cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"><Lock size={15} /> {busy === 'issue' ? 'Issuing…' : `Lock ${fmt(amt, 0)} LOVE and mint bond`}</button>
            <p className="text-[11px] text-zinc-500">You sign two transactions in your wallet. Nothing leaves your device except signed transactions.</p>
            {pending.length > 0 && <div className="rounded-2xl border border-amber-500/25 bg-amber-500/5 p-4 space-y-3">
              <div className="text-[10px] font-extrabold uppercase tracking-[0.18em] text-amber-300">Pending bonds</div>
              {pending.map(p => <div key={p.serial} className="flex flex-wrap items-center justify-between gap-2 text-sm"><div><b className="text-white">{p.serial}</b> <span className="text-zinc-400">{fmt(p.amount)} LOVE · {p.minted ? 'minted, awaiting registration' : 'paid, awaiting mint'}</span></div><div className="flex gap-2"><button onClick={() => resume(p)} disabled={!!busy} className="btn-primary h-9 px-4 text-[11px] cursor-pointer">{busy === 'p' + p.serial ? '…' : 'Resume'}</button>{!p.minted && <button onClick={() => refund(p)} disabled={!!busy} className="btn-ghost h-9 px-4 text-[11px] cursor-pointer">{busy === 'r' + p.serial ? '…' : 'Refund'}</button>}</div></div>)}
            </div>}
          </div>
          <div className="surface p-7 space-y-3">
            <div className="flex items-center gap-2 text-white font-black text-lg"><Calculator size={18} className="text-primary" /> Estimate</div>
            {[['Face value', `${fmt(amt, 0)} LOVE`], ['Worth now', nativeVal(amt)], ['Vault payment', `${fmt(amt, 0)} LOVE`], ['Network fees (2 txs)', feeNative != null ? `~${feeNative.toFixed(6)} ${CHAIN.native}` : '—'], ['NFT owner reserve', reserveInc != null ? `${reserveInc} ${CHAIN.native} (returned on burn)` : '—'], ['Issue fee', 'None'], ['Redemption fee', 'None'], ['Free ' + CHAIN.native + ' needed', `~${needNative.toFixed(4)}`], ['Your LOVE after', chain ? `${fmt(Math.max(0, chain.love - amt))} LOVE` : '—']].map(([k, v]) => <div key={k} className="flex items-baseline justify-between gap-4 border-b border-white/5 pb-2 last:border-0"><span className="text-sm text-zinc-400">{k}</span><span className="text-sm font-black text-white num text-right">{v}</span></div>)}
            <div className="text-[11px] text-zinc-500 flex gap-1.5"><Info size={12} className="shrink-0 mt-0.5" /> Fees and reserves are read from the live network and can move slightly.</div>
          </div>
        </section>
      )}

      {tab === 'mine' && (
        <section className="space-y-5 rise">
          {!wallet && <div className="surface p-6 text-sm font-semibold text-zinc-300">Connect a wallet in the Wallet tab to see your bonds.</div>}
          {wallet && held.length === 0 && <div className="surface p-10 text-center text-zinc-400 font-semibold">{loading ? 'Reading your wallet…' : 'You hold no Love Bonds yet. Issue your first one.'}<div className="mt-4"><button onClick={() => setTab('issue')} className="btn-primary h-11 px-6 text-xs cursor-pointer"><Flame size={13} /> Issue a bond</button></div></div>}
          <div className="grid md:grid-cols-2 gap-5">
            {held.map(h => { const b = h.bond; const status = b ? (b.status === 'active' ? 'Backed' : b.status) : h.legacy ? 'Retired format' : 'Unregistered'; const good = b?.status === 'active';
              return (
              <div key={h.nftId} className="surface surface-hover p-6 relative overflow-hidden space-y-4">
                <div className="absolute -top-16 -right-16 w-44 h-44 rounded-full blur-3xl opacity-20" style={{ background: 'var(--primary-gradient)' }} />
                <div className="relative flex items-start justify-between gap-3">
                  <div><div className="text-[10px] font-extrabold uppercase tracking-[0.2em] text-zinc-500">Love Bond</div><div className="text-3xl font-black text-white num mt-1">{b ? fmt(b.amount, 0) : h.claimed ? `~${fmt(h.claimed, 0)}` : '?'} <span className="text-sm text-zinc-500">LOVE</span></div>{b && <div className="text-[11px] text-zinc-500 font-semibold">{nativeVal(b.amount)} at market</div>}</div>
                  <span className={`px-3 py-1 rounded-full text-[10px] font-extrabold uppercase tracking-widest ${good ? 'text-emerald-300 bg-emerald-500/10 border border-emerald-500/30' : 'text-amber-300 bg-amber-500/10 border border-amber-500/30'}`}>{status}</span>
                </div>
                <div className="relative grid grid-cols-2 gap-3 text-[11px] font-semibold">
                  <div className="rounded-xl bg-black/30 border border-white/5 px-3 py-2"><div className="text-zinc-500 uppercase tracking-widest text-[9px] font-extrabold">Serial</div><div className="text-white num truncate">{h.serial || 'legacy'}</div></div>
                  <div className="rounded-xl bg-black/30 border border-white/5 px-3 py-2"><div className="text-zinc-500 uppercase tracking-widest text-[9px] font-extrabold">Issued</div><div className="text-white">{b ? new Date(b.ts).toLocaleDateString() : '-'}</div></div>
                </div>
                <div className="relative text-[10px] text-zinc-600 num break-all">{h.nftId}</div>
                {h.legacy && <div className="relative text-xs text-amber-300">This note was made before vault backing existed. It carries no verified reserve and cannot be redeemed here.</div>}
                {!b && h.serial && <div className="relative text-xs text-amber-300">The vault has no record of this NFT. Do not trust its face value.</div>}
                <div className="relative flex flex-wrap gap-2">
                  {good && <button onClick={() => { setRedeemIn(h.nftId); setLookup(null); setTab('redeem'); }} className="btn-primary h-9 px-4 text-[11px] cursor-pointer"><Gift size={12} /> Redeem</button>}
                  {good && <button onClick={() => setSendTo({ id: h.nftId, to: '' })} className="btn-ghost h-9 px-4 text-[11px] cursor-pointer"><Send size={12} /> Send</button>}
                  {good && <button onClick={() => copy(h.nftId, link(h))} className="btn-ghost h-9 px-4 text-[11px] cursor-pointer">{copied === h.nftId ? <Check size={12} /> : <Copy size={12} />} Link</button>}
                  {good && <button onClick={() => downloadBond(h)} className="btn-ghost h-9 px-4 text-[11px] cursor-pointer"><Download size={12} /></button>}
                </div>
                {sendTo?.id === h.nftId && <div className="relative flex gap-2"><input value={sendTo.to} onChange={e => setSendTo({ id: h.nftId, to: e.target.value })} placeholder="Recipient r… address" className="flex-1 h-10 rounded-xl bg-black/40 border border-white/10 px-3 text-sm text-white focus:outline-none" /><button onClick={sendBond} disabled={busy === 'send'} className="btn-primary h-10 px-4 text-[11px] cursor-pointer">{busy === 'send' ? '…' : 'Offer'}</button></div>}
              </div>); })}
          </div>
        </section>
      )}

      {tab === 'redeem' && (
        <section className="grid lg:grid-cols-[1.1fr_1fr] gap-6 rise">
          <div className="surface p-7 space-y-5">
            <div className="flex items-center gap-2 text-white font-black text-lg"><Gift size={18} className="text-primary" /> Redeem a bond</div>
            <div className="flex gap-2"><input value={redeemIn} onChange={e => { setRedeemIn(e.target.value); setLookup(null); }} placeholder="NFT ID, serial (LB-…) or bond link" className="flex-1 h-12 rounded-xl bg-black/40 border border-white/10 px-4 text-sm text-white focus:outline-none" /><button onClick={() => resolve()} className="btn-ghost h-12 px-4 text-xs cursor-pointer">Check</button><button onClick={() => setScan(true)} className="btn-ghost h-12 px-4 cursor-pointer"><QrCode size={15} /></button></div>
            {lookup?.bond && (() => { const b = lookup.bond!; const mineNft = held.some(n => n.nftId.toUpperCase() === b.nftId.toUpperCase()); return (
              <div className="rounded-2xl border border-white/10 bg-black/30 p-5 space-y-3">
                <div className="flex items-baseline justify-between"><div className="text-3xl font-black text-white num">{fmt(b.amount, 0)} <span className="text-sm text-zinc-500">LOVE</span></div><span className={`text-[10px] font-extrabold uppercase tracking-widest ${b.status === 'active' ? 'text-emerald-300' : 'text-amber-300'}`}>{b.status}</span></div>
                <div className="text-xs text-zinc-400 num">{b.serial} · issued {new Date(b.ts).toLocaleString()}</div>
                {b.status !== 'active' && <div className="text-sm text-amber-300">This bond was already {b.status}{b.redeemedAt ? ` on ${new Date(b.redeemedAt).toLocaleString()}` : ''}.</div>}
                {b.status === 'active' && !mineNft && !(burnPend && burnPend.nftId === b.nftId) && <div className="text-sm text-amber-300">This bond is valid but the NFT is not in your connected wallet. Ask the holder to send it to you first.</div>}
                {busy === 'redeem' && <div className="flex gap-2">{['Burn NFT', 'Payout'].map((s, i) => <div key={s} className={`flex-1 rounded-xl px-3 py-2 text-center text-[10px] font-extrabold uppercase tracking-widest ${step > i + 1 ? 'text-emerald-300 bg-emerald-500/10' : step === i + 1 ? 'text-white' : 'text-zinc-600 bg-white/5'}`} style={step === i + 1 ? { background: 'var(--primary-gradient)' } : undefined}>{i + 1}. {s}</div>)}</div>}
                <button onClick={() => redeem(b.nftId)} disabled={!wallet || !!busy || !live || b.status !== 'active' || (!mineNft && !(burnPend && burnPend.nftId === b.nftId))} className="btn-primary h-12 w-full text-sm cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"><Flame size={15} /> {busy === 'redeem' ? 'Redeeming…' : `Burn and redeem ${fmt(b.amount, 0)} LOVE`}</button>
              </div>); })()}
            {burnPend && !lookup && <div className="rounded-2xl border border-amber-500/25 bg-amber-500/5 p-4 text-sm text-amber-200 flex flex-wrap items-center justify-between gap-3"><span>You burned a bond but the payout did not finish.</span><button onClick={() => redeem(burnPend.nftId)} disabled={!!busy} className="btn-primary h-9 px-4 text-[11px] cursor-pointer">Retry payout</button></div>}
            <p className="text-[11px] text-zinc-500">The face value comes from the vault record. A burn and a payout are checked on the ledger, so a bond can only pay out once.</p>
          </div>
          <div className="surface p-7 space-y-4">
            <div className="flex items-center justify-between"><div className="flex items-center gap-2 text-white font-black text-lg"><Send size={18} className="text-primary" /> Incoming transfers</div><button onClick={scanOffers} disabled={!wallet || busy === 'scan'} className="btn-ghost h-9 px-4 text-[11px] cursor-pointer">{busy === 'scan' ? 'Scanning…' : 'Scan'}</button></div>
            {offers.length === 0 ? <div className="text-sm text-zinc-500 font-semibold py-8 text-center">Bonds sent to you appear here after a scan.</div> : offers.map(o => <div key={o.id} className="rounded-xl bg-black/30 border border-white/5 p-3 flex items-center justify-between gap-3"><div className="min-w-0 text-xs text-zinc-400"><div className="text-white font-bold">From {o.from.slice(0, 8)}…{o.from.slice(-5)}</div><div className="num truncate">{o.nftId}</div></div><button onClick={() => acceptOffer(o.id)} disabled={!!busy} className="btn-primary h-9 px-4 text-[11px] cursor-pointer shrink-0">{busy === 'acc' + o.id ? '…' : 'Accept'}</button></div>)}
          </div>
        </section>
      )}

      {tab === 'calc' && (
        <section className="grid lg:grid-cols-2 gap-6 rise">
          <div className="surface p-7 space-y-5">
            <div className="flex items-center gap-2 text-white font-black text-lg"><Calculator size={18} className="text-primary" /> Bond planner</div>
            <label className="block"><div className="text-[10px] font-extrabold uppercase tracking-[0.18em] text-zinc-500 mb-1.5">Face value per bond</div><input value={calcAmt} onChange={e => setCalcAmt(e.target.value)} inputMode="decimal" className="w-full h-12 rounded-xl bg-black/40 border border-white/10 px-4 text-lg font-black text-white num focus:outline-none" /></label>
            <label className="block"><div className="text-[10px] font-extrabold uppercase tracking-[0.18em] text-zinc-500 mb-1.5">Number of bonds</div><input value={calcN} onChange={e => setCalcN(e.target.value)} inputMode="numeric" className="w-full h-12 rounded-xl bg-black/40 border border-white/10 px-4 text-lg font-black text-white num focus:outline-none" /></label>
            <div className="grid grid-cols-2 gap-3">{[['Total locked', `${fmt(calcA * calcC, 0)} LOVE`], ['Market value', nativeVal(calcA * calcC)], ['Network fees', feeNative != null ? `~${(feeNative * calcC).toFixed(5)} ${CHAIN.native}` : '—'], ['NFT reserves', reserveInc != null ? `${(reserveInc * calcC).toFixed(2)} ${CHAIN.native}` : '—']].map(([k, v]) => <div key={k} className="rounded-2xl px-4 py-3.5 bg-black/30 border border-white/5"><div className="text-[10px] font-extrabold uppercase tracking-[0.16em] text-zinc-500">{k}</div><div className="text-lg font-black text-white num">{v}</div></div>)}</div>
          </div>
          <div className="surface p-7 space-y-3">
            <div className="flex items-center gap-2 text-white font-black text-lg"><Coins size={18} className="text-primary" /> Market and network</div>
            {[['LOVE price', priceN != null ? `${fmtNum(priceN, 6)} ${CHAIN.native}` : '—'], ['LOVE circulating', fmtNum(mkt.circulating)], ['Pool depth', mkt.poolLove != null ? `${fmtNum(mkt.poolLove)} LOVE` : '—'], ['Locked in bonds', stats ? `${fmt(outstanding)} LOVE` : '—'], ['Share of supply locked', stats && mkt.circulating ? `${((outstanding / mkt.circulating) * 100).toFixed(4)}%` : '—'], ['Base reserve', chain?.baseReserve != null ? `${chain.baseReserve} ${CHAIN.native}` : '—'], ['Per-NFT reserve', reserveInc != null ? `${reserveInc} ${CHAIN.native}` : '—'], ['Fee per tx', chain?.feeDrops != null ? `${chain.feeDrops} drops` : '—']].map(([k, v]) => <div key={k} className="flex items-baseline justify-between gap-4 border-b border-white/5 pb-2 last:border-0"><span className="text-sm text-zinc-400">{k}</span><span className="text-sm font-black text-white num">{v}</span></div>)}
          </div>
        </section>
      )}

      {tab === 'ledger' && (
        <section className="space-y-6 rise">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <Tile icon={Flame} label="Bonds issued" value={stats ? stats.totals.issued.count.toLocaleString() : '-'} hint={stats ? `${fmt(stats.totals.issued.amount)} LOVE` : undefined} />
            <Tile icon={Gift} label="Bonds redeemed" value={stats ? stats.totals.redeemed.count.toLocaleString() : '-'} hint={stats ? `${fmt(stats.totals.redeemed.amount)} LOVE` : undefined} />
            <Tile icon={Landmark} label="Vault balance" value={stats?.reserve != null ? fmt(stats.reserve) : '-'} hint="LOVE held by the vault" />
            <Tile icon={Hash} label="Avg. bond" value={stats && stats.totals.issued.count ? fmt(stats.totals.issued.amount / stats.totals.issued.count, 0) : '-'} hint="LOVE per bond" />
          </div>
          <div className="surface overflow-hidden">
            <div className="px-6 py-4 border-b border-white/5 flex items-center gap-2 text-white font-black"><History size={16} className="text-primary" /> Recent activity</div>
            {feed.length === 0 ? <div className="px-6 py-12 text-center text-sm text-zinc-500 font-semibold">No bond activity yet.</div> : feed.slice(0, 25).map(f => (
              <a key={f.hash + f.type} href={explorerTx(f.hash)} target="_blank" rel="noreferrer" className="flex items-center justify-between gap-3 px-6 py-3.5 border-b border-white/5 last:border-0 hover:bg-white/[0.025] transition-colors">
                <div className="min-w-0"><div className="text-sm font-black text-white capitalize">{f.type === 'mint' ? 'Issued' : f.type === 'redeem' ? 'Redeemed' : 'Refunded'} · {f.serial}</div><div className="text-[11px] text-zinc-500 font-semibold truncate">{f.address.slice(0, 8)}…{f.address.slice(-5)} · {new Date(f.ts).toLocaleString()}</div></div>
                <div className={`text-sm font-black num shrink-0 flex items-center gap-1 ${f.type === 'mint' ? 'text-white' : 'text-emerald-400'}`}>{fmt(f.amount, 0)} LOVE <ExternalLink size={11} className="text-zinc-600" /></div>
              </a>))}
          </div>
        </section>
      )}
      {scan && <QrScannerModal title="SCAN BOND" onClose={() => setScan(false)} onScan={d => { setScan(false); setRedeemIn(d); setLookup(null); resolve(d); }} />}
    </div>
  );
};
export default LoveBonds;
