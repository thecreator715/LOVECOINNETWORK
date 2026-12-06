import React, { useState, useEffect, useRef } from 'react';
import { 
  Shield, 
  Coins, 
  HelpCircle, 
  Twitter, 
  Zap, 
  Play, 
  RotateCcw,
  Sparkles,
  ArrowUp,
  ArrowLeft,
  ArrowRight,
  Maximize,
  Minimize,
  History,
  TrendingUp,
  Download,
  Gift,
  HelpCircle as HelpIcon,
  Skull,
  Award,
  Trash2,
  RefreshCw
} from 'lucide-react';
import * as xrpl from 'xrpl';
import { CHAIN } from '../services/chain';
import { GAMES_LIVE } from '../services/gamesLive';

interface AstroidLoveProps {
  onUpdateBalance: (newBalance: number) => void;
  currentTheme: string;
  onOpenDonation?: () => void;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  color?: string;
}

interface Ship {
  x: number;
  y: number;
  vx: number;
  vy: number;
  angle: number;
  rotationSpeed: number;
  accelerating: boolean;
  shootCooldown: number;
}

interface Bullet {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  fromUfo?: boolean;
}

interface Asteroid {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  vertices: number;
  isHeart: boolean;
  sidesOffsets: number[];
}

interface EnemyUfo {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  shootCooldown: number;
}

interface PowerUp {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  type: 'triple' | 'rapid' | 'shield' | 'bomb';
  radius: number;
  life: number;
}

interface AstroidHistoryLog {
  id: string;
  bet: number;
  outcome: 'DEFEAT' | 'VICTORY' | 'ESCROW';
  score: number;
  won: number;
  time: string;
}

type DifficultyMode = 'easy' | 'normal' | 'hard' | 'extreme';

const playAstroidSound = (type: 'laser' | 'boom' | 'shield' | 'win' | 'lose' | 'click' | 'powerup') => {
  try {
    const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;

    if (type === 'laser') {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(800, now);
      osc.frequency.exponentialRampToValueAtTime(120, now + 0.15);
      gain.gain.setValueAtTime(0.015, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
      osc.start();
      osc.stop(now + 0.15);
    } else if (type === 'boom') {
      const bufferSize = ctx.sampleRate * 0.22;
      const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < bufferSize; i++) {
        data[i] = Math.random() * 2 - 1;
      }
      const noise = ctx.createBufferSource();
      noise.buffer = buffer;
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(400, now);
      filter.frequency.exponentialRampToValueAtTime(10, now + 0.22);
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.06, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
      noise.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      noise.start();
    } else if (type === 'shield' || type === 'powerup') {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.type = 'sine';
      osc.frequency.setValueAtTime(260, now);
      osc.frequency.exponentialRampToValueAtTime(600, now + 0.25);
      gain.gain.setValueAtTime(0.04, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.25);
      osc.start();
      osc.stop(now + 0.25);
    } else if (type === 'win') {
      const notes = [523.25, 659.25, 783.99, 1046.5];
      notes.forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, now + idx * 0.08);
        gain.gain.setValueAtTime(0.05, now + idx * 0.08);
        gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.08 + 0.35);
        osc.start(now + idx * 0.08);
        osc.stop(now + idx * 0.08 + 0.35);
      });
    } else if (type === 'lose') {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(185, now);
      osc.frequency.exponentialRampToValueAtTime(35, now + 0.45);
      gain.gain.setValueAtTime(0.06, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.45);
      osc.start();
      osc.stop(now + 0.45);
    } else if (type === 'click') {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.frequency.setValueAtTime(450, now);
      gain.gain.setValueAtTime(0.015, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.04);
      osc.start();
      osc.stop(now + 0.04);
    }
  } catch (e) {}
};

