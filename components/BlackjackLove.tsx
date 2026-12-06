import React, { useState, useEffect } from 'react';
import { 
  Heart, 
  Coins, 
  HelpCircle, 
  Sparkles, 
  Twitter, 
  ArrowLeft, 
  Play, 
  User, 
  Plus, 
  Minus, 
  Info,
  Layers,
  Zap,
  RotateCcw,
  History,
  TrendingUp,
  Download,
  Award,
  Gift,
  Trash2,
  RefreshCw
} from 'lucide-react';
import * as xrpl from 'xrpl';
import { CHAIN } from '../services/chain';
import { GAMES_LIVE } from '../services/gamesLive';

interface BlackjackLoveProps {
  onUpdateBalance: (newBalance: number) => void;
  currentTheme: string;
  onOpenDonation?: () => void;
}

interface Card {
  suit: '❤️' | '💖' | '💕' | '💘';
  value: string;
  weight: number;
}

interface BlackjackHistoryLog {
  id: string;
  bet: number;
  outcome: 'WIN' | 'LOSE' | 'TIE' | 'BLACKJACK' | 'BUST';
  won: number;
  time: string;
}

type GameState = 'betting' | 'playing' | 'dealer_turn' | 'resolved';

const playBlackjackSound = (type: 'deal' | 'win' | 'lose' | 'click' | 'blackjack' | 'alert') => {
  try {
    const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;

    if (type === 'click') {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.frequency.setValueAtTime(450, now);
      osc.frequency.exponentialRampToValueAtTime(150, now + 0.1);
      gain.gain.setValueAtTime(0.04, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
      osc.start();
      osc.stop(now + 0.1);
    } else if (type === 'deal') {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(300, now);
      osc.frequency.linearRampToValueAtTime(800, now + 0.12);
      gain.gain.setValueAtTime(0.04, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
      osc.start();
      osc.stop(now + 0.12);
    } else if (type === 'win') {
      const notes = [523.25, 659.25, 783.99, 1046.50];
      notes.forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, now + idx * 0.08);
        gain.gain.setValueAtTime(0.06, now + idx * 0.08);
        gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.08 + 0.3);
        osc.start(now + idx * 0.08);
        osc.stop(now + idx * 0.08 + 0.3);
      });
    } else if (type === 'blackjack') {
      const notes = [587.33, 739.99, 880.00, 1174.66, 1479.98];
      notes.forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(freq, now + idx * 0.08);
        gain.gain.setValueAtTime(0.035, now + idx * 0.08);
        gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.08 + 0.45);
        osc.start(now + idx * 0.08);
        osc.stop(now + idx * 0.08 + 0.45);
      });
    } else if (type === 'lose') {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(220, now);
      osc.frequency.linearRampToValueAtTime(110, now + 0.35);
      gain.gain.setValueAtTime(0.05, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.35);
      osc.start();
      osc.stop(now + 0.35);
    } else if (type === 'alert') {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.frequency.setValueAtTime(800, now);
      osc.frequency.setValueAtTime(400, now + 0.08);
      gain.gain.setValueAtTime(0.03, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
      osc.start();
      osc.stop(now + 0.15);
    }
  } catch (e) {}
};

