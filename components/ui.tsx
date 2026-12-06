import React, { useState } from 'react';
import { Check, Copy } from 'lucide-react';
import { useNetwork, NetworkId } from '../services/network';
import Heart3D from './Heart3D';

/** Shared building blocks for the redesigned pages. */

export const PageHeader: React.FC<{
  eyebrow?: React.ReactNode;
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  actions?: React.ReactNode;
  align?: 'left' | 'center';
}> = ({ eyebrow, title, subtitle, actions, align = 'left' }) => (
  <header className={`relative rise ${align === 'center' ? 'text-center items-center' : 'items-start'} flex flex-col gap-4 pt-2 md:pt-6`}>
    {eyebrow && (
      <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full border border-primary/25 bg-primary/10 text-primary text-[10px] font-extrabold uppercase tracking-[0.22em]">
        {eyebrow}
      </div>
    )}
    <h1 className="text-4xl md:text-6xl font-black tracking-tight leading-[1.02] text-white">{title}</h1>
    {subtitle && <p className={`text-zinc-400 text-base md:text-lg leading-relaxed font-light ${align === 'center' ? 'max-w-3xl' : 'max-w-2xl'}`}>{subtitle}</p>}
    {actions && <div className={`flex flex-wrap gap-3 pt-2 ${align === 'center' ? 'justify-center' : ''}`}>{actions}</div>}
  </header>
);

export const SectionTitle: React.FC<{ icon?: React.ReactNode; title: React.ReactNode; kicker?: string; right?: React.ReactNode }> = ({ icon, title, kicker, right }) => (
  <div className="flex items-end justify-between gap-4 mb-6">
    <div className="flex items-center gap-3">
      {icon && <div className="w-10 h-10 rounded-xl bg-primary/12 border border-primary/25 flex items-center justify-center text-primary">{icon}</div>}
      <div>
        {kicker && <div className="text-[10px] font-extrabold uppercase tracking-[0.24em] text-zinc-500 mb-0.5">{kicker}</div>}
        <h2 className="text-xl md:text-2xl font-extrabold tracking-tight text-white leading-none">{title}</h2>
      </div>
    </div>
    {right}
  </div>
);

export const Stat: React.FC<{ label: string; value: React.ReactNode; hint?: React.ReactNode; icon?: React.ReactNode; mono?: boolean }> = ({ label, value, hint, icon, mono }) => (
  <div className="surface p-5 relative overflow-hidden group">
    <div className="absolute -right-6 -top-6 w-24 h-24 rounded-full bg-primary/10 blur-2xl group-hover:bg-primary/20 transition-colors" />
    <div className="flex items-center justify-between mb-3 relative">
      <span className="text-[10px] font-extrabold uppercase tracking-[0.2em] text-zinc-500">{label}</span>
      {icon && <span className="text-primary/80">{icon}</span>}
    </div>
    <div className={`relative text-2xl md:text-[1.7rem] font-extrabold text-white tracking-tight num ${mono ? 'mono text-xl md:text-2xl' : ''} truncate`}>{value}</div>
    {hint && <div className="relative text-[11px] text-zinc-500 mt-1.5 font-medium">{hint}</div>}
  </div>
);

export const CopyField: React.FC<{ label?: string; value: string; className?: string }> = ({ label, value, className = '' }) => {
  const [done, setDone] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(value);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = value; document.body.appendChild(ta); ta.select();
      try { document.execCommand('copy'); } catch {}
      document.body.removeChild(ta);
    }
    setDone(true);
    setTimeout(() => setDone(false), 1400);
  };
  return (
    <div className={`group flex items-center gap-3 rounded-2xl bg-black/40 border border-white/[0.07] px-4 py-3 hover:border-primary/40 transition-colors ${className}`}>
      <div className="min-w-0 flex-1">
        {label && <div className="text-[9px] font-extrabold uppercase tracking-[0.2em] text-zinc-500 mb-0.5">{label}</div>}
        <div className="mono text-[11.5px] md:text-xs text-zinc-200 break-all leading-snug select-all">{value}</div>
      </div>
      <button onClick={copy} className="shrink-0 w-8 h-8 rounded-lg flex items-center justify-center bg-white/5 text-zinc-400 hover:text-white hover:bg-primary/20 cursor-pointer" aria-label="Copy">
        {done ? <Check size={14} className="text-emerald-400" /> : <Copy size={14} />}
      </button>
    </div>
  );
};

export const LiveDot: React.FC<{ state: 'online' | 'offline' | 'connecting' }> = ({ state }) => (
  <span className={`live-dot ${state === 'offline' ? 'off' : state === 'connecting' ? 'wait' : ''}`} />
);

/** The signature segmented LUMA / XRPL switch. */
export const NetworkToggle: React.FC<{ compact?: boolean }> = ({ compact }) => {
  const { network, setNetwork } = useNetwork();
  const items: { id: NetworkId; label: string }[] = [
    { id: 'XRPL', label: 'XRPL' },
    { id: 'LUMA', label: 'LUMA' },
  ];
  return (
    <div data-keep-chain className="net-toggle" data-on={network} role="group" aria-label="Network">
      <span className="thumb" />
      {items.map(i => (
        <button key={i.id} aria-pressed={network === i.id} onClick={() => setNetwork(i.id)} style={compact ? { padding: '0.4rem 0.8rem' } : undefined}>
          {i.label}
        </button>
      ))}
    </div>
  );
};

/** Brand mark: the animated 3D heart, coloured by the active theme / network. */
export const BrandMark: React.FC<{ size?: number; className?: string; network?: NetworkId }> = ({ size = 40, className = '' }) => (
  <Heart3D size={size} className={className} />
);

/** Shown above XRPL-only modules while the app is in LUMA mode. */
export const NetworkNotice: React.FC<{ module: string }> = ({ module }) => {
  const { cfg, isLuma, setNetwork } = useNetwork();
  if (!isLuma) return null;
  return (
    <div className="mb-8 surface hairline p-5 md:p-6 flex flex-col md:flex-row md:items-center gap-4 rise">
      <div className="w-11 h-11 shrink-0 rounded-2xl bg-primary/15 border border-primary/30 flex items-center justify-center"><BrandMark size={26} /></div>
      <div className="flex-1 min-w-0">
        <div className="text-sm font-extrabold text-white">{module} signs transactions with XRPL wallets</div>
        <p className="text-[13px] text-zinc-400 leading-relaxed mt-0.5">
          LUMA uses its own L-prefixed addresses, so this module still reads and writes the XRP Ledger. For LUMA payments, swaps and bridging, use {cfg.walletLabel}.
        </p>
      </div>
      <div className="flex gap-2.5 shrink-0">
        <a href={cfg.walletUrl} target="_blank" rel="noreferrer" className="btn-primary">Open {cfg.walletLabel}</a>
        <button onClick={() => setNetwork('XRPL')} className="btn-ghost cursor-pointer">Switch to XRPL</button>
      </div>
    </div>
  );
};
