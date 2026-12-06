import React, { useState, useEffect, useCallback, useRef } from 'react';
import Sidebar from './components/Sidebar';
import Dashboard from './components/Dashboard';
import Portfolio from './components/Portfolio';
import JoyAI from './components/JoyAI';
import Staking from './components/Staking';
import NFTs from './components/NFTs';
import Meditation from './components/Meditation';
import Treasury from './components/Treasury';
import Settings from './components/Settings';
import PetPals from './components/PetPals';
import LoveDocs from './components/LoveDocs';
import Whitepaper from './components/Whitepaper';
import About from './components/About';
import TradeSwap from './components/TradeSwap';
import LoveBot from './components/LoveBot';
import Wallet from './components/Wallet';
import LoveFaucet from './components/LoveFaucet';
import LoveOracle from './components/LoveOracle';
import LoveBonds from './components/LoveBonds';
import { LovePrize } from './components/LovePrize';
import { EcosystemFaucetWidget } from './components/EcosystemFaucetWidget';
import { BlackjackLove } from './components/BlackjackLove';
import { PlinkoLove } from './components/PlinkoLove';
import { AstroidLove } from './components/AstroidLove';
import { LoveGames } from './components/LoveGames';
import XrplOnlyGate from './components/XrplOnlyGate';
import ChainText from './components/ChainText';
import NetworkPage from './components/NetworkPage';
import LumaNetwork from './components/LumaNetwork';
import { NAV_GROUPS } from './components/Sidebar';
import { BrandMark, LiveDot, NetworkNotice, NetworkToggle } from './components/ui';
import { useNetwork, hexToRgbTriplet } from './services/network';
import { THEME_TABLE, accentFrom } from './services/themes';
import { AppView } from './types';
import * as xrpl from 'xrpl';
import { executeWithXrplFailover } from './services/xrplClient';
import { Coins, Menu, X, Twitter, MessageSquare, Search } from 'lucide-react';
import { CHAIN } from './services/chain';

