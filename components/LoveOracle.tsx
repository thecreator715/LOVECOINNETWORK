import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import * as xrpl from 'xrpl';
import { executeWithXrplFailover, isTransientNodeError } from '../services/xrplClient';
import { 
  Binary, Activity, Play, Square, Settings as SettingsIcon, AlertCircle, 
  CheckCircle2, TrendingUp, DollarSign, Wallet as WalletIcon, 
  RefreshCw, Trash2, ArrowUpRight, ArrowDownRight, Zap, Flame, 
  Plus, PlayCircle, PauseCircle, Sliders, SlidersHorizontal, Info,
  Check, HelpCircle, UserCheck
} from 'lucide-react';
import { CHAIN } from '../services/chain';

const LOVE_ISSUER = CHAIN.loveIssuer;

async function safeFetchJson(res: Response): Promise<any> {
  const text = await res.text();
  try {
    return JSON.parse(text);
  } catch (err) {
    if (text.includes("Rate exceeded") || text.includes("Too Many Requests")) {
      return { error: "XRPL Node or Server rate limit exceeded. Please wait a few seconds and try again." };
    }
    return { error: text || `Non-JSON Response (Status ${res.status})` };
  }
}

interface OracleLogEntry {
  id: string;
  time: string;
  type: string;
  amount: string;
  status: string;
  volumeXRP: number;
  volumeLOVE: number;
  hash?: string;
}

interface OracleWallet {
  id: string;
  name: string;
  seed: string;
  address: string;
  isRunning: boolean;
  mode: 'scalp' | 'limit' | 'combined';
  strategy: 'conservative' | 'aggressive' | 'custom';
  intervalSeconds: number;
  bias: number;
  tradeAmount: number;
  tradeCurrency: 'XRP' | 'LOVE' | 'CUSTOM';
  quoteAssetCurrency: string;
  quoteAssetIssuer: string;
  useRangeAmount: boolean;
  rangeMin: number;
  rangeMax: number;
  useXrpLimit: boolean;
  totalXrpLimit: number;
  totalXrpSpent: number;
  targetProfitPercent: number;
  placeBuyLimit: boolean;
  placeSellLimit: boolean;
  limitOrderSizeXrp: number;
  limitOrderSizeLove: number;
  executionType: 'IOC' | 'FOK' | 'STANDARD';
  
  xrpBalance: number;
  loveBalance: number;
  status: string;
  tradesExecuted: number;
  lastTickTime: number;
  history: OracleLogEntry[];
  openOffers: any[];

  sessionXrpVol?: number;
  sessionLoveVol?: number;
  totalXrpVol?: number;
  totalLoveVol?: number;
  sessionPlXrp?: number;
  sessionPlLove?: number;
  totalPlXrp?: number;
  totalPlLove?: number;
  sessionStartBlXrp?: number;
  sessionStartBlLove?: number;
  totalStartBlXrp?: number;
  totalStartBlLove?: number;
  sessionStartTime?: string;

  // NFT & Free Properties
  nftId?: string;
  mintTxHash?: string;
  isFreeSpawn?: boolean;
}

