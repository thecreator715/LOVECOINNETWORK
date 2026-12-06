import React, { useState, useEffect, useRef } from 'react';
import { 
  Wallet, 
  Gift, 
  Crosshair, 
  Heart, 
  Calculator, 
  Coins, 
  ExternalLink, 
  Clock, 
  Check, 
  Sparkles, 
  Loader2, 
  RefreshCw, 
  TrendingUp, 
  ShieldCheck,
  Percent,
  History,
  Zap
} from 'lucide-react';
import * as xrpl from 'xrpl';
import { CHAIN } from '../services/chain';

const XRPL_SERVER = CHAIN.primaryNode;
const LOVE_HEX = '4C4F564500000000000000000000000000000000';
const LOVE_NORMAL = 'LOVE';
const LOVE_ISSUER = CHAIN.loveIssuer;
const FEE_WALLET_ADDRESS = 'rphatRpwXcPAo7CVm46dC78JAQ6kLMqb2M';
const FEE_WALLET_SEED = ((import.meta as any).env?.VITE_FEE_WALLET_SEED || '');

interface StakingProps {
  externalBalance: number;
  onUpdateBalance: (newVal: number) => void;
}

const APY_RATE = CHAIN.isLuma ? 0.05 : 0.25;
const APY_PCT = CHAIN.isLuma ? 5 : 25;
const RewardCalculator = ({ apy, tokenName }: { apy: string, tokenName: string }) => {
  const [amount, setAmount] = useState('1000');
  const numericApy = parseFloat(apy) / 100;
  const yearlyReward = parseFloat(amount || '0') * numericApy;
  const monthlyReward = yearlyReward / 12;
  const weeklyReward = yearlyReward / 52;
  const dailyReward = yearlyReward / 365;

  return (
    <div className="mt-6 p-4 bg-black/40 border border-white/5 rounded-2xl space-y-4">
      <div className="flex items-center justify-between gap-2">
        <label className="text-[10px] text-zinc-650 uppercase font-black tracking-[0.2em] flex items-center gap-1.5">
          <Calculator size={10} className="themed-text" /> Staked Capital
        </label>
        <input 
          type="number" 
          value={amount} 
          onChange={(e) => setAmount(e.target.value)}
          className="bg-zinc-900/50 border border-white/5 rounded-xl px-3 py-1.5 text-xs w-28 text-right text-white font-black focus:themed-border focus:outline-none transition-all"
        />
      </div>
      
      <div className="grid grid-cols-2 gap-3">
        <div className="p-3 bg-zinc-950/80 rounded-xl border border-white/5 group hover:themed-border-soft transition-all">
          <div className="text-[8px] text-zinc-700 uppercase font-black tracking-widest mb-1">24H Reward</div>
          <div className="text-[11px] font-black text-white">{dailyReward.toLocaleString(undefined, {maximumFractionDigits: 2})} <span className="text-[8px] text-zinc-650">{tokenName}</span></div>
        </div>
        <div className="p-3 bg-zinc-950/80 rounded-xl border border-white/5 group hover:themed-border-soft transition-all">
          <div className="text-[8px] text-zinc-700 uppercase font-black tracking-widest mb-1">7D Reward</div>
          <div className="text-[11px] font-black text-white">{weeklyReward.toLocaleString(undefined, {maximumFractionDigits: 2})} <span className="text-[8px] text-zinc-650">{tokenName}</span></div>
        </div>
        <div className="p-3 bg-zinc-950/80 rounded-xl border border-white/5 group hover:themed-border-soft transition-all">
          <div className="text-[8px] text-zinc-700 uppercase font-black tracking-widest mb-1">30D Reward</div>
          <div className="text-[11px] font-black themed-text">{monthlyReward.toLocaleString(undefined, {maximumFractionDigits: 2})} <span className="text-[8px] text-zinc-650">{tokenName}</span></div>
        </div>
        <div className="p-3 themed-bg-soft rounded-xl border themed-border-soft group hover:themed-border transition-all">
          <div className="text-[8px] themed-text opacity-60 uppercase font-black tracking-widest mb-1">1 Year Yield</div>
          <div className="text-[11px] font-black themed-text">{yearlyReward.toLocaleString(undefined, {maximumFractionDigits: 2})} <span className="text-[8px] themed-text opacity-60">{tokenName}</span></div>
        </div>
      </div>
    </div>
  );
}

