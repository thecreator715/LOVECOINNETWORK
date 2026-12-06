import React from 'react';
import { Info, Heart, ShieldCheck, Zap, Star, Users, Globe, Award, TrendingUp, Handshake, ExternalLink, Bot, Repeat, HeartPulse, MessageSquare } from 'lucide-react';
import { AppView } from '../types';
import { useNetwork, LUMA_TOKENS } from '../services/network';
import { PageHeader, SectionTitle } from './ui';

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

  return (
    <div className="max-w-6xl mx-auto space-y-20 pb-24">
      <PageHeader
        align="center"
        eyebrow={isLuma ? 'LUMA · A product by BONSAI' : 'A paradigm of digital appreciation'}
        title={<>About the <span className="red-gradient-text">{isLuma ? 'LUMA Network' : 'Network'}</span></>}
        subtitle={isLuma
          ? 'LoveCoin now lives on two ledgers. LUMA is an XRPL-protocol network with its own token, 3–5 second ledgers and minimal fees — bridged back to the XRP Ledger.'
          : 'LoveCoin began on the XRP Ledger in 2021 as a free token of value for kindness, community and animal welfare.'}
        actions={isLuma ? (
          <button onClick={() => onNavigate(AppView.LUMA_NETWORK)} className="btn-primary cursor-pointer">Live network details</button>
        ) : undefined}
      />

      {isLuma && (
        <section className="rise rise-1">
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

      <section className="rise rise-2">
        <SectionTitle kicker="Allies" icon={<Handshake size={18} />} title="Ecosystem partners" />
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {partners.map((partner, idx) => (
            <div key={idx} className="surface surface-hover p-7 relative overflow-hidden group flex flex-col justify-between">
              <div className="absolute -top-14 -right-14 w-44 h-44 rounded-full blur-3xl opacity-20 group-hover:opacity-40 transition-opacity" style={{ background: 'var(--primary-gradient)' }} />
              <div className="relative">
                <div className="w-14 h-14 rounded-2xl bg-primary/12 border border-primary/25 flex items-center justify-center mb-6">
                  <partner.icon className="text-primary" size={26} />
                </div>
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

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-10 items-center rise rise-3">
        <div className="space-y-7">
          <div className="space-y-4">
            <h3 className="text-3xl md:text-4xl font-black tracking-tight text-white">The charity <span className="red-gradient-text">mission</span></h3>
            <p className="text-zinc-400 leading-relaxed font-light text-lg">
              LoveCoin was born from the idea that value should reflect the positive impact we have on the world.
              As a <strong className="text-white font-semibold">free token of value</strong>, $LOVE is distributed to reward acts of kindness,
              community building, and animal welfare support.
            </p>
            <a href="https://discord.gg/w47Rd5Fj65" target="_blank" rel="noreferrer" className="btn-primary inline-flex"><MessageSquare size={14} /> Join Discord</a>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div className="surface p-5 space-y-2"><Star className="text-primary" size={22} /><div className="text-xl font-extrabold text-white">#1 Tipped</div><div className="text-[11px] text-zinc-500 font-semibold">Legacy asset on XRPL</div></div>
            <div className="surface p-5 space-y-2"><Users className="text-primary" size={22} /><div className="text-xl font-extrabold text-white">5k+ Holders</div><div className="text-[11px] text-zinc-500 font-semibold">Global appreciation</div></div>
          </div>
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
      </div>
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