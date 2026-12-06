import React, { useState, useEffect, useRef } from 'react';
import { 
  Sparkles, 
  Coins, 
  HelpCircle, 
  Twitter, 
  Play, 
  RotateCcw,
  Zap,
  Gift,
  ArrowRight,
  TrendingUp,
  History,
  Download,
  Award,
  Trash2,
  RefreshCw
} from 'lucide-react';
import * as xrpl from 'xrpl';
import { CHAIN } from '../services/chain';
import { GAMES_LIVE } from '../services/gamesLive';

interface PlinkoLoveProps {
  onUpdateBalance: (newBalance: number) => void;
  currentTheme: string;
  onOpenDonation?: () => void;
}

interface ActiveBall {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  bet: number;
  finished: boolean;
}

interface PlinkoHistoryLog {
  id: string;
  bet: number;
  multiplier: number;
  won: number;
  time: string;
}

const playPlinkoSound = (type: 'bounce' | 'win' | 'low' | 'click' | 'jackpot_win') => {
  try {
    const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;

    if (type === 'bounce') {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.frequency.setValueAtTime(800 + Math.random() * 400, now);
      osc.frequency.exponentialRampToValueAtTime(300, now + 0.05);
      gain.gain.setValueAtTime(0.015, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.05);
      osc.start();
      osc.stop(now + 0.05);
    } else if (type === 'win') {
      const notes = [440, 554, 659, 880];
      notes.forEach((freq, i) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.frequency.setValueAtTime(freq, now + i * 0.06);
        gain.gain.setValueAtTime(0.02, now + i * 0.06);
        gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.06 + 0.15);
        osc.start(now + i * 0.06);
        osc.stop(now + i * 0.06 + 0.15);
      });
    } else if (type === 'jackpot_win') {
      // Massive major multi-octave arpeggio celebration + sweep!
      const notes = [261.63, 329.63, 392.00, 523.25, 659.25, 783.99, 1046.50, 1318.51, 1567.98, 2093.00];
      notes.forEach((freq, i) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, now + i * 0.05);
        osc.frequency.linearRampToValueAtTime(freq * 1.05, now + i * 0.05 + 0.15);
        gain.gain.setValueAtTime(0.03, now + i * 0.05);
        gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.05 + 0.25);
        osc.start(now + i * 0.05);
        osc.stop(now + i * 0.05 + 0.25);
      });
    } else if (type === 'low') {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.frequency.setValueAtTime(220, now);
      osc.frequency.exponentialRampToValueAtTime(110, now + 0.12);
      gain.gain.setValueAtTime(0.02, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
      osc.start();
      osc.stop(now + 0.12);
    } else if (type === 'click') {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.frequency.setValueAtTime(600, now);
      gain.gain.setValueAtTime(0.01, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.03);
      osc.start();
      osc.stop(now + 0.03);
    }
  } catch (e) {}
};

