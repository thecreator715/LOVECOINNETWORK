import React from 'react';
import { Network,
  LayoutDashboard, Coins, Heart, Flower2, LockKeyhole, Settings, ChevronLeft, ChevronRight,
  Activity, PawPrint, FileText, Info, Repeat, HeartHandshake, Twitter, MessageSquare, Link as LinkIcon,
  Download, PieChart, Wallet as WalletIcon, Droplets, Binary, Banknote, Gamepad2, Orbit, BookOpen,
} from 'lucide-react';
import { AppView } from '../types';
import { useNetwork } from '../services/network';
import { BrandMark, LiveDot } from './ui';

interface SidebarProps {
  currentView: AppView;
  onNavigate: (view: AppView) => void;
  isCollapsed: boolean;
  onToggle: () => void;
  onDonate?: () => void;
  onQuickTheme?: () => void;
}

type Item = { id: AppView; label: string; icon: React.ComponentType<any>; badge?: string };
export const NAV_GROUPS: { title: string; items: Item[] }[] = [
  {
    title: 'Overview',
    items: [
      { id: AppView.DASHBOARD, label: 'Dashboard', icon: LayoutDashboard },
      { id: AppView.PORTFOLIO, label: 'Portfolio', icon: PieChart },
      { id: AppView.NETWORK, label: 'Network', icon: Network },
      { id: AppView.LUMA_NETWORK, label: 'Luma Network', icon: Orbit, badge: 'NEW' },
    ],
  },
  {
    title: 'Money',
    items: [
      { id: AppView.WALLET, label: 'Wallet', icon: WalletIcon },
      { id: AppView.TRADE_SWAP, label: 'Trade & Swap', icon: Repeat },
      { id: AppView.STAKING, label: 'Coin Rewards', icon: Coins },
      { id: AppView.LOVEDOLLARS, label: 'LoveBonds', icon: Banknote },
      { id: AppView.LOVE_FAUCET, label: 'LOVE Faucet', icon: Droplets },
      { id: AppView.TREASURY, label: 'Treasury', icon: LockKeyhole },
    ],
  },
  {
    title: 'Play & Create',
    items: [
      { id: AppView.LOVE_GAMES, label: 'LOVE Games', icon: Gamepad2 },
      { id: AppView.PETPALS, label: 'PetPals Hub', icon: PawPrint },
      { id: AppView.COLLECTIBLES, label: 'Collectibles', icon: Heart },
      { id: AppView.MEDITATION, label: 'Joy Meditation', icon: Flower2 },
    ],
  },
  {
    title: 'Intelligence',
    items: [
      { id: AppView.LOVEBOT, label: 'LOVEBot Engine', icon: Activity },
      { id: AppView.LOVE_ORACLE, label: 'LOVE Oracle', icon: Binary },
    ],
  },
  {
    title: 'Network',
    items: [
      { id: AppView.ABOUT, label: 'About', icon: Info },
      { id: AppView.WHITEPAPER, label: 'Whitepaper', icon: FileText },
      { id: AppView.DOCS, label: 'Docs', icon: BookOpen, badge: 'NEW' },
      { id: AppView.SETTINGS, label: 'Settings', icon: Settings },
    ],
  },
];

