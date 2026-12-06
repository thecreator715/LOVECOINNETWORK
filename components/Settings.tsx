import React from 'react';
import { Check, Palette, Orbit, ShieldCheck, Globe2 } from 'lucide-react';
import { THEME_TABLE } from '../services/themes';
import { NETWORKS, NetworkId, useNetwork } from '../services/network';
import { BrandMark, CopyField, PageHeader, SectionTitle } from './ui';

interface SettingsProps {
  onThemeChange: (theme: string) => void;
  currentTheme: string;
  themes: string[];
}

const Settings: React.FC<SettingsProps> = ({ onThemeChange, currentTheme, themes }) => {
  const { network, setNetwork, isLuma, lumaEndpoint } = useNetwork();
  const nets: { id: NetworkId; blurb: string }[] = [
    { id: 'XRPL', blurb: 'The XRP Ledger. Wallet, swaps, faucet, PetPals, games and bots all run here.' },
    { id: 'LUMA', blurb: 'The LUMA Network by BONSAI. 3–5 second ledgers, L-addresses, bridged to XRPL. Use Starsky to transact.' },
  ];

  return (
    <div data-keep-chain className="max-w-5xl mx-auto space-y-14 pb-24">
      <PageHeader
        eyebrow={<><ShieldCheck size={12} /> Interface studio</>}
        title={<>Make it <span className="red-gradient-text">yours</span></>}
        subtitle="Choose the network you're working on and the palette that wraps it."
      />

      <section className="rise rise-1">
        <SectionTitle kicker="Network" icon={<Globe2 size={18} />} title="Active network" />
        <div className="grid md:grid-cols-2 gap-5">
          {nets.map(n => {
            const cfg = NETWORKS[n.id];
            const active = network === n.id;
            return (
              <button key={n.id} onClick={() => setNetwork(n.id)} className={`text-left surface surface-hover p-6 relative overflow-hidden cursor-pointer ${active ? 'hairline' : ''}`}>
                <div className="absolute -top-16 -right-16 w-52 h-52 rounded-full blur-3xl opacity-35" style={{ background: cfg.theme.gradient }} />
                <div className="relative flex items-start justify-between">
                  <div className="w-12 h-12 rounded-2xl flex items-center justify-center" style={{ background: cfg.theme.gradient }}>
                    {n.id === 'LUMA' ? <Orbit size={22} className="text-white" /> : <BrandMark size={26} network="XRPL" />}
                  </div>
                  <div className={`w-7 h-7 rounded-full flex items-center justify-center border ${active ? 'bg-primary border-transparent' : 'border-white/15'}`}>{active && <Check size={15} className="text-white" />}</div>
                </div>
                <div className="relative mt-5 text-xl font-extrabold text-white">{cfg.name}</div>
                <p className="relative text-[13px] text-zinc-400 leading-relaxed mt-1.5">{n.blurb}</p>
              </button>
            );
          })}
        </div>
        {isLuma && <div className="mt-4"><CopyField label="LUMA node (WSS)" value={lumaEndpoint} /></div>}
      </section>

      <section className="rise rise-2">
        <SectionTitle kicker="Palette" icon={<Palette size={18} />} title="Ecosystem theming" right={isLuma ? <span className="text-[11px] text-zinc-500 font-semibold">LUMA uses its own purple–orange palette. Your pick applies on XRPL.</span> : undefined} />
        <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-6 gap-4">
          {themes.map(name => {
            const t = THEME_TABLE[name];
            const active = currentTheme === name;
            return (
              <button key={name} onClick={() => onThemeChange(name)} className={`group flex flex-col items-center gap-2.5 p-2.5 rounded-2xl border transition-all cursor-pointer ${active ? 'border-primary/60 bg-primary/10' : 'border-transparent hover:bg-white/5'}`}>
                <div className="w-full aspect-square rounded-xl relative flex items-center justify-center group-hover:scale-105 transition-transform" style={{ background: t.gradient, boxShadow: `0 10px 30px -12px ${t.glow}` }}>
                  {active && <div className="bg-black/40 backdrop-blur-md p-1.5 rounded-full border border-white/25"><Check className="text-white" size={16} /></div>}
                </div>
                <span className={`text-[10px] font-bold tracking-tight truncate w-full text-center ${active ? 'text-white' : 'text-zinc-500'}`}>{name}</span>
              </button>
            );
          })}
        </div>
      </section>
    </div>
  );
};

export default Settings;
