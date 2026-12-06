import React, { useEffect, useRef, useState } from 'react';
import {
  FileText, Shield, Zap, Heart, Globe, Coins, Lock, Landmark, Orbit, Repeat, Droplets, Gamepad2, PawPrint, Bot,
  Flower2, Activity, Binary, Banknote, TrendingUp, ShieldCheck, Printer, Download, ChevronRight, Layers, Flame, Network, Wallet as WalletIcon,
} from 'lucide-react';
import { useNetwork, NETWORKS, LUMA_TOKENS, LUMA_GENESIS_WALLET } from '../services/network';
import { CopyField } from './ui';

const tint = (a: number) => `rgb(var(--primary-rgb) / ${a})`;

const SECTIONS = [
  { id: 'abstract', n: '01', t: 'Abstract' },
  { id: 'story', n: '02', t: 'Origin & vision' },
  { id: 'networks', n: '03', t: 'Two ledgers' },
  { id: 'token', n: '04', t: 'The LOVE token' },
  { id: 'treasury', n: '05', t: 'Treasury & vault' },
  { id: 'rewards', n: '06', t: 'Coin Rewards' },
  { id: 'ecosystem', n: '07', t: 'Ecosystem tokens' },
  { id: 'products', n: '08', t: 'Products' },
  { id: 'luma', n: '09', t: 'LUMA & the bridge' },
  { id: 'trust', n: '10', t: 'Security & transparency' },
  { id: 'roadmap', n: '11', t: 'Roadmap' },
  { id: 'legal', n: '12', t: 'Disclosures' },
];

const Reveal: React.FC<{ children: React.ReactNode; className?: string }> = ({ children, className = '' }) => {
  const ref = useRef<HTMLDivElement>(null);
  const [on, setOn] = useState(false);
  useEffect(() => {
    const el = ref.current; if (!el) return;
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { setOn(true); io.disconnect(); } }, { threshold: 0.08 });
    io.observe(el); return () => io.disconnect();
  }, []);
  return <div ref={ref} className={`transition-all duration-700 ${on ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-6'} ${className}`}>{children}</div>;
};

const Sec: React.FC<{ id: string; n: string; title: string; lead?: string; children: React.ReactNode }> = ({ id, n, title, lead, children }) => (
  <section id={`wp-${id}`} className="scroll-mt-24 space-y-6">
    <Reveal>
      <div className="flex items-end gap-4">
        <span className="text-6xl md:text-7xl font-black leading-none red-gradient-text opacity-80 num">{n}</span>
        <h2 className="text-2xl md:text-4xl font-black tracking-tight text-white pb-1">{title}</h2>
      </div>
      {lead && <p className="text-zinc-400 text-base md:text-lg font-light leading-relaxed mt-4 max-w-3xl">{lead}</p>}
    </Reveal>
    <Reveal className="space-y-6">{children}</Reveal>
  </section>
);

const Bar: React.FC<{ label: string; pct: number; note?: string }> = ({ label, pct, note }) => (
  <div>
    <div className="flex items-baseline justify-between mb-1.5">
      <span className="text-sm font-bold text-zinc-200">{label}</span>
      <span className="text-sm font-black text-white num">{pct}%</span>
    </div>
    <div className="h-2.5 rounded-full bg-white/5 overflow-hidden"><div className="h-full rounded-full" style={{ width: `${pct}%`, background: 'var(--primary-gradient)' }} /></div>
    {note && <div className="text-[11px] text-zinc-500 mt-1">{note}</div>}
  </div>
);