const App: React.FC = () => {
  const [currentView, setCurrentView] = useState<AppView>(AppView.DASHBOARD);
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [selectedSwapAsset, setSelectedSwapAsset] = useState<string | null>(null);
  const [deepLinkRedeem, setDeepLinkRedeem] = useState<{
    id: string;
    amount: number;
    serial: string;
    taxon: number;
    sender: string;
  } | null>(null);
  const mainRef = useRef<HTMLElement>(null);

  // Check URL query parameters for cross-device scanned banknotes on startup
  useEffect(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      const id = params.get('id');
      const amountStr = params.get('amount');
      const serial = params.get('serial');
      const taxonStr = params.get('taxon');
      const sender = params.get('sender') || 'guest';
      const view = params.get('view');

      if ((view === 'lovedollars' || id) && amountStr && serial && taxonStr) {
        const amount = parseInt(amountStr);
        const taxon = parseInt(taxonStr);
        setDeepLinkRedeem({ id: id || '', amount, serial, taxon, sender });
        setCurrentView(AppView.LOVEDOLLARS);
      }
    } catch (e) {
      console.warn("Deep linking parser failed on mount:", e);
    }
  }, []);
  
  // Persistence for Theme
  const [currentTheme, setCurrentTheme] = useState(() => {
    return localStorage.getItem('love_theme_v2') || 'Classic Red';
  });

  // Global Love Balance (Shared and Persistent)
  const [loveBalance, setLoveBalance] = useState(() => {
    const saved = localStorage.getItem(CHAIN.balanceKey);
    if (saved) return parseFloat(saved);
    const savedPet = localStorage.getItem('love_pet_v1');
    if (savedPet) return JSON.parse(savedPet).loveBalance || 500;
    return 500;
  });

  const THEMES = THEME_TABLE;

  const syncBalance = useCallback((newVal: number) => {
    const safeVal = Math.max(0, newVal);
    setLoveBalance(safeVal);
    localStorage.setItem(CHAIN.balanceKey, safeVal.toString());
    const savedPet = localStorage.getItem('love_pet_v1');
    if (savedPet) {
      const parsed = JSON.parse(savedPet);
      parsed.loveBalance = safeVal;
      localStorage.setItem('love_pet_v1', JSON.stringify(parsed));
    }
  }, []);

  const { cfg, isLuma, stats } = useNetwork();

  useEffect(() => {
    const base = THEMES[currentTheme] || THEMES['Classic Red'];
    const theme = isLuma ? cfg.theme : { ...base, accent: accentFrom(base.color) };
    const root = document.documentElement;
    root.style.setProperty('--primary-gradient', theme.gradient);
    root.style.setProperty('--primary-color', theme.color);
    root.style.setProperty('--primary-rgb', hexToRgbTriplet(theme.color));
    root.style.setProperty('--accent-color', theme.accent);
    root.style.setProperty('--accent-rgb', hexToRgbTriplet(theme.accent));
    root.style.setProperty('--primary-glow', theme.glow);
    root.style.setProperty('--primary-border', theme.border);
    root.style.setProperty('--surface-color', theme.surface);
    localStorage.setItem('love_theme_v2', currentTheme);
  }, [currentTheme, isLuma, cfg]);

  useEffect(() => {
    const fetchWalletLoveBalance = async () => {
      if (typeof document !== 'undefined' && document.hidden) return;
      const seed = localStorage.getItem('xrpl_wallet_seed');
      if (!seed) return;
      try {
        const w = xrpl.Wallet.fromSeed(seed);
        await executeWithXrplFailover(async (client) => {
          const linesRes = await client.request({
            command: 'account_lines',
            account: w.address,
          });
          const matchedLine = linesRes.result.lines.find(
            (l: any) => l.account === CHAIN.loveIssuer && (l.currency === 'LOVE' || l.currency === '4C4F564500000000000000000000000000000000')
          );
          if (matchedLine) {
            syncBalance(parseFloat(matchedLine.balance));
          } else {
            syncBalance(0);
          }
        });
      } catch (e) {
        console.warn("Error background-fetching authentic LOVE balance:", e);
      }
    };

    fetchWalletLoveBalance();
    const interval = setInterval(fetchWalletLoveBalance, 30000);
    return () => clearInterval(interval);
  }, [syncBalance]);

  const handleDonate = (amount: number) => {
    if (loveBalance >= amount) {
      syncBalance(loveBalance - amount);
      window.open('https://union-coin.com', '_blank');
      alert(`Donation of ${amount} $LOVE to Union-Coin.com successful.`);
    } else {
      alert("Insufficient $LOVE balance.");
    }
  };

  const cycleTheme = () => {
    const themeNames = Object.keys(THEMES);
    const currentIndex = themeNames.indexOf(currentTheme);
    const nextIndex = (currentIndex + 1) % themeNames.length;
    setCurrentTheme(themeNames[nextIndex]);
  };

  const handleNavigate = (view: AppView) => {
    setCurrentView(view);
    setIsMobileMenuOpen(false);
  };

  useEffect(() => {
    if (mainRef.current) {
      mainRef.current.scrollTop = 0;
    }
  }, [currentView]);

  // No more global button click scroll-to-top handler, keeping scroll position fixed upon click as requested.

  const MODULE_NAMES: Partial<Record<AppView, string>> = {
    [AppView.STAKING]: 'Coin Rewards',
    [AppView.WALLET]: 'The wallet',
    [AppView.TRADE_SWAP]: 'Trade & Swap',
    [AppView.LOVEDOLLARS]: 'LoveBonds',
    [AppView.LOVE_FAUCET]: 'The faucet',
    [AppView.PETPALS]: 'PetPals',
    [AppView.LOVE_GAMES]: 'LOVE Games',
    [AppView.LOVEPRIZE]: 'LOVE Games',
    [AppView.BLACKJACK_LOVE]: 'LOVE Games',
    [AppView.PLINKO_LOVE]: 'LOVE Games',
    [AppView.ASTROID_LOVE]: 'LOVE Games',
  };

  const renderView = () => {
    const name = MODULE_NAMES[currentView];
    const inner = renderViewInner();
    if (!name || !inner) return inner;
    return inner;
  };

  const renderViewInner = () => {
    switch (currentView) {
      case AppView.DASHBOARD: return <Dashboard onNavigate={handleNavigate} onUpdateBalance={syncBalance} onSwap={(sym) => { setSelectedSwapAsset(sym); handleNavigate(AppView.TRADE_SWAP); }} />;
      case AppView.PORTFOLIO: return <Portfolio onNavigate={handleNavigate} />;
      case AppView.NETWORK: return <NetworkPage />;
      case AppView.LUMA_NETWORK: return <LumaNetwork onNavigate={handleNavigate} />;
      case AppView.STAKING: return <Staking externalBalance={loveBalance} onUpdateBalance={syncBalance} />;
      case AppView.COLLECTIBLES: return <NFTs />;
      case AppView.MEDITATION: return <Meditation />;
      case AppView.TREASURY: return <Treasury />;
      case AppView.SETTINGS: return <Settings onThemeChange={setCurrentTheme} currentTheme={currentTheme} themes={Object.keys(THEMES)} />;
      case AppView.PETPALS:
        return (
          <PetPals
            onNavigateToSwap={(symbol) => {
              setSelectedSwapAsset(symbol);
              handleNavigate(AppView.TRADE_SWAP);
            }}
          />
        );
      case AppView.WHITEPAPER: return <Whitepaper />;
      case AppView.DOCS: return <LoveDocs />;
      case AppView.ABOUT: return <About onNavigate={handleNavigate} />;
      case AppView.TRADE_SWAP:
        return (
          <TradeSwap
            onTerminalOpen={() => setIsSidebarCollapsed(true)}
            initialAsset={selectedSwapAsset}
            onClearInitialAsset={() => setSelectedSwapAsset(null)}
            onNavigate={handleNavigate}
          />
        );
      case AppView.WALLET: return <Wallet />;
      case AppView.LOVEDOLLARS:
        return (
          <>
            <LoveBonds
              globalBalance={loveBalance}
              onUpdateGlobalBalance={syncBalance}
              deepLinkParams={deepLinkRedeem}
              onClearDeepLinkParams={() => setDeepLinkRedeem(null)}
            />
          </>
        );
      case AppView.LOVE_FAUCET: return <LoveFaucet onUpdateBalance={syncBalance} />;
      case AppView.LOVEPRIZE: return <LoveGames defaultTab="scratchers" onUpdateBalance={syncBalance} currentTheme={currentTheme} />;
      case AppView.LOVE_GAMES:
      case AppView.BLACKJACK_LOVE:
      case AppView.PLINKO_LOVE:
      case AppView.ASTROID_LOVE: {
        let initialTab: 'heartbeat' | 'blackjack' | 'plinko' | 'astroid' = 'heartbeat';
        if (currentView === AppView.BLACKJACK_LOVE) initialTab = 'blackjack';
        if (currentView === AppView.PLINKO_LOVE) initialTab = 'plinko';
        if (currentView === AppView.ASTROID_LOVE) initialTab = 'astroid';
        return <LoveGames defaultTab={initialTab} onUpdateBalance={syncBalance} currentTheme={currentTheme} />;
      }
      case AppView.LOVEBOT: return null;
      case AppView.LOVE_ORACLE: return null;
      default: return <Dashboard onNavigate={handleNavigate} />;
    }
  };

  const pageTitle = (() => {
    for (const g of NAV_GROUPS) for (const it of g.items) if (it.id === currentView) return { group: g.title, label: it.label };
    return { group: 'Overview', label: 'Dashboard' };
  })();

  return (
    <div className="relative flex h-dvh w-screen overflow-hidden font-sans flex-col md:flex-row" style={{ height: '100dvh' }}>
      <ChainText />
      <div className="app-backdrop" />
      <div className="app-grain" />

      {/* Mobile top bar */}
      <div
        className="md:hidden relative flex shrink-0 items-center justify-between z-[60] border-b border-white/[0.06]"
        style={{ background: 'rgba(6,6,10,.82)', backdropFilter: 'blur(20px)', paddingTop: 'calc(env(safe-area-inset-top, 12px) + 10px)', paddingBottom: '10px', paddingLeft: '14px', paddingRight: '10px' }}
      >
        <button onClick={() => handleNavigate(AppView.DASHBOARD)} className="flex items-center gap-2.5 cursor-pointer">
          <BrandMark size={30} />
          <span className="text-[15px] font-black tracking-tight text-white">LoveCoin</span>
        </button>
        <div className="flex items-center gap-2.5">
          <NetworkToggle compact />
          <button onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)} className="w-10 h-10 rounded-xl bg-white/5 border border-white/10 flex items-center justify-center text-white cursor-pointer" aria-label="Menu">
            {isMobileMenuOpen ? <X size={20} className="text-primary" /> : <Menu size={20} />}
          </button>
        </div>
      </div>

      {/* Mobile navigation */}
      {isMobileMenuOpen && (
        <div className="md:hidden fixed inset-0 z-[55] overflow-y-auto" style={{ background: 'rgba(4,4,6,.96)', backdropFilter: 'blur(24px)' }}>
          <div className="pt-[calc(env(safe-area-inset-top,12px)+84px)] px-5 pb-16">
            {NAV_GROUPS.map(group => (
              <div key={group.title} className="mb-6">
                <div className="px-2 pb-2 text-[10px] font-extrabold uppercase tracking-[0.26em] text-zinc-600">{group.title}</div>
                <div className="grid grid-cols-2 gap-2.5">
                  {group.items.map(item => (
                    <button
                      key={item.id}
                      onClick={() => handleNavigate(item.id)}
                      className={`flex items-center gap-3 px-4 h-14 rounded-2xl border text-left cursor-pointer ${currentView === item.id ? 'text-white border-primary/40' : 'text-zinc-400 border-white/[0.07] bg-white/[0.03]'}`}
                      style={currentView === item.id ? { background: 'linear-gradient(120deg, rgb(var(--primary-rgb)/.25), rgb(var(--primary-rgb)/.06))' } : undefined}
                    >
                      <item.icon size={18} className={currentView === item.id ? 'text-primary' : ''} />
                      <span className="text-[13px] font-semibold leading-tight">{item.label}</span>
                    </button>
                  ))}
                </div>
              </div>
            ))}
            <button onClick={() => handleDonate(100)} className="w-full h-14 rounded-2xl btn-primary">Donate to UnionCoin</button>
            <div className="flex gap-3 justify-center pt-6">
              <a href="https://x.com/LoveCoinXRPL" target="_blank" rel="noreferrer" className="p-4 surface text-zinc-300"><Twitter size={20} /></a>
              <a href="https://discord.gg/hP6kGz84kt" target="_blank" rel="noreferrer" className="p-4 surface text-zinc-300"><MessageSquare size={20} /></a>
            </div>
          </div>
        </div>
      )}

      {/* Sidebar (desktop) */}
      <div className="hidden md:flex relative h-full z-30">
        <Sidebar
          currentView={currentView}
          onNavigate={handleNavigate}
          isCollapsed={isSidebarCollapsed}
          onToggle={() => setIsSidebarCollapsed(!isSidebarCollapsed)}
          onDonate={() => handleDonate(100)}
          onQuickTheme={cycleTheme}
        />
      </div>

      <main ref={mainRef} className="relative z-10 flex-1 overflow-y-auto overflow-x-hidden custom-scrollbar">
        {/* Desktop top bar */}
        <div className="hidden md:flex sticky top-0 z-40 items-center justify-between gap-6 px-10 h-[68px] border-b border-white/[0.05]" style={{ background: 'linear-gradient(180deg, rgba(4,4,6,.85), rgba(4,4,6,.55))', backdropFilter: 'blur(18px) saturate(140%)' }}>
          <div className="flex items-center gap-3 min-w-0">
            <span className="text-[11px] font-extrabold uppercase tracking-[0.24em] text-zinc-600">{pageTitle.group}</span>
            <span className="text-zinc-700">/</span>
            <span className="text-sm font-bold text-white truncate">{pageTitle.label}</span>
          </div>
          <div className="flex items-center gap-4">
            <button onClick={() => handleNavigate(AppView.LUMA_NETWORK)} className="hidden lg:flex items-center gap-2.5 h-10 px-4 rounded-full bg-white/[0.04] border border-white/[0.08] hover:border-primary/40 cursor-pointer" title={stats.endpoint}>
              <LiveDot state={stats.status} />
              <span className="text-[11px] font-extrabold tracking-[0.14em] text-zinc-300 uppercase">{cfg.short}</span>
              <span className="text-[12px] font-bold text-white num">{stats.ledgerIndex != null ? `#${stats.ledgerIndex.toLocaleString()}` : stats.status === 'offline' ? 'offline' : 'syncing'}</span>
            </button>
            <NetworkToggle />
            <div className="flex items-center gap-2 h-10 px-4 rounded-full bg-primary/10 border border-primary/25">
              <Coins size={14} className="text-primary" />
              <span className="text-xs font-extrabold text-white num">{Math.floor(loveBalance).toLocaleString()}</span>
              <span className="text-[10px] font-bold text-zinc-400 tracking-widest">LOVE</span>
            </div>
            {!isLuma && <EcosystemFaucetWidget loveBalance={loveBalance} onUpdateBalance={syncBalance} onNavigate={handleNavigate} />}
          </div>
        </div>

        <div className="max-w-none w-full px-3 sm:px-5 md:px-8 xl:px-10 py-4 md:py-8 relative w-full">
          <div className={`${currentView === AppView.LOVEBOT ? 'block' : 'hidden'} w-full`}>
            <LoveBot />
          </div>
          <div className={`${currentView === AppView.LOVE_ORACLE ? 'block' : 'hidden'} w-full`}>
            <LoveOracle />
          </div>
          {currentView !== AppView.LOVEBOT && currentView !== AppView.LOVE_ORACLE && (
            <div key={currentView} className="rise">{renderView()}</div>
          )}
        </div>
      </main>
    </div>
  );
};

export default App;