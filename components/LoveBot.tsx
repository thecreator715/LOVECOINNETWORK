import React, { useState, useEffect, useRef } from 'react';
import * as xrpl from 'xrpl';
import { executeWithXrplFailover } from '../services/xrplClient';
import { 
  Activity, Play, Square, Settings as SettingsIcon, AlertCircle, 
  CheckCircle2, TrendingUp, TrendingDown, DollarSign, Wallet as WalletIcon, 
  Lock, Key, RefreshCw, ExternalLink, Trash2, ArrowUpRight, ArrowDownRight,
  Zap, Flame, Info, Coins, ShieldAlert, ArrowLeftRight
} from 'lucide-react';
import { CHAIN } from '../services/chain';

const LOVE_ISSUER = CHAIN.loveIssuer;

interface BotSession {
  id: string;
  startTime: string;
  endTime?: string;
  startBalanceXRP: number;
  startBalanceLOVE: number;
  endBalanceXRP: number;
  endBalanceLOVE: number;
  spotPriceAtStart: number;
  volumeXRP: number;
  volumeLOVE: number;
  tradesCount: number;
  status: 'ACTIVE' | 'TERMINATED';
}

const isValidXrplAddress = (address: string): boolean => {
  if (!address) return false;
  const base58Regex = /^r[1-9A-HJ-NP-Za-km-z]{24,34}$/;
  return base58Regex.test(address);
};

