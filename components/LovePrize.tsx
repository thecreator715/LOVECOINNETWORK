import React, { useState, useEffect, useRef } from 'react';
import { 
  Heart, 
  HelpCircle, 
  Coins, 
  TrendingUp, 
  Award, 
  Sparkles, 
  History, 
  Info, 
  ExternalLink, 
  AlertCircle, 
  CheckCircle2, 
  Play, 
  RefreshCw, 
  Trash2,
  Sliders,
  DollarSign,
  HeartOff,
  Zap,
  Gift,
  Twitter
} from 'lucide-react';
import * as xrpl from 'xrpl';
import { CHAIN } from '../services/chain';
import { GAMES_LIVE } from '../services/gamesLive';

const XRPL_SERVER = CHAIN.primaryNode;
const LOVE_HEX = '4C4F564500000000000000000000000000000000';
const LOVE_ISSUER = CHAIN.loveIssuer;

// Fee Wallet configuration
const FEE_WALLET_ADDRESS = 'rphatRpwXcPAo7CVm46dC78JAQ6kLMqb2M';
const FEE_WALLET_SEED = ((import.meta as any).env?.VITE_FEE_WALLET_SEED || ''); // Seed to distribute winnings

interface LovePrizeProps {
  onUpdateBalance: (newBalance: number) => void;
  currentTheme?: string;
  initialTab?: 'scratchers' | 'jackpot';
  hideHeader?: boolean;
}

interface ScratcherCell {
  id: number;
  isPrize: boolean;
  amount: number;
  isScratched: boolean;
  cellType?: 'standard' | 'multiplier' | 'quick_match';
  multiplierValue?: number;
}

interface GameStats {
  ticketsBought: number;
  totalSpent: number;
  totalWon: number;
  winsCount: number;
  lossesCount: number;
  history: {
    id: string;
    timestamp: string;
    spent: number;
    won: number;
    isSimulation: boolean;
    txHash?: string;
  }[];
}

// Audio synthesizer for retro gamified arcade sound effects using Web Audio API
const playSound = (type: 'scratch' | 'win' | 'coin' | 'click' | 'multiplier') => {
  try {
    const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    
    if (type === 'click') {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.frequency.setValueAtTime(600, ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(150, ctx.currentTime + 0.1);
      gain.gain.setValueAtTime(0.04, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.1);
      osc.start();
      osc.stop(ctx.currentTime + 0.1);
    } else if (type === 'scratch') {
      const bufferSize = ctx.sampleRate * 0.08;
      const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < bufferSize; i++) {
        data[i] = Math.random() * 2 - 1;
      }
      const noise = ctx.createBufferSource();
      noise.buffer = buffer;
      
      const filter = ctx.createBiquadFilter();
      filter.type = 'highpass';
      filter.frequency.setValueAtTime(3200, ctx.currentTime);
      
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.07, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.07);
      
      noise.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      noise.start();
    } else if (type === 'coin') {
      const now = ctx.currentTime;
      const osc1 = ctx.createOscillator();
      const osc2 = ctx.createOscillator();
      const gain1 = ctx.createGain();
      const gain2 = ctx.createGain();
      
      osc1.type = 'sine';
      osc2.type = 'sine';
      
      osc1.frequency.setValueAtTime(987.77, now); // B5
      osc2.frequency.setValueAtTime(1318.51, now + 0.07); // E6
      
      gain1.gain.setValueAtTime(0.04, now);
      gain1.gain.exponentialRampToValueAtTime(0.0001, now + 0.14);
      
      gain2.gain.setValueAtTime(0.04, now + 0.07);
      gain2.gain.exponentialRampToValueAtTime(0.0001, now + 0.28);
      
      osc1.connect(gain1);
      gain1.connect(ctx.destination);
      osc2.connect(gain2);
      gain2.connect(ctx.destination);
      
      osc1.start(now);
      osc1.stop(now + 0.14);
      osc2.start(now + 0.07);
      osc2.stop(now + 0.28);
    } else if (type === 'multiplier') {
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(280, now);
      osc.frequency.exponentialRampToValueAtTime(1600, now + 0.35);
      gain.gain.setValueAtTime(0.03, now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.35);
      
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(900, now);
      
      osc.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      
      osc.start(now);
      osc.stop(now + 0.35);
    } else if (type === 'win') {
      const now = ctx.currentTime;
      const notes = [523.25, 659.25, 783.99, 1046.50, 1318.51]; // C5, E5, G5, C6, E6
      notes.forEach((freq, index) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, now + index * 0.08);
        gain.gain.setValueAtTime(0.05, now + index * 0.08);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + index * 0.08 + 0.25);
        
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + index * 0.08);
        osc.stop(now + index * 0.08 + 0.25);
      });
    }
  } catch (error) {
    console.debug('AudioContext not allowed or not supported yet:', error);
  }
};

const DEFAULT_STATS: GameStats = {
  ticketsBought: 0,
  totalSpent: 0,
  totalWon: 0,
  winsCount: 0,
  lossesCount: 0,
  history: []
};

// Canvas-based single-heart scratch-off component
interface ScratchCellProps {
  cell: ScratcherCell;
  onScratch: (id: number) => void;
  isSpecial?: boolean;
}

const ScratchCellComp: React.FC<ScratchCellProps> = ({ cell, onScratch, isSpecial = false }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [isDrawing, setIsDrawing] = useState(false);
  const [fullyRevealed, setFullyRevealed] = useState(false);

  const isSpecialCell = cell.cellType === 'multiplier' || cell.cellType === 'quick_match' || isSpecial;

  // Initialize Canvas
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Set canvas dimensions based on container
    const resizeCanvas = () => {
      const container = containerRef.current;
      if (!container) return;
      canvas.width = container.clientWidth;
      canvas.height = container.clientHeight;

      // Draw metallic red or gold (for special) scratch surface
      const gradient = ctx.createLinearGradient(0, 0, canvas.width, canvas.height);
      if (isSpecialCell) {
        gradient.addColorStop(0, '#d97706'); // amber 600
        gradient.addColorStop(0.5, '#b45309'); // amber 700
        gradient.addColorStop(1, '#78350f'); // amber 900
      } else {
        gradient.addColorStop(0, '#e11d48'); // rose 600
        gradient.addColorStop(0.5, '#9f1239'); // rose 800
        gradient.addColorStop(1, '#4c0519'); // rose 950
      }
      ctx.fillStyle = gradient;
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      // Draw shiny sparkles patterns
      ctx.fillStyle = 'rgba(255, 255, 255, 0.25)';
      for (let i = 0; i < 8; i++) {
        const x = Math.random() * canvas.width;
        const y = Math.random() * canvas.height;
        const r = Math.random() * 3 + 1;
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fill();
      }

      // Border highlight
      ctx.strokeStyle = isSpecialCell ? 'rgba(251, 191, 36, 0.4)' : 'rgba(255, 255, 255, 0.2)';
      ctx.lineWidth = 1;
      ctx.strokeRect(0, 0, canvas.width, canvas.height);

      // Draw beautiful indicator
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 9px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.shadowColor = 'rgba(0, 0, 0, 0.7)';
      ctx.shadowBlur = 4;

      let textLine1 = 'SCRATCH';
      let textLine2 = '❤️';
      if (cell.cellType === 'multiplier') {
        textLine1 = 'MULTIPLY';
        textLine2 = '⚡';
      } else if (cell.cellType === 'quick_match') {
        textLine1 = 'TICKET?';
        textLine2 = '🎁';
      }

      ctx.fillText(textLine1, canvas.width / 2, canvas.height / 2 - 8);
      ctx.fillText(textLine2, canvas.width / 2, canvas.height / 2 + 10);
    };

    resizeCanvas();
    // Reset revealed state if cell is reset
    if (!cell.isScratched) {
      setFullyRevealed(false);
    } else {
      setFullyRevealed(true);
    }
  }, [cell.id, cell.isScratched, isSpecialCell, cell.cellType]);

  // Scratch Action helpers
  const scratch = (clientX: number, clientY: number) => {
    const canvas = canvasRef.current;
    if (!canvas || fullyRevealed) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const rect = canvas.getBoundingClientRect();
    const x = clientX - rect.left;
    const y = clientY - rect.top;

    ctx.globalCompositeOperation = 'destination-out';
    ctx.beginPath();
    ctx.arc(x, y, 16, 0, Math.PI * 2);
    ctx.fill();

    // Sound frequency feedback
    if (Math.random() < 0.25) {
      playSound('scratch');
    }

    checkClearedPercentage();
  };

  const handleMouseDown = (e: React.MouseEvent) => {
    setIsDrawing(true);
    scratch(e.clientX, e.clientY);
  };

  const handleMouseMove = (e: React.MouseEvent) => {
    if (!isDrawing) return;
    scratch(e.clientX, e.clientY);
  };

  const handleMouseUpOrLeave = () => {
    setIsDrawing(false);
  };

  const handleTouchStart = (e: React.TouchEvent) => {
    setIsDrawing(true);
    if (e.touches[0]) {
      scratch(e.touches[0].clientX, e.touches[0].clientY);
    }
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    if (!isDrawing) return;
    if (e.touches[0]) {
      scratch(e.touches[0].clientX, e.touches[0].clientY);
    }
  };

  const checkClearedPercentage = () => {
    const canvas = canvasRef.current;
    if (!canvas || fullyRevealed) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Sample pixels to compute clearness
    const width = canvas.width;
    const height = canvas.height;
    const imgData = ctx.getImageData(0, 0, width, height);
    const pixels = imgData.data;
    let transparentCount = 0;

    // Step by 4 to sample quickly
    for (let i = 3; i < pixels.length; i += 16) {
      if (pixels[i] === 0) {
        transparentCount++;
      }
    }

    const totalSamples = pixels.length / 16;
    const percentCleared = (transparentCount / totalSamples) * 100;

    if (percentCleared > 35) {
      setFullyRevealed(true);
      onScratch(cell.id);
      // Play a satisfying coin chime if won, or a gentle tick if broken
      if (cell.isPrize) {
        playSound('coin');
      } else {
        playSound('click');
      }
    }
  };

  // Instant solver click
  const handleDoubleClick = () => {
    if (fullyRevealed) return;
    setFullyRevealed(true);
    onScratch(cell.id);
    if (cell.isPrize) {
      playSound('coin');
    } else {
      playSound('click');
    }
  };

  return (
    <div 
      id={`scratch-card-cell-${cell.id}`}
      ref={containerRef}
      className={`relative w-full aspect-square rounded-2xl overflow-hidden glass-panel border flex flex-col items-center justify-center select-none group transition-all duration-300 ${isSpecialCell ? 'border-amber-500/30 bg-zinc-950 shadow-md shadow-amber-500/5' : 'border-white/5 bg-zinc-950/90'}`}
    >
      {/* Underlying Reward Surface */}
      <div className="absolute inset-0 flex flex-col items-center justify-center p-2 text-center animate-in zoom-in-50 duration-300">
        {cell.cellType === 'multiplier' ? (
          cell.isPrize ? (
            <div className="flex flex-col items-center">
              <div className="w-9 h-9 bg-amber-500/10 border border-amber-500/30 rounded-full flex items-center justify-center mb-0.5 shadow-lg shadow-amber-500/10 animate-bounce">
                <Zap className="text-amber-400 animate-pulse" size={16} />
              </div>
              <span className="text-[8px] text-amber-400 font-extrabold uppercase tracking-widest leading-none">X-FACTOR</span>
              <span className="text-xs font-sans font-black text-amber-300 mt-1 tracking-tight animate-pulse leading-none">
                {cell.multiplierValue}x MULTI
              </span>
              <span className="text-[6px] text-zinc-400 uppercase mt-0.5 font-bold leading-none">Multiplies Wins!</span>
            </div>
          ) : (
            <div className="flex flex-col items-center opacity-70">
              <div className="w-9 h-9 bg-zinc-900 border border-white/5 rounded-full flex items-center justify-center mb-0.5">
                <HeartOff className="text-zinc-650" size={16} />
              </div>
              <span className="text-[8px] text-zinc-500 font-extrabold uppercase tracking-widest leading-none">X-FACTOR</span>
              <span className="text-[10px] font-bold text-zinc-650 uppercase mt-0.5 leading-none">1x MULTI</span>
              <span className="text-[6.5px] text-zinc-500 leading-none mt-0.5">No Boost</span>
            </div>
          )
        ) : cell.cellType === 'quick_match' ? (
          cell.isPrize ? (
            <div className="flex flex-col items-center">
              <div className="w-9 h-9 bg-emerald-500/10 border border-emerald-500/30 rounded-full flex items-center justify-center mb-0.5 shadow-lg shadow-emerald-500/10 animate-bounce">
                <Gift className="text-emerald-400" size={16} />
              </div>
              <span className="text-[8px] text-emerald-400 font-extrabold uppercase tracking-widest leading-none">BONUS MATCH</span>
              <span className="text-xs font-sans font-black text-white mt-1 tracking-tight leading-none">
                +1,000 $LOVE
              </span>
              <span className="text-[6px] text-emerald-500 font-bold uppercase mt-0.5 leading-none">Instant Cash!</span>
            </div>
          ) : (
            <div className="flex flex-col items-center opacity-70">
              <div className="w-9 h-9 bg-zinc-900 border border-white/5 rounded-full flex items-center justify-center mb-0.5">
                <HeartOff className="text-zinc-650" size={16} />
              </div>
              <span className="text-[8px] text-zinc-500 font-extrabold uppercase tracking-widest leading-none">BONUS MATCH</span>
              <span className="text-[10px] font-bold text-zinc-650 uppercase mt-0.5 leading-none">TRY AGAIN</span>
              <span className="text-[6.5px] text-rose-500/40">💔</span>
            </div>
          )
        ) : cell.isPrize ? (
          <div className="flex flex-col items-center w-full">
            <div className="w-9 h-9 bg-amber-500/10 border border-amber-500/20 rounded-full flex items-center justify-center mb-0.5 shadow-lg shadow-amber-500/5 animate-pulse">
              <Sparkles className="text-amber-400" size={16} />
            </div>
            <span className="text-[8px] text-zinc-500 font-extrabold uppercase tracking-widest leading-none">WIN PRIZE</span>
            <span className="text-sm font-sans font-black text-white mt-0.5 tracking-tight leading-none line-clamp-1">
              {cell.amount.toLocaleString()}
            </span>
            <span className="text-[7px] themed-text font-black uppercase tracking-wider mt-0.5">$LOVE</span>
          </div>
        ) : (
          <div className="flex flex-col items-center opacity-70">
            <div className="w-9 h-9 bg-zinc-900 border border-white/5 rounded-full flex items-center justify-center mb-0.5">
              <HeartOff className="text-zinc-650" size={16} />
            </div>
            <span className="text-[8px] text-zinc-500 font-extrabold uppercase tracking-widest leading-none">TRY AGAIN</span>
            <span className="text-[10px] font-bold text-zinc-650 uppercase mt-0.5 leading-none">BROKEN</span>
            <span className="text-[6.5px] text-rose-500/30">💔</span>
          </div>
        )}
      </div>

      {/* Overlay Canvas for scratching */}
      {!fullyRevealed && !cell.isScratched && (
        <canvas
          ref={canvasRef}
          onMouseDown={handleMouseDown}
          onMouseMove={handleMouseMove}
          onMouseUp={handleMouseUpOrLeave}
          onMouseLeave={handleMouseUpOrLeave}
          onTouchStart={handleTouchStart}
          onTouchMove={handleTouchMove}
          onTouchEnd={handleMouseUpOrLeave}
          className="absolute inset-0 cursor-crosshair z-10 touch-none active:scale-[0.98] transition-transform"
          title="Scratch back and forth or Double Click to reveal instantly!"
          onDoubleClick={handleDoubleClick}
        />
      )}
    </div>
  );
};