export const BlackjackLove: React.FC<BlackjackLoveProps> = ({ 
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
  const [isLiveWallet, setIsLiveWallet] = useState<boolean>(false);
  const [wallet, setWallet] = useState<xrpl.Wallet | null>(null);

  const [gameState, setGameState] = useState<GameState>('betting');
  const [bet, setBet] = useState<number>(1000);
  const [playerHand, setPlayerHand] = useState<Card[]>([]);
  const [dealerHand, setDealerHand] = useState<Card[]>([]);
  const [deck, setDeck] = useState<Card[]>([]);
  const [resultMessage, setResultMessage] = useState<string>('');
  const [payoutAmount, setPayoutAmount] = useState<number>(0);
  
  // Refined Statistics matches LovePrize structured values
  const [statistics, setStatistics] = useState<{
    played: number;
    wins: number;
    losses: number;
    ties: number;
    blackjacks: number;
    totalWagered: number;
    totalWon: number;
    doubleDowns: number;
    dealerBusts: number;
    history: BlackjackHistoryLog[];
  }>(() => {
    const saved = localStorage.getItem('love_blackjack_stats_v2');
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        if (parsed && Array.isArray(parsed.history)) return parsed;
      } catch (e) {}
    }
    return {
      played: 0,
      wins: 0,
      losses: 0,
      ties: 0,
      blackjacks: 0,
      totalWagered: 0,
      totalWon: 0,
      doubleDowns: 0,
      dealerBusts: 0,
      history: []
    };
  });

  const [infoMsg, setInfoMsg] = useState<string>('');
  const [errorMsg, setErrorMsg] = useState<string>('');

  // Escrow vault state
  const [escrow, setEscrow] = useState<number>(0);
  const [harvesting, setHarvesting] = useState<boolean>(false);

  // Double down states
  const [showDouble, setShowDouble] = useState<boolean>(false);
  const [doubleCards, setDoubleCards] = useState<{ id: number; type: 'heart' | 'broken'; flipped: boolean }[]>([]);
  const [doublePlaying, setDoublePlaying] = useState<boolean>(false);
  const [doubleCompleted, setDoubleCompleted] = useState<boolean>(false);
  const [doubleWon, setDoubleWon] = useState<boolean | null>(null);
  const [doubleStats, setDoubleStats] = useState({ played: 0, wins: 0 });

  useEffect(() => {
    const savedSimBal = localStorage.getItem(CHAIN.balanceKey);
    if (savedSimBal) setBalance(parseFloat(savedSimBal));

    const seed = localStorage.getItem('xrpl_wallet_seed');
    if (seed) {
      try {
        const w = xrpl.Wallet.fromSeed(seed);
        setWallet(w);
        setIsLiveWallet(true);
      } catch (e) {}
    }

    const savedEscrow = localStorage.getItem('love_blackjack_escrow_v1');
    if (savedEscrow) setEscrow(parseFloat(savedEscrow));

    const savedDStats = localStorage.getItem('love_blackjack_double_stats_v1');
    if (savedDStats) {
      try { setDoubleStats(JSON.parse(savedDStats)); } catch (e) {}
    }
  }, []);

  const saveEscrow = (val: number) => {
    setEscrow(val);
    localStorage.setItem('love_blackjack_escrow_v1', val.toString());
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
      
      playBlackjackSound('win');
      setInfoMsg(`Successfully harvested ${escrow.toLocaleString()} $LOVE from your Escrow Savings Vault!`);
      saveEscrow(0);
      setHarvesting(false);
    }, 800);
  };

  const generateDeck = (): Card[] => {
    const suits: ('❤️' | '💖' | '💕' | '💘')[] = ['❤️', '💖', '💕', '💘'];
    const values = [
      { v: '2', w: 2 }, { v: '3', w: 3 }, { v: '4', w: 4 }, { v: '5', w: 5 },
      { v: '6', w: 6 }, { v: '7', w: 7 }, { v: '8', w: 8 }, { v: '9', w: 9 },
      { v: '10', w: 10 }, { v: 'J', w: 10 }, { v: 'Q', w: 10 }, { v: 'K', w: 10 },
      { v: 'A', w: 11 }
    ];

    const cards: Card[] = [];
    // 6 Decks in typical professional casino play
    for (let deckIdx = 0; deckIdx < 6; deckIdx++) {
      for (const suit of suits) {
        for (const val of values) {
          cards.push({ suit, value: val.v, weight: val.w });
        }
      }
    }
    return cards.sort(() => Math.random() - 0.5);
  };

  const calculateHandValue = (hand: Card[]): number => {
    let sum = hand.reduce((acc, c) => acc + c.weight, 0);
    let aces = hand.filter(c => c.value === 'A').length;

    while (sum > 21 && aces > 0) {
      sum -= 10;
      aces -= 1;
    }
    return sum;
  };

  const startHand = async () => {
    if (gameState !== 'betting') return;
    setErrorMsg('');
    setInfoMsg('');
    setResultMessage('');
    setPayoutAmount(0);

    const simulatedBalStr = localStorage.getItem(CHAIN.balanceKey);
    const currentSimBal = simulatedBalStr ? parseFloat(simulatedBalStr) : 50000;

    const isFeeWalletConnected = wallet && wallet.address.toLowerCase() === 'rphatRpwXcPAo7CVm46dC78JAQ6kLMqb2M'.toLowerCase();

    if (!isFeeWalletConnected && currentSimBal < bet) {
      setErrorMsg('Insufficient $LOVE balance! Visited Staking or Faucet page to top up.');
      playBlackjackSound('alert');
      return;
    }

    playBlackjackSound('click');

    if (GAMES_LIVE && isLiveWallet && wallet) {
      if (wallet.address.toLowerCase() === 'rphatRpwXcPAo7CVm46dC78JAQ6kLMqb2M'.toLowerCase()) {
        setInfoMsg('Fee Wallet connected! Bet transaction bypassed (Free Play active).');
        setGameState('dealing');
        // Proceed instantly without transaction!
      } else {
        setInfoMsg('Broadcasting ' + bet.toLocaleString() + ' $LOVE bet directly to the XRPL fee wallet...');
        setGameState('dealing'); // Lock controls while executing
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
                  MemoData: '424C41434B4A41434B5F424554', // BLACKJACK_BET in hex
                  MemoType: '67616d655f706c6179',            // game_play in hex
                  MemoFormat: '746578742f706c61696e'          // text/plain in hex
                }
              }
            ]
          };

          const prepared = await client.autofill(tx);
          const signed = wallet.sign(prepared);
          const res = await client.submitAndWait(signed.tx_blob);

          if (res.result.meta && typeof res.result.meta !== 'string' && res.result.meta.TransactionResult === 'tesSUCCESS') {
            // Proceed with dealing
          } else {
            const rawErr = res.result.meta && typeof res.result.meta !== 'string' ? res.result.meta.TransactionResult : 'Unknown Error';
            throw new Error('Transaction rejected on XRP Ledger: ' + rawErr);
          }
        } catch (err: any) {
          console.error(err);
          setErrorMsg('Bet transaction failed: ' + (err.message || err));
          setGameState('betting');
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
    // Deduct wager amount
    const remainingSim = currentSimBal - bet;
    setBalance(remainingSim);
    onUpdateBalance(remainingSim);
    localStorage.setItem(CHAIN.balanceKey, remainingSim.toString());

    // Shuffle and distribute cards
    const freshDeck = generateDeck();
    const p1 = freshDeck.shift()!;
    const d1 = freshDeck.shift()!;
    const p2 = freshDeck.shift()!;
    const d2 = freshDeck.shift()!;

    const currentPHand = [p1, p2];
    const currentDHand = [d1, d2];

    setPlayerHand(currentPHand);
    setDealerHand(currentDHand);
    setDeck(freshDeck);

    // Play deal audio effects on short loop
    setTimeout(() => playBlackjackSound('deal'), 50);
    setTimeout(() => playBlackjackSound('deal'), 200);

    const pVal = calculateHandValue(currentPHand);

    if (pVal === 21) {
      // NATURAL BLACKJACK CHECK
      setGameState('resolved');
      resolveHand(currentPHand, currentDHand, true);
    } else {
      setGameState('playing');
    }
  };

  const hitCard = () => {
    if (gameState !== 'playing') return;
    playBlackjackSound('deal');

    const nextDeck = [...deck];
    const newCard = nextDeck.shift()!;
    const nextPHand = [...playerHand, newCard];

    setPlayerHand(nextPHand);
    setDeck(nextDeck);

    const pVal = calculateHandValue(nextPHand);
    if (pVal > 21) {
      setGameState('resolved');
      resolveHand(nextPHand, dealerHand, false);
    }
  };

  const standHand = () => {
    if (gameState !== 'playing') return;
    playBlackjackSound('click');
    setGameState('dealer_turn');

    let currentDHand = [...dealerHand];
    const nextDeck = [...deck];

    const runDealerAI = () => {
      const dVal = calculateHandValue(currentDHand);
      if (dVal < 17) {
        setTimeout(() => {
          playBlackjackSound('deal');
          const nextCard = nextDeck.shift()!;
          currentDHand = [...currentDHand, nextCard];
          setDealerHand(currentDHand);
          setDeck(nextDeck);
          runDealerAI();
        }, 600);
      } else {
        setGameState('resolved');
        resolveHand(playerHand, currentDHand, false);
      }
    };

    runDealerAI();
  };

  const doubleDown = async () => {
    if (gameState !== 'playing' || playerHand.length !== 2) return;

    setErrorMsg('');
    const simulatedBalStr = localStorage.getItem(CHAIN.balanceKey);
    const currentSimBal = simulatedBalStr ? parseFloat(simulatedBalStr) : 50000;

    if (currentSimBal < bet) {
      setErrorMsg('Insufficient balance to Double Down.');
      playBlackjackSound('alert');
      return;
    }

    playBlackjackSound('click');

    if (GAMES_LIVE && isLiveWallet && wallet) {
      if (wallet.address.toLowerCase() === 'rphatRpwXcPAo7CVm46dC78JAQ6kLMqb2M'.toLowerCase()) {
        setInfoMsg('Fee Wallet connected! Double Down fee bypassed (Free Play active).');
        setGameState('dealer_turn');
        // Proceed instantly!
      } else {
        setInfoMsg('Broadcasting Double Down (' + bet.toLocaleString() + ' $LOVE) bet directly to XRPL fee wallet...');
        setGameState('dealer_turn'); // Lock controls while executing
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
              value: bet.toString() // double down adds 1x more bet
            },
            Memos: [
              {
                Memo: {
                  MemoData: '424C41434B4A41434B5F444F55424C455F424554', // BLACKJACK_DOUBLE_BET in hex
                  MemoType: '67616d655f706c6179',                  // game_play in hex
                  MemoFormat: '746578742f706c61696e'                // text/plain in hex
                }
              }
            ]
          };

          const prepared = await client.autofill(tx);
          const signed = wallet.sign(prepared);
          const res = await client.submitAndWait(signed.tx_blob);

          if (res.result.meta && typeof res.result.meta !== 'string' && res.result.meta.TransactionResult === 'tesSUCCESS') {
            // Success
          } else {
            const rawErr = res.result.meta && typeof res.result.meta !== 'string' ? res.result.meta.TransactionResult : 'Unknown Error';
            throw new Error('Transaction rejected on XRP Ledger: ' + rawErr);
          }
        } catch (err: any) {
          console.error(err);
          setErrorMsg('Double Down transaction failed: ' + (err.message || err));
          setGameState('playing');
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
    // Deduct additional wager
    const remainingSim = currentSimBal - bet;
    setBalance(remainingSim);
    onUpdateBalance(remainingSim);
    localStorage.setItem(CHAIN.balanceKey, remainingSim.toString());

    const nextDeck = [...deck];
    const doubleBet = bet * 2;
    const finalCard = nextDeck.shift()!;
    const nextPHand = [...playerHand, finalCard];

    setPlayerHand(nextPHand);
    setDeck(nextDeck);

    const pVal = calculateHandValue(nextPHand);
    if (pVal > 21) {
      setGameState('resolved');
      resolveHand(nextPHand, dealerHand, false, true);
    } else {
      setGameState('dealer_turn');
      let currentDHand = [...dealerHand];

      const runDealerAI = () => {
        const dVal = calculateHandValue(currentDHand);
        if (dVal < 17) {
          setTimeout(() => {
            playBlackjackSound('deal');
            const nextCard = nextDeck.shift()!;
            currentDHand = [...currentDHand, nextCard];
            setDealerHand(currentDHand);
            setDeck(nextDeck);
            runDealerAI();
          }, 600);
        } else {
          setGameState('resolved');
          resolveHand(nextPHand, currentDHand, false, true);
        }
      };
      runDealerAI();
    }
  };

  const resolveHand = (pHand: Card[], dHand: Card[], isNatBlackjack: boolean, doubled = false) => {
    const pVal = calculateHandValue(pHand);
    const dVal = calculateHandValue(dHand);
    const currentBet = doubled ? bet * 2 : bet;

    let outcome: 'WIN' | 'LOSE' | 'TIE' | 'BLACKJACK' | 'BUST' = 'LOSE';
    let reward = 0;
    let msg = '';

    if (pVal > 21) {
      outcome = 'BUST';
      msg = `Bust! You exceeded 21 with a score of ${pVal}. Dealer wins.`;
      playBlackjackSound('lose');
    } else if (dVal > 21) {
      outcome = 'WIN';
      reward = currentBet * 2;
      msg = `Dealer busts with a score of ${dVal}! You win ${reward.toLocaleString()} $LOVE.`;
      playBlackjackSound('win');
    } else if (pVal > dVal) {
      if (isNatBlackjack) {
        outcome = 'BLACKJACK';
        reward = Math.floor(currentBet * 2.5); // Natural blackjack pays 3:2 (Total payout is 2.5x bet)
        msg = `BLACKJACK! Your natural hand scores 21! Outstanding Payout of ${reward.toLocaleString()} $LOVE.`;
        playBlackjackSound('blackjack');
      } else {
        outcome = 'WIN';
        reward = currentBet * 2;
        msg = `You win! Your score of ${pVal} beats Dealer's ${dVal}. Reward: ${reward.toLocaleString()} $LOVE.`;
        playBlackjackSound('win');
      }
    } else if (pVal < dVal) {
      outcome = 'LOSE';
      msg = `Dealer wins! Dealer scores ${dVal} beating your ${pVal}.`;
      playBlackjackSound('lose');
    } else {
      outcome = 'TIE';
      reward = currentBet; // Refund
      msg = `Push! Hand tie at ${pVal}. Your wager of ${currentBet.toLocaleString()} $LOVE is returned.`;
      playBlackjackSound('click');
    }

    setResultMessage(msg);
    setPayoutAmount(reward);

    // Save payout to the local Escrow Accumulator
    if (reward > 0) {
      const latestEscrow = parseFloat(localStorage.getItem('love_blackjack_escrow_v1') || '0');
      const nextEscrow = latestEscrow + reward;
      saveEscrow(nextEscrow);
    }

    // Capture stats and log history (Structured same as LovePrize)
    setStatistics(prev => {
      const isWinOutput = outcome === 'WIN' || outcome === 'BLACKJACK';
      const isTieOutput = outcome === 'TIE';
      const isLossOutput = outcome === 'LOSE' || outcome === 'BUST';

      const nextPlays = prev.played + 1;
      const nextWagered = prev.totalWagered + currentBet;
      const nextWon = prev.totalWon + reward;
      const nextWins = prev.wins + (isWinOutput ? 1 : 0);
      const nextTies = prev.ties + (isTieOutput ? 1 : 0);
      const nextLosses = prev.losses + (isLossOutput ? 1 : 0);
      const nextBJ = prev.blackjacks + (outcome === 'BLACKJACK' ? 1 : 0);
      const nextDD = prev.doubleDowns + (doubled ? 1 : 0);
      const nextDBust = prev.dealerBusts + (dVal > 21 ? 1 : 0);

      const nextROI = nextWagered > 0 ? Math.floor((nextWon / nextWagered) * 100) : 0;

      const logRow: BlackjackHistoryLog = {
        id: `${Date.now()}-${Math.random()}`,
        bet: currentBet,
        outcome: outcome,
        won: reward,
        time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })
      };

      const nextStats = {
        played: nextPlays,
        wins: nextWins,
        losses: nextLosses,
        ties: nextTies,
        blackjacks: nextBJ,
        totalWagered: nextWagered,
        totalWon: nextWon,
        doubleDowns: nextDD,
        dealerBusts: nextDBust,
        returnRate: nextROI, // Saved for compatibility
        history: [logRow, ...prev.history].slice(0, 40)
      };

      localStorage.setItem('love_blackjack_stats_v2', JSON.stringify(nextStats));
      return nextStats;
    });
  };

  const resetTable = () => {
    playBlackjackSound('click');
    setGameState('betting');
    setPlayerHand([]);
    setDealerHand([]);
    setResultMessage('');
    setPayoutAmount(0);
    setErrorMsg('');
  };

  const startDoubleOrNothing = () => {
    if (escrow <= 0) {
      setErrorMsg("No accrued profits in your Escrow vault to double! Play some hands first.");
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
    playBlackjackSound('click');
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

    const savedStats = localStorage.getItem('love_blackjack_double_stats_v1');
    let currentD = { played: 0, wins: 0 };
    if (savedStats) {
      try { currentD = JSON.parse(savedStats); } catch (e) {}
    }

    if (isWin) {
      playBlackjackSound('win');
      const nextEscrow = escrow * 2;
      saveEscrow(nextEscrow);
      const nextD = { played: currentD.played + 1, wins: currentD.wins + 1 };
      setDoubleStats(nextD);
      localStorage.setItem('love_blackjack_double_stats_v1', JSON.stringify(nextD));
    } else {
      playBlackjackSound('lose');
      saveEscrow(0);
      const nextD = { played: currentD.played + 1, wins: currentD.wins };
      setDoubleStats(nextD);
      localStorage.setItem('love_blackjack_double_stats_v1', JSON.stringify(nextD));
    }
  };

  const shareHandResults = () => {
    playBlackjackSound('click');
    let msg = `Just beat the dealer at BLACKJACK LOVE! 💖 Dealt natural hands with huge payouts! Join the fun on LOVECOINNETWORK.COM #XRPL #LiveDealer 🚀`;
    const shareUrl = `https://twitter.com/intent/tweet?text=${encodeURIComponent(msg)}`;
    window.open(shareUrl, '_blank');
  };

  const clearStats = () => {
    const zeroStats = {
      played: 0,
      wins: 0,
      losses: 0,
      ties: 0,
      blackjacks: 0,
      totalWagered: 0,
      totalWon: 0,
      doubleDowns: 0,
      dealerBusts: 0,
      history: []
    };
    setStatistics(zeroStats);
    localStorage.setItem('love_blackjack_stats_v2', JSON.stringify(zeroStats));
  };

  const netEarnings = statistics.totalWon - statistics.totalWagered;
  const overallProfitable = netEarnings >= 0;

  return (
    <div className="w-full">
      {/* EXTREMELY WIDE BENTO SPLIT-GRID FOR BLACKJACK GAMEPLAY */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start w-full">
        
        {/* LEFT COLUMN: THE DETAILED PLAYING FELT CONSOLE (col-span-8) */}
        <div className="lg:col-span-8 space-y-6 text-center">
          
          <div className="glass-panel rounded-[2rem] bg-zinc-950/60 border border-white/5 p-6 md:p-8 relative overflow-hidden flex flex-col items-center">
            
            {/* Table upper banner */}
            <div className="w-full flex justify-between items-center mb-6 border-b border-white/5 pb-4">
              <div className="text-left">
                <span className="text-[9px] text-rose-450 font-black tracking-widest block leading-none">CASINO FLOORS</span>
                <h3 className="text-xl font-extrabold text-white uppercase mt-1">FELT TABLE</h3>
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

            {errorMsg && (
              <div className="w-full p-4 bg-rose-500/10 border border-rose-500/15 rounded-2xl text-rose-450 font-bold text-xs mb-4 text-center select-none active:scale-98">
                {errorMsg}
              </div>
            )}

            {infoMsg && (
              <div className="w-full p-4 bg-emerald-500/10 border border-emerald-500/15 rounded-2xl text-emerald-400 font-bold text-xs mb-4 text-center select-none active:scale-98">
                {infoMsg}
              </div>
            )}

            {/* ENHANCED CARD TABLE felt container */}
            <div className="w-full bg-emerald-950/15 border border-emerald-500/10 rounded-2xl p-6 md:p-10 flex flex-col gap-10 relative min-h-[400px] justify-center shadow-inner">
              
              {/* DEALER FIELD */}
              <div className="text-center space-y-3">
                <div className="flex justify-between items-center px-2 text-[10px] text-zinc-550 font-bold uppercase tracking-widest">
                  <span>Dealer Hand: {gameState !== 'betting' && (gameState === 'playing' ? '?' : calculateHandValue(dealerHand))}</span>
                  {gameState !== 'betting' && dealerHand.length > 0 && (
                    <span className="bg-zinc-900/60 border border-white/5 px-2.5 py-1 rounded-lg text-zinc-400 font-mono font-black">
                      {gameState === 'playing' ? `${dealerHand[0].value} + [HIDDEN]` : `${calculateHandValue(dealerHand)}`}
                    </span>
                  )}
                </div>

                {/* Dealer Hand view (DRAMATICALLY BIGGER CARDS!) */}
                <div className="flex gap-4 justify-center min-h-[144px] items-center">
                  {gameState === 'betting' ? (
                    <div className="text-[10px] text-zinc-650 uppercase font-bold tracking-widest py-10 border border-dashed border-white/5 w-full rounded-2xl">
                      Awaiting Wager Placement
                    </div>
                  ) : (
                    dealerHand.map((card, idx) => (
                      <div 
                        key={`dealer-${idx}`}
                        className="w-24 h-36 bg-zinc-950 border border-zinc-800 rounded-2xl flex flex-col justify-between p-3.5 relative shadow-2xl filter drop-shadow animate-in fade-in slide-in-from-top-6 duration-300 select-none"
                      >
                        {idx === 1 && gameState === 'playing' ? (
                          <div className="absolute inset-0 bg-gradient-to-br from-rose-950 to-rose-900 border border-rose-500/20 rounded-2xl flex items-center justify-center">
                            <Heart className="text-white/25 animate-pulse animate-duration-1000" size={32} fill="currentColor" />
                          </div>
                        ) : (
                          <>
                            <div className="flex justify-between items-start">
                              <span className="text-base font-black font-mono leading-none text-white">{card.value}</span>
                              <span className="text-xs">{card.suit}</span>
                            </div>
                            <div className="text-center py-2 text-5xl filter drop-shadow select-none">
                              {card.suit}
                            </div>
                            <div className="flex justify-end items-end rotate-180">
                              <span className="text-base font-black font-mono leading-none text-white">{card.value}</span>
                              <span className="text-xs">{card.suit}</span>
                            </div>
                          </>
                        )}
                      </div>
                    ))
                  )}
                </div>
              </div>

              {/* felt insurance banner line */}
              <div className="h-px bg-white/5 relative flex justify-center items-center">
                <div className="px-4 py-1 bg-zinc-950 border border-white/5 rounded-full text-[8px] font-black text-rose-500 uppercase tracking-[0.3em] leading-none mb-0.5 shadow-md shadow-pink-500/2">
                  ♥ BLACKJACK PAYS 3:2 • DEALER STANDS ON 17 ♥
                </div>
              </div>

              {/* PLAYER FIELD */}
              <div className="text-center space-y-3">
                <div className="flex justify-between items-center px-2 text-[10px] text-zinc-550 font-bold uppercase tracking-widest">
                  <span>Player Hand: {playerHand.length > 0 ? calculateHandValue(playerHand) : '0'}</span>
                  {playerHand.length > 0 && (
                    <span className="bg-zinc-900/60 border border-white/5 px-2.5 py-1 rounded-lg text-zinc-400 font-mono font-black">
                      {calculateHandValue(playerHand)} Score
                    </span>
                  )}
                </div>

                {/* Player Hand view (DRAMATICALLY BIGGER CARDS!) */}
                <div className="flex gap-4 justify-center min-h-[144px] items-center">
                  {gameState === 'betting' ? (
                    <div className="text-[10px] text-zinc-650 uppercase font-bold tracking-widest py-10 border border-dashed border-white/5 w-full rounded-2xl">
                      Wager locks 100% of escrow savings
                    </div>
                  ) : (
                    playerHand.map((card, idx) => (
                      <div 
                        key={`player-${idx}`}
                        className="w-24 h-36 bg-zinc-950 border border-zinc-800 rounded-2xl flex flex-col justify-between p-3.5 relative shadow-2xl filter drop-shadow animate-in fade-in slide-in-from-bottom-6 duration-300"
                      >
                        <div className="flex justify-between items-start">
                          <span className="text-base font-black font-mono leading-none text-white">{card.value}</span>
                          <span className="text-xs">{card.suit}</span>
                        </div>
                        <div className="text-center py-2 text-5xl filter drop-shadow select-none">
                          {card.suit}
                        </div>
                        <div className="flex justify-end items-end rotate-180">
                          <span className="text-base font-black font-mono leading-none text-white">{card.value}</span>
                          <span className="text-xs">{card.suit}</span>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>

            </div>

            {/* Resolved outputs banner pop */}
            {resultMessage && (
              <div className="mt-4 w-full p-4 bg-rose-500/10 border border-rose-500/20 rounded-2xl flex flex-col items-center justify-center animate-in zoom-in-95 leading-relaxed">
                <p className="text-[9px] text-rose-450 font-black uppercase tracking-widest">{payoutAmount > 0 ? '💰 PAYOUT AWARDED!' : '♣️ HAND CONCLUDED'}</p>
                <p className="text-sm font-black text-white mt-1 uppercase text-center leading-normal">
                  {resultMessage}
                </p>
                {payoutAmount > 0 && (
                  <p className="text-xl font-black text-rose-400 mt-2 font-mono">
                    +{payoutAmount.toLocaleString()} $LOVE
                  </p>
                )}

                <div className="flex gap-2.5 mt-4">
                  <button
                    onClick={resetTable}
                    className="flex items-center gap-1.5 px-4 py-2 bg-rose-600 hover:bg-rose-500 rounded-xl text-[10px] font-black uppercase text-white tracking-widest cursor-pointer transition-all"
                  >
                    <RotateCcw size={11} /> Play Again
                  </button>
                  <button
                    onClick={shareHandResults}
                    className="flex items-center gap-1.5 px-4 py-2 bg-zinc-900 hover:bg-zinc-800 border border-white/5 rounded-xl text-[10px] font-black uppercase text-zinc-300 tracking-widest cursor-pointer transition-all"
                  >
                    <Twitter size={11} fill="currentColor" /> Tweet Win
                  </button>
                </div>
              </div>
            )}

            {/* Double or Nothing inside felt */}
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

            {/* Table Betting / Playing active control station */}
            <div className="mt-6 w-full pt-6 border-t border-white/5 flex flex-col md:flex-row md:items-center justify-between gap-4">
              
              {/* Betting inputs selection */}
              <div className="text-left space-y-1 md:w-1/3">
                <span className="text-[8px] text-zinc-550 font-black uppercase tracking-wider block">Wager Amount / Hand:</span>
                <div className="bg-zinc-950 border border-white/5 rounded-2xl p-2 px-3.5 flex items-center justify-between w-full">
                  <input
                    type="number"
                    min={100}
                    step={100}
                    disabled={gameState !== 'betting'}
                    value={bet}
                    onChange={(e) => setBet(Math.max(100, parseInt(e.target.value) || 0))}
                    className="bg-transparent text-white font-mono font-black text-sm outline-none w-20 disabled:opacity-40"
                  />
                  <div className="flex gap-1">
                    <button
                      onClick={() => setBet(b => Math.max(100, b - 500))}
                      disabled={gameState !== 'betting'}
                      className="px-2 py-0.5 bg-zinc-900 border border-white/5 text-[8px] font-black text-zinc-400 rounded hover:text-white disabled:opacity-30"
                    >
                      -500
                    </button>
                    <button
                      onClick={() => setBet(b => b + 500)}
                      disabled={gameState !== 'betting'}
                      className="px-2 py-0.5 bg-zinc-900 border border-white/5 text-[8px] font-black text-zinc-400 rounded hover:text-white disabled:opacity-30"
                    >
                      +500
                    </button>
                  </div>
                </div>
              </div>

              {/* Escrow accumulations console */}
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

              {/* Primary action CTA blocks */}
              <div className="flex gap-2 justify-end">
                {gameState === 'betting' && (
                  <button
                    onClick={startHand}
                    className="py-4 px-8 bg-gradient-to-r from-rose-600 to-pink-600 hover:brightness-110 active:scale-95 transition-all text-white rounded-2xl text-xs font-black uppercase tracking-widest shadow-lg shadow-rose-600/10 cursor-pointer"
                  >
                    <span>PLACE BET & DEAL</span>
                  </button>
                )}

                {gameState === 'playing' && (
                  <div className="flex gap-2">
                    <button
                      onClick={hitCard}
                      className="py-4 px-6 bg-rose-600 hover:bg-rose-500 text-white rounded-2xl text-xs font-black uppercase tracking-widest cursor-pointer"
                    >
                      HIT
                    </button>
                    <button
                      onClick={standHand}
                      className="py-4 px-6 bg-zinc-900 hover:bg-zinc-850 border border-white/5 text-white rounded-2xl text-xs font-black uppercase tracking-widest cursor-pointer"
                    >
                      STAND
                    </button>
                    {playerHand.length === 2 && (
                      <button
                        onClick={doubleDown}
                        className="py-4 px-5 bg-amber-550 hover:bg-amber-500 text-white rounded-2xl text-xs font-black uppercase tracking-widest cursor-pointer"
                      >
                        DOUBLE DOWN
                      </button>
                    )}
                  </div>
                )}
              </div>

            </div>

          </div>

          <div className="glass-panel text-left p-5 rounded-3xl bg-zinc-950/40 border border-white/5">
            <span className="text-[9px] text-pink-400 font-black block tracking-widest uppercase mb-1.5 font-sans">📐 LIVE CASINO DEALER AI RULES</span>
            <p className="text-[10px] text-zinc-400 leading-normal">
              Blackjack Love uses standard 6 decks in typical high-limit casino play. The AI dealer **MUST** hit on any core value soft or hard scores below 17, and stand on all 17 or higher. Natural Blackjacks pay **3:2** on successful runs.
            </p>
          </div>

        </div>

        {/* RIGHT COLUMN: COHESIVE TELEMETRY PANELS (Matches LovePrize) (col-span-4) */}
        <div className="lg:col-span-4 space-y-6">
          
          {/* Section: Official Casino Paytables */}
          <div className="glass-panel rounded-[2rem] p-6 bg-zinc-950/40 border-white/5 text-left">
            <div className="flex items-center gap-2.5 mb-4 pb-3 border-b border-white/5">
              <Sparkles size={18} className="text-rose-450" />
              <h3 className="text-sm font-black uppercase text-white tracking-widest leading-none mt-0.5">Blackjack Rules</h3>
            </div>
            
            <p className="text-[11px] text-zinc-500 leading-relaxed mb-4">
              Play classic Blackjack against the AI dealer. Accrued uncollected winnings accumulate safely in your savings.
            </p>

            <div className="space-y-4">
              <div className="p-3 bg-zinc-950/60 rounded-xl border border-white/5 text-[10px] text-zinc-400 space-y-2">
                <div className="flex justify-between">
                  <span>Natural Blackjack Payout:</span>
                  <span className="font-bold text-white">3:2 Rate (1.5x payout)</span>
                </div>
                <div className="flex justify-between">
                  <span>Standard Hand Payout:</span>
                  <span className="font-bold text-white">1:1 Rate (Double wager)</span>
                </div>
                <div className="flex justify-between">
                  <span>AI Dealer Behavior:</span>
                  <span className="font-bold text-rose-400">Hits soft/hard under 17</span>
                </div>
                <div className="flex justify-between">
                  <span>Minimum Bet to Play:</span>
                  <span className="font-bold text-white">100 $LOVE</span>
                </div>
                <div className="flex justify-between">
                  <span>Decks Active:</span>
                  <span className="font-bold text-rose-500">6 Casino Decks</span>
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
              netEarnings === 0 
                ? 'bg-zinc-950/60 border-white/5 text-zinc-400' 
                : overallProfitable 
                  ? 'bg-emerald-500/10 border-emerald-500/15 text-emerald-400 shadow-md shadow-emerald-500/2' 
                  : 'bg-rose-500/10 border-rose-500/15 text-rose-400'
            }`}>
              <div>
                <p className="text-[9px] text-zinc-500 font-extrabold uppercase tracking-widest">NET EARNINGS (P/L)</p>
                <p className="text-lg font-mono font-black mt-0.5">
                  {netEarnings >= 0 ? '+' : ''}{netEarnings.toLocaleString()}
                </p>
              </div>
              <span className="text-xs font-black uppercase tracking-wider bg-black/40 px-2.5 py-1 rounded-lg">
                {netEarnings === 0 ? 'FLAT' : overallProfitable ? 'PROFIT' : 'LOSS'}
              </span>
            </div>

            {/* Mini stats details boxes */}
            <div className="grid grid-cols-2 gap-3 text-center mb-4">
              <div className="bg-zinc-950/40 border border-white/5 p-2 rounded-xl">
                <p className="text-[8px] text-zinc-650 font-bold uppercase tracking-widest">Plays Made</p>
                <p className="text-sm font-bold text-white font-mono mt-0.5">{statistics.played}</p>
              </div>
              <div className="bg-zinc-950/40 border border-white/5 p-2 rounded-xl">
                <p className="text-[8px] text-zinc-650 font-bold uppercase tracking-widest">Win Ratio</p>
                <p className="text-sm font-bold text-white font-mono mt-0.5">
                  {statistics.played > 0 ? `${Math.round((statistics.wins / statistics.played) * 100)}%` : '0%'}
                </p>
              </div>
              <div className="bg-zinc-950/40 border border-white/5 p-2 rounded-xl">
                <p className="text-[8px] text-zinc-650 font-bold uppercase tracking-widest text-zinc-550">Total Wager</p>
                <p className="text-xs font-bold text-zinc-400 font-mono mt-0.5">{statistics.totalWagered.toLocaleString()}</p>
              </div>
              <div className="bg-zinc-950/40 border border-white/5 p-2 rounded-xl">
                <p className="text-[8px] text-zinc-650 font-bold uppercase tracking-widest text-emerald-450 font-mono">Total Returned</p>
                <p className="text-xs font-bold text-emerald-440 font-mono mt-0.5">{statistics.totalWon.toLocaleString()}</p>
              </div>
            </div>

            {/* Advanced diagnostics panel list */}
            <div className="border-t border-white/5 pt-4 space-y-2.5 text-[10px] text-zinc-400">
              <span className="text-[9px] text-zinc-500 font-extrabold uppercase tracking-widest block mb-1">Advanced Diagnostics</span>

              <div className="flex justify-between items-center bg-zinc-950/20 p-2 rounded-lg border border-white/5">
                <span className="text-zinc-500 font-bold uppercase">Natural Blackjacks:</span>
                <span className="font-mono font-bold text-amber-500">{statistics.blackjacks} Dealt</span>
              </div>
              <div className="flex justify-between items-center bg-zinc-950/20 p-2 rounded-lg border border-white/5">
                <span className="text-zinc-500 font-bold uppercase">Double Downs Hit:</span>
                <span className="font-mono font-bold text-white">{statistics.doubleDowns} Hands</span>
              </div>
              <div className="flex justify-between items-center bg-zinc-950/20 p-2 rounded-lg border border-white/5">
                <span className="text-zinc-500 font-bold uppercase">Dealer Busts:</span>
                <span className="font-mono font-bold text-emerald-400">{statistics.dealerBusts} Matches</span>
              </div>
              <div className="flex justify-between items-center bg-zinc-950/20 p-2 rounded-lg border border-white/5">
                <span className="text-zinc-500 font-bold uppercase">Ties (Draw refund):</span>
                <span className="font-semibold font-mono">{statistics.ties} Hands</span>
              </div>
            </div>

          </div>

          {/* Section: Blackjack History Logs */}
          <div className="glass-panel rounded-[2rem] p-6 bg-zinc-950/40 border-white/5 text-left">
            <div className="flex items-center gap-2.5 mb-4 pb-3 border-b border-white/5">
              <History size={15} className="text-rose-450" />
              <h3 className="text-xs font-black uppercase text-white tracking-widest mt-0.5 leading-none">Hand History</h3>
            </div>

            {statistics.history.length === 0 ? (
              <div className="text-center py-6 text-zinc-650 text-[10px] uppercase font-black tracking-widest">
                No hand outcomes recorded
              </div>
            ) : (
              <div className="space-y-2 max-h-48 overflow-y-auto pr-1" style={{ scrollbarWidth: 'none' }}>
                {statistics.history.map((log) => (
                  <div key={log.id} className="flex justify-between items-center bg-zinc-950/25 p-2 rounded-xl border border-white/5 hover:bg-zinc-950/50 transition-colors">
                    <div className="text-left">
                      <p className="text-[9px] font-black text-zinc-200 uppercase tracking-tight">BET: {log.bet.toLocaleString()} $LOVE</p>
                      <p className={`text-[7px] font-bold uppercase tracking-wider ${
                        log.outcome === 'WIN' || log.outcome === 'BLACKJACK' ? 'text-emerald-450' : log.outcome === 'TIE' ? 'text-yellow-450' : 'text-rose-500'
                      }`}>{log.outcome}</p>
                    </div>
                    <div className="text-right">
                      <p className={`text-[10px] font-black font-mono leading-none ${log.won > 0 ? 'text-emerald-400' : 'text-zinc-550'}`}>
                        {log.won > 0 ? `+${log.won.toLocaleString()}` : 'LOSS'}
                      </p>
                      <p className="text-[7.5px] text-zinc-550 font-semibold mt-1 uppercase font-mono">{log.time}</p>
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