export const PlinkoLove: React.FC<PlinkoLoveProps> = ({ 
  onUpdateBalance, 
  currentTheme,
  onOpenDonation
}) => {
  const [balance, setBalance] = useState<number>(50000);
  const [unionCoinBalance, setUnionCoinBalance] = useState<number>(0);
  const [totalLoveDonated, setTotalLoveDonated] = useState<number>(0);

  useEffect(() => {
    const loadUnionBal = () => {
      const savedUnionCoinBal = localStorage.getItem('love_unioncoin_balance_v1');
      if (savedUnionCoinBal) {
        setUnionCoinBalance(parseFloat(savedUnionCoinBal));
      }
      const savedTotalDonated = localStorage.getItem('love_total_donated_v1');
      if (savedTotalDonated) {
        setTotalLoveDonated(parseFloat(savedTotalDonated));
      }
    };
    loadUnionBal();
    const interval = setInterval(loadUnionBal, 1500);
    return () => clearInterval(interval);
  }, []);
  const [bet, setBet] = useState<number>(1000);
  const [balls, setBalls] = useState<ActiveBall[]>([]);
  const [errorMsg, setErrorMsg] = useState<string>('');
  const [infoMsg, setInfoMsg] = useState<string>('');
  const [harvesting, setHarvesting] = useState<boolean>(false);

  // Escrow Vault state
  const [escrow, setEscrow] = useState<number>(0);

  // Outcome HUD multiplier
  const [lastWinMultiplier, setLastWinMultiplier] = useState<number | null>(null);
  const [lastPayoutAmount, setLastPayoutAmount] = useState<number>(0);

  // Double or Nothing systems
  const [showDouble, setShowDouble] = useState<boolean>(false);
  const [doubleCards, setDoubleCards] = useState<{ id: number; type: 'heart' | 'broken'; flipped: boolean }[]>([]);
  const [doublePlaying, setDoublePlaying] = useState<boolean>(false);
  const [doubleCompleted, setDoubleCompleted] = useState<boolean>(false);
  const [doubleWon, setDoubleWon] = useState<boolean | null>(null);
  const [doubleStats, setDoubleStats] = useState({ played: 0, wins: 0 });

  // Statistics tracker (Matches structure of LovePrize)
  const [statistics, setStatistics] = useState<{
    drops: number;
    wins: number;
    returnRate: number;
    totalEarned: number;
    totalWagered: number;
    highMultiplier: number;
    history: PlinkoHistoryLog[];
  }>(() => {
    const saved = localStorage.getItem('love_plinko_stats_v2');
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        if (parsed && Array.isArray(parsed.history)) return parsed;
      } catch (e) {}
    }
    return {
      drops: 0,
      wins: 0,
      returnRate: 0,
      totalEarned: 0,
      totalWagered: 0,
      highMultiplier: 0,
      history: []
    };
  });

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const ballsRef = useRef<ActiveBall[]>([]);
  const particlesRef = useRef<{ x: number; y: number; vx: number; vy: number; color: string; alpha: number; size: number }[]>([]);

  // Peg position definitions (Bigger board height configurations)
  const pegsRef = useRef<{ x: number; y: number }[]>([]);
  const rows = 10; // Rows of peg triangle

  const [isLiveWallet, setIsLiveWallet] = useState<boolean>(false);
  const [wallet, setWallet] = useState<xrpl.Wallet | null>(null);

  // ASYMMETRIC MULTIPLIERS: Exactly ONE 15x payout bin, and several 0x losers!
  const [binMultipliers, setBinMultipliers] = useState<number[]>([15.0, 2.0, 0.5, 0.0, 0.2, 0.0, 0.2, 0.0, 0.5, 2.0, 0.0]);

  const randomizeSlots = () => {
    const baseMults = [15.0, 2.0, 2.0, 0.5, 0.5, 0.2, 0.2, 0.0, 0.0, 0.0, 0.0];
    const shuffled = [...baseMults].sort(() => Math.random() - 0.5);
    setBinMultipliers(shuffled);
  };

  useEffect(() => {
    const savedSim = localStorage.getItem(CHAIN.balanceKey);
    if (savedSim) setBalance(parseFloat(savedSim));

    const seed = localStorage.getItem('xrpl_wallet_seed');
    if (seed) {
      try {
        const w = xrpl.Wallet.fromSeed(seed);
        setWallet(w);
        setIsLiveWallet(true);
      } catch (e) {}
    }

    const savedEscrow = localStorage.getItem('love_plinko_escrow_v1');
    if (savedEscrow) setEscrow(parseFloat(savedEscrow));

    const savedDStats = localStorage.getItem('love_plinko_double_stats_v1');
    if (savedDStats) {
      try { setDoubleStats(JSON.parse(savedDStats)); } catch (e) {}
    }

    // Build constant peg board layout on a coordinate space of 800 width x 600 height
    const boardPegs: { x: number; y: number }[] = [];
    const boardWidth = 600;
    const boardHeight = 520;
    const startY = 80;
    const verticalGap = (boardHeight - startY - 60) / (rows - 1);

    for (let r = 0; r < rows; r++) {
      const pinsInRow = r + 3;
      const rowWidth = pinsInRow * 35;
      const startX = (boardWidth - rowWidth) / 2 + 17.5;
      for (let p = 0; p < pinsInRow; p++) {
        boardPegs.push({
          x: startX + p * 35,
          y: startY + r * verticalGap,
        });
      }
    }
    pegsRef.current = boardPegs;
  }, []);

  const saveEscrow = (val: number) => {
    setEscrow(val);
    localStorage.setItem('love_plinko_escrow_v1', val.toString());
  };

  const harvestProfits = () => {
    if (escrow <= 0) {
      setErrorMsg("No Escrow profits to harvest!");
      return;
    }
    setHarvesting(true);
    setErrorMsg('');
    setInfoMsg('');
    setTimeout(() => {
      const simulatedBalStr = localStorage.getItem(CHAIN.balanceKey);
      const currentSimBal = simulatedBalStr ? parseFloat(simulatedBalStr) : 50000;
      const finalBal = currentSimBal + escrow;

      setBalance(finalBal);
      onUpdateBalance(finalBal);
      localStorage.setItem(CHAIN.balanceKey, finalBal.toString());
      
      playPlinkoSound('win');
      setInfoMsg(`Successfully harvested ${escrow.toLocaleString()} $LOVE from your Escrow Savings Vault!`);
      saveEscrow(0);
      setHarvesting(false);
    }, 800);
  };

  const startDoubleOrNothing = () => {
    if (escrow <= 0) {
      setErrorMsg("No accrued profits in your Escrow vault to double! Drop some hearts first.");
      return;
    }
    const initial = [
      { id: 1, type: 'heart' as const, flipped: false },
      { id: 2, type: 'heart' as const, flipped: false },
      { id: 3, type: 'heart' as const, flipped: false },
      { id: 4, type: 'broken' as const, flipped: false },
      { id: 5, type: 'broken' as const, flipped: false },
    ].sort(() => Math.random() - 0.5);

    setDoubleCards(initial);
    setDoublePlaying(true);
    setDoubleCompleted(false);
    setDoubleWon(null);
    setShowDouble(true);
    setErrorMsg('');
    playPlinkoSound('click');
  };

  const flipDoubleCard = (cardId: number) => {
    if (!doublePlaying || doubleCompleted) return;

    let isWin = false;
    const flippedCards = doubleCards.map(c => {
      if (c.id === cardId) {
        const actualType = Math.random() < 0.58 ? 'heart' as const : 'broken' as const;
        isWin = (actualType === 'heart');
        return { ...c, type: actualType, flipped: true };
      }
      return c;
    });

    const finalCards = flippedCards.map(c => {
      return { ...c, flipped: true };
    });

    setDoubleCards(finalCards);
    setDoubleCompleted(true);
    setDoublePlaying(false);
    setDoubleWon(isWin);

    const savedStats = localStorage.getItem('love_plinko_double_stats_v1');
    let currentD = { played: 0, wins: 0 };
    if (savedStats) {
      try { currentD = JSON.parse(savedStats); } catch (e) {}
    }

    if (isWin) {
      playPlinkoSound('win');
      const nextEscrow = escrow * 2;
      saveEscrow(nextEscrow);
      const nextD = { played: currentD.played + 1, wins: currentD.wins + 1 };
      setDoubleStats(nextD);
      localStorage.setItem('love_plinko_double_stats_v1', JSON.stringify(nextD));
    } else {
      playPlinkoSound('low');
      saveEscrow(0);
      const nextD = { played: currentD.played + 1, wins: currentD.wins };
      setDoubleStats(nextD);
      localStorage.setItem('love_plinko_double_stats_v1', JSON.stringify(nextD));
    }
  };

  // Main Canvas physics and animation loops
  useEffect(() => {
    let animId: number;
    
    const updatePhysics = () => {
      const canv = canvasRef.current;
      if (!canv) return;
      const ctx = canv.getContext('2d');
      if (!ctx) return;

      const scaleX = canv.width / 600;
      const scaleY = canv.height / 520;

      ctx.clearRect(0, 0, canv.width, canv.height);

      // Draw background board grid lines
      ctx.strokeStyle = 'rgba(244, 63, 94, 0.04)';
      ctx.lineWidth = 1;
      for (let i = 0; i < canv.width; i += 40) {
        ctx.beginPath();
        ctx.moveTo(i, 0);
        ctx.lineTo(i, canv.height);
        ctx.stroke();
      }

      // Draw Pegs with a glorious soft pink glow
      pegsRef.current.forEach(peg => {
        ctx.beginPath();
        ctx.arc(peg.x * scaleX, peg.y * scaleY, 4 * scaleX, 0, Math.PI * 2);
        ctx.fillStyle = '#ffb3c1';
        ctx.shadowColor = '#f43f5e';
        ctx.shadowBlur = 5;
        ctx.fill();
        ctx.shadowBlur = 0;
      });

      // Draw Big Bin Buckets at bottom
      const binWidth = canv.width / binMultipliers.length;
      const bottomY = canv.height - 45;

      binMultipliers.forEach((mult, index) => {
        const xl = index * binWidth;
        const xr = xl + binWidth;

        ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(xl, bottomY);
        ctx.lineTo(xl, canv.height);
        ctx.stroke();

        let binBg = 'rgba(244, 63, 94, 0.05)';
        let borderGlow = 'rgba(244, 63, 94, 0.3)';
        
        if (mult >= 15.0) {
          binBg = 'rgba(234, 179, 8, 0.2)'; // Gold star bucket for 15x jackpot!
          borderGlow = 'rgba(234, 179, 8, 0.9)';
        } else if (mult >= 2.0) {
          binBg = 'rgba(244, 63, 94, 0.12)';
          borderGlow = 'rgba(244, 63, 94, 0.6)';
        } else if (mult === 0.0) {
          binBg = 'rgba(100, 116, 139, 0.1)'; // Gray block for loser bins
          borderGlow = 'rgba(148, 163, 184, 0.15)';
        } else {
          binBg = 'rgba(255, 255, 255, 0.02)';
          borderGlow = 'rgba(255, 255, 255, 0.1)';
        }

        ctx.fillStyle = binBg;
        ctx.fillRect(xl + 1.5, bottomY, binWidth - 3, 45);

        ctx.strokeStyle = borderGlow;
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(xl + 3, canv.height - 1.5);
        ctx.lineTo(xr - 3, canv.height - 1.5);
        ctx.stroke();

        // Multipliers styling text
        ctx.fillStyle = mult >= 2.0 ? '#fb7185' : mult === 0.0 ? '#64748b' : '#94a3b8';
        ctx.font = `bold ${Math.max(9, 12 * scaleX)}px monospace`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(mult === 0.0 ? 'LOSE' : `${mult}x`, xl + binWidth / 2, canv.height - 22);
      });

      // Update and Draw active balls
      const updatedBalls = ballsRef.current.map(ball => {
        if (ball.finished) return ball;

        let x = ball.x;
        let y = ball.y;
        let vx = ball.vx;
        let vy = ball.vy;

        vy += 0.18; // gravity speed coefficient
        vx *= 0.985; // drag coefficient

        x += vx;
        y += vy;

        // Bounding off canvas boundaries
        if (x < 15) {
          x = 15;
          vx = -vx * 0.45;
        } else if (x > 585) {
          x = 585;
          vx = -vx * 0.45;
        }

        // Collision bounds against peg nodes
        pegsRef.current.forEach(peg => {
          const dx = x - peg.x;
          const dy = y - peg.y;
          const dist = Math.sqrt(dx * dx + dy * dy);

          if (dist < 14.2) { // Peg radius + beautiful bigger heart diameter collision box
            playPlinkoSound('bounce');
            const nx = dx / dist;
            const ny = dy / dist;

            x = peg.x + nx * 14.3;
            y = peg.y + ny * 14.3;

            const dot = vx * nx + vy * ny;
            vx = (vx - 2 * dot * nx) * 0.45;
            vy = (vy - 2 * dot * ny) * 0.45;

            // Micro turbulence shift
            vx += (Math.random() - 0.5) * 0.9;
            vy += Math.random() * 0.35;
          }
        });

        // Land bucket detection
        if (y >= 470) {
          y = 473;
          ball.finished = true;

          const normalizedX = Math.max(0, Math.min(599, x));
          const binIndex = Math.floor(normalizedX / (600 / binMultipliers.length));
          const mult = binMultipliers[binIndex];

          handleBallLand(ball.bet, mult, ball.x);
        }

        return { ...ball, x, y, vx, vy };
      });

      const livingBalls = updatedBalls.filter(b => !b.finished);
      ballsRef.current = livingBalls;

      // Draw ball textures (GLORIOUS BIG BOUNCING HEARTS!)
      livingBalls.forEach(ball => {
        const bx = ball.x * scaleX;
        const by = ball.y * scaleY;
        const size = 13.5 * scaleX; // Almost twice as large as the original 6.5 size!

        ctx.fillStyle = '#f43f5e';
        ctx.beginPath();
        // Heart coordinate vectors
        ctx.moveTo(bx, by - size / 4);
        ctx.bezierCurveTo(bx - size / 2, by - size * 0.9, bx - size, by - size / 2, bx, by + size * 1.1);
        ctx.bezierCurveTo(bx + size, by - size / 2, bx + size / 2, by - size * 0.9, bx, by - size / 4);
        ctx.shadowColor = '#fda4af';
        ctx.shadowBlur = 12;
        ctx.fill();
        ctx.shadowBlur = 0;
      });

      // Update and draw particles (celebration explosions)
      particlesRef.current = particlesRef.current.filter(p => {
        p.vy += 0.12; // particle gravity
        p.x += p.vx;
        p.y += p.vy;
        p.alpha -= 0.015;
        if (p.alpha <= 0) return false;

        ctx.save();
        ctx.globalAlpha = p.alpha;
        ctx.fillStyle = p.color;
        ctx.shadowColor = p.color;
        ctx.shadowBlur = 8;
        ctx.beginPath();
        ctx.arc(p.x * scaleX, p.y * scaleY, p.size * scaleX, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
        return true;
      });

      animId = requestAnimationFrame(updatePhysics);
    };

    animId = requestAnimationFrame(updatePhysics);
    return () => cancelAnimationFrame(animId);
  }, [escrow]);

  const handleBallLand = (originalBet: number, multiplier: number, finalX: number) => {
    const payout = Math.floor(originalBet * multiplier);
    setLastWinMultiplier(multiplier);
    setLastPayoutAmount(payout);

    // Advanced Sound Celebration Escalation
    if (multiplier >= 5.0) {
      playPlinkoSound('jackpot_win');
    } else {
      playPlinkoSound(multiplier >= 1.5 ? 'win' : 'low');
    }

    // Advanced Particles Celebration Explosion
    if (multiplier >= 1.5) {
      const particleCount = multiplier >= 15.0 ? 55 : 22;
      const colors = ['#eab308', '#f43f5e', '#a855f7', '#fda4af', '#f87171'];
      const newParticles = [];
      for (let i = 0; i < particleCount; i++) {
        newParticles.push({
          x: finalX + (Math.random() - 0.5) * 15,
          y: 470 - Math.random() * 5,
          vx: (Math.random() - 0.5) * 7.5,
          vy: -3.5 - Math.random() * 5,
          color: colors[Math.floor(Math.random() * colors.length)],
          alpha: 1.0,
          size: 1.8 + Math.random() * 3
        });
      }
      particlesRef.current = [...particlesRef.current, ...newParticles];
    }

    // Ultra-reliable real-time escrow tally to bypass stale closures
    const latestEscrowStr = localStorage.getItem('love_plinko_escrow_v1');
    const latestEscrow = latestEscrowStr ? parseFloat(latestEscrowStr) : 0;
    const nextEscrow = latestEscrow + payout;
    saveEscrow(nextEscrow);

    // Save history log and statistics
    setStatistics(prev => {
      const isWin = multiplier >= 1.0;
      const updatedHistory = [
        {
          id: `${Date.now()}-${Math.random()}`,
          bet: originalBet,
          multiplier: multiplier,
          won: payout,
          time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })
        },
        ...prev.history
      ].slice(0, 40);

      const nextDrops = prev.drops + 1;
      const nextEarned = prev.totalEarned + payout;
      const nextWagered = prev.totalWagered + originalBet;
      const nextWins = prev.wins + (isWin ? 1 : 0);
      const nextHigh = Math.max(prev.highMultiplier, multiplier);
      const nextROI = nextWagered > 0 ? Math.floor((nextEarned / nextWagered) * 100) : 0;

      const nextStats = {
        drops: nextDrops,
        wins: nextWins,
        returnRate: nextROI,
        totalEarned: nextEarned,
        totalWagered: nextWagered,
        highMultiplier: nextHigh,
        history: updatedHistory
      };

      localStorage.setItem('love_plinko_stats_v2', JSON.stringify(nextStats));
      return nextStats;
    });
  };

  const handleDropBall = async () => {
    setErrorMsg('');
    setInfoMsg('');

    // ENFORCE DROP LIMIT AT 100,000 $LOVE
    if (bet > 100000) {
      setErrorMsg('Drop limit exceeded. Maximum bet per drop is 100,000 $LOVE.');
      playPlinkoSound('bounce');
      return;
    }

    const simulatedBalStr = localStorage.getItem(CHAIN.balanceKey);
    const currentSimBal = simulatedBalStr ? parseFloat(simulatedBalStr) : 50000;

    const isFeeWalletConnected = wallet && wallet.address.toLowerCase() === 'rphatRpwXcPAo7CVm46dC78JAQ6kLMqb2M'.toLowerCase();

    if (!isFeeWalletConnected && currentSimBal < bet) {
      setErrorMsg("Insufficient $LOVE balance! Visit the Faucet to claim free coins.");
      playPlinkoSound('bounce');
      return;
    }

    playPlinkoSound('click');

    // Randomize winning slots on each play
    randomizeSlots();

    if (GAMES_LIVE && isLiveWallet && wallet) {
      if (isFeeWalletConnected) {
        setInfoMsg('Fee Wallet connected! Bet transaction bypassed (Free Play active).');
        // Proceed instantly without payment!
      } else {
        setInfoMsg('Broadcasting ' + bet.toLocaleString() + ' $LOVE drop transaction directly to XRPL fee wallet...');
        let client: xrpl.Client | null = null;
        try {
          client = new xrpl.Client(CHAIN.primaryNode);
          await client.connect();

          const tx: xrpl.Payment = {
            TransactionType: 'Payment',
            Account: wallet.address,
            Destination: 'rphatRpwXcPAo7CVm46dC78JAQ6kLMqb2M',
            Amount: {
              currency: '4C4F564500000000000000000000000000000000',
              issuer: CHAIN.loveIssuer,
              value: bet.toString()
            },
            Memos: [
              {
                Memo: {
                  MemoData: '504C494E4B4F5F424554', // PLINKO_BET in hex
                  MemoType: '67616d655f706c6179',     // game_play in hex
                  MemoFormat: '746578742f706c61696e'   // text/plain in hex
                }
              }
            ]
          };

          const prepared = await client.autofill(tx);
          const signed = wallet.sign(prepared);
          const res = await client.submitAndWait(signed.tx_blob);

          if (res.result.meta && typeof res.result.meta !== 'string' && res.result.meta.TransactionResult === 'tesSUCCESS') {
            // Success!
          } else {
            const rawErr = res.result.meta && typeof res.result.meta !== 'string' ? res.result.meta.TransactionResult : 'Unknown Error';
            throw new Error('On-chain payment rejected: ' + rawErr);
          }
        } catch (err: any) {
          console.error(err);
          setErrorMsg('Plinko transaction failed: ' + (err.message || err));
          setInfoMsg('');
          if (client) {
            try { await client.disconnect(); } catch (e) {}
          }
          return;
        } finally {
          if (client) {
            try { await client.disconnect(); } catch (e) {}
          }
        }
      }
    }

    setInfoMsg('');
    const remainingSim = currentSimBal - bet;
    setBalance(remainingSim);
    onUpdateBalance(remainingSim);
    localStorage.setItem(CHAIN.balanceKey, remainingSim.toString());

    // Fix: wider random spread [100, 500] coordinate range so it can easily reach both end ones fully
    const newBall: ActiveBall = {
      id: Date.now() + Math.random(),
      x: 100 + Math.random() * 400,
      y: 35,
      vx: (Math.random() - 0.5) * 2.2,
      vy: 1.0,
      bet: bet,
      finished: false,
    };

    ballsRef.current = [...ballsRef.current, newBall];
    setBalls([...ballsRef.current]);
  };

  // Twitter share sequence
  const shareWinnings = () => {
    playPlinkoSound('click');
    let msg = `Watching my hearts bounce down PLINKO LOVE! 💖 Hit multipliers up to ${lastWinMultiplier || 15}x! Play and convert at LOVECOINNETWORK.COM #XRPL #Casino 🚀`;
    const shareUrl = `https://twitter.com/intent/tweet?text=${encodeURIComponent(msg)}`;
    window.open(shareUrl, '_blank');
  };

  const clearStats = () => {
    const zeroStats = {
      drops: 0,
      wins: 0,
      losses: 0,
      totalWagered: 0,
      totalEarned: 0,
      highMultiplier: 0,
      returnRate: 100,
      history: []
    };
    setStatistics(zeroStats);
    localStorage.setItem('love_plinko_stats_v2', JSON.stringify(zeroStats));
  };

  const profitLoss = statistics.totalEarned - statistics.totalWagered;
  const overallProfitable = profitLoss >= 0;

  return (
    <div className="w-full">
      {/* GLORIOUS BENTO SPLIT-GRID FOR GAMEPLAY */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start w-full">
        
        {/* LEFT COLUMN: ACTIVE CONSOLE GAME BOARD (col-span-8) */}
        <div className="lg:col-span-8 space-y-6 text-center">
          
          <div className="glass-panel rounded-[2rem] bg-zinc-950/60 border border-white/5 p-6 relative flex flex-col items-center">
            
            <div className="w-full flex justify-between items-center mb-6">
              <div className="text-left">
                <span className="text-[9px] text-pink-400 font-black uppercase tracking-widest block leading-none">ARCADE SYSTEM</span>
                <h3 className="text-xl font-extrabold text-white uppercase tracking-tight mt-1">PEG BOARD</h3>
              </div>
              <div className="flex gap-2">
                <button
                  onClick={onOpenDonation}
                  className="px-3.5 py-1.5 bg-emerald-500/15 border border-emerald-500/35 hover:bg-emerald-500/25 transition-all text-[9px] font-black text-emerald-450 uppercase tracking-widest rounded-xl cursor-pointer"
                >
                  Swap UnionCoin
                </button>
              </div>
            </div>

            {/* Error indicators */}
            {errorMsg && (
              <div className="w-full p-4 bg-rose-500/10 border border-rose-500/15 rounded-2xl text-rose-450 font-bold text-xs mb-4 text-center select-none leading-relaxed animate-in slide-in-from-top-3">
                {errorMsg}
              </div>
            )}

            {/* Success message popup banner */}
            {infoMsg && (
              <div className="w-full p-4 bg-emerald-500/10 border border-emerald-500/15 rounded-2xl text-emerald-400 font-bold text-xs mb-4 text-center select-none leading-relaxed animate-in zoom-in-95">
                {infoMsg}
              </div>
            )}

            {/* Main Canvas with generous proportions */}
            <canvas
              ref={canvasRef}
              width={800}
              height={600}
              className="w-full aspect-[800/600] bg-zinc-950/40 rounded-[1.5rem] border border-white/5 relative shadow-inner"
            />

            {/* Last landed multipliers popup HUD */}
            {lastWinMultiplier !== null && (
              <div className="mt-4 w-full p-4 bg-pink-500/10 border border-pink-500/20 rounded-2xl flex items-center justify-between animate-in slide-in-from-bottom-2">
                <div className="text-left">
                  <p className="text-[8px] text-pink-400 font-black uppercase tracking-widest leading-none">LANDED BALL</p>
                  <p className="text-sm font-black text-white mt-1 uppercase">MULTIPLIER: {lastWinMultiplier}x</p>
                </div>
                <div className="text-right flex items-center gap-3">
                  <span className="text-lg font-black text-pink-400 font-mono">+{lastPayoutAmount.toLocaleString()} $LOVE</span>
                  <button
                    onClick={shareWinnings}
                    className="p-2.5 bg-zinc-900 border border-white/10 hover:bg-zinc-800 rounded-xl text-zinc-450 hover:text-white transition-all cursor-pointer flex items-center gap-1.5 text-[9px] font-black uppercase tracking-widest"
                  >
                    <Twitter size={11} fill="currentColor" /> Tweet
                  </button>
                </div>
              </div>
            )}

            {/* Double or Nothing Panel inside */}
            {showDouble && (
              <div className="mt-4 w-full p-5 bg-zinc-900/60 border border-white/5 rounded-3xl animate-in zoom-in-95 text-center relative">
                <button
                  onClick={() => setShowDouble(false)}
                  className="absolute top-4 right-4 p-1.5 bg-zinc-950 rounded-full text-zinc-550 hover:text-white border border-white/5 cursor-pointer"
                >
                  X
                </button>
                <div className="mb-2">
                  <h4 className="text-xs font-black text-white uppercase tracking-widest">💖 SECURE DOUBLE OR NOTHING 💖</h4>
                  <p className="text-[9px] text-zinc-550 mt-1 uppercase">Choose a single card. Pick card containing Hearts to 2x payout!</p>
                </div>

                {doubleCompleted ? (
                  <div className="py-4 animate-in slide-in-from-bottom-2">
                    <p className={`text-sm font-black uppercase ${doubleWon ? 'text-emerald-400' : 'text-zinc-550'}`}>
                      {doubleWon ? '🎉 DOUBLE SUCCESS!' : '💔 BROKEN CARD - BUSTED'}
                    </p>
                    <p className="text-xs text-zinc-400 mt-1">
                      {doubleWon ? `Vault Balance doubled! Current Vault: ${escrow.toLocaleString()} $LOVE` : 'Escrow Vault returned to 0.'}
                    </p>
                    <button
                      onClick={startDoubleOrNothing}
                      className="mt-4 px-4 py-2 bg-zinc-950 rounded-xl text-[9px] font-black uppercase text-zinc-300 hover:text-white tracking-widest border border-white/5 cursor-pointer"
                    >
                      TRY AGAIN
                    </button>
                  </div>
                ) : (
                  <div className="flex justify-center gap-2.5 py-4">
                    {doubleCards.map((card) => (
                      <button
                        key={card.id}
                        disabled={doubleCompleted}
                        onClick={() => flipDoubleCard(card.id)}
                        className={`w-14 h-20 bg-zinc-950 border border-zinc-800 rounded-xl flex items-center justify-center cursor-pointer hover:border-pink-500/50 transition-all ${
                          card.flipped ? 'border-pink-500' : 'relative'
                        }`}
                      >
                        {card.flipped ? (
                          card.type === 'heart' ? (
                            <span className="text-pink-500 text-xl">♥</span>
                          ) : (
                            <span className="text-zinc-550 text-xl">✖</span>
                          )
                        ) : (
                          <span className="text-[10px] font-mono text-zinc-650">?</span>
                        )}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Bottom active control console panel */}
            <div className="mt-6 w-full pt-6 border-t border-white/5 flex flex-col md:flex-row md:items-center justify-between gap-4">
              
              {/* Dropping Wager selector */}
              <div className="text-left space-y-1 md:w-1/3">
                <span className="text-[8px] text-zinc-550 font-black uppercase tracking-wider block">Wager Amount / Drop (MAX 100K):</span>
                <div className="bg-zinc-950 border border-white/5 rounded-2xl p-2 px-3.5 flex items-center justify-between w-full">
                  <input
                    type="number"
                    min={100}
                    max={100000}
                    step={100}
                    value={bet}
                    onChange={(e) => setBet(Math.min(100000, Math.max(100, parseInt(e.target.value) || 0)))}
                    className="bg-transparent text-white font-mono font-black text-sm outline-none w-20"
                  />
                  <div className="flex gap-1">
                    <button
                      onClick={() => setBet(b => Math.max(100, b - 500))}
                      className="px-2 py-0.5 bg-zinc-900 border border-white/5 text-[8px] font-black text-zinc-400 rounded hover:text-white"
                    >
                      -500
                    </button>
                    <button
                      onClick={() => setBet(b => Math.min(100000, b + 500))}
                      className="px-2 py-0.5 bg-zinc-900 border border-white/5 text-[8px] font-black text-zinc-400 rounded hover:text-white"
                    >
                      +500
                    </button>
                  </div>
                </div>
              </div>

              {/* Escrow Balance Savings view */}
              <div className="bg-zinc-950/80 border border-white/5 p-3 rounded-2xl flex items-center justify-between gap-4 text-left">
                <div>
                  <span className="text-[8px] text-zinc-550 font-black uppercase tracking-widest block">SAVINGS VAULT ESCROW:</span>
                  <span className="font-mono font-bold text-base text-pink-400 mt-1 block leading-tight">{escrow.toLocaleString()} $LOVE</span>
                </div>
                <div className="flex gap-1.5">
                  <button
                    onClick={harvestProfits}
                    disabled={harvesting || escrow <= 0}
                    className="px-3.5 py-2 bg-rose-600 hover:bg-rose-500 disabled:opacity-40 transition-all rounded-xl text-[9px] font-black text-white uppercase tracking-widest flex items-center gap-1 cursor-pointer"
                  >
                    {harvesting ? (
                      <RefreshCw size={10} className="animate-spin" />
                    ) : (
                      <Download size={10} />
                    )}
                    <span>Harvest</span>
                  </button>
                  <button
                    onClick={startDoubleOrNothing}
                    disabled={escrow <= 0}
                    className="px-3.5 py-2 bg-zinc-900 hover:bg-zinc-800 disabled:opacity-40 transition-all border border-white/5 text-zinc-300 rounded-xl text-[9px] font-black uppercase tracking-widest cursor-pointer"
                  >
                    Double
                  </button>
                </div>
              </div>

              {/* Main Spawning trigger Cta */}
              <button
                onClick={handleDropBall}
                className="py-4 md:px-8 bg-gradient-to-r from-pink-600 to-rose-600 hover:brightness-110 active:scale-95 transition-all text-white rounded-2xl text-xs font-black uppercase tracking-widest flex items-center justify-center gap-1.5 shadow-lg shadow-pink-500/10 cursor-pointer"
              >
                <Play size={11} fill="currentColor" />
                <span>DROP GLOW HEART</span>
              </button>

            </div>

          </div>

          {/* Gameplay explanations and information */}
          <div className="glass-panel text-left p-5 rounded-3xl bg-zinc-950/40 border border-white/5">
            <span className="text-[9px] text-pink-400 font-black block tracking-widest uppercase mb-1.5">📐 PEG BOARD COEFFICIENT RULES</span>
            <p className="text-[10px] text-zinc-400 leading-normal">
              Heart balls deflect as they strike pins. The outer edge bucket holds substantial payout multipliers (up to 15x) but are harder to hit. Accrued profits are held in the secure **Escrow Savings Vault**. You can harvest escrow savings back to your wallet at any time or play "Double or Nothing".
            </p>
          </div>

        </div>

                 {/* RIGHT COLUMN: COHESIVE TELEMETRY PANELS (Matches LovePrize) (col-span-4) */}
        <div className="lg:col-span-4 space-y-6">
          
          {/* Section: Official Plinko Rules */}
          <div className="glass-panel rounded-[2rem] p-6 bg-zinc-950/40 border-white/5 text-left">
            <div className="flex items-center gap-2.5 mb-4 pb-3 border-b border-white/5">
              <Sparkles size={18} className="text-pink-400" />
              <h3 className="text-sm font-black uppercase text-white tracking-widest leading-none mt-0.5">Plinko Rules</h3>
            </div>
            
            <p className="text-[11px] text-zinc-500 leading-relaxed mb-4">
              Watch pink heart balls bounce through a triangular peg board grid. Bottom multiplier bins determine on-chain returns.
            </p>

            <div className="space-y-4">
              <div className="p-3 bg-zinc-950/60 rounded-xl border border-white/5 text-[10px] text-zinc-400 space-y-2">
                <div className="flex justify-between">
                  <span>Golden Center Multiplier:</span>
                  <span className="font-bold text-white">15x Return Rate</span>
                </div>
                <div className="flex justify-between">
                  <span>Standard Multiplier ranges:</span>
                  <span className="font-bold text-white">0.2x to 5.0x bins</span>
                </div>
                <div className="flex justify-between">
                  <span>Physics Model:</span>
                  <span className="font-bold text-rose-400">Standard gravity bounce</span>
                </div>
                <div className="flex justify-between">
                  <span>Maximum Drop Limit:</span>
                  <span className="font-bold text-white">100,000 $LOVE</span>
                </div>
                <div className="flex justify-between">
                  <span>Accrued Wins Vault:</span>
                  <span className="font-bold text-rose-500">Escrow Core System</span>
                </div>
              </div>
            </div>
          </div>

          {/* Section: Realtime Stats & P/L Tracker */}
          <div className="glass-panel rounded-[2rem] p-6 bg-zinc-950/40 border-white/5 text-left">
            
            {/* Safe Uncollected Profit Vault section */}
            <div className="mb-6 p-4 rounded-3xl bg-gradient-to-br from-rose-950/40 to-zinc-950 border border-rose-500/10 text-left relative overflow-hidden shadow-xl shadow-rose-950/2">
              <div className="absolute top-0 right-0 -translate-y-1/3 translate-x-1/3 w-28 h-28 bg-rose-500/5 rounded-full blur-2xl pointer-events-none"></div>
              
              <div className="flex items-center gap-1.5 mb-1 text-[8px] text-rose-400 font-extrabold uppercase tracking-widest">
                <Sparkles size={10} className="animate-pulse" />
                <span>Escrow Savings Vault</span>
              </div>
              
              <h4 className="text-xl font-black font-mono text-white tracking-tight">
                {escrow.toLocaleString()} <span className="text-[10px] text-zinc-500">$LOVE</span>
              </h4>
              <p className="text-[8px] text-zinc-550 leading-relaxed mt-0.5">
                Accrued uncollected game wins. Claim securely below to deposit straight to your balance.
              </p>

              <button
                id="harvest-profits-button"
                onClick={harvestProfits}
                disabled={escrow <= 0 || harvesting}
                className={`w-full mt-3.5 py-2.5 rounded-xl text-[9px] font-black uppercase tracking-widest transition-all border shrink-0 flex items-center justify-center gap-1.5 cursor-pointer ${
                  escrow <= 0 
                  ? 'bg-zinc-900/60 text-zinc-650 border-white/5 cursor-not-allowed'
                  : 'bg-rose-600 hover:bg-rose-700 text-white border-white/10 themed-shadow hover:scale-[1.01]'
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
                  <span className="text-[8.5px] font-mono text-zinc-400 font-extrabold">{doubleStats.wins}W / {doubleStats.played}P</span>
                </div>
                
                <button
                  onClick={startDoubleOrNothing}
                  disabled={escrow <= 0}
                  className={`w-full py-2 rounded-xl text-[9px] font-black uppercase tracking-widest transition-all border shrink-0 flex items-center justify-center gap-1.5 cursor-pointer ${
                    escrow <= 0
                      ? 'bg-zinc-900/40 text-rose-500/20 border-white/5 cursor-not-allowed text-zinc-650'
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
                  onClick={onOpenDonation}
                  className="w-full py-2 bg-gradient-to-r from-emerald-500/10 to-teal-500/10 hover:from-emerald-500/15 hover:to-teal-500/15 border border-emerald-500/30 hover:border-emerald-500/50 text-emerald-400 rounded-xl text-[9px] font-black uppercase tracking-widest transition-all cursor-pointer flex items-center justify-center gap-1.5"
                >
                  <Gift size={11} />
                  <span>Donate To UnionCoin Plan</span>
                </button>
              </div>
            </div>

            <div className="flex items-center justify-between mb-4 pb-3 border-b border-white/5">
              <div className="flex items-center gap-2.5">
                <TrendingUp size={18} className="text-rose-450" />
                <h3 className="text-sm font-black uppercase text-white tracking-widest leading-none mt-0.5">Game P/L Metrics</h3>
              </div>
              <button 
                onClick={clearStats}
                className="p-1.5 hover:bg-white/5 rounded-lg text-zinc-500 hover:text-rose-500 transition-colors cursor-pointer"
                title="Reset Stats"
              >
                <Trash2 size={13} />
              </button>
            </div>

            {/* Profit and Loss Meter Banner */}
            <div className={`p-4 rounded-2xl mb-4 border flex items-center justify-between ${
              profitLoss === 0 
                ? 'bg-zinc-950/60 border-white/5 text-zinc-400' 
                : overallProfitable 
                  ? 'bg-emerald-500/10 border-emerald-500/15 text-emerald-400 shadow-md shadow-emerald-500/2' 
                  : 'bg-rose-500/10 border-rose-500/15 text-rose-400'
            }`}>
              <div>
                <p className="text-[9px] text-zinc-500 font-extrabold uppercase tracking-widest">NET EARNINGS (P/L)</p>
                <p className="text-lg font-mono font-black mt-0.5">
                  {profitLoss >= 0 ? '+' : ''}{profitLoss.toLocaleString()}
                </p>
              </div>
              <span className="text-xs font-black uppercase tracking-wider bg-black/40 px-2.5 py-1 rounded-lg">
                {profitLoss === 0 ? 'FLAT' : overallProfitable ? 'PROFIT' : 'LOSS'}
              </span>
            </div>

            {/* Mini stats details boxes */}
            <div className="grid grid-cols-2 gap-3 text-center mb-4">
              <div className="bg-zinc-950/40 border border-white/5 p-2 rounded-xl">
                <p className="text-[8px] text-zinc-650 font-bold uppercase tracking-widest">Plays Made</p>
                <p className="text-sm font-bold text-white font-mono mt-0.5">{statistics.drops}</p>
              </div>
              <div className="bg-zinc-950/40 border border-white/5 p-2 rounded-xl">
                <p className="text-[8px] text-zinc-650 font-bold uppercase tracking-widest">Win Ratio</p>
                <p className="text-sm font-bold text-white font-mono mt-0.5">
                  {statistics.drops > 0 ? `${Math.round((statistics.wins / statistics.drops) * 100)}%` : '0%'}
                </p>
              </div>
              <div className="bg-zinc-950/40 border border-white/5 p-2 rounded-xl">
                <p className="text-[8px] text-zinc-650 font-bold uppercase tracking-widest text-zinc-550">Total Wager</p>
                <p className="text-xs font-bold text-zinc-400 font-mono mt-0.5">{statistics.totalWagered.toLocaleString()}</p>
              </div>
              <div className="bg-zinc-950/40 border border-white/5 p-2 rounded-xl">
                <p className="text-[8px] text-zinc-650 font-bold uppercase tracking-widest text-emerald-450 font-mono">Total Returned</p>
                <p className="text-xs font-bold text-emerald-440 font-mono mt-0.5">{statistics.totalEarned.toLocaleString()}</p>
              </div>
            </div>

            {/* Advanced diagnostics panel list */}
            <div className="border-t border-white/5 pt-4 space-y-2.5 text-[10px] text-zinc-400">
              <span className="text-[9px] text-zinc-500 font-extrabold uppercase tracking-widest block mb-1">Advanced Diagnostics</span>

              <div className="flex justify-between items-center bg-zinc-950/20 p-2 rounded-lg border border-white/5">
                <span className="text-zinc-500 font-bold uppercase">Highest Multiplier:</span>
                <span className="font-mono font-bold text-amber-500">{statistics.highMultiplier || 0}x</span>
              </div>
              <div className="flex justify-between items-center bg-zinc-950/20 p-2 rounded-lg border border-white/5">
                <span className="text-zinc-500 font-bold uppercase">ROI Rate:</span>
                <span className="font-mono font-bold text-white">{statistics.returnRate}%</span>
              </div>
              <div className="flex justify-between items-center bg-zinc-950/20 p-2 rounded-lg border border-white/5">
                <span className="text-zinc-500 font-bold uppercase">Escrow Vault Size:</span>
                <span className="font-mono font-bold text-pink-400">{escrow.toLocaleString()} $LOVE</span>
              </div>
              <div className="flex justify-between items-center bg-zinc-950/20 p-2 rounded-lg border border-white/5">
                <span className="text-zinc-500 font-bold uppercase">Auto Loop Status:</span>
                <span className="font-semibold text-emerald-400 font-mono">STANDBY</span>
              </div>
            </div>

          </div>

          {/* Section: Plinko History Logs */}
          <div className="glass-panel rounded-[2rem] p-6 bg-zinc-950/40 border-white/5 text-left">
            <div className="flex items-center gap-2.5 mb-4 pb-3 border-b border-white/5">
              <History size={15} className="text-pink-400" />
              <h3 className="text-xs font-black uppercase text-white tracking-widest mt-0.5 leading-none">Plinko History</h3>
            </div>

            {statistics.history.length === 0 ? (
              <div className="text-center py-6 text-zinc-650 text-[10px] uppercase font-black tracking-widest">
                No drop outcomes recorded
              </div>
            ) : (
              <div className="space-y-2 max-h-48 overflow-y-auto pr-1" style={{ scrollbarWidth: 'none' }}>
                {statistics.history.map((log) => (
                  <div key={log.id} className="flex justify-between items-center bg-zinc-950/25 p-2 rounded-xl border border-white/5 hover:bg-zinc-950/50 transition-colors">
                    <div className="text-left">
                      <p className="text-[9px] font-black text-zinc-200 uppercase tracking-tight">BET: {log.bet.toLocaleString()} $LOVE</p>
                      <p className="text-[7.5px] text-zinc-555 font-bold uppercase tracking-wider">{log.time}</p>
                    </div>
                    <div className="text-right">
                      <p className="text-[10px] text-pink-400 font-black font-mono leading-none">{log.multiplier}x</p>
                      <p className={`text-[9px] font-bold mt-1 font-mono leading-none ${log.won > 0 ? 'text-emerald-400' : 'text-rose-450'}`}>
                        {log.won > 0 ? `+${log.won.toLocaleString()}` : '0'} $LOVE
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

        </div>

      </div>
    </div>
  );
};
