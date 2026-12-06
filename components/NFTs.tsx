import React from 'react';
import { Hash, ExternalLink, Layers, Users, Tag } from 'lucide-react';
import { NETWORKS, useNetwork } from '../services/network';
import { PageHeader } from './ui';

const NFTs: React.FC = () => {
  const { isLuma, cfg } = useNetwork();
  const collections = [
    { name: 'LoveCoinNetwork', items: '1,000', owners: '850+', floor: '100 XRP', desc: 'Exclusive membership tokens granting special access and privileges' },
    { name: 'Love Birds V1', items: '888', owners: '500+', floor: '250 XRP', desc: 'First edition of the iconic Love Birds collection' },
    { name: 'Heart of Hearts V1', items: '500', owners: '300+', floor: '150 XRP', desc: 'Unique heart-themed digital art collection' },
  ];

  return (
    <div className="space-y-12 pb-20">
      <PageHeader
        eyebrow={<><Hash size={12} /> NFT collections</>}
        title={<>Exclusive <span className="red-gradient-text">digital collectibles</span></>}
        subtitle="Unique collections issued on the XRP Ledger."
      />

      {isLuma && (
        <div className="surface hairline p-5 text-[13px] text-zinc-300 leading-relaxed">
          These collections are issued on the {NETWORKS.XRPL.name}, so floor prices are in XRP. LUMA-side NFT minting and trading happens in <a className="text-primary font-bold underline-offset-4 hover:underline" href={cfg.walletUrl} target="_blank" rel="noreferrer">{cfg.walletLabel}</a>.
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {collections.map((col, idx) => (
          <div key={idx} className="surface surface-hover overflow-hidden group">
            <div className="h-60 relative flex items-center justify-center overflow-hidden" style={{ background: 'radial-gradient(circle at 30% 20%, rgb(var(--primary-rgb) / .35), transparent 60%), radial-gradient(circle at 80% 90%, rgb(var(--accent-rgb) / .25), transparent 55%), #0a0a10' }}>
              <svg viewBox="0 0 24 24" className="w-28 h-28 group-hover:scale-110 transition-transform duration-700" style={{ filter: 'drop-shadow(0 0 24px var(--primary-glow))' }}>
                <defs><linearGradient id={`nft-${idx}`} x1="0" y1="0" x2="1" y2="1"><stop offset="0" style={{ stopColor: 'var(--primary-color)' }} /><stop offset="1" style={{ stopColor: 'var(--accent-color)' }} /></linearGradient></defs>
                <path fill={`url(#nft-${idx})`} d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z" />
              </svg>
              <div className="absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-[#0a0a10] to-transparent" />
            </div>
            <div className="p-6">
              <div className="flex justify-between items-center mb-2">
                <h3 className="text-lg font-extrabold text-white tracking-tight">{col.name}</h3>
                <ExternalLink size={15} className="text-zinc-600 group-hover:text-primary transition-colors" />
              </div>
              <p className="text-zinc-500 text-[13px] mb-5 leading-relaxed">{col.desc}</p>
              <div className="grid grid-cols-3 gap-2 pt-4 border-t border-white/5">
                {[{ i: Layers, k: 'Items', v: col.items }, { i: Users, k: 'Owners', v: col.owners }, { i: Tag, k: 'Floor', v: col.floor }].map(x => (
                  <div key={x.k}>
                    <div className="flex items-center gap-1 text-[9.5px] text-zinc-500 uppercase tracking-[0.16em] font-extrabold mb-1"><x.i size={11} />{x.k}</div>
                    <div className="text-white font-extrabold num text-sm">{x.v}</div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        ))}
      </div>

      <div className="flex justify-center">
        <button className="btn-primary h-12 px-8 cursor-pointer"><Hash size={16} /> View all collections</button>
      </div>
    </div>
  );
};

export default NFTs;