const Sidebar: React.FC<SidebarProps> = ({ currentView, onNavigate, isCollapsed, onToggle, onDonate }) => {
  const { cfg, isLuma, stats } = useNetwork();

  return (
    <aside
      className={`relative h-full flex flex-col z-50 border-r border-white/[0.06] transition-[width] duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] ${isCollapsed ? 'w-[84px]' : 'w-[17.5rem]'}`}
      style={{ background: 'linear-gradient(180deg, rgba(14,14,20,.82), rgba(6,6,10,.92))', backdropFilter: 'blur(24px)' }}
    >
      {/* edge glow */}
      <div className="pointer-events-none absolute inset-y-0 right-0 w-px" style={{ background: 'linear-gradient(180deg, transparent, rgb(var(--primary-rgb) / .5), transparent)' }} />

      <button
        onClick={onToggle}
        aria-label={isCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
        className="absolute -right-3.5 top-20 w-7 h-7 rounded-full bg-[#0c0c12] border border-white/15 text-zinc-300 hover:text-white flex items-center justify-center z-50 cursor-pointer shadow-lg hover:border-primary/60"
      >
        {isCollapsed ? <ChevronRight size={14} /> : <ChevronLeft size={14} />}
      </button>

      {/* Brand */}
      <button onClick={() => onNavigate(AppView.DASHBOARD)} className={`flex items-center gap-3.5 text-left cursor-pointer ${isCollapsed ? 'justify-center px-0 py-6' : 'px-6 py-7'}`}>
        <BrandMark size={isCollapsed ? 48 : 56} />
        {!isCollapsed && (
          <div className="min-w-0">
            <div className="text-[17px] font-black tracking-tight text-white leading-none">LoveCoin</div>
            <div className="text-[10px] font-extrabold uppercase tracking-[0.28em] mt-1.5 red-gradient-text">{isLuma ? 'on LUMA' : 'on XRPL'}</div>
          </div>
        )}
      </button>

      {/* Nav */}
      <nav className="flex-1 overflow-y-auto overflow-x-hidden custom-scrollbar px-3 pb-4">
        {NAV_GROUPS.map(group => (
          <div key={group.title} className="mb-4">
            {!isCollapsed ? (
              <div className="px-3 pb-1.5 pt-1 text-[9.5px] font-extrabold uppercase tracking-[0.26em] text-zinc-600">{group.title}</div>
            ) : (
              <div className="mx-4 mb-2 h-px bg-white/5" />
            )}
            <div className="space-y-0.5">
              {group.items.map(item => {
                const active = currentView === item.id;
                return (
                  <button
                    key={item.id}
                    onClick={() => onNavigate(item.id)}
                    title={isCollapsed ? item.label : undefined}
                    className={`group relative w-full flex items-center rounded-xl transition-all duration-300 cursor-pointer ${isCollapsed ? 'justify-center h-11' : 'gap-3 px-3 h-11'} ${active ? 'text-white' : 'text-zinc-500 hover:text-zinc-100 hover:bg-white/[0.04]'}`}
                    style={active ? { background: 'linear-gradient(90deg, rgb(var(--primary-rgb) / .22), rgb(var(--primary-rgb) / .04))', boxShadow: 'inset 0 0 0 1px rgb(var(--primary-rgb) / .28)' } : undefined}
                  >
                    {active && <span className="absolute -left-3 top-2.5 bottom-2.5 w-1 rounded-r-full" style={{ background: 'var(--primary-gradient)', boxShadow: '0 0 14px var(--primary-glow)' }} />}
                    <item.icon size={18} className={`shrink-0 transition-colors ${active ? 'text-primary' : 'group-hover:text-primary'}`} />
                    {!isCollapsed && <span className="text-[13px] font-semibold tracking-tight truncate">{item.label}</span>}
                    {!isCollapsed && item.badge && (
                      <span className="ml-auto text-[8.5px] font-black tracking-widest px-1.5 py-0.5 rounded-md text-white" style={{ background: 'var(--primary-gradient)' }}>{item.badge}</span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </nav>

      {/* Footer */}
      <div className={`border-t border-white/[0.06] ${isCollapsed ? 'p-3' : 'p-4'} space-y-3`}>
        {!isCollapsed ? (
          <>
            <div className="rounded-2xl p-3.5 border border-white/[0.07] bg-white/[0.025]">
              <div className="flex items-center justify-between mb-1.5">
                <span className="text-[10px] font-extrabold uppercase tracking-[0.2em] text-zinc-500">{cfg.short} ledger</span>
                <LiveDot state={stats.status} />
              </div>
              <div className="text-lg font-extrabold text-white num tracking-tight">{stats.ledgerIndex != null ? `#${stats.ledgerIndex.toLocaleString()}` : stats.status === 'offline' ? 'Offline' : '…'}</div>
            </div>

            <div className="grid grid-cols-4 gap-2">
              {[
                { href: 'https://discord.gg/hP6kGz84kt', icon: MessageSquare, label: 'Discord' },
                { href: 'https://x.com/LoveCoinXRPL', icon: Twitter, label: 'X' },
                { href: cfg.walletUrl, icon: Download, label: cfg.walletLabel },
                { href: 'https://xrpl.services/?issuer=rDpdyF9LtYpwRdHZs8sghaPscE8rH9sgfs&currency=4C4F564500000000000000000000000000000000&limit=998834440.0150657', icon: LinkIcon, label: 'Trustline' },
              ].map(l => (
                <a key={l.label} href={l.href} target="_blank" rel="noreferrer" title={l.label} className="h-10 rounded-xl bg-white/[0.04] border border-white/[0.06] flex items-center justify-center text-zinc-400 hover:text-white hover:border-primary/50 transition-all">
                  <l.icon size={15} />
                </a>
              ))}
            </div>

            <button onClick={onDonate} className="w-full h-11 rounded-xl text-white text-[11px] font-extrabold uppercase tracking-[0.16em] flex items-center justify-center gap-2 cursor-pointer" style={{ background: 'var(--primary-gradient)', boxShadow: '0 10px 28px -10px var(--primary-glow), inset 0 1px 0 rgba(255,255,255,.28)' }}>
              <HeartHandshake size={15} /> Donate to UnionCoin
            </button>
          </>
        ) : (
          <div className="flex flex-col items-center gap-3">
            <LiveDot state={stats.status} />
            <HeartHandshake size={20} className="text-primary cursor-pointer hover:scale-110 transition-transform" onClick={onDonate} />
          </div>
        )}
      </div>
    </aside>
  );
};

export default Sidebar;