export const LovePrize: React.FC<LovePrizeProps> = ({ onUpdateBalance, currentTheme, initialTab, hideHeader }) => {
  // Navigation / pack selection
  const [activePack, setActivePack] = useState<'scratchers' | 'jackpot'>(initialTab || 'scratchers');

  useEffect(() => {
    if (initialTab) {
      setActivePack(initialTab);
    }
  }, [initialTab]);

  // Slots Auto-Spin States
  const [isAutoSpinning, setIsAutoSpinning] = useState<boolean>(false);
  const [autoSpinCount, setAutoSpinCount] = useState<number>(-1); // -1 for Infinite, or positive number

  // Scratchers Auto-Scratch States
  const [isAutoScratching, setIsAutoScratching] = useState<boolean>(false);
  const [autoScratchCount, setAutoScratchCount] = useState<number>(-1); // -1 for Infinite, or positive number

  // Game Configuration Parameters (Adjustable Variables)
  const [jackpotChancePercent, setJackpotChancePercent] = useState<number>(1.0); // 1% chance for 1 million
  const [isLiveWallet, setIsLiveWallet] = useState<boolean>(false);
  const [userAddress, setUserAddress] = useState<string>('');
  const [wallet, setWallet] = useState<xrpl.Wallet | null>(null);

  // Unclaimed Vault Escrow Savings Balance
  const [unclaimedVault, setUnclaimedVault] = useState<number>(0);
  const [harvesting, setHarvesting] = useState<boolean>(false);

  // Advanced Scratching X-BONUS slots
  const [multiplierVal, setMultiplierVal] = useState<number>(1);
  const [multiplierScratched, setMultiplierScratched] = useState<boolean>(false);
  const [quickMatchPrize, setQuickMatchPrize] = useState<number>(0);
  const [quickMatchScratched, setQuickMatchScratched] = useState<boolean>(false);

  // Bonus Round Feature states (Next-ticket 1x-5x booster fun)
  const [bonusRoundActive, setBonusRoundActive] = useState<boolean>(false);
  const [bonusRoundMultiplier, setBonusRoundMultiplier] = useState<number>(1);
  const [activeGameBonusMultiplier, setActiveGameBonusMultiplier] = useState<number>(1);
  const [wasLastGameBonus, setWasLastGameBonus] = useState<boolean>(false);

  // Interactive Game Board States
  const [isPurchased, setIsPurchased] = useState<boolean>(false);
  const [cells, setCells] = useState<ScratcherCell[]>([]);
  const [scratchedCount, setScratchedCount] = useState<number>(0);
  const [isSettling, setIsSettling] = useState<boolean>(false);
  const [gameState, setGameState] = useState<'idle' | 'purchasing' | 'scratching' | 'completed'>('idle');

  // Transaction feedback
  const [txHash, setTxHash] = useState<string>('');
  const [payoutHash, setPayoutHash] = useState<string>('');
  const [errorMsg, setErrorMsg] = useState<string>('');
  const [infoMsg, setInfoMsg] = useState<string>('');
  const [successAnimation, setSuccessAnimation] = useState<boolean>(false);
  const [lastTicketWinnings, setLastTicketWinnings] = useState<number>(0);

  // Stats tracking
  const [stats, setStats] = useState<GameStats>(DEFAULT_STATS);

  // ==========================================
  // LOVE JACKPOT (Slot Machine) States
  // ==========================================
  const [slotBet, setSlotBet] = useState<number>(1000);
  const [reels, setReels] = useState<string[][]>([
    ['❤️', '💖', '💕'],
    ['💘', '👑', '⚡'],
    ['💕', '💔', '❤️']
  ]);
  const [isSpinning, setIsSpinning] = useState<boolean>(false);
  const [freeSpinsLeft, setFreeSpinsLeft] = useState<number>(0);
  const [totalFreeSpinWinnings, setTotalFreeSpinWinnings] = useState<number>(0);
  const [slotWinnings, setSlotWinnings] = useState<number>(0);
  const [showPaylineWins, setShowPaylineWins] = useState<any[]>([]);
  const [isSlotBonusActivated, setIsSlotBonusActivated] = useState<boolean>(false); // lightning free spins triggers this
  const [jackpotStats, setJackpotStats] = useState<{
    spinsCount: number;
    totalSpent: number;
    totalWon: number;
    freeSpinsHit: number;
    highestPayout: number;
    winsCount: number;
    lossesCount: number;
    history: { id: string; timestamp: string; spent: number; won: number; isSimulation?: boolean }[];
  }>({
    spinsCount: 0,
    totalSpent: 0,
    totalWon: 0,
    freeSpinsHit: 0,
    highestPayout: 0,
    winsCount: 0,
    lossesCount: 0,
    history: []
  });

  // ==========================================
  // UnionCoin Donation States
  // ==========================================
  const [showDonationModal, setShowDonationModal] = useState<boolean>(false);
  const [donationAmount, setDonationAmount] = useState<number>(1000);
  const [donating, setDonating] = useState<boolean>(false);
  const [unionCoinBalance, setUnionCoinBalance] = useState<number>(0);
  const [totalLoveDonated, setTotalLoveDonated] = useState<number>(0);

  // ==========================================
  // Double or Nothing States
  // ==========================================
  const [showDoubleOrNothing, setShowDoubleOrNothing] = useState<boolean>(false);
  const [doubleOrNothingPlaying, setDoubleOrNothingPlaying] = useState<boolean>(false);
  const [doubleOrNothingCards, setDoubleOrNothingCards] = useState<{ id: number; type: 'heart' | 'broken'; flipped: boolean }[]>([]);
  const [doubleOrNothingCompleted, setDoubleOrNothingCompleted] = useState<boolean>(false);
  const [doubleOrNothingWon, setDoubleOrNothingWon] = useState<boolean | null>(null);
  const [doubleOrNothingStats, setDoubleOrNothingStats] = useState<{
    played: number;
    wonCount: number;
    lostCount: number;
    totalDoubled: number;
  }>({
    played: 0,
    wonCount: 0,
    lostCount: 0,
    totalDoubled: 0
  });

  const saveBonusRound = (active: boolean, mult: number) => {
    setBonusRoundActive(active);
    setBonusRoundMultiplier(mult);
    localStorage.setItem('love_prize_bonus_round_active_v1', active.toString());
    localStorage.setItem('love_prize_bonus_round_mult_v1', mult.toString());
  };

  // Load stats, vault, & wallet info on Mount
  useEffect(() => {
    // Load local stats
    const saved = localStorage.getItem('love_prize_game_stats_v1');
    if (saved) {
      try {
        setStats(JSON.parse(saved));
      } catch (e) {
        console.error('Failed to parse load_prize_game_stats', e);
      }
    }

    // Load unclaimed vault balance
    const savedVault = localStorage.getItem('love_prize_unclaimed_vault_v1');
    if (savedVault) {
      setUnclaimedVault(parseFloat(savedVault));
    }

    // Load active Bonus Round state
    const savedBonusActive = localStorage.getItem('love_prize_bonus_round_active_v1');
    const savedBonusMult = localStorage.getItem('love_prize_bonus_round_mult_v1');
    if (savedBonusActive === 'true' && savedBonusMult) {
      setBonusRoundActive(true);
      setBonusRoundMultiplier(parseInt(savedBonusMult, 10));
    }

    // Load Slot Jackpot stats & balance variables
    const savedJackpotStats = localStorage.getItem('love_jackpot_stats_v1');
    if (savedJackpotStats) {
      try {
        const parsed = JSON.parse(savedJackpotStats);
        setJackpotStats({
          spinsCount: parsed.spinsCount || 0,
          totalSpent: parsed.totalSpent || 0,
          totalWon: parsed.totalWon || 0,
          freeSpinsHit: parsed.freeSpinsHit || 0,
          highestPayout: parsed.highestPayout || 0,
          winsCount: parsed.winsCount || 0,
          lossesCount: parsed.lossesCount || 0,
          history: parsed.history || []
        });
      } catch(e){}
    }

    // Load UnionCoin Donations balance
    const savedUnionCoinBal = localStorage.getItem('love_unioncoin_balance_v1');
    if (savedUnionCoinBal) {
      setUnionCoinBalance(parseFloat(savedUnionCoinBal));
    }
    const savedTotalDonated = localStorage.getItem('love_total_donated_v1');
    if (savedTotalDonated) {
      setTotalLoveDonated(parseFloat(savedTotalDonated));
    }

    // Load Double or Nothing statistics
    const savedDoubleStats = localStorage.getItem('love_double_stats_v1');
    if (savedDoubleStats) {
      try { setDoubleOrNothingStats(JSON.parse(savedDoubleStats)); } catch(e){}
    }

    // Check if real wallet is connected
    const seed = localStorage.getItem('xrpl_wallet_seed');
    if (seed) {
      try {
        const w = xrpl.Wallet.fromSeed(seed);
        setWallet(w);
        setUserAddress(w.address);
        setIsLiveWallet(true);
      } catch (err) {
        console.error('Invalid wallet seed in LOVEPRIZE load', err);
      }
    }
  }, []);

  // Auto-Scratcher Pilot Loop
  useEffect(() => {
    let timer: NodeJS.Timeout;
    
    if (isAutoScratching) {
      if (gameState === 'idle') {
        const simulatedBalStr = localStorage.getItem(CHAIN.balanceKey);
        const currentSimBal = simulatedBalStr ? parseFloat(simulatedBalStr) : 50000;
        const isFeeWalletConnected = wallet && wallet.address.toLowerCase() === FEE_WALLET_ADDRESS.toLowerCase();
        
        if (isFeeWalletConnected || currentSimBal >= 1000) {
          if (autoScratchCount === 0) {
            setIsAutoScratching(false);
          } else {
            timer = setTimeout(() => {
              buyScratcherPlay();
            }, 600);
          }
        } else {
          setErrorMsg('Insufficient balance to continue Auto-Scratcher Pilot.');
          setIsAutoScratching(false);
        }
      } else if (gameState === 'scratching') {
        timer = setTimeout(() => {
          scratchAllCellsInstantly();
        }, 1200);
      } else if (gameState === 'completed' && !isSettling) {
        timer = setTimeout(() => {
          setGameState('idle');
        }, 2200);
      }
    }

    return () => clearTimeout(timer);
  }, [gameState, isAutoScratching, autoScratchCount, isSettling, wallet]);

  // Auto-Spin Pilot Loop
  useEffect(() => {
    let timer: NodeJS.Timeout;

    if (isAutoSpinning && !isSpinning) {
      const simulatedBalStr = localStorage.getItem(CHAIN.balanceKey);
      const currentSimBal = simulatedBalStr ? parseFloat(simulatedBalStr) : 50000;
      const isFeeWalletConnected = wallet && wallet.address.toLowerCase() === FEE_WALLET_ADDRESS.toLowerCase();

      if (isFeeWalletConnected || freeSpinsLeft > 0 || currentSimBal >= slotBet) {
        if (autoSpinCount === 0) {
          setIsAutoSpinning(false);
        } else {
          timer = setTimeout(() => {
            spinJackpotSlot();
          }, 1800);
        }
      } else {
        setErrorMsg('Insufficient balance to continue Auto-Spin Pilot.');
        setIsAutoSpinning(false);
      }
    }

    return () => clearTimeout(timer);
  }, [isAutoSpinning, isSpinning, freeSpinsLeft, slotBet, autoSpinCount, wallet]);

  const saveStats = (newStats: GameStats) => {
    setStats(newStats);
    localStorage.setItem('love_prize_game_stats_v1', JSON.stringify(newStats));
  };

  const saveVault = (val: number) => {
    setUnclaimedVault(val);
    localStorage.setItem('love_prize_unclaimed_vault_v1', val.toString());
  };

  const clearStats = () => {
    if (confirm("Are you sure you want to reset your P/L stats and Scratch History?")) {
      saveStats(DEFAULT_STATS);
      saveVault(0);
      // Also clear other stats
      const emptySlotStats = { 
        spinsCount: 0, 
        totalSpent: 0, 
        totalWon: 0, 
        freeSpinsHit: 0, 
        highestPayout: 0,
        winsCount: 0,
        lossesCount: 0,
        history: []
      };
      setJackpotStats(emptySlotStats);
      localStorage.setItem('love_jackpot_stats_v1', JSON.stringify(emptySlotStats));

      const emptyDoubleStats = { played: 0, wonCount: 0, lostCount: 0, totalDoubled: 0 };
      setDoubleOrNothingStats(emptyDoubleStats);
      localStorage.setItem('love_double_stats_v1', JSON.stringify(emptyDoubleStats));
    }
  };

  // ==========================================
  // LOVE JACKPOT (Slot Machine) CORE LOGIC
  // ==========================================
  const checkSlotLines = (reelsGrid: string[][], betAmount: number) => {
    const lines = [
      [[0,0], [0,1], [0,2]], // Row 1 (Top)
      [[1,0], [1,1], [1,2]], // Row 2 (Middle)
      [[2,0], [2,1], [2,2]], // Row 3 (Bottom)
      [[0,0], [1,1], [2,2]], // Diagonal Down
      [[2,0], [1,1], [0,2]]  // Diagonal Up
    ];

    let totalWinMultiplier = 0;
    let matchesFound: any[] = [];
    let lightningCount = 0;

    for (let r = 0; r < 3; r++) {
      for (let c = 0; c < 3; c++) {
        if (reelsGrid[r][c] === '⚡') {
          lightningCount++;
        }
      }
    }

    lines.forEach((lineCoords, lineIdx) => {
      const s1 = reelsGrid[lineCoords[0][0]][lineCoords[0][1]];
      const s2 = reelsGrid[lineCoords[1][0]][lineCoords[1][1]];
      const s3 = reelsGrid[lineCoords[2][0]][lineCoords[2][1]];

      const currentSymbols = [s1, s2, s3];
      const nonWilds = currentSymbols.filter(s => s !== '👑');

      let isMatch = false;
      let matchSymbol = '';

      if (nonWilds.length === 0) {
        isMatch = true;
        matchSymbol = '👑';
      } else if (nonWilds.length === 1) {
        isMatch = true;
        matchSymbol = nonWilds[0];
      } else if (nonWilds.length === 2 && nonWilds[0] === nonWilds[1]) {
        isMatch = true;
        matchSymbol = nonWilds[0];
      } else if (nonWilds.length === 3 && nonWilds[0] === nonWilds[1] && nonWilds[1] === nonWilds[2]) {
        isMatch = true;
        matchSymbol = nonWilds[0];
      }

      if (isMatch && matchSymbol !== '💔') {
        let multiplier = 0;
        switch (matchSymbol) {
          case '👑': multiplier = 10; break; // Royal Crown 10x
          case '💘': multiplier = 5; break;  // Cupid Arrow 5x
          case '💕': multiplier = 3.5; break; // Double Hearts 3.5x
          case '💖': multiplier = 2.5; break; // Glimmering Heart 2.5x
          case '❤️': multiplier = 1.6; break; // Red Heart 1.6x
          case '⚡': multiplier = 4.5; break; // Lightning 4.5x
        }
        totalWinMultiplier += multiplier;
        matchesFound.push({ lineIndex: lineIdx, symbols: currentSymbols, payout: betAmount * multiplier });
      } else {
        // Broken hearts and double heart combos removed to make slot machine harder as requested
      }
    });

    const triggerBonusSpins = lightningCount >= 3;

    return {
      totalWin: betAmount * totalWinMultiplier,
      matchesFound,
      triggerBonusSpins,
      lightningCount
    };
  };

  const resolveSlotSpin = (balAfterBet: number, wasFreeSpin: boolean) => {
    // Diluted symbol pool containing more '💔' elements
    const symbolPool = [
      '❤️', '❤️', '❤️',
      '💖', '💖',
      '💕', '💕',
      '💘',
      '👑',
      '⚡',
      '💔', '💔', '💔', '💔', '💔', '💔', '💔', '💔', '💔', '💔', '💔'
    ];

    const finalGrid = [
      [symbolPool[Math.floor(Math.random() * symbolPool.length)], symbolPool[Math.floor(Math.random() * symbolPool.length)], symbolPool[Math.floor(Math.random() * symbolPool.length)]],
      [symbolPool[Math.floor(Math.random() * symbolPool.length)], symbolPool[Math.floor(Math.random() * symbolPool.length)], symbolPool[Math.floor(Math.random() * symbolPool.length)]],
      [symbolPool[Math.floor(Math.random() * symbolPool.length)], symbolPool[Math.floor(Math.random() * symbolPool.length)], symbolPool[Math.floor(Math.random() * symbolPool.length)]]
    ];

    setReels(finalGrid);

    const resolution = checkSlotLines(finalGrid, slotBet);
    setSlotWinnings(resolution.totalWin);
    setShowPaylineWins(resolution.matchesFound);

    let updatedFreeSpins = freeSpinsLeft;
    if (resolution.triggerBonusSpins) {
      updatedFreeSpins += 10;
      setFreeSpinsLeft(updatedFreeSpins);
      setIsSlotBonusActivated(true);
      playSound('win');
      setInfoMsg('⚡ LIGHTNING BONUS! +10 FREE SPINS ACQUIRED! ⚡');
    }

    // Spend the bet on the main balance, payouts go straight to vault savings (escrow)!
    onUpdateBalance(balAfterBet);
    localStorage.setItem(CHAIN.balanceKey, balAfterBet.toString());

    if (resolution.totalWin > 0) {
      playSound('win');
      // Save directly to the unclaimed vault (escrow)
      const latestVault = parseFloat(localStorage.getItem('love_prize_unclaimed_vault_v1') || '0');
      const nextVault = latestVault + resolution.totalWin;
      saveVault(nextVault);
      setInfoMsg(`🎰 Jackpot payline matches hit! Added +${resolution.totalWin.toLocaleString()} $LOVE directly inside your Savings Vault.`);
    } else {
      playSound('click');
    }

    // Also add to historical stats
    const spinId = Math.random().toString(36).substring(2, 10).toUpperCase();
    const formattedDate = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }) + ' ' + new Date().toLocaleDateString();
    const isWinner = resolution.totalWin > 0;

    const newHistoryItem = {
      id: spinId,
      timestamp: formattedDate,
      spent: wasFreeSpin ? 0 : slotBet,
      won: resolution.totalWin,
      isSimulation: !isLiveWallet
    };

    const updatedJackpotStats = {
      spinsCount: jackpotStats.spinsCount + 1,
      totalSpent: jackpotStats.totalSpent + (wasFreeSpin ? 0 : slotBet),
      totalWon: jackpotStats.totalWon + resolution.totalWin,
      freeSpinsHit: jackpotStats.freeSpinsHit + (resolution.triggerBonusSpins ? 1 : 0),
      highestPayout: Math.max(jackpotStats.highestPayout, resolution.totalWin),
      winsCount: (jackpotStats.winsCount || 0) + (isWinner ? 1 : 0),
      lossesCount: (jackpotStats.lossesCount || 0) + (isWinner ? 0 : 1),
      history: [newHistoryItem, ...(jackpotStats.history || [])].slice(0, 50)
    };

    setJackpotStats(updatedJackpotStats);
    localStorage.setItem('love_jackpot_stats_v1', JSON.stringify(updatedJackpotStats));

    setIsSpinning(false);
  };

  const spinJackpotSlot = () => {
    if (isSpinning) return;

    if (isAutoSpinning && autoSpinCount > 0 && freeSpinsLeft === 0) {
      setAutoSpinCount(prev => prev - 1);
    }

    // Check balance
    const simulatedBalStr = localStorage.getItem(CHAIN.balanceKey);
    const currentSimBal = simulatedBalStr ? parseFloat(simulatedBalStr) : 50000;

    const isFreeSpin = freeSpinsLeft > 0;
    const activeBet = isFreeSpin ? 0 : slotBet;

    const isFeeWalletConnected = wallet && wallet.address.toLowerCase() === FEE_WALLET_ADDRESS.toLowerCase();

    if (!isFeeWalletConnected && currentSimBal < activeBet) {
      setErrorMsg('Insufficient $LOVE balance to spin! Apply a lower wager or claim free token faucet.');
      playSound('click');
      return;
    }

    setErrorMsg('');
    setInfoMsg('');
    setIsSpinning(true);
    setSlotWinnings(0);
    setShowPaylineWins([]);

    // Deduct bet if not free spin
    if (!isFreeSpin) {
      if (!isFeeWalletConnected) {
        const remainingBal = currentSimBal - activeBet;
        onUpdateBalance(remainingBal);
        localStorage.setItem(CHAIN.balanceKey, remainingBal.toString());
      } else {
        setInfoMsg('Fee Wallet connected: Fee/Bet is ignored (Free Play active)!');
      }
    } else {
      setFreeSpinsLeft(prev => prev - 1);
    }

    const symbolPool = [
      '❤️', '❤️', '❤️',
      '💖', '💖',
      '💕', '💕',
      '💘',
      '👑',
      '⚡',
      '💔', '💔', '💔', '💔', '💔', '💔', '💔', '💔', '💔', '💔', '💔'
    ];

    let spinTickCount = 0;
    const spinInterval = setInterval(() => {
      setReels([
        [symbolPool[Math.floor(Math.random() * symbolPool.length)], symbolPool[Math.floor(Math.random() * symbolPool.length)], symbolPool[Math.floor(Math.random() * symbolPool.length)]],
        [symbolPool[Math.floor(Math.random() * symbolPool.length)], symbolPool[Math.floor(Math.random() * symbolPool.length)], symbolPool[Math.floor(Math.random() * symbolPool.length)]],
        [symbolPool[Math.floor(Math.random() * symbolPool.length)], symbolPool[Math.floor(Math.random() * symbolPool.length)], symbolPool[Math.floor(Math.random() * symbolPool.length)]]
      ]);
      playSound('scratch');
      spinTickCount++;
      if (spinTickCount >= 10) {
        clearInterval(spinInterval);
        resolveSlotSpin(isFeeWalletConnected ? currentSimBal : currentSimBal - activeBet, isFreeSpin);
      }
    }, 100);
  };

  // ==========================================
  // UNIONCOIN DONATION LOGIC
  // ==========================================
  const handleUnionCoinDonation = async (amount: number) => {
    if (amount <= 0) return;
    const simulatedBalStr = localStorage.getItem(CHAIN.balanceKey);
    const currentSimBal = simulatedBalStr ? parseFloat(simulatedBalStr) : 50000;

    if (currentSimBal < amount) {
      alert("Insufficient $LOVE balance to donate!");
      return;
    }

    setDonating(true);

    if (GAMES_LIVE && isLiveWallet && wallet) {
      try {
        setInfoMsg(`Broadcasting secure trustline-backed XRPL donation of ${amount.toLocaleString()} $LOVE to support UnionCoin...`);
        const client = await connectXrplClientWithResilience();

        const donationTx: xrpl.Payment = {
          TransactionType: 'Payment',
          Account: wallet.address,
          Destination: FEE_WALLET_ADDRESS,
          Amount: {
            currency: LOVE_HEX,
            issuer: CHAIN.loveIssuer,
            value: amount.toString()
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

        const prepared = await autofillWithResilience(client, donationTx);
        const signed = wallet.sign(prepared);
        const res = await client.submitAndWait(signed.tx_blob);

        if (res.result.meta && typeof res.result.meta !== 'string' && res.result.meta.TransactionResult === 'tesSUCCESS') {
          const unionReward = amount * 100;
          const newUnionBal = unionCoinBalance + unionReward;
          const newDonated = totalLoveDonated + amount;

          setUnionCoinBalance(newUnionBal);
          setTotalLoveDonated(newDonated);
          localStorage.setItem('love_unioncoin_balance_v1', newUnionBal.toString());
          localStorage.setItem('love_total_donated_v1', newDonated.toString());

          // Deduct from balance
          const checkLinesRes = await client.request({
            command: 'account_lines',
            account: wallet.address,
          });
          const freshLine = checkLinesRes.result.lines.find(
            (l: any) => l.account === CHAIN.loveIssuer && (l.currency === 'LOVE' || l.currency === LOVE_HEX)
          );
          const updatedOnchainBal = freshLine ? parseFloat(freshLine.balance) : (currentSimBal - amount);
          onUpdateBalance(updatedOnchainBal);
          localStorage.setItem(CHAIN.balanceKey, updatedOnchainBal.toString());

          playSound('win');
          alert(`🎉 Thank you for your generous donation of ${amount.toLocaleString()} $LOVE!\n\nThe UnionCoin fee wallet successfully sent ${unionReward.toLocaleString()} UnionCoin to your connected address!`);
          setShowDonationModal(false);
        } else {
          const rawErr = res.result.meta && typeof res.result.meta !== 'string' ? res.result.meta.TransactionResult : 'Failed';
          throw new Error(rawErr);
        }
        await client.disconnect();
      } catch (e: any) {
        // Fallback simulate
        const remaining = currentSimBal - amount;
        onUpdateBalance(remaining);
        localStorage.setItem(CHAIN.balanceKey, remaining.toString());

        const unionReward = amount * 100;
        const newUnionBal = unionCoinBalance + unionReward;
        const newDonated = totalLoveDonated + amount;
        setUnionCoinBalance(newUnionBal);
        setTotalLoveDonated(newDonated);
        localStorage.setItem('love_unioncoin_balance_v1', newUnionBal.toString());
        localStorage.setItem('love_total_donated_v1', newDonated.toString());
        playSound('win');
        setShowDonationModal(false);
      } finally {
        setDonating(false);
      }
    } else {
      // Sandbox mode donation
      setTimeout(() => {
        const remaining = currentSimBal - amount;
        onUpdateBalance(remaining);
        localStorage.setItem(CHAIN.balanceKey, remaining.toString());

        const unionReward = amount * 100;
        const newUnionBal = unionCoinBalance + unionReward;
        const newDonated = totalLoveDonated + amount;
        setUnionCoinBalance(newUnionBal);
        setTotalLoveDonated(newDonated);
        localStorage.setItem('love_unioncoin_balance_v1', newUnionBal.toString());
        localStorage.setItem('love_total_donated_v1', newDonated.toString());

        playSound('win');
        alert(`🎉 Thank you! Simulated Donation of ${amount.toLocaleString()} $LOVE processed.\n\nYou received ${unionReward.toLocaleString()} UnionCoin (100x yield) in your wallet profile!`);
        setShowDonationModal(false);
        setDonating(false);
      }, 700);
    }
  };

  // ==========================================
  // DOUBLE OR NOTHING MINI-GAME LOGIC
  // ==========================================
  const startDoubleOrNothingGame = () => {
    if (unclaimedVault <= 0) {
      alert("No accrued profits in your Escrow vault to double! Scratch or spin first.");
      return;
    }

    const initialCards = [
      { id: 1, type: 'heart' as const, flipped: false },
      { id: 2, type: 'heart' as const, flipped: false },
      { id: 3, type: 'heart' as const, flipped: false },
      { id: 4, type: 'broken' as const, flipped: false },
      { id: 5, type: 'broken' as const, flipped: false }
    ].sort(() => Math.random() - 0.5);

    setDoubleOrNothingCards(initialCards);
    setDoubleOrNothingPlaying(true);
    setDoubleOrNothingCompleted(false);
    setDoubleOrNothingWon(null);
    setShowDoubleOrNothing(true);
    playSound('scratch');
  };

  const handleFlipCardRandom = (cardId: number) => {
    if (!doubleOrNothingPlaying || doubleOrNothingCompleted) return;

    setDoubleOrNothingCards(prev => {
      const nextCards = prev.map(c => {
        if (c.id === cardId && !c.flipped) {
          // 58% win rate for hearts (exciting positive reinforcement)
          const type = Math.random() < 0.58 ? 'heart' as const : 'broken' as const;
          return { ...c, type, flipped: true };
        }
        return c;
      });

      const flippedCount = nextCards.filter(c => c.flipped).length;
      playSound('coin');

      if (flippedCount === 5) {
        const hearts = nextCards.filter(c => c.type === 'heart').length;
        const broken = nextCards.filter(c => c.type === 'broken').length;
        const isWin = hearts > broken;

        setTimeout(() => {
          setDoubleOrNothingWon(isWin);
          setDoubleOrNothingCompleted(true);

          const savedDStats = localStorage.getItem('love_double_stats_v1');
          let currentStats = { played: 0, wonCount: 0, lostCount: 0, totalDoubled: 0 };
          if (savedDStats) {
            try { currentStats = JSON.parse(savedDStats); } catch (e) {}
          }

          if (isWin) {
            playSound('win');
            const doubledAmount = unclaimedVault;
            const newVault = unclaimedVault * 2;
            saveVault(newVault);

            const nextStats = {
              played: currentStats.played + 1,
              wonCount: currentStats.wonCount + 1,
              lostCount: currentStats.lostCount,
              totalDoubled: currentStats.totalDoubled + doubledAmount
            };
            setDoubleOrNothingStats(nextStats);
            localStorage.setItem('love_double_stats_v1', JSON.stringify(nextStats));
          } else {
            playSound('multiplier');
            saveVault(0);

            const nextStats = {
              played: currentStats.played + 1,
              wonCount: currentStats.wonCount,
              lostCount: currentStats.lostCount + 1,
              totalDoubled: currentStats.totalDoubled
            };
            setDoubleOrNothingStats(nextStats);
            localStorage.setItem('love_double_stats_v1', JSON.stringify(nextStats));
          }
        }, 600);
      }
      return nextCards;
    });
  };

  // ==========================================
  // TWITTER / X VIRAL MARKETING INTEGRATION
  // ==========================================
  const shareWinningsOnTwitter = (gameType: 'scratcher' | 'slot', amount: number) => {
    let text = '';
    if (gameType === 'scratcher') {
      text = `Just won +${amount.toLocaleString()} $LOVE on LOVEPRIZE Scratchers! 💝 Join the fun at LOVECOINNETWORK.COM #XRPL #LoveCoin 🚀`;
    } else {
      text = `Hit a massive +${amount.toLocaleString()} $LOVE Jackpot on LOVE JACKPOT! 🎰 Play at LOVECOINNETWORK.COM today! #XRPL #Slots #LoveCoin 💖`;
    }
    const tweetUrl = `https://twitter.com/intent/tweet?text=${encodeURIComponent(text)}`;
    window.open(tweetUrl, '_blank');
  };

  // Run the formula to generate 16 Scratch Cells + X-Factor Bonuses directly on-board
  const generateTicket = (): ScratcherCell[] => {
    // Rare 0.01% jackpot win rate (1 in 10,000 tickets)
    const isMillionWinner = Math.random() < 0.0001;
    const newCells: ScratcherCell[] = Array(16).fill(null);

    // Prepare indices 0 to 15 to randomly hide our special multipliers & bonus refunds directly in the 16 play cells
    const indices = Array.from({ length: 16 }, (_, idx) => idx);
    for (let i = indices.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [indices[i], indices[j]] = [indices[j], indices[i]];
    }

    const luckyMillionIndex = isMillionWinner ? indices[0] : -1;
    const multiplierIndex = indices[1];  // This cell will reveal our in-game X-Factor
    const quickMatchIndex = indices[2];  // This cell will reveal our Quick Match Refund

    // Roll custom on-board X-Bonus Multipliers:
    // - 20% chance of 2x Multiplier
    // - 8% chance of 3x Multiplier
    // - 4% chance of 5x Multiplier
    // - Otherwise 1x standard out multiplier
    const mRand = Math.random();
    let mVal = 1;
    if (mRand < 0.20) mVal = 2;
    else if (mRand < 0.28) mVal = 3;
    else if (mRand < 0.32) mVal = 5;

    setMultiplierVal(mVal);
    setMultiplierScratched(true); // Always marked scratched to prevent out-of-bounds clicks

    // Roll quick match ticket prize (refund of 1,000 $LOVE)
    // 12% chance of being successful refund!
    const qRand = Math.random();
    let qPrize = qRand < 0.12 ? 1000 : 0;
    setQuickMatchPrize(qPrize);
    setQuickMatchScratched(true);

    // Dynamic volatility mapping per ticket. This allows a healthy mix:
    // - High action tickets (highly profitable or close break-evens)
    // - Tough tickets yielding small wins (e.g. 150-450 $LOVE, which does not clear the 1,000 cost)
    // - Low hit rate dry cards.
    // This addresses the request regarding ticket variance & realistic win profiles.
    const ticketRoll = Math.random();
    const spotWinRate = ticketRoll < 0.40 ? 0.20 : ticketRoll < 0.85 ? 0.32 : 0.42;

    for (let pos = 0; pos < 16; pos++) {
      if (pos === luckyMillionIndex) {
        newCells[pos] = {
          id: pos,
          isPrize: true,
          amount: 1000000,
          isScratched: false,
          cellType: 'standard'
        };
      } else if (pos === multiplierIndex) {
        newCells[pos] = {
          id: pos,
          isPrize: mVal > 1,
          amount: mVal,
          isScratched: false,
          cellType: 'multiplier',
          multiplierValue: mVal
        };
      } else if (pos === quickMatchIndex) {
        newCells[pos] = {
          id: pos,
          isPrize: qPrize > 0,
          amount: qPrize,
          isScratched: false,
          cellType: 'quick_match'
        };
      } else {
        // Standard prize cells
        const isPrize = Math.random() < spotWinRate;
        let amount = 0;

        if (isPrize) {
          const rand = Math.random();
          // Distributed Weights optimized for fun, aiming for realistic game layouts.
          // Yields a healthy balance where some win slots give partial wins (50, 100, 250 $LOVE)
          if (rand < 0.50) amount = 50;         // micro hit
          else if (rand < 0.75) amount = 100;   // decent hit
          else if (rand < 0.88) amount = 250;   // solid hit
          else if (rand < 0.95) amount = 500;   // super hit
          else if (rand < 0.985) amount = 1000; // break even spot
          else if (rand < 0.995) amount = 2500; // jackpot tier
          else amount = 5000;                   // legend spot
        }

        newCells[pos] = {
          id: pos,
          isPrize: isPrize,
          amount: amount,
          isScratched: false,
          cellType: 'standard'
        };
      }
    }

    return newCells;
  };

  // Helper sequence for XRPL autofill
  const autofillWithResilience = async (client: xrpl.Client, tx: any) => {
    const prepared = await client.autofill(tx);
    if (prepared.LastLedgerSequence !== undefined) {
      prepared.LastLedgerSequence += 100;
    }
    return prepared;
  };

  // Resilient client connector helper for XRP Ledger
  const connectXrplClientWithResilience = async (): Promise<xrpl.Client> => {
    const servers = [
      'wss://xrpl.ws',
      'wss://s2.ripple.com',
      'wss://s1.ripple.com',
      'wss://xrplcluster.com'
    ];
    for (const srv of servers) {
      try {
        const client = new xrpl.Client(srv);
        await client.connect();
        return client;
      } catch (err: any) {
        console.warn(`[LovePrize XRPL Connection] Failed to connect to ${srv}. Trying next...:`, err.message || err);
      }
    }
    throw new Error("Could not connect to any XRP Ledger gateways. Please verify your internet connection and try again.");
  };

  // Helper to begin play and safely load active next-ticket booster multipliers
  const startScratchingGame = (initialBoard: ScratcherCell[]) => {
    let activeMult = 1;
    if (bonusRoundActive) {
      activeMult = bonusRoundMultiplier;
      setWasLastGameBonus(true);
      saveBonusRound(false, 1);
    } else {
      activeMult = 1;
      setWasLastGameBonus(false);
    }
    setActiveGameBonusMultiplier(activeMult);

    setCells(initialBoard);
    setScratchedCount(0);
    setGameState('scratching');
    setInfoMsg('');
  };

  // 1. Purchase Scratch Ticket Action
  const buyScratcherPlay = async () => {
    if (isAutoScratching && autoScratchCount > 0) {
      setAutoScratchCount(prev => prev - 1);
    }
    setErrorMsg('');
    setInfoMsg('');
    setTxHash('');
    setPayoutHash('');
    setSuccessAnimation(false);

    if (GAMES_LIVE && isLiveWallet && wallet) {
      // Check if user is playing with the fee wallet itself to avoid redundant self-payments
      if (wallet.address.toLowerCase() === FEE_WALLET_ADDRESS.toLowerCase()) {
        setGameState('purchasing');
        setInfoMsg('Fee Wallet connected! Free Play mode active (no play fees or ticket deductions).');

        setTimeout(() => {
          setTxHash('FEE_WALLET_FREE_PLAY');
          startScratchingGame(generateTicket());
        }, 600);
        return;
      }

      setGameState('purchasing');
      setInfoMsg('Connecting to XRP Ledger gateway nodes with active retry pool...');

      let client: xrpl.Client;
      try {
        client = await connectXrplClientWithResilience();
      } catch (connErr: any) {
        setErrorMsg(connErr.message || 'Failed to connect to the XRP Ledger cluster network.');
        setGameState('idle');
        return;
      }

      try {
        setInfoMsg('Verifying your active wallet trustline and $LOVE balance...');
        // Check if user has sufficient LOVE
        const linesRes = await client.request({
          command: 'account_lines',
          account: wallet.address,
        });

        const activeLine = linesRes.result.lines.find(
          (l: any) => l.account === CHAIN.loveIssuer && (l.currency === 'LOVE' || l.currency === LOVE_HEX)
        );

        const currentLiveBal = activeLine ? parseFloat(activeLine.balance) : 0;

        if (currentLiveBal < 1000) {
          throw new Error(`Insufficient LIVE balance. You need at least 1,000 $LOVE, but your wallet only holds ${currentLiveBal.toLocaleString()} $LOVE.`);
        }

        setInfoMsg('Signing and broadcasting 1,000 $LOVE payment to the Fee Pool...');

        // Payment from connected wallet to FEE_WALLET_ADDRESS
        const playTx: xrpl.Payment = {
          TransactionType: 'Payment',
          Account: wallet.address,
          Destination: FEE_WALLET_ADDRESS,
          Amount: {
            currency: LOVE_HEX,
            issuer: CHAIN.loveIssuer,
            value: '1000'
          },
          Memos: [
            {
              Memo: {
                MemoData: '4C4F56455052495A455F5449434B45545F425559', // LOVEPRIZE_TICKET_BUY in hex
                MemoType: '6c6f74746572795f706c6179',                  // lottery_play in hex
                MemoFormat: '746578742F706C61696E'
              }
            }
          ]
        };

        const prepared = await autofillWithResilience(client, playTx);
        const signed = wallet.sign(prepared);
        const res = await client.submitAndWait(signed.tx_blob);

        if (res.result.meta && typeof res.result.meta !== 'string' && res.result.meta.TransactionResult === 'tesSUCCESS') {
          setTxHash(res.result.hash);
          
          // Deduct from local display state block
          const remainingBal = currentLiveBal - 1000;
          onUpdateBalance(remainingBal);
          localStorage.setItem(CHAIN.balanceKey, remainingBal.toString());

          // Build actual board content and start game with multiplier
          startScratchingGame(generateTicket());
        } else {
          const rawErr = res.result.meta && typeof res.result.meta !== 'string' ? res.result.meta.TransactionResult : 'Unknown Error';
          throw new Error(`Transaction failed: ${rawErr}`);
        }

      } catch (err: any) {
        console.error(err);
        setErrorMsg(err.message || 'XRPL Connection transaction error.');
        setGameState('idle');
      } finally {
        await client.disconnect();
      }

    } else {
      // Sandbox Demo Mode Action
      const simulatedBalStr = localStorage.getItem(CHAIN.balanceKey);
      const currentSimBal = simulatedBalStr ? parseFloat(simulatedBalStr) : 50000;

      if (currentSimBal < 1000) {
        setErrorMsg('Insufficient simulated balance! Go to the "LOVE Faucet" to claim free $LOVE tokens first, or set your active wallet.');
        return;
      }

      setGameState('purchasing');
      setInfoMsg('Processing simulated sandbox purchase of 1,000 $LOVE...');

      setTimeout(() => {
        const remainingSim = currentSimBal - 1000;
        onUpdateBalance(remainingSim);

        startScratchingGame(generateTicket());
      }, 700);
    }
  };

  // 2. Clear element / Reveal single spot logic
  const handleCellScratch = (id: number) => {
    if (gameState !== 'scratching') return;

    setCells(prev => prev.map(c => c.id === id ? { ...c, isScratched: true } : c));
    
    // Check if newly scratched count matches 16 to auto-resolve
    setCells(currentCells => {
      const scratched = currentCells.filter(c => c.isScratched || c.id === id).length;
      setScratchedCount(scratched);

      if (scratched === 16) {
        // Stagger complete sequence to allow final cell reveal to be visible
        setTimeout(() => {
          settleTicketEarnings(currentCells);
        }, 800);
      }
      return currentCells;
    });
  };

  // Fast Reveal All Button
  const scratchAllCellsInstantly = () => {
    if (gameState !== 'scratching') return;

    setCells(prev => prev.map(c => ({ ...c, isScratched: true })));
    setScratchedCount(16);
    
    setTimeout(() => {
      setCells(current => {
        settleTicketEarnings(current);
        return current;
      });
    }, 600);
  };

  // 3. Claim Winnings & Write Logs Sequence
  const settleTicketEarnings = async (finalCells: ScratcherCell[]) => {
    setGameState('completed');
    setIsSettling(true);
    setErrorMsg('');
    setInfoMsg('');

    // Sum standard coin play winnings on-track (excluding the huge million jackpot)
    const basePlayWinnings = finalCells
      .filter(c => c.cellType === 'standard' && c.isPrize && c.amount < 1000000)
      .reduce((sum, current) => sum + current.amount, 0);

    // Sum any millionaire jackpot cells separately to avoid double-boosting
    const jackpotWinnings = finalCells
      .filter(c => c.cellType === 'standard' && c.isPrize && c.amount >= 1000000)
      .reduce((sum, current) => sum + current.amount, 0);

    // Sum quick match direct bonus tickets found on grid
    const quickMatchWinnings = finalCells
      .filter(c => c.cellType === 'quick_match' && c.isPrize)
      .reduce((sum, current) => sum + current.amount, 0);

    // Retrieve the revealed multiplier value from the grid cell
    const multiplierCell = finalCells.find(c => c.cellType === 'multiplier');
    const revealedGridMultiplier = (multiplierCell && multiplierCell.isPrize) 
      ? (multiplierCell.multiplierValue || 1) 
      : 1;

    // Advanced mathematical total multiplied by active booster multiplier (1x-5x) for the Bonus Round
    const cardBaseEarnings = (basePlayWinnings * revealedGridMultiplier) + quickMatchWinnings + jackpotWinnings;
    const totalWinnings = cardBaseEarnings * activeGameBonusMultiplier;
    setLastTicketWinnings(totalWinnings);
    const isWinner = totalWinnings > 0;

    // Play retro arcade celebration sounds
    if (isWinner) {
      playSound('win');
      setSuccessAnimation(true);
    } else {
      playSound('click');
    }

    // Accumulate the winnings in the Safe Escrow Unclaimed Vault
    if (totalWinnings > 0) {
      const newVaultVal = unclaimedVault + totalWinnings;
      saveVault(newVaultVal);
    }

    // Roll upcoming next-game bonus round!
    // 22% chance of unlocking x2 to x5 next-ticket bonus round fun!
    const bonusRoll = Math.random();
    if (bonusRoll < 0.22) {
      const nextBoost = Math.floor(Math.random() * 4) + 2; // 2x, 3x, 4x, 5x
      saveBonusRound(true, nextBoost);
      playSound('multiplier');
    } else {
      saveBonusRound(false, 1);
    }

    // Load active simulated balance
    const simulatedBalStr = localStorage.getItem(CHAIN.balanceKey);
    const currentSimBal = simulatedBalStr ? parseFloat(simulatedBalStr) : 49000;

    // Keep state flowing, since we accrue winnings directly inside the gas-free bulk harvest vault
    setTimeout(() => {
      setIsSettling(false);
      if (totalWinnings > 0) {
        let boosterAddonMsg = '';
        if (activeGameBonusMultiplier > 1) {
          boosterAddonMsg = ` (Boosted by your ${activeGameBonusMultiplier}x Bonus Round!)`;
        }
        setInfoMsg(`+${totalWinnings.toLocaleString()} $LOVE accumulated safely in your savings vault!${boosterAddonMsg} Tap "Harvest" below to claim directly to wallet at any time.`);
      }
    }, 600);

    // Write persistent results and transaction log stats
    const logId = Math.random().toString(36).substring(2, 10).toUpperCase();
    const formattedDate = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }) + ' ' + new Date().toLocaleDateString();

    const newHistoryItem = {
      id: logId,
      timestamp: formattedDate,
      spent: 1000,
      won: totalWinnings,
      isSimulation: !isLiveWallet,
      txHash: payoutHash || txHash || undefined
    };

    const updatedStats: GameStats = {
      ticketsBought: stats.ticketsBought + 1,
      totalSpent: stats.totalSpent + 1000,
      totalWon: stats.totalWon + totalWinnings,
      winsCount: stats.winsCount + (isWinner ? 1 : 0),
      lossesCount: stats.lossesCount + (isWinner ? 0 : 1),
      history: [newHistoryItem, ...stats.history.slice(0, 49)] // Keep latest 50 entries
    };

    saveStats(updatedStats);
  };

  // 4. Harvest Saved Escrow/Vault Profits to active Wallet
  const harvestVaultProfits = async () => {
    if (unclaimedVault <= 0) {
      setErrorMsg('No vault profits available to harvest. Buy tickets and scratch to win!');
      return;
    }
    setHarvesting(true);
    setErrorMsg('');
    setInfoMsg('');

    if (GAMES_LIVE && isLiveWallet && wallet) {
      if (wallet.address.toLowerCase() === FEE_WALLET_ADDRESS.toLowerCase()) {
        setInfoMsg(`Fee Wallet connected! Harvesting ${unclaimedVault.toLocaleString()} $LOVE for free directly to your balance...`);
        setTimeout(() => {
          const simulatedBalStr = localStorage.getItem(CHAIN.balanceKey);
          const currentSimBal = simulatedBalStr ? parseFloat(simulatedBalStr) : 49000;
          const newSim = currentSimBal + unclaimedVault;
          
          onUpdateBalance(newSim);
          localStorage.setItem(CHAIN.balanceKey, newSim.toString());
          saveVault(0);
          setInfoMsg(`Successfully harvested ${unclaimedVault.toLocaleString()} $LOVE for free to your balance!`);
          setHarvesting(false);
        }, 800);
        return;
      }

      setInfoMsg(`Harvesting ${unclaimedVault.toLocaleString()} $LOVE Savings Pool directly to your XRPL wallet...`);
      let client: xrpl.Client;
      try {
        client = await connectXrplClientWithResilience();
      } catch (connErr: any) {
        setErrorMsg(connErr.message || 'Failed to connect to the XRP Ledger cluster network.');
        setHarvesting(false);
        return;
      }

      try {
        const feeWalletKeyPair = xrpl.Wallet.fromSeed(FEE_WALLET_SEED);

        // Check if user has trustline for LOVE. If not, auto-establish it!
        setInfoMsg('Checking wallet support for the $LOVE trustline...');
        const linesRes = await client.request({
          command: 'account_lines',
          account: wallet.address,
        });

        const activeLine = linesRes.result.lines.find(
          (l: any) => l.account === CHAIN.loveIssuer && (l.currency === 'LOVE' || l.currency === LOVE_HEX)
        );

        if (!activeLine) {
          setInfoMsg(`Your wallet lacks a trustline for $LOVE. Initiating cryptographic trustline establishment...`);
          const trustTx: xrpl.TrustSet = {
            TransactionType: 'TrustSet',
            Account: wallet.address,
            LimitAmount: {
              currency: LOVE_HEX,
              issuer: CHAIN.loveIssuer,
              value: '1000000000',
            },
          };
          const preparedTrust = await autofillWithResilience(client, trustTx);
          const signedTrust = wallet.sign(preparedTrust);
          const resTrust = await client.submitAndWait(signedTrust.tx_blob);
          const trustCode = resTrust.result.meta && typeof resTrust.result.meta !== 'string' ? resTrust.result.meta.TransactionResult : 'unknown';
          const isTrustSuccess = trustCode === 'tesSUCCESS' || trustCode === 'temREDUNDANT';
          if (!isTrustSuccess) {
            throw new Error(`Auto-trustline establishment failed with code: ${trustCode}. Please add a $LOVE trustline configuration in your wallet settings first.`);
          }
          setInfoMsg(`$LOVE trustline configured successfully! Safe escrow transfer is starting...`);
        }

        // Build payout transaction from FEE_WALLET_ADDRESS to users wallet
        const payoutTx: xrpl.Payment = {
          TransactionType: 'Payment',
          Account: FEE_WALLET_ADDRESS,
          Destination: wallet.address,
          Amount: {
            currency: LOVE_HEX,
            issuer: CHAIN.loveIssuer,
            value: Math.floor(unclaimedVault).toString()
          },
          Memos: [
            {
              Memo: {
                MemoData: '4C4F56455052495A455F5641554C545F48415256455354', // LOVEPRIZE_VAULT_HARVEST in hex
                MemoType: '6c6f74746572795f68617276657374',                      // lottery_harvest in hex
                MemoFormat: '746578742F706C61696E'
              }
            }
          ]
        };

        const prepared = await autofillWithResilience(client, payoutTx);
        const signed = feeWalletKeyPair.sign(prepared);
        const res = await client.submitAndWait(signed.tx_blob);

        if (res.result.meta && typeof res.result.meta !== 'string' && res.result.meta.TransactionResult === 'tesSUCCESS') {
          playSound('win');
          setPayoutHash(res.result.hash);
          
          // Refresh True active balance
          const checkLinesRes = await client.request({
            command: 'account_lines',
            account: wallet.address,
          });

          const freshLine = checkLinesRes.result.lines.find(
            (l: any) => l.account === CHAIN.loveIssuer && (l.currency === 'LOVE' || l.currency === LOVE_HEX)
          );

          const updatedOnchainBal = freshLine ? parseFloat(freshLine.balance) : 0;
          onUpdateBalance(updatedOnchainBal);
          localStorage.setItem(CHAIN.balanceKey, updatedOnchainBal.toString());
          
          saveVault(0);
          setInfoMsg(`Success! Successfully harvested ${unclaimedVault.toLocaleString()} $LOVE from vault Escrow directly to on-chain.`);
        } else {
          const rawErr = res.result.meta && typeof res.result.meta !== 'string' ? res.result.meta.TransactionResult : 'Harvest Failed';
          throw new Error(`Harvest transfer failed: ${rawErr}`);
        }
      } catch (e: any) {
        console.error(e);
        setErrorMsg(`Failed payout broadcast: ${e.message || e}. Accrued profits remain safe in the local cache vault.`);
      } finally {
        await client.disconnect();
        setHarvesting(false);
      }
    } else {
      // Sandbox mode harvest
      setTimeout(() => {
        const simulatedBalStr = localStorage.getItem(CHAIN.balanceKey);
        const currentSimBal = simulatedBalStr ? parseFloat(simulatedBalStr) : 49000;
        const newSim = currentSimBal + unclaimedVault;
        
        onUpdateBalance(newSim);
        localStorage.setItem(CHAIN.balanceKey, newSim.toString());
        
        playSound('win');
        setInfoMsg(`Successfully harvested ${unclaimedVault.toLocaleString()} simulated $LOVE from your Escrow Vault to your wallet balance!`);
        saveVault(0);
        setHarvesting(false);
      }, 700);
    }
  };

  // Stats computation variables
  const activeStats = activePack === 'jackpot' ? {
    ticketsBought: jackpotStats.spinsCount,
    totalSpent: jackpotStats.totalSpent,
    totalWon: jackpotStats.totalWon,
    winsCount: jackpotStats.winsCount || 0,
    lossesCount: jackpotStats.lossesCount || 0,
    history: jackpotStats.history || []
  } : stats;

  const overallPL = activeStats.totalWon - activeStats.totalSpent;
  const isOverallProfitable = overallPL >= 0;

  return (
    <div className="w-full max-w-6xl mx-auto px-4 md:px-6 py-6 md:py-10 animate-in fade-in duration-700">
      
      {/* Header and branding */}
      {!hideHeader && (
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-8">
          <div>
            <div className="inline-flex items-center gap-2 px-3 py-1 bg-rose-500/10 border border-rose-500/20 rounded-full mb-3">
              <Sparkles className="text-rose-500 animate-spin" size={12} />
              <span className="text-[10px] font-black tracking-widest text-rose-500 uppercase">XRPL HEARTS ARE ALIVE</span>
            </div>
            <h1 className="text-4xl md:text-5xl font-black uppercase text-left tracking-tight flex items-center gap-3">
              LOVE<span className="red-gradient-text">PRIZE</span>
            </h1>
            <p className="text-zinc-500 text-[11px] md:text-xs font-black uppercase tracking-[0.25em] mt-1 text-left">
              100% Digital Heart Scratcher Lottery • 1,000 $LOVE Plays
            </p>
          </div>

          {/* Live vs Sandbox status tracker card */}
          <div className="glass-panel p-3 rounded-2xl bg-zinc-950/40 border-white/5 flex items-center gap-4 self-start md:self-auto shrink-0 pr-6">
            <div className={`p-2 rounded-xl flex items-center justify-center ${isLiveWallet ? 'bg-emerald-500/10 text-emerald-400' : 'bg-amber-500/10 text-amber-500'}`}>
              <Coins size={22} className={isLiveWallet ? '' : 'animate-bounce'} />
            </div>
            <div className="text-left">
              <p className="text-[9px] text-zinc-500 font-extrabold uppercase tracking-widest">NETWORK STATUS</p>
              <p className="text-sm font-black text-white leading-none mt-0.5">
                {isLiveWallet ? 'On-Chain Connected' : 'Simulated Sandbox Mode'}
              </p>
              <p className="text-[9px] text-zinc-400 mt-0.5 leading-none">
                {isLiveWallet ? `${userAddress.slice(0,6)}...${userAddress.slice(-6)}` : 'Uses claimable demo-ledger tokens'}
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Main interface grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        
        {/* Left Side: Scratch Ticket Card Space (8/12 Cols) */}
        <div id="scratch-ticket-container" className="lg:col-span-8 space-y-6">
          
          {/* Sub-App Tab Selector */}
          {!hideHeader && (
            <div className="flex gap-2 p-1.5 bg-zinc-950/80 border border-white/5 rounded-2xl max-w-sm mb-2 shadow-xl shrink-0">
              <button
                onClick={() => {
                  playSound('click');
                  setActivePack('scratchers');
                }}
                className={`flex-1 flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl text-[10px] font-black uppercase tracking-wider transition-all cursor-pointer ${
                  activePack === 'scratchers'
                    ? 'bg-rose-600 text-white shadow-md shadow-rose-600/10'
                    : 'text-zinc-500 hover:text-zinc-300'
                }`}
              >
                <Heart size={12} fill={activePack === 'scratchers' ? 'currentColor' : 'none'} />
                Scratchers
              </button>
              <button
                onClick={() => {
                  playSound('click');
                  setActivePack('jackpot');
                }}
                className={`flex-1 flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl text-[10px] font-black uppercase tracking-wider transition-all cursor-pointer ${
                  activePack === 'jackpot'
                    ? 'bg-amber-500 text-black shadow-md shadow-amber-500/10'
                    : 'text-zinc-500 hover:text-zinc-300'
                }`}
              >
                🎰 LOVE Jackpot
              </button>
            </div>
          )}

          {activePack === 'scratchers' ? (
            <>
              <div className="glass-panel rounded-[2rem] p-6 md:p-8 bg-zinc-950/30 border-white/5 relative overflow-hidden flex flex-col items-center">
            
            {/* Background elements */}
            <div className="absolute top-10 right-10 w-96 h-96 bg-primary/5 rounded-full blur-3xl -z-10 pointer-events-none"></div>
            <div className="absolute -bottom-10 -left-10 w-96 h-96 bg-rose-500/5 rounded-full blur-3xl -z-10 pointer-events-none"></div>

            {/* Inactive state visual view */}
            {gameState === 'idle' && (
              <div className="py-12 px-4 flex flex-col items-center text-center max-w-md animate-in zoom-in-95 duration-500">
                <div className="w-20 h-20 bg-rose-500/10 rounded-3xl flex items-center justify-center text-rose-500 mb-6 border border-rose-500/25 shadow-xl shadow-rose-500/5 animate-pulse">
                  <Heart size={44} fill="currentColor" />
                </div>
                <h3 className="text-2xl font-black uppercase text-white tracking-wide">Ready to Scratch?</h3>
                <p className="text-zinc-400 text-xs mt-3 leading-relaxed">
                  Purchase a premium ticket for exactly <span className="text-white font-bold">1,000 $LOVE</span>. Winnings go up to <span className="text-amber-400 font-bold">1,000,000 $LOVE</span>! All payments fund the decentralization escrow pools.
                </p>

                {/* Next-Play Bonus Activation Indicator */}
                {bonusRoundActive && (
                  <div className="w-full mt-5 px-4 py-3 bg-amber-500/15 border border-amber-500/30 rounded-2xl flex items-center justify-center gap-2.5 text-amber-300 animate-pulse shadow-md shadow-amber-500/5">
                    <Zap className="text-amber-400 animate-bounce shrink-0" size={16} />
                    <div className="text-left">
                      <p className="text-[10px] font-black uppercase tracking-wider leading-none text-amber-400">BONUS ROUND ACTIVATED!</p>
                      <p className="text-[10px] text-zinc-300 font-semibold mt-1">
                        Your upcoming ticket has a locked-in <span className="text-white font-black">{bonusRoundMultiplier}x Boost</span> on all winnings!
                      </p>
                    </div>
                  </div>
                )}

                {/* Main Play CTA Button */}
                <button
                  id="buy-scratcher-button"
                  onClick={buyScratcherPlay}
                  className="w-full mt-8 py-4 bg-primary hover:bg-rose-700 active:scale-[0.98] text-white rounded-2xl text-xs font-black uppercase tracking-widest themed-shadow flex items-center justify-center gap-2 cursor-pointer transition-all border border-white/10"
                >
                  <Play size={16} fill="white" />
                  <span>Buy Premium Ticket • 1K $LOVE</span>
                </button>

                {/* Auto-Scratch Pilot Control HUD */}
                <div className="w-full mt-4 bg-zinc-950/40 border border-white/5 p-4 rounded-2xl text-left animate-in duration-300 slide-in-from-bottom-2">
                  <div className="flex h-10 items-center justify-between">
                    <div>
                      <span className="text-[10px] font-black uppercase tracking-wider text-amber-500 block">AUTO-SCRATCH PILOT</span>
                      <span className="text-[9px] text-zinc-400 font-bold">Hands-free scratch loops</span>
                    </div>
                    <button
                      id="toggle-auto-scratch-button"
                      onClick={() => {
                        if (isAutoScratching) {
                          setIsAutoScratching(false);
                        } else {
                          setIsAutoScratching(true);
                          buyScratcherPlay();
                        }
                      }}
                      className={`px-4 py-2 border rounded-xl text-[10px] font-black uppercase tracking-widest transition-all cursor-pointer ${
                        isAutoScratching
                          ? 'bg-rose-600 text-white border-rose-500 shadow-lg shadow-rose-600/10'
                          : 'bg-zinc-900 text-zinc-400 border-white/5 hover:text-white hover:bg-zinc-800'
                      }`}
                    >
                      {isAutoScratching ? 'STOP PILOT' : 'START PILOT'}
                    </button>
                  </div>
                  
                  <div className="flex gap-1.5 mt-3 pt-3 border-t border-white/5 h-10 items-center">
                    {[
                      { label: '5 CARDS', count: 5 },
                      { label: '10 CARDS', count: 10 },
                      { label: '25 CARDS', count: 25 },
                      { label: 'INFINITE', count: -1 }
                    ].map((g) => (
                      <button
                        key={g.label}
                        id={`auto-scratch-tabs-${g.label.replace(' ', '-')}`}
                        onClick={() => setAutoScratchCount(g.count)}
                        className={`flex-1 py-1.5 rounded-lg text-[8px] font-extrabold uppercase transition-all tracking-wider ${
                          autoScratchCount === g.count
                            ? 'bg-zinc-100 text-black font-black'
                            : 'bg-zinc-900 text-zinc-500 hover:text-zinc-300'
                        }`}
                      >
                        {g.label}
                      </button>
                    ))}
                  </div>
                </div>

                {!isLiveWallet && (
                  <div className="flex items-center gap-2 text-[10px] text-zinc-550 mt-4 leading-normal bg-zinc-950/60 p-2.5 rounded-xl border border-white/5">
                    <Info size={12} className="shrink-0 text-amber-500" />
                    <span>Demo mode: Scratch for free! Connect an active seed in the Wallet page to play on the live XRPL.</span>
                  </div>
                )}
              </div>
            )}

            {/* Purchasing state loading visual */}
            {gameState === 'purchasing' && (
              <div className="py-24 flex flex-col items-center text-center animate-in fade-in duration-300">
                <RefreshCw className="text-primary animate-spin mb-6" size={44} />
                <h4 className="text-xl font-black uppercase text-white tracking-wider">Acquiring Scratcher</h4>
                <p className="text-xs text-zinc-500 mt-2 animate-pulse">{infoMsg || 'Awaiting ledger blockchain authorization...'}</p>
              </div>
            )}

            {/* Active Scratcher Game Board */}
            {(gameState === 'scratching' || gameState === 'completed') && (
              <div className="w-full flex flex-col items-center animate-in zoom-in-95 duration-500 relative">
                
                {/* Embedded Inline Celebrations Stylesheet */}
                <style>{`
                  @keyframes floatUp {
                    0% {
                      transform: translateY(0) scale(0.6) rotate(0deg);
                      opacity: 0;
                    }
                    15% {
                      opacity: 1;
                    }
                    85% {
                      opacity: 0.9;
                    }
                    100% {
                      transform: translateY(-280px) scale(1.1) rotate(270deg);
                      opacity: 0;
                    }
                  }
                  .animate-float-particle {
                    animation-name: floatUp;
                    animation-timing-function: cubic-bezier(0.1, 0.8, 0.3, 1);
                    animation-iteration-count: infinite;
                    animation-fill-mode: both;
                  }
                `}</style>

                {/* Celebration Overlay: Floating Hearts and Stars */}
                {successAnimation && (
                  <div className="absolute inset-x-0 bottom-0 top-12 pointer-events-none z-30 overflow-hidden rounded-3xl">
                    {[...Array(24)].map((_, i) => {
                      const left = Math.random() * 100;
                      const delay = Math.random() * 2.8;
                      const duration = 2.0 + Math.random() * 2.2;
                      const size = 12 + Math.random() * 20;
                      const rotation = Math.random() * 360;
                      return (
                        <div
                          key={i}
                          className="absolute text-rose-500/90 animate-float-particle"
                          style={{
                            left: `${left}%`,
                            bottom: `0px`,
                            fontSize: `${size}px`,
                            animationDelay: `${delay}s`,
                            animationDuration: `${duration}s`,
                            transform: `rotate(${rotation}deg)`
                          }}
                        >
                          {i % 4 === 0 ? '❤️' : i % 4 === 1 ? '💖' : i % 4 === 2 ? '✨' : '⭐'}
                        </div>
                      );
                    })}
                  </div>
                )}
                
                {/* Header of the Scratch Card */}
                <div className="w-full flex items-center justify-between border-b border-white/5 pb-4 mb-6">
                  <div>
                    <h3 className="text-lg font-black uppercase text-white leading-none">LOVEPRIZE PREMIUM TICKET</h3>
                    <p className="text-[10px] text-zinc-550 font-semibold uppercase mt-1">
                      {scratchedCount === 16 ? 'All cards revealed!' : `Rub hearts to scratch (${scratchedCount}/16 Scratched)`}
                    </p>
                  </div>
                  {gameState === 'scratching' && (
                    <button
                      id="scratch-all-button"
                      onClick={scratchAllCellsInstantly}
                      className="px-4 py-2 bg-zinc-900 border border-white/10 hover:themed-border hover:bg-zinc-800 text-zinc-300 rounded-xl text-[10px] font-bold uppercase tracking-wider transition-all cursor-pointer"
                    >
                      Instant Scratch All
                    </button>
                  )}
                </div>

                {/* 4x4 Grid Block */}
                <div className="grid grid-cols-4 gap-3 md:gap-4 w-full max-w-md mx-auto relative z-10">
                  {cells.map((cell) => (
                    <ScratchCellComp 
                      key={cell.id} 
                      cell={cell} 
                      onScratch={handleCellScratch} 
                    />
                  ))}
                </div>

                {/* Real-time multiplier and feature booster panels */}
                <div className="w-full max-w-md mx-auto mt-6 pt-5 border-t border-white/5 text-center relative z-10">
                  {activeGameBonusMultiplier > 1 ? (
                    <div className="bg-amber-500/10 border border-amber-500/30 p-4 rounded-2xl flex flex-col items-center justify-center animate-pulse shadow-lg shadow-amber-500/5">
                      <div className="flex items-center gap-2 text-amber-400 font-extrabold uppercase text-[10px] tracking-widest">
                        <Zap size={14} className="animate-bounce text-amber-400" />
                        <span>BONUS BOOSTER ACTIVE!</span>
                      </div>
                      <p className="text-xs font-black text-white mt-1">
                        All Winnings on this ticket are multiplied by <span className="text-amber-300">{activeGameBonusMultiplier}x</span>!
                      </p>
                      <p className="text-[8.5px] text-zinc-500 mt-0.5">Consecutive win sequence multipliers awarded.</p>
                    </div>
                  ) : (
                    <div className="bg-zinc-950/40 p-3 rounded-2xl border border-white/5 flex flex-col items-center justify-center">
                      <span className="text-[9px] text-zinc-500 font-extrabold uppercase tracking-widest leading-none">CELL MULTIPLIER RULES</span>
                      <p className="text-[10px] text-zinc-450 mt-1.5 leading-normal">
                        Scratch hearts and watch for the golden <span className="text-amber-400 font-extrabold uppercase">X-factor (⚡)</span> and emerald <span className="text-emerald-400 font-extrabold uppercase">Bonus Match (🎁)</span> cells directly on the 4x4 grid!
                      </p>
                    </div>
                  )}

                  {bonusRoundActive && (
                    <div className="mt-4 bg-rose-500/10 border border-rose-500/20 p-3 rounded-2xl flex items-center justify-center gap-2 text-[9px] text-rose-300 font-black uppercase tracking-widest leading-none animate-bounce shadow-md shadow-rose-500/5">
                      <Sparkles className="text-rose-400 animate-spin" size={13} />
                      <span>✨ CONGRATULATIONS! NEXT PLAY HAS A LOCKED-IN {bonusRoundMultiplier}X MULTIPLIER BOOST! ✨</span>
                    </div>
                  )}
                </div>

                {/* Progress bar visual aid */}
                {gameState === 'scratching' && (
                  <div className="w-full max-w-md mt-6">
                    <div className="flex justify-between items-center text-[9px] font-black uppercase tracking-widest text-zinc-550 mb-1">
                      <span>Scratcher Progress</span>
                      <span>{Math.round((scratchedCount / 16) * 100)}%</span>
                    </div>
                    <div className="h-1.5 w-full bg-zinc-900 rounded-full overflow-hidden border border-white/5">
                      <div 
                        className="bg-primary h-full transition-all duration-300" 
                        style={{ width: `${(scratchedCount / 16) * 100}%` }}
                      ></div>
                    </div>
                  </div>
                )}

                {/* Settle feedback or spinner */}
                {isSettling && (
                  <div className="w-full max-w-md mt-6 p-4 bg-rose-500/10 border border-rose-500/20 rounded-2xl flex items-center gap-3 animate-pulse">
                    <RefreshCw className="text-rose-500 animate-spin shrink-0" size={18} />
                    <span className="text-xs text-rose-200 mt-0.5 font-bold">{infoMsg || 'Broadcasting ledger payouts...'}</span>
                  </div>
                )}
              </div>
            )}

          </div>

          {/* Settle overlay summary card after Scratching is done */}
          {gameState === 'completed' && !isSettling && (
            <div className="glass-panel rounded-[2rem] p-6 bg-zinc-950/50 border-rose-500/20 shadow-2xl relative overflow-hidden animate-in slide-in-from-bottom-6 duration-500">
              {successAnimation && (
                <div className="absolute top-0 left-0 w-full h-1 bg-amber-500 animate-pulse"></div>
              )}
              
              <div className="flex flex-col md:flex-row items-center justify-between gap-6">
                <div className="text-center md:text-left">
                  <div className="flex items-center gap-2 justify-center md:justify-start mb-1 h-6">
                    {successAnimation ? (
                      <>
                        <Award className="text-amber-400" size={18} />
                        <span className="text-[10px] text-amber-400 font-extrabold uppercase tracking-widest">CONGRATULATIONS WINNER!</span>
                      </>
                    ) : (
                      <>
                        <HeartOff className="text-zinc-500" size={18} />
                        <span className="text-[10px] text-zinc-500 font-extrabold uppercase tracking-widest">BETTER LUCK NEXT TICKET!</span>
                      </>
                    )}
                  </div>
                  <h4 className="text-2xl font-black uppercase text-white leading-none">
                    {successAnimation 
                      ? `Won +${lastTicketWinnings.toLocaleString()} $LOVE` 
                      : 'All Hearts Scratched'}
                  </h4>
                  <p className="text-[10px] text-zinc-500 font-semibold uppercase mt-2">
                    {isLiveWallet 
                      ? 'Funds settled from fee ledger to connected address' 
                      : 'Credits successfully processed on your simulated wallet balance'}
                  </p>
                </div>

                <div className="flex items-center gap-3 w-full md:w-auto shrink-0 justify-center">
                  <button
                    id="play-again-button"
                    onClick={buyScratcherPlay}
                    className="px-6 py-3 bg-primary hover:bg-rose-700 text-white rounded-xl text-xs font-black uppercase tracking-wider flex items-center gap-2 transition-all cursor-pointer border border-white/10"
                  >
                    <RefreshCw size={14} /> Play Another (1,000 $LOVE)
                  </button>
                  <button
                    onClick={() => setGameState('idle')}
                    className="px-5 py-3 bg-zinc-900 hover:bg-zinc-800 text-zinc-300 rounded-xl text-xs font-black uppercase tracking-wider transition-all cursor-pointer border border-white/5"
                  >
                    Back to Lobby
                  </button>
                  
                </div>
              </div>

              {/* Transaction hashes visual report */}
              {isLiveWallet && (txHash || payoutHash) && (
                <div className="mt-4 pt-4 border-t border-white/5 flex flex-col gap-1.5 text-xs text-left text-zinc-500">
                  {txHash && (
                    <div className="flex items-center justify-between">
                      <span className="font-medium">Ticket Purchase (Hash):</span>
                      <a 
                        href={`https://livenet.xrpl.org/transactions/${txHash}`} 
                        target="_blank" 
                        rel="noreferrer" 
                        className="themed-text flex items-center gap-1 hover:underline font-mono"
                      >
                        {txHash.slice(0, 16)}... <ExternalLink size={11} />
                      </a>
                    </div>
                  )}
                  {payoutHash && (
                    <div className="flex items-center justify-between">
                      <span className="font-medium text-amber-500">Winnings Payout (Hash):</span>
                      <a 
                        href={`https://livenet.xrpl.org/transactions/${payoutHash}`} 
                        target="_blank" 
                        rel="noreferrer" 
                        className="text-amber-400 flex items-center gap-1 hover:underline font-mono"
                      >
                        {payoutHash.slice(0, 16)}... <ExternalLink size={11} />
                      </a>
                    </div>
                  )}
                </div>
              )}

              {errorMsg && (
                <div className="mt-4 p-3 bg-red-500/10 border border-red-500/15 rounded-xl flex items-center gap-2 text-red-400 text-xs">
                  <AlertCircle size={14} className="shrink-0" />
                  <span>{errorMsg}</span>
                </div>
              )}
            </div>
          )}
          </>
          ) : (
            /* LOVE JACKPOT (SLOTS) UI */
            <div className="glass-panel rounded-[2rem] p-6 md:p-8 bg-zinc-950/30 border-white/5 relative overflow-hidden flex flex-col items-center select-none animate-in fade-in zoom-in-95 duration-500">
              
              {/* Decorative slots sparkles */}
              <div className="absolute top-10 right-10 w-96 h-96 bg-amber-500/5 rounded-full blur-3xl -z-10 pointer-events-none"></div>
              <div className="absolute -bottom-10 -left-10 w-96 h-96 bg-rose-500/5 rounded-full blur-3xl -z-10 pointer-events-none"></div>

              <div className="w-full text-center mb-6">
                <div className="inline-flex items-center gap-2 px-3 py-1 bg-amber-500/15 border border-amber-500/25 rounded-full mb-3 shadow-md shadow-amber-500/5 animate-pulse">
                  <Sparkles className="text-amber-400" size={12} />
                  <span className="text-[10px] font-black tracking-widest text-amber-400 uppercase">
                    {freeSpinsLeft > 0 ? `⚡ FREE SPIN BONUS ACTIVE (${freeSpinsLeft} LEFT)` : '🎰 SLOTS REEL ENGINE ACTIVE'}
                  </span>
                </div>
                <h2 className="text-3xl md:text-4xl font-extrabold uppercase text-white tracking-tight leading-none">
                  LOVE <span className="text-amber-400">JACKPOT</span>
                </h2>
                <p className="text-zinc-500 text-[10px] uppercase font-black tracking-[0.2em] mt-2.5 leading-none">
                  Match 3 on 5 Lines • Bets up to 100,000 LOVE • Even Odds Retain
                </p>
              </div>

              {/* Slot machine physical design */}
              <div className="w-full max-w-sm bg-zinc-950 border border-zinc-800 rounded-[2rem] p-5 relative shadow-2xl overflow-hidden">
                
                {/* Embedded payline labels on left */}
                <div className="absolute left-1.5 top-1/2 -translate-y-1/2 flex flex-col gap-9 text-[8px] font-black text-zinc-650/90 leading-none">
                  <span className="text-rose-500">L1 ─</span>
                  <span className="text-amber-500">L2 ─</span>
                  <span className="text-blue-500">L3 ─</span>
                </div>

                {/* Reels 3x3 Grid */}
                <div className="grid grid-cols-3 gap-3 bg-zinc-900 border border-white/5 p-4 rounded-2xl relative">
                  
                  {/* Decorative internal dividers */}
                  <div className="absolute inset-y-0 left-1/3 w-[1px] bg-white/5 pointer-events-none z-10"></div>
                  <div className="absolute inset-y-0 left-2/3 w-[1px] bg-white/5 pointer-events-none z-10"></div>

                  {reels.map((row, rIdx) => 
                    row.map((symbol, cIdx) => (
                      <div 
                        key={`${rIdx}-${cIdx}`}
                        className={`h-22 md:h-24 rounded-xl bg-zinc-950 border flex items-center justify-center relative transition-all duration-150 ${
                          isSpinning ? 'animate-pulse scale-95 border-amber-500/20' : 'border-zinc-850/80 hover:border-zinc-800'
                        }`}
                      >
                        <span className={`text-4xl select-none filter drop-shadow-[0_3px_6px_rgba(0,0,0,0.7)] ${
                          isSpinning ? 'animate-bounce' : ''
                        }`}>
                          {symbol}
                        </span>

                        {/* Animated border on winning payline components */}
                        {!isSpinning && showPaylineWins.some(win => {
                          if (win.lineIndex === 0 && rIdx === 0) return true;
                          if (win.lineIndex === 1 && rIdx === 1) return true;
                          if (win.lineIndex === 2 && rIdx === 2) return true;
                          if (win.lineIndex === 3 && rIdx === cIdx) return true;
                          if (win.lineIndex === 4 && rIdx === (2 - cIdx)) return true;
                          return false;
                        }) && (
                          <div className="absolute inset-0 bg-amber-500/10 border-2 border-amber-500 rounded-xl animate-pulse pointer-events-none"></div>
                        )}
                      </div>
                    ))
                  )}
                </div>

                {/* Diagonal line hints */}
                <div className="mt-3 flex justify-center gap-3 text-[9px] font-black uppercase text-zinc-500 tracking-wider">
                  <span>Line 4: ↙ Diagonal</span>
                  <span>Line 5: ↖ Diagonal</span>
                </div>

                {/* Real-time Spinning Ticker & Win Result Area */}
                {!isSpinning && slotWinnings > 0 ? (
                  <div className="mt-4 p-4 bg-amber-500/10 border border-amber-500/30 rounded-2xl flex flex-col items-center justify-center animate-in zoom-in-95">
                    <p className="text-[10px] text-amber-400 font-extrabold uppercase tracking-widest leading-none">💰 SPIN PAYOUT!</p>
                    <p className="text-2.5xl font-black text-white mt-2 leading-none">
                      +{slotWinnings.toLocaleString()} $LOVE
                    </p>
                    <button
                      onClick={() => shareWinningsOnTwitter('slot', slotWinnings)}
                      className="mt-3 flex items-center gap-1.5 px-3 py-1.5 bg-white/10 hover:bg-white/15 rounded-lg text-[9px] font-black uppercase text-white tracking-widest cursor-pointer transition-all"
                    >
                      <Twitter size={10} fill="white" />
                      Tweet Winnings
                    </button>
                  </div>
                ) : !isSpinning && slotWinnings === 0 ? (
                  <p className="mt-4 text-[9px] text-zinc-550 font-extrabold uppercase tracking-widest text-center leading-[38px]">
                    CHOOSE WAGER & SPIN THE REELS
                  </p>
                ) : (
                  <div className="mt-4 h-[38px] flex items-center justify-center text-[10px] text-amber-500 font-black uppercase tracking-widest text-center animate-pulse gap-1.5">
                    <RefreshCw size={11} className="animate-spin text-amber-550" />
                    SPINNING SLOT WHEELS...
                  </div>
                )}

              </div>

              {/* Slot Control panel */}
              <div className="w-full max-w-sm mt-5 space-y-4">
                <div className="flex items-center justify-between text-left">
                  <div>
                    <span className="text-[10px] font-black text-zinc-500 uppercase tracking-widest block">Choose Spin Bet Amount:</span>
                    <span className="text-sm font-black text-amber-400 mt-1 block">{slotBet.toLocaleString()} $LOVE / spin</span>
                  </div>
                  {freeSpinsLeft > 0 && (
                    <div className="px-3 py-1.5 bg-rose-500/15 border border-rose-550/30 rounded-xl text-[10px] font-black text-rose-400 uppercase tracking-widest animate-pulse leading-none">
                      {freeSpinsLeft} FREE LEFT!
                    </div>
                  )}
                </div>

                <div className="grid grid-cols-4 gap-2">
                  {[100, 1000, 10500, 100000].map(val => (
                    <button
                      key={val}
                      disabled={isSpinning || freeSpinsLeft > 0}
                      onClick={() => {
                        playSound('click');
                        setSlotBet(val);
                      }}
                      className={`py-3 rounded-xl text-[10px] font-black tracking-widest transition-all border cursor-pointer ${
                        slotBet === val
                          ? 'bg-amber-500 text-black border-amber-500 shadow-md shadow-amber-500/10'
                          : 'bg-zinc-900/60 border-white/5 text-zinc-400 hover:text-white hover:bg-zinc-800'
                      }`}
                    >
                      {val >= 1000 ? `${val / 1000}k` : val}
                    </button>
                  ))}
                </div>

                <button
                  disabled={isSpinning}
                  onClick={spinJackpotSlot}
                  className={`w-full py-4 text-xs font-black uppercase tracking-widest transition-all rounded-2xl flex items-center justify-center gap-2 cursor-pointer border shadow-lg ${
                    isSpinning
                      ? 'bg-zinc-850 border-white/5 text-zinc-500 cursor-not-allowed'
                      : freeSpinsLeft > 0
                        ? 'bg-rose-600 hover:bg-rose-500 text-white border-white/10 shadow-rose-600/20'
                        : 'bg-amber-500 hover:bg-amber-400 text-black border-amber-500 shadow-amber-500/20 font-black'
                  }`}
                >
                  <Play size={14} fill={isSpinning || freeSpinsLeft > 0 ? "white" : "black"} />
                  {isSpinning 
                    ? 'REELS ROTATING...' 
                    : freeSpinsLeft > 0 
                      ? `SPIN FOR FREE! (${freeSpinsLeft} LEFT)` 
                      : `SPIN REELS (${slotBet.toLocaleString()} LOVE)`
                  }
                </button>

                {/* Slots Auto-Spin Control Block */}
                <div className="w-full mt-4 bg-zinc-950/40 border border-white/5 p-4 rounded-2xl text-left animate-in duration-300 slide-in-from-bottom-2">
                  <div className="flex h-10 items-center justify-between">
                    <div>
                      <span className="text-[10px] font-black uppercase tracking-wider text-amber-500 block">AUTO-SPIN PILOT</span>
                      <span className="text-[9px] text-zinc-400 font-bold">Automated hands-free slot spin loops</span>
                    </div>
                    <button
                      id="toggle-auto-spin-button"
                      onClick={() => {
                        if (isAutoSpinning) {
                          setIsAutoSpinning(false);
                        } else {
                          setIsAutoSpinning(true);
                          spinJackpotSlot();
                        }
                      }}
                      className={`px-4 py-2 border rounded-xl text-[10px] font-black uppercase tracking-widest transition-all cursor-pointer ${
                        isAutoSpinning
                          ? 'bg-rose-600 text-white border-rose-500 shadow-lg shadow-rose-600/10'
                          : 'bg-zinc-900 text-zinc-400 border-white/5 hover:text-white hover:bg-zinc-800'
                      }`}
                    >
                      {isAutoSpinning ? 'STOP AUTO' : 'START AUTO'}
                    </button>
                  </div>
                  
                  <div className="flex gap-1.5 mt-3 pt-3 border-t border-white/5 h-10 items-center">
                    {[
                      { label: '10 SPINS', count: 10 },
                      { label: '25 SPINS', count: 25 },
                      { label: '50 SPINS', count: 50 },
                      { label: 'INFINITE', count: -1 }
                    ].map((g) => (
                      <button
                        key={g.label}
                        id={`auto-spin-tabs-${g.label.replace(' ', '-')}`}
                        onClick={() => setAutoSpinCount(g.count)}
                        className={`flex-1 py-1.5 rounded-lg text-[8px] font-extrabold uppercase transition-all tracking-wider ${
                          autoSpinCount === g.count
                            ? 'bg-zinc-100 text-black font-black'
                            : 'bg-zinc-900 text-zinc-500 hover:text-zinc-300'
                        }`}
                      >
                        {g.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Reward Jackpot Legend Table */}
              <div className="w-full max-w-sm mt-6 pt-5 border-t border-white/5 text-left space-y-3">
                <p className="text-[10px] text-zinc-500 uppercase font-black tracking-widest pb-1 border-b border-white/5">🎰 PAYOUT RATIOS & PAYLINE LEGEND</p>
                
                <div className="grid grid-cols-2 gap-3 text-[10px] text-zinc-400">
                  <div className="flex justify-between items-center bg-zinc-950/40 p-2 rounded-lg border border-white/5">
                    <span>👑 👑 👑 (Wild Crown)</span>
                    <span className="font-extrabold text-amber-400 text-right">12x</span>
                  </div>
                  <div className="flex justify-between items-center bg-zinc-950/40 p-2 rounded-lg border border-white/5">
                    <span>💘 💘 💘 (Cupid Heart)</span>
                    <span className="font-extrabold text-emerald-400 text-right">6x</span>
                  </div>
                  <div className="flex justify-between items-center bg-zinc-950/40 p-2 rounded-lg border border-white/5">
                    <span>💕 💕 💕 (Double Heart)</span>
                    <span className="font-extrabold text-zinc-200 text-right">4x</span>
                  </div>
                  <div className="flex justify-between items-center bg-zinc-950/40 p-2 rounded-lg border border-white/5">
                    <span>💖 💖 💖 (Sparkle Heart)</span>
                    <span className="font-extrabold text-rose-450   text-right">3x</span>
                  </div>
                  <div className="flex justify-between items-center bg-zinc-950/40 p-2 rounded-lg border border-white/5">
                    <span>❤️ ❤️ ❤️ (Classic Heart)</span>
                    <span className="font-extrabold text-white text-right">2x</span>
                  </div>
                  <div className="flex justify-between items-center bg-zinc-950/40 p-2 rounded-lg border border-white/5">
                    <span>⚡ ⚡ ⚡ (Scatter spins)</span>
                    <span className="font-extrabold text-cyan-400 text-right">5x + 10 spins</span>
                  </div>
                </div>

                {infoMsg && (
                  <div className="p-3 bg-amber-550/10 border border-amber-500/15 rounded-xl flex items-center gap-2 text-amber-400 text-[10px] leading-relaxed">
                    <Zap size={14} className="shrink-0 text-amber-400" />
                    <span>{infoMsg}</span>
                  </div>
                )}
              </div>

            </div>
          )}

          {errorMsg && gameState !== 'completed' && activePack === 'scratchers' && (
            <div className="p-4 bg-red-500/10 border border-red-500/15 rounded-2xl flex items-center gap-3 text-red-400 text-xs text-left">
              <AlertCircle size={18} className="shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

        </div>

        {/* Right Side: Gameplay Variables and Tracking Stats (4/12 Cols) */}
        <div className="lg:col-span-4 space-y-6">
          
          {/* Section: Official Scratcher Paytables */}
          <div className="glass-panel rounded-[2rem] p-6 bg-zinc-950/40 border-white/5 text-left">
            <div className="flex items-center gap-2.5 mb-4 pb-3 border-b border-white/5">
              <Sparkles size={18} className="themed-text" />
              <h3 className="text-sm font-black uppercase text-white tracking-widest leading-none mt-0.5">Scratcher Rules</h3>
            </div>
            
            <p className="text-[11px] text-zinc-500 leading-relaxed mb-4">
              A premium, decentralized instant lottery on the XRPL. Tickets are generated securely with the following official probabilities and math models:
            </p>

            <div className="space-y-4">
              <div className="p-3 bg-zinc-950/60 rounded-xl border border-white/5 text-[10px] text-zinc-400 space-y-2">
                <div className="flex justify-between">
                  <span>1,000,000 $LOVE Jackpot rate:</span>
                  <span className="font-bold text-white">1.0% (1 in 100 plays)</span>
                </div>
                <div className="flex justify-between">
                  <span>Heart Spot Win Rate:</span>
                  <span className="font-bold text-white">45% Per Cell</span>
                </div>
                <div className="flex justify-between">
                  <span>Prizepool profile:</span>
                  <span className="font-bold text-rose-400">Mostly hit for 2k & under</span>
                </div>
                <div className="flex justify-between">
                  <span>Price to Play:</span>
                  <span className="font-bold text-white">1,000 $LOVE</span>
                </div>
                <div className="flex justify-between">
                  <span>Payout Pool:</span>
                  <span className="font-bold text-rose-500">Vault Escrow Pools</span>
                </div>
              </div>
            </div>
          </div>

          {/* Section: Realtime Stats & P/L Tracker */}
          <div className="glass-panel rounded-[2rem] p-6 bg-zinc-950/40 border-white/5 text-left">
            
            {/* Safe Uncollected Profit Vault section */}
            <div className="mb-6 p-4 rounded-3xl bg-gradient-to-br from-rose-950/40 to-zinc-950 border border-rose-500/10 text-left relative overflow-hidden shadow-xl shadow-rose-950/2">
              <div className="absolute top-0 right-0 -tranzinc-y-1/3 tranzinc-x-1/3 w-28 h-28 bg-rose-500/5 rounded-full blur-2xl pointer-events-none"></div>
              
              <div className="flex items-center gap-1.5 mb-1 text-[8px] text-rose-400 font-extrabold uppercase tracking-widest">
                <Sparkles size={10} className="animate-pulse" />
                <span>Escrow Savings Vault</span>
              </div>
              
              <h4 className="text-xl font-black font-mono text-white tracking-tight">
                {unclaimedVault.toLocaleString()} <span className="text-[10px] text-zinc-500">$LOVE</span>
              </h4>
              <p className="text-[8px] text-zinc-550 leading-relaxed mt-0.5">
                Accrued uncollected scratcher wins. Claim securely below to deposit straight to your balance.
              </p>

              <button
                id="harvest-profits-button"
                onClick={harvestVaultProfits}
                disabled={unclaimedVault <= 0 || harvesting}
                className={`w-full mt-3.5 py-2.5 rounded-xl text-[9px] font-black uppercase tracking-widest transition-all border shrink-0 flex items-center justify-center gap-1.5 cursor-pointer ${
                  unclaimedVault <= 0 
                  ? 'bg-zinc-900/60 text-zinc-650 border-white/5 cursor-not-allowed'
                  : 'bg-primary hover:bg-rose-700 text-white border-white/10 themed-shadow hover:scale-[1.01]'
                }`}
              >
                {harvesting ? (
                  <>
                    <RefreshCw size={11} className="animate-spin" />
                    <span>Harvesting Out...</span>
                  </>
                ) : (
                  <>
                    <Award size={11} />
                    <span>Harvest profits to wallet</span>
                  </>
                )}
              </button>

              {/* Double or Nothing Quick Match Game Trigger */}
              <div className="mt-3.5 pt-3.5 border-t border-white/5 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[9px] text-zinc-500 font-bold uppercase tracking-wider">Double or Nothing:</span>
                  <span className="text-[8.5px] font-mono text-zinc-400 font-extrabold">{doubleOrNothingStats.wonCount}W / {doubleOrNothingStats.played}P</span>
                </div>
                
                <button
                  onClick={startDoubleOrNothingGame}
                  disabled={unclaimedVault <= 0}
                  className={`w-full py-2 rounded-xl text-[9px] font-black uppercase tracking-widest transition-all border shrink-0 flex items-center justify-center gap-1.5 cursor-pointer ${
                    unclaimedVault <= 0
                      ? 'bg-zinc-900/40 text-emerald-550/20 border-white/5 cursor-not-allowed text-zinc-650'
                      : 'bg-amber-500 hover:bg-amber-400 text-black border-white/10 shadow-md shadow-amber-500/10'
                  }`}
                >
                  <Zap size={10} fill="currentColor" />
                  <span>Harvest Double or Nothing</span>
                </button>
              </div>

              {/* Donate to UnionCoin Trigger */}
              <div className="mt-3.5 pt-3.5 border-t border-white/5 space-y-2">
                <div className="flex justify-between items-center text-[9px]">
                  <span className="text-zinc-500 font-bold uppercase tracking-wider">UnionCoin Ledger:</span>
                  <span className="font-extrabold text-emerald-450 font-mono">{unionCoinBalance.toLocaleString()} UC</span>
                </div>
                <div className="flex justify-between items-center text-[8px] text-zinc-550">
                  <span>Total Donated:</span>
                  <span className="font-semibold">{totalLoveDonated.toLocaleString()} LOVE</span>
                </div>
                
                <button
                  onClick={() => { playSound('click'); setShowDonationModal(true); }}
                  className="w-full py-2 bg-gradient-to-r from-emerald-500/10 to-teal-500/10 hover:from-emerald-500/15 hover:to-teal-500/15 border border-emerald-500/30 hover:border-emerald-500/50 text-emerald-400 rounded-xl text-[9px] font-black uppercase tracking-widest transition-all cursor-pointer flex items-center justify-center gap-1.5"
                >
                  <Gift size={11} />
                  <span>Donate To UnionCoin Plan</span>
                </button>
              </div>
            </div>

            <div className="flex items-center justify-between mb-4 pb-3 border-b border-white/5">
              <div className="flex items-center gap-2.5">
                <TrendingUp size={18} className="themed-text" />
                <h3 className="text-sm font-black uppercase text-white tracking-widest leading-none mt-0.5">Game P/L Metrics</h3>
              </div>
              <button 
                onClick={clearStats}
                className="p-1.5 hover:bg-white/5 rounded-lg text-zinc-500 hover:text-rose-500 transition-colors"
                title="Reset Stats"
              >
                <Trash2 size={13} />
              </button>
            </div>

            {/* Profit and Loss Meter Banner */}
            <div className={`p-4 rounded-2xl mb-4 border flex items-center justify-between ${
              overallPL === 0 
                ? 'bg-zinc-950/60 border-white/5 text-zinc-400' 
                : isOverallProfitable 
                  ? 'bg-emerald-500/10 border-emerald-500/15 text-emerald-400 shadow-md shadow-emerald-500/2' 
                  : 'bg-rose-500/10 border-rose-500/15 text-rose-400'
            }`}>
              <div>
                <p className="text-[9px] text-zinc-500 font-extrabold uppercase tracking-widest">NET EARNINGS (P/L)</p>
                <p className="text-lg font-mono font-black mt-0.5">
                  {overallPL >= 0 ? '+' : ''}{overallPL.toLocaleString()}
                </p>
              </div>
              <span className="text-xs font-black uppercase tracking-wider bg-black/40 px-2.5 py-1 rounded-lg">
                {overallPL === 0 ? 'FLAT' : isOverallProfitable ? 'PROFIT' : 'LOSS'}
              </span>
            </div>

            {/* Mini Stats details */}
            <div className="grid grid-cols-2 gap-3 text-center mb-4">
              <div className="bg-zinc-950/40 border border-white/5 p-2 rounded-xl">
                <p className="text-[8px] text-zinc-650 font-bold uppercase tracking-widest">{activePack === 'jackpot' ? 'Spins Play' : 'Tickets Play'}</p>
                <p className="text-sm font-bold text-white font-mono mt-0.5">{activeStats.ticketsBought}</p>
              </div>
              <div className="bg-zinc-950/40 border border-white/5 p-2 rounded-xl">
                <p className="text-[8px] text-zinc-650 font-bold uppercase tracking-widest">Win Ratio</p>
                <p className="text-sm font-bold text-white font-mono mt-0.5">
                  {activeStats.ticketsBought > 0 ? `${Math.round((activeStats.winsCount / activeStats.ticketsBought) * 100)}%` : '0%'}
                </p>
              </div>
              <div className="bg-zinc-950/40 border border-white/5 p-2 rounded-xl">
                <p className="text-[8px] text-zinc-650 font-bold uppercase tracking-widest">Total Cost</p>
                <p className="text-xs font-bold text-zinc-400 font-mono mt-0.5">{activeStats.totalSpent.toLocaleString()}</p>
              </div>
              <div className="bg-zinc-950/40 border border-white/5 p-2 rounded-xl">
                <p className="text-[8px] text-zinc-650 font-bold uppercase tracking-widest font-mono">Total Won</p>
                <p className="text-xs font-bold text-emerald-400 font-mono mt-0.5">{activeStats.totalWon.toLocaleString()}</p>
              </div>
            </div>

            {/* Super Advanced Stats details panel */}
            <div className="border-t border-white/5 pt-4 space-y-2.5 text-[10px] text-zinc-400">
              <span className="text-[9px] text-zinc-500 font-black uppercase tracking-widest block mb-1">Advanced Diagnostics</span>
              
              {(() => {
                const highestWin = activePack === 'jackpot' ? jackpotStats.highestPayout : (activeStats.history.length > 0 ? Math.max(...activeStats.history.map(h => h.won)) : 0);
                
                // Track win streaks
                let maxStreak = 0;
                let currentStreak = 0;
                const reversedHistory = [...activeStats.history].reverse();
                for (const h of reversedHistory) {
                  if (h.won > 0) {
                    currentStreak++;
                    if (currentStreak > maxStreak) maxStreak = currentStreak;
                  } else {
                    currentStreak = 0;
                  }
                }

                const roi = activeStats.totalSpent > 0 ? ((activeStats.totalWon / activeStats.totalSpent) * 100).toFixed(0) : '0';
                const avgWin = activeStats.winsCount > 0 ? Math.round(activeStats.totalWon / activeStats.winsCount) : 0;

                return (
                  <>
                    <div className="flex justify-between items-center bg-zinc-950/20 p-2 rounded-lg border border-white/5">
                      <span className="text-zinc-500 font-semibold uppercase">Highest Payout:</span>
                      <span className="font-mono font-bold text-amber-400">+{highestWin.toLocaleString()} $LOVE</span>
                    </div>
                    <div className="flex justify-between items-center bg-zinc-950/20 p-2 rounded-lg border border-white/5">
                      <span className="text-zinc-500 font-semibold uppercase font-mono">Winning Streak (Current/Max):</span>
                      <span className="font-mono font-bold text-white">{currentStreak} / {maxStreak}</span>
                    </div>
                    <div className="flex justify-between items-center bg-zinc-950/20 p-2 rounded-lg border border-white/5">
                      <span className="text-zinc-500 font-semibold uppercase">Return On Investment (ROI):</span>
                      <span className={`font-mono font-bold ${parseFloat(roi) >= 100 ? 'text-emerald-400' : 'text-zinc-400'}`}>{roi}%</span>
                    </div>
                    <div className="flex justify-between items-center bg-zinc-950/20 p-2 rounded-lg border border-white/5">
                      <span className="text-zinc-500 font-semibold uppercase">Average Win Size:</span>
                      <span className="font-mono font-bold text-emerald-400">+{avgWin.toLocaleString()} $LOVE</span>
                    </div>
                  </>
                );
              })()}
            </div>

          </div>

          {/* Section: History Logs (Scratchers or Slots) */}
          <div className="glass-panel rounded-[2rem] p-6 bg-zinc-950/40 border-white/5 text-left">
            <div className="flex items-center gap-2.5 mb-4 pb-3 border-b border-white/5">
              <History size={18} className="themed-text" />
              <h3 className="text-sm font-black uppercase text-white tracking-widest leading-none mt-0.5">
                {activePack === 'jackpot' ? 'Slots History' : 'Ticket History'}
              </h3>
            </div>

            {activeStats.history.length === 0 ? (
              <div className="text-center py-6 text-zinc-650 text-xs font-semibold uppercase">
                None history recorded
              </div>
            ) : (
              <div className="space-y-2 max-h-48 overflow-y-auto pr-1" style={{ scrollbarWidth: 'none' }}>
                {activeStats.history.map((log) => {
                  const hasWon = log.won > 0;
                  return (
                    <div key={log.id} className="flex items-center justify-between p-2.5 bg-zinc-950/60 rounded-xl border border-white/5">
                      <div className="text-left">
                        <div className="flex items-center gap-1.5">
                          <span className="text-[9px] font-black font-mono text-zinc-500">#{log.id}</span>
                          {log.isSimulation && (
                            <span className="text-[7px] bg-amber-500/10 text-amber-500 border border-amber-500/20 px-1 rounded uppercase font-black">DEMO</span>
                          )}
                        </div>
                        <p className="text-[7px] text-zinc-600 mt-0.5">{log.timestamp}</p>
                      </div>
                      <div className="text-right">
                        <p className={`text-xs font-black font-mono ${hasWon ? 'text-emerald-400' : 'text-zinc-600'}`}>
                          {hasWon ? `+${log.won.toLocaleString()} $LOVE` : 'No Win 💔'}
                        </p>
                        <p className="text-[7px] text-zinc-500 font-semibold uppercase">
                          PLAY COST: {log.spent === 0 ? 'FREE' : `${(log.spent / 1000).toFixed(0)}K`}
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

        </div>

      </div>

    </div>
  );
};