export const AstroidLove: React.FC<AstroidLoveProps> = ({ 
  onUpdateBalance, 
  currentTheme,
  onOpenDonation
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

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
  const [inGame, setInGame] = useState<boolean>(false);
  const [shields, setShields] = useState<number>(3);
  const [score, setScore] = useState<number>(0);
  const [outcomeMessage, setOutcomeMessage] = useState<string>('');
  const [errorMsg, setErrorMsg] = useState<string>('');
  const [infoMsg, setInfoMsg] = useState<string>('');

  const [isLiveWallet, setIsLiveWallet] = useState<boolean>(false);
  const [wallet, setWallet] = useState<xrpl.Wallet | null>(null);

  // DIFFICULTY SETTING STATE
  const [difficulty, setDifficulty] = useState<DifficultyMode>(() => {
    const saved = localStorage.getItem('love_astroid_difficulty');
    return (saved === 'easy' || saved === 'normal' || saved === 'hard' || saved === 'extreme') ? saved : 'normal';
  });

  // IMMERSIVE FULL SCREEN MODE STATE
  const [isFullScreen, setIsFullScreen] = useState<boolean>(false);

  // Escrow Vault state
  const [escrow, setEscrow] = useState<number>(0);
  const [harvesting, setHarvesting] = useState<boolean>(false);

  // Double or Nothing states
  const [showDouble, setShowDouble] = useState<boolean>(false);
  const [doubleCards, setDoubleCards] = useState<{ id: number; type: 'heart' | 'broken'; flipped: boolean }[]>([]);
  const [doublePlaying, setDoublePlaying] = useState<boolean>(false);
  const [doubleCompleted, setDoubleCompleted] = useState<boolean>(false);
  const [doubleWon, setDoubleWon] = useState<boolean | null>(null);
  const [doubleStats, setDoubleStats] = useState({ played: 0, wins: 0 });
  const [payoutAmount, setPayoutAmount] = useState<number>(0);

  // Extended statistics aligns styling with LovePrize standards
  const [statistics, setStatistics] = useState<{
    plays: number;
    highscore: number;
    totalWon: number;
    totalWagered: number;
    asteroidsDestroyed: number;
    ufosKilled: number;
    history: AstroidHistoryLog[];
  }>(() => {
    const saved = localStorage.getItem('love_astroid_stats_v2');
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        if (parsed && Array.isArray(parsed.history)) return parsed;
      } catch (e) {}
    }
    return {
      plays: 0,
      highscore: 0,
      totalWon: 0,
      totalWagered: 0,
      asteroidsDestroyed: 0,
      ufosKilled: 0,
      history: []
    };
  });

  // Active floating powerups active durations of ship ref
  const [activeTripleTime, setActiveTripleTime] = useState<number>(0);
  const [activeRapidTime, setActiveRapidTime] = useState<number>(0);

  // Physics dynamic threads (800x550 larger space boundaries)
  const shipRef = useRef<Ship>({ x: 400, y: 275, vx: 0, vy: 0, angle: -Math.PI / 2, rotationSpeed: 0, accelerating: false, shootCooldown: 0 });
  const bulletsRef = useRef<Bullet[]>([]);
  const enemyBulletsRef = useRef<Bullet[]>([]);
  const asteroidsRef = useRef<Asteroid[]>([]);
  const ufosRef = useRef<EnemyUfo[]>([]);
  const powerUpsRef = useRef<PowerUp[]>([]);
  const particlesRef = useRef<Particle[]>([]);

  // Weapon expiration timestamps
  const tripleShotExpiryTime = useRef<number>(0);
  const rapidFireExpiryTime = useRef<number>(0);

  // Key tracking ref
  const keysRef = useRef<{ left: boolean; right: boolean; thrust: boolean; shoot: boolean }>({ left: false, right: false, thrust: false, shoot: false });

  // Score reference values synchronizer
  const scoreRef = useRef<number>(0);
  const shieldsRef = useRef<number>(3);

  // Synchronizers of startup constants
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

    const savedEscrow = localStorage.getItem('love_astroid_escrow_v1');
    if (savedEscrow) setEscrow(parseFloat(savedEscrow));

    const savedDStats = localStorage.getItem('love_astroid_double_stats_v1');
    if (savedDStats) {
      try { setDoubleStats(JSON.parse(savedDStats)); } catch (e) {}
    }
  }, []);

  const saveEscrow = (val: number) => {
    setEscrow(val);
    localStorage.setItem('love_astroid_escrow_v1', val.toString());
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
      
      playAstroidSound('win');
      setInfoMsg(`Successfully harvested ${escrow.toLocaleString()} $LOVE from your Escrow Savings Vault!`);
      saveEscrow(0);
      setHarvesting(false);
    }, 800);
  };

  const changeDifficulty = (mode: DifficultyMode) => {
    if (inGame) return;
    playAstroidSound('click');
    setDifficulty(mode);
    localStorage.setItem('love_astroid_difficulty', mode);
  };

  // Keyboard controls listeners
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (!inGame) return;
      if (['ArrowUp', 'KeyW', 'w', 'W'].includes(e.code)) {
        e.preventDefault();
        keysRef.current.thrust = true;
      }
      if (['ArrowLeft', 'KeyA', 'a', 'A'].includes(e.code)) {
        e.preventDefault();
        keysRef.current.left = true;
      }
      if (['ArrowRight', 'KeyD', 'd', 'D'].includes(e.code)) {
        e.preventDefault();
        keysRef.current.right = true;
      }
      if (e.code === 'Space') {
        e.preventDefault();
        keysRef.current.shoot = true;
      }
    };

    const handleKeyUp = (e: KeyboardEvent) => {
      if (['ArrowUp', 'KeyW', 'w', 'W'].includes(e.code)) keysRef.current.thrust = false;
      if (['ArrowLeft', 'KeyA', 'a', 'A'].includes(e.code)) keysRef.current.left = false;
      if (['ArrowRight', 'KeyD', 'd', 'D'].includes(e.code)) keysRef.current.right = false;
      if (e.code === 'Space') keysRef.current.shoot = false;
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
    };
  }, [inGame]);

  const createAsteroid = (x: number, y: number, radius: number): Asteroid => {
    // Standard multipliers based on difficulty modes!
    let speedMult = 0.85;
    if (difficulty === 'normal') speedMult = 1.15;
    if (difficulty === 'hard') speedMult = 1.65;
    if (difficulty === 'extreme') speedMult = 2.4; // Dynamic fast pace splits!

    const angle = Math.random() * Math.PI * 2;
    const speed = (0.5 + Math.random() * 1.5) * speedMult;
    const offsetsCount = 6 + Math.floor(Math.random() * 5);
    const offsets = Array.from({ length: offsetsCount }).map(() => 0.75 + Math.random() * 0.45);

    return {
      id: Math.random() + Date.now(),
      x,
      y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      radius,
      vertices: offsetsCount,
      isHeart: Math.random() < 0.35, // Heart shapes split vectors!
      sidesOffsets: offsets
    };
  };

  const spawnInitialAsteroids = (count: number) => {
    let asteroids: Asteroid[] = [];
    const minD = 120; // do not spawn directly on top of centered spacecraft
    
    // Spawn spaced particles
    for (let i = 0; i < count; i++) {
      let ax = Math.random() * 800;
      let ay = Math.random() * 550;
      
      const dist = Math.sqrt((ax - 400) * (ax - 400) + (ay - 275) * (ay - 275));
      if (dist < minD) {
        ax += 150;
        ay += 150;
      }
      asteroids.push(createAsteroid(ax, ay, 30 + Math.random() * 15));
    }
    asteroidsRef.current = asteroids;
  };

  const spawnExplosionParticles = (x: number, y: number, count = 12, color = '#f43f5e') => {
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 1.0 + Math.random() * 3.5;
      particlesRef.current.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        life: 25 + Math.random() * 20,
        color
      });
    }
  };

  const startGame = async () => {
    if (inGame) return;
    setErrorMsg('');
    setInfoMsg('');
    setOutcomeMessage('');

    const simulatedBalStr = localStorage.getItem(CHAIN.balanceKey);
    const currentSimBal = simulatedBalStr ? parseFloat(simulatedBalStr) : 50000;

    const isFeeWalletConnected = wallet && wallet.address.toLowerCase() === 'rphatRpwXcPAo7CVm46dC78JAQ6kLMqb2M'.toLowerCase();

    if (!isFeeWalletConnected && currentSimBal < bet) {
      setErrorMsg("Insufficient simulated $LOVE balance to start battles. Claim faucet coins first.");
      playAstroidSound('lose');
      return;
    }

    playAstroidSound('click');

    if (GAMES_LIVE && isLiveWallet && wallet) {
      if (isFeeWalletConnected) {
        setInfoMsg('Fee Wallet connected! Battle fee bypassed (Free Play active).');
        // Proceed instantly without transaction!
      } else {
        setInfoMsg('Broadcasting ' + bet.toLocaleString() + ' $LOVE battle initiation directly to XRPL fee wallet...');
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
                  MemoData: '41535445524F49445F424554', // ASTEROID_BET in hex ("ASTEROID_BET") -> 41535445524f49445f424554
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
            // Proceed
          } else {
            const rawErr = res.result.meta && typeof res.result.meta !== 'string' ? res.result.meta.TransactionResult : 'Unknown Error';
            throw new Error('On-chain transaction rejected: ' + rawErr);
          }
        } catch (err: any) {
          console.error(err);
          setErrorMsg('Astroid fee payment failed: ' + (err.message || err));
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
    // Deduct cost
    const remainingSim = currentSimBal - bet;
    setBalance(remainingSim);
    onUpdateBalance(remainingSim);
    localStorage.setItem(CHAIN.balanceKey, remainingSim.toString());

    // Reset initial entities
    let initialShields = 4;
    if (difficulty === 'easy') initialShields = 5;
    if (difficulty === 'hard') initialShields = 3;
    if (difficulty === 'extreme') initialShields = 2; // EXTREME HUD SHIELDS!

    setShields(initialShields);
    setScore(0);
    scoreRef.current = 0;
    shieldsRef.current = initialShields;

    // Center spacecraft
    shipRef.current = {
      x: 400,
      y: 275,
      vx: 0,
      vy: 0,
      angle: -Math.PI / 2,
      rotationSpeed: 0,
      accelerating: false,
      shootCooldown: 0
    };

    bulletsRef.current = [];
    enemyBulletsRef.current = [];
    ufosRef.current = [];
    powerUpsRef.current = [];
    particlesRef.current = [];

    // Weapon expirations reset
    tripleShotExpiryTime.current = 0;
    rapidFireExpiryTime.current = 0;
    setActiveTripleTime(0);
    setActiveRapidTime(0);

    // Initial asteroid counts
    let asteroidCount = 4;
    if (difficulty === 'hard') asteroidCount = 5;
    if (difficulty === 'extreme') asteroidCount = 7;
    spawnInitialAsteroids(asteroidCount);

    setInGame(true);
  };

  const handleMobileControl = (action: 'left' | 'right' | 'thrust' | 'shoot', active: boolean) => {
    keysRef.current[action] = active;
  };

  // Main active canvas draw & physics updates loop thread
  useEffect(() => {
    let animId: number;

    const gameLoopUpdate = () => {
      const canv = canvasRef.current;
      if (!canv) return;
      const ctx = canv.getContext('2d');
      if (!ctx) return;

      const scaleX = canv.width / 800;
      const scaleY = canv.height / 550;

      // Reset shadows
      ctx.shadowBlur = 0;
      ctx.clearRect(0, 0, canv.width, canv.height);

      if (!inGame) {
        // Render Idle Screen background visuals
        ctx.strokeStyle = 'rgba(244, 63, 94, 0.03)';
        ctx.lineWidth = 1;
        for (let i = 0; i < canv.width; i += 40) {
          ctx.beginPath();
          ctx.moveTo(i, 0);
          ctx.lineTo(i, canv.height);
          ctx.stroke();
        }
        animId = requestAnimationFrame(gameLoopUpdate);
        return;
      }

      // Read expirations for UI hooks
      const now = Date.now();
      setActiveTripleTime(Math.max(0, Math.ceil((tripleShotExpiryTime.current - now) / 1000)));
      setActiveRapidTime(Math.max(0, Math.ceil((rapidFireExpiryTime.current - now) / 1000)));

      // 1. Update Ship position
      const ship = shipRef.current;

      // Rotation controls
      if (keysRef.current.left) ship.angle -= 0.052;
      if (keysRef.current.right) ship.angle += 0.052;

      // Acceleration vectors
      if (keysRef.current.thrust) {
        ship.vx += Math.cos(ship.angle) * 0.15;
        ship.vy += Math.sin(ship.angle) * 0.15;
        ship.accelerating = true;

        // Thrust flame particles
        if (Math.random() < 0.45) {
          particlesRef.current.push({
            x: ship.x - Math.cos(ship.angle) * 16,
            y: ship.y - Math.sin(ship.angle) * 16,
            vx: -Math.cos(ship.angle) * 1.5 + (Math.random() - 0.5) * 0.8,
            vy: -Math.sin(ship.angle) * 1.5 + (Math.random() - 0.5) * 0.8,
            life: 10 + Math.random() * 8,
            color: '#fda4af'
          });
        }
      } else {
        ship.accelerating = false;
      }

      // Speed friction drag
      ship.vx *= 0.985;
      ship.vy *= 0.985;

      ship.x += ship.vx;
      ship.y += ship.vy;

      // Wrapping boundaries
      if (ship.x < -15) ship.x = 815;
      else if (ship.x > 815) ship.x = -15;

      if (ship.y < -15) ship.y = 565;
      else if (ship.y > 565) ship.y = -15;

      // Shooting trigger logic
      if (ship.shootCooldown > 0) ship.shootCooldown--;

      if (keysRef.current.shoot && ship.shootCooldown === 0) {
        playAstroidSound('laser');

        // Check weapon active powerups
        const hasTriple = tripleShotExpiryTime.current > now;
        const hasRapid = rapidFireExpiryTime.current > now;

        const currentCooldown = hasRapid ? 4 : 14;
        ship.shootCooldown = currentCooldown;

        const shootLaser = (ang: number) => {
          bulletsRef.current.push({
            x: ship.x + Math.cos(ship.angle) * 18,
            y: ship.y + Math.sin(ship.angle) * 18,
            vx: Math.cos(ang) * 6.5 + ship.vx,
            vy: Math.sin(ang) * 6.5 + ship.vy,
            life: 65
          });
        };

        if (hasTriple) {
          shootLaser(ship.angle);
          shootLaser(ship.angle - 0.28);
          shootLaser(ship.angle + 0.28);
        } else {
          shootLaser(ship.angle);
        }
      }

      // Draw Glowing Player Ship
      ctx.strokeStyle = '#f43f5e';
      ctx.lineWidth = 2.5;
      ctx.fillStyle = '#1e1e1e';
      ctx.beginPath();
      // Draw standard sleek spacecraft vector paths
      ctx.moveTo((ship.x + Math.cos(ship.angle) * 18) * scaleX, (ship.y + Math.sin(ship.angle) * 18) * scaleY);
      ctx.lineTo((ship.x + Math.cos(ship.angle + 2.5) * 13) * scaleX, (ship.y + Math.sin(ship.angle + 2.5) * 13) * scaleY);
      ctx.lineTo((ship.x + Math.cos(ship.angle + Math.PI) * 5) * scaleX, (ship.y + Math.sin(ship.angle + Math.PI) * 5) * scaleY);
      ctx.lineTo((ship.x + Math.cos(ship.angle - 2.5) * 13) * scaleX, (ship.y + Math.sin(ship.angle - 2.5) * 13) * scaleY);
      ctx.closePath();
      ctx.shadowColor = '#f43f5e';
      ctx.shadowBlur = 8 * scaleX;
      ctx.fill();
      ctx.stroke();
      ctx.shadowBlur = 0; // reset

      // Power Up glowing halo representation
      if (tripleShotExpiryTime.current > now || rapidFireExpiryTime.current > now) {
        ctx.strokeStyle = 'rgba(56, 189, 248, 0.5)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(ship.x * scaleX, ship.y * scaleY, 24 * scaleX, 0, Math.PI * 2);
        ctx.stroke();
      }

      // 2. Update Bullets position
      bulletsRef.current = bulletsRef.current.map(b => {
        b.x += b.vx;
        b.y += b.vy;
        b.life--;
        
        // Wrap screen
        if (b.x < 0) b.x = 800;
        else if (b.x > 800) b.x = 0;
        if (b.y < 0) b.y = 550;
        else if (b.y > 550) b.y = 0;

        // Custom render laser bullets
        ctx.fillStyle = '#fb7185';
        ctx.beginPath();
        ctx.arc(b.x * scaleX, b.y * scaleY, 2.5 * scaleX, 0, Math.PI * 2);
        ctx.fill();

        return b;
      }).filter(b => b.life > 0);

      // 3. Spawning UFO enemies occasionally
      let ufoSpawnChance = 0.0018;
      if (difficulty === 'hard') ufoSpawnChance = 0.0035;
      if (difficulty === 'extreme') ufoSpawnChance = 0.0075; // UFOs attack relentlessly!

      if (Math.random() < ufoSpawnChance && ufosRef.current.length < 2) {
        const uax = Math.random() < 0.5 ? 0 : 800;
        const uay = Math.random() * 500;
        ufosRef.current.push({
          x: uax,
          y: uay,
          vx: (uax === 0 ? 1 : -1) * (1.0 + Math.random() * 1.5),
          vy: (Math.random() - 0.5) * 0.8,
          radius: 14,
          shootCooldown: 40 + Math.random() * 45
        });
      }

      // Update UFO ships and bullets
      ufosRef.current = ufosRef.current.map(u => {
        u.x += u.vx;
        u.y += u.vy;

        // Border wrap ufo elements
        if (u.x < -20) u.x = 820;
        else if (u.x > 820) u.x = -20;

        // AI Shoots spacecraft
        u.shootCooldown--;
        if (u.shootCooldown <= 0) {
          u.shootCooldown = 90 + Math.random() * 80;

          // Align projectile towards player
          const dx = ship.x - u.x;
          const dy = ship.y - u.y;
          const dist = Math.sqrt(dx * dx + dy * dy);
          
          let speedFactor = 3.5;
          if (difficulty === 'extreme') speedFactor = 5.2;

          if (dist > 10) {
            enemyBulletsRef.current.push({
              x: u.x,
              y: u.y,
              vx: (dx / dist) * speedFactor,
              vy: (dy / dist) * speedFactor,
              life: 100,
              fromUfo: true
            });
          }
        }

        // Draw glowing alien UFO saucers
        ctx.strokeStyle = '#a855f7';
        ctx.fillStyle = '#221c2c';
        ctx.lineWidth = 2 * scaleX;
        ctx.beginPath();
        ctx.ellipse(u.x * scaleX, u.y * scaleY, 14 * scaleX, 7 * scaleY, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        // Dome shape cap
        ctx.beginPath();
        ctx.arc(u.x * scaleX, (u.y - 3) * scaleY, 5 * scaleX, Math.PI, 0);
        ctx.fillStyle = '#c084fc';
        ctx.fill();

        return u;
      });

      // Update Enemy Alien space laser shots
      enemyBulletsRef.current = enemyBulletsRef.current.map(b => {
        b.x += b.vx;
        b.y += b.vy;
        b.life--;

        ctx.fillStyle = '#c084fc';
        ctx.shadowColor = '#a855f7';
        ctx.shadowBlur = 4 * scaleX;
        ctx.beginPath();
        ctx.arc(b.x * scaleX, b.y * scaleY, 3 * scaleX, 0, Math.PI * 2);
        ctx.fill();
        ctx.shadowBlur = 0;

        // Collision bullet against Ship
        const dx = b.x - ship.x;
        const dy = b.y - ship.y;
        const dist = Math.sqrt(dx * dx + dy * dy);
        
        if (dist < 15 && inGame) {
          b.life = 0; // dissolve Bullet
          spawnExplosionParticles(ship.x, ship.y, 15, '#fb7185');
          playAstroidSound('shield');

          const nextShields = shieldsRef.current - 1;
          setShields(nextShields);
          shieldsRef.current = nextShields;

          if (nextShields <= 0) {
            concludeActiveCombatMode(false);
          }
        }

        return b;
      }).filter(b => b.life > 0);

      // 4. Update Asteroids positions and shapes
      asteroidsRef.current = asteroidsRef.current.map(ast => {
        ast.x += ast.vx;
        ast.y += ast.vy;

        // Boundary wrap asteroids wrapping mechanics
        if (ast.x < -ast.radius) ast.x = 800 + ast.radius;
        else if (ast.x > 800 + ast.radius) ast.x = -ast.radius;

        if (ast.y < -ast.radius) ast.y = 550 + ast.radius;
        else if (ast.y > 550 + ast.radius) ast.y = -ast.radius;

        // Draw Asteroids vectors
        ctx.strokeStyle = ast.isHeart ? '#ff758f' : '#cbd5e1';
        ctx.fillStyle = ast.isHeart ? 'rgba(255, 117, 143, 0.05)' : 'rgba(255, 255, 255, 0.02)';
        ctx.lineWidth = 1.8 * scaleX;

        ctx.beginPath();
        if (ast.isHeart) {
          // Heart shape coordinate drawing
          const hx = ast.x * scaleX;
          const hy = ast.y * scaleY;
          const size = ast.radius * 1.1 * scaleX;

          ctx.moveTo(hx, hy - size / 4);
          ctx.bezierCurveTo(hx - size / 2, hy - size, hx - size, hy - size / 2, hx, hy + size);
          ctx.bezierCurveTo(hx + size, hy - size / 2, hx + size / 2, hy - size, hx, hy - size / 4);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
        } else {
          // Standard jagged asteroid nodes
          for (let j = 0; j < ast.vertices; j++) {
            const angle = (j / ast.vertices) * Math.PI * 2;
            const r = ast.radius * ast.sidesOffsets[j];
            const px = (ast.x + Math.cos(angle) * r) * scaleX;
            const py = (ast.y + Math.sin(angle) * r) * scaleY;
            if (j === 0) ctx.moveTo(px, py);
            else ctx.lineTo(px, py);
          }
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
        }

        // Collision Asteroid against Spacecraft
        const dx = ast.x - ship.x;
        const dy = ast.y - ship.y;
        const dist = Math.sqrt(dx * dx + dy * dy);

        if (dist < (ast.radius + 12) && inGame) {
          // Destroy asteroid and deduct shields
          spawnExplosionParticles(ast.x, ast.y, 20, '#ff758f');
          playAstroidSound('shield');

          const nextShields = shieldsRef.current - 1;
          setShields(nextShields);
          shieldsRef.current = nextShields;

          // Splitting logic
          asteroidsRef.current = asteroidsRef.current.filter(a => a.id !== ast.id);
          if (ast.radius > 16) {
            asteroidsRef.current.push(createAsteroid(ast.x - 12, ast.y, ast.radius/2));
            asteroidsRef.current.push(createAsteroid(ast.x + 12, ast.y, ast.radius/2));
          }

          if (nextShields <= 0) {
            concludeActiveCombatMode(false);
          }
        }

        return ast;
      });

      // 5. Laser Bullets vs Asteroids
      bulletsRef.current.forEach(bullet => {
        asteroidsRef.current.forEach(ast => {
          const dx = bullet.x - ast.x;
          const dy = bullet.y - ast.y;
          const dist = Math.sqrt(dx * dx + dy * dy);

          if (dist < ast.radius + 4) {
            bullet.life = 0; // dissolve bullet
            spawnExplosionParticles(ast.x, ast.y, 22, ast.isHeart ? '#ff758f' : '#94a3b8');
            playAstroidSound('boom');

            // Save telemetry
            setStatistics(prev => {
              const u = { ...prev, asteroidsDestroyed: prev.asteroidsDestroyed + 1 };
              localStorage.setItem('love_astroid_stats_v2', JSON.stringify(u));
              return u;
            });

            // Earn Score points
            const pointsGained = ast.radius > 24 ? 100 : ast.radius > 16 ? 150 : 250;
            const nextScore = scoreRef.current + pointsGained;
            setScore(nextScore);
            scoreRef.current = nextScore;

            // Trigger PowerUp Drop rates (18% chances)
            if (Math.random() < 0.18) {
              const types: ('triple' | 'rapid' | 'shield' | 'bomb')[] = ['triple', 'rapid', 'shield', 'bomb'];
              const chosenType = types[Math.floor(Math.random() * types.length)];
              powerUpsRef.current.push({
                id: Math.random() + Date.now(),
                x: ast.x,
                y: ast.y,
                vx: (Math.random() - 0.5) * 0.8,
                vy: (Math.random() - 0.5) * 0.8,
                type: chosenType,
                radius: 11,
                life: 380 // lasts few seconds floating
              });
            }

            // Slice/Split asteroid or fully eliminate it
            asteroidsRef.current = asteroidsRef.current.filter(a => a.id !== ast.id);
            if (ast.radius > 17) {
              asteroidsRef.current.push(createAsteroid(ast.x - 10, ast.y - 10, ast.radius * 0.55));
              asteroidsRef.current.push(createAsteroid(ast.x + 10, ast.y + 10, ast.radius * 0.55));
            }

            // Winning Condition check
            if (asteroidsRef.current.length === 0 && ufosRef.current.length === 0) {
              concludeActiveCombatMode(true);
            }
          }
        });

        // Bullets vs Hostile UFOs
        ufosRef.current.forEach(ufo => {
          const dx = bullet.x - ufo.x;
          const dy = bullet.y - ufo.y;
          const dist = Math.sqrt(dx * dx + dy * dy);

          if (dist < ufo.radius + 5) {
            bullet.life = 0;
            spawnExplosionParticles(ufo.x, ufo.y, 25, '#c084fc');
            playAstroidSound('win');

            // Save statistics
            setStatistics(prev => {
              const u = { ...prev, ufosKilled: prev.ufosKilled + 1 };
              localStorage.setItem('love_astroid_stats_v2', JSON.stringify(u));
              return u;
            });

            // Earn Score points
            const nextScore = scoreRef.current + 500;
            setScore(nextScore);
            scoreRef.current = nextScore;

            ufosRef.current = ufosRef.current.filter(u => u !== ufo);

            if (asteroidsRef.current.length === 0 && ufosRef.current.length === 0) {
              concludeActiveCombatMode(true);
            }
          }
        });
      });

      // 6. Update Floating PowerUps picking up mechanisms
      powerUpsRef.current = powerUpsRef.current.map(p => {
        p.x += p.vx;
        p.y += p.vy;
        p.life--;

        // Bounce box boundary
        if (p.x < 10 || p.x > 790) p.vx = -p.vx;
        if (p.y < 10 || p.y > 540) p.vy = -p.vy;

        // Draw glowing floating powerups icons (T, R, S, B)
        let glowColor = '#38bdf8';
        let symb = '⚡';
        if (p.type === 'triple') { glowColor = '#fbbf24'; symb = 'T'; }
        else if (p.type === 'rapid') { glowColor = '#a855f7'; symb = 'R'; }
        else if (p.type === 'shield') { glowColor = '#fb7185'; symb = 'S'; }
        else if (p.type === 'bomb') { glowColor = '#10b981'; symb = 'B'; }

        ctx.fillStyle = glowColor;
        ctx.shadowColor = glowColor;
        ctx.shadowBlur = 10 * scaleX;
        ctx.beginPath();
        ctx.arc(p.x * scaleX, p.y * scaleY, p.radius * scaleX, 0, Math.PI * 2);
        ctx.fill();
        ctx.shadowBlur = 0;

        ctx.fillStyle = '#09090b';
        ctx.font = `black font-sans ${10 * scaleX}px sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(symb, p.x * scaleX, p.y * scaleY);

        // Picking up COLLISION
        const dx = p.x - ship.x;
        const dy = p.y - ship.y;
        const dist = Math.sqrt(dx * dx + dy * dy);

        if (dist < 22) {
          p.life = 0; // consume powerup!
          playAstroidSound('powerup');

          if (p.type === 'triple') {
            tripleShotExpiryTime.current = Date.now() + 10000;
          } else if (p.type === 'rapid') {
            rapidFireExpiryTime.current = Date.now() + 10000;
          } else if (p.type === 'shield') {
            const nextShields = Math.min(5, shieldsRef.current + 1);
            setShields(nextShields);
            shieldsRef.current = nextShields;
          } else if (p.type === 'bomb') {
            // DETONATE SHOCKWAVE BOMB - Explode all asteroids currently on screen!
            asteroidsRef.current.forEach(ast => {
              spawnExplosionParticles(ast.x, ast.y, 14, ast.isHeart ? '#ff758f' : '#94a3b8');
              const nextScore = scoreRef.current + 100;
              setScore(nextScore);
              scoreRef.current = nextScore;
            });
            asteroidsRef.current = [];
            ufosRef.current = [];
            playAstroidSound('boom');

            setTimeout(() => {
              if (inGame) concludeActiveCombatMode(true);
            }, 600);
          }
        }

        return p;
      }).filter(p => p.life > 0);

      // 7. Update Explosion Particles representation
      particlesRef.current = particlesRef.current.map(p => {
        p.x += p.vx;
        p.y += p.vy;
        p.life--;

        ctx.fillStyle = p.color || '#ff4d4d';
        ctx.beginPath();
        ctx.arc(p.x * scaleX, p.y * scaleY, Math.max(0.5, (p.life / 30) * 2.5) * scaleX, 0, Math.PI * 2);
        ctx.fill();

        return p;
      }).filter(p => p.life > 0);

      animId = requestAnimationFrame(gameLoopUpdate);
    };

    animId = requestAnimationFrame(gameLoopUpdate);
    return () => cancelAnimationFrame(animId);
  }, [inGame, difficulty]);

  // Conclude active session logic
  const concludeActiveCombatMode = (isVictory: boolean) => {
    setInGame(false);

    let payout = 0;
    let msg = '';
    let typeOutcome: 'VICTORY' | 'DEFEAT' = 'DEFEAT';

    if (isVictory) {
      playAstroidSound('win');
      payout = bet * 3; // Massive 3x bet payout reward ratios!
      const latestEscrow = parseFloat(localStorage.getItem('love_astroid_escrow_v1') || '0');
      saveEscrow(payout + latestEscrow);
      msg = `🌌 Victory! Core Arena fully cleared. High impact award multiplier of +3x earned! Credited +${payout.toLocaleString()} $LOVE to Savings Vault!`;
      typeOutcome = 'VICTORY';
    } else {
      playAstroidSound('lose');
      msg = `💀 Spaceship Destroyed! Better luck next time. Game score: ${scoreRef.current}`;
    }

    setOutcomeMessage(msg);
    setPayoutAmount(payout);

    // Record Statistics data
    setStatistics(prev => {
      const isRecord = scoreRef.current > prev.highscore;
      const parsedPlays = prev.plays + 1;
      const parsedWagered = prev.totalWagered + bet;
      const parsedWon = prev.totalWon + payout;

      const log: AstroidHistoryLog = {
        id: `${Date.now()}-${Math.random()}`,
        bet,
        outcome: payout > 0 ? 'VICTORY' : 'DEFEAT',
        score: scoreRef.current,
        won: payout,
        time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })
      };

      const u = {
        plays: parsedPlays,
        highscore: isRecord ? scoreRef.current : prev.highscore,
        totalWon: parsedWon,
        totalWagered: parsedWagered,
        asteroidsDestroyed: prev.asteroidsDestroyed,
        ufosKilled: prev.ufosKilled,
        history: [log, ...prev.history].slice(0, 45)
      };

      localStorage.setItem('love_astroid_stats_v2', JSON.stringify(u));
      return u;
    });
  };

  const startDoubleOrNothing = () => {
    if (escrow <= 0) {
      setErrorMsg("No accrued profits in your Escrow vault to double! Clear the asteroid fields first.");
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
    playAstroidSound('click');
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

    const savedStats = localStorage.getItem('love_astroid_double_stats_v1');
    let currentD = { played: 0, wins: 0 };
    if (savedStats) {
      try { currentD = JSON.parse(savedStats); } catch (e) {}
    }

    if (isWin) {
      playAstroidSound('win');
      const nextEscrow = escrow * 2;
      saveEscrow(nextEscrow);
      const nextD = { played: currentD.played + 1, wins: currentD.wins + 1 };
      setDoubleStats(nextD);
      localStorage.setItem('love_astroid_double_stats_v1', JSON.stringify(nextD));
    } else {
      playAstroidSound('lose');
      saveEscrow(0);
      const nextD = { played: currentD.played + 1, wins: currentD.wins };
      setDoubleStats(nextD);
      localStorage.setItem('love_astroid_double_stats_v1', JSON.stringify(nextD));
    }
  };

  const shareAsteroidsTweet = () => {
    playAstroidSound('click');
    let msg = `Ripping through deep space in ASTROID LOVE! 🚀 Cleared fields on EXTREME HARD MODE and hit highscores on LOVECOINNETWORK.COM today! #XRPL #HyperCasino ✨`;
    const shareUrl = `https://twitter.com/intent/tweet?text=${encodeURIComponent(msg)}`;
    window.open(shareUrl, '_blank');
  };

  const clearStats = () => {
    const zeroStats = {
      plays: 0,
      highscore: 0,
      totalWagered: 0,
      totalWon: 0,
      asteroidsDestroyed: 0,
      ufosKilled: 0,
      history: []
    };
    setStatistics(zeroStats);
    localStorage.setItem('love_astroid_stats_v2', JSON.stringify(zeroStats));
  };

  const profitLoss = statistics.totalWon - statistics.totalWagered;
  const overallProfitable = profitLoss >= 0;

  return (
    <div className={`w-full ${isFullScreen ? 'fixed inset-0 z-[9999] bg-black/95 flex flex-col items-center justify-center p-6 backdrop-blur-xl' : 'relative'}`}>
      
      {/* EXTREMELY WIDE BENTO SPLIT-GRID (col-span-8 and col-span-4) */}
      <div className={`grid grid-cols-1 lg:grid-cols-12 gap-6 items-start w-full ${isFullScreen ? 'max-w-7xl' : ''}`}>
        
        {/* LEFT COLUMN: ACTIVE BATTLE CANVS CONSOLE (col-span-8) */}
        <div className="lg:col-span-8 space-y-4 text-center">
          
          <div className="glass-panel rounded-[2rem] bg-zinc-950/70 border border-white/5 p-6 relative flex flex-col items-center shadow-2xl">
            
            {/* Header controls bar */}
            <div className="w-full flex justify-between items-center mb-4 pb-3 border-b border-whites/5">
              <div className="text-left">
                <span className="text-[9px] text-pink-400 font-black uppercase tracking-widest block leading-none">DEEP SPACE ARENA</span>
                <h3 className="text-xl font-extrabold text-white mt-1 uppercase">BATTLEFIELD</h3>
              </div>
              
              <div className="flex items-center gap-2">
                {/* Full screen triggers */}
                <button
                  onClick={() => setIsFullScreen(!isFullScreen)}
                  className="p-2 bg-zinc-900 border border-white/10 hover:bg-zinc-800 text-zinc-300 hover:text-white rounded-xl cursor-pointer transition-all shrink-0"
                  title="Toggle Fullscreen"
                >
                  {isFullScreen ? <Minimize size={14} /> : <Maximize size={14} />}
                </button>

                <button
                  onClick={onOpenDonation}
                  className="px-3 py-1.5 bg-emerald-500/10 border border-emerald-500/20 hover:bg-emerald-500/25 transition-all text-[9.5px] font-black text-emerald-450 uppercase tracking-widest rounded-xl cursor-pointer"
                >
                  Swap UnionCoin
                </button>
              </div>
            </div>

            {/* Error messaging bar */}
            {errorMsg && (
              <div className="w-full p-4 bg-rose-500/10 border border-rose-500/15 rounded-2xl text-rose-450 font-bold text-xs mb-3 text-center active:scale-98 leading-normal animate-in slide-in-from-top-3">
                {errorMsg}
              </div>
            )}

            {/* Success message popup bar */}
            {infoMsg && (
              <div className="w-full p-4 bg-emerald-500/10 border border-emerald-500/15 rounded-2xl text-emerald-400 font-bold text-xs mb-3 text-center active:scale-98 leading-normal animate-in zoom-in-95">
                {infoMsg}
              </div>
            )}

            {/* Space battlefield interactive heads up metrics */}
            <div className="w-full flex justify-between items-center px-1.5 mb-3 text-[10px] text-zinc-400 font-extrabold uppercase tracking-widest">
              <div className="flex items-center gap-1.5 bg-zinc-900 border border-white/5 px-3 py-1.5 rounded-xl">
                <Shield size={11} className="text-rose-400" fill="currentColor" />
                <span className="text-zinc-500">Shields:</span>
                <span className="text-rose-400 font-bold flex gap-0.5">
                  {Array.from({ length: Math.max(0, shields) }).map((_, i) => (
                    <span key={i}>♥</span>
                  ))}
                  {shields <= 0 && <span className="text-red-500 font-black">DEAD</span>}
                </span>
              </div>

              {/* Weapon displays indicator bar */}
              <div className="flex gap-2">
                {activeTripleTime > 0 && (
                  <span className="px-2 py-1 bg-amber-500/10 border border-amber-500/20 text-amber-500 rounded-lg text-[8px] font-black tracking-widest animate-pulse">TRIPLE SHOT: {activeTripleTime}S</span>
                )}
                {activeRapidTime > 0 && (
                  <span className="px-2 py-1 bg-purple-500/10 border border-purple-500/20 text-purple-400 rounded-lg text-[8px] font-black tracking-widest animate-pulse">RAPID: {activeRapidTime}S</span>
                )}
              </div>

              <div className="flex items-center gap-1.5 bg-zinc-900 border border-white/5 px-3 py-1.5 rounded-xl">
                <span className="text-zinc-500">Score:</span>
                <span className="text-teal-400 font-mono font-black">{score}</span>
              </div>
            </div>

            {/* Dynamic Battle Canvas (800x550) */}
            <canvas
              ref={canvasRef}
              width={800}
              height={550}
              className="w-full aspect-[800/550] bg-zinc-950 border border-white/5 rounded-2xl relative shadow-2xl"
            />

            {/* Mobile Touch controls fields overlay */}
            {inGame && (
              <div className="w-full grid grid-cols-4 gap-2 mt-4 select-none">
                <button
                  onMouseDown={() => handleMobileControl('left', true)}
                  onMouseUp={() => handleMobileControl('left', false)}
                  onTouchStart={(e) => { e.preventDefault(); handleMobileControl('left', true); }}
                  onTouchEnd={(e) => { e.preventDefault(); handleMobileControl('left', false); }}
                  className="py-3.5 bg-zinc-900 border border-white/5 text-zinc-300 rounded-xl flex items-center justify-center cursor-pointer active:bg-zinc-800 select-none touch-none"
                >
                  <ArrowLeft size={16} />
                </button>
                <button
                  onMouseDown={() => handleMobileControl('thrust', true)}
                  onMouseUp={() => handleMobileControl('thrust', false)}
                  onTouchStart={(e) => { e.preventDefault(); handleMobileControl('thrust', true); }}
                  onTouchEnd={(e) => { e.preventDefault(); handleMobileControl('thrust', false); }}
                  className="py-3.5 bg-zinc-900 border border-white/5 text-zinc-300 rounded-xl flex items-center justify-center cursor-pointer active:bg-zinc-800 select-none touch-none"
                >
                  <ArrowUp size={16} />
                </button>
                <button
                  onMouseDown={() => handleMobileControl('right', true)}
                  onMouseUp={() => handleMobileControl('right', false)}
                  onTouchStart={(e) => { e.preventDefault(); handleMobileControl('right', true); }}
                  onTouchEnd={(e) => { e.preventDefault(); handleMobileControl('right', false); }}
                  className="py-3.5 bg-zinc-900 border border-white/5 text-zinc-300 rounded-xl flex items-center justify-center cursor-pointer active:bg-zinc-800 select-none touch-none"
                >
                  <ArrowRight size={16} />
                </button>
                <button
                  onMouseDown={() => handleMobileControl('shoot', true)}
                  onMouseUp={() => handleMobileControl('shoot', false)}
                  onTouchStart={(e) => { e.preventDefault(); handleMobileControl('shoot', true); }}
                  onTouchEnd={(e) => { e.preventDefault(); handleMobileControl('shoot', false); }}
                  className="py-3.5 bg-rose-600 border border-rose-500/10 text-white rounded-xl flex items-center justify-center cursor-pointer active:bg-rose-500 text-xs font-black tracking-widest uppercase select-none touch-none"
                >
                  LASERS
                </button>
              </div>
            )}

            {/* Victory / Defeat HUD blocks */}
            {outcomeMessage && (
              <div className="mt-4 w-full p-4.5 bg-rose-500/10 border border-rose-500/15 rounded-2xl flex flex-col items-center justify-center animate-in zoom-in-95 text-center select-none leading-relaxed">
                <p className="text-[8px] text-rose-450 font-black uppercase tracking-widest">{payoutAmount > 0 ? '🏆 CHAMPION MULTIPLIER DETONATED' : '💀 SPACECRAFT DEFEATED'}</p>
                <p className="text-xs text-white font-black mt-1 uppercase max-w-sm">
                  {outcomeMessage}
                </p>
                {payoutAmount > 0 && (
                  <p className="text-lg font-black text-rose-455 mt-2 font-mono">
                    +{payoutAmount.toLocaleString()} $LOVE
                  </p>
                )}

                <div className="flex gap-2.5 mt-4">
                  <button
                    onClick={startGame}
                    className="flex items-center gap-1.5 px-4.5 py-2 bg-rose-600 hover:bg-rose-500 rounded-xl text-[10px] font-black uppercase text-white tracking-widest cursor-pointer transition-all"
                  >
                    <RotateCcw size={11} /> Play Again
                  </button>
                  <button
                    onClick={shareAsteroidsTweet}
                    className="flex items-center gap-1.5 px-4 py-2 bg-zinc-900 hover:bg-zinc-800 border border-white/5 rounded-xl text-[10px] font-black uppercase text-zinc-350 tracking-widest cursor-pointer transition-all"
                  >
                    <Twitter size={11} fill="currentColor" /> Tweet Stats
                  </button>
                </div>
              </div>
            )}

            {/* Double down inside felt */}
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

            {/* Active control console stations */}
            <div className="mt-6 w-full pt-6 border-t border-white/5 flex flex-col md:flex-row md:items-center justify-between gap-4">
              
              {/* Betting wager inputs */}
              <div className="text-left space-y-1 md:w-1/3">
                <span className="text-[8px] text-zinc-550 font-black uppercase tracking-wider block">Wager Amount / Fight:</span>
                <div className="bg-zinc-950 border border-white/5 rounded-2xl p-2 px-3.5 flex items-center justify-between w-full">
                  <input
                    type="number"
                    min={100}
                    step={100}
                    disabled={inGame}
                    value={bet}
                    onChange={(e) => setBet(Math.max(100, parseInt(e.target.value) || 0))}
                    className="bg-transparent text-white font-mono font-black text-sm outline-none w-20"
                  />
                  <div className="flex gap-1">
                    <button
                      onClick={() => setBet(b => Math.max(100, b - 500))}
                      disabled={inGame}
                      className="px-2 py-0.5 bg-zinc-900 border border-white/5 text-[8px] font-black text-zinc-400 rounded hover:text-white"
                    >
                      -500
                    </button>
                    <button
                      onClick={() => setBet(b => b + 500)}
                      disabled={inGame}
                      className="px-2 py-0.5 bg-zinc-900 border border-white/5 text-[8px] font-black text-zinc-400 rounded hover:text-white"
                    >
                      +500
                    </button>
                  </div>
                </div>
              </div>

              {/* Escrow Accumulator Console */}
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

              {/* Trigger CTAs */}
              <button
                onClick={startGame}
                disabled={inGame}
                className="py-4 md:px-8 bg-gradient-to-r from-rose-600 to-pink-600 hover:brightness-110 active:scale-95 disabled:pointer-events-none disabled:opacity-40 transition-all text-white rounded-2xl text-xs font-black uppercase tracking-widest shadow-lg shadow-rose-500/10 cursor-pointer"
              >
                <span>INITIATE SPACE COMBAT</span>
              </button>

            </div>

          </div>

          {/* Difficulty modulators buttons bar */}
          <div className="glass-panel text-left p-5 rounded-3xl bg-zinc-950/40 border border-white/5 flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div>
              <span className="text-[9px] text-rose-455 font-black uppercase tracking-widest block mb-1">🎮 COMBAT DIFFICULTY MODULATOR</span>
              <p className="text-[10px] text-zinc-400 leading-normal max-w-md">
                Select your combat configurations. Changing modes alters shield counts, alien UFO spawning intervals, and debris split velocities.
              </p>
            </div>
            <div className="flex gap-1 bg-zinc-950/95 p-1 rounded-xl border border-white/5 h-11 items-center shrink-0">
              {(['easy', 'normal', 'hard', 'extreme'] as DifficultyMode[]).map((mode) => (
                <button
                  key={mode}
                  disabled={inGame}
                  onClick={() => changeDifficulty(mode)}
                  className={`px-3 py-1.5 text-[8.5px] font-black uppercase tracking-wider rounded-lg transition-all cursor-pointer ${
                    difficulty === mode
                      ? mode === 'extreme' 
                        ? 'bg-red-655 text-red-100 shadow-lg shadow-red-655/15' 
                        : 'bg-rose-600 text-white shadow-md'
                      : 'text-zinc-500 hover:text-zinc-300 disabled:opacity-40'
                  }`}
                >
                  {mode === 'extreme' ? '🔥 EXTREME' : mode}
                </button>
              ))}
            </div>
          </div>

        </div>

        {/* RIGHT COLUMN: COHESIVE DIAGNOSTICS TELEMETRY PANEL (col-span-4) */}
        <div className="lg:col-span-4 space-y-6">
          
          {/* Section: Official Asteroid Rules */}
          <div className="glass-panel rounded-[2rem] p-6 bg-zinc-950/40 border-white/5 text-left">
            <div className="flex items-center gap-2.5 mb-4 pb-3 border-b border-white/5">
              <Sparkles size={18} className="text-pink-400" />
              <h3 className="text-sm font-black uppercase text-white tracking-widest leading-none mt-0.5">Combat Rules</h3>
            </div>
            
            <p className="text-[11px] text-zinc-500 leading-relaxed mb-4">
              Defend the perimeter against incoming space debris and alien UFOs. Accumulate score points and survive to secure maximum payout multipliers.
            </p>

            <div className="space-y-4">
              <div className="p-3 bg-zinc-950/60 rounded-xl border border-white/5 text-[10px] text-zinc-400 space-y-2">
                <div className="flex justify-between">
                  <span>Standard Multipliers:</span>
                  <span className="font-bold text-white">Up to 10x max multiplier</span>
                </div>
                <div className="flex justify-between">
                  <span>Extreme Mode increase:</span>
                  <span className="font-bold text-red-500">2.5x hazard multiplier</span>
                </div>
                <div className="flex justify-between">
                  <span>Powerups Available:</span>
                  <span className="font-bold text-cyan-400">Triple Shot • Rapid Fire</span>
                </div>
                <div className="flex justify-between">
                  <span>Defensive Shields:</span>
                  <span className="font-bold text-teal-400">3 Charges per flyby</span>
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
                <p className="text-sm font-bold text-white font-mono mt-0.5">{statistics.plays}</p>
              </div>
              <div className="bg-zinc-950/40 border border-white/5 p-2 rounded-xl">
                <p className="text-[8px] text-zinc-650 font-bold uppercase tracking-widest">Highscore</p>
                <p className="text-sm font-teal-400 font-bold text-teal-400 font-mono mt-0.5">
                  {statistics.highscore.toLocaleString()}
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
              <span className="text-[9px] text-zinc-500 font-extrabold uppercase tracking-widest block mb-1">Advanced Space Diagnostics</span>

              <div className="flex justify-between items-center bg-zinc-950/20 p-2 rounded-lg border border-white/5">
                <span className="text-zinc-500 font-bold uppercase">Debris Cleared:</span>
                <span className="font-mono font-bold text-amber-500">{statistics.asteroidsDestroyed} Cores</span>
              </div>
              <div className="flex justify-between items-center bg-zinc-950/20 p-2 rounded-lg border border-white/5">
                <span className="text-zinc-500 font-bold uppercase">UFO Saucers Slain:</span>
                <span className="font-mono font-bold text-white">{statistics.ufosKilled} UFOs</span>
              </div>
              <div className="flex justify-between items-center bg-zinc-950/20 p-2 rounded-lg border border-white/5">
                <span className="text-zinc-500 font-bold uppercase">Combat Difficulty:</span>
                <span className="font-mono font-bold text-rose-450 uppercase">{difficulty}</span>
              </div>
              <div className="flex justify-between items-center bg-zinc-950/20 p-2 rounded-lg border border-white/5">
                <span className="text-zinc-500 font-bold uppercase">Active Weapon Multiplier:</span>
                <span className="font-semibold text-cyan-400 font-mono">{activeTripleTime > 0 ? 'TRIPLE SHOT' : activeRapidTime > 0 ? 'RAPID FIRE' : 'STANDARD'}</span>
              </div>
            </div>

          </div>

          {/* Section: Combat history list */}
          <div className="glass-panel rounded-[2rem] p-6 bg-zinc-950/40 border-white/5 text-left">
            <div className="flex items-center gap-2.5 mb-4 pb-3 border-b border-white/5">
              <History size={15} className="text-rose-450" />
              <h3 className="text-xs font-black uppercase text-white tracking-widest mt-0.5 leading-none">Combat Log</h3>
            </div>

            {statistics.history.length === 0 ? (
              <div className="text-center py-6 text-zinc-650 text-[10px] uppercase font-black tracking-widest">
                No battles recorded
              </div>
            ) : (
              <div className="space-y-2 max-h-48 overflow-y-auto pr-1" style={{ scrollbarWidth: 'none' }}>
                {statistics.history.map((log) => (
                  <div key={log.id} className="flex justify-between items-center bg-zinc-950/25 p-2 rounded-xl border border-white/5 hover:bg-zinc-950/50 transition-colors">
                    <div className="text-left">
                      <p className="text-[9px] font-black text-zinc-200 uppercase tracking-tight">WAGER: {log.bet.toLocaleString()} $LOVE</p>
                      <p className={`text-[7px] font-black uppercase tracking-wider ${
                        log.won > 0 ? 'text-emerald-450' : 'text-zinc-550'
                      }`}>SCORE: {log.score} • {log.outcome}</p>
                    </div>
                    <div className="text-right">
                      <p className={`text-[10px] font-black font-mono leading-none ${log.won > 0 ? 'text-emerald-400' : 'text-zinc-555'}`}>
                        {log.won > 0 ? `+${log.won.toLocaleString()}` : '0'}
                      </p>
                      <p className="text-[7.5px] text-zinc-500 font-semibold mt-1 uppercase font-mono">{log.time}</p>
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
