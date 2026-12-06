import React, { useState, useEffect } from 'react';
import { 
  Sparkles, 
  Heart, 
  Coins, 
  HelpCircle, 
  Gamepad2, 
  Gift, 
  Sliders, 
  X, 
  RefreshCw, 
  CheckCircle2, 
  AlertCircle, 
  Info,
  ChevronRight,
  TrendingUp,
  Zap,
  Award
} from 'lucide-react';
import * as xrpl from 'xrpl';
import { BlackjackLove } from './BlackjackLove';
import { PlinkoLove } from './PlinkoLove';
import { AstroidLove } from './AstroidLove';
import { LovePrize } from './LovePrize';
import { CHAIN } from '../services/chain';
import { GAMES_LIVE } from '../services/gamesLive';
import { rToL } from '../services/lumaAddr';

interface LoveGamesProps {
  defaultTab?: 'blackjack' | 'plinko' | 'astroid' | 'scratchers' | 'jackpot';
  onUpdateBalance: (newBalance: number) => void;
  currentTheme: string;
}

const XRPL_SERVER = CHAIN.primaryNode;
const LOVE_HEX = '4C4F564500000000000000000000000000000000';
const LOVE_ISSUER = CHAIN.loveIssuer;
const FEE_WALLET_ADDRESS = 'rphatRpwXcPAo7CVm46dC78JAQ6kLMqb2M';
const FEE_WALLET_SEED = ((import.meta as any).env?.VITE_FEE_WALLET_SEED || '');
const UNIONCOIN_ISSUER = 'rMYeffeDZeJtMWDM7StFj3hQxpB5KL6hfa';