const Donut: React.FC<{ parts: { label: string; v: number; c: string }[]; total: string }> = ({ parts, total }) => {
  const sum = parts.reduce((a, b) => a + b.v, 0); let acc = 0; const R = 70, C = 2 * Math.PI * R;
  return (
    <div className="flex flex-col sm:flex-row items-center gap-8">
      <svg viewBox="0 0 200 200" className="w-52 h-52 shrink-0 -rotate-90">
        <circle cx="100" cy="100" r={R} fill="none" stroke="rgba(255,255,255,0.05)" strokeWidth="26" />
        {parts.map((p, i) => { const len = (p.v / sum) * C; const el = <circle key={i} cx="100" cy="100" r={R} fill="none" stroke={p.c} strokeWidth="26" strokeDasharray={`${len - 2} ${C - len + 2}`} strokeDashoffset={-acc} />; acc += len; return el; })}
        <g className="rotate-90" style={{ transformOrigin: '100px 100px' }}>
          <text x="100" y="98" textAnchor="middle" fill="#fff" fontSize="22" fontWeight="900">{total}</text>
          <text x="100" y="116" textAnchor="middle" fill="#71717a" fontSize="9" fontWeight="800" letterSpacing="2">TOTAL SUPPLY</text>
        </g>
      </svg>
      <div className="space-y-3 w-full">
        {parts.map(p => (
          <div key={p.label} className="flex items-center justify-between gap-4">
            <span className="flex items-center gap-2.5 text-sm font-bold text-zinc-200"><i className="w-3 h-3 rounded-full" style={{ background: p.c }} />{p.label}</span>
            <span className="text-sm font-black text-white num">{p.v.toLocaleString()}M <span className="text-zinc-500 font-bold">· {Math.round((p.v / sum) * 100)}%</span></span>
          </div>
        ))}
      </div>
    </div>
  );
};

const Card: React.FC<{ icon: any; title: string; text: string }> = ({ icon: I, title, text }) => (
  <div className="surface surface-hover p-6 space-y-3">
    <div className="w-11 h-11 rounded-xl flex items-center justify-center text-primary" style={{ background: tint(0.12), border: `1px solid ${tint(0.28)}` }}><I size={20} /></div>
    <h4 className="text-base font-extrabold text-white tracking-tight">{title}</h4>
    <p className="text-sm text-zinc-400 leading-relaxed">{text}</p>
  </div>
);