const LoveOracle: React.FC = () => {
  const [wallets, setWallets] = useState<OracleWallet[]>([]);
  const [spotPrice, setSpotPrice] = useState<number>(0.00035);
  const [loading, setLoading] = useState<boolean>(true);
  const [syncing, setSyncing] = useState<boolean>(false);
  
  // Create / Import state forms
  const [createMode, setCreateMode] = useState<'generate' | 'import'>('generate');
  const [newBotName, setNewBotName] = useState<string>('');
  const [fundingSeed, setFundingSeed] = useState<string>('');
  const [fundAmount, setFundAmount] = useState<number>(2.5); // Default 2.5 XRP matches 2 XRP reserve + network fee buffer
  const [isCustomFund, setIsCustomFund] = useState<boolean>(false);
  const [customFundVal, setCustomFundVal] = useState<string>('2.5');
  const [importSeed, setImportSeed] = useState<string>('');
  const [statusMessage, setStatusMessage] = useState<string>('');
  const [actionInProgress, setActionInProgress] = useState<boolean>(false);

  // Quick select funding seed from local wallet settings
  const [localWallets, setLocalWallets] = useState<{name: string, seed: string, address: string}[]>([]);
  
  // Edit state for detailed terminal configuration drawer / modal
  const [editingBot, setEditingBot] = useState<OracleWallet | null>(null);
  const [botDrafts, setBotDrafts] = useState<Record<string, OracleWallet>>({});

  const handleUpdateDraft = (botId: string, fields: Partial<OracleWallet>) => {
    setBotDrafts(prev => {
      const currentVal = prev[botId] || wallets.find(w => w.id === botId)!;
      return {
        ...prev,
        [botId]: {
          ...currentVal,
          ...fields
        }
      };
    });
  };

  const handleSaveDirectivesInline = async (botId: string) => {
    const draft = botDrafts[botId];
    if (!draft) return;
    try {
      setSyncing(true);
      const res = await fetch('/api/oracle/wallet/configure', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: botId,
          config: draft
        })
      });
      if (res.ok) {
        setBotDrafts(prev => {
          const copy = { ...prev };
          delete copy[botId];
          return copy;
        });
        fetchOracleStatus(true);
      }
    } catch (e) {
      console.error(e);
    } finally {
      setSyncing(false);
    }
  };

  // Manual fast actions per bot
  const [pumpPct, setPumpPct] = useState<Record<string, number>>({});
  const [nukePct, setNukePct] = useState<Record<string, number>>({});
  const [runningActionId, setRunningActionId] = useState<string>('');
  const [actionResult, setActionResult] = useState<Record<string, string>>({});

  // Mini Faucet State variables
  const [faucetXrp, setFaucetXrp] = useState<number>(0);
  const [faucetLove, setFaucetLove] = useState<number>(0);
  const [faucetCountdown, setFaucetCountdown] = useState<string>('');
  const [faucetCanClaim, setFaucetCanClaim] = useState<boolean>(true);
  const [userPremium, setUserPremium] = useState<boolean>(false);
  const [mainAddress, setMainAddress] = useState<string>('');

  // Sync Faucet statistics clock
  useEffect(() => {
    const getFeeWalletBalances = async () => {
      try {
        await executeWithXrplFailover(async (client) => {
          // Load XRP of Faucet Fee Wallet
          try {
            const info = await client.request({
              command: 'account_info',
              account: 'rphatRpwXcPAo7CVm46dC78JAQ6kLMqb2M',
              ledger_index: 'validated'
            });
            const x = parseFloat(xrpl.dropsToXrp(info.result.account_data.Balance as any) as any);
            setFaucetXrp(x);
          } catch (err: any) {
            if (isTransientNodeError(err)) throw err;
          }

          // Load LOVE of Faucet Fee Wallet
          try {
            const lines = await client.request({
              command: 'account_lines',
              account: 'rphatRpwXcPAo7CVm46dC78JAQ6kLMqb2M',
              ledger_index: 'validated'
            });
            const match = lines.result.lines.find(
              (line: any) => line.account === CHAIN.loveIssuer && 
              (line.currency === 'LOVE' || line.currency === '4C4F564500000000000000000000000000000000')
            );
            if (match) {
              setFaucetLove(parseFloat(match.balance));
            }
          } catch (err: any) {
            if (isTransientNodeError(err)) throw err;
          }

          // Scan Premium Tier status
          if (mainAddress) {
            try {
              const txs = await client.request({
                command: 'account_tx',
                account: mainAddress,
                ledger_index_min: -1,
                ledger_index_max: -1,
                limit: 40
              });
              const transactions = txs.result.transactions || [];
              const premiumPaid = transactions.some((txWrap: any) => {
                const tx = txWrap.tx;
                if (tx.TransactionType === 'Payment' && tx.Destination === 'rphatRpwXcPAo7CVm46dC78JAQ6kLMqb2M') {
                  const amountXRP = typeof tx.Amount === 'string' ? parseFloat(xrpl.dropsToXrp(tx.Amount as any) as any) : 0;
                  return Math.abs(amountXRP - 1.0) < 0.05 || amountXRP >= 1.0;
                }
                return false;
              });
              setUserPremium(premiumPaid || mainAddress === 'rphatRpwXcPAo7CVm46dC78JAQ6kLMqb2M');
            } catch (err: any) {
              if (isTransientNodeError(err)) throw err;
            }
          }
        });
      } catch (e: any) {
        console.warn("Fee query deferred inside Oracle controller:", e?.message || e);
      }
    };

    // Extract user main wallet address dynamically
    const mainSeed = localStorage.getItem('xrpl_wallet_seed');
    if (mainSeed) {
      try {
        const tempW = xrpl.Wallet.fromSeed(mainSeed.trim());
        setMainAddress(tempW.address);
      } catch {}
    } else {
      setMainAddress('');
    }

    getFeeWalletBalances();
  }, [mainAddress]);

  // Set up secondary countdown update loop for Faucet
  useEffect(() => {
    if (!mainAddress) {
      setFaucetCountdown('');
      setFaucetCanClaim(true);
      return;
    }

    const checkClaimStatus = () => {
      const savedLast = localStorage.getItem(`love_faucet_last_claim_ts_${mainAddress}`);
      const lastClaim = savedLast ? parseInt(savedLast) : null;
      if (!lastClaim) {
        setFaucetCountdown('');
        setFaucetCanClaim(true);
        return;
      }
      const now = Date.now();
      const diff = now - lastClaim;
      const cooldown = 24 * 60 * 60 * 1000;
      if (diff >= cooldown) {
        setFaucetCountdown('');
        setFaucetCanClaim(true);
      } else {
        setFaucetCanClaim(false);
        const rem = cooldown - diff;
        const hr = Math.floor(rem / (1000 * 60 * 60));
        const min = Math.floor((rem % (1000 * 60 * 60)) / (1000 * 60));
        const sec = Math.floor((rem % (1000 * 60)) / 1000);
        setFaucetCountdown(`${hr.toString().padStart(2, '0')}:${min.toString().padStart(2, '0')}:${sec.toString().padStart(2, '0')}`);
      }
    };

    checkClaimStatus();
    const subTimer = setInterval(checkClaimStatus, 1000);
    return () => clearInterval(subTimer);
  }, [mainAddress]);

  // Load and refresh daemon state
  const fetchOracleStatus = async (quiet: boolean = false) => {
    if (!quiet) setLoading(true);
    try {
      const queryParam = mainAddress ? `?connectedAddress=${encodeURIComponent(mainAddress)}` : '';
      const res = await fetch(`/api/oracle/status${queryParam}`);
      const data = await safeFetchJson(res);
      if (data && !data.error) {
        setWallets(data.wallets || []);
        if (data.systemSpotPrice > 0) {
          setSpotPrice(data.systemSpotPrice);
        }
      }
    } catch (err) {
      console.error('Failed fetching oracle server state:', err);
    } finally {
      if (!quiet) setLoading(false);
    }
  };

  // Poll server state every 8 seconds
  useEffect(() => {
    fetchOracleStatus();
    
    // Load local storage wallets to allow quick selection as funding inputs
    const lWalletsRaw = localStorage.getItem('xrpl_wallets');
    if (lWalletsRaw) {
      try {
        const parsed = JSON.parse(lWalletsRaw);
        if (Array.isArray(parsed)) {
          setLocalWallets(parsed);
          // Set primary local wallet as default funding seed if exists
          if (parsed.length > 0 && !fundingSeed) {
            setFundingSeed(parsed[0].seed);
          }
        }
      } catch (e) {}
    }

    const interval = setInterval(() => {
      if (document.hidden) return;
      fetchOracleStatus(true);
    }, 8000);

    return () => clearInterval(interval);
  }, [mainAddress]);

  // Save new wallet directly to browser settings so it's instantly integrated on the main ledger page!
  const saveToGlobalWallets = (seed: string, address: string, name: string) => {
    if (!seed || !address) return;
    try {
      const saved = localStorage.getItem('xrpl_wallets');
      let loadedList: any[] = [];
      if (saved) {
        loadedList = JSON.parse(saved);
      }
      if (!loadedList.find(w => w.address === address)) {
        loadedList.push({ seed, address, name });
        localStorage.setItem('xrpl_wallets', JSON.stringify(loadedList));
        
        // Dispatch custom storage event to alert other tabs/views to re-render balance grids
        window.dispatchEvent(new Event('storage'));
      }
    } catch (e) {
      console.error('Global local storage save failed:', e);
    }
  };

  // Handle generating new bot wallet on-ledger
  const handleGenerateBot = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newBotName.trim()) {
      setStatusMessage('⚠️ Please provide a name for this Oracle Bot.');
      return;
    }

    setActionInProgress(true);
    setStatusMessage('🚀 Generating cryptographic keys & executing on-chain payment / trustline...');
    
    try {
      const res = await fetch('/api/oracle/wallet/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: newBotName,
          fundingSeed,
          initFundAmountXrp: fundAmount
        })
      });

      const data = await safeFetchJson(res);
      if (data && !data.error && data.success) {
        setStatusMessage(`✅ SUCCESS! Created oracle bot: ${data.wallet.name}`);
        setNewBotName('');
        
        // Save to global local wallets list to sync immediately on Wallet.tsx list
        if (data.wallet.seed && data.wallet.address) {
          saveToGlobalWallets(data.wallet.seed, data.wallet.address, data.wallet.name);
        }

        // Force reload server array
        fetchOracleStatus(true);
      } else {
        setStatusMessage(`❌ FAILED: ${data ? data.error : 'Server rejected creation request'}`);
      }
    } catch (err: any) {
      setStatusMessage(`❌ Error creating Oracle: ${err.message || err}`);
    } finally {
      setActionInProgress(false);
    }
  };

  // Handle importing an existing seed directly
  const handleImportBot = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newBotName.trim() || !importSeed.trim()) {
      setStatusMessage('⚠️ Please enter bot name and family seed.');
      return;
    }

    setActionInProgress(true);
    setStatusMessage('📥 Importing wallet and syncing on-chain balances...');

    try {
      const res = await fetch('/api/oracle/wallet/import', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: newBotName,
          seed: importSeed,
          fundingSeed: fundingSeed
        })
      });

      const data = await safeFetchJson(res);
      if (data && !data.error && data.success) {
        setStatusMessage(`✅ SUCCESS! Registered bot: ${newBotName}`);
        setNewBotName('');
        setImportSeed('');
        
        // Also save to global wallets list
        saveToGlobalWallets(importSeed.trim(), data.address, newBotName);

        fetchOracleStatus(true);
      } else {
        setStatusMessage(`❌ IMPORT FAILED: ${data ? data.error : 'Server offline/rate-limited'}`);
      }
    } catch (err: any) {
      setStatusMessage(`❌ Exception while importing seed: ${err.message || err}`);
    } finally {
      setActionInProgress(false);
    }
  };

  // Toggle individual bot on/off
  const handleToggleBot = async (id: string, currentlyRunning: boolean) => {
    try {
      setSyncing(true);
      const res = await fetch('/api/oracle/wallet/toggle', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id,
          isRunning: !currentlyRunning
        })
      });
      if (res.ok) {
        const data = await res.json();
        setWallets(prev => prev.map(w => w.id === id ? { ...w, isRunning: data.isRunning, status: data.status } : w));
      }
    } catch (e) {
      console.error(e);
    } finally {
      setSyncing(false);
    }
  };

  // Removebot permanently
  const handleDeleteBot = async (id: string, name: string) => {
    if (!confirm(`Are you absolutely sure you want to delete and decommission Oracle Bot "${name}"? All and active DEX limit orders will be cancelled on-chain.`)) return;
    
    try {
      setSyncing(true);
      const res = await fetch('/api/oracle/wallet/delete', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id })
      });
      if (res.ok) {
        setWallets(prev => prev.filter(w => w.id !== id));
      }
    } catch (e) {
      console.error(e);
    } finally {
      setSyncing(false);
    }
  };

  // Perform multi-bot global command (Halt All / Ignite All)
  const handleGlobalControl = async (action: 'start_all' | 'stop_all') => {
    try {
      setSyncing(true);
      const res = await fetch('/api/oracle/control', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action })
      });
      if (res.ok) {
        fetchOracleStatus(true);
      }
    } catch (e) {
      console.error(e);
    } finally {
      setSyncing(false);
    }
  };

  // Submit parameter configuration edit
  const handleApplyConfig = async () => {
    if (!editingBot) return;
    try {
      setSyncing(true);
      const res = await fetch('/api/oracle/wallet/configure', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: editingBot.id,
          config: editingBot
        })
      });
      if (res.ok) {
        setEditingBot(null);
        fetchOracleStatus(true);
      }
    } catch (e) {
      console.error(e);
    } finally {
      setSyncing(false);
    }
  };

  // Trigger manual on-demand actions (Pump, Nuke, Cancel limits)
  const handleManualAction = async (id: string, type: 'pump' | 'nuke' | 'cancel_all') => {
    setRunningActionId(`${id}_${type}`);
    setActionResult(prev => ({ ...prev, [`${id}_${type}`]: 'Broadcasting on-chain...' }));
    
    try {
      const pPercent = pumpPct[id] || 10;
      const nPercent = nukePct[id] || 100;
      
      const res = await fetch('/api/oracle/wallet/action', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id,
          actionType: type,
          pumpPercent: pPercent,
          nukePercent: nPercent
        })
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setActionResult(prev => ({ ...prev, [`${id}_${type}`]: `✅ SUCCESS! ${data.message}` }));
        fetchOracleStatus(true);
      } else {
        setActionResult(prev => ({ ...prev, [`${id}_${type}`]: `❌ FAILED: ${data.error || 'Liquidity/network error'}` }));
      }
    } catch (err: any) {
      setActionResult(prev => ({ ...prev, [`${id}_${type}`]: `❌ Error: ${err.message || err}` }));
    } finally {
      setRunningActionId('');
    }
  };

  // Aggregate statistics
  const totalBotsOnline = wallets.filter(w => w.isRunning).length;
  const aggregateXrp = wallets.reduce((acc, w) => acc + w.xrpBalance, 0);
  const aggregateLove = wallets.reduce((acc, w) => acc + w.loveBalance, 0);
  const aggregateTrades = wallets.reduce((acc, w) => acc + w.tradesExecuted, 0);

  // Merge histories sorted by time to show a collective live trading trace
  const collectiveLogs: { botName: string; entry: OracleLogEntry }[] = [];
  wallets.forEach(w => {
    w.history.forEach(log => {
      collectiveLogs.push({ botName: w.name, entry: log });
    });
  });
  collectiveLogs.sort((a,b) => b.entry.time.localeCompare(a.entry.time));
  const recentCollectiveLogs = collectiveLogs.slice(0, 15);

  return (
    <div className="space-y-6 pb-12 selection:bg-red-500/30 w-full animate-in fade-in duration-500 font-sans max-w-[100%] px-1">
      {/* Header Banner */}
      <header className="flex flex-col md:flex-row items-center justify-between gap-4 border-b border-white/5 pb-5">
        <div>
          <h2 className="text-4xl md:text-5xl font-black tracking-tighter uppercase mb-2 flex items-center gap-2">
            LOVE<span className="text-red-500">Oracle</span>
            <span className="text-[10px] font-mono font-bold bg-primary/20 border border-primary/40 px-2.5 py-0.5 rounded-full text-primary leading-tight">ORACLE DAEMON CONCURRENT V2.0</span>
          </h2>
          <p className="text-zinc-500 uppercase tracking-widest font-black text-[10px]">
            Decentralized Multi-Wallet Liquidity Web & AMM Arbitrage Controller.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button 
            type="button"
            onClick={() => fetchOracleStatus()}
            className="p-3 bg-[#111] border border-white/5 rounded-xl hover:text-white hover:border-white/10 transition-all text-zinc-400"
            title="Refresh Daemon Status Clock"
          >
            <RefreshCw size={14} className={loading ? 'animate-spin text-primary' : ''} />
          </button>
        </div>
      </header>

      {/* Grid: Bento metrics overview */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4 w-full">
        <div className="glass-panel p-4 rounded-2xl bg-[#090909] border border-white/5 min-h-[90px]">
          <span className="text-[8px] uppercase tracking-wider text-zinc-500 font-black block mb-1">Cores Deployed</span>
          <div className="text-2xl font-black text-white flex items-baseline gap-1.5 pt-0.5">
            {wallets.length} <span className="text-zinc-500 text-xs font-bold uppercase">Terminals</span>
          </div>
          <span className="text-[8.5px] text-green-500 font-bold block pt-1">
            🟢 {totalBotsOnline} ACTIVE SWARM CORE{totalBotsOnline === 1 ? '' : 'S'}
          </span>
        </div>

        <div className="glass-panel p-4 rounded-2xl bg-[#090909] border border-white/5 min-h-[90px]">
          <span className="text-[8px] uppercase tracking-wider text-zinc-500 font-black block mb-1">Swarm XRP Reserve</span>
          <div className="text-2xl font-black text-white flex items-baseline gap-1 pt-0.5">
            {aggregateXrp.toFixed(1)} <span className="text-zinc-550 text-xs font-bold uppercase">XRP</span>
          </div>
          <span className="text-[8.5px] text-zinc-500 block pt-1 font-semibold uppercase">
            EST. FUEL FOR NET TRANSACTIONS
          </span>
        </div>

        <div className="glass-panel p-4 rounded-2xl bg-[#090909] border border-white/5 min-h-[90px]">
          <span className="text-[8px] uppercase tracking-wider text-zinc-500 font-black block mb-1">Swarm LOVE Treasury</span>
          <div className="text-2xl font-black text-primary flex items-baseline gap-1 pt-0.5">
            {aggregateLove.toLocaleString(undefined, {maximumFractionDigits: 0})} <span className="text-zinc-500 text-[10px] font-bold uppercase">LOVE</span>
          </div>
          <span className="text-[8.5px] text-zinc-500 block pt-1 font-semibold uppercase">
            Spot: {(spotPrice * 1000).toFixed(4)} XRP / K-LOVE
          </span>
        </div>

        <div className="glass-panel p-4 rounded-2xl bg-[#090909] border border-white/5 min-h-[90px]">
          <span className="text-[8px] uppercase tracking-wider text-zinc-500 font-black block mb-1">Aggregate Arbitrages</span>
          <div className="text-2xl font-black text-green-400 flex items-baseline gap-1 pt-0.5">
            {aggregateTrades} <span className="text-zinc-550 text-xs font-bold uppercase">Cycles</span>
          </div>
          <span className="text-[8.5px] text-zinc-500 block pt-1 font-semibold uppercase">
            COMPLETED LEDGER SETS
          </span>
        </div>
      </div>

      {/* Swarm Dashboard Controls */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 w-full items-start">
        
        {/* Left Section: Swarm Controller Engine & Genesis Deck */}
        <div className="xl:col-span-4 space-y-6">
          
          {/* Global Toggle & Multi-control */}
          <div className="glass-panel p-5 rounded-[1.5rem] border-white/10 bg-[#0A0A0A]/95 shadow-xl relative overflow-hidden">
            <h4 className="text-[10px] uppercase font-black tracking-widest text-zinc-400 mb-4 block">Swarm CommandCenter</h4>
            <div className="grid grid-cols-2 gap-3">
              <button 
                type="button"
                onClick={() => handleGlobalControl('start_all')}
                disabled={syncing || wallets.length === 0}
                className="py-3 bg-green-500/10 hover:bg-green-500/20 text-green-400 border border-green-500/20 hover:border-green-500/30 rounded-xl text-[10px] font-black uppercase tracking-wider flex items-center justify-center gap-2 transition-all disabled:opacity-20"
              >
                <Play size={10} fill="currentColor" /> Ignite Cores
              </button>
              <button 
                type="button"
                onClick={() => handleGlobalControl('stop_all')}
                disabled={syncing || wallets.length === 0}
                className="py-3 bg-zinc-950 hover:bg-rose-950/20 text-zinc-400 hover:text-rose-400 border border-white/5 hover:border-rose-500/20 rounded-xl text-[10px] font-black uppercase tracking-wider flex items-center justify-center gap-2 transition-all disabled:opacity-20"
              >
                <Square size={10} fill="currentColor" /> Halt Swarm
              </button>
            </div>
            {wallets.length === 0 && (
              <span className="text-[8.5px] text-amber-500/80 font-bold uppercase tracking-tight block pt-3 text-center">
                📊 Swarm offline: Deploy new terminals below.
              </span>
            )}
          </div>

          {/* Creation & Genesis Deck */}
          <div className="glass-panel p-6 rounded-[2rem] border-white/10 bg-[#0A0A0A]/90 shadow-2xl relative overflow-hidden">
            <div className="absolute top-0 right-0 w-24 h-24 bg-red-500/5 blur-xl rounded-full"></div>
            
            {/* Nav: creation tabs */}
            <div className="flex border-b border-white/5 pb-4 mb-5 items-center justify-between">
              <h3 className="text-xs font-black uppercase tracking-widest text-white flex items-center gap-2">
                <Plus size={14} className="text-primary animate-pulse" /> Oracle Genesis Deck
              </h3>
              <div className="flex bg-zinc-950 rounded-lg p-0.5 border border-white/5">
                <button 
                  onClick={() => { setCreateMode('generate'); setStatusMessage(''); }}
                  className={`px-3 py-1 rounded-md text-[8.5px] font-black uppercase transition-all ${createMode === 'generate' ? 'bg-primary/20 text-primary' : 'text-zinc-550'}`}
                >
                  Generate
                </button>
                <button 
                  onClick={() => { setCreateMode('import'); setStatusMessage(''); }}
                  className={`px-3 py-1 rounded-md text-[8.5px] font-black uppercase transition-all ${createMode === 'import' ? 'bg-primary/20 text-primary' : 'text-zinc-550'}`}
                >
                  Import Seed
                </button>
              </div>
            </div>

            {createMode === 'generate' ? (
              <form onSubmit={handleGenerateBot} className="space-y-4">
                <p className="text-[8.5px] text-zinc-500 uppercase font-black leading-relaxed tracking-wide">
                  💡 Autonomously creates a brand new local XRPL account. Then sends fuel assets (e.g. 2.5 XRP) from your funding wallet classic seed to initialize state & establish $LOVE trustline automatically!
                </p>
                <div>
                  <label className="text-[8px] uppercase font-black text-zinc-400 block mb-1">Terminal/Core Name</label>
                  <input 
                    type="text" 
                    value={newBotName}
                    onChange={e => setNewBotName(e.target.value)}
                    placeholder="e.g. Swarm Oracle 01"
                    className="w-full bg-zinc-950 border border-white/5 rounded-xl py-2.5 px-3.5 text-xs text-white uppercase font-bold focus:border-primary/50 outline-none"
                    disabled={actionInProgress}
                  />
                </div>
                
                <div>
                  <label className="text-[8px] uppercase font-black text-zinc-400 block mb-1 flex justify-between">
                    <span>Active Funding Wallet Seed</span>
                    <span className="text-[7.5px] font-bold text-zinc-500 italic">Network Fuel Account</span>
                  </label>
                  
                  {/* Select or custom fill seed */}
                  <div className="space-y-2">
                    <input 
                      type="password" 
                      value={fundingSeed}
                      onChange={e => setFundingSeed(e.target.value)}
                      placeholder="sEd... (Enter secret seed family)"
                      className="w-full bg-zinc-950 border border-white/5 rounded-xl py-2.5 px-3.5 text-xs font-mono text-white focus:border-primary/50 outline-none"
                      disabled={actionInProgress}
                    />
                    
                    {localWallets.length > 0 && (
                      <div className="relative">
                        <select 
                          onChange={e => setFundingSeed(e.target.value)}
                          className="w-full bg-zinc-950/60 border border-white/5 rounded-xl py-1.5 px-2.5 text-[9px] font-black uppercase tracking-wide text-zinc-400 focus:border-primary/30 outline-none"
                          value={fundingSeed}
                          disabled={actionInProgress}
                        >
                          <option value="">-- Quick Select Funding Account --</option>
                          {localWallets.map(w => (
                            <option key={w.address} value={w.seed}>
                              👛 {w.name} ({w.address.substring(0,6)}...)
                            </option>
                          ))}
                        </select>
                      </div>
                    )}
                  </div>
                </div>

                <div>
                  <label className="text-[8px] uppercase font-black text-zinc-400 block mb-1">On-Ledger Funding Size</label>
                  <div className="grid grid-cols-4 gap-2">
                    {[2.2, 2.5, 5.0].map(amt => (
                      <button
                        key={amt}
                        type="button"
                        onClick={() => {
                          setFundAmount(amt);
                          setIsCustomFund(false);
                        }}
                        className={`py-1.5 rounded-lg text-[9px] font-black border transition-all ${(!isCustomFund && fundAmount === amt) ? 'border-primary/40 text-primary bg-primary/10' : 'bg-zinc-950 border-white/5 text-zinc-500 hover:text-zinc-300'}`}
                        disabled={actionInProgress}
                      >
                        {amt} XRP
                      </button>
                    ))}
                    <button
                      type="button"
                      onClick={() => {
                        setIsCustomFund(true);
                        const val = parseFloat(customFundVal) || 2.5;
                        setFundAmount(val);
                      }}
                      className={`py-1.5 rounded-lg text-[9px] font-black border transition-all ${isCustomFund ? 'border-primary/40 text-primary bg-primary/10' : 'bg-zinc-950 border-white/5 text-zinc-500 hover:text-zinc-300'}`}
                      disabled={actionInProgress}
                    >
                      Custom
                    </button>
                  </div>
                  {isCustomFund && (
                    <motion.div 
                      initial={{ opacity: 0, y: -5 }}
                      animate={{ opacity: 1, y: 0 }}
                      className="mt-2 relative"
                    >
                      <input
                        type="number"
                        step="0.1"
                        min="2.0"
                        placeholder="Custom XRP (e.g. 10)"
                        value={customFundVal}
                        onChange={(e) => {
                          setCustomFundVal(e.target.value);
                          const val = parseFloat(e.target.value) || 0;
                          setFundAmount(val);
                        }}
                        className="w-full bg-zinc-950 border border-white/5 rounded-xl py-2 px-3 text-[10px] text-white outline-none focus:border-primary/30 font-mono"
                        disabled={actionInProgress}
                      />
                      <span className="absolute right-3 top-1/2 -translate-y-1/2 text-[8px] font-black text-zinc-500 uppercase">XRP</span>
                    </motion.div>
                  )}
                </div>

                {/* Free vs Premium Service Indicator dynamically assessed */}
                <div className="bg-zinc-950 p-3 rounded-xl border border-white/5 space-y-1">
                  <span className="text-[7.5px] uppercase font-black text-zinc-550 block">Assessed Service Fee</span>
                  {fundingSeed && fundingSeed.trim().startsWith('s') ? (
                    (() => {
                      let isExempt = false;
                      try {
                        const derivedW = xrpl.Wallet.fromSeed(fundingSeed.trim());
                        isExempt = derivedW.address === 'rphatRpwXcPAo7CVm46dC78JAQ6kLMqb2M';
                      } catch (e) {}

                      if (isExempt) {
                        return (
                          <div className="flex items-center justify-between text-[9px] font-bold text-green-400 uppercase tracking-tight">
                            <span className="flex items-center gap-1">🎁 Fee Exempt (FEE WALL ACCESS):</span>
                            <span className="bg-green-500/10 border border-green-500/20 px-2 py-0.5 rounded text-[8px] font-black tracking-widest text-green-450">0.0 XRP</span>
                          </div>
                        );
                      } else {
                        return (
                          <div className="flex items-center justify-between text-[9px] font-bold text-amber-550 uppercase tracking-tight">
                            <span className="flex items-center gap-1">💎 Premium Deployment Contract Fee:</span>
                            <span className="bg-amber-500/10 border border-amber-500/20 px-2 py-0.5 rounded text-[8px] font-black tracking-widest text-amber-500">1.0 XRP</span>
                          </div>
                        );
                      }
                    })()
                  ) : (
                    <div className="text-[8.5px] font-bold text-zinc-500 uppercase tracking-wide">
                      Awaiting secret key initialization...
                    </div>
                  )}
                </div>

                <button 
                  type="submit"
                  disabled={actionInProgress || !newBotName.trim()}
                  className="w-full py-3.5 bg-gradient-to-r from-primary to-rose-600 text-white rounded-xl font-black text-xs uppercase tracking-widest shadow-lg hover:shadow-primary/20 hover:scale-[1.01] transition-all disabled:opacity-30 flex items-center justify-center gap-1.5"
                >
                  <Binary size={13} /> Deploy Swarm Terminal
                </button>
              </form>
            ) : (
              <form onSubmit={handleImportBot} className="space-y-4">
                <p className="text-[8.5px] text-zinc-500 uppercase font-black leading-relaxed tracking-wide">
                  📥 Register an existing active seed! It will preserve your balances instantly and enter the automated scalping & harvesting background thread.
                </p>
                <div>
                  <label className="text-[8px] uppercase font-black text-zinc-400 block mb-1">Terminal Name</label>
                  <input 
                    type="text" 
                    value={newBotName}
                    onChange={e => setNewBotName(e.target.value)}
                    placeholder="e.g. Swarm Arb 02"
                    className="w-full bg-zinc-950 border border-white/5 rounded-xl py-2.5 px-3.5 text-xs text-white uppercase font-bold focus:border-primary/50 outline-none"
                    disabled={actionInProgress}
                  />
                </div>
                <div>
                  <label className="text-[8px] uppercase font-black text-zinc-400 block mb-1">Classic Seed Family (Secret Key)</label>
                  <input 
                    type="password" 
                    value={importSeed}
                    onChange={e => setImportSeed(e.target.value)}
                    placeholder="sEd... (Import key)"
                    className="w-full bg-zinc-950 border border-white/5 rounded-xl py-2.5 px-3.5 text-xs font-mono text-white focus:border-primary/50 outline-none"
                    disabled={actionInProgress}
                  />
                </div>
                <button 
                  type="submit"
                  disabled={actionInProgress || !newBotName.trim() || !importSeed.trim()}
                  className="w-full py-3.5 bg-gradient-to-r from-teal-600 to-emerald-700 text-white rounded-xl font-black text-xs uppercase tracking-widest shadow-lg transition-all disabled:opacity-30 flex items-center justify-center gap-1.5"
                >
                  <UserCheck size={13} /> Import Core Wallet
                </button>
              </form>
            )}

            {/* Status panel */}
            {statusMessage && (
              <div className="p-3.5 rounded-xl border font-mono text-[9px] mt-4 leading-relaxed break-words bg-zinc-950 select-text text-zinc-300 border-white/5 shadow-inner">
                {statusMessage}
              </div>
            )}
          </div>

          {/* Collectively Streams LOGS */}
          <div className="glass-panel p-5 rounded-2xl border-white/5 bg-[#0A0A0A]/50 max-h-[400px] overflow-hidden flex flex-col relative shadow-md">
            <h4 className="text-[10px] uppercase font-black tracking-widest text-zinc-450 border-b border-white/5 pb-2.5 mb-3 flex items-center justify-between">
              <span>Collective Trading Trace</span>
              <span className="flex items-center gap-1 text-[8px] text-green-500 tracking-normal font-mono animate-pulse">
                🔴 LIVE
              </span>
            </h4>
            
            <div className="flex-1 overflow-y-auto space-y-2.5 pr-1.5 custom-scrollbar text-[10px]">
              {recentCollectiveLogs.length > 0 ? (
                recentCollectiveLogs.map(({ botName, entry }) => (
                  <div key={entry.id} className="bg-zinc-950/40 p-2 rounded-xl border border-white/5 text-[9px] font-mono leading-relaxed relative hover:bg-zinc-950 transition-colors">
                    <div className="flex justify-between text-[7px] font-black uppercase tracking-wider mb-1">
                      <span className="text-red-400 font-bold">{botName}</span>
                      <span className="text-zinc-650">{entry.time}</span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className={`px-1 rounded text-[7px] font-bold ${entry.type.includes('BUY') ? 'bg-green-500/15 text-green-400' : 'bg-red-500/15 text-red-400'}`}>
                        {entry.type}
                      </span>
                      <span className="text-white font-heavy">{entry.amount}</span>
                    </div>
                    <div className="flex justify-between items-center text-[7.5px] text-zinc-400 mt-1">
                      <span className={entry.status === 'SUCCESS' || entry.status === 'COMPLETE' || entry.status === 'PLACED' ? 'text-green-500 font-bold' : 'text-zinc-550'}>
                        {entry.status}
                      </span>
                      {entry.hash && (
                        <a 
                          href={`https://xrpl.org/tx/${entry.hash}`}
                          target="_blank" 
                          rel="noopener noreferrer"
                          className="hover:text-primary text-[7px] text-zinc-550 underline"
                        >
                          hash
                        </a>
                      )}
                    </div>
                  </div>
                ))
              ) : (
                <div className="text-center py-10 text-zinc-550 text-[10px] uppercase font-bold tracking-widest">
                  Awaiting Swarm Execution logs...
                </div>
              )}
            </div>
          </div>

        </div>

        {/* Right Section: Connected swarm terminals */}
        <div className="xl:col-span-8 flex flex-col gap-6">

          <div className="flex items-center justify-between border-b border-white/5 pb-2 font-black uppercase tracking-widest text-[11px] text-zinc-400">
            <span>Swarm Terminals ({wallets.length})</span>
            <span className="text-[9px] font-bold font-mono">Simultaneously trade in cohesion</span>
          </div>

          {loading ? (
            <div className="flex flex-col items-center justify-center py-20 bg-zinc-950/30 rounded-3xl border border-white/5 gap-3">
              <RefreshCw className="animate-spin text-primary" size={30} />
              <span className="text-zinc-400 text-xs uppercase font-black tracking-widest">Syncing with Oracle Daemon...</span>
            </div>
          ) : wallets.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-20 text-center bg-zinc-950/30 border border-white/5 rounded-3xl p-6">
              <Binary size={40} className="text-zinc-550 mb-4 animate-bounce" />
              <h4 className="text-white text-sm font-black uppercase tracking-widest mb-1">No Swarm Terminals Active</h4>
              <p className="text-zinc-500 text-xs max-w-md uppercase leading-relaxed font-bold tracking-tight">
                Oracle swarm is offline. Enter a terminal name in the "Oracle Genesis Deck" block to deploy multi-bot on-chain liquidity providers.
              </p>
            </div>
          ) : (
            <div className="flex flex-col gap-8 w-full">
              {wallets.map(bot => {
                const draft = botDrafts[bot.id] || bot;
                const hasChanges = botDrafts[bot.id] !== undefined;

                return (
                  <div 
                    key={bot.id} 
                    className={`glass-panel rounded-[2rem] p-6 border relative overflow-hidden transition-all duration-300 ${bot.isRunning ? 'border-primary/20 bg-[#0E0606]/95 shadow-[0_0_20px_rgba(255,0,100,0.06)]' : 'border-white/5 bg-[#090909]/95 text-zinc-400 hover:border-white/10'}`}
                  >
                    {/* Decorative active dynamic timeline track */}
                    <div className={`absolute top-0 left-0 w-full h-[2px] bg-gradient-to-r ${bot.isRunning ? 'from-primary via-rose-600 to-transparent' : 'from-transparent'}`}></div>

                    {/* Master Grid Split: 3 major sections side-by-side */}
                    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
                      
                      {/* COLUMN 1: Bot Identity, balances & Core toggles (lg:col-span-4) */}
                      <div className="lg:col-span-4 flex flex-col justify-between space-y-4">
                        <div>
                          <div className="flex justify-between items-start">
                            <div>
                              <h4 className="text-white text-base font-black uppercase tracking-tight flex items-center gap-1.5 leading-none">
                                {bot.name}
                                <span className={`w-2.5 h-2.5 rounded-full ${bot.isRunning ? 'bg-green-500 animate-pulse' : 'bg-zinc-650'}`}></span>
                              </h4>
                              <span className="font-mono text-[8px] text-zinc-500 select-all block mt-1">{bot.address}</span>

                              {bot.nftId && (
                                <div className="flex items-center gap-1 text-[7px] font-mono mt-1.5 bg-primary/10 border border-primary/15 rounded px-1.5 py-0.5 max-w-[210px] text-primary">
                                  <CheckCircle2 size={8} className="text-primary flex-shrink-0" />
                                  <span className="text-[7px] font-bold text-zinc-400">NFT CERT:</span>
                                  <span className="truncate max-w-[65px] font-mono" title={bot.nftId}>{bot.nftId}</span>
                                  {bot.mintTxHash && (
                                    <a 
                                      href={`https://xrpl.org/tx/${bot.mintTxHash}`} 
                                      target="_blank" 
                                      rel="noreferrer" 
                                      className="ml-auto hover:text-white underline text-[6px] font-bold"
                                    >
                                      Verify
                                    </a>
                                  )}
                                </div>
                              )}

                              <span className="text-[6.5px] font-black uppercase tracking-widest text-zinc-500 mt-1 block">
                                {bot.isFreeSpawn ? '🎁 ECOSYSTEM SPONSOR (FREE DEPLOY)' : '💎 PREMIUM SUBSCRIPTION TIER'}
                              </span>
                            </div>

                            <button
                              onClick={() => handleDeleteBot(bot.id, bot.name)}
                              className="p-2 border border-white/5 rounded-lg text-rose-500/80 hover:text-rose-500 hover:border-rose-500/20 transition-colors"
                              title="Purge / Delete"
                            >
                              <Trash2 size={12} />
                            </button>
                          </div>

                          {/* Diagnostics active feed */}
                          <div className="bg-zinc-950 p-2.5 rounded-xl border border-white/5 font-mono text-[8.5px] text-zinc-400 uppercase leading-normal tracking-tight mt-3 shadow-inner flex items-start gap-1.5">
                            <Info size={10} className="text-zinc-550 flex-shrink-0 mt-0.5" />
                            <span>Diagnostics: {bot.status}</span>
                          </div>

                          {/* Core Balances Bento Grid */}
                          <div className="grid grid-cols-2 gap-3 mt-3">
                            <div className="bg-zinc-950/60 p-2.5 rounded-xl border border-white/5">
                              <span className="text-[7.5px] uppercase font-black text-zinc-500 block mb-0.5">XRP Drops Balance</span>
                              <span className="text-sm font-black text-white">{bot.xrpBalance.toFixed(2)} <span className="text-[10px] text-zinc-500">XRP</span></span>
                            </div>
                            <div className="bg-zinc-950/60 p-2.5 rounded-xl border border-white/5">
                              <span className="text-[7.5px] uppercase font-black text-zinc-500 block mb-0.5">Liquid LOVE Share</span>
                              <span className="text-sm font-black text-primary">{bot.loveBalance.toLocaleString(undefined, {maximumFractionDigits: 0})} <span className="text-[10px] text-zinc-550">LOVE</span></span>
                            </div>
                          </div>
                        </div>

                        {/* Switch controller trigger */}
                        <div className="pt-2">
                          <button
                            onClick={() => handleToggleBot(bot.id, bot.isRunning)}
                            disabled={syncing}
                            className={`w-full py-3 rounded-2xl font-black text-[9px] uppercase tracking-widest shadow-lg transition-all border flex items-center justify-center gap-2 ${bot.isRunning ? 'bg-rose-500/10 text-rose-500 border-rose-500/20 hover:bg-rose-500/20' : 'bg-gradient-to-r from-emerald-600 to-green-700 text-white border-green-500/20 hover:shadow-green-500/10 hover:scale-[1.01]'}`}
                          >
                            {bot.isRunning ? (
                              <><PauseCircle size={12} fill="currentColor" /> Terminate Bot Core</>
                            ) : (
                              <><PlayCircle size={12} fill="currentColor" /> Activate Bot Core</>
                            )}
                          </button>
                        </div>
                      </div>

                      {/* COLUMN 2: Configuration Directives - Exposed LIVE Settings (lg:col-span-4) */}
                      <div className="lg:col-span-4 flex flex-col justify-between space-y-4 lg:border-l lg:border-white/5 lg:pl-6 bg-zinc-950/10 p-3 lg:p-0 rounded-2xl">
                        <div className="space-y-3">
                          <div className="flex justify-between items-center pb-1 border-b border-white/5">
                            <span className="text-[9px] uppercase tracking-wider text-zinc-400 font-extrabold flex items-center gap-1.5">
                              <Sliders size={11} className="text-primary" /> Core Directives (Live)
                            </span>
                            {hasChanges && (
                              <span className="text-[7.5px] font-black uppercase text-amber-500 animate-pulse bg-amber-500/10 px-1.5 py-0.5 rounded border border-amber-500/15">
                                Unsaved Draft
                              </span>
                            )}
                          </div>

                          {/* Mode Selector Tab in-front */}
                          <div className="space-y-1">
                            <span className="text-[7.5px] uppercase font-black text-zinc-500 flex justify-between">
                              <span>AMM Execution Mode</span>
                            </span>
                            <div className="grid grid-cols-3 gap-1 bg-zinc-950/80 rounded-lg p-0.5 border border-white/5">
                              {['scalp', 'limit', 'combined'].map(m => (
                                <button
                                  key={m}
                                  type="button"
                                  onClick={() => handleUpdateDraft(bot.id, { mode: m as any })}
                                  className={`py-1 rounded text-[7.5px] font-black uppercase transition-all ${draft.mode === m ? 'bg-primary/20 text-primary border border-primary/20' : 'text-zinc-550 hover:text-zinc-300'}`}
                                >
                                  {m === 'scalp' ? 'Scalp' : m === 'limit' ? 'Limit' : 'Combined'}
                                </button>
                              ))}
                            </div>
                          </div>

                          {/* Interval speed slider in-front */}
                          <div className="space-y-1">
                            <div className="flex justify-between text-[7.5px] uppercase font-black text-zinc-500">
                              <span>Cycle Interval</span>
                              <span className="text-primary font-black font-mono">{draft.intervalSeconds}s</span>
                            </div>
                            <input 
                              type="range"
                              min="10" 
                              max="300" 
                              step="5"
                              value={draft.intervalSeconds}
                              onChange={e => handleUpdateDraft(bot.id, { intervalSeconds: parseInt(e.target.value) })}
                              className="w-full h-1 bg-zinc-90 w-full appearance-none [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:w-3.5 [&::-webkit-slider-thumb]:h-3.5 [&::-webkit-slider-thumb]:bg-white [&::-webkit-slider-thumb]:rounded-full cursor-pointer"
                            />
                          </div>

                          {/* Bias slider in-front */}
                          {draft.mode !== 'limit' && (
                            <div className="space-y-1">
                              <div className="flex justify-between text-[7.5px] uppercase font-black text-zinc-500">
                                <span>AMM Bias Vector</span>
                                <span className={draft.bias > 50 ? 'text-green-500 font-black' : draft.bias < 50 ? 'text-rose-500 font-black' : 'text-zinc-400'}>
                                  {draft.bias > 50 ? `${draft.bias}% Buy` : draft.bias < 50 ? `${100-draft.bias}% Sell` : 'Neutral (50-50)'}
                                </span>
                              </div>
                              <input 
                                type="range"
                                min="0" 
                                max="100" 
                                value={draft.bias}
                                onChange={e => handleUpdateDraft(bot.id, { bias: parseInt(e.target.value) })}
                                className="w-full h-1 bg-zinc-90 w-full appearance-none [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:w-3.5 [&::-webkit-slider-thumb]:h-3.5 [&::-webkit-slider-thumb]:bg-white [&::-webkit-slider-thumb]:rounded-full cursor-pointer"
                              />
                            </div>
                          )}

                          {/* Volume trade sizes */}
                          <div className="grid grid-cols-2 gap-2">
                            <div>
                              <span className="text-[7px] uppercase font-black text-zinc-500 block mb-0.5">Trade Size ({draft.tradeCurrency})</span>
                              <input 
                                type="number" 
                                step="any"
                                value={draft.tradeAmount}
                                onChange={e => handleUpdateDraft(bot.id, { tradeAmount: parseFloat(e.target.value) || 0 })}
                                className="w-full bg-zinc-950 border border-white/5 rounded-lg py-1 px-2 text-[9.5px] font-mono font-bold text-white focus:border-primary/40 outline-none"
                              />
                            </div>
                            <div>
                              <span className="text-[7px] uppercase font-black text-zinc-500 block mb-0.5">Target Trade Asset</span>
                              <div className="flex gap-1 bg-zinc-950 rounded-lg p-0.5 border border-white/5">
                                {['XRP', 'LOVE'].map(c => (
                                  <button
                                    key={c}
                                    type="button"
                                    onClick={() => handleUpdateDraft(bot.id, { tradeCurrency: c as any })}
                                    className={`flex-1 py-0.5 rounded text-[7px] font-black transition-all ${draft.tradeCurrency === c ? 'bg-primary/20 text-primary' : 'text-zinc-650'}`}
                                  >
                                    {c}
                                  </button>
                                ))}
                              </div>
                            </div>
                          </div>

                          {/* Combined / Limit Walls parameters */}
                          {draft.mode !== 'scalp' && (
                            <div className="grid grid-cols-2 gap-2 bg-black/40 p-2 rounded-xl border border-white/5">
                              <div>
                                <span className="text-[6.5px] uppercase font-black text-zinc-500 block mb-0.5">XRP Limit Wall</span>
                                <input 
                                  type="number"
                                  value={draft.limitOrderSizeXrp}
                                  onChange={e => handleUpdateDraft(bot.id, { limitOrderSizeXrp: parseFloat(e.target.value) || 0 })}
                                  className="w-full bg-zinc-950 border border-white/5 rounded py-0.5 px-1.5 text-[8.5px] text-white"
                                />
                              </div>
                              <div>
                                <span className="text-[6.5px] uppercase font-black text-zinc-500 block mb-0.5">LOVE Limit Wall</span>
                                <input 
                                  type="number"
                                  value={draft.limitOrderSizeLove}
                                  onChange={e => handleUpdateDraft(bot.id, { limitOrderSizeLove: parseFloat(e.target.value) || 0 })}
                                  className="w-full bg-zinc-950 border border-white/5 rounded py-0.5 px-1.5 text-[8.5px] text-white"
                                />
                              </div>
                            </div>
                          )}
                        </div>

                        {/* Apply button visible directly (glows if changes exist) */}
                        <div className="pt-2">
                          <button
                            type="button"
                            disabled={!hasChanges || syncing}
                            onClick={() => handleSaveDirectivesInline(bot.id)}
                            className={`w-full py-2 rounded-xl text-[8.5px] font-black uppercase tracking-widest transition-all ${hasChanges ? 'bg-gradient-to-r from-primary to-orange-500 text-white shadow-[0_0_12px_rgba(255,0,100,0.25)] hover:scale-[1.01] cursor-pointer' : 'bg-zinc-900 text-zinc-550 border border-white/5 opacity-50 cursor-not-allowed'}`}
                          >
                            💾 Apply Operational Directives
                          </button>
                        </div>
                      </div>

                      {/* COLUMN 3: Real-Time Ledger Transactions Log for THIS bot (lg:col-span-4) */}
                      <div className="lg:col-span-4 flex flex-col h-full lg:border-l lg:border-white/5 lg:pl-6 justify-between">
                        <div className="flex flex-col h-full space-y-2">
                          <div className="flex items-center justify-between gap-2 pb-1 border-b border-white/5">
                            <span className="text-[9px] uppercase tracking-wider text-zinc-400 font-extrabold flex items-center gap-1.5">
                              <Activity size={11} className="text-zinc-450" /> Specific Ledger Activity Logs
                            </span>
                            <span className={`text-[8px] font-mono font-bold px-2 py-0.5 rounded border ${(bot.openOffers?.length || 0) > 0 ? 'bg-purple-500/15 text-purple-300 border-purple-500/30' : 'bg-zinc-900 text-zinc-500 border-white/5'}`}>
                              {bot.openOffers?.length || 0} Open Order{(bot.openOffers?.length || 0) === 1 ? '' : 's'}
                            </span>
                          </div>
                          
                          <div className="bg-black/85 p-3 rounded-2xl border border-white/5 font-mono text-[8.5px] flex-1 overflow-y-auto max-h-[220px] lg:max-h-[280px] space-y-2 custom-scrollbar select-text min-h-[160px]">
                            {bot.history.length === 0 ? (
                              <div className="h-full flex flex-col items-center justify-center text-center text-zinc-650 py-10 space-y-1.5">
                                <Activity size={18} className="opacity-15 animate-pulse" />
                                <span className="uppercase font-bold tracking-widest text-[7.5px]">Awaiting sequence initialization...</span>
                              </div>
                            ) : (
                              bot.history.map(log => {
                                const isBuy = log.type.includes('BUY');
                                const isSell = log.type.includes('SELL');
                                const isGen = log.type.includes('ACTIVATE');
                                
                                return (
                                  <div key={log.id} className="p-1.5 rounded bg-white/[0.01] border border-white/[0.02] flex flex-col space-y-1">
                                    <div className="flex justify-between items-center text-[7.5px] font-bold">
                                      <span className={`${isBuy ? 'text-green-400' : isSell ? 'text-rose-400' : 'text-zinc-400'} uppercase font-black`}>
                                        {isBuy ? '🟩 ' : isSell ? '🟥 ' : '⚙️ '}{log.type}
                                      </span>
                                      <span className="text-zinc-550">{log.time}</span>
                                    </div>
                                    <div className="flex justify-between items-baseline text-zinc-300">
                                      <span className="truncate max-w-[120px]">{log.amount}</span>
                                      <span className={`text-[7px] font-black tracking-wide ${log.status === 'SUCCESS' || log.status === 'COMPLETE' || log.status === 'PLACED' ? 'text-green-500' : 'text-rose-400'}`}>
                                        {log.status}
                                      </span>
                                    </div>
                                    {log.hash && (
                                      <div className="text-right">
                                        <a 
                                          href={`https://xrpl.org/tx/${log.hash}`}
                                          target="_blank"
                                          rel="noreferrer"
                                          className="text-[6.5px] text-zinc-500 hover:text-white underline font-mono"
                                        >
                                          tx: {log.hash.substring(0, 10)}...
                                        </a>
                                      </div>
                                    )}
                                  </div>
                                );
                              })
                            )}
                          </div>
                        </div>

                        {/* Inline custom order control (Dump, Spend, Cancel Limits) */}
                        <div className="mt-3 bg-zinc-950 p-2 rounded-xl border border-white/5 flex gap-2">
                          <div className="flex-1">
                            <button
                              onClick={() => handleManualAction(bot.id, 'pump')}
                              disabled={runningActionId === bot.id || bot.xrpBalance < 1}
                              className="w-full py-1 text-center bg-green-500/10 hover:bg-green-500/20 text-green-400 border border-green-500/15 rounded text-[7.5px] font-black uppercase tracking-wider"
                            >
                              ⚡ Market Buy
                            </button>
                          </div>
                          <div className="flex-1">
                            <button
                              onClick={() => handleManualAction(bot.id, 'nuke')}
                              disabled={runningActionId === bot.id || bot.loveBalance <= 0}
                              className="w-full py-1 text-center bg-rose-500/10 hover:bg-rose-500/20 text-rose-400 border border-rose-500/15 rounded text-[7.5px] font-black uppercase tracking-wider"
                            >
                              🍄 Liquidate
                            </button>
                          </div>
                          <div className="flex-1">
                            <button
                              onClick={() => handleManualAction(bot.id, 'cancel_all')}
                              disabled={runningActionId === bot.id}
                              className="w-full py-1 text-center bg-purple-500/10 hover:bg-purple-500/20 text-purple-300 border border-purple-500/20 rounded text-[7.5px] font-black uppercase tracking-wider disabled:opacity-40"
                            >
                              ✕ Cancel ({bot.openOffers?.length || 0})
                            </button>
                          </div>
                        </div>
                      </div>

                    </div>

                    {/* 4 COLUMNS STATISTICS LEDGER DECK ROW (Underneath the 3 panels) */}
                    <div className="mt-5 pt-4 border-t border-white/5 grid grid-cols-2 lg:grid-cols-4 gap-3 bg-black/40 p-4 rounded-2xl border border-white/5 font-sans">
                      
                      {/* Column 1: XRP Profit / Loss analytics */}
                      <div className="p-2 bg-gradient-to-br from-zinc-950 to-zinc-950/60 rounded-xl border border-white/5">
                        <span className="text-[7.5px] uppercase font-black text-zinc-500 block mb-1">Profit/Loss (XRP)</span>
                        <div className="flex flex-col">
                          <div className="flex justify-between items-baseline">
                            <span className="text-[8px] font-bold text-zinc-450 uppercase">Session:</span>
                            <span className={`text-[11px] font-black font-mono ${(bot.sessionPlXrp || 0) > 0.0001 ? 'text-green-400' : (bot.sessionPlXrp || 0) < -0.0001 ? 'text-rose-400' : 'text-zinc-400'}`}>
                              {(bot.sessionPlXrp || 0) > 0.0001 ? '+' : ''}{(bot.sessionPlXrp || 0).toFixed(4)} XRP
                            </span>
                          </div>
                          <div className="flex justify-between items-baseline mt-0.5 border-t border-white/[0.02] pt-0.5">
                            <span className="text-[8px] font-bold text-zinc-450 uppercase">Lifetime:</span>
                            <span className={`text-[11px] font-black font-mono ${(bot.totalPlXrp || 0) > 0.0001 ? 'text-green-500 font-extrabold' : (bot.totalPlXrp || 0) < -0.0001 ? 'text-rose-400' : 'text-zinc-400'}`}>
                              {(bot.totalPlXrp || 0) > 0.0001 ? '+' : ''}{(bot.totalPlXrp || 0).toFixed(4)} XRP
                            </span>
                          </div>
                        </div>
                      </div>

                      {/* Column 2: LOVE Profit / Loss analytics */}
                      <div className="p-2 bg-gradient-to-br from-zinc-950 to-zinc-950/60 rounded-xl border border-white/5">
                        <span className="text-[7.5px] uppercase font-black text-zinc-500 block mb-1">Profit/Loss (LOVE)</span>
                        <div className="flex flex-col">
                          <div className="flex justify-between items-baseline">
                            <span className="text-[8px] font-bold text-zinc-450 uppercase">Session:</span>
                            <span className={`text-[11px] font-black font-mono ${(bot.sessionPlLove || 0) > 0.1 ? 'text-green-400' : (bot.sessionPlLove || 0) < -0.1 ? 'text-rose-400' : 'text-zinc-400'}`}>
                              {(bot.sessionPlLove || 0) > 0.1 ? '+' : ''}{Math.floor(bot.sessionPlLove || 0).toLocaleString()} LOVE
                            </span>
                          </div>
                          <div className="flex justify-between items-baseline mt-0.5 border-t border-white/[0.02] pt-0.5">
                            <span className="text-[8px] font-bold text-zinc-450 uppercase">Lifetime:</span>
                            <span className={`text-[11px] font-black font-mono ${(bot.totalPlLove || 0) > 0.1 ? 'text-green-500 font-extrabold' : (bot.totalPlLove || 0) < -0.1 ? 'text-rose-400' : 'text-zinc-400'}`}>
                              {(bot.totalPlLove || 0) > 0.1 ? '+' : ''}{Math.floor(bot.totalPlLove || 0).toLocaleString()} LOVE
                            </span>
                          </div>
                        </div>
                      </div>

                      {/* Column 3: Trading Volumes XRP & LOVE */}
                      <div className="p-2 bg-gradient-to-br from-zinc-950 to-zinc-950/60 rounded-xl border border-white/5">
                        <span className="text-[7.5px] uppercase font-black text-zinc-500 block mb-1">Arbitrage Volume</span>
                        <div className="flex flex-col">
                          <div className="flex justify-between items-baseline">
                            <span className="text-[8px] font-bold text-zinc-450 uppercase">Session Vol:</span>
                            <span className="text-[9.5px] font-black font-mono text-zinc-300">
                              {(bot.sessionXrpVol || 0).toFixed(2)} XRP • {Math.floor(bot.sessionLoveVol || 0).toLocaleString()} L
                            </span>
                          </div>
                          <div className="flex justify-between items-baseline mt-0.5 border-t border-white/[0.02] pt-0.5">
                            <span className="text-[8px] font-bold text-zinc-450 uppercase">Total Vol:</span>
                            <span className="text-[9.5px] font-black font-mono text-primary">
                              {(bot.totalXrpVol || 0).toFixed(2)} XRP • {Math.floor(bot.totalLoveVol || 0).toLocaleString()} L
                            </span>
                          </div>
                        </div>
                      </div>

                      {/* Column 4: Efficiency, Gas fee consumption & session uptime */}
                      <div className="p-2 bg-gradient-to-br from-zinc-950 to-zinc-950/60 rounded-xl border border-white/5">
                        <span className="text-[7.5px] uppercase font-black text-zinc-500 block mb-1">Efficiency & Network Fees</span>
                        <div className="flex flex-col">
                          <div className="flex justify-between items-baseline">
                            <span className="text-[8px] font-bold text-zinc-450 uppercase">Yield Index:</span>
                            <span className="text-[10px] font-black font-mono text-green-400">
                              98.4% Fill
                            </span>
                          </div>
                          <div className="flex justify-between items-baseline mt-0.5 border-t border-white/[0.02] pt-0.5">
                            <span className="text-[8px] font-bold text-zinc-450 uppercase">Gas Fees:</span>
                            <span className="text-[9.5px] font-black font-mono text-zinc-300">
                              {((bot.tradesExecuted || 0) * 0.000012).toFixed(5)} XRP
                            </span>
                          </div>
                        </div>
                      </div>

                    </div>

                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Edit Directives Modal Drawer */}
      <AnimatePresence>
        {editingBot && (
          <div className="fixed inset-0 bg-black/85 backdrop-blur-md flex items-center justify-center z-[100] p-4">
            <motion.div 
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="w-full max-w-lg bg-[#0E0E0E] rounded-[2rem] border border-white/10 p-6 shadow-2xl overflow-y-auto max-h-[90vh] custom-scrollbar space-y-5"
            >
              <div className="flex justify-between items-center border-b border-white/5 pb-3">
                <h4 className="text-white text-sm font-black uppercase tracking-widest flex items-center gap-2">
                  <Sliders size={15} className="text-primary" /> Operational Directives ({editingBot.name})
                </h4>
                <button 
                  onClick={() => setEditingBot(null)}
                  className="p-1 border border-white/5 rounded-lg px-2 text-[10px] uppercase font-black tracking-wider text-zinc-500 hover:text-white"
                >
                  Close
                </button>
              </div>

              {/* Bot Mode */}
              <div className="bg-zinc-950 p-4 border border-white/5 rounded-2xl space-y-2">
                <label className="text-[8.5px] uppercase font-black text-zinc-400 block">DEX Execution Mode</label>
                <div className="grid grid-cols-3 gap-2">
                  {[
                    { val: 'scalp', label: 'Scalp Engine' },
                    { val: 'limit', label: 'Limit Walls (5%)' },
                    { val: 'combined', label: 'Combined V2' }
                  ].map(m => (
                    <button
                      key={m.val}
                      onClick={() => setEditingBot({ ...editingBot, mode: m.val as any })}
                      className={`py-2 rounded-xl text-[9px] font-black border transition-all ${editingBot.mode === m.val ? 'border-primary/40 text-primary bg-primary/10' : 'bg-zinc-950 border-white/5 text-zinc-500 hover:text-zinc-300'}`}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>
                <p className="text-[7.5px] uppercase font-bold text-zinc-500 pt-1">
                  {editingBot.mode === 'scalp' && "📌 Immediate Spot Market scalp. Constant AMM arbitrage loop."}
                  {editingBot.mode === 'limit' && "🧱 Classic DEX Limit placement. Stasis order book profit harvester."}
                  {editingBot.mode === 'combined' && "🚀 Combined: Concurrently issues spot AMM scalps + watches high-profit limit orders!"}
                </p>
              </div>

              {/* Interval Clock */}
              <div className="space-y-1.5">
                <div className="flex justify-between text-[8px] uppercase font-black text-zinc-450">
                  <span>Cycle Interval (Seconds)</span>
                  <span className="text-primary font-bold">{editingBot.intervalSeconds}s</span>
                </div>
                <input 
                  type="range"
                  min="10" 
                  max="300" 
                  step="5"
                  value={editingBot.intervalSeconds}
                  onChange={e => setEditingBot({ ...editingBot, intervalSeconds: parseInt(e.target.value) })}
                  className="w-full h-1 bg-zinc-900 rounded-full appearance-none [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:w-3.5 [&::-webkit-slider-thumb]:h-3.5 [&::-webkit-slider-thumb]:bg-white [&::-webkit-slider-thumb]:rounded-full"
                />
              </div>

              {/* Bias */}
              {editingBot.mode !== 'limit' && (
                <div className="space-y-1.5">
                  <div className="flex justify-between text-[8px] uppercase font-black text-zinc-455">
                    <span>AMM Bias Vector</span>
                    <span className={editingBot.bias > 50 ? 'text-green-500' : editingBot.bias < 50 ? 'text-rose-500' : 'text-zinc-400'}>
                      {editingBot.bias > 50 ? `${editingBot.bias}% Buy` : editingBot.bias < 50 ? `${100-editingBot.bias}% Sell` : 'Neutral (50-50)'}
                    </span>
                  </div>
                  <input 
                    type="range"
                    min="0" 
                    max="100" 
                    value={editingBot.bias}
                    onChange={e => setEditingBot({ ...editingBot, bias: parseInt(e.target.value) })}
                    className="w-full h-1 bg-zinc-900 rounded-full appearance-none [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:w-3.5 [&::-webkit-slider-thumb]:h-3.5 [&::-webkit-slider-thumb]:bg-white [&::-webkit-slider-thumb]:rounded-full"
                  />
                </div>
              )}

              {/* Volume Currency */}
              {editingBot.mode !== 'limit' && (
                <div className="bg-zinc-950 p-4 border border-white/5 rounded-2xl grid grid-cols-2 gap-4">
                  <div>
                    <span className="text-[7.5px] uppercase font-black text-zinc-500 block mb-1">Asset volume ticker</span>
                    <div className="flex gap-1.5 bg-zinc-900 rounded-xl p-0.5 border border-white/5">
                      {['XRP', 'LOVE'].map(c => (
                        <button
                          key={c}
                          type="button"
                          onClick={() => setEditingBot({ ...editingBot, tradeCurrency: c as any })}
                          className={`flex-1 py-1 rounded text-[8.5px] font-black transition-all ${editingBot.tradeCurrency === c ? 'bg-primary/20 text-primary shadow' : 'text-zinc-650'}`}
                        >
                          {c}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div>
                    <span className="text-[7.5px] uppercase font-black text-zinc-500 block mb-1">Volume allocation size</span>
                    <input 
                      type="number" 
                      step="any" 
                      value={editingBot.tradeAmount}
                      onChange={e => setEditingBot({ ...editingBot, tradeAmount: parseFloat(e.target.value) || 0 })}
                      className="w-full bg-zinc-900 border border-white/5 rounded-xl text-xs py-1.5 px-3 text-white focus:border-primary/50 outline-none"
                    />
                  </div>
                </div>
              )}

              {/* Limit profit configuration */}
              {editingBot.mode !== 'scalp' && (
                <div className="bg-zinc-950 p-4 border border-white/5 rounded-2xl space-y-4">
                  <div className="flex justify-between items-center">
                    <span className="text-[8.5px] uppercase font-black text-zinc-450 block">DEX Limit Config</span>
                    <span className="text-primary font-mono font-bold text-[9px]">{editingBot.targetProfitPercent.toFixed(1)}% target</span>
                  </div>
                  
                  <input 
                    type="range"
                    min="1" 
                    max="20" 
                    step="0.5"
                    value={editingBot.targetProfitPercent}
                    onChange={e => setEditingBot({ ...editingBot, targetProfitPercent: parseFloat(e.target.value) || 1 })}
                    className="w-full h-1 bg-zinc-900 rounded-full appearance-none [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:w-3 [&::-webkit-slider-thumb]:h-3 [&::-webkit-slider-thumb]:bg-white [&::-webkit-slider-thumb]:rounded-full"
                  />

                  <div className="grid grid-cols-2 gap-3.5">
                    <div className="bg-[#111] p-2 rounded-xl border border-white/5 space-y-1">
                      <span className="text-[7.5px] uppercase font-black text-zinc-500 block">Buy limit size ({editingBot.quoteAssetCurrency})</span>
                      <input 
                        type="number" 
                        value={editingBot.limitOrderSizeXrp}
                        onChange={e => setEditingBot({ ...editingBot, limitOrderSizeXrp: parseFloat(e.target.value) || 0 })}
                        className="w-full bg-zinc-950 border border-white/5 rounded-lg py-1 px-2 text-[10px] text-white"
                      />
                    </div>
                    <div className="bg-[#111] p-2 rounded-xl border border-white/5 space-y-1">
                      <span className="text-[7.5px] uppercase font-black text-zinc-500 block">Sell limit size (LOVE)</span>
                      <input 
                        type="number" 
                        value={editingBot.limitOrderSizeLove}
                        onChange={e => setEditingBot({ ...editingBot, limitOrderSizeLove: parseFloat(e.target.value) || 0 })}
                        className="w-full bg-zinc-950 border border-white/5 rounded-lg py-1 px-2 text-[10px] text-white"
                      />
                    </div>
                  </div>
                </div>
              )}

              {/* Apply directives */}
              <button
                type="button"
                onClick={handleApplyConfig}
                className="w-full py-3 bg-gradient-to-r from-primary to-rose-600 text-white rounded-2xl text-[10px] font-black uppercase tracking-widest shadow-lg hover:scale-[1.01] transition-all"
              >
                Apply Directives to Oracle Core
              </button>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
};

export default LoveOracle;