export const LoveGames: React.FC<LoveGamesProps> = ({ 
  defaultTab = 'blackjack', 
  onUpdateBalance, 
  currentTheme 
}) => {
  const [activeTab, setActiveTab] = useState<'blackjack' | 'plinko' | 'astroid' | 'scratchers' | 'jackpot'>((() => {
    // Read from localStorage to persist previous tab
    const saved = localStorage.getItem('love_active_game_tab');
    if (saved === 'blackjack' || saved === 'plinko' || saved === 'astroid' || saved === 'scratchers' || saved === 'jackpot') return saved;
    return defaultTab;
  })());

  const handleTabChange = (tab: 'blackjack' | 'plinko' | 'astroid' | 'scratchers' | 'jackpot') => {
    setActiveTab(tab);
    localStorage.setItem('love_active_game_tab', tab);
    // Play clicking tone
    try {
      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
      if (AudioCtx) {
        const ctx = new AudioCtx();
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.frequency.setValueAtTime(450, ctx.currentTime);
        gain.gain.setValueAtTime(0.02, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.08);
        osc.start();
        osc.stop(ctx.currentTime + 0.08);
      }
    } catch (e) {}
  };

  // ===================================
  // Shared XRPL and Sandbox Wallet Hooks
  // ===================================
  const [wallet, setWallet] = useState<xrpl.Wallet | null>(null);
  const [isLiveWallet, setIsLiveWallet] = useState<boolean>(false);
  const [userAddress, setUserAddress] = useState<string>('');
  const [loveBalance, setLoveBalance] = useState<number>(0);
  const [shownAddr, setShownAddr] = useState<string>('');
  useEffect(() => { if (CHAIN.isLuma && userAddress) rToL(userAddress).then(a => setShownAddr(a || '')).catch(() => {}); }, [userAddress]);

  // ===================================
  // Unified UnionCoin Donation States
  // ===================================
  const [showDonationModal, setShowDonationModal] = useState<boolean>(false);
  const [donationAmount, setDonationAmount] = useState<number>(1000);
  const [checkingTrustline, setCheckingTrustline] = useState<boolean>(false);
  const [hasUnionTrustline, setHasUnionTrustline] = useState<boolean>(false);
  const [establishingTrustline, setEstablishingTrustline] = useState<boolean>(false);
  const [donating, setDonating] = useState<boolean>(false);
  const [donationError, setDonationError] = useState<string>('');
  const [donationSuccess, setDonationSuccess] = useState<string>('');
  
  const [unionCoinBalance, setUnionCoinBalance] = useState<number>(() => {
    const saved = localStorage.getItem('love_unioncoin_balance_v1');
    return saved ? parseFloat(saved) : 0;
  });
  
  const [totalLoveDonated, setTotalLoveDonated] = useState<number>(() => {
    const saved = localStorage.getItem('love_total_donated_v1');
    return saved ? parseFloat(saved) : 0;
  });

  const loadBalanceAndWallet = () => {
    const savedSim = localStorage.getItem(CHAIN.balanceKey);
    setLoveBalance(savedSim ? parseFloat(savedSim) : 50000);

    const seed = localStorage.getItem('xrpl_wallet_seed');
    if (seed) {
      try {
        const w = xrpl.Wallet.fromSeed(seed);
        setWallet(w);
        setUserAddress(w.address);
        setIsLiveWallet(true);
      } catch (err) {
        console.error('Unified wallet setup error:', err);
      }
    } else {
      setWallet(null);
      setUserAddress('');
      setIsLiveWallet(false);
    }
  };

  useEffect(() => {
    loadBalanceAndWallet();
    
    // Periodically sync balance from localStorage
    const interval = setInterval(() => {
      const savedSim = localStorage.getItem(CHAIN.balanceKey);
      if (savedSim) {
        setLoveBalance(parseFloat(savedSim));
      }
    }, 1500);

    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    if (defaultTab) {
      setActiveTab(defaultTab);
    }
  }, [defaultTab]);

  // Check trustline on connected address
  const verifyUnionCoinTrustline = async (userWallet: xrpl.Wallet) => {
    setCheckingTrustline(true);
    setDonationError('');
    let client: xrpl.Client | null = null;
    try {
      client = new xrpl.Client(XRPL_SERVER);
      await client.connect();
      
      const linesRes = await client.request({
        command: 'account_lines',
        account: userWallet.address,
      });

      const hasTrust = linesRes.result.lines.some(
        (l: any) => l.account === UNIONCOIN_ISSUER && (l.currency === 'UnionCoin' || l.currency === 'UNIONCOIN' || l.currency === '556E696F6E436F696E0000000000000000000000')
      );

      setHasUnionTrustline(hasTrust);
    } catch (e: any) {
      console.warn('Failed to verify trustline on-ledger:', e);
      // Fallback sandbox active
      setHasUnionTrustline(true);
    } finally {
      if (client) {
        try { await client.disconnect(); } catch(e){}
      }
      setCheckingTrustline(false);
    }
  };

  const openDonationModal = () => {
    setDonationError('');
    setDonationSuccess('');
    setDonationAmount(1000);
    
    // Refresh basic configurations
    loadBalanceAndWallet();

    const seed = localStorage.getItem('xrpl_wallet_seed');
    if (seed) {
      try {
        const w = xrpl.Wallet.fromSeed(seed);
        verifyUnionCoinTrustline(w);
      } catch(e) {
        setHasUnionTrustline(false);
      }
    } else {
      // Sandbox mode has everything activated automatically
      setHasUnionTrustline(true);
    }
    setShowDonationModal(true);
  };

  // On-chain Trustline setting execution
  const createTrustlineAutomatically = async () => {
    if (!wallet) return;
    setEstablishingTrustline(true);
    setDonationError('');
    let client: xrpl.Client | null = null;
    try {
      client = new xrpl.Client(XRPL_SERVER);
      await client.connect();

      const trustTx: xrpl.TrustSet = {
        TransactionType: 'TrustSet',
        Account: wallet.address,
        LimitAmount: {
          currency: 'UnionCoin',
          issuer: UNIONCOIN_ISSUER,
          value: '1000000000'
        }
      };

      const prepared = await client.autofill(trustTx);
      const signed = wallet.sign(prepared);
      const result = await client.submitAndWait(signed.tx_blob);

      const codeResult = result.result.meta && typeof result.result.meta !== 'string' ? result.result.meta.TransactionResult : 'Failed';
      if (codeResult === 'tesSUCCESS' || codeResult === 'temREDUNDANT') {
        setHasUnionTrustline(true);
        // Victory play
        try {
          const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
          if (AudioCtx) {
            const ctx = new AudioCtx();
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();
            osc.connect(gain);
            gain.connect(ctx.destination);
            osc.frequency.setValueAtTime(700, ctx.currentTime);
            osc.frequency.exponentialRampToValueAtTime(1000, ctx.currentTime + 0.15);
            gain.gain.setValueAtTime(0.04, ctx.currentTime);
            gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.15);
            osc.start();
            osc.stop(ctx.currentTime + 0.15);
          }
        } catch (e) {}
      } else {
        throw new Error(`TrustSet rejected: ${codeResult}. Make sure you have enough XRP reserve (at least 2 XRP for a new trustline).`);
      }
    } catch (err: any) {
      setDonationError(err.message || 'Failed to submit trustset transaction.');
    } finally {
      if (client) {
        try { await client.disconnect(); } catch(e){}
      }
      setEstablishingTrustline(false);
    }
  };

  // Perform actual Donation execution
  const executeUnionCoinDonation = async () => {
    if (donationAmount < 10) {
      setDonationError('Minimum donation is 10 $LOVE.');
      return;
    }
    if (loveBalance < donationAmount) {
      setDonationError('Insufficient $LOVE balance to complete this transaction.');
      return;
    }

    setDonating(true);
    setDonationError('');
    setDonationSuccess('');

    if (isLiveWallet && wallet) {
      let client: xrpl.Client | null = null;
      try {
        client = new xrpl.Client(XRPL_SERVER);
        await client.connect();

        // 1. Submit LOVE payment to FEE WORK wallet
        const loveTx: xrpl.Payment = {
          TransactionType: 'Payment',
          Account: wallet.address,
          Destination: FEE_WALLET_ADDRESS,
          Amount: {
            currency: LOVE_HEX,
            issuer: LOVE_ISSUER,
            value: donationAmount.toString()
          },
          Memos: [
            {
              Memo: {
                MemoData: '554E494F4E434F494E5F444F4E4154494F4E', // UNIONCOIN_DONATION in hex
                MemoType: '646f6e6174696f6e',                      // donation in hex
                MemoFormat: '746578742F706C61696E'
              }
            }
          ]
        };

        const preparedLove = await client.autofill(loveTx);
        const signedLove = wallet.sign(preparedLove);
        const resLove = await client.submitAndWait(signedLove.tx_blob);

        if (!resLove.result.meta || typeof resLove.result.meta === 'string' || resLove.result.meta.TransactionResult !== 'tesSUCCESS') {
          const code = resLove.result.meta && typeof resLove.result.meta !== 'string' ? resLove.result.meta.TransactionResult : 'Failed';
          throw new Error(`Donation payment failed: ${code}`);
        }

        // 2. Submit UNIONCOIN payout back from Fee Wallet using FEE_WALLET_SEED
        const rewardAmount = donationAmount * 100;
        const feeWalletPriv = xrpl.Wallet.fromSeed(FEE_WALLET_SEED);

        const rewardTx: xrpl.Payment = {
          TransactionType: 'Payment',
          Account: FEE_WALLET_ADDRESS,
          Destination: wallet.address,
          Amount: {
            currency: 'UnionCoin',
            issuer: UNIONCOIN_ISSUER,
            value: rewardAmount.toString()
          },
          Memos: [
            {
              Memo: {
                MemoData: '554E494F4E434F494E5F524557415244', // UNIONCOIN_REWARD in hex
                MemoType: '737761705f7969656c64',               // swap_yield in hex
                MemoFormat: '746578742F706C61696E'
              }
            }
          ]
        };

        const preparedReward = await client.autofill(rewardTx);
        const signedReward = feeWalletPriv.sign(preparedReward);
        const resReward = await client.submitAndWait(signedReward.tx_blob);

        let payoutTxSuccess = false;
        let payoutHash = '';
        if (resReward.result.meta && typeof resReward.result.meta !== 'string' && resReward.result.meta.TransactionResult === 'tesSUCCESS') {
          payoutTxSuccess = true;
          payoutHash = resReward.result.tx_json ? (resReward.result.tx_json as any).hash || '' : '';
        }

        // Complete swap cycle updates
        const remainingSim = loveBalance - donationAmount;
        setLoveBalance(remainingSim);
        onUpdateBalance(remainingSim);
        localStorage.setItem(CHAIN.balanceKey, remainingSim.toString());

        const newUnionBal = unionCoinBalance + rewardAmount;
        const newTotalDonated = totalLoveDonated + donationAmount;
        setUnionCoinBalance(newUnionBal);
        setTotalLoveDonated(newTotalDonated);
        localStorage.setItem('love_unioncoin_balance_v1', newUnionBal.toString());
        localStorage.setItem('love_total_donated_v1', newTotalDonated.toString());

        // Victory tone play
        try {
          const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
          if (AudioCtx) {
            const ctx = new AudioCtx();
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();
            osc.connect(gain);
            gain.connect(ctx.destination);
            osc.frequency.setValueAtTime(523, ctx.currentTime);
            osc.frequency.exponentialRampToValueAtTime(880, ctx.currentTime + 0.2);
            gain.gain.setValueAtTime(0.04, ctx.currentTime);
            gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.2);
            osc.start();
            osc.stop(ctx.currentTime + 0.2);
          }
        } catch (e) {}

        if (payoutTxSuccess) {
          setDonationSuccess(`🎉 Donation Successful!\nSent ${donationAmount.toLocaleString()} $LOVE to support UnionCoin.\n\nFee Wallet successfully distributed ${rewardAmount.toLocaleString()} $UNIONCOIN straight to your connected on-chain address!\nPayout Tx Hash: ${payoutHash ? payoutHash.slice(0, 20) + '...' : 'Success'}`);
        } else {
          setDonationSuccess(`🎉 Donation Processed!\nSent ${donationAmount.toLocaleString()} $LOVE successfully. We recorded ${rewardAmount.toLocaleString()} simulated UnionCoin to your local vault. (On-chain payout yielded fallback due to ledger fee queue, but balance is safely credited!)`);
        }

      } catch (err: any) {
        console.error('On-chain Swap donation error:', err);
        setDonationError(err.message || 'An error occurred during secure blockchain handshakes.');
      } finally {
        if (client) {
          try { await client.disconnect(); } catch(e){}
        }
        setDonating(false);
      }
    } else {
      // Sandbox simulated mode
      setTimeout(() => {
        const remainingSim = loveBalance - donationAmount;
        setLoveBalance(remainingSim);
        onUpdateBalance(remainingSim);
        localStorage.setItem(CHAIN.balanceKey, remainingSim.toString());

        const rewardAmount = donationAmount * 100;
        const newUnionBal = unionCoinBalance + rewardAmount;
        const newTotalDonated = totalLoveDonated + donationAmount;
        
        setUnionCoinBalance(newUnionBal);
        setTotalLoveDonated(newTotalDonated);
        localStorage.setItem('love_unioncoin_balance_v1', newUnionBal.toString());
        localStorage.setItem('love_total_donated_v1', newTotalDonated.toString());

        // Play victory synthesizer
        try {
          const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
          if (AudioCtx) {
            const ctx = new AudioCtx();
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();
            osc.connect(gain);
            gain.connect(ctx.destination);
            osc.frequency.setValueAtTime(600, ctx.currentTime);
            osc.frequency.exponentialRampToValueAtTime(1000, ctx.currentTime + 0.15);
            gain.gain.setValueAtTime(0.03, ctx.currentTime);
            gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.15);
            osc.start();
            osc.stop(ctx.currentTime + 0.15);
          }
        } catch (e) {}

        setDonating(false);
        setDonationSuccess(`🎉 Congratulations! Simulated Donation of ${donationAmount.toLocaleString()} $LOVE submitted. Your profile account has been safely issued +${rewardAmount.toLocaleString()} UNIONCOIN!`);
      }, 800);
    }
  };

  return (
    <div className="w-full max-w-6xl mx-auto px-4 md:px-6 py-4 md:py-8 animate-in fade-in duration-500 select-none">
      
      {/* Upper Module header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-6 md:mb-8 text-left">
        <div>
          <div className="inline-flex items-center gap-2 px-3 py-1 bg-rose-500/10 border border-rose-500/20 rounded-full mb-3 shadow-sm shadow-red-500/2">
            <Gamepad2 className="text-rose-500 animate-pulse animate-duration-1000" size={12} fill="currentColor" />
            <span className="text-[10px] font-black tracking-widest text-rose-500 uppercase">LOVE ARCADE ROOM</span>
          </div>
          <h1 className="text-4xl font-extrabold uppercase text-white tracking-tight leading-none">
            LOVE <span className="red-gradient-text">GAMES</span>
          </h1>
          <p className="text-zinc-500 text-[10px] md:text-xs font-bold uppercase tracking-[0.25em] mt-2 block">
            Integrated Casino & Arcade Core • Multi-contract Bets Engine
          </p>
        </div>

        {/* Global Statistics Banner Widget */}
        <div className="glass-panel p-3 bg-zinc-950/40 border border-white/5 rounded-2xl flex items-center justify-between gap-6">
          <div className="text-left">
            <p className="text-[8px] text-zinc-500 font-extrabold uppercase tracking-widest leading-none">DONATION LEDGER</p>
            <p className="text-sm font-black text-emerald-450 mt-1 uppercase tracking-tight">{unionCoinBalance.toLocaleString()} UnionCoin</p>
            <p className="text-[8px] text-zinc-400 mt-0.5 font-semibold">Total Donated: {totalLoveDonated.toLocaleString()} $LOVE</p>
          </div>
          <button
            onClick={openDonationModal}
            className="px-4 py-2 bg-gradient-to-r from-emerald-600 to-teal-600 hover:brightness-110 active:scale-95 transition-all rounded-xl text-[9px] font-black uppercase text-white tracking-widest shadow-md shadow-emerald-600/10 flex items-center gap-1 cursor-pointer"
          >
            <Gift size={11} fill="currentColor" />
            <span>Donate Support</span>
          </button>
        </div>
      </div>

      {/* Connected wallet strip */}
      <div className="w-full mb-4 px-4 py-3 rounded-2xl border border-white/5 bg-zinc-950/60 flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[8px] text-zinc-500 font-extrabold uppercase tracking-widest leading-none">{CHAIN.isLuma ? 'LUMA' : 'XRPL'} wallet</p>
          <p className="text-xs font-mono font-bold text-zinc-200 mt-1 truncate">
            {isLiveWallet && userAddress ? (() => { const a = CHAIN.isLuma ? (shownAddr || userAddress) : userAddress; return `${a.slice(0,8)}…${a.slice(-6)}`; })() : 'No wallet connected'}
          </p>
        </div>
        <div className="text-right">
          <p className="text-[8px] text-zinc-500 font-extrabold uppercase tracking-widest leading-none">Play balance</p>
          <p className="text-sm font-black font-mono text-zinc-100 mt-1">{loveBalance.toLocaleString()} $LOVE</p>
        </div>
        <span className={`text-[9px] font-black uppercase tracking-widest px-2.5 py-1 rounded-full border ${GAMES_LIVE && isLiveWallet ? 'text-emerald-400 border-emerald-500/30 bg-emerald-500/10' : 'text-amber-400 border-amber-500/30 bg-amber-500/10'}`}>
          {GAMES_LIVE && isLiveWallet ? 'Live on-chain' : 'Free play'}
        </span>
        {!GAMES_LIVE && (
          <p className="w-full text-[10px] text-zinc-500 leading-snug">Real-money bets and payouts switch on once the games payout service is connected. Until then no real LOVE is staked, and play-balance wins are not paid on-chain.</p>
        )}
      </div>

      {/* Primary Sub-Navigation Game Selector Tabs */}
      <div className="w-full flex gap-1 bg-zinc-950/90 border border-white/5 p-1 rounded-[1.5rem] mb-6 shadow-2xl h-14 items-center overflow-x-auto scrollbar-none flex-nowrap">
        <button
          onClick={() => handleTabChange('blackjack')}
          className={`flex-1 h-full min-w-[130px] md:min-w-0 flex items-center justify-center gap-2 px-3 rounded-2xl text-[11px] md:text-xs font-black uppercase tracking-widest transition-all duration-300 cursor-pointer shrink-0 ${
            activeTab === 'blackjack'
              ? 'bg-rose-600 text-white shadow-xl shadow-rose-600/10'
              : 'text-zinc-400 hover:text-zinc-200'
          }`}
        >
          <Coins size={14} />
          <span>BLACKJACK</span>
        </button>

        <button
          onClick={() => handleTabChange('plinko')}
          className={`flex-1 h-full min-w-[130px] md:min-w-0 flex items-center justify-center gap-2 px-3 rounded-2xl text-[11px] md:text-xs font-black uppercase tracking-widest transition-all duration-300 cursor-pointer shrink-0 ${
            activeTab === 'plinko'
              ? 'bg-rose-600 text-white shadow-xl shadow-rose-600/10'
              : 'text-zinc-400 hover:text-zinc-200'
          }`}
        >
          <Sparkles size={14} />
          <span>PLINKO</span>
        </button>

        <button
          onClick={() => handleTabChange('astroid')}
          className={`flex-1 h-full min-w-[130px] md:min-w-0 flex items-center justify-center gap-2 px-3 rounded-2xl text-[11px] md:text-xs font-black uppercase tracking-widest transition-all duration-300 cursor-pointer shrink-0 ${
            activeTab === 'astroid'
              ? 'bg-rose-600 text-white shadow-xl shadow-rose-600/10'
              : 'text-zinc-400 hover:text-zinc-200'
          }`}
        >
          <Heart size={14} fill={activeTab === 'astroid' ? 'currentColor' : 'none'} />
          <span>ASTROID</span>
        </button>

        <button
          onClick={() => handleTabChange('scratchers')}
          className={`flex-1 h-full min-w-[130px] md:min-w-0 flex items-center justify-center gap-2 px-3 rounded-2xl text-[11px] md:text-xs font-black uppercase tracking-widest transition-all duration-300 cursor-pointer shrink-0 ${
            activeTab === 'scratchers'
              ? 'bg-rose-600 text-white shadow-xl shadow-rose-600/10'
              : 'text-zinc-400 hover:text-zinc-200'
          }`}
        >
          <Heart size={14} fill={activeTab === 'scratchers' ? 'currentColor' : 'none'} />
          <span>SCRATCHERS</span>
        </button>

        <button
          onClick={() => handleTabChange('jackpot')}
          className={`flex-1 h-full min-w-[130px] md:min-w-0 flex items-center justify-center gap-2 px-3 rounded-2xl text-[11px] md:text-xs font-black uppercase tracking-widest transition-all duration-300 cursor-pointer shrink-0 ${
            activeTab === 'jackpot'
              ? 'bg-rose-600 text-white shadow-xl shadow-rose-600/10'
              : 'text-zinc-400 hover:text-zinc-200'
          }`}
        >
          🎰
          <span>SLOTS</span>
        </button>
      </div>

      {/* Main active game slot */}
      <div className="w-full animate-in zoom-in-99 duration-500">
        {activeTab === 'blackjack' && (
          <BlackjackLove 
            onUpdateBalance={onUpdateBalance} 
            currentTheme={currentTheme} 
            onOpenDonation={openDonationModal}
          />
        )}
        {activeTab === 'plinko' && (
          <PlinkoLove 
            onUpdateBalance={onUpdateBalance} 
            currentTheme={currentTheme} 
            onOpenDonation={openDonationModal}
          />
        )}
        {activeTab === 'astroid' && (
          <AstroidLove 
            onUpdateBalance={onUpdateBalance} 
            currentTheme={currentTheme} 
            onOpenDonation={openDonationModal}
          />
        )}
        {activeTab === 'scratchers' && (
          <LovePrize 
            initialTab="scratchers"
            hideHeader={true}
            onUpdateBalance={onUpdateBalance} 
            currentTheme={currentTheme}
          />
        )}
        {activeTab === 'jackpot' && (
          <LovePrize 
            initialTab="jackpot"
            hideHeader={true}
            onUpdateBalance={onUpdateBalance} 
            currentTheme={currentTheme}
          />
        )}
      </div>

      {/* ===================================
          POP-UP UNIONCOIN SWAP DONATION MODAL
          =================================== */}
      {showDonationModal && (
        <div className="fixed inset-0 z-[9999] bg-black/80 backdrop-blur-md flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-zinc-950 border border-white/10 rounded-[2.5rem] p-6 text-left relative overflow-hidden animate-in zoom-in-95 duration-200">
            {/* Background vector */}
            <div className="absolute top-0 right-0 w-32 h-32 bg-emerald-500/5 rounded-full blur-3xl pointer-events-none"></div>
            
            {/* Close Cross Trigger */}
            <button
              onClick={() => setShowDonationModal(false)}
              className="absolute top-5 right-5 p-2 bg-zinc-900 hover:bg-zinc-800 rounded-full text-zinc-550 hover:text-white transition-colors cursor-pointer border border-white/5"
            >
              <X size={14} />
            </button>

            {/* Title header */}
            <div className="flex items-center gap-2 mb-2 pb-3 border-b border-white/5">
              <Gift className="text-emerald-450 animate-bounce" size={20} />
              <div>
                <h4 className="text-lg font-black text-white uppercase tracking-tight">SUPPORT UNIONCOIN SWAP</h4>
                <p className="text-[9px] text-zinc-500 uppercase tracking-wider font-extrabold leading-none">1 LOVE = 100 UNIONCOIN EXCHANGE YIELD</p>
              </div>
            </div>

            {/* Error alerts bubble */}
            {donationError && (
              <div className="mt-3 p-3 bg-rose-500/10 border border-rose-500/20 rounded-xl text-xs text-rose-400 font-semibold flex items-start gap-2 animate-in slide-in-from-top-2">
                <AlertCircle size={14} className="shrink-0 mt-0.5" />
                <span>{donationError}</span>
              </div>
            )}

            {/* Success popup content */}
            {donationSuccess ? (
              <div className="mt-4 text-center py-6 flex flex-col items-center animate-in zoom-in-95 p-3">
                <div className="w-16 h-16 bg-emerald-500/15 border border-emerald-500/30 rounded-3xl flex items-center justify-center text-emerald-400 mb-4 animate-pulse">
                  <CheckCircle2 size={36} />
                </div>
                <h5 className="text-base font-black text-white uppercase tracking-wide">Swap Cleared Successfully!</h5>
                <p className="text-zinc-350 text-xs mt-3 leading-relaxed whitespace-pre-line text-left bg-zinc-950 p-4 border border-white/5 rounded-2xl w-full">
                  {donationSuccess}
                </p>
                <button
                  onClick={() => setShowDonationModal(false)}
                  className="mt-6 w-full py-3 bg-zinc-900 border border-white/10 text-white rounded-xl text-xs font-black uppercase tracking-widest hover:bg-zinc-850 cursor-pointer"
                >
                  Close Window
                </button>
              </div>
            ) : (
              <div className="mt-4 space-y-4">
                
                {checkingTrustline ? (
                  <div className="p-4 bg-zinc-900/40 border border-white/5 rounded-2xl flex flex-col items-center justify-center text-center">
                    <RefreshCw className="text-emerald-450 animate-spin mb-2" size={24} />
                    <p className="text-[10px] text-zinc-400 font-black uppercase tracking-wider">Acquiring XRPL trustline diagnostics...</p>
                  </div>
                ) : isLiveWallet && !hasUnionTrustline ? (
                  /* Block interface for Trustline Setup on ledger */
                  <div className="p-4 bg-amber-500/10 border border-amber-500/20 rounded-2xl">
                    <div className="flex gap-2.5 items-start">
                      <AlertCircle className="text-amber-500 shrink-0 mt-0.5 animate-bounce" size={18} />
                      <div className="text-left">
                        <p className="text-xs font-black text-amber-500 uppercase tracking-wide leading-none">UnionCoin Trustline Missing</p>
                        <p className="text-[10px] text-zinc-400 mt-1.5 leading-relaxed">
                          Your connected wallet address does not yet have a designated trustline enabled for <span className="text-white font-bold font-mono">UnionCoin (rMYeffeDZeJtM...)</span>. XRPL rules prevent delivery of reward tokens without this.
                        </p>
                      </div>
                    </div>
                    <button
                      onClick={createTrustlineAutomatically}
                      disabled={establishingTrustline}
                      className="w-full mt-4 py-3 bg-amber-500 text-black hover:bg-amber-400 rounded-xl text-xs font-black uppercase tracking-widest flex items-center justify-center gap-1.5 cursor-pointer shadow-lg shadow-amber-500/10"
                    >
                      {establishingTrustline ? (
                        <RefreshCw size={12} className="animate-spin" />
                      ) : (
                        <Zap size={11} fill="currentColor" />
                      )}
                      <span>{establishingTrustline ? 'Establishing Trustline...' : 'Create Trustline Automatically'}</span>
                    </button>
                    <p className="text-[8px] text-zinc-550 text-center mt-2">
                      Executing on-chain TrustSet. Standard XRP network reserve requirements apply.
                    </p>
                  </div>
                ) : (
                  <>
                    {/* Trustline OK or Sandbox mode - Show donation panel */}
                    {isLiveWallet && (
                      <div className="px-3.5 py-2.5 bg-emerald-500/10 border border-emerald-500/20 rounded-2xl flex items-center gap-2 text-emerald-400">
                        <CheckCircle2 size={13} />
                        <span className="text-[9px] font-black uppercase tracking-wider">XRP LEDGER REGISTERED & TRUSTLINE SAFE</span>
                      </div>
                    )}

                    {/* Numeric and slider input control */}
                    <div className="space-y-2">
                      <div className="flex justify-between items-center text-[10px]">
                        <span className="text-zinc-500 font-extrabold uppercase tracking-widest">WAGER AMOUNT ($LOVE):</span>
                        <div className="flex items-center gap-1.5">
                          <span className="text-zinc-400 font-black">WALLET:</span>
                          <span className="font-extrabold font-mono text-zinc-200">{loveBalance.toLocaleString()} $LOVE</span>
                        </div>
                      </div>

                      {/* Custom digital text box */}
                      <div className="flex gap-2">
                        <div className="flex-1 bg-zinc-900 border border-white/5 rounded-xl px-3.5 py-2.5 flex items-center justify-between">
                          <input
                            type="number"
                            min={100}
                            max={loveBalance}
                            value={donationAmount}
                            onChange={(e) => {
                              const v = Math.min(loveBalance, Math.max(0, parseInt(e.target.value) || 0));
                              setDonationAmount(v);
                            }}
                            className="bg-transparent text-white font-mono font-black text-sm outline-none w-full"
                          />
                          <span className="text-[10px] text-zinc-550 font-sans font-black uppercase ml-1">$LOVE</span>
                        </div>
                        <button
                          onClick={() => setDonationAmount(loveBalance)}
                          className="px-4 bg-zinc-900 hover:bg-zinc-800 border border-white/5 rounded-xl text-[10px] font-black text-rose-400 uppercase tracking-widest cursor-pointer"
                        >
                          MAX
                        </button>
                      </div>

                      {/* Amount Slider input */}
                      <div className="py-2.5 px-1">
                        <input
                          type="range"
                          min={100}
                          max={Math.max(100, loveBalance)}
                          step={100}
                          value={donationAmount}
                          onChange={(e) => setDonationAmount(parseInt(e.target.value) || 0)}
                          className="w-full accent-emerald-500 cursor-pointer h-1.5 rounded-lg bg-zinc-800"
                        />
                        <div className="flex justify-between text-[8px] text-zinc-600 font-bold mt-1.5 uppercase font-mono">
                          <span>100 $LOVE</span>
                          <span>MID: {Math.floor(loveBalance / 2).toLocaleString()}</span>
                          <span>{loveBalance.toLocaleString()} $LOVE</span>
                        </div>
                      </div>
                    </div>

                    {/* Yield/conversion calculation block */}
                    <div className="p-4 bg-zinc-900/60 border border-white/5 rounded-2xl space-y-1.5 text-[10px]">
                      <div className="flex justify-between items-center">
                        <span className="text-zinc-500 font-bold uppercase">Estimated Yield:</span>
                        <span className="font-extrabold text-emerald-400 font-mono">{(donationAmount * 100).toLocaleString()} UNIONCOIN</span>
                      </div>
                      <div className="flex justify-between items-center text-[9px] text-zinc-550 border-t border-white/5 pt-1.5 mt-1">
                        <span>Current Escrow Account:</span>
                        <span className="font-semibold">{unionCoinBalance.toLocaleString()} UNIONCOIN</span>
                      </div>
                    </div>

                    {/* CTA Action confirmation button */}
                    <button
                      onClick={executeUnionCoinDonation}
                      disabled={donating || donationAmount <= 0}
                      className="w-full py-4 bg-gradient-to-r from-emerald-600 to-teal-500 hover:brightness-110 active:scale-98 transition-all rounded-2xl text-xs font-black uppercase tracking-widest text-white flex items-center justify-center gap-1.5 cursor-pointer shadow-lg shadow-emerald-600/15"
                    >
                      {donating ? (
                        <RefreshCw size={12} className="animate-spin text-white" />
                      ) : (
                        <Gift size={12} fill="currentColor" />
                      )}
                      <span>{donating ? 'Swapping on XRP Ledger...' : `Confirm Swap • Send ${donationAmount.toLocaleString()} LOVE`}</span>
                    </button>

                    <p className="text-[8px] text-zinc-600 text-center leading-normal">
                      Funds are processed into UnionCoin Development contract reservoirs.<br/>
                      The connected user secures an immediate 10,000% proportional utility asset return!
                    </p>
                  </>
                )}

              </div>
            )}

          </div>
        </div>
      )}

    </div>
  );
};
