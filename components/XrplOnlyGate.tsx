import React from 'react';
import { Lock } from 'lucide-react';
import { AppView } from '../types';
import { useNetwork } from '../services/network';

/** Shows a page normally on XRPL; on LUMA it is blurred out behind a pop-up. */
const XrplOnlyGate: React.FC<{ name: string; onNavigate: (v: AppView) => void; children: React.ReactNode }> = ({ name, onNavigate, children }) => {
  const { isLuma, setNetwork } = useNetwork();
  if (!isLuma) return <>{children}</>;
  return (
    <div className="relative">
      <div aria-hidden className="pointer-events-none select-none blur-md opacity-50 space-y-5 max-w-5xl mx-auto" data-keep-chain>
        <div className="h-10 w-72 rounded-xl bg-white/10" /><div className="h-4 w-96 max-w-full rounded bg-white/5" />
        <div className="grid sm:grid-cols-3 gap-4">{[0, 1, 2].map(i => <div key={i} className="h-28 rounded-3xl bg-white/[0.06] border border-white/10" />)}</div>
        <div className="h-64 rounded-3xl bg-white/[0.05] border border-white/10" /><div className="h-40 rounded-3xl bg-white/[0.04] border border-white/10" />
      </div>
      <div className="absolute inset-0 flex items-start justify-center pt-24 px-4" role="dialog" aria-modal="true">
        <div data-keep-chain className="max-w-md w-full surface hairline p-7 text-center shadow-2xl" style={{ background: 'rgba(8,6,14,.92)' }}>
          <div className="mx-auto w-12 h-12 rounded-2xl bg-primary/15 border border-primary/30 flex items-center justify-center mb-4"><Lock size={20} className="text-primary" /></div>
          <h3 className="text-xl font-extrabold text-white">{name} is XRPL only</h3>
          <p className="mt-2 text-sm text-zinc-400 leading-relaxed">{name} runs on the XRP Ledger, not on LUMA. Switch to XRPL to use it, or head back to a page that works with LOVE on LUMA.</p>
          <div className="mt-6 flex flex-col sm:flex-row gap-3 justify-center">
            <button onClick={() => setNetwork('XRPL')} className="btn-primary cursor-pointer">Switch to XRPL</button>
            <button onClick={() => onNavigate(AppView.DASHBOARD)} className="btn-ghost cursor-pointer">Back to Dashboard</button>
          </div>
        </div>
      </div>
    </div>
  );
};
export default XrplOnlyGate;