const Whitepaper: React.FC = () => {
  const { isLuma, cfg } = useNetwork();
  const [active, setActive] = useState('abstract');
  const [prog, setProg] = useState(0);

  useEffect(() => {
    const els = SECTIONS.map(s => document.getElementById(`wp-${s.id}`)).filter(Boolean) as HTMLElement[];
    const io = new IntersectionObserver(es => { es.forEach(e => { if (e.isIntersecting) setActive(e.target.id.replace('wp-', '')); }); }, { rootMargin: '-20% 0px -70% 0px' });
    els.forEach(e => io.observe(e));
    const onScroll = () => { const h = document.documentElement.scrollHeight - window.innerHeight; const m = document.querySelector('main'); const st = m && m.scrollHeight > m.clientHeight ? m.scrollTop / (m.scrollHeight - m.clientHeight) : h > 0 ? window.scrollY / h : 0; setProg(Math.min(1, Math.max(0, st || 0))); };
    const m = document.querySelector('main');
    window.addEventListener('scroll', onScroll, true); onScroll();
    return () => { io.disconnect(); window.removeEventListener('scroll', onScroll, true); };
  }, []);

  const go = (id: string) => document.getElementById(`wp-${id}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' });

  const xrpl = NETWORKS.XRPL, luma = NETWORKS.LUMA;
  const compare: [string, string, string][] = [
    ['Network', 'XRP Ledger', 'LUMA Network (XRPL protocol)'],
    ['Native coin', 'XRP', 'LUMA'],
    ['Address prefix', 'r…', 'L…'],
    ['Ledger close', '3 to 5 seconds', '3 to 5 seconds'],
    ['Account reserve', 'Set by XRPL network', '1 LUMA'],
    ['LOVE issuer', xrpl.loveIssuer, luma.loveIssuer],
    ['Coin Rewards APY', '25%', '5%'],
    ['Explorer', xrpl.explorerLabel, luma.explorerLabel],
    ['Recommended wallet', xrpl.walletLabel, luma.walletLabel],
  ];

  const rewardsXrpl = [['UNIONCOIN', '100%'], ['JOY', '100%'], ['ROBIN', '100%'], ['GOLDPEPE', '100%'], ['DRIPPED', '10%']];
  const rewardsLuma = [['AIX', '5%'], ['UNION', '5%'], ['BONSAI', '5%']];

  const products = [
    { icon: LayoutIcon, title: 'Dashboard & Portfolio', text: 'Live ledger status, per-token price, 24h PNL, volume and market cap read straight from AMM pools, plus a wallet-wide portfolio view.' },
    { icon: WalletIcon, title: 'Wallet', text: 'One wallet reading both ledgers. Accounts are the same 20-byte ID on XRPL (r…) and LUMA (L…).' },
    { icon: Repeat, title: 'Trade & Swap', text: 'Order book, AMM swaps with price-impact warnings, and a pool manager to create, deposit to and withdraw from liquidity pools.' },
    { icon: Coins, title: 'Coin Rewards', text: 'Hold supported tokens and claim proportional rewards. Rates are listed per token in section 06.' },
    { icon: Banknote, title: 'LoveBonds', text: 'Convert liquid LOVE into collectible digital bonds and transferable NFTs, backed 1:1 by network reserves.' },
    { icon: Droplets, title: 'LOVE Faucet', text: 'A 24-hour claim cycle that puts LOVE into new wallets: 5 LOVE per standard claim, up to 1,000 on premium claims.' },
    { icon: Lock, title: 'Treasury', text: 'Public view of the locked reserve, usage rights, allocations and the decade-long unlock schedule.' },
    { icon: Gamepad2, title: 'LOVE Games', text: 'Blackjack, Plinko, Astroid, scratchers and jackpot. Free-play by default; real bets switch on only when a payout service is connected.' },
    { icon: PawPrint, title: 'PetPals Hub', text: 'Digital companions you adopt and care for, tied to animal-welfare giving.' },
    { icon: Bot, title: 'JOY AI', text: 'An emotional-intelligence sanctuary assistant.' },
    { icon: Flower2, title: 'Joy Meditation', text: 'A meditation room with binaural audio protocols.' },
    { icon: Activity, title: 'LOVEBot & Oracle', text: 'Strategy-driven automated trading with conservative, aggressive and custom modes, plus a price oracle.' },
  ];

  const roadmap = [
    ['2021', 'Initial XRPL issuance and 250M treasury lock-up', 'Completed'],
    ['2022', 'PetPals alpha integration', 'Completed'],
    ['2023', 'Global shelter grant program', 'Completed'],
    ['2024', 'JOY AI therapy engine launch', 'Completed'],
    ['2025', 'Meditation room binaural protocol V5', 'Completed'],
    ['2026', 'LUMA multichain support, decentralized charity oracle', 'In progress'],
    ['2031', 'Final treasury maturity unlock', 'Targeted'],
  ];


  const buildMarkdown = () => {
    const L = (rows: string[][]) => rows.map(r => '| ' + r.join(' | ') + ' |').join('\n');
    return `# LoveCoin Network Whitepaper v4.0 (${isLuma ? 'LUMA' : 'XRPL'} edition)

*The Heart of XRPL: a free-to-hold appreciation token on two ledgers.*

## 1. Abstract
LoveCoin ($LOVE) began as a way to say thank you on-chain. Today it is a multichain ecosystem: a token, a trading venue, a rewards engine, a games arcade and a charity pipeline, all driven by one wallet.

## 2. Origin and vision
- **Born from kindness.** Launched on the XRP Ledger in September 2021 as a free token of value.
- **A living ecosystem.** PetPals, JOY AI, LOVE Games, Coin Rewards and partner tokens grew around the coin.
- **One love, two ledgers.** LOVE lives on the XRP Ledger and on LUMA, a faster XRPL-protocol network built by BONSAI.

## 3. Two ledgers
| Property | XRP Ledger | LUMA |
|---|---|---|
${L(compare.slice(1).map(r => [r[0], r[1], r[2]]))}

## 4. The LOVE token
Fixed supply of 1,000,000,000 LOVE: 600M circulating (60%), 250M treasury lock (25%), 150M charity reserve (15%). A trustline to the issuer is required to hold LOVE.

## 5. Treasury and vault
Created Sep 12, 2021. Maturity 3,652 days. Escrow ID XRPL-LCN-9128. Governance: quadratic voting. Multi-signature control by the Foundation and Community Council.

Usage rights: Charity matching 30%, Development 25%, Ecosystem grants 25%, Liquidity pools 20%.
Strategic allocations: Charity pool 50%, Marketing and PR 25%, Community rewards 15%, Dev operations 10%.

## 6. Coin Rewards
LOVE holdings earn 25% APY on XRPL and 5% on LUMA, with no minimum balance.
Partner vaults (XRPL): ${rewardsXrpl.map(r => r[0] + ' ' + r[1]).join(', ')}.
Partner vaults (LUMA): ${rewardsLuma.map(r => r[0] + ' ' + r[1]).join(', ')}.

## 7. Ecosystem tokens
UNIONCOIN, DRIPPED, JOY, ROBIN and GOLDPEPE trade against XRP on XRPL. On LUMA mainnet: ${LUMA_TOKENS.map(t => t.symbol + (t.supply ? ' (' + t.supply + ')' : ' (pegged $1.00)')).join(', ')}.

## 8. Products
${products.map(p => '- **' + p.title + '.** ' + p.text).join('\n')}

## 9. LUMA and the bridge
Native token LUMA, genesis supply 10,000,000,000, mainnet port 4242, testnet port 4243, account reserve 1 LUMA, wallet activation 1 LUMA from genesis, flat 1% bridge fee, XRPL (rippled fork) protocol base. LUMA USD is pegged at $1.00 and backed by LUMA burned at market price. Genesis wallet: ${LUMA_GENESIS_WALLET}

## 10. Security and transparency
Non-custodial keys, node failover on both networks, multi-signature treasury, open on-chain data.

## 11. Roadmap
${roadmap.map(r => '- ' + r[0] + ': ' + r[1] + ' (' + r[2] + ')').join('\n')}

## 12. Disclosures
Information only, not financial, legal or tax advice. Digital assets are volatile; reward rates and market figures are not guarantees. LUMA is operated by BONSAI with a centralized core. Games are free-play unless a payout service is connected. Verify issuer addresses on the explorer before creating a trustline.

LOVE issuer (XRPL): ${xrpl.loveIssuer}
LOVE issuer (LUMA): ${luma.loveIssuer}
`;
  };
  const download = async () => {
    const data = buildMarkdown(); const filename = 'LoveCoin-Whitepaper-v4.md';
    try {
      const dl = await (window as any).claude?.use?.('downloads');
      if (dl?.save) { await dl.save({ filename, data }); return; }
    } catch {}
    const url = URL.createObjectURL(new Blob([data], { type: 'text/markdown' }));
    const a = document.createElement('a'); a.href = url; a.download = filename; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  return (
    <div className="max-w-7xl mx-auto pb-24 wp-root">
      <style>{`@media print{aside,.wp-noprint{display:none!important}.wp-root{max-width:100%!important}}`}</style>
      <div className="fixed top-0 left-0 right-0 h-[3px] z-[60] wp-noprint"><div className="h-full transition-[width] duration-150" style={{ width: `${prog * 100}%`, background: 'var(--primary-gradient)' }} /></div>

      {/* HERO */}
      <header className="relative overflow-hidden rounded-[2rem] surface hairline px-6 md:px-14 py-14 md:py-24 text-center mb-12">
        <div className="absolute -top-40 left-1/2 -translate-x-1/2 w-[46rem] h-[46rem] rounded-full blur-[120px] opacity-30" style={{ background: 'var(--primary-gradient)' }} />
        <div className="relative flex flex-col items-center gap-6">
          <span className="inline-flex items-center gap-2 px-4 py-2 rounded-full text-[10px] font-extrabold uppercase tracking-[0.24em] text-primary" style={{ background: tint(0.1), border: `1px solid ${tint(0.28)}` }}><FileText size={12} /> Whitepaper · v4.0 · {isLuma ? 'LUMA edition' : 'XRPL edition'}</span>
          <h1 className="text-[clamp(3rem,10vw,7.5rem)] font-black tracking-tighter leading-[0.9] text-white">The Heart of <span className="red-gradient-text">{isLuma ? 'LUMA' : 'XRPL'}</span></h1>
          <p className="text-zinc-300 text-lg md:text-2xl font-light max-w-3xl leading-relaxed">LoveCoin is a free-to-hold appreciation token on two ledgers, wrapped in a wallet, a DEX, rewards, games and charity giving.</p>
          <div className="flex flex-wrap justify-center gap-3 pt-2 wp-noprint">
            <button onClick={() => go('abstract')} className="btn-primary h-12 px-7 text-sm cursor-pointer">Start reading <ChevronRight size={14} /></button>
            <button onClick={download} className="btn-ghost h-12 px-7 text-sm cursor-pointer"><Download size={14} /> Download</button>
            <button onClick={() => window.print()} className="btn-ghost h-12 px-7 text-sm cursor-pointer"><Printer size={14} /> Save as PDF</button>
          </div>
        </div>
        <div className="relative grid grid-cols-2 md:grid-cols-4 gap-3 mt-14 max-w-4xl mx-auto">
          {[['1B', 'Total LOVE supply'], ['2', 'Ledgers supported'], [isLuma ? '5%' : '25%', `Rewards APY on ${cfg.short}`], ['3–5s', 'Ledger close']].map(([v, l]) => (
            <div key={l} className="rounded-2xl bg-black/40 border border-white/[0.07] py-5 px-3">
              <div className="text-3xl md:text-4xl font-black text-white num">{v}</div>
              <div className="text-[10px] font-extrabold uppercase tracking-[0.18em] text-zinc-500 mt-1">{l}</div>
            </div>
          ))}
        </div>
      </header>

      <div className="grid lg:grid-cols-[230px_1fr] gap-10">
        {/* TOC */}
        <aside className="hidden lg:block">
          <div style={{ position: 'sticky', top: 24 }}><nav className="surface p-3 space-y-0.5">
            <div className="px-3 pt-2 pb-3 text-[10px] font-extrabold uppercase tracking-[0.22em] text-zinc-500">Contents</div>
            {SECTIONS.map(s => (
              <button key={s.id} onClick={() => go(s.id)} className={`w-full flex items-center gap-3 px-3 py-2 rounded-xl text-left text-[13px] font-bold transition-all cursor-pointer ${active === s.id ? 'text-white' : 'text-zinc-500 hover:text-zinc-200'}`} style={active === s.id ? { background: tint(0.14), boxShadow: `inset 2px 0 0 rgb(var(--primary-rgb))` } : undefined}>
                <span className="num text-[10px] opacity-60">{s.n}</span>{s.t}
              </button>
            ))}
          </nav></div>
        </aside>

        <main className="space-y-24 min-w-0">
          <Sec id="abstract" n="01" title="Abstract" lead="LoveCoin ($LOVE) began as a way to say thank you on-chain. Today it is a multichain ecosystem: a token, a trading venue, a rewards engine, a games arcade and a charity pipeline, all driven by one wallet.">
            <div className="grid md:grid-cols-3 gap-4">
              <Card icon={Heart} title="Appreciation first" text="LOVE is designed to be tipped, earned and gifted. Utility follows from community, not from speculation." />
              <Card icon={Globe} title="Two ledgers, one wallet" text="The same account works on the XRP Ledger and on LUMA. Switch network anywhere and your LOVE follows." />
              <Card icon={ShieldCheck} title="Transparent by default" text="Balances, issuers, treasury locks and pool data are readable on-chain and shown live in the app." />
            </div>
          </Sec>

          <Sec id="story" n="02" title="Origin & vision">
            <div className="grid md:grid-cols-3 gap-4">
              {[['Chapter I', 'Born from kindness', 'LoveCoin launched on the XRP Ledger in September 2021 as a free token of value, a way to tip, thank and reward people for being good to each other.', Heart],
                ['Chapter II', 'A living ecosystem', 'PetPals, JOY AI, LOVE Games, Coin Rewards and partner tokens grew around the coin, turning appreciation into things you can play, earn and collect.', Layers],
                ['Chapter III', 'One love, two ledgers', 'LOVE now lives on the XRP Ledger and on LUMA, a faster XRPL-protocol network built by BONSAI, with one wallet reading both.', Orbit]].map(([tag, t, b, I]: any) => (
                <div key={t} className="surface p-7 space-y-3 relative overflow-hidden">
                  <I className="absolute -right-3 -bottom-3 opacity-[0.07]" size={110} />
                  <div className="text-[10px] font-extrabold uppercase tracking-[0.22em] text-primary">{tag}</div>
                  <h4 className="text-xl font-black text-white tracking-tight">{t}</h4>
                  <p className="text-sm text-zinc-400 leading-relaxed relative">{b}</p>
                </div>
              ))}
            </div>
          </Sec>

          <Sec id="networks" n="03" title="Two ledgers" lead="LOVE exists natively on both networks. LUMA runs the XRP Ledger protocol on its own chain, so tooling, addresses and transaction types carry over.">
            <div className="surface overflow-hidden">
              <div className="grid grid-cols-[1.1fr_1fr_1fr] text-[10px] font-extrabold uppercase tracking-[0.2em] text-zinc-500 px-5 py-3 border-b border-white/5 bg-black/30"><div>Property</div><div className={!isLuma ? 'text-primary' : ''}>XRP Ledger</div><div className={isLuma ? 'text-primary' : ''}>LUMA</div></div>
              {compare.slice(1).map(([k, a, b]) => (
                <div key={k} className="grid grid-cols-[1.1fr_1fr_1fr] gap-3 px-5 py-3.5 border-b border-white/5 last:border-0 text-sm items-center">
                  <div className="font-bold text-zinc-400">{k}</div>
                  <div className={`font-bold break-all num ${!isLuma ? 'text-white' : 'text-zinc-400'}`}>{a}</div>
                  <div className={`font-bold break-all num ${isLuma ? 'text-white' : 'text-zinc-400'}`}>{b}</div>
                </div>
              ))}
            </div>
            <div className="grid md:grid-cols-2 gap-4">
              <CopyField label="LOVE issuer · XRP Ledger" value={xrpl.loveIssuer} />
              <CopyField label="LOVE issuer · LUMA" value={luma.loveIssuer} />
            </div>
          </Sec>

          <Sec id="token" n="04" title="The LOVE token" lead="A fixed supply of one billion LOVE, issued in September 2021. The supply is split between circulation, a long-dated treasury lock and a charity reserve.">
            <div className="surface p-8 md:p-10">
              <Donut total="1B" parts={[{ label: 'Circulating', v: 600, c: '#ff4d4d' }, { label: 'Treasury lock', v: 250, c: '#a855f7' }, { label: 'Charity reserve', v: 150, c: '#f97316' }]} />
            </div>
            <div className="grid sm:grid-cols-3 gap-4">
              <Card icon={Coins} title="Fixed supply" text="1,000,000,000 LOVE. No inflation function." />
              <Card icon={ShieldCheck} title="Trustline to hold" text="A trustline to the issuer is required to hold LOVE. The app detects and sets it for you." />
              <Card icon={Repeat} title="AMM liquidity" text="LOVE trades against XRP on XRPL and against LUMA on LUMA through AMM pools, priced by constant product." />
            </div>
          </Sec>

          <Sec id="treasury" n="05" title="Treasury & vault" lead="A quarter of the supply is locked in a ten-year vault, with multi-signature control requiring the Foundation and the Community Council.">
            <div className="grid md:grid-cols-2 gap-6">
              <div className="surface p-8 space-y-5">
                <h4 className="text-xs font-black text-zinc-500 uppercase tracking-[0.28em]">Usage rights of the locked treasury</h4>
                <Bar label="Charity matching" pct={30} /><Bar label="Development" pct={25} /><Bar label="Ecosystem grants" pct={25} /><Bar label="Liquidity pools" pct={20} />
              </div>
              <div className="surface p-8 space-y-5">
                <h4 className="text-xs font-black text-zinc-500 uppercase tracking-[0.28em]">Strategic allocations</h4>
                <Bar label="Charity pool" pct={50} /><Bar label="Marketing and PR" pct={25} /><Bar label="Community rewards" pct={15} /><Bar label="Dev operations" pct={10} />
              </div>
            </div>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
              {[['Creation epoch', 'Sep 12, 2021'], ['Maturity', '3,652 days'], ['Escrow ID', 'XRPL-LCN-9128'], ['Governance', 'Quadratic voting']].map(([k, v]) => (
                <div key={k} className="surface p-5"><div className="text-[10px] font-extrabold uppercase tracking-[0.18em] text-zinc-500">{k}</div><div className="text-base font-black text-white mt-1">{v}</div></div>
              ))}
            </div>
          </Sec>

          <Sec id="rewards" n="06" title="Coin Rewards" lead="Holding earns proportional rewards in the same token, with no minimum balance. There are two layers: a base rate on your LOVE holdings, and partner-vault rates per token. Rates differ per network.">
            <div className="grid sm:grid-cols-2 gap-4">
              {[['XRP Ledger', '25%', !isLuma], ['LUMA', '5%', isLuma]].map(([n, a, c]: any) => (
                <div key={n} className="surface p-7 flex items-center justify-between" style={c ? { boxShadow: `0 0 0 1px ${tint(0.4)}` } : undefined}>
                  <div><div className="text-[10px] font-extrabold uppercase tracking-[0.2em] text-zinc-500">LOVE holdings · {n}</div><div className="text-5xl font-black red-gradient-text num mt-1">{a}<span className="text-sm text-zinc-500 font-bold ml-1">APY</span></div></div>
                  <Coins size={40} className="text-primary opacity-60" />
                </div>
              ))}
            </div>
            <div className="text-[11px] font-extrabold uppercase tracking-[0.22em] text-zinc-500 pt-2">Partner vault rates</div>
            <div className="grid md:grid-cols-2 gap-6">
              {[['XRP Ledger', rewardsXrpl, !isLuma], ['LUMA', rewardsLuma, isLuma]].map(([name, rows, cur]: any) => (
                <div key={name} className="surface p-7" style={cur ? { boxShadow: `0 0 0 1px ${tint(0.4)}` } : undefined}>
                  <div className="flex items-center justify-between mb-5"><h4 className="text-lg font-black text-white">{name}</h4>{cur && <span className="text-[10px] font-extrabold uppercase tracking-widest text-primary">Your network</span>}</div>
                  <div className="space-y-2.5">
                    {rows.map(([t, a]: any) => (
                      <div key={t} className="flex items-center justify-between rounded-xl bg-black/30 border border-white/5 px-4 py-3">
                        <span className="text-sm font-extrabold text-white">{t}</span><span className="text-lg font-black red-gradient-text num">{a} <span className="text-[10px] text-zinc-500 font-bold">APY</span></span>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </Sec>

          <Sec id="ecosystem" n="07" title="Ecosystem tokens" lead="LOVE sits at the centre of a partner network. These tokens trade against XRP on the XRP Ledger, and a set of them is live on LUMA.">
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {[['UNIONCOIN', 'Charity-focused peace protocol and liquidity pillar.'], ['DRIPPED', 'Digital art canvas for collectors.'], ['JOY', 'Emotional-intelligence assistant token.'], ['ROBIN', 'Sentiment analysis and data protocol.'], ['GOLDPEPE', 'The meme-fi gold standard on XRPL.'], ['LOVE', 'The heart of the network.']].map(([t, d]) => (
                <div key={t} className="surface surface-hover p-6"><div className="text-lg font-black text-white tracking-tight">{t}<span className="text-zinc-600"> / XRP</span></div><p className="text-sm text-zinc-400 mt-2 leading-relaxed">{d}</p></div>
              ))}
            </div>
            <div className="surface overflow-hidden">
              <div className="px-6 py-3 border-b border-white/5 bg-black/30 text-[10px] font-extrabold uppercase tracking-[0.2em] text-zinc-500">Tokens minted on LUMA mainnet</div>
              {LUMA_TOKENS.map(t => (
                <div key={t.symbol} className="flex items-center justify-between gap-4 px-6 py-3.5 border-b border-white/5 last:border-0 text-sm">
                  <div><span className="font-black text-white">{t.symbol}</span> <span className="text-zinc-500 font-semibold">{t.name}</span></div>
                  <div className="text-right text-zinc-300 font-bold num">{t.supply ? `${t.supply} supply` : 'Pegged at $1.00'}</div>
                </div>
              ))}
            </div>
          </Sec>

          <Sec id="products" n="08" title="Products" lead="Everything runs from one app. Each module below reads its data live from the active network.">
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">{products.map(p => <Card key={p.title} icon={p.icon} title={p.title} text={p.text} />)}</div>
          </Sec>

          <Sec id="luma" n="09" title="LUMA & the bridge" lead="LUMA is a hybrid network: a centralized core run by BONSAI, with decentralization growing through public supporting nodes, independent validators and open documentation.">
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
              {[['Native token', 'LUMA'], ['Genesis supply', '10,000,000,000'], ['Mainnet port', '4242'], ['Testnet port', '4243'], ['Account reserve', '1 LUMA'], ['Wallet activation', '1 LUMA from genesis'], ['Bridge fee', '1% flat'], ['Protocol base', 'XRPL (rippled fork)']].map(([k, v]) => (
                <div key={k} className="surface surface-hover p-5"><div className="text-[10px] font-extrabold uppercase tracking-[0.16em] text-zinc-500 mb-1.5">{k}</div><div className="text-sm font-black text-white">{v}</div></div>
              ))}
            </div>
            <div className="grid md:grid-cols-2 gap-6">
              <Card icon={Flame} title="Backed by burn" text="LUMA USD is pegged at $1.00 and backed by LUMA burned at the dollar equivalent, priced at LUMA's market price. Minting burns LUMA automatically, so supply is always accounted for." />
              <Card icon={Network} title="Bridged to XRPL" text="Assets move 1:1 between LUMA and the XRP Ledger through bridge vaults at a flat 1% fee. Nothing is minted on the LUMA side; liquidity is pre-filled from the genesis wallet." />
            </div>
            <CopyField label="LUMA genesis wallet" value={LUMA_GENESIS_WALLET} />
          </Sec>

          <Sec id="trust" n="10" title="Security & transparency">
            <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <Card icon={Lock} title="Non-custodial" text="Keys stay on your device. The app signs locally and submits to public nodes." />
              <Card icon={Zap} title="Node failover" text="Reads and transactions fail over across several public nodes on each network." />
              <Card icon={Landmark} title="Multi-sig treasury" text="Locked reserves need Foundation and Community Council authorization." />
              <Card icon={ShieldCheck} title="Open on-chain data" text="Issuers, supply, pools and trustlines are verifiable on the explorer." />
            </div>
          </Sec>

          <Sec id="roadmap" n="11" title="Roadmap">
            <div className="relative pl-8 space-y-5 border-l border-white/10 ml-2">
              {roadmap.map(([y, e, s]) => (
                <div key={y} className="relative surface p-5 flex flex-wrap items-center justify-between gap-3">
                  <i className="absolute -left-[2.45rem] top-1/2 -translate-y-1/2 w-4 h-4 rounded-full border-2 border-black" style={{ background: s === 'Completed' ? '#10b981' : s === 'In progress' ? 'rgb(var(--primary-rgb))' : '#52525b' }} />
                  <div><div className="text-2xl font-black text-white num">{y}</div><div className="text-sm text-zinc-400 font-medium">{e}</div></div>
                  <span className={`text-[10px] font-extrabold uppercase tracking-widest px-3 py-1.5 rounded-full border ${s === 'Completed' ? 'text-emerald-400 border-emerald-500/30 bg-emerald-500/10' : s === 'In progress' ? 'text-primary' : 'text-zinc-400 border-white/10 bg-white/5'}`} style={s === 'In progress' ? { borderColor: tint(0.4), background: tint(0.1) } : undefined}>{s}</span>
                </div>
              ))}
            </div>
          </Sec>

          <Sec id="legal" n="12" title="Disclosures">
            <div className="surface p-8 space-y-3 text-sm text-zinc-400 leading-relaxed">
              <p>This document describes the LoveCoin Network as built today. It is information, not financial, legal or tax advice, and it is not an offer to sell any security.</p>
              <p>Digital assets are volatile and can lose all value. Reward rates, prices and market figures shown in the app are variable and are not guarantees. LUMA is a young network operated by BONSAI with a centralized core; understand that trade-off before using it.</p>
              <p>Games are free-play unless a payout service is connected. Always verify issuer addresses on the explorer before creating a trustline.</p>
            </div>
          </Sec>
        </main>
      </div>
    </div>
  );
};

// local alias avoids an extra import line above
import { LayoutDashboard as LayoutIcon } from 'lucide-react';
export default Whitepaper;