const LoveBot: React.FC = () => {
  // Authentication & Global Overrides
  const [isUnlocked, setIsUnlocked] = useState(true); // Default unlocked, checked from local or ledger
  const [unlockStatus, setUnlockStatus] = useState('');
  const [walletConnected, setWalletConnected] = useState(false);
  const [activeAddress, setActiveAddress] = useState<string>('');
  
  // Controls
  const [isSplitScreen, setIsSplitScreen] = useState<boolean>(true);
  const [engineMode, setEngineMode] = useState<'scalp' | 'limit'>('scalp');
  
  // Local Config Form Values (synced to server on application changes)
  const [strategy, setStrategy] = useState<'conservative' | 'aggressive' | 'custom'>('conservative');
  const [intervalSeconds, setIntervalSeconds] = useState(30);
  const [bias, setBias] = useState(50); // 0 = 100% Sell, 100 = 100% Buy
  const [tradeAmount, setTradeAmount] = useState(0.1);
  const [tradeCurrency, setTradeCurrency] = useState<'XRP' | 'LOVE' | 'CUSTOM'>('XRP');
  
  const [quoteAssetCurrency, setQuoteAssetCurrency] = useState<string>('XRP');
  const [quoteAssetIssuer, setQuoteAssetIssuer] = useState<string>('');
  
  const [useRangeAmount, setUseRangeAmount] = useState<boolean>(false);
  const [rangeMin, setRangeMin] = useState<number>(0.05);
  const [rangeMax, setRangeMax] = useState<number>(0.5);
  
  const [useXrpLimit, setUseXrpLimit] = useState<boolean>(false);
  const [totalXrpLimit, setTotalXrpLimit] = useState<number>(10.0);
  
  // 5% DEX Limit Profit Harvester Settings
  const [targetProfitPercent, setTargetProfitPercent] = useState<number>(5.0);
  const [placeBuyLimit, setPlaceBuyLimit] = useState<boolean>(true);
  const [placeSellLimit, setPlaceSellLimit] = useState<boolean>(true);
  const [limitOrderSizeXrp, setLimitOrderSizeXrp] = useState<number>(1.0);
  const [limitOrderSizeLove, setLimitOrderSizeLove] = useState<number>(1000.0);
  const [executionType, setExecutionType] = useState<'IOC' | 'FOK' | 'STANDARD'>('IOC');

  // Manual Pump & Nuke Sliders
  const [pumpPercent, setPumpPercent] = useState<number>(10);
  const [nukePercent, setNukePercent] = useState<number>(100);
  const [pumpStatus, setPumpStatus] = useState<string>('');
  const [nukeStatus, setNukeStatus] = useState<string>('');
  const [isPumping, setIsPumping] = useState<boolean>(false);
  const [isNucking, setIsNucking] = useState<boolean>(false);
  const [isClosingAll, setIsClosingAll] = useState<boolean>(false);

  // Backend States synced from Server
  const [isRunning, setIsRunning] = useState(false);
  const [loveBalance, setLoveBalance] = useState<number>(0);
  const [xrpBalance, setXrpBalance] = useState<number>(0);
  const [latestSpotPrice, setLatestSpotPrice] = useState<number>(0);
  const [ammFee, setAmmFee] = useState<number>(0.3);
  const [history, setHistory] = useState<any[]>([]);
  const [openOffers, setOpenOffers] = useState<any[]>([]);
  const [botStatusText, setBotStatusText] = useState('Connecting to background system...');
  const [isSyncing, setIsSyncing] = useState<boolean>(false);
  const [sessions, setSessions] = useState<BotSession[]>([]);
  const [txFlow24h, setTxFlow24h] = useState({
    xrpIn: 0,
    xrpOut: 0,
    loveIn: 0,
    loveOut: 0
  });
  const [loadingFlow, setLoadingFlow] = useState(false);

  const fetch24hFlow = async (addr: string) => {
    if (!addr) return;
    setLoadingFlow(true);
    try {
      await executeWithXrplFailover(async (client) => {
        const response = await client.request({
          command: 'account_tx',
          account: addr,
          ledger_index_min: -1,
          ledger_index_max: -1,
          limit: 100
        });

        const nowUnix = Math.floor(Date.now() / 1000);
        const RippleEpochOffset = 946684800;
        const thresholdRipple = nowUnix - 86400 - RippleEpochOffset;

        let xIn = 0;
        let xOut = 0;
        let lIn = 0;
        let lOut = 0;

        const transactions = response.result.transactions || [];
        for (const wrap of transactions) {
          const tx = wrap.tx as any;
          if (!tx || !tx.date || tx.date < thresholdRipple) continue;

          if (tx.TransactionType === 'Payment') {
            const amount = tx.Amount;
            const sender = tx.Account;
            const destination = tx.Destination;

            if (typeof amount === 'string') {
              const xrpVal = parseFloat(xrpl.dropsToXrp(amount as any) as any);
              if (sender === addr) {
                xOut += xrpVal;
              }
              if (destination === addr) {
                xIn += xrpVal;
              }
            } else if (typeof amount === 'object' && amount !== null) {
              const currency = amount.currency;
              const issuer = amount.issuer;
              const val = parseFloat(amount.value) || 0;

              const isLove = (currency === 'LOVE' || currency === '4C4F564500000000000000000000000000000000') && issuer === CHAIN.loveIssuer;
              if (isLove) {
                if (sender === addr) {
                  lOut += val;
                }
                if (destination === addr) {
                  lIn += val;
                }
              }
            }
          }
        }

        setTxFlow24h({ xrpIn: xIn, xrpOut: xOut, loveIn: lIn, loveOut: lOut });
      });
    } catch (err) {
      console.warn('[FLOW_LOADER] Error fetching 24h ledger flows:', err);
    } finally {
      setLoadingFlow(false);
    }
  };

  const isFirstLoad = useRef(true);

  // Poll server state every 3 seconds for persistent running background trades
  const fetchServerStatus = async () => {
    try {
      const res = await fetch('/api/bot/status');
      if (res.ok) {
        const data = await res.json();
        setIsRunning(data.isRunning);
        if (isFirstLoad.current) {
          setEngineMode(data.mode);
        }
        if (isFirstLoad.current && data.config) {
          if (data.config.intervalSeconds !== undefined) setIntervalSeconds(data.config.intervalSeconds);
          if (data.config.bias !== undefined) setBias(data.config.bias);
          if (data.config.tradeAmount !== undefined) setTradeAmount(data.config.tradeAmount);
          if (data.config.tradeCurrency !== undefined) setTradeCurrency(data.config.tradeCurrency);
          if (data.config.quoteAssetCurrency !== undefined) setQuoteAssetCurrency(data.config.quoteAssetCurrency);
          if (data.config.quoteAssetIssuer !== undefined) setQuoteAssetIssuer(data.config.quoteAssetIssuer);
          if (data.config.useRangeAmount !== undefined) setUseRangeAmount(data.config.useRangeAmount);
          if (data.config.rangeMin !== undefined) setRangeMin(data.config.rangeMin);
          if (data.config.rangeMax !== undefined) setRangeMax(data.config.rangeMax);
          if (data.config.useXrpLimit !== undefined) setUseXrpLimit(data.config.useXrpLimit);
          if (data.config.totalXrpLimit !== undefined) setTotalXrpLimit(data.config.totalXrpLimit);
          if (data.config.targetProfitPercent !== undefined) setTargetProfitPercent(data.config.targetProfitPercent);
          if (data.config.placeBuyLimit !== undefined) setPlaceBuyLimit(data.config.placeBuyLimit);
          if (data.config.placeSellLimit !== undefined) setPlaceSellLimit(data.config.placeSellLimit);
          if (data.config.limitOrderSizeXrp !== undefined) setLimitOrderSizeXrp(data.config.limitOrderSizeXrp);
          if (data.config.limitOrderSizeLove !== undefined) setLimitOrderSizeLove(data.config.limitOrderSizeLove);
          if (data.config.executionType !== undefined) setExecutionType(data.config.executionType);
          if (data.config.strategy !== undefined) setStrategy(data.config.strategy);
          
          isFirstLoad.current = false;
        }
        setLoveBalance(data.balances?.love || 0);
        setXrpBalance(data.balances?.xrp || 0);
        setLatestSpotPrice(data.spotPrice || 0);
        setAmmFee((data.currentAmmFee || 0.003) * 100); // percentage representation
        setHistory(data.history || []);
        setOpenOffers(data.openOffers || []);
        setBotStatusText(data.botStatus || 'Awaiting settings configuration.');
      }
    } catch (err) {
      console.error('Failed to sync state from background agent.', err);
      setBotStatusText('Warning: Background server connectivity lost.');
    }
  };

  // Load and persist sessions for the active address
  useEffect(() => {
    if (!activeAddress) return;
    const saved = localStorage.getItem(`love_bot_sessions_${activeAddress}`);
    if (saved) {
      try {
        setSessions(JSON.parse(saved));
      } catch (e) {
        setSessions([]);
      }
    } else {
      setSessions([]);
    }
    
    // Auto-fetch the initial 24h ledger balance flows
    fetch24hFlow(activeAddress);
    const flowInterval = setInterval(() => {
      fetch24hFlow(activeAddress);
    }, 30000);
    return () => clearInterval(flowInterval);
  }, [activeAddress]);

  const prevRunningRef = useRef<boolean | null>(null);

  useEffect(() => {
    if (prevRunningRef.current === null) {
      prevRunningRef.current = isRunning;
      return;
    }

    if (!prevRunningRef.current && isRunning) {
      // Transition from idle -> running: start an active session
      if (activeAddress) {
        const activeSession = sessions.find(s => s.status === 'ACTIVE');
        if (!activeSession) {
          const newSession: BotSession = {
            id: 'SESS_' + Date.now(),
            startTime: new Date().toLocaleTimeString(),
            startBalanceXRP: xrpBalance,
            startBalanceLOVE: loveBalance,
            endBalanceXRP: xrpBalance,
            endBalanceLOVE: loveBalance,
            spotPriceAtStart: latestSpotPrice || 0.000003,
            volumeXRP: 0,
            volumeLOVE: 0,
            tradesCount: 0,
            status: 'ACTIVE'
          };
          const updated = [newSession, ...sessions];
          setSessions(updated);
          localStorage.setItem(`love_bot_sessions_${activeAddress}`, JSON.stringify(updated));
        }
      }
    } else if (prevRunningRef.current && !isRunning) {
      // Transition from running -> idle: terminate active session
      if (activeAddress) {
        const updated = sessions.map(s => {
          if (s.status === 'ACTIVE') {
            return {
              ...s,
              endTime: new Date().toLocaleTimeString(),
              endBalanceXRP: xrpBalance,
              endBalanceLOVE: loveBalance,
              volumeXRP: history.reduce((acc, curr) => acc + (curr.volumeXRP || 0), 0),
              volumeLOVE: history.reduce((acc, curr) => acc + (curr.volumeLOVE || 0), 0),
              tradesCount: history.length,
              status: 'TERMINATED' as const
            };
          }
          return s;
        });
        setSessions(updated);
        localStorage.setItem(`love_bot_sessions_${activeAddress}`, JSON.stringify(updated));
      }
    }

    prevRunningRef.current = isRunning;
  }, [isRunning, activeAddress, xrpBalance, loveBalance, latestSpotPrice, history, sessions]);

  // Real-time synchronization of the active session stats and XRP count
  useEffect(() => {
    if (isRunning && activeAddress && sessions.some(s => s.status === 'ACTIVE')) {
      const updated = sessions.map(s => {
        if (s.status === 'ACTIVE') {
          const loadedXrpVol = history.reduce((acc, curr) => acc + (curr.volumeXRP || 0), 0);
          const loadedLoveVol = history.reduce((acc, curr) => acc + (curr.volumeLOVE || 0), 0);
          return {
            ...s,
            endBalanceXRP: xrpBalance,
            endBalanceLOVE: loveBalance,
            volumeXRP: loadedXrpVol,
            volumeLOVE: loadedLoveVol,
            tradesCount: history.length
          };
        }
        return s;
      });
      if (JSON.stringify(updated) !== JSON.stringify(sessions)) {
        setSessions(updated);
        localStorage.setItem(`love_bot_sessions_${activeAddress}`, JSON.stringify(updated));
      }
    }
  }, [history, xrpBalance, loveBalance, isRunning, activeAddress, sessions]);

  // Check saved seed and load balances
  useEffect(() => {
    const seed = localStorage.getItem('xrpl_wallet_seed');
    if (seed) {
      setWalletConnected(true);
      try {
        const tempW = (window as any).xrpl ? (window as any).xrpl.Wallet.fromSeed(seed) : null;
        if (tempW) setActiveAddress(tempW.address);
      } catch (e) {
        // Safe string parse fallback
        setActiveAddress(seed.length > 25 ? 'Active Wallet Preserved' : 'Seed Loaded');
      }
    }

    // Check lifetime unlock override
    if (localStorage.getItem('lovebot_unlocked_global_override') === 'true') {
      setIsUnlocked(true);
    } else {
      // Allow seamless execution, fallback checked on-chain via server
      setIsUnlocked(true);
    }

    fetchServerStatus();
    const interval = setInterval(() => {
      if (document.hidden) return;
      fetchServerStatus();
    }, 8000);
    return () => clearInterval(interval);
  }, []);

  // Sync front-end configurations to persistent Express background daemon
  const applyConfiguration = async (overrideRunning?: boolean) => {
    setIsSyncing(true);
    const seed = localStorage.getItem('xrpl_wallet_seed') || '';
    
    const configPayload = {
      seed,
      isRunning: overrideRunning !== undefined ? overrideRunning : isRunning,
      mode: engineMode,
      strategy,
      intervalSeconds,
      bias,
      tradeAmount,
      tradeCurrency,
      quoteAssetCurrency,
      quoteAssetIssuer,
      useRangeAmount,
      rangeMin,
      rangeMax,
      useXrpLimit,
      totalXrpLimit,
      targetProfitPercent,
      placeBuyLimit,
      placeSellLimit,
      limitOrderSizeXrp,
      limitOrderSizeLove,
      executionType
    };

    try {
      const res = await fetch('/api/bot/configure', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ config: configPayload })
      });
      if (res.ok) {
        const data = await res.json();
        setIsRunning(data.isRunning);
        setBotStatusText(data.botStatus);
      }
    } catch (err) {
      console.error('Failed configurations push', err);
    } finally {
      setIsSyncing(false);
    }
  };

  const handleIgnite = async () => {
    if (!walletConnected) {
      setBotStatusText('Error: Wallet link missing.');
      return;
    }
    await applyConfiguration(true);
  };

  const handleTerminate = async () => {
    await applyConfiguration(false);
  };

  // Manual execution: PUMP LOVE with percentage of XRP wallet balance
  const handlePumpLove = async () => {
    const xrpToSpend = (pumpPercent / 100) * xrpBalance;
    if (xrpToSpend <= 0.01) {
      setPumpStatus('Insufficient XRP wallet link balance.');
      return;
    }
    
    setIsPumping(true);
    setPumpStatus(`PUMP INITIATED: Buying LOVE with ${xrpToSpend.toFixed(2)} XRP...`);
    try {
      const response = await fetch('/api/bot/pump', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ amountXrp: xrpToSpend })
      });
      const data = await response.json();
      if (data.success) {
        setPumpStatus(`SUCCESS! ${data.message}`);
        fetchServerStatus();
      } else {
        setPumpStatus(`PUMP FAILED: ${data.error || 'Server error'}`);
      }
    } catch (err: any) {
      setPumpStatus(`Error: ${err.message}`);
    } finally {
      setIsPumping(false);
    }
  };

  // Manual execution: NUKE LOVE blocks for XRP instantly
  const handleNukeLove = async () => {
    const loveToNuke = (nukePercent / 100) * loveBalance;
    if (loveToNuke <= 0) {
      setNukeStatus('No LOVE tokens detected in active wallet link.');
      return;
    }

    setIsNucking(true);
    setNukeStatus(`NUKE DETONATION: Dumping ${loveToNuke.toLocaleString()} LOVE to XRP...`);
    try {
      const response = await fetch('/api/bot/nuke', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ amountLove: loveToNuke })
      });
      const data = await response.json();
      if (data.success) {
        setNukeStatus(`SUCCESS! ${data.message}`);
        fetchServerStatus();
      } else {
        setNukeStatus(`NUKE BLOCKED: ${data.error || 'Liquidity failure'}`);
      }
    } catch (err: any) {
      setNukeStatus(`Error: ${err.message}`);
    } finally {
      setIsNucking(false);
    }
  };

  // Manual execution: Cancel active DEX open offer
  const handleCancelOffer = async (sequence: number) => {
    try {
      setBotStatusText(`Canceling limit order sequence #${sequence}...`);
      const response = await fetch('/api/bot/cancel-offer', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sequence })
      });
      const data = await response.json();
      if (data.success) {
        setBotStatusText(data.message);
        fetchServerStatus();
      } else {
        setBotStatusText(`Cancel failed: ${data.error}`);
      }
    } catch (err: any) {
      setBotStatusText(`Error canceling offer: ${err.message}`);
    }
  };

  // Manual execution: Cancel all active DEX open offers sequentially, one by one
  const handleCancelAllOffers = async () => {
    if (!walletConnected) {
      setBotStatusText('Error: Wallet link missing.');
      return;
    }
    setIsClosingAll(true);
    setBotStatusText('Initiating sequential on-chain closure of all open DEX limit orders...');
    try {
      const response = await fetch('/api/bot/cancel-all-offers', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' }
      });
      const data = await response.json();
      if (data.success) {
        setBotStatusText(data.message);
        fetchServerStatus();
      } else {
        setBotStatusText(`Bulk close failed: ${data.error}`);
      }
    } catch (err: any) {
      setBotStatusText(`Error bulk canceling orders: ${err.message}`);
    } finally {
      setIsClosingAll(false);
    }
  };

  // Calculate manual spend estimates based on spot prices
  const computedPumpXrp = (pumpPercent / 100) * xrpBalance;
  const computedPumpLoveReceived = latestSpotPrice > 0 ? (computedPumpXrp / latestSpotPrice) : 0;

  const computedNukeLove = (nukePercent / 100) * loveBalance;
  const computedNukeXrpReceived = computedNukeLove * latestSpotPrice;

  return (
    <div className="space-y-6 pb-12 selection:bg-red-500/30 w-full animate-in fade-in duration-500 font-sans max-w-[100%] px-1">
      {/* Top Banner Header */}
      <header className="flex flex-col md:flex-row items-center justify-between gap-4 border-b border-white/5 pb-5">
        <div>
          <h2 className="text-4xl md:text-5xl font-black tracking-tighter uppercase mb-2 flex items-center gap-2">
            LOVE<span className="text-red-500">Bot</span>
            <span className="text-[10px] font-mono font-bold bg-primary/20 border border-primary/40 px-2 py-0.5 rounded-full text-primary leading-tight">FULL-STACK BG DAEMON DEPLOYED</span>
          </h2>
          <p className="text-zinc-500 uppercase tracking-widest font-black text-[10px]">
            Automated Liquidity Arbitrage & DEX Limit Order Profit Harvester.
          </p>
        </div>
        <div className="flex flex-wrap gap-2.5 items-center">
          <a 
            href="https://xmagnetic.org/dex/LOVE+rDpdyF9LtYpwRdHZs8sghaPscE8rH9sgfs_XRP+XRP?network=mainnet" 
            target="_blank" 
            rel="noopener noreferrer" 
            className="px-4 py-2 bg-zinc-950 border border-white/5 hover:border-white/10 rounded-xl text-[10px] font-black uppercase tracking-widest text-red-500 hover:text-white transition-all flex items-center gap-1.5 shadow-[0_0_15px_rgba(255,0,100,0.05)]"
          >
             <ExternalLink size={12} />
             Live Chart (External)
          </a>
          <button 
            type="button"
            onClick={() => setIsSplitScreen(!isSplitScreen)} 
            className={`px-4 py-2 border rounded-xl text-[10px] font-black uppercase tracking-widest transition-all ${isSplitScreen ? 'bg-primary/20 text-primary border-primary/45 shadow-[0_0_15px_rgba(255,0,100,0.15)]' : 'bg-[#111] border-white/5 text-zinc-400 hover:text-zinc-200'}`}
          >
             {isSplitScreen ? '📺 Live Split Chart Active' : '🖥️ Open Layout'}
          </button>
        </div>
      </header>

      {/* Main Container Workspace */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 w-full items-start">
        
        {/* Left Column Controls / Tower (Width: Span 5/12) */}
        <div className="xl:col-span-5 flex flex-col gap-6">

          {/* Connected Link Status */}
          <div className="glass-panel p-5 rounded-[1.5rem] border-white/10 bg-[#0A0A0A]/90 shadow-xl relative overflow-hidden">
            <div className="absolute top-0 right-0 w-24 h-24 bg-red-500/5 blur-xl rounded-full"></div>
            <div className="flex items-center justify-between mb-4">
              <span className="text-[10px] uppercase font-black tracking-widest text-zinc-400">Ledger Link Access</span>
              <span className={`flex items-center gap-1 text-[9px] font-black tracking-widest uppercase ${walletConnected ? 'text-green-500' : 'text-zinc-500'}`}>
                <span className={`w-2 h-2 rounded-full ${walletConnected ? 'bg-green-500 animate-pulse' : 'bg-zinc-500'}`}></span>
                {walletConnected ? 'CONNECTED TO WALLET' : 'WALLET OFFLINE'}
              </span>
            </div>
            
            <div className="grid grid-cols-2 gap-4">
              <div className="bg-zinc-950/60 p-3.5 rounded-xl border border-white/5">
                <span className="text-[8px] uppercase font-black text-zinc-500 block mb-1">XRP Balance</span>
                <span className="text-lg font-black text-white">{xrpBalance.toFixed(2)} <span className="text-xs font-bold text-zinc-500">XRP</span></span>
              </div>
              <div className="bg-zinc-950/60 p-3.5 rounded-xl border border-white/5">
                <span className="text-[8px] uppercase font-black text-zinc-500 block mb-1">LOVE Balance</span>
                <span className="text-lg font-black text-primary">{loveBalance.toLocaleString(undefined, {maximumFractionDigits: 0})} <span className="text-xs font-bold text-zinc-500">LOVE</span></span>
              </div>
            </div>
          </div>

          {/* Engine Mode Tabs Selection */}
          <div className="glass-panel p-1.5 rounded-2xl bg-zinc-950 border border-white/5 grid grid-cols-2 gap-1.5">
            <button
              onClick={() => { setEngineMode('scalp'); setStrategy('conservative'); }}
              disabled={isRunning}
              className={`py-3 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all ${engineMode === 'scalp' ? 'bg-primary text-white shadow-[0_0_15px_rgba(255,0,100,0.25)]' : 'text-zinc-500 hover:text-zinc-300'}`}
            >
              Scalp Machine (AMM Arb)
            </button>
            <button
              onClick={() => { setEngineMode('limit'); setStrategy('custom'); }}
              disabled={isRunning}
              className={`py-3 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all ${engineMode === 'limit' ? 'bg-primary text-white shadow-[0_0_15px_rgba(255,0,100,0.25)]' : 'text-zinc-500 hover:text-zinc-300'}`}
            >
              DEX Limit Order mode (5%)
            </button>
          </div>

          {/* Engine Configuration setup */}
          <div className="glass-panel p-6 rounded-[2rem] border-white/10 bg-[#0A0A0A]/80 shadow-[0_0_45px_rgba(255,0,100,0.02)] relative overflow-hidden">
            <div className="absolute top-0 left-0 w-full h-[1px] bg-gradient-to-r from-transparent via-primary/40 to-transparent"></div>
            
            <h4 className="text-xs font-black uppercase tracking-widest text-white flex items-center justify-between mb-6 border-b border-white/5 pb-4">
              <span className="flex items-center gap-1.5"><SettingsIcon size={12} className="text-primary"/> Operational Directives</span>
              <span className="text-[9px] text-zinc-500 uppercase font-mono font-bold tracking-tight">Strategy: {strategy}</span>
            </h4>

            {/* Strategy Fields conditionally shown */}
            {engineMode === 'scalp' ? (
              <div className="space-y-5">
                {/* AMM Pool Target Detail Selector */}
                <div className="bg-[#111]/30 p-4 rounded-xl border border-white/5 space-y-3">
                  <label className="text-[9px] uppercase font-black tracking-widest text-zinc-400 block">Target Liquidity Pool</label>
                  <div className="grid grid-cols-2 gap-2">
                    <button 
                      type="button"
                      onClick={() => {
                        setQuoteAssetCurrency('XRP');
                        setQuoteAssetIssuer('');
                        setTradeCurrency('XRP');
                      }} 
                      className={`py-2 rounded-lg text-[9px] font-black uppercase transition-all ${quoteAssetCurrency === 'XRP' ? 'bg-primary/20 text-primary border border-primary/40 shadow-[0_0_12px_rgba(255,0,100,0.1)]' : 'bg-zinc-950 border border-white/5 text-zinc-650 hover:text-zinc-300'}`}
                      disabled={isRunning}
                    >
                      LOVE / XRP
                    </button>
                    <button 
                      type="button"
                      onClick={() => {
                        setQuoteAssetCurrency('USDM');
                        setQuoteAssetIssuer('rpa92tGWP4bEAC8NPDMQxTydwn8Nshvdtd');
                        setTradeCurrency('CUSTOM');
                      }} 
                      className={`py-2 rounded-lg text-[9px] font-black uppercase transition-all ${quoteAssetCurrency === 'USDM' ? 'bg-primary/20 text-primary border border-primary/40 shadow-[0_0_12px_rgba(255,0,100,0.1)]' : 'bg-zinc-950 border border-white/5 text-zinc-650 hover:text-zinc-300'}`}
                      disabled={isRunning}
                    >
                      LOVE / USDM
                    </button>
                  </div>
                  
                  <div className="grid grid-cols-2 gap-2 pt-1 font-sans">
                    <div>
                      <label className="text-[7.5px] uppercase font-black text-zinc-500 block mb-0.5">Quote Ticker</label>
                      <input 
                        type="text" 
                        value={quoteAssetCurrency} 
                        onChange={e => {
                          setQuoteAssetCurrency(e.target.value.toUpperCase().trim());
                          setTradeCurrency('CUSTOM');
                        }}
                        placeholder="USDM, XRP" 
                        className="w-full bg-zinc-950 border border-white/5 rounded-lg py-1 px-2 text-[10px] font-bold font-mono text-white focus:border-primary/50 outline-none"
                        disabled={isRunning}
                      />
                    </div>
                    <div>
                      <label className="text-[7.5px] uppercase font-black text-zinc-500 block mb-0.5">Quote Issuer</label>
                      <input 
                        type="text" 
                        value={quoteAssetIssuer} 
                        onChange={e => setQuoteAssetIssuer(e.target.value.trim())}
                        placeholder="Issuer Address" 
                        className={`w-full bg-zinc-950 border rounded-lg py-1 px-2 text-[10px] font-bold font-mono text-white outline-none focus:border-primary/50 ${quoteAssetCurrency !== 'XRP' && quoteAssetIssuer && !isValidXrplAddress(quoteAssetIssuer) ? 'border-red-500/50' : 'border-white/5'}`}
                        disabled={isRunning || quoteAssetCurrency === 'XRP'}
                      />
                    </div>
                  </div>
                  {quoteAssetCurrency !== 'XRP' && quoteAssetIssuer && !isValidXrplAddress(quoteAssetIssuer) && (
                    <div className="mt-1 text-[7.5px] text-red-400 font-bold uppercase tracking-tight">
                      ⚠️ Invalid classic address format (checksum invalid)
                    </div>
                  )}
                </div>

                {/* On-Chain Execution Protocol Option */}
                <div className="bg-[#111]/30 p-4 rounded-xl border border-white/5 space-y-3">
                  <div className="flex justify-between items-center">
                    <label className="text-[9px] uppercase font-black tracking-widest text-zinc-400 block pb-0.5">DEX Execution Protocol</label>
                    <span className="text-[7.5px] font-mono text-zinc-500 font-black uppercase">Dynamic Control</span>
                  </div>
                  <div className="grid grid-cols-1 lg:grid-cols-3 gap-1.5">
                    <button 
                      type="button"
                      onClick={() => {
                        setExecutionType('IOC');
                        setStrategy('custom');
                      }} 
                      className={`py-2 rounded-lg text-[8px] font-black uppercase transition-all tracking-wider ${executionType === 'IOC' ? 'bg-green-500/10 text-green-400 border border-green-500/30' : 'bg-zinc-950 border border-white/5 text-zinc-500 hover:text-zinc-300'}`}
                      disabled={isRunning}
                      title="Immediate-Or-Cancel: Fills as much as possible instantly and cancels any unfulfilled portion, avoiding transaction errors on low liquidity."
                    >
                      IOC (Resilient)
                    </button>
                    <button 
                      type="button"
                      onClick={() => {
                        setExecutionType('FOK');
                        setStrategy('custom');
                      }} 
                      className={`py-2 rounded-lg text-[8px] font-black uppercase transition-all tracking-wider ${executionType === 'FOK' ? 'bg-rose-500/10 text-rose-400 border border-rose-500/30' : 'bg-zinc-950 border border-white/5 text-zinc-500 hover:text-zinc-300'}`}
                      disabled={isRunning}
                      title="Fill-Or-Kill: Complete order must fill instantly or the entire trade aborts (fails with tefKILLED / tecKILLED message on-chain)."
                    >
                      FOK (Strict)
                    </button>
                    <button 
                      type="button"
                      onClick={() => {
                        setExecutionType('STANDARD');
                        setStrategy('custom');
                      }} 
                      className={`py-2 rounded-lg text-[8px] font-black uppercase transition-all tracking-wider ${executionType === 'STANDARD' ? 'bg-blue-500/10 text-blue-400 border border-blue-500/30' : 'bg-zinc-950 border border-white/5 text-zinc-500 hover:text-zinc-300'}`}
                      disabled={isRunning}
                      title="Standard Limit Offer: Places your order on the DEX limit book directly. It will remain on-chain until explicitly cancelled or filled."
                    >
                      DEX Limit Wall
                    </button>
                  </div>
                  <p className="text-[7.5px] font-bold text-zinc-500 uppercase tracking-tight leading-relaxed">
                    {executionType === 'IOC' && "💡 Recommended. Fills matching pool size & discards remainder without failing or leaving hanging orders."}
                    {executionType === 'FOK' && "⚠️ Caution. Frequently aborts on thin pools if 100% of the required size isn't immediately available."}
                    {executionType === 'STANDARD' && "🧱 Classic DEX. Builds real on-chain buy/sell walls. Excess remains on-chain (use 'Close All' to clear)."}
                  </p>
                </div>

                {/* Clock Cycle */}
                <div>
                  <label className="text-[9px] uppercase font-black tracking-widest text-zinc-400 flex justify-between items-center mb-2">
                    <span>Clock Cycle (Interval)</span>
                    <span className="text-primary font-mono text-xs">{intervalSeconds} SECONDS</span>
                  </label>
                  <input type="range" min="10" max="180" step="5" value={intervalSeconds} onChange={e => {setIntervalSeconds(parseInt(e.target.value)); setStrategy('custom')}} className="w-full h-1 bg-zinc-800 rounded-full appearance-none [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:w-4 [&::-webkit-slider-thumb]:h-4 [&::-webkit-slider-thumb]:bg-white [&::-webkit-slider-thumb]:rounded-full" disabled={isRunning} />
                </div>

                {/* Vector Bias */}
                <div>
                  <label className="text-[9px] uppercase font-black tracking-widest text-zinc-400 flex justify-between mb-2">
                    <span>Vector Bias Direction</span>
                    <span className={bias > 50 ? 'text-green-500 font-bold' : bias < 50 ? 'text-rose-500 font-bold' : 'text-zinc-400'}>{bias > 50 ? `${bias}% BUY/LONG` : bias < 50 ? `${100-bias}% SELL/SHORT` : 'NEUTRAL'}</span>
                  </label>
                  <input type="range" min="0" max="100" value={bias} onChange={e => {setBias(parseInt(e.target.value)); setStrategy('custom')}} className="w-full h-1 bg-gradient-to-r from-rose-500/30 via-zinc-800 to-green-500/30 rounded-full appearance-none [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:w-4 [&::-webkit-slider-thumb]:h-4 [&::-webkit-slider-thumb]:bg-white [&::-webkit-slider-thumb]:rounded-full" disabled={isRunning} />
                </div>

                {/* Base Execution Volume Currency & Amount */}
                <div className="bg-[#111]/30 p-4 rounded-xl border border-white/5 space-y-4">
                  <div className="flex justify-between items-center">
                    <label className="text-[9px] uppercase font-black tracking-widest text-zinc-400">Base Execution Vol</label>
                    <div className="flex bg-zinc-950 rounded-lg p-0.5 border border-white/5">
                      <button onClick={() => setTradeCurrency('XRP')} className={`px-2.5 py-1 rounded text-[8px] font-black uppercase transition-all ${tradeCurrency === 'XRP' ? 'bg-primary/20 text-primary border border-primary/40' : 'text-zinc-600 hover:text-zinc-400'}`} disabled={isRunning}>XRP</button>
                      <button onClick={() => setTradeCurrency('LOVE')} className={`px-2.5 py-1 rounded text-[8px] font-black uppercase transition-all ${tradeCurrency === 'LOVE' ? 'bg-primary/20 text-primary border border-primary/40' : 'text-zinc-600 hover:text-zinc-400'}`} disabled={isRunning}>LOVE</button>
                      {quoteAssetCurrency !== 'XRP' && (
                        <button onClick={() => setTradeCurrency('CUSTOM')} className={`px-2.5 py-1 rounded text-[8px] font-black uppercase transition-all ${tradeCurrency === 'CUSTOM' ? 'bg-primary/20 text-primary border border-primary/40' : 'text-zinc-600 hover:text-zinc-400'}`} disabled={isRunning}>{quoteAssetCurrency}</button>
                      )}
                    </div>
                  </div>
                  <div className="relative">
                    <span className="absolute left-4 top-1/2 -translate-y-1/2 text-zinc-500 font-bold text-[10px] uppercase">{tradeCurrency === 'CUSTOM' ? quoteAssetCurrency : tradeCurrency}</span>
                    <input type="number" min="0.0001" step="any" value={tradeAmount} onChange={e => setTradeAmount(parseFloat(e.target.value) || 0)} className="w-full bg-zinc-950 border border-white/5 rounded-xl pl-16 pr-4 py-2.5 text-xs font-mono text-white focus:border-primary/50 outline-none" disabled={isRunning} />
                  </div>
                </div>

                {/* Sizing randomizer ranges */}
                <div className="bg-[#111]/30 p-4 rounded-xl border border-white/5 space-y-4">
                  <div className="flex justify-between items-center">
                    <span className="text-[9px] uppercase font-black tracking-widest text-zinc-400">Random Range Sizing</span>
                    <button 
                      onClick={() => setUseRangeAmount(!useRangeAmount)} 
                      className={`px-3 py-1 rounded-lg text-[8px] font-black uppercase tracking-widest transition-all ${useRangeAmount ? 'bg-green-500/10 text-green-500 border border-green-500/40' : 'bg-zinc-950 text-zinc-600 border border-white/5'}`}
                      disabled={isRunning}
                    >
                      {useRangeAmount ? 'ENABLED' : 'DISABLED'}
                    </button>
                  </div>
                  {useRangeAmount && (
                    <div className="grid grid-cols-2 gap-3 pt-1">
                      <div>
                        <label className="text-[7.5px] uppercase font-black text-zinc-500 block mb-1">Range Low</label>
                        <input type="number" step="any" value={rangeMin} onChange={e => setRangeMin(parseFloat(e.target.value) || 0)} className="w-full bg-zinc-950 border border-white/5 rounded-lg p-2 text-[10px] font-mono text-white outline-none" disabled={isRunning} />
                      </div>
                      <div>
                        <label className="text-[7.5px] uppercase font-black text-zinc-500 block mb-1">Range High</label>
                        <input type="number" step="any" value={rangeMax} onChange={e => setRangeMax(parseFloat(e.target.value) || 0)} className="w-full bg-zinc-950 border border-white/5 rounded-lg p-2 text-[10px] font-mono text-white outline-none" disabled={isRunning} />
                      </div>
                    </div>
                  )}
                </div>

                {/* Risk safeguards */}
                <div className="bg-[#111]/30 p-4 rounded-xl border border-white/5 space-y-4">
                  <div className="flex justify-between items-center">
                    <span className="text-[9px] uppercase font-black tracking-widest text-zinc-400">Asset Spend Limits Guard</span>
                    <button 
                      onClick={() => setUseXrpLimit(!useXrpLimit)} 
                      className={`px-3 py-1 rounded-lg text-[8px] font-black uppercase tracking-widest transition-all ${useXrpLimit ? 'bg-primary/20 text-primary border border-primary/40' : 'bg-zinc-950 text-zinc-650 border border-white/5'}`}
                      disabled={isRunning}
                    >
                      {useXrpLimit ? 'ARMED' : 'SAFE'}
                    </button>
                  </div>
                  {useXrpLimit && (
                    <div className="pt-1">
                      <label className="text-[7.5px] uppercase font-black text-zinc-500 block mb-1">Max Spend Cap ({quoteAssetCurrency})</label>
                      <input type="number" step="any" value={totalXrpLimit} onChange={e => setTotalXrpLimit(parseFloat(e.target.value) || 0)} className="w-full bg-zinc-950 border border-white/5 rounded-lg p-2 text-[10px] font-mono text-white outline-none" disabled={isRunning} />
                    </div>
                  )}
                </div>
              </div>
            ) : (
              // DEX Limit Profit Harvester Settings Panel
              <div className="space-y-5 animate-in slide-in-from-left-2 duration-300">
                <div className="p-4 bg-zinc-950/70 border border-white/5 rounded-xl space-y-3">
                  <label className="text-[9px] uppercase font-black tracking-widest text-zinc-400 flex justify-between">
                    <span>DEX Harvest Goal Span</span>
                    <span className="text-primary font-mono text-xs">{targetProfitPercent.toFixed(1)}% PROFITS</span>
                  </label>
                  <input 
                    type="range" 
                    min="1.0" 
                    max="20.0" 
                    step="0.5" 
                    value={targetProfitPercent} 
                    onChange={e => setTargetProfitPercent(parseFloat(e.target.value))} 
                    className="w-full h-1 bg-zinc-800 rounded-full appearance-none [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:w-4 [&::-webkit-slider-thumb]:h-4 [&::-webkit-slider-thumb]:bg-white [&::-webkit-slider-thumb]:rounded-full"
                    disabled={isRunning}
                  />
                  <p className="text-[8.5px] text-zinc-500 uppercase leading-relaxed font-bold tracking-wide">
                    Places automated limit orders above/below spot market spread. Sells for profit at +{targetProfitPercent}% Spot. Buys cheaper at -{targetProfitPercent}% Spot.
                  </p>
                </div>

                <div className="grid grid-cols-2 gap-3.5">
                  <div className={`p-4 rounded-xl border transition-all ${placeBuyLimit ? 'bg-green-500/[0.03] border-green-500/20' : 'bg-zinc-950/40 border-white/5'}`}>
                    <label className="flex items-center gap-2 cursor-pointer select-none mb-3">
                      <input 
                        type="checkbox" 
                        checked={placeBuyLimit} 
                        onChange={e => setPlaceBuyLimit(e.target.checked)}
                        className="rounded border-zinc-800 accent-green-500"
                        disabled={isRunning}
                      />
                      <span className="text-[9px] uppercase font-black text-white">Buy Limit</span>
                    </label>
                    <span className="text-[7.5px] uppercase font-black text-zinc-500 block mb-1">Buy Order Size ({quoteAssetCurrency})</span>
                    <input 
                      type="number" 
                      value={limitOrderSizeXrp} 
                      onChange={e => setLimitOrderSizeXrp(parseFloat(e.target.value) || 0)}
                      className="w-full bg-zinc-950 border border-white/5 rounded-lg p-2 text-[10px] font-mono text-white outline-none focus:border-green-500/40"
                      disabled={isRunning || !placeBuyLimit}
                    />
                  </div>

                  <div className={`p-4 rounded-xl border transition-all ${placeSellLimit ? 'bg-rose-500/[0.03] border-rose-500/20' : 'bg-zinc-950/40 border-white/5'}`}>
                    <label className="flex items-center gap-2 cursor-pointer select-none mb-3">
                      <input 
                        type="checkbox" 
                        checked={placeSellLimit} 
                        onChange={e => setPlaceSellLimit(e.target.checked)}
                        className="rounded border-zinc-800 accent-rose-500"
                        disabled={isRunning}
                      />
                      <span className="text-[9px] uppercase font-black text-white">Sell Limit</span>
                    </label>
                    <span className="text-[7.5px] uppercase font-black text-zinc-500 block mb-1">Sell Order Size (LOVE)</span>
                    <input 
                      type="number" 
                      value={limitOrderSizeLove} 
                      onChange={e => setLimitOrderSizeLove(parseFloat(e.target.value) || 0)}
                      className="w-full bg-zinc-950 border border-white/5 rounded-lg p-2 text-[10px] font-mono text-white outline-none focus:border-rose-500/40"
                      disabled={isRunning || !placeSellLimit}
                    />
                  </div>
                </div>

                <div className="bg-zinc-950 p-3.5 rounded-xl border border-white/5 space-y-2.5 text-[9px] uppercase font-mono tracking-tight leading-relaxed">
                  <div className="flex justify-between">
                    <span className="text-zinc-500 font-bold">Latest Spot:</span>
                    <span className="text-white font-black">{latestSpotPrice > 0 ? latestSpotPrice.toFixed(6) : 'N/A'} {quoteAssetCurrency}</span>
                  </div>
                  {placeBuyLimit && latestSpotPrice > 0 && (
                    <div className="flex justify-between">
                      <span className="text-green-500 font-bold">Accumulate target (-{targetProfitPercent}%):</span>
                      <span className="text-green-400 font-black">{(latestSpotPrice * (1 - targetProfitPercent/100)).toFixed(6)} {quoteAssetCurrency}</span>
                    </div>
                  )}
                  {placeSellLimit && latestSpotPrice > 0 && (
                    <div className="flex justify-between">
                      <span className="text-rose-500 font-bold">Sell Limit harvest (+{targetProfitPercent}%):</span>
                      <span className="text-rose-400 font-black">{(latestSpotPrice * (1 + targetProfitPercent/100)).toFixed(6)} {quoteAssetCurrency}</span>
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Config Control Buttons (Start / Stop) */}
            <div className="mt-6 pt-4 border-t border-white/5 space-y-2.5">
              <button 
                onClick={isRunning ? handleTerminate : handleIgnite}
                className={`w-full py-3.5 rounded-2xl font-black text-[10px] uppercase tracking-[0.2em] shadow-lg transition-all border disabled:opacity-50 flex items-center justify-center gap-3 ${isRunning ? 'bg-rose-500/10 text-rose-500 border-rose-500/30 hover:bg-rose-500/20 shadow-[0_0_20px_rgba(244,63,94,0.15)]' : 'bg-gradient-to-r from-primary to-rose-600 text-white border-white/10 hover:shadow-[0_0_30px_rgba(225,29,72,0.3)] hover:scale-[1.01]'}`}
                disabled={isSyncing}
              >
                {isSyncing ? (
                  <RefreshCw size={12} className="animate-spin" />
                ) : isRunning ? (
                  <><Square size={12} fill="currentColor" /> TERMINATE ENGINE</>
                ) : (
                  <><Play size={12} fill="currentColor" /> IGNITE ENGINE</>
                )}
              </button>
              
              {!isRunning && walletConnected && (
                <button 
                  onClick={() => applyConfiguration()}
                  className="w-full text-zinc-500 hover:text-white transition-colors uppercase text-[8.5px] font-black tracking-widest pt-1"
                >
                  ⚙️ Save & Apply directive updates
                </button>
              )}
            </div>
          </div>

          {/* LOVE PUMP OPTION */}
          <div className="glass-panel p-6 rounded-[2.5rem] border-white/10 bg-[#0A0A0A]/85 relative overflow-hidden shadow-xl">
            <div className="absolute top-0 left-0 w-2 h-2 bg-green-500 rounded-full m-4"></div>
            <h4 className="text-xs font-black uppercase tracking-widest text-white flex items-center gap-2 mb-4">
              <Flame size={14} className="text-green-500" />
              LOVE PUMP DECK (USING XRP)
            </h4>

            <div className="space-y-4">
              <div>
                <label className="text-[9px] uppercase font-black tracking-widest text-zinc-400 flex justify-between mb-2">
                  <span>Spend Allocation Slider</span>
                  <span className="text-green-400 font-mono text-xs">{pumpPercent}% Wallet XRP</span>
                </label>
                <input 
                  type="range" 
                  min="5" 
                  max="100" 
                  step="5"
                  value={pumpPercent} 
                  onChange={e => setPumpPercent(parseInt(e.target.value))} 
                  className="w-full h-1 bg-zinc-800 rounded-full appearance-none [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:w-4 [&::-webkit-slider-thumb]:h-4 [&::-webkit-slider-thumb]:bg-green-500 [&::-webkit-slider-thumb]:rounded-full"
                />
                <div className="grid grid-cols-4 gap-2 pt-2">
                  {[10, 25, 50, 100].map(pct => (
                     <button 
                       key={pct}
                       onClick={() => setPumpPercent(pct)}
                       className={`py-1 rounded bg-zinc-900 border text-[9px] font-black uppercase transition-all ${pumpPercent === pct ? 'border-green-500/50 text-green-500 bg-green-500/5' : 'border-white/5 text-zinc-500 hover:text-zinc-300'}`}
                     >
                       {pct}%
                     </button>
                  ))}
                </div>
              </div>

              <div className="bg-zinc-950 p-3.5 rounded-xl border border-white/5 space-y-2 text-[9px] uppercase font-mono tracking-tight text-zinc-400">
                <div className="flex justify-between">
                  <span>Buying with:</span>
                  <span className="text-white font-black">{computedPumpXrp.toFixed(2)} XRP</span>
                </div>
                <div className="flex justify-between">
                  <span>Est. LOVE Out:</span>
                  <span className="text-green-400 font-black">{computedPumpLoveReceived.toLocaleString(undefined, {maximumFractionDigits: 0})} LOVE</span>
                </div>
              </div>

              <button 
                onClick={handlePumpLove}
                disabled={isPumping || !walletConnected || xrpBalance <= 1}
                className="w-full py-3.5 bg-gradient-to-r from-green-600 to-emerald-700 text-white rounded-xl font-black text-xs uppercase tracking-widest shadow-lg hover:shadow-green-500/10 transition-all border border-green-500/30 disabled:opacity-20 flex items-center justify-center gap-2"
              >
                <Zap size={13} className="animate-pulse" />
                {isPumping ? 'PUMPING LOVE...' : `PUMP LOVE WITH ${computedPumpXrp.toFixed(1)} XRP`}
              </button>

              {pumpStatus && (
                <div className="p-3 rounded-lg border font-mono text-[9px] leading-relaxed break-all bg-zinc-950 text-green-500 border-green-500/20">
                  {pumpStatus}
                </div>
              )}
            </div>
          </div>

          {/* LOVE NUKE OPTION */}
          <div className="glass-panel p-6 rounded-[2.5rem] border-white/10 bg-[#0A0A0A]/85 relative overflow-hidden shadow-xl">
             <div className="absolute top-0 left-0 w-2 h-2 bg-rose-500 rounded-full m-4"></div>
             <h4 className="text-xs font-black uppercase tracking-widest text-white flex items-center gap-2 mb-4">
                <Activity size={14} className="text-rose-500 animate-pulse" />
                LOVE NUKE DECK (TO XRP)
             </h4>

             <div className="space-y-4">
                <div>
                   <label className="text-[9px] uppercase font-black tracking-widest text-zinc-400 flex justify-between mb-2">
                      <span>Nuke percentage slider</span>
                      <span className="text-rose-500 font-mono text-xs">{nukePercent}% Wallet LOVE</span>
                   </label>
                   <input 
                     type="range" 
                     min="10" 
                     max="100" 
                     step="10"
                     value={nukePercent} 
                     onChange={e => setNukePercent(parseInt(e.target.value))} 
                     className="w-full h-1 bg-zinc-800 rounded-full appearance-none [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:w-4 [&::-webkit-slider-thumb]:h-4 [&::-webkit-slider-thumb]:bg-rose-500 [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:shadow-[0_0_10px_rgba(239,68,68,0.3)]"
                   />
                   <div className="grid grid-cols-4 gap-2 pt-2">
                      {[10, 25, 50, 100].map(pct => (
                         <button 
                           key={pct}
                           onClick={() => setNukePercent(pct)}
                           className={`py-1 rounded bg-zinc-900 border text-[9px] font-black uppercase transition-all ${nukePercent === pct ? 'border-rose-500/50 text-rose-500 bg-rose-500/5' : 'border-white/5 text-zinc-500 hover:text-zinc-300'}`}
                         >
                           {pct}%
                         </button>
                      ))}
                   </div>
                </div>

                <div className="bg-zinc-950 p-3.5 rounded-xl border border-white/5 space-y-2 text-[9px] uppercase font-mono tracking-tight text-zinc-400">
                  <div className="flex justify-between">
                    <span>Nuking amount:</span>
                    <span className="text-white font-black">{computedNukeLove.toLocaleString(undefined, {maximumFractionDigits: 0})} LOVE</span>
                  </div>
                  <div className="flex justify-between">
                    <span>Est. XRP Out:</span>
                    <span className="text-rose-500 font-black">{computedNukeXrpReceived.toFixed(2)} XRP</span>
                  </div>
                </div>

                <button 
                  onClick={handleNukeLove}
                  disabled={isNucking || !walletConnected || loveBalance <= 1}
                  className="w-full py-3.5 bg-gradient-to-r from-red-600 to-rose-700 text-white rounded-xl font-black text-xs uppercase tracking-widest shadow-lg hover:shadow-red-500/10 transition-all border border-red-500/30 disabled:opacity-20 flex items-center justify-center gap-2"
                >
                  <Flame size={13} fill="currentColor" />
                  {isNucking ? 'DETONATING BLOCK NUKE...' : `NUKE ${computedNukeLove.toLocaleString(undefined, {maximumFractionDigits: 0})} LOVE TO XRP`}
                </button>
                 {nukeStatus && (
                    <div className="p-3 rounded-lg border font-mono text-[9px] leading-relaxed break-all bg-zinc-950 text-rose-500 border-rose-500/20">
                       {nukeStatus}
                    </div>
                 )}
              </div>
          </div>
        </div>

        {/* Right Column Monitor / Live Dex Chart Container (Width: Span 7/12) */}
        <div className="xl:col-span-7 flex flex-col gap-6 w-full h-full">
          
          {/* Metrics Panel */}
          <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
             <div className="glass-panel p-4 rounded-xl border-white/5 bg-[#0A0A0A]/90 flex flex-col justify-center relative overflow-hidden">
                <div className="text-[7.5px] text-zinc-500 uppercase tracking-widest font-black mb-1">Session Vol</div>
                <div className="text-base font-black text-white">{history.reduce((acc, h) => acc + (h.volumeXRP || 0), 0).toFixed(1)} <span className="text-[9px] text-zinc-500 font-bold">{quoteAssetCurrency}</span></div>
             </div>
             <div className="glass-panel p-4 rounded-xl border-white/5 bg-[#0A0A0A]/90 flex flex-col justify-center relative overflow-hidden">
                <div className="text-[7.5px] text-zinc-500 uppercase tracking-widest font-black mb-1">Bot Trades</div>
                <div className="text-base font-black text-white">{history.length}</div>
             </div>
             <div className="glass-panel p-4 rounded-xl border-white/5 bg-[#0A0A0A]/90 flex flex-col justify-center relative overflow-hidden">
                <div className="text-[7.5px] text-zinc-500 uppercase tracking-widest font-black mb-1">Success Rate</div>
                <div className="text-base font-black text-green-400">
                  {history.length > 0 ? ((history.filter(h => h.status === 'SUCCESS').length / history.length) * 100).toFixed(0) : 0}%
                </div>
             </div>
             <div className="glass-panel p-4 rounded-xl border-white/5 bg-[#0A0A0A]/90 flex flex-col justify-center relative overflow-hidden">
                <div className="text-[7.5px] text-zinc-500 uppercase tracking-widest font-black mb-1">DEX Spot Price</div>
                <div className="text-base font-black text-primary">{latestSpotPrice > 0 ? latestSpotPrice.toFixed(6) : 'N/A'} <span className="text-[9px] text-zinc-500 font-bold">{quoteAssetCurrency}</span></div>
             </div>
             <div className="glass-panel p-4 rounded-xl border-white/5 bg-[#0A0A0A]/90 flex flex-col justify-center relative overflow-hidden">
                <div className="text-[7.5px] text-zinc-500 uppercase tracking-widest font-black mb-1">AMM Pool Fee</div>
                <div className="text-base font-black text-white">{ammFee.toFixed(2)}%</div>
             </div>
             <div className="glass-panel p-4 rounded-xl border-white/5 bg-[#0A0A0A]/90 flex flex-col justify-center relative overflow-hidden">
                <div className="text-[7.5px] text-zinc-500 uppercase tracking-widest font-black mb-1">Bot Mode</div>
                <div className="text-base font-black text-red-400 uppercase tracking-wider">{engineMode}</div>
             </div>
          </div>

          {/* 24-Hour Ledger Flow Analysis */}
          <div className="glass-panel p-5 rounded-2xl border border-white/5 bg-[#0A0A0A]/90 shadow-xl relative overflow-hidden">
            <div className="flex items-center justify-between gap-1.5 mb-3 border-b border-white/5 pb-2.5">
              <span className="text-[9px] font-black uppercase tracking-widest text-zinc-400 flex items-center gap-1.5">
                <ArrowLeftRight size={12} className="text-primary" />
                24-Hour Active Wallet flow analysis (In/Out)
              </span>
              {loadingFlow ? (
                <span className="text-[7.5px] font-bold text-zinc-500 uppercase tracking-widest flex items-center gap-1">
                  <RefreshCw size={10} className="animate-spin text-primary" /> scanning...
                </span>
              ) : (
                <button 
                  onClick={() => fetch24hFlow(activeAddress)}
                  className="text-[7.5px] font-black text-rose-500 hover:text-white uppercase tracking-widest flex items-center gap-1 bg-zinc-950 border border-white/5 px-2 py-0.5 rounded-lg transition-colors cursor-pointer"
                  disabled={!activeAddress}
                >
                  <RefreshCw size={8} /> force scan
                </button>
              )}
            </div>
            {!activeAddress ? (
              <div className="text-[8.5px] text-zinc-500 uppercase font-black text-center py-2 select-none tracking-widest">
                🔇 Connect your wallet to visualize 24H activity flows
              </div>
            ) : (
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 font-mono">
                <div className="bg-zinc-950/65 p-3 rounded-xl border border-white/5 relative overflow-hidden flex flex-col justify-center">
                  <label className="text-[7px] uppercase font-bold text-green-500 mb-0.5 flex items-center gap-1">
                    <ArrowUpRight size={10} /> XRP inflow (24H)
                  </label>
                  <span className="text-sm font-black text-green-400">+{txFlow24h.xrpIn.toFixed(2)} <span className="text-[8px] text-zinc-500 font-bold ml-0.5">XRP</span></span>
                </div>
                <div className="bg-zinc-950/65 p-3 rounded-xl border border-white/5 relative overflow-hidden flex flex-col justify-center">
                  <label className="text-[7px] uppercase font-bold text-rose-400 mb-0.5 flex items-center gap-1">
                    <ArrowDownRight size={10} /> XRP outflow (24H)
                  </label>
                  <span className="text-sm font-black text-rose-400">-{txFlow24h.xrpOut.toFixed(2)} <span className="text-[8px] text-zinc-500 font-bold ml-0.5">XRP</span></span>
                </div>
                <div className="bg-zinc-950/65 p-3 rounded-xl border border-white/5 relative overflow-hidden flex flex-col justify-center">
                  <label className="text-[7px] uppercase font-bold text-green-500 mb-0.5 flex items-center gap-1">
                    <ArrowUpRight size={10} /> LOVE inflow (24H)
                  </label>
                  <span className="text-sm font-black text-green-400">+{txFlow24h.loveIn.toLocaleString(undefined, {maximumFractionDigits: 0})} <span className="text-[8px] text-zinc-500 font-bold ml-0.5">$LOVE</span></span>
                </div>
                <div className="bg-zinc-950/65 p-3 rounded-xl border border-white/5 relative overflow-hidden flex flex-col justify-center">
                  <label className="text-[7px] uppercase font-bold text-rose-400 mb-0.5 flex items-center gap-1">
                    <ArrowDownRight size={10} /> LOVE outflow (24H)
                  </label>
                  <span className="text-sm font-black text-rose-400">-{txFlow24h.loveOut.toLocaleString(undefined, {maximumFractionDigits: 0})} <span className="text-[8px] text-zinc-500 font-bold ml-0.5">$LOVE</span></span>
                </div>
              </div>
            )}
          </div>

          {/* Live Multi-Split Chart Rendering */}
          {isSplitScreen && (
            <div className="glass-panel rounded-2xl border border-white/5 bg-black overflow-hidden h-[450px] relative shadow-[0_0_50px_rgba(0,0,0,0.8)]">
              <iframe 
                src="https://xmagnetic.org/dex/LOVE+rDpdyF9LtYpwRdHZs8sghaPscE8rH9sgfs_XRP+XRP?network=mainnet" 
                className="w-full h-full border-0 rounded-2xl" 
                referrerPolicy="no-referrer"
              />
            </div>
          )}

          {/* Active DEX Limit Offers (Open book positions) */}
          <div className="glass-panel p-5 rounded-2xl border-white/5 bg-[#0A0A0A]/90 shadow-lg flex flex-col">
            <div className="flex items-center justify-between gap-2 mb-3">
              <h4 className="text-[10px] font-black uppercase tracking-widest text-white flex items-center gap-2">
                <Activity size={12} className="text-primary" />
                On-Chain DEX Open Limit Book ({openOffers.length})
              </h4>
              {openOffers.length > 0 && (
                <button
                  type="button"
                  onClick={handleCancelAllOffers}
                  disabled={isClosingAll}
                  className="px-3 py-1 bg-rose-950/20 hover:bg-rose-950/40 border border-rose-500/30 hover:border-rose-500 text-rose-400 hover:text-white rounded-lg text-[8px] font-black uppercase tracking-widest transition-all cursor-pointer flex items-center gap-1 disabled:opacity-40"
                >
                  {isClosingAll ? (
                    <>
                      <RefreshCw size={10} className="animate-spin" /> Closing...
                    </>
                  ) : (
                    <>
                      <Trash2 size={10} /> Close All Orders One-by-One
                    </>
                  )}
                </button>
              )}
            </div>
            
            <div className="bg-zinc-950 border border-white/5 rounded-xl overflow-hidden shadow-inner max-h-[160px] flex flex-col">
              <div className="grid grid-cols-4 gap-2 pt-2 pb-2 px-2.5 border-b border-white/5 text-[7px] font-black uppercase tracking-wider text-zinc-500 bg-[#0A0A0A]">
                <div>Sequence / Type</div>
                <div>Volume Gets</div>
                <div>Volume Pays</div>
                <div className="text-right">Action</div>
              </div>
              <div className="flex-1 overflow-y-auto custom-scrollbar p-2 space-y-1 text-[10px] font-mono min-h-[50px]">
                {openOffers.length === 0 ? (
                  <p className="text-[8.5px] uppercase text-zinc-500 text-center py-6">No open limit orders placed for this wallet.</p>
                ) : (
                  openOffers.map((offer: any) => {
                    const gets = typeof offer.taker_gets === 'string' ? parseFloat(offer.taker_gets)/1000000 : parseFloat(offer.taker_gets.value);
                    const pays = typeof offer.taker_pays === 'string' ? parseFloat(offer.taker_pays)/1000000 : parseFloat(offer.taker_pays.value);
                    const isSellLove = typeof offer.taker_gets === 'object' && offer.taker_gets.currency.includes('LOVE');
                    
                    return (
                      <div key={offer.seq} className="grid grid-cols-4 gap-2 p-1.5 rounded bg-white/[0.01] border border-white/[0.01] items-center hover:bg-white/[0.02]">
                        <div className="flex items-center gap-1">
                          <span className="text-zinc-500 text-[8.5px]">#{offer.seq}</span>
                          <span className={`px-1 rounded text-[7px] font-black font-sans uppercase ${isSellLove ? 'bg-rose-500/10 text-rose-500' : 'bg-green-500/10 text-green-500'}`}>
                            {isSellLove ? 'SELL' : 'BUY'}
                          </span>
                        </div>
                        <div className="text-white font-bold">{gets >= 1000 ? gets.toLocaleString() : gets.toFixed(2)}</div>
                        <div className="text-zinc-300 font-bold">{pays >= 1000 ? pays.toLocaleString() : pays.toFixed(2)}</div>
                        <div className="text-right">
                          <button 
                            type="button"
                            onClick={() => handleCancelOffer(offer.seq)} 
                            className="text-rose-500 hover:text-white hover:bg-rose-500/10 p-1 rounded font-bold uppercase text-[7.5px] flex items-center gap-0.5 ml-auto"
                          >
                            <Trash2 size={10} /> Cancel
                          </button>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          </div>

          {/* Sessions Log & Profit / Loss Analytics (3 P/L columns, specific XRP stats/counts per session) */}
          <div className="glass-panel p-5 rounded-2xl border border-white/5 bg-[#0A0A0A]/90 shadow-lg flex flex-col">
            <div className="flex items-center justify-between gap-2 mb-3">
              <h4 className="text-[10px] font-black uppercase tracking-widest text-white flex items-center gap-2">
                <Coins size={12} className="text-primary animate-pulse" />
                Direct Bot Sessions Log & Performance Book ({sessions.length})
              </h4>
              {sessions.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    if (confirm("Reset sessions log history?")) {
                      setSessions([]);
                      if (activeAddress) localStorage.removeItem(`love_bot_sessions_${activeAddress}`);
                    }
                  }}
                  className="px-2.5 py-1 bg-zinc-950 border border-white/5 hover:border-red-500/35 hover:text-red-400 text-zinc-500 rounded-lg text-[8px] font-black uppercase tracking-widest transition-all cursor-pointer flex items-center gap-1"
                >
                  <Trash2 size={9} /> Reset Book
                </button>
              )}
            </div>

            <div className="bg-zinc-950 border border-white/5 rounded-xl overflow-hidden shadow-inner flex flex-col">
              {/* Table Headers */}
              <div className="grid grid-cols-12 gap-2 pt-2 pb-2 px-2.5 border-b border-white/5 text-[7px] font-black uppercase tracking-wider text-zinc-500 bg-[#0A0A0A]">
                <div className="col-span-3">Session & Duration</div>
                <div className="col-span-3">XRP Range & Trades</div>
                <div className="col-span-2 text-right">P/L (XRP)</div>
                <div className="col-span-2 text-right">P/L (LOVE)</div>
                <div className="col-span-2 text-right">Combined XRP</div>
              </div>
              
              <div className="flex-1 overflow-y-auto custom-scrollbar p-2 space-y-1.5 text-[9.5px] font-mono min-h-[100px] max-h-[220px]">
                {sessions.length === 0 ? (
                  <div className="flex flex-col items-center justify-center py-8 text-zinc-700 space-y-2">
                    <Activity size={20} className="opacity-15" />
                    <p className="text-[8px] uppercase tracking-widest font-black text-zinc-500 text-center">No active or recorded agent sessions yet.</p>
                  </div>
                ) : (
                  sessions.map((sess) => {
                    const plXRP = sess.endBalanceXRP - sess.startBalanceXRP;
                    const plLOVE = sess.endBalanceLOVE - sess.startBalanceLOVE;
                    // combined in terms of XRP equivalent change
                    const plCombinedXRP = plXRP + (plLOVE * (latestSpotPrice || sess.spotPriceAtStart || 0.000003));
                    
                    return (
                      <div key={sess.id} className="grid grid-cols-12 gap-2 p-2 rounded bg-white/[0.01] border border-white/[0.01] items-center hover:bg-white/[0.02]">
                        {/* Session ID / Timestamp info */}
                        <div className="col-span-3 flex flex-col justify-center leading-tight">
                          <span className="font-sans font-black text-[8.5px] uppercase tracking-wider text-white flex items-center gap-1">
                            <span className={`w-1.5 h-1.5 rounded-full ${sess.status === 'ACTIVE' ? 'bg-green-500 animate-pulse' : 'bg-zinc-650'}`}></span>
                            SESS #{sess.id.replace('SESS_', '').slice(-4)}
                          </span>
                          <span className="text-[7.5px] text-zinc-500 font-bold mt-0.5 uppercase">
                            {sess.startTime} {sess.endTime ? `• ${sess.endTime}` : '• ACTIVE'}
                          </span>
                        </div>

                        {/* XRP Stats & Trades Count */}
                        <div className="col-span-3 flex flex-col justify-center leading-tight">
                          <span className="text-zinc-300 font-bold leading-none text-[8.5px]">
                            {sess.startBalanceXRP.toFixed(2)} → {sess.endBalanceXRP.toFixed(2)}
                          </span>
                          <span className="text-[7.5px] text-zinc-500 font-bold uppercase mt-0.5">
                            {sess.tradesCount} trades • {sess.volumeXRP.toFixed(1)} XRP vol
                          </span>
                        </div>

                        {/* XRP Profit/Loss (Column 1) */}
                        <div className={`col-span-2 text-right font-black ${plXRP > 0.001 ? 'text-green-500' : plXRP < -0.001 ? 'text-rose-500' : 'text-zinc-500'}`}>
                          {plXRP > 0.001 ? '+' : ''}{plXRP.toFixed(3)}
                        </div>

                        {/* LOVE Profit/Loss (Column 2) */}
                        <div className={`col-span-2 text-right font-black ${plLOVE > 10 ? 'text-green-500' : plLOVE < -10 ? 'text-rose-500' : 'text-zinc-500'}`}>
                          {plLOVE > 10 ? '+' : ''}{Math.floor(plLOVE).toLocaleString()}
                        </div>

                        {/* Combined P/L XRP Eq (Column 3) */}
                        <div className={`col-span-2 text-right font-black ${plCombinedXRP > 0.001 ? 'text-emerald-400 font-extrabold' : plCombinedXRP < -0.001 ? 'text-rose-400 font-extrabold' : 'text-zinc-500'}`}>
                          {plCombinedXRP > 0.001 ? '+' : ''}{plCombinedXRP.toFixed(3)}
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          </div>

          {/* Terminal / Output */}
          <div className="glass-panel p-5 rounded-2xl border-white/5 bg-[#0A0A0A]/90 shadow-2xl flex flex-col relative overflow-hidden h-[330px]">
             <div className="absolute top-0 right-0 w-64 h-64 bg-primary/5 blur-[80px] rounded-full"></div>
             
             <div className="flex items-center justify-between mb-3 relative z-10">
                <h3 className="text-xs font-black uppercase tracking-widest text-white flex items-center gap-1.5">
                   Background Daemon Console
                   <span className={`px-2 py-0.5 rounded-full text-[7.5px] border font-black tracking-widest uppercase ${isRunning ? 'bg-green-500/15 text-green-500 border-green-500/20 animate-pulse' : 'bg-rose-500/10 text-rose-500 border-rose-500/20'}`}>
                     {isRunning ? 'DAEMON RUNNING' : 'DAEMON IDLE'}
                   </span>
                </h3>
             </div>

             <div className="bg-[#050505] border border-white/5 rounded-xl p-3 mb-2 font-mono text-[9px] text-zinc-300 relative z-10 shadow-inner flex items-center gap-2">
                <div className={`w-1.5 h-1.5 rounded-full ${isRunning ? 'bg-green-500 animate-ping' : 'bg-rose-550'}`}></div>
                <span className="text-primary opacity-50 font-black">{'>'}</span> 
                <span className="tracking-wide text-zinc-400 font-bold">{botStatusText}</span>
             </div>

             <div className="flex-1 bg-[#050505] border border-white/5 rounded-xl overflow-hidden flex flex-col relative z-10 shadow-inner max-h-[195px] custom-scrollbar">
                <div className="grid grid-cols-4 gap-4 p-2.5 border-b border-white/5 text-[7.5px] font-black uppercase tracking-[0.2em] text-zinc-600 bg-[#0A0A0A]">
                   <div>Timestamp</div>
                   <div>Operation</div>
                   <div>Volume</div>
                   <div className="text-right">Ledger link</div>
                </div>
                <div className="flex-1 overflow-y-auto custom-scrollbar p-2 space-y-1 text-[9.5px]">
                   {history.length === 0 ? (
                     <div className="flex flex-col items-center justify-center p-6 text-zinc-700 space-y-2 h-[100px]">
                        <Activity size={24} className="opacity-15 animate-pulse" />
                        <div className="text-[8.5px] font-black uppercase tracking-[0.2em] text-zinc-650 text-center">Engine Awaiting Directives</div>
                     </div>
                   ) : (
                     history.map((item: any) => (
                       <div key={item.id} className="grid grid-cols-4 gap-4 px-3 py-1 rounded bg-white/[0.01] border border-white/[0.01] font-mono items-center hover:bg-white/[0.03] transition-colors">
                          <div className="text-zinc-550">{item.time}</div>
                          <div>
                             <span className={`px-1.5 py-0.5 rounded border font-bold text-[7px] ${item.type.includes('BUY') ? 'bg-green-500/10 text-green-500 border-green-500/20' : item.type.includes('SELL') ? 'bg-rose-500/10 text-rose-500 border-rose-500/20' : 'bg-zinc-500/10 text-zinc-500 border-zinc-500/20'}`}>
                               {item.type}
                             </span>
                          </div>
                          <div className="text-white font-bold">{item.amount}</div>
                          <div className="text-right">
                             {item.hash ? (
                                <a 
                                  href={`https://xrpscan.com/tx/${item.hash}`} 
                                  target="_blank" 
                                  rel="noopener noreferrer" 
                                  className="text-primary hover:underline font-bold text-[8px] uppercase tracking-wider flex items-center gap-0.5 justify-end"
                                >
                                  SCAN <ExternalLink size={8} />
                                </a>
                             ) : (
                                <span className={`flex items-center justify-end gap-1 text-[8px] font-bold tracking-widest uppercase ${item.status === 'SUCCESS' ? 'text-green-500' : 'text-rose-500'}`}>
                                  {item.status}
                                </span>
                             )}
                          </div>
                       </div>
                     ))
                   )}
                </div>
             </div>
          </div>
        </div>

      </div>
    </div>
  );
};

export default LoveBot;