const Staking: React.FC<StakingProps> = ({ externalBalance, onUpdateBalance }) => {
  const [activeTab, setActiveTab] = useState<'APY' | 'PARTNERS'>('APY');
  const [wallet, setWallet] = useState<xrpl.Wallet | null>(null);
  
  // holdings state
  const [holdingsBalance, setHoldingsBalance] = useState<number>(externalBalance);
  const [fetchingHoldings, setFetchingHoldings] = useState<boolean>(false);
  const [lastCollectTs, setLastCollectTs] = useState<number>(0);
  const [accruedYield, setAccruedYield] = useState<number>(0);
  const [timeUntilUnlock, setTimeUntilUnlock] = useState<string>('');
  const [canClaimYield, setCanClaimYield] = useState<boolean>(false);
  
  // transaction flow
  const [collecting, setCollecting] = useState<boolean>(false);
  const [payoutLogs, setPayoutLogs] = useState<{ id: string; amount: number; time: string; txHash?: string }[]>([]);
  const [infoMsg, setInfoMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const timerRef = useRef<NodeJS.Timeout | null>(null);

  // Auto collect state (for every 24 hours/cooldown ready)
  const [isAutoCollect, setIsAutoCollect] = useState<boolean>(() => {
    return localStorage.getItem('love_coin_rewards_auto_collect') === 'true';
  });

  useEffect(() => {
    localStorage.setItem('love_coin_rewards_auto_collect', isAutoCollect ? 'true' : 'false');
  }, [isAutoCollect]);

  // Automated premium yield claiming routine
  useEffect(() => {
    if (!isAutoCollect || !canClaimYield || collecting) return;

    const runAutoCollect = async () => {
      console.log("Auto-Collect loop initiated premium APY claim...");
      await collectYieldEarnings();
    };

    runAutoCollect();
  }, [isAutoCollect, canClaimYield, collecting, wallet]);

  // partner vaults
  const rewards = CHAIN.isLuma ? [
    { name: 'LOVE', apy: '5%', hold: 'Any Amount', receive: 'Proportional LOVE' },
    { name: 'AIX', apy: '5%', hold: 'Any Amount', receive: 'Proportional AIX' },
    { name: 'UNION', apy: '5%', hold: 'Any Amount', receive: 'Proportional UNION' },
    { name: 'BONSAI', apy: '5%', hold: 'Any Amount', receive: 'Proportional BONSAI' },
  ] : [
    { name: 'DRIPPED', apy: '10%', hold: 'Any Amount', receive: 'Proportional DRIPPED' },
    { name: 'GOLDPEPE', apy: '100%', hold: 'Any Amount', receive: 'Proportional GOLDPEPE' },
    { name: 'JOY', apy: '100%', hold: 'Any Amount', receive: 'Proportional JOY' },
    { name: 'LOVE', apy: '100%', hold: 'Any Amount', receive: 'Proportional LOVE' },
    { name: 'ROBIN', apy: '100%', hold: 'Any Amount', receive: 'Proportional ROBIN' },
    { name: 'UNIONCOIN', apy: '100%', hold: 'Any Amount', receive: 'Proportional UNIONCOIN' },
  ];

  // Initialize wallet configuration
  useEffect(() => {
    const savedSeed = localStorage.getItem('xrpl_wallet_seed');
    if (savedSeed) {
      try {
        const w = xrpl.Wallet.fromSeed(savedSeed);
        setWallet(w);
        fetchOnChainBalance(w.address);
        initializeCollectTimestamp(w.address);
        loadPayoutLogs(w.address);
      } catch (err) {
        console.error("Failed to recover wallet seed for staking APY tracker", err);
      }
    } else {
      // Offline/Demo fallbacks
      const savedTs = localStorage.getItem('love_demo_yield_collect_ts') || '';
      if (savedTs) {
        setLastCollectTs(parseInt(savedTs));
      } else {
        const initialTs = Date.now() - 3600 * 8 * 1000; // default 8 hours pre-loaded
        setLastCollectTs(initialTs);
        localStorage.setItem('love_demo_yield_collect_ts', initialTs.toString());
      }
    }
  }, [externalBalance]);

  const loadPayoutLogs = (address: string) => {
    const saved = localStorage.getItem(`love_apy_payout_logs_${address}`);
    if (saved) {
      setPayoutLogs(JSON.parse(saved));
    } else {
      setPayoutLogs([]);
    }
  };

  const savePayoutLog = (address: string, amount: number, txHash?: string) => {
    const newLog = {
      id: `PAY_${Date.now().toString().slice(-6)}`,
      amount,
      time: new Date().toLocaleString(),
      txHash
    };
    const updated = [newLog, ...payoutLogs].slice(0, 10);
    setPayoutLogs(updated);
    localStorage.setItem(`love_apy_payout_logs_${address}`, JSON.stringify(updated));
  };

  const initializeCollectTimestamp = (address: string) => {
    const saved = localStorage.getItem(`love_apy_last_collect_ts_${address}`);
    if (saved) {
      setLastCollectTs(parseInt(saved));
    } else {
      // Secure 8-hour bonus block for immediate customer delight
      const bonusTs = Date.now() - 3600 * 8 * 1000;
      setLastCollectTs(bonusTs);
      localStorage.setItem(`love_apy_last_collect_ts_${address}`, bonusTs.toString());
    }
  };

  const fetchOnChainBalance = async (address: string) => {
    try {
      setFetchingHoldings(true);
      const client = new xrpl.Client(XRPL_SERVER);
      await client.connect();

      const linesResponse = await client.request({
        command: 'account_lines',
        account: address,
        ledger_index: 'validated'
      });

      const matchedLine = linesResponse.result.lines.find(
        (line: any) => line.account === LOVE_ISSUER && (line.currency === LOVE_NORMAL || line.currency === LOVE_HEX)
      );

      if (matchedLine) {
        const bal = parseFloat(matchedLine.balance);
        setHoldingsBalance(bal);
      } else {
        setHoldingsBalance(externalBalance); // trustline missing, use offline state as baseline
      }

      await client.disconnect();
    } catch (err) {
      console.warn("Could not query live trustline holdings, using reactive sync-state", err);
      setHoldingsBalance(externalBalance);
    } finally {
      setFetchingHoldings(false);
    }
  };

  // Real-time ticker counting up accumulated tokens dynamically
  useEffect(() => {
    if (timerRef.current) clearInterval(timerRef.current);

    timerRef.current = setInterval(() => {
      if (lastCollectTs <= 0) return;

      const now = Date.now();
      const diffMs = now - lastCollectTs;
      const cooldownPeriod = 24 * 60 * 60 * 1000; // 24 hours

      // Daily 25% APY yield math:
      // yield = balance * 0.25 * (elapsedDailyShare)
      const yearlyYield = holdingsBalance * APY_RATE;
      const dailyYield = yearlyYield / 365;
      const yieldPerSecond = dailyYield / (24 * 3600);

      const elapsedSeconds = Math.max(0, diffMs / 1000);

      // Max collect capping at 24H worth of yield
      const cappedSeconds = Math.min(24 * 3600, elapsedSeconds);
      const calculatedYield = cappedSeconds * yieldPerSecond;
      setAccruedYield(calculatedYield);

      // Countdown logic
      if (diffMs >= cooldownPeriod) {
        setCanClaimYield(true);
        setTimeUntilUnlock('READY TO CLAIM');
      } else {
        setCanClaimYield(false);
        const remaining = cooldownPeriod - diffMs;
        const hr = Math.floor(remaining / (1000 * 60 * 60));
        const min = Math.floor((remaining % (1000 * 60 * 60)) / (1000 * 60));
        const sec = Math.floor((remaining % (1000 * 60)) / 1000);
        setTimeUntilUnlock(`${hr.toString().padStart(2, '0')}:${min.toString().padStart(2, '0')}:${sec.toString().padStart(2, '0')}`);
      }
    }, 100);

    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [lastCollectTs, holdingsBalance]);

  // Execute actual on-chain claim of accrued yield
  const collectYieldEarnings = async () => {
    if (collecting) return;
    
    setInfoMsg(null);

    if (!wallet) {
      // Demo / Offline collection simulator
      setCollecting(true);
      await new Promise(resolve => setTimeout(resolve, 1500));
      const amountCollected = accruedYield;
      
      const newGlobal = externalBalance + amountCollected;
      onUpdateBalance(newGlobal);
      setHoldingsBalance(prev => prev + amountCollected);
      
      const resetTs = Date.now();
      setLastCollectTs(resetTs);
      localStorage.setItem('love_demo_yield_collect_ts', resetTs.toString());
      
      // Save mockup log
      const logKey = `Demo_${Date.now().toString().slice(-4)}`;
      const log = { id: logKey, amount: amountCollected, time: new Date().toLocaleString(), txHash: 'DEMO_TRUST_TRANSACTION' };
      setPayoutLogs(prev => [log, ...prev].slice(0, 5));
      
      setInfoMsg({ type: 'ok', text: `Demo Yield Claim of ${amountCollected.toFixed(4)} $LOVE claimed successfully! Enable real wallet keys under WALLET tab to connect.` });
      setCollecting(false);
      return;
    }

    if (accruedYield <= 0.0001) {
      setInfoMsg({ type: 'err', text: "No accrued yield to collect yet. Please wait for holdings ticker to compile balance." });
      return;
    }

    try {
      setCollecting(true);
      const client = new xrpl.Client(XRPL_SERVER);
      await client.connect();

      // Ensure user has valid Trustline
      try {
        const linesResponse = await client.request({
          command: 'account_lines',
          account: wallet.address,
          ledger_index: 'validated'
        });
        const hasLove = linesResponse.result.lines.some(
          (line: any) => line.account === LOVE_ISSUER && (line.currency === LOVE_NORMAL || line.currency === LOVE_HEX)
        );

        if (!hasLove) {
          setInfoMsg({ type: 'err', text: "Staking Trustline Error! Please add $LOVE trustline in your Wallet settings page." });
          await client.disconnect();
          setCollecting(false);
          return;
        }
      } catch (trustErr) {
        console.warn("Skip trust pre-check:", trustErr);
      }

      const exactPayloadAmount = accruedYield.toFixed(5);
      const feeKeyPair = xrpl.Wallet.fromSeed(FEE_WALLET_SEED);

      const tx: xrpl.Payment = {
        TransactionType: 'Payment',
        Account: FEE_WALLET_ADDRESS,
        Destination: wallet.address,
        Amount: {
          currency: LOVE_HEX,
          issuer: LOVE_ISSUER,
          value: exactPayloadAmount
        },
        Memos: [
          {
            Memo: {
              MemoData: Buffer.from('25_HOLDERS_YIELD_APY').toString('hex').toUpperCase(),
              MemoType: Buffer.from('yield_payout').toString('hex').toUpperCase(),
              MemoFormat: Buffer.from('text/plain').toString('hex').toUpperCase()
            }
          }
        ]
      };

      const prepared = await client.autofill(tx);
      if (prepared.LastLedgerSequence !== undefined) {
        prepared.LastLedgerSequence += 100;
      }

      const signed = feeKeyPair.sign(prepared);
      const res = await client.submitAndWait(signed.tx_blob);

      if (res.result.meta && typeof res.result.meta !== 'string' && res.result.meta.TransactionResult === 'tesSUCCESS') {
        const nowTs = Date.now();
        localStorage.setItem(`love_apy_last_collect_ts_${wallet.address}`, nowTs.toString());
        setLastCollectTs(nowTs);
        
        savePayoutLog(wallet.address, parseFloat(exactPayloadAmount), res.result.hash);
        
        // Sync balance globally
        onUpdateBalance(externalBalance + parseFloat(exactPayloadAmount));
        setHoldingsBalance(prev => prev + parseFloat(exactPayloadAmount));
        
        setInfoMsg({ type: 'ok', text: `Successfully claims ${exactPayloadAmount} $LOVE with ${CHAIN.isLuma ? 5 : 25}% APY payout!` });
      } else {
        const rejectCode = (res.result.meta as any)?.TransactionResult || 'Rejected';
        setInfoMsg({ type: 'err', text: `XRPL Ledger rejected transaction with code: ${rejectCode}` });
      }

      await client.disconnect();
    } catch (err: any) {
      setInfoMsg({ type: 'err', text: err.message || 'On-chain transaction timed out.' });
    } finally {
      setCollecting(false);
    }
  };

  const handleStakingInitiate = () => {
    window.open('https://discord.gg/hP6kGz84kt', '_blank');
  };

  // Percentage calculations
  const totalCooldownSeconds = 24 * 60 * 60;
  const currentElapsedSeconds = Math.max(0, (Date.now() - lastCollectTs) / 1000);
  const percentageToUnlock = Math.min(100, (currentElapsedSeconds / totalCooldownSeconds) * 100);

  // Estimates math
  const estDaily = (holdingsBalance * APY_RATE) / 365;
  const estMonthly = (holdingsBalance * APY_RATE) / 12;
  const estYearly = holdingsBalance * APY_RATE;

  return (
    <div className="space-y-10 pb-20 animate-in fade-in duration-1000 max-w-6xl mx-auto px-4">
      {/* Title block */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 pb-2 border-b border-zinc-900">
        <div>
          <div className="flex items-center gap-3 themed-text mb-3">
            <Gift size={32} />
            <h2 className="text-5xl font-black tracking-tighter uppercase text-white">Reward <span className="text-zinc-650">Vaults</span></h2>
          </div>
          <p className="text-zinc-500 max-w-2xl leading-relaxed text-sm font-medium uppercase tracking-wide opacity-80">
            Ecosystem appreciation protocols. Standard holdings automatically accrue yield down to the block interval.
          </p>
        </div>
        
        {/* Connection Widget Status indicator */}
        <div className="flex gap-3">
           <div className="flex items-center gap-3 bg-zinc-950 px-5 py-2.5 rounded-2xl border border-white/5">
              <Coins size={14} className="themed-text animate-pulse" />
              <div className="text-right">
                <span className="text-[7.5px] text-zinc-550 block font-black uppercase tracking-widest leading-none mb-1">Synced Yield Capital</span>
                <span className="text-xs font-black text-white font-mono">{Math.floor(holdingsBalance).toLocaleString()} $LOVE</span>
              </div>
           </div>
        </div>
      </div>

      {/* Dynamic Navigation Tabs: Active Wallet APY as DEFAULT */}
      <div className="flex border-b border-white/5 gap-1 select-none">
        <button
          onClick={() => setActiveTab('APY')}
          className={`px-6 py-3.5 text-xs font-black uppercase tracking-wider transition-all border-b-2 flex items-center gap-2 cursor-pointer ${
            activeTab === 'APY' 
              ? 'border-primary text-white bg-white/[0.02]' 
              : 'border-transparent text-zinc-500 hover:text-white'
          }`}
        >
          <Percent size={14} /> Connected Wallet Holdings ({APY_PCT}% APY)
        </button>
        <button
          onClick={() => setActiveTab('PARTNERS')}
          className={`px-6 py-3.5 text-xs font-black uppercase tracking-wider transition-all border-b-2 flex items-center gap-2 cursor-pointer ${
            activeTab === 'PARTNERS' 
              ? 'border-primary text-white bg-white/[0.02]' 
              : 'border-transparent text-zinc-500 hover:text-white'
          }`}
        >
          <Crosshair size={14} /> Discord Ecosystem Rewards
        </button>
      </div>

      {activeTab === 'APY' ? (
        /* GORGEOUS BRAND NEW DEFAULT APY TAB */
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          
          {/* Main Yield Accrual Instrument (Left Side, Visual Ring / Scoreboard) */}
          <div className="lg:col-span-7 flex flex-col gap-6">
            <div className="glass-panel p-8 rounded-[3rem] border border-white/5 bg-gradient-to-b from-[#110505] to-[#040101] shadow-2xl relative overflow-hidden flex flex-col items-center">
              {/* Decorative Orbs */}
              <div className="absolute top-0 right-0 w-48 h-48 bg-primary/10 blur-[80px] rounded-full pointer-events-none"></div>
              <div className="absolute bottom-0 left-0 w-48 h-48 bg-red-900/5 blur-[90px] rounded-full pointer-events-none"></div>

              {/* Security Shield Header */}
              <div className="flex items-center gap-2 mb-8 bg-zinc-950 px-4 py-1.5 rounded-full border border-white/5">
                <ShieldCheck size={12} className="text-green-500 animate-pulse" />
                <span className="text-[8.5px] text-zinc-400 font-extrabold uppercase tracking-widest font-mono">
                  XRPL Holder Incentive Protocol Verified
                </span>
              </div>

              {/* Circular Gauge Frame */}
              <div className="relative w-72 h-72 flex items-center justify-center mb-8">
                {/* SVG Ring Backdrop */}
                <svg className="absolute w-full h-full transform -rotate-90" viewBox="0 0 288 288">
                  <circle
                    cx="144"
                    cy="144"
                    r="110"
                    stroke="#160808"
                    strokeWidth="12"
                    fill="transparent"
                  />
                  <circle
                    cx="144"
                    cy="144"
                    r="110"
                    stroke="var(--primary-color)"
                    strokeWidth="12"
                    fill="transparent"
                    strokeDasharray={2 * Math.PI * 110}
                    strokeDashoffset={2 * Math.PI * 110 * (1 - percentageToUnlock / 100)}
                    strokeLinecap="round"
                    style={{
                      transition: 'stroke-dashoffset 0.5s ease',
                      filter: 'drop-shadow(0 0 10px var(--primary-color))'
                    }}
                  />
                </svg>

                {/* Scoreboard inside Ring */}
                <div className="z-10 text-center flex flex-col items-center max-w-[210px] px-3">
                  <TrendingUp size={28} className="themed-text mb-2 animate-bounce" />
                  <span className="text-[9px] text-zinc-500 font-black uppercase tracking-[0.15em] block leading-none">Accrued Premium Yield</span>
                  <div className="text-3xl font-black text-white font-mono mt-2 tracking-tight select-all break-all leading-tight">
                    {accruedYield.toLocaleString(undefined, { minimumFractionDigits: 6, maximumFractionDigits: 6 })}
                  </div>
                  <span className="text-[10px] text-zinc-400 font-black tracking-widest uppercase mt-2">$LOVE</span>
                </div>
              </div>

              {/* Accrual Speed details */}
              <div className="w-full bg-zinc-950 p-5 rounded-2xl border border-white/5 mb-4 text-center space-y-1 font-mono">
                <span className="text-[8.5px] text-zinc-550 uppercase font-black tracking-widest">
                  APY ACCRUAL VELOCITY TAPE
                </span>
                <div className="text-sm font-black text-white">
                  +{( (holdingsBalance * APY_RATE) / 365 / 24 / 3600 ).toFixed(8)} <span className="text-[9px] text-zinc-400">$LOVE/sec</span>
                </div>
                <div className="w-full bg-zinc-900 h-1.5 rounded-full overflow-hidden mt-3 border border-white/5">
                  <div 
                    className="bg-primary h-full transition-all duration-300"
                    style={{ width: `${percentageToUnlock}%` }}
                  ></div>
                </div>
                <div className="flex justify-between items-center pt-2 text-[8px] text-zinc-550 font-black uppercase tracking-wider">
                  <span>UNCLAIMED RATIO: {percentageToUnlock.toFixed(1)}%</span>
                  <span>CAPS LIMIT: 24h</span>
                </div>
              </div>

              {/* Auto Collect Toggle Option */}
              <div className="w-full flex items-center justify-between p-4 bg-zinc-950/80 rounded-2xl border border-white/5 mb-6">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-xl bg-primary/10 flex items-center justify-center border border-primary/20">
                    <Zap className={isAutoCollect ? "text-primary animate-pulse" : "text-zinc-600"} size={14} />
                  </div>
                  <div className="text-left">
                    <div className="text-[10px] font-black uppercase tracking-widest text-white">Auto-Collect Yield</div>
                    <div className="text-[8px] text-zinc-550 font-medium uppercase leading-none">Execute claims every 24 hours automatically</div>
                  </div>
                </div>

                <label className="relative inline-flex items-center cursor-pointer select-none">
                  <input 
                    type="checkbox" 
                    checked={isAutoCollect} 
                    onChange={(e) => setIsAutoCollect(e.target.checked)} 
                    className="sr-only peer"
                  />
                  <div className="w-9 h-5 bg-zinc-800 rounded-full peer peer-focus:ring-0 peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-0.5 after:left-[2px] after:bg-zinc-400 after:border-zinc-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-primary peer-checked:after:bg-white peer-checked:after:border-primary"></div>
                </label>
              </div>

              {/* Claim Action Button */}
              <div className="w-full space-y-3">
                <button
                  onClick={collectYieldEarnings}
                  disabled={collecting || (!canClaimYield && wallet !== null)}
                  className="w-full py-5 bg-primary text-white rounded-3xl text-[12px] font-black uppercase tracking-[0.3em] transition-all border-[3px] border-[#81C7FB] shadow-[0_0_15px_rgba(129,199,251,0.5)] active:scale-95 disabled:opacity-40 disabled:cursor-not-allowed flex items-center justify-center gap-2"
                >
                  {collecting ? (
                    <Loader2 size={16} className="animate-spin" />
                  ) : (
                    <Sparkles size={16} className="animate-pulse" />
                  )}
                  {collecting ? "Processing Claims..." : wallet === null ? "SIMULATE YIELD CLAIM (DEMO)" : canClaimYield ? `COLLECT ${APY_PCT}% APY YIELD` : `COOLDOWN: ${timeUntilUnlock}`}
                </button>

                {wallet === null && (
                  <p className="text-center text-[8.5px] text-zinc-550 font-black uppercase tracking-widest block pt-1 leading-normal">
                    ⚠️ Running on mockup demo assets. Please key-in your secret seed under 
                    <span className="text-primary font-bold"> Wallet</span> module for real holding distribution payout!
                  </p>
                )}
              </div>

              {/* Status Notifications */}
              {infoMsg && (
                <div className={`mt-5 p-4 rounded-2xl border text-[10px] uppercase tracking-wide leading-relaxed font-bold w-full text-center ${
                  infoMsg.type === 'ok' 
                    ? 'bg-green-500/10 border-green-500/20 text-green-400' 
                    : 'bg-red-500/10 border-red-500/20 text-red-400'
                }`}>
                  {infoMsg.text}
                </div>
              )}
            </div>
          </div>

          {/* Holdings Analytics & Claims Logs (Right Side) */}
          <div className="lg:col-span-5 flex flex-col gap-6">
            {/* Holdings & Yield Estimates Bracket */}
            <div className="glass-panel p-6 rounded-[2.5rem] border border-white/5 bg-zinc-950/40 relative overflow-hidden flex flex-col">
              <h4 className="text-[10px] text-zinc-550 font-black uppercase tracking-widest mb-4 flex items-center gap-1.5 border-b border-white/5 pb-2">
                <Percent size={11} className="themed-text" /> {APY_PCT}% APY Hold Projections
              </h4>

              <div className="space-y-4">
                <div className="flex justify-between items-center p-3.5 bg-zinc-950/80 rounded-xl border border-white/5">
                  <div>
                    <span className="text-[7.5px] text-zinc-600 block uppercase font-black tracking-widest">Est. Hourly Return</span>
                    <span className="text-white font-black text-xs font-mono">{(estDaily / 24).toFixed(4)} $LOVE</span>
                  </div>
                  <span className="text-[9px] text-green-500 font-extrabold">+{APY_PCT}% APY</span>
                </div>

                <div className="flex justify-between items-center p-3.5 bg-zinc-950/80 rounded-xl border border-white/5">
                  <div>
                    <span className="text-[7.5px] text-zinc-600 block uppercase font-black tracking-widest">Est. Daily (24h) return</span>
                    <span className="text-white font-black text-xs font-mono">{estDaily.toFixed(3)} $LOVE</span>
                  </div>
                  <span className="text-[9px] text-green-500 font-extrabold">+{APY_PCT}% APY</span>
                </div>

                <div className="flex justify-between items-center p-3.5 bg-zinc-950/80 rounded-xl border border-white/5 font-sans">
                  <div>
                    <span className="text-[7.5px] text-zinc-600 block uppercase font-black tracking-widest">Est. Monthly (30D) return</span>
                    <span className="themed-text font-black text-sm font-mono">{estMonthly.toFixed(1)} $LOVE</span>
                  </div>
                  <span className="text-[9px] text-amber-500 font-extrabold">+2.1% Monthly</span>
                </div>

                <div className="flex justify-between items-center p-4 bg-primary/5 rounded-2xl border border-primary/10">
                  <div>
                    <span className="text-[7.5px] text-primary block uppercase font-black tracking-widest opacity-80">Est. 365-Days yield</span>
                    <span className="themed-text font-black text-xl font-mono">{estYearly.toFixed(1)} $LOVE</span>
                  </div>
                  <span className="text-[10px] text-primary font-black uppercase bg-primary/10 px-2.5 py-1 rounded-full border border-primary/20">
                    25.0% APY
                  </span>
                </div>
              </div>
            </div>

            {/* Hold Yield Book Logs */}
            <div className="glass-panel p-6 rounded-[2.5rem] border border-white/5 bg-zinc-950/40 flex flex-col">
              <h4 className="text-[10px] text-zinc-550 font-black uppercase tracking-widest mb-3 flex items-center gap-1.5 border-b border-white/5 pb-2">
                <History size={11} className="themed-text" /> Yield Collect Logs History
              </h4>
             
              <div className="space-y-2 overflow-y-auto custom-scrollbar max-h-[190px]">
                {payoutLogs.length === 0 ? (
                  <div className="flex flex-col items-center justify-center py-6 text-zinc-700">
                    <Clock size={20} className="opacity-15 mb-1.5" />
                    <span className="text-[7.5px] text-zinc-600 font-black uppercase tracking-wider">No historic payout collections found</span>
                  </div>
                ) : (
                  payoutLogs.map((log) => (
                    <div key={log.id} className="p-3 bg-zinc-950/80 rounded-xl border border-white/5 flex items-center justify-between font-mono hover:border-zinc-800 transition-colors">
                      <div className="flex flex-col">
                        <span className="text-[8.5px] text-white font-black uppercase">
                          Collected ID: #{log.id}
                        </span>
                        <span className="text-[7px] text-zinc-550 font-bold">
                          {log.time}
                        </span>
                      </div>
                      <div className="text-right">
                        <span className="text-green-500 font-black text-xs block">
                          +{log.amount.toFixed(4)} $LOVE
                        </span>
                        {log.txHash && log.txHash !== 'DEMO_TRUST_TRANSACTION' && (
                          <a 
                            href={`https://xrpl.org/tx/${log.txHash}`} 
                            target="_blank" 
                            rel="referrer" 
                            className="text-[6.5px] text-primary hover:underline font-extrabold uppercase tracking-widest"
                          >
                            Explore Tx ↗
                          </a>
                        )}
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>

        </div>
      ) : (
        /* PARTNER STAKING REWARDS BENTO GRID */
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
          {rewards.map((reward, idx) => (
            <div key={idx} className="glass-panel p-8 rounded-[3rem] border-white/5 hover:themed-border-soft transition-all group flex flex-col bg-black/40 shadow-2xl relative overflow-hidden">
              <div className="absolute -top-12 -right-12 w-32 h-32 themed-bg-soft blur-[50px] rounded-full group-hover:themed-bg-soft transition-all"></div>
              
              <div className="flex justify-between items-start mb-8 relative z-10">
                <div>
                  <h3 className="text-3xl font-black text-white group-hover:themed-text transition-colors uppercase tracking-tighter">{reward.name}</h3>
                  <p className="text-[9px] text-zinc-600 font-black uppercase tracking-[0.3em] mt-1 italic">Appreciation Pool</p>
                </div>
                <div className="w-12 h-12 bg-zinc-950 rounded-2xl flex items-center justify-center border border-white/10 group-hover:themed-border-soft transition-all">
                  <Heart className="text-zinc-700 group-hover:themed-text transition-colors" size={20} />
                </div>
              </div>
              
              <div className="space-y-6 flex-1 relative z-10">
                <div className="flex items-center gap-4 p-4 bg-zinc-950/50 rounded-2xl border border-white/5">
                  <div className="w-10 h-10 bg-zinc-900 rounded-xl flex items-center justify-center flex-shrink-0">
                    <Wallet size={18} className="themed-text" />
                  </div>
                  <div>
                    <div className="text-[8px] text-zinc-700 uppercase tracking-widest font-black">Hold Threshold</div>
                    <div className="text-zinc-300 font-black text-xs uppercase">{reward.hold}</div>
                  </div>
                </div>

                <div className="flex items-center gap-4 p-4 themed-bg-soft rounded-2xl border themed-border-soft">
                  <div className="w-10 h-10 themed-bg-soft rounded-xl flex items-center justify-center flex-shrink-0">
                    <Crosshair size={18} className="themed-text" />
                  </div>
                  <div>
                    <div className="text-[8px] themed-text opacity-60 uppercase tracking-widest font-black">Yield Generation</div>
                    <div className="themed-text font-black text-2xl tracking-tighter">{reward.apy} <span className="text-[10px] themed-text opacity-40 ml-1">APY</span></div>
                  </div>
                </div>

                <RewardCalculator apy={reward.apy} tokenName={reward.name} />
              </div>

              <button 
                onClick={handleStakingInitiate}
                className="w-full mt-10 py-5 bg-primary text-white rounded-3xl text-[12px] font-black uppercase tracking-[0.3em] transition-all border-[3px] border-[#81C7FB] shadow-[0_0_15px_rgba(129,199,251,0.5)] active:scale-95 relative z-10 overflow-hidden group/btn flex items-center justify-center gap-2"
              >
                <div className="absolute inset-0 bg-white/10 opacity-0 group-hover/btn:opacity-100 transition-opacity"></div>
                REWARDS SETUP <ExternalLink size={14} />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export default Staking;
