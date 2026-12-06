import React from 'react';
import { Info, Heart, ShieldCheck, Zap, Star, Users, Globe, Award, TrendingUp, Handshake, ExternalLink, Bot, Repeat, HeartPulse, MessageSquare, Sparkles, Orbit, PawPrint } from 'lucide-react';
import { AppView } from '../types';
import { useNetwork, LUMA_TOKENS } from '../services/network';
import { SectionTitle } from './ui';

interface AboutProps {
  onNavigate: (view: AppView) => void;
}

const About: React.FC<AboutProps> = ({ onNavigate }) => {
  const { isLuma, cfg } = useNetwork();
  const missionSpecs = [
    { label: 'Founded Epoch', value: 'September 2021' },
    { label: 'Primary Philosophy', value: 'Love as Currency' },
    { label: 'Global Charity Nodes', value: '14+ Active Verified' },
    { label: 'Twitter Tip Record', value: '#1 Legacy Asset' },
    { label: 'Union-Coin Alliance', value: 'Strategic Liquidity' },
    { label: 'Dripped.Art Synergy', value: 'NFT Curation Hub' },
    { label: 'RobinGPT Data Feed', value: 'Real-time Sentiment' },
    { label: 'Foundation Match', value: '1:1 Charity Commitment' },
    { label: 'Holder Community', value: '5,000+ Verified' },
    { label: 'Carbon Footprint', value: 'XRPL Zero Emission' },
    { label: 'PetPals Adopted', value: '1,200+ Created' },
    { label: 'JOY AI Sessions', value: '10,000+ Resolved' },
    { label: 'Community Grant Pool', value: '25M $LOVE Allocated' },
    { label: 'Regional Chapters', value: '5 Global Advocacy' },
    { label: 'Transparency Frequency', value: 'Quarterly Audits' },
    { label: 'Open Source SDK', value: 'Github Community v2' },
    { label: 'Philanthropy Legacy', value: 'Founder Led Initiative' },
    { label: 'Network Heartbeat', value: 'Sentiment Score: 98%' },
    { label: 'Annual Giving Day', value: 'December 12th' },
    { label: 'Ecosystem Channels', value: 'X / Discord / Web3' },
  ];

  const partners = [
    { 
      name: 'GOLDPEPE', 
      site: 'GOLDPEPE.ORG', 
      url: 'https://goldpepe.org', 
      trade: 'https://xmagnetic.org/dex/GOLDPEPE+rsVBF9xgCCWJuNWkMn7qa4KZovtWnpPF4G_XRP+XRP?network=mainnet',
      desc: 'The Golden Standard of Meme-Fi on the XRP Ledger.',
      icon: Star
    },
    { 
      name: 'DRIPPED', 
      site: 'DRIPPED.ART', 
      url: 'https://dripped.art', 
      trade: 'https://xmagnetic.org/dex/DRIPPED+rKtfM2S7EVkp3vF5WVM44L8RyGjrmE4ZG5_XRP+XRP?network=mainnet',
      desc: 'Exclusive Digital Canvas for the Modern Collector.',
      icon: PaletteIcon
    },
    { 
      name: 'UNIONCOIN', 
      site: 'WWW.UNION-COIN.COM', 
      url: 'https://union-coin.com', 
      trade: 'https://xmagnetic.org/dex/UnionCoin+rMYeffeDZeJtMWDM7StFj3hQxpB5KL6hfa_XRP+XRP?network=mainnet',
      desc: 'The Decentralized Peace Protocol and Liquidity Pillar.',
      icon: ShieldCheck
    },
    { 
      name: 'ROBIN', 
      site: 'ROBINGPT.COM', 
      url: 'https://robingpt.com', 
      trade: 'https://xmagnetic.org/dex/ROBIN+r3T5NyAWDbH4cWqnN7beRjESyyH3HpDwXS_XRP+XRP?network=mainnet',
      desc: 'Advanced Sentiment Analysis & Data Protocol.',
      icon: Zap
    },
    { 
      name: 'JOY AI', 
      site: 'INTERNAL PROTOCOL', 
      url: 'internal', 
      trade: 'https://xmagnetic.org/dex/JOY+rLPDd1bGyfJT4DFq95aP825mJbLpTczpnc_XRP+XRP?network=mainnet',
      desc: 'Advanced Emotional Intelligence & Sanctuary Assistant.',
      icon: Bot
    },
  ];

  const lumaSpecs = [
    { label: 'Native token', value: 'LUMA' },
    { label: 'Genesis supply', value: '10,000,000,000' },
    { label: 'Ledger close', value: '3–5 seconds' },
    { label: 'Account reserve', value: '1 LUMA' },
    { label: 'Mainnet / Testnet', value: 'Ports 4242 / 4243' },
    { label: 'Address format', value: 'L-prefixed' },
    { label: 'Protocol', value: 'XRPL protocol fork' },
    { label: 'Public nodes', value: 'Supporting, non-validating' },
    { label: 'Bridge to XRPL', value: '1:1 lanes, 1% flat fee' },
    { label: 'Built by', value: 'BONSAI' },
  ];
  const specs = isLuma ? lumaSpecs : missionSpecs.slice(0, 10);

  const chapters = [
    { tag: 'Chapter I', title: 'Born from kindness', body: 'LoveCoin launched on the XRP Ledger in September 2021 as a free token of value — a way to tip, thank and reward people for being good to each other.', icon: Heart },
    { tag: 'Chapter II', title: 'A living ecosystem', body: 'PetPals, JOY AI, LOVE Games, Coin Rewards and partner tokens grew around the coin, turning appreciation into things you can play, earn and collect.', icon: Users },
    { tag: 'Chapter III', title: 'One love, two ledgers', body: 'LOVE now lives on the XRP Ledger and on LUMA — a faster XRPL-protocol network built by BONSAI — with one wallet reading both.', icon: Orbit },
  ];
  const pillars = [
    { icon: Heart, title: 'Charity first', text: '1:1 foundation matching and verified charity nodes keep real-world giving at the center of the network.' },
    { icon: PawPrint, title: 'PetPals', text: 'Adopt, raise and care for digital companions while supporting animal-welfare causes.' },
    { icon: Bot, title: 'JOY AI', text: 'An emotional-intelligence sanctuary assistant — a calm place to talk things through.' },
    { icon: TrendingUp, title: 'Coin Rewards', text: 'Hold LOVE and earn: 25% APY on the XRP Ledger and 5% APY on LUMA.' },
    { icon: ShieldCheck, title: 'Transparent', text: 'Open balances on-chain, quarterly audits and a public SDK on GitHub.' },
    { icon: Globe, title: 'Multichain', text: 'Switch between XRPL and LUMA anywhere in the app and your LOVE follows you.' },
  ];

  return (
    <div className="max-w-none space-y-24 pb-24">
      {/* Cinematic hero */}
      <section className="relative text-center pt-10 md:pt-16 overflow-hidden rise">
        <div className="absolute inset-0 pointer-events-none">
          <div className="absolute left-1/2 top-0 -translate-x-1/2 w-[620px] h-[620px] rounded-full blur-[130px] opacity-40 about-orb" style={{ background: 'var(--primary-gradient)' }} />
          <div className="absolute -left-24 top-40 w-72 h-72 rounded-full blur-[100px] opacity-20 about-orb2" style={{ background: 'rgb(var(--accent-rgb))' }} />
          <div className="absolute -right-24 top-24 w-72 h-72 rounded-full blur-[100px] opacity-20 about-orb2" style={{ background: 'rgb(var(--primary-rgb))' }} />
        </div>
        <div className="relative">
          <div className="inline-flex items-center gap-2.5 px-4 py-2 rounded-full border border-primary/25 bg-primary/10 text-[10px] font-extrabold uppercase tracking-[0.24em] text-primary">
            <Heart size={12} className="animate-pulse" /> {isLuma ? 'LOVE on LUMA · a product by BONSAI' : 'Since 2021 · The Heart of XRPL'}
          </div>
          <h1 className="text-5xl md:text-8xl font-black tracking-tight leading-[0.95] text-white mt-8">
            Love is a<br /><span className="red-gradient-text">currency.</span>
          </h1>
          <p className="text-zinc-400 text-lg md:text-xl font-light leading-relaxed max-w-2xl mx-auto mt-8">
            {isLuma
              ? 'LoveCoin now lives on two ledgers. On LUMA it settles in 3–5 seconds with minimal fees — and bridges back to the XRP Ledger.'
              : 'LoveCoin began on the XRP Ledger as a free token of value for kindness, community and animal welfare — and keeps growing with every act of appreciation.'}
          </p>
          <div className="flex flex-wrap justify-center gap-3 mt-10">
            <button onClick={() => onNavigate(AppView.PORTFOLIO)} className="btn-primary h-12 px-8 text-sm cursor-pointer"><Award size={16} /> View my portfolio</button>
            <button onClick={() => onNavigate(AppView.NETWORK)} className="btn-ghost h-12 px-8 text-sm cursor-pointer"><Globe size={16} /> LOVE on both chains</button>
            <a href="https://discord.gg/w47Rd5Fj65" target="_blank" rel="noreferrer" className="btn-ghost h-12 px-8 text-sm"><MessageSquare size={16} /> Join Discord</a>
          </div>
        </div>
        <div className="relative grid grid-cols-2 md:grid-cols-4 gap-3 md:gap-4 max-w-4xl mx-auto mt-14">
          {[['2021', 'Founded'], ['#1', 'Tipped legacy asset'], ['5,000+', 'Holders'], ['2', 'Ledgers']].map(([v, l]) => (
            <div key={l} className="surface p-5">
              <div className="text-3xl md:text-4xl font-black text-white num">{v}</div>
              <div className="text-[10px] font-extrabold uppercase tracking-[0.2em] text-zinc-500 mt-1">{l}</div>
            </div>
          ))}
        </div>
      </section>

      {/* Story */}
      <section className="rise rise-1">
        <SectionTitle kicker="Our story" icon={<Sparkles size={18} />} title="From a tip to a network" />
        <div className="grid md:grid-cols-3 gap-5 relative">
          {chapters.map((c, i) => (
            <div key={c.tag} className="surface surface-hover p-7 relative overflow-hidden">
              <div className="absolute right-4 top-2 text-[88px] font-black text-white/[0.04] leading-none select-none">{i + 1}</div>
              <div className="w-12 h-12 rounded-2xl flex items-center justify-center text-white mb-5" style={{ background: 'var(--primary-gradient)' }}><c.icon size={20} /></div>
              <div className="text-[10px] font-extrabold uppercase tracking-[0.24em] text-primary">{c.tag}</div>
              <h3 className="text-xl font-black text-white mt-1.5 tracking-tight">{c.title}</h3>
              <p className="text-zinc-400 text-[14px] leading-relaxed mt-3">{c.body}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Pillars */}
      <section className="rise rise-2">
        <SectionTitle kicker="What we stand for" icon={<Star size={18} />} title="Six pillars of LOVE" />
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {pillars.map(p => (
            <div key={p.title} className="surface surface-hover p-6 flex gap-4">
              <div className="w-12 h-12 shrink-0 rounded-2xl bg-primary/12 border border-primary/25 flex items-center justify-center text-primary"><p.icon size={22} /></div>
              <div><div className="font-extrabold text-white text-lg tracking-tight">{p.title}</div><p className="text-zinc-400 text-[13px] leading-relaxed mt-1.5">{p.text}</p></div>
            </div>
          ))}
        </div>
      </section>

      {/* Two ledgers */}
      <section className="rise rise-2" data-keep-chain>
        <SectionTitle kicker="Where LOVE lives" icon={<Orbit size={18} />} title="XRP Ledger + LUMA" right={<button onClick={() => onNavigate(AppView.NETWORK)} className="btn-ghost h-10 px-5 text-xs cursor-pointer">Compare networks</button>} />
        <div className="grid md:grid-cols-2 gap-5">
          {[
            { name: 'XRP Ledger', tag: 'The original home', rows: [['Native coin', 'XRP'], ['Rewards', '25% APY'], ['Everything', 'Faucet · LoveBonds · Swap'], ['Address', 'r…']], active: !isLuma },
            { name: 'LUMA Network', tag: 'Fast, low-fee, by BONSAI', rows: [['Native coin', 'LUMA'], ['Rewards', '5% APY'], ['Ledger close', '3–5 seconds'], ['Address', 'L…']], active: isLuma },
          ].map(c => (
            <div key={c.name} className={`surface p-7 relative overflow-hidden ${c.active ? 'ring-1 ring-primary/50' : ''}`}>
              {c.active && <div className="absolute top-4 right-4 text-[9px] font-extrabold uppercase tracking-[0.22em] text-primary border border-primary/30 rounded-full px-3 py-1">Active</div>}
              <div className="text-[10px] font-extrabold uppercase tracking-[0.24em] text-zinc-500">{c.tag}</div>
              <div className="text-2xl font-black text-white tracking-tight mt-1">{c.name}</div>
              <div className="mt-5 space-y-3">
                {c.rows.map(([k, v]) => (<div key={k} className="flex justify-between text-sm border-b border-white/5 pb-2"><span className="text-zinc-500 font-semibold">{k}</span><span className="text-white font-bold">{v}</span></div>))}
              </div>
            </div>
          ))}
        </div>
      </section>

      {isLuma && (
        <section className="rise rise-2">
          <SectionTitle kicker="On LUMA" icon={<Star size={18} />} title="LoveCoin family tokens" />
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {LUMA_TOKENS.filter(t => t.supply).map(t => (
              <div key={t.symbol} className="surface surface-hover p-5">
                <div className="w-11 h-11 rounded-2xl flex items-center justify-center text-[10px] font-black text-white tracking-wider mb-4" style={{ background: 'var(--primary-gradient)' }}>{t.symbol.slice(0, 4)}</div>
                <div className="font-extrabold text-white">{t.name}</div>
                <div className="text-[12px] text-zinc-500 mt-0.5">Supply {t.supply}</div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Partners */}
      <section className="rise rise-3">
        <SectionTitle kicker="Allies" icon={<Handshake size={18} />} title="Ecosystem partners" />
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {partners.map((partner, idx) => (
            <div key={idx} className="surface surface-hover p-7 relative overflow-hidden group flex flex-col justify-between">
              <div className="absolute -top-14 -right-14 w-44 h-44 rounded-full blur-3xl opacity-20 group-hover:opacity-40 transition-opacity" style={{ background: 'var(--primary-gradient)' }} />
              <div className="relative">
                <div className="w-14 h-14 rounded-2xl bg-primary/12 border border-primary/25 flex items-center justify-center mb-6"><partner.icon className="text-primary" size={26} /></div>
                <h4 className="text-2xl font-black tracking-tight text-white mb-2">{partner.name}</h4>
                <p className="text-zinc-400 text-[13px] leading-relaxed mb-7">{partner.desc}</p>
              </div>
              <div className="relative flex flex-col gap-2.5 mt-auto">
                {partner.url === 'internal' ? (
                  <button onClick={() => onNavigate(AppView.JOY_AI)} className="btn-primary w-full cursor-pointer"><Bot size={14} /> Open chat bot</button>
                ) : (
                  <a href={partner.url} target="_blank" rel="noreferrer" className="btn-ghost w-full"><ExternalLink size={14} /> {partner.site.toLowerCase()}</a>
                )}
                {!isLuma ? (
                  <a href={partner.trade} target="_blank" rel="noreferrer" className="btn-ghost w-full"><Repeat size={14} /> Trade asset</a>
                ) : partner.name === 'UNIONCOIN' ? (
                  <a href={cfg.walletUrl} target="_blank" rel="noreferrer" className="btn-ghost w-full"><Repeat size={14} /> Trade in {cfg.walletLabel}</a>
                ) : null}
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Highlights */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-10 items-stretch rise rise-3">
        <div className="surface p-8 md:p-10 flex flex-col justify-center space-y-5">
          <h3 className="text-3xl md:text-4xl font-black tracking-tight text-white">The charity <span className="red-gradient-text">mission</span></h3>
          <p className="text-zinc-400 leading-relaxed font-light text-lg">
            LoveCoin was born from the idea that value should reflect the positive impact we have on the world. As a <strong className="text-white font-semibold">free token of value</strong>, $LOVE is distributed to reward acts of kindness, community building, and animal welfare support.
          </p>
          <div><a href="https://discord.gg/w47Rd5Fj65" target="_blank" rel="noreferrer" className="btn-primary inline-flex"><MessageSquare size={14} /> Join the community</a></div>
        </div>
        <div className="surface hairline p-8 md:p-10">
          <h4 className="text-xs font-extrabold uppercase tracking-[0.26em] text-primary text-center mb-8">{isLuma ? 'LUMA highlights' : 'Network highlights'}</h4>
          <div className="grid grid-cols-2 gap-x-6 gap-y-6">
            {specs.map((spec, idx) => (
              <div key={idx} className="flex flex-col">
                <span className="text-[10px] text-zinc-500 font-extrabold uppercase tracking-[0.14em]">{spec.label}</span>
                <span className="text-sm text-white font-bold truncate mt-0.5">{spec.value}</span>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* BONSAI + CTA */}
      <section className="surface p-8 md:p-12 text-center relative overflow-hidden rise rise-4">
        <div className="absolute inset-0 opacity-30 pointer-events-none" style={{ background: 'radial-gradient(600px 300px at 50% 0%, rgb(var(--primary-rgb) / .5), transparent 70%)' }} />
        <div className="relative">
          <div className="text-[10px] font-extrabold uppercase tracking-[0.3em] text-primary">A BONSAI asset</div>
          <h3 className="text-3xl md:text-5xl font-black text-white tracking-tight mt-3">Built to spread <span className="red-gradient-text">love</span>.</h3>
          <p className="text-zinc-400 max-w-xl mx-auto mt-4">LoveCoin Network is part of the BONSAI family of XRPL and LUMA properties. Follow along, join the community, or start earning today.</p>
          <div className="flex flex-wrap justify-center gap-3 mt-8">
            <button onClick={() => onNavigate(AppView.STAKING)} className="btn-primary h-12 px-8 text-sm cursor-pointer"><TrendingUp size={16} /> Start earning</button>
            <a href="https://x.com/BonsaiXRPL" target="_blank" rel="noreferrer" className="btn-ghost h-12 px-8 text-sm"><ExternalLink size={16} /> BONSAI on X</a>
            <a href="https://discord.gg/kd3WGhqSzv" target="_blank" rel="noreferrer" className="btn-ghost h-12 px-8 text-sm"><MessageSquare size={16} /> BONSAI Discord</a>
          </div>
        </div>
      </section>
    </div>
  );
};

// Internal icon helper
const PaletteIcon = (props: any) => (
  <svg
    {...props}
    xmlns="http://www.w3.org/2000/svg"
    width="24"
    height="24"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    <circle cx="13.5" cy="6.5" r=".5" fill="currentColor" />
    <circle cx="17.5" cy="10.5" r=".5" fill="currentColor" />
    <circle cx="8.5" cy="7.5" r=".5" fill="currentColor" />
    <circle cx="6.5" cy="12.5" r=".5" fill="currentColor" />
    <path d="M12 2C6.5 2 2 6.5 2 12s4.5 10 10 10c.926 0 1.647-.494 2.158-1.074.453-.514.887-1.126 1.157-1.631.25-.468.514-.94.785-1.412.3-.524.606-1.054.912-1.58.546-.94 1.144-1.936 1.838-2.628C21.493 11.232 22 10.158 22 8.5 22 4.91 17.523 2 12 2Z" />
  </svg>
);

export default About;