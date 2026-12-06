
import React from 'react';
import { Lock, ChevronRight, Calendar, Clock, PieChart, TrendingUp, ShieldCheck, Activity, Landmark, Coins, Globe, Target, Heart } from 'lucide-react';

import { useNetwork, LUMA_GENESIS_WALLET } from '../services/network';
import { CopyField, PageHeader } from './ui';

const Treasury: React.FC = () => {
  const { isLuma, cfg } = useNetwork();
  const stats = [
    { label: 'Total Supply', value: '1,000,000,000', icon: Coins },
    { label: 'Treasury Lock', value: '250,000,000', icon: Lock },
    { label: 'Charity Reserve', value: '150,000,000', icon: Target },
    { label: 'Current Circulation', value: '600,000,000', icon: Activity },
  ];

  const milestones = [
    { year: '2021', event: 'Initial XRPL Issuance & 250M LOCK-UP', status: 'Completed' },
    { year: '2022', event: 'PetPals Alpha Integration', status: 'Completed' },
    { year: '2023', event: 'Global Shelter Grant Program', status: 'Completed' },
    { year: '2024', event: 'JOY AI Therapy Engine Launch', status: 'Completed' },
    { year: '2025', event: 'Meditation Room Binaural Protocol V5', status: 'Completed' },
    { year: '2026', event: 'Decentralized Charity Oracle', status: 'In Progress' },
    { year: '2031', event: 'Final Treasury Maturity Unlock', status: 'Targeted' },
  ];

  return (
    <div className="space-y-12 max-w-6xl mx-auto pb-20 animate-in fade-in duration-1000">
      <PageHeader
        align="center"
        eyebrow={isLuma ? 'LOVE on LUMA' : 'Reserve transparency'}
        title={<>Treasury <span className="red-gradient-text">reserve</span></>}
        subtitle="Institutional-grade transparency for the LoveCoin Network ecosystem. Reserves are locked to ensure decade-long sustainability."
      />

      {isLuma && (
        <div className="grid md:grid-cols-2 gap-4">
          <CopyField label="LOVE issuer on LUMA" value={cfg.loveIssuer} />
          <CopyField label="LUMA genesis wallet" value={LUMA_GENESIS_WALLET} />
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5">
        {stats.map((stat, idx) => (
          <div key={idx} className="surface surface-hover p-6 relative overflow-hidden group">
            <div className="absolute -right-5 -bottom-5 opacity-[0.07] text-primary group-hover:scale-110 transition-transform"><stat.icon size={110} /></div>
            <div className="w-10 h-10 bg-primary/12 border border-primary/25 rounded-xl flex items-center justify-center text-primary mb-4"><stat.icon size={18} /></div>
            <div className="text-[10px] text-zinc-500 uppercase font-extrabold tracking-[0.2em] mb-1">{stat.label}</div>
            <div className="text-2xl font-extrabold tracking-tight text-white num">{stat.value}</div>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        {/* Deep Lock Breakdown */}
        <div className="lg:col-span-2 space-y-8">
          <div className="surface p-8 md:p-10 relative overflow-hidden">
            <div className="flex items-center gap-4 mb-10">
              <Landmark className="text-primary" size={32} />
              <h3 className="text-2xl font-extrabold tracking-tight">Vault <span className="text-zinc-500">architecture</span></h3>
            </div>
            
            <div className="grid grid-cols-1 md:grid-cols-2 gap-10">
              <div className="space-y-8">
                {[
                  { icon: Calendar, label: 'Creation Epoch', value: 'Sep 12, 2021' },
                  { icon: Clock, label: 'Maturity Duration', value: '3,652 Days' },
                  { icon: ShieldCheck, label: 'Ledger Escrow ID', value: 'XRPL-LCN-9128' },
                  { icon: Globe, label: 'Governance Model', value: 'Quadratic Voting' },
                ].map((item, idx) => (
                  <div key={idx} className="flex items-center gap-6">
                    <div className="w-10 h-10 rounded-xl bg-zinc-950 flex items-center justify-center flex-shrink-0 border border-white/5">
                      <item.icon size={18} className="text-primary" />
                    </div>
                    <div>
                      <div className="text-zinc-600 text-[9px] font-black uppercase tracking-widest">{item.label}</div>
                      <div className="text-zinc-200 text-sm font-bold tracking-wide uppercase">{item.value}</div>
                    </div>
                  </div>
                ))}
              </div>

              <div className="p-8 bg-black/40 rounded-3xl border border-white/5 space-y-6">
                <h4 className="text-xs font-black text-zinc-600 uppercase tracking-[0.3em]">Usage Rights</h4>
                <ul className="space-y-4">
                  {[
                    { label: 'Development', value: '25%' },
                    { label: 'Charity Matching', value: '30%' },
                    { label: 'Liquidity Pools', value: '20%' },
                    { label: 'Ecosystem Grants', value: '25%' },
                  ].map((u, i) => (
                    <li key={i} className="flex items-center justify-between">
                      <span className="text-xs text-zinc-400 font-bold uppercase">{u.label}</span>
                      <span className="text-xs text-primary font-black">{u.value}</span>
                    </li>
                  ))}
                </ul>
                <div className="pt-6 border-t border-white/5">
                  <p className="text-[10px] text-zinc-700 leading-relaxed italic">
                    *Treasury funds are strictly controlled by multi-signature wallets requiring authorization from the Foundation and Community Council.
                  </p>
                </div>
              </div>
            </div>
          </div>

          <div className="surface p-8 md:p-10">
            <h3 className="text-2xl font-black uppercase tracking-tight mb-8">Strategic <span className="text-primary">Allocations</span></h3>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-6">
              {[
                { label: 'Community Reward', val: '15%', icon: Activity },
                { label: 'Dev Operations', val: '10%', icon: ShieldCheck },
                { label: 'Charity Pool', val: '50%', icon: Heart },
                { label: 'Marketing/PR', val: '25%', icon: TrendingUp },
              ].map((alloc, idx) => (
                <div key={idx} className="text-center space-y-2">
                  <div className="mx-auto w-12 h-12 bg-zinc-900 rounded-full flex items-center justify-center text-zinc-600">
                    <alloc.icon size={20} />
                  </div>
                  <div className="text-xl font-black text-white">{alloc.val}</div>
                  <div className="text-[8px] text-zinc-600 uppercase font-black tracking-widest">{alloc.label}</div>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Milestone Timeline Sidebar */}
        <div className="space-y-8">
          <div className="surface hairline p-8 h-full">
            <h3 className="text-xl font-black uppercase tracking-tight mb-8 flex items-center gap-3">
              <TrendingUp className="text-primary" size={20} /> Network Roadmap
            </h3>
            <div className="space-y-8 relative">
              <div className="absolute left-4 top-2 bottom-2 w-px bg-zinc-900"></div>
              {milestones.map((m, idx) => (
                <div key={idx} className="relative pl-10 group">
                  <div className={`absolute left-0 top-1.5 w-8 h-8 rounded-full border-2 flex items-center justify-center z-10 transition-all ${
                    m.status === 'Completed' ? 'bg-primary border-primary text-white shadow-[0_0_10px_#ef4444]' : 
                    m.status === 'In Progress' ? 'bg-zinc-900 border-primary text-primary animate-pulse' :
                    'bg-black border-zinc-800 text-zinc-700'
                  }`}>
                    {m.status === 'Completed' ? <ChevronRight size={14} /> : <div className="w-1.5 h-1.5 bg-zinc-800 rounded-full"></div>}
                  </div>
                  <div className="space-y-1">
                    <div className={`text-[10px] font-black uppercase tracking-widest ${m.status === 'In Progress' ? 'text-primary' : 'text-zinc-600'}`}>
                      {m.year} — {m.status}
                    </div>
                    <div className={`text-xs font-bold leading-tight group-hover:text-primary transition-colors uppercase ${m.status === 'In Progress' ? 'text-zinc-200' : 'text-zinc-400'}`}>
                      {m.event}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default Treasury;
