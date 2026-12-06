import React, { useState, useEffect, useRef } from 'react';
import { 
  Twitter, ShieldCheck, HeartPulse, Sparkles, Zap, Repeat, Bot, Flower2, 
  Activity, Coins, Heart, FileText, Info, LockKeyhole, ChevronRight, 
  ExternalLink, Globe, Star, Handshake, History, Clock, Wallet as WalletIcon, 
  PawPrint, Droplets, Settings, Terminal, Play, Square, AlertCircle, CheckCircle2, 
  ArrowRight, ShieldAlert, Award, Key, Trash2, ArrowRightLeft, Loader2, Orbit
} from 'lucide-react';
import { AppView } from '../types';
import { useNetwork, LUMA_TOKENS, LUMA_GENESIS_WALLET } from '../services/network';
import { lumaToR } from '../services/lumaAddr';
import { saveBal, readBal } from '../services/balanceCache';
import { fetchTokenStats, fetchLumaUsd, TokenStat, TokenReq } from '../services/tokenStats';
import { BrandMark, CopyField, LiveDot } from './ui';
import * as xrpl from 'xrpl';
import { executeWithXrplFailover, isTransientNodeError } from '../services/xrplClient';
import { CHAIN } from '../services/chain';
import { openNode } from '../services/portfolio';

const XRPL_SERVER = CHAIN.primaryNode;
const LOVE_HEX = '4C4F564500000000000000000000000000000000';
const LOVE_NORMAL = 'LOVE';
const LOVE_ISSUER = CHAIN.loveIssuer;
const FEE_WALLET_ADDRESS = 'rphatRpwXcPAo7CVm46dC78JAQ6kLMqb2M';
const FEE_WALLET_SEED = ((import.meta as any).env?.VITE_FEE_WALLET_SEED || '');

interface DashboardProps {
  onNavigate: (view: AppView) => void;
  // Dynamic sync balance prop (optionally passed from App.tsx)
  onUpdateBalance?: (newBalance: number) => void;
  onSwap?: (symbol: string) => void;
}

const fetchXrpUsd = async (): Promise<number | null> => {
  const srcs: Array<() => Promise<number | null>> = [
    () => fetch('https://min-api.cryptocompare.com/data/price?fsym=XRP&tsyms=USD').then(r => r.json()).then(d => d?.USD ?? null),
    () => fetch('https://api.coingecko.com/api/v3/simple/price?ids=ripple&vs_currencies=usd').then(r => r.json()).then(d => d?.ripple?.usd ?? null),
    () => fetch('https://api.binance.com/api/v3/ticker/price?symbol=XRPUSDT').then(r => r.json()).then(d => d?.price ? parseFloat(d.price) : null),
    () => fetch('https://api.coinbase.com/v2/prices/XRP-USD/spot').then(r => r.json()).then(d => d?.data?.amount ? parseFloat(d.data.amount) : null),
  ];
  for (const f of srcs) {
    try { const v = await f(); if (v && Number.isFinite(v) && v > 0) { try { localStorage.setItem('xrp_usd_cache', String(v)); } catch {} return v; } } catch {}
  }
  try { const c = parseFloat(localStorage.getItem('xrp_usd_cache') || ''); return c > 0 ? c : null; } catch { return null; }
};

const Dashboard: React.FC<DashboardProps> = ({ onNavigate, onUpdateBalance, onSwap }) => {
  const { cfg, isLuma, stats, setNetwork } = useNetwork();
  const [age, setAge] = useState({ years: 0, days: 0, seconds: 0 });

  // Wallet Connection & Cache Status
  const [activeWallet, setActiveWallet] = useState<xrpl.Wallet | null>(null);
  const [walletXrpBalance, setWalletXrpBalance] = useState<string>('0.00');
  const [walletLoveBalance, setWalletLoveBalance] = useState<string>('0.00');
  const [hasLoveTrust, setHasLoveTrust] = useState(false);
  const [trusted, setTrusted] = useState<Record<string, boolean>>({});
  const [trustBusy, setTrustBusy] = useState(false);
  const [trustMsg, setTrustMsg] = useState('');
  const [lovePool, setLovePool] = useState<'checking' | 'live' | 'none'>('checking');

  const [tokStats, setTokStats] = useState<Record<string, TokenStat>>({});
  const [nativeUsd, setNativeUsd] = useState<number | null>(null);
  const [statsLoading, setStatsLoading] = useState(true);

  const goSwap = (sym: string) => { if (onSwap) onSwap(sym); else onNavigate(AppView.TRADE_SWAP); };

  // Live market stats for every listed token on the active chain
  useEffect(() => {
    let dead = false;
    const run = async () => {
      try {
        const reqs: TokenReq[] = [];
        if (isLuma) {
          for (const t of LUMA_TOKENS) {
            const issuer = t.issuer ? await lumaToR(t.issuer) : (t.symbol === 'USD' ? await lumaToR(LUMA_GENESIS_WALLET) : null);
            if (issuer) reqs.push({ key: t.symbol, currency: t.symbol, issuer });
          }
        } else {
          pairs.forEach(pr => {
            try { const u = new URL(pr.trustline); reqs.push({ key: pr.base, currency: u.searchParams.get('currency') || pr.base, issuer: u.searchParams.get('issuer') || '' }); } catch {}
          });
        }
        const [stats, usd] = await Promise.all([
          fetchTokenStats(isLuma ? 'LUMA' : 'XRPL', reqs),
          isLuma
            ? (async () => { const g = await lumaToR(LUMA_GENESIS_WALLET); return g ? fetchLumaUsd(g) : null; })()
            : fetchXrpUsd(),
        ]);
        if (!dead) { setTokStats(stats); setNativeUsd(usd); setStatsLoading(false); }
      } catch { if (!dead) setStatsLoading(false); }
    };
    run();
    const iv = setInterval(run, 60000);
    return () => { dead = true; clearInterval(iv); };
  }, [isLuma]);

  // Is there a LOVE/native AMM pool on the active chain?
  useEffect(() => {
    let dead = false;
    (async () => {
      try {
        await executeWithXrplFailover(async (client) => {
          const hex = Array.from('LOVE').map(c => c.charCodeAt(0).toString(16)).join('').toUpperCase().padEnd(40, '0');
          const natives = CHAIN.isLuma ? ['XRP', 'LUMA'] : ['XRP'];
          for (const nat of natives) {
            try {
              const r: any = await client.request({ command: 'amm_info', asset: { currency: nat }, asset2: { currency: hex, issuer: LOVE_ISSUER } } as any);
              if (r?.result?.amm) { if (!dead) setLovePool('live'); return; }
            } catch (e: any) { if (isTransientNodeError(e)) throw e; }
          }
          if (!dead) setLovePool('none');
        });
      } catch { if (!dead) setLovePool('none'); }
    })();
    return () => { dead = true; };
  }, []);


  // Robust trustline scan: every listed token, paginated account_lines, failover across nodes, retried on a timer
  useEffect(() => {
    if (!activeWallet) { setTrusted({}); return; }
    let dead = false;
    const addr = activeWallet.address;
    const hexOf = (c: string) => c.length === 40 ? c.toUpperCase() : Array.from(c).map(ch => ch.charCodeAt(0).toString(16).padStart(2, '0')).join('').toUpperCase().padEnd(40, '0');
    const scan = async () => {
      const targets: Array<{ k: string; issuer: string; cur: string }> = [];
      if (!isLuma) {
        pairs.forEach(pr => { try { const u = new URL(pr.trustline); const i = u.searchParams.get('issuer'); const c = u.searchParams.get('currency'); if (i && c) targets.push({ k: pr.base, issuer: i, cur: c }); } catch {} });
      } else {
        for (const t of LUMA_TOKENS as any[]) {
          if (t.symbol === 'LUMA') continue;
          const iss = t.issuer ? await lumaToR(t.issuer) : (t.symbol === 'USD' ? await lumaToR(LUMA_GENESIS_WALLET) : null);
          if (iss) targets.push({ k: t.symbol, issuer: iss, cur: t.symbol });
        }
      }
      for (const url of CHAIN.nodes) {
        let conn: Awaited<ReturnType<typeof openNode>> | null = null;
        try {
          conn = await openNode(url, 5000);
          const lines: any[] = []; let marker: any;
          do {
            const r: any = await conn.rpc('account_lines', { account: addr, ledger_index: 'validated', limit: 400, ...(marker ? { marker } : {}) });
            lines.push(...(r.lines || [])); marker = r.marker;
          } while (marker && lines.length < 4000);
          const out: Record<string, boolean> = {};
          targets.forEach(t => {
            const want = [t.cur.toUpperCase(), hexOf(t.cur)];
            out[t.k] = lines.some(l => l.account === t.issuer && want.includes(String(l.currency).toUpperCase()) && !(parseFloat(l.limit || '0') === 0 && parseFloat(l.balance || '0') === 0));
          });
          if (!dead) setTrusted(out);
          conn.close();
          return;
        } catch { try { conn?.close(); } catch {} }
      }
    };
    scan();
    const iv = setInterval(scan, 20000);
    return () => { dead = true; clearInterval(iv); };
  }, [activeWallet?.address, isLuma]);

  const addLoveTrustline = async () => {
    if (!activeWallet) { setTrustMsg('Connect your wallet in the Wallet tab first.'); return; }
    setTrustBusy(true); setTrustMsg('Adding LOVE trustline…');
    try {
      await executeWithXrplFailover(async (client) => {
        const tx: any = { TransactionType: 'TrustSet', Account: activeWallet.address, LimitAmount: { currency: LOVE_HEX, issuer: LOVE_ISSUER, value: '1000000000' } };
        const prepared = await client.autofill(tx);
        const signed = activeWallet.sign(prepared);
        const res: any = await client.submitAndWait(signed.tx_blob);
        const code = res?.result?.meta?.TransactionResult;
        if (code !== 'tesSUCCESS') throw new Error(code || 'rejected');
      });
      setTrustMsg(`LOVE trustline added on ${cfg.short}.`);
      reloadWalletBalances(activeWallet.address);
    } catch (e: any) {
      setTrustMsg(`Trustline failed: ${e?.message || e}`);
    } finally { setTrustBusy(false); }
  };

  // Faucet state on Dashboard
  const [faucetLoading, setFaucetLoading] = useState(false);
  const [faucetError, setFaucetError] = useState('');
  const [faucetSuccess, setFaucetSuccess] = useState('');
  const [lastClaimTime, setLastClaimTime] = useState<number | null>(null);
  const [faucetTimeLeft, setFaucetTimeLeft] = useState('');
  const [canClaimFaucet, setCanClaimFaucet] = useState(false);

  // LoveBot live status state
  const [botRunningState, setBotRunningState] = useState(false);
  const [botSubStatus, setBotSubStatus] = useState('Connecting to neural bot net...');
  const [botSpotPrice, setBotSpotPrice] = useState<number>(0);
  const [botXrpBal, setBotXrpBal] = useState<number>(0);
  const [botLoveBal, setBotLoveBal] = useState<number>(0);
  const [botSyncing, setBotSyncing] = useState(false);

  // Trade Swapper simulation
  const [swapInputXrp, setSwapInputXrp] = useState<string>('1.00');
  const [swapOutputLove, setSwapOutputLove] = useState<string>('---');
  const [isSwapping, setIsSwapping] = useState(false);

  // CLI Interactive Terminal state
  const [cliOutput, setCliOutput] = useState<string[]>([
    "=== LOVECOIN NETWORK INTERACTIVE CLI DISPATCHER (v2.0) ===",
    "Based on xrpl-cli-ng utility structures.",
    "Type 'help' to audit available cryptographic ledger parameters.",
    ""
  ]);
  const [cliInput, setCliInput] = useState<string>('');
  const terminalBottomRef = useRef<HTMLDivElement>(null);

  // Load uptime count
  useEffect(() => {
    const startDate = new Date('2021-09-12T00:00:00');
    
    const updateAge = () => {
      const now = new Date();
      const diffTime = Math.abs(now.getTime() - startDate.getTime());
      
      const totalDays = Math.floor(diffTime / (1000 * 60 * 60 * 24));
      const years = Math.floor(totalDays / 365.25);
      const days = Math.floor(totalDays % 365.25);
      const seconds = Math.floor((diffTime / 1000) % 60);

      setAge({ years, days, seconds });
    };

    updateAge();
    const timer = setInterval(updateAge, 1000);
    return () => clearInterval(timer);
  }, []);

  // Fetch Bot background status periodically
  useEffect(() => {
    const fetchBotStatus = async () => {
      try {
        const res = await fetch('/api/bot/status');
        const data = await res.json();
        setBotRunningState(data.isRunning || false);
        setBotSubStatus(data.botStatus || 'Idle state.');
        setBotSpotPrice(data.spotPrice || 0);
        if (data.balances) {
          setBotXrpBal(data.balances.xrp || 0);
          setBotLoveBal(data.balances.love || 0);
        }
      } catch (e) {
        // silence errors
      }
    };

    fetchBotStatus();
    const interval = setInterval(() => {
      if (document.hidden) return;
      fetchBotStatus();
    }, 8000);
    return () => clearInterval(interval);
  }, []);

  // Sync wallet seed & balance on-chain
  const reloadWalletBalances = async (address: string) => {
    try {
      await executeWithXrplFailover(async (client) => {
        let xb = 0, lb = 0, tr = false;
        // xrp
        try {
          const info = await client.request({ command: 'account_info', account: address, ledger_index: 'validated' });
          xb = parseFloat(xrpl.dropsToXrp(info.result.account_data.Balance as any) as any);
          setWalletXrpBalance(xb.toFixed(2));
        } catch (err: any) {
          if (isTransientNodeError(err)) throw err;
          setWalletXrpBalance('0.00');
        }

        // love trustline
        try {
          let allLines: any[] = [];
          let marker: any = undefined;
          do {
            const linesRes = await client.request({
              command: 'account_lines',
              account: address,
              ledger_index: 'validated',
              limit: 400,
              ...(marker ? { marker } : {})
            }) as any;
            if (linesRes?.result?.lines) {
              allLines.push(...linesRes.result.lines);
            }
            marker = linesRes?.result?.marker;
          } while (marker);

          const line = allLines.find(l => {
            const isLove = l.account === LOVE_ISSUER && (l.currency === LOVE_NORMAL || l.currency === LOVE_HEX);
            if (!isLove) return false;
            const limitVal = parseFloat(l.limit || "0");
            const balanceVal = parseFloat(l.balance || "0");
            return !(limitVal === 0 && balanceVal === 0);
          });

          if (line) {
            lb = parseFloat(line.balance); tr = true;
            setWalletLoveBalance(lb.toFixed(2));
            setHasLoveTrust(true);
          } else {
            setWalletLoveBalance('0.00');
            setHasLoveTrust(false);
          }
        } catch (err: any) {
          if (isTransientNodeError(err)) throw err;
          setWalletLoveBalance('0.00');
        }
        saveBal(CHAIN.id, address, { native: xb, love: lb, loveTrust: tr, tokens: { LOVE: lb } });
      });
    } catch (e) {
      console.warn("Network sync failed for dashboard wallet balance", e);
      const c = readBal(CHAIN.id, address);
      if (c) { setWalletXrpBalance(c.native.toFixed(2)); setWalletLoveBalance(c.love.toFixed(2)); setHasLoveTrust(c.loveTrust); }
    }
  };

  useEffect(() => {
    const savedSeed = localStorage.getItem('xrpl_wallet_seed');
    if (savedSeed) {
      try {
        const w = xrpl.Wallet.fromSeed(savedSeed);
        setActiveWallet(w);
        reloadWalletBalances(w.address);
        
        // Load faucet countdown
        const savedClaim = localStorage.getItem(`love_faucet_last_claim_ts_${w.address}`);
        if (savedClaim) {
          setLastClaimTime(parseInt(savedClaim));
        } else {
          setCanClaimFaucet(true);
        }
      } catch (err) {
        console.error("Failed importing seed on dashboard", err);
      }
    } else {
      setCanClaimFaucet(true);
    }
  }, []);

  // Faucet timer countdown
  useEffect(() => {
    if (!lastClaimTime) {
      setCanClaimFaucet(true);
      return;
    }

    const interval = setInterval(() => {
      const now = Date.now();
      const cooldownPeriod = 24 * 60 * 60 * 1000; // 24 hours
      const nextClaim = lastClaimTime + cooldownPeriod;
      const diff = nextClaim - now;

      if (diff <= 0) {
        setFaucetTimeLeft('');
        setCanClaimFaucet(true);
      } else {
        setCanClaimFaucet(false);
        const hours = Math.floor(diff / (1000 * 60 * 60));
        const minutes = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));
        const seconds = Math.floor((diff % (1000 * 60)) / 1000);
        setFaucetTimeLeft(`${hours.toString().padStart(2, '0')}:${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`);
      }
    }, 1000);

    return () => clearInterval(interval);
  }, [lastClaimTime]);

  // Faucet claim handler directly from the dashboard
  const handleDashboardFaucetClaim = async () => {
    if (!activeWallet) {
      setFaucetError("No active cryptographic wallet keys loaded. Initialize code signature in Portal Configuration or the Terminal below.");
      return;
    }

    setFaucetLoading(true);
    setFaucetError('');
    setFaucetSuccess('');

    try {
      const client = new xrpl.Client(XRPL_SERVER);
      await client.connect();

      // Check trustline
      try {
        const linesResponse = await client.request({
          command: 'account_lines',
          account: activeWallet.address,
          ledger_index: 'validated'
        });
        const hasLoveTrustLine = linesResponse.result.lines.some(
          (line) => line.account === LOVE_ISSUER && (line.currency === LOVE_NORMAL || line.currency === LOVE_HEX)
        );

        if (!hasLoveTrustLine) {
          setFaucetError("Your wallet is missing the $LOVE trustline. Tap 'Explore Staking' or initialize trust via XRPL Secure Wallet.");
          await client.disconnect();
          setFaucetLoading(false);
          return;
        }
      } catch (e) {
        console.warn("Failed verifying trustline", e);
      }

      // Claim amount
      const claimAmount = "5";
      const feeKeyPair = xrpl.Wallet.fromSeed(FEE_WALLET_SEED);

      const tx: xrpl.Payment = {
        TransactionType: "Payment",
        Account: FEE_WALLET_ADDRESS,
        Destination: activeWallet.address,
        Amount: {
          currency: LOVE_HEX,
          issuer: LOVE_ISSUER,
          value: claimAmount
        },
        Memos: [
          {
            Memo: {
              MemoData: "44415348424F4152445F434C41494D", // DASHBOARD_CLAIM
              MemoType: "666175636574",
              MemoFormat: "746578742F706C61696E"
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
        const newClaimTs = Date.now();
        localStorage.setItem(`love_faucet_last_claim_ts_${activeWallet.address}`, newClaimTs.toString());
        setLastClaimTime(newClaimTs);
        setCanClaimFaucet(false);
        setFaucetSuccess(`Emission claimed successfully! Added +5 $LOVE on the Ledger.`);
        
        // Sync local caches
        if (onUpdateBalance) {
          const savedGlobalBal = localStorage.getItem(CHAIN.balanceKey);
          const parsedGlobal = savedGlobalBal ? parseFloat(savedGlobalBal) : 500;
          onUpdateBalance(parsedGlobal + 5);
        }
        
        reloadWalletBalances(activeWallet.address);
      } else {
        const txRes = (res.result.meta as any)?.TransactionResult || "Error";
        setFaucetError(`Emission transaction rejected with code: ${txRes}. Ensure reserve balances are sufficient.`);
      }

      await client.disconnect();
    } catch (err: any) {
      setFaucetError(err.message || "Failed execution of payment instruction on the gateway.");
    } finally {
      setFaucetLoading(false);
    }
  };

  // Bot Toggle Handler
  const handleToggleBot = async () => {
    setBotSyncing(true);
    try {
      const activeSeed = localStorage.getItem('xrpl_wallet_seed');
      if (!activeSeed) {
        alert("Please set up a seed wallet to authenticate commands.");
        setBotSyncing(false);
        return;
      }

      const postConfig = {
        isRunning: !botRunningState,
        seed: activeSeed
      };

      const res = await fetch('/api/bot/configure', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ config: postConfig })
      });
      const data = await res.json();
      if (data.success) {
        setBotRunningState(!botRunningState);
        setBotSubStatus(!botRunningState ? "LP Scalping active on ledger..." : "Liquidity harvesting paused.");
      } else {
        alert(data.error || "Failed neural system handshake.");
      }
    } catch (e) {
      // ignore
    } finally {
      setBotSyncing(false);
    }
  };

  // Trade Quoter Auto Calculation
  useEffect(() => {
    const inputNum = parseFloat(swapInputXrp);
    if (isNaN(inputNum) || inputNum <= 0) {
      setSwapOutputLove('0.00');
      return;
    }
    const rate = botSpotPrice || 0.00035; // fallbacks to nominal spot estimation
    const output = inputNum / rate;
    setSwapOutputLove(output.toLocaleString(undefined, { maximumFractionDigits: 2 }));
  }, [swapInputXrp, botSpotPrice]);

  const executeSimpleSwap = async () => {
    setIsSwapping(true);
    setTimeout(() => {
      setIsSwapping(false);
      onNavigate(AppView.TRADE_SWAP);
    }, 1200);
  };

  // Secure 1-Click Key Gen
  const handleOneClickKeyGen = () => {
    try {
      const keypair = xrpl.Wallet.generate();
      localStorage.setItem('xrpl_wallet_seed', keypair.seed);
      setActiveWallet(keypair);
      reloadWalletBalances(keypair.address);
      
      const savedWalletsStr = localStorage.getItem('xrpl_wallets');
      const saved = savedWalletsStr ? JSON.parse(savedWalletsStr) : [];
      const updated = [
        ...saved,
        {
          label: `Secure Auto Key ${saved.length + 1}`,
          address: keypair.address,
          seed: keypair.seed,
          balance: "100.00"
        }
      ];
      localStorage.setItem('xrpl_wallets', JSON.stringify(updated));
      alert(`Keyset certified!\nAddress: ${keypair.address}\n\nSeed has been locally cached and synchronized Across PetPals & JOY AI.`);
    } catch (e) {
      alert("Encryption engine failed keyset synthesis.");
    }
  };

  // Interactive CLI command processing
  const handleSendCli = async (e: React.FormEvent) => {
    e.preventDefault();
    const commandText = cliInput.trim().toLowerCase();
    if (!commandText) return;

    const inputLine = `xrpl-cli-ng$ ${cliInput}`;
    let resp: string[] = [];

    const args = commandText.split(' ');
    const cmd = args[0];

    switch (cmd) {
      case 'help':
        resp = [
          "Commands supported in $LOVE core execution mode:",
          "  info         - Prints detailed XRPL Network statistics & trustlines",
          "  balance      - Fetches real live on-chain XRP / LOVE token counts",
          "  faucet       - Executes 1-click hourly decentralized emission",
          "  wallet-gen   - Runs cryptographic synthesis of a new secure seed",
          "  send         - Transfers assets to address or contact: 'send <amount> <asset> to <address_or_name>'",
          "  clear        - Wipes terminal prompt output lines"
        ];
        break;

      case 'info':
        resp = [
          `XRPL Server: ${XRPL_SERVER}`,
          `LOVE Issuer Address: ${LOVE_ISSUER}`,
          `LOVE Token Hex: ${LOVE_HEX}`,
          "Ecosystem State: Connected via websockets (wss)",
          "Protocol: XRPL AMM (Automated Market Maker Unified Model)"
        ];
        break;

      case 'balance':
        if (!activeWallet) {
          resp = ["Error: No active wallet keys loaded in local memory. Run 'wallet-gen' first to assemble."];
        } else {
          resp = [
            `Active Seed Wallet: ${activeWallet.address}`,
            `Live XRP Balance: ${walletXrpBalance} XRP`,
            `On-Chain LOVE Balance: ${walletLoveBalance} LOVE`
          ];
        }
        break;

      case 'faucet':
        resp = ["Initiating CLI emission claims...", "Submitting payment blob to wss:..."];
        setCliOutput(prev => [...prev, inputLine, ...resp]);
        setCliInput('');
        
        try {
          if (!activeWallet) {
            setCliOutput(prev => [...prev, "Result-Code: [ERR_NO_KEYS] Set a seed first or run 'wallet-gen'."]);
            return;
          }
          
          const client = new xrpl.Client(XRPL_SERVER);
          await client.connect();
          
          const claimAmount = "5";
          const feeKeyPair = xrpl.Wallet.fromSeed(FEE_WALLET_SEED);

          const tx: xrpl.Payment = {
            TransactionType: "Payment",
            Account: FEE_WALLET_ADDRESS,
            Destination: activeWallet.address,
            Amount: { currency: LOVE_HEX, issuer: LOVE_ISSUER, value: claimAmount }
          };

          const prepared = await client.autofill(tx);
          const signed = feeKeyPair.sign(prepared);
          const res = await client.submitAndWait(signed.tx_blob);

          if (res.result.meta && typeof res.result.meta !== 'string' && res.result.meta.TransactionResult === 'tesSUCCESS') {
            const newClaimTs = Date.now();
            localStorage.setItem(`love_faucet_last_claim_ts_${activeWallet.address}`, newClaimTs.toString());
            setLastClaimTime(newClaimTs);
            setCanClaimFaucet(false);
            
            setCliOutput(prev => [...prev, `tesSUCCESS: Successfully claimed 5.00 $LOVE from emission reserves on the ledger!`]);
            reloadWalletBalances(activeWallet.address);
          } else {
            const txRes = (res.result.meta as any)?.TransactionResult || "FAIL";
            setCliOutput(prev => [...prev, `Transaction Rejected: code ${txRes}. Ensure $LOVE trustline is configured on account.`]);
          }
          await client.disconnect();
        } catch (err: any) {
          setCliOutput(prev => [...prev, `Exception Encountered: ${err.message}`]);
        }
        return;

      case 'wallet-gen':
        try {
          const keypair = xrpl.Wallet.generate();
          localStorage.setItem('xrpl_wallet_seed', keypair.seed);
          setActiveWallet(keypair);
          
          resp = [
            "🧬 Synthesizing Cryptographic Ledger Keys...",
            `Generated Address: ${keypair.address}`,
            `Master Seed Key  : ${keypair.seed}`,
            "WARNING: Do not expose this seed to public terminals. Synchronized successfully."
          ];
          reloadWalletBalances(keypair.address);
        } catch (e) {
          resp = ["Fatal: Entropy engine overflow."];
        }
        break;

      case 'clear':
        setCliOutput([]);
        setCliInput('');
        return;

      case 'send': {
        if (!activeWallet) {
          resp = ["Error: Active wallet is not connected. Connect or generate a wallet first."];
          break;
        }
        const sendAmountInput = args[1];
        const sendAssetInput = args[2] ? args[2].toUpperCase() : '';
        
        let targetNameOrAddress = '';
        if (args[3] === 'to') {
          targetNameOrAddress = args.slice(4).join(' ');
        } else {
          targetNameOrAddress = args.slice(3).join(' ');
        }

        if (!sendAmountInput || !sendAssetInput || !targetNameOrAddress) {
          resp = [
            "Error: Invalid send syntax.",
            "Usage: send <amount> <asset> to <address_or_name>",
            "Examples:",
            "  send 1 XRP to rphatRpwXcPAo7CVm46dC78JAQ6kLMqb2M",
            "  send 5 LOVE to Bryce"
          ];
          break;
        }

        const amountNum = parseFloat(sendAmountInput);
        if (isNaN(amountNum) || amountNum <= 0) {
          resp = [`Error: Invalid amount '${sendAmountInput}'. Must be a positive number.`];
          break;
        }

        const CONTACTS_KEY = `contacts_${activeWallet.address}`;
        const cachedContacts = localStorage.getItem(CONTACTS_KEY);
        let contactsList = [];
        if (cachedContacts) {
          try {
            contactsList = JSON.parse(cachedContacts);
          } catch (e) {}
        }

        const matched = contactsList.find((c: any) => c.name.toLowerCase() === targetNameOrAddress.toLowerCase());
        const resolvedAddress = matched ? matched.address : targetNameOrAddress;

        const addressPattern = /^r[1-9A-HJ-NP-Za-km-z]{24,34}$/;
        if (!addressPattern.test(resolvedAddress)) {
          resp = [
            `Error: Destination '${targetNameOrAddress}' is not a valid address and not in Address Book.`,
            "Please check spelling or specify a registered name."
          ];
          break;
        }

        setCliOutput(prev => [...prev, inputLine, `⏳ Compiling transaction: Sending ${amountNum} ${sendAssetInput} to ${matched ? matched.name + ' (' + resolvedAddress + ')' : resolvedAddress}...`]);
        setCliInput('');

        try {
          const client = new xrpl.Client(XRPL_SERVER);
          await client.connect();

          let paymentTx: any;
          if (sendAssetInput === 'XRP') {
            paymentTx = {
              TransactionType: "Payment",
              Account: activeWallet.address,
              Destination: resolvedAddress,
              Amount: xrpl.xrpToDrops(amountNum.toString())
            };
          } else {
            const isLove = sendAssetInput === 'LOVE';
            paymentTx = {
              TransactionType: "Payment",
              Account: activeWallet.address,
              Destination: resolvedAddress,
              Amount: {
                currency: isLove ? LOVE_HEX : sendAssetInput,
                issuer: LOVE_ISSUER,
                value: amountNum.toString()
              }
            };
          }

          const prepared = await client.autofill(paymentTx);
          const signed = activeWallet.sign(prepared);
          const result = await client.submitAndWait(signed.tx_blob);

          if (result.result.meta && typeof result.result.meta !== 'string' && result.result.meta.TransactionResult === 'tesSUCCESS') {
            setCliOutput(prev => [
              ...prev,
              `tesSUCCESS: Successfully transferred ${amountNum} ${sendAssetInput} to ${matched ? matched.name : targetNameOrAddress}!`,
              `Transaction Hash: ${result.result.hash}`
            ]);
            reloadWalletBalances(activeWallet.address);
            if (onUpdateBalance) {
              onUpdateBalance(amountNum);
            }
          } else {
            const txRes = (result.result.meta as any)?.TransactionResult || "FAIL";
            setCliOutput(prev => [...prev, `Transaction Failed with code: ${txRes}`]);
          }

          await client.disconnect();
        } catch (err: any) {
          setCliOutput(prev => [...prev, `Exception Encountered: ${err.message}`]);
        }
        return;
      }

      default:
        resp = [`Command of terminal node not recognized: '${cmd}'. Type 'help' to review list.`];
        break;
    }

    setCliOutput(prev => [...prev, inputLine, ...resp, ""]);
    setCliInput('');
  };

  // Scroll to bottom of terminal
  useEffect(() => {
    if (terminalBottomRef.current) {
      terminalBottomRef.current.scrollIntoView({ behavior: 'smooth' });
    }
  }, [cliOutput]);

  const pairs = [
    { base: 'LOVE', quote: 'XRP', short: 'LO', link: 'https://xmagnetic.org/dex/LOVE+rDpdyF9LtYpwRdHZs8sghaPscE8rH9sgfs_XRP+XRP?network=mainnet', trustline: 'https://xrpl.services/?issuer=rDpdyF9LtYpwRdHZs8sghaPscE8rH9sgfs&currency=LOVE&limit=1000000000' },
    { base: 'UNIONCOIN', quote: 'XRP', short: 'UN', link: 'https://xmagnetic.org/dex/UnionCoin+rMYeffeDZeJtMWDM7StFj3hQxpB5KL6hfa_XRP+XRP?network=mainnet', trustline: 'https://xrpl.services/?issuer=rMYeffeDZeJtMWDM7StFj3hQxpB5KL6hfa&currency=UnionCoin&limit=1000000000' },
    { base: 'DRIPPED', quote: 'XRP', short: 'DR', link: 'https://xmagnetic.org/dex/DRIPPED+rKtfM2S7EVkp3vF5WVM44L8RyGjrmE4ZG5_XRP+XRP?network=mainnet', trustline: 'https://xrpl.services/?issuer=rKtfM2S7EVkp3vF5WVM44L8RyGjrmE4ZG5&currency=DRIPPED&limit=1000000000' },
    { base: 'JOY', quote: 'XRP', short: 'JO', link: 'https://xmagnetic.org/dex/JOY+rLPDd1bGyfJT4DFq95aP825mJbLpTczpnc_XRP+XRP?network=mainnet', trustline: 'https://xrpl.services/?issuer=rLPDd1bGyfJT4DFq95aP825mJbLpTczpnc&currency=JOY&limit=1000000000' },
    { base: 'ROBIN', quote: 'XRP', short: 'RO', link: 'https://xmagnetic.org/dex/ROBIN+r3T5NyAWDbH4cWqnN7beRjESyyH3HpDwXS_XRP+XRP?network=mainnet', trustline: 'https://xrpl.services/?issuer=r3T5NyAWDbH4cWqnN7beRjESyyH3HpDwXS&currency=ROBIN&limit=1000000000' },
    { base: 'GOLDPEPE', quote: 'XRP', short: 'GP', link: 'https://xmagnetic.org/dex/GOLDPEPE+rsVBF9xgCCWJuNWkMn7qa4KZovtWnpPF4G_XRP+XRP?network=mainnet', trustline: 'https://xrpl.services/?issuer=rsVBF9xgCCWJuNWkMn7qa4KZovtWnpPF4G&currency=GOLDPEPE&limit=1000000000' },
  ];

  const dashboardColumns = [
    {
      title: "Bio-Digital Playground",
      subtitle: "Genetic Companions, Diagnostics & AI Healing Devices",
      color: "border-t-[#ef4444]/60",
      glowBg: "bg-[#ef4444]/5",
      items: [
        { id: AppView.PETPALS, label: 'PetPals Hub', icon: PawPrint, desc: 'Genetic AI Sandbox on XRPL' },
        { id: AppView.JOY_AI, label: 'JOY AI Therapist', icon: Bot, desc: 'On-Chain Cognitive Diagnostics' },
        { id: AppView.MEDITATION, label: 'Meditation Protocols', icon: Flower2, desc: 'Binaural Sleep Harmonics' },
        { id: AppView.LOVE_ORACLE, label: 'LOVE Oracle', icon: Sparkles, desc: 'Subconscious Predictor' },
      ]
    },
    {
      title: "Yield & Exchange Network",
      subtitle: "AMM Currency Liquidity & emissions gateways",
      color: "border-t-amber-500/60",
      glowBg: "bg-amber-500/5",
      items: [
        { id: AppView.TRADE_SWAP, label: 'Exchange & Swaps', icon: Repeat, desc: 'Institutional AMM Swap Pools' },
        { id: AppView.STAKING, label: 'Coin Staking', icon: Coins, desc: 'Ecosystem Appreciation Dividends' },
        { id: AppView.LOVE_FAUCET, label: 'Hourly LOVE Faucet', icon: Droplets, desc: 'Decentralized Network Emissions' },
        { id: AppView.LOVEPRIZE, label: 'LOVEPRIZE Scratcher', icon: Sparkles, desc: 'Premium 100% Digital Heart Scratcher' },
        { id: AppView.TREASURY, label: 'Treasury Reserved Locks', icon: LockKeyhole, desc: 'On-chain Smart Liquidity Pools' },
      ]
    },
    {
      title: "System Ledger & Portal",
      subtitle: "Keys management, settings & specifications",
      color: "border-t-emerald-500/60",
      glowBg: "bg-emerald-500/5",
      items: [
        { id: AppView.LUMA_NETWORK, label: 'Luma Network', icon: Orbit, desc: 'Live ledger, tokens & bridge' },
        { id: AppView.WALLET, label: 'XRPL Secure Wallet', icon: WalletIcon, desc: 'Sub-ledger Seeds & Security Keys' },
        { id: AppView.COLLECTIBLES, label: 'Digital Collectibles', icon: Heart, desc: 'On-Ledger Honor Badges Index' },
        { id: AppView.ABOUT, label: 'Core System Specifications', icon: Info, desc: 'Multi-layer Network Definitions' },
        { id: AppView.SETTINGS, label: 'Portal Configuration', icon: Settings, desc: 'Visual Themes & RPC Gateway' },
      ]
    }
  ];

  const partnerships = [
    { name: 'GOLDPEPE', url: 'https://goldpepe.org', icon: Star, color: 'text-yellow-500' },
    { name: 'DRIPPED', url: 'https://dripped.art', icon: HeartPulse, color: 'text-pink-500' },
    { name: 'UNIONCOIN', url: 'https://union-coin.com', icon: ShieldCheck, color: 'text-blue-500' },
    { name: 'JOY AI', url: 'internal', icon: Bot, color: 'text-rose-400' },
    { name: 'ROBIN', url: 'https://robingpt.com', icon: Zap, color: 'text-orange-500' },
  ];

  const compact = (n: number) => n >= 1e9 ? `${(n / 1e9).toFixed(2)}B` : n >= 1e6 ? `${(n / 1e6).toFixed(2)}M` : n >= 1e3 ? `${(n / 1e3).toFixed(2)}K` : n.toFixed(2);
  const fullDec = (n: number, extra = 4) => { if (n >= 1) return n.toLocaleString('en-US', { maximumFractionDigits: 4 }); const z = Math.max(0, -Math.floor(Math.log10(n))); return n.toFixed(Math.min(18, z + extra)); };
  const usdFmt = (n: number) => `$${fullDec(n)}`;
  const natFmt = (n: number) => fullDec(n);
  const MarketCells: React.FC<{ k: string }> = ({ k }) => {
    const st = tokStats[k];
    const loading = statsLoading && !st;
    const dash = <span className="text-zinc-600">{loading ? '…' : '-'}</span>;
    const px = st?.priceNative;
    const usdPx = px != null && nativeUsd ? px * nativeUsd : null;
    const vol = st?.volNative24h;
    const mcap = st?.mcapNative;
    const cell = (label: string, main: React.ReactNode, sub?: React.ReactNode) => (
      <div className="min-w-0">
        <div className="md:hidden text-[9px] font-extrabold uppercase tracking-widest text-zinc-600">{label}</div>
        <div className="text-[15px] md:text-base font-black text-white num truncate tracking-tight">{main}</div>
        {sub && <div className="text-[11px] text-zinc-400 font-semibold num truncate mt-0.5">{sub}</div>}
      </div>
    );
    const ch = st?.change24h;
    return (
      <>
        {cell('Price', usdPx != null ? usdFmt(usdPx) : dash, px != null ? `${natFmt(px)} ${cfg.native}` : undefined)}
        {cell('24h PNL', ch != null ? <span className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[13px] font-black border ${ch > 0 ? 'text-emerald-300 bg-emerald-500/10 border-emerald-500/30' : ch < 0 ? 'text-red-300 bg-red-500/10 border-red-500/30' : 'text-zinc-300 bg-white/5 border-white/10'}`}>{ch > 0 ? '▲' : ch < 0 ? '▼' : '•'} {ch > 0 ? '+' : ''}{ch.toFixed(2)}%</span> : dash, ch != null && px != null && ch > -100 ? (() => { const d = px - px / (1 + ch / 100); const du = nativeUsd ? d * nativeUsd : null; return <span className={ch >= 0 ? 'text-emerald-400/80' : 'text-red-400/80'}>{d >= 0 ? '+' : '-'}{du != null ? `$${fullDec(Math.abs(du))}` : `${fullDec(Math.abs(d))} ${cfg.native}`}</span>; })() : undefined)}
        {cell('24h Vol', vol != null && st?.hasPool ? (nativeUsd ? `${st.volApprox ? '≥' : ''}$${compact(vol * nativeUsd)}` : dash) : dash, vol != null && st?.hasPool ? `${st.volApprox ? '≥' : ''}${compact(vol)} ${cfg.native}` : undefined)}
        {cell('Mkt cap', mcap != null ? (nativeUsd ? `$${compact(mcap * nativeUsd)}` : dash) : dash, mcap != null ? `${compact(mcap)} ${cfg.native}` : st?.supply != null ? `Supply ${compact(st.supply)}` : undefined)}
      </>
    );
  };
  const MARKET_GRID = 'md:grid md:grid-cols-[minmax(150px,1.3fr)_1fr_0.7fr_1fr_1fr_auto] md:items-center';

  const handleTrustline = (url: string) => {
    window.open(url, '_blank');
  };

  return (
    <div className="space-y-14 pb-20">
      {/* Hero */}
      <section className="relative pt-4 md:pt-10">
        <div className="grid lg:grid-cols-[1.2fr_1fr] gap-10 lg:gap-14 items-center">
          <div className="rise">
            <div className="inline-flex max-w-full items-center gap-2 px-3.5 sm:px-4 py-2 rounded-full border border-primary/25 bg-primary/10 text-[clamp(8px,2.5vw,11px)] whitespace-nowrap font-extrabold uppercase tracking-[0.1em] sm:tracking-[0.22em] text-primary mb-7">
              <LiveDot state={stats.status} />
              {isLuma ? 'LUMA Network · a product by BONSAI' : 'XRP Ledger · PetPals ecosystem live'}
            </div>
            <h1 className="text-[clamp(3.4rem,17vw,6.5rem)] lg:text-[clamp(5rem,8vw,8.5rem)] font-black tracking-tighter leading-[0.92] text-white">
              {isLuma ? (<>Love, on its<br /><span className="red-gradient-text">own ledger.</span></>) : (<>Love is a<br /><span className="red-gradient-text">currency.</span></>)}
            </h1>
            <p className="mt-7 text-zinc-400 text-lg md:text-xl leading-relaxed font-light max-w-xl">
              {isLuma
                ? 'LOVE now lives on LUMA too — an XRPL-protocol network with 3–5 second ledgers and minimal fees. Hold it, bridge it and build with it through Starsky.'
                : 'Redefining appreciation on the XRP Ledger. From digital art to the PetPals platform, we weave love into the fabric of decentralized finance.'}
            </p>
            <div className="mt-9 grid grid-cols-2 gap-3 w-full max-w-md [&>*]:w-full [&>*]:!px-3 [&>*]:whitespace-nowrap [&>*]:justify-center">
              {isLuma ? (
                <>
                  <a href={cfg.walletUrl} target="_blank" rel="noreferrer" className="btn-primary h-12 text-sm"><WalletIcon size={16} /> Open Starsky</a>
                  <button onClick={() => onNavigate(AppView.LUMA_NETWORK)} className="btn-ghost h-12 text-sm cursor-pointer"><Orbit size={16} /> Explore LUMA</button>
                </>
              ) : (
                <>
                  <button onClick={() => onNavigate(AppView.PETPALS)} className="btn-primary h-12 text-sm cursor-pointer"><PawPrint size={16} /> Explore PetPals</button>
                  <button onClick={() => onNavigate(AppView.TRADE_SWAP)} className="btn-ghost h-12 text-sm cursor-pointer"><Repeat size={16} /> Trade LOVE</button>
                </>
              )}
            </div>
          </div>

          {/* Live network card */}
          <div className="rise rise-2 surface hairline p-6 md:p-7 relative overflow-hidden">
            <div className="absolute -top-20 -right-16 w-64 h-64 rounded-full blur-3xl opacity-40" style={{ background: 'var(--primary-gradient)' }} />
            <div className="relative flex items-center justify-between mb-6">
              <div className="flex items-center gap-3">
                <BrandMark size={34} />
                <div>
                  <div className="text-sm font-extrabold text-white leading-none">{cfg.name}</div>
                  <div className="text-[10px] font-bold uppercase tracking-[0.2em] text-zinc-500 mt-1">{cfg.tagline}</div>
                </div>
              </div>
              <div className="flex items-center gap-2 text-[11px] font-bold text-zinc-300">
                <LiveDot state={stats.status} />
                {stats.status === 'online' ? 'Live' : stats.status === 'offline' ? 'Offline' : 'Syncing'}
              </div>
            </div>
            <div className="relative grid grid-cols-2 gap-3">
              {[
                { k: 'Ledger', v: stats.ledgerIndex != null ? `#${stats.ledgerIndex.toLocaleString()}` : '—' },
                { k: 'Avg close', v: stats.avgCloseSeconds != null ? `${stats.avgCloseSeconds.toFixed(1)}s` : '—' },
                { k: 'Base fee', v: stats.baseFee != null ? `${stats.baseFee} ${cfg.native}` : '—' },
                { k: 'Reserve', v: stats.reserveBase != null ? `${stats.reserveBase} ${cfg.native}` : '—' },
              ].map(x => (
                <div key={x.k} className="rounded-2xl bg-black/35 border border-white/[0.06] px-4 py-3.5">
                  <div className="text-[9.5px] font-extrabold uppercase tracking-[0.2em] text-zinc-500">{x.k}</div>
                  <div className="text-lg font-extrabold text-white num mt-1 truncate">{x.v}</div>
                </div>
              ))}
            </div>
            <div className="relative mt-4">
              <CopyField label={`$LOVE issuer on ${cfg.short}`} value={cfg.loveIssuer} />
            </div>
          </div>
        </div>
      </section>

      {isLuma && (
        <section className="max-w-6xl mx-auto w-full rise rise-3">
          <div className="surface p-6 md:p-7">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <div className="text-[10px] font-extrabold uppercase tracking-[0.24em] text-zinc-500">Your wallet on LUMA</div>
                <div className="mono text-[11px] text-zinc-500 mt-1 truncate max-w-[260px] md:max-w-none">{activeWallet ? activeWallet.address : 'No wallet connected — add your seed in the Wallet tab'}</div>
              </div>
              <div className="flex gap-3 flex-wrap">
                <div className="px-4 py-2 rounded-2xl bg-black/40 border border-white/10"><div className="text-[9px] font-extrabold uppercase tracking-widest text-zinc-500">LUMA</div><div className="text-lg font-extrabold text-white num">{walletXrpBalance}</div></div>
                <div className="px-4 py-2 rounded-2xl bg-black/40 border border-white/10"><div className="text-[9px] font-extrabold uppercase tracking-widest text-zinc-500">LOVE</div><div className="text-lg font-extrabold text-white num">{walletLoveBalance}</div></div>
              </div>
            </div>
            <div className="mt-4 flex flex-wrap items-center gap-3">
              {hasLoveTrust
                ? <span className="inline-flex items-center gap-2 h-10 px-4 rounded-full bg-emerald-500/10 border border-emerald-500/25 text-[11px] font-extrabold uppercase tracking-widest text-emerald-400"><ShieldCheck size={14} /> LOVE trustline active</span>
                : <button onClick={addLoveTrustline} disabled={trustBusy || !activeWallet} className="btn-primary h-10 px-5 text-xs cursor-pointer disabled:opacity-50">{trustBusy ? 'Adding…' : 'Add LOVE trustline'}</button>}
              <span className="text-[11px] text-zinc-500">LUMA is the native coin, so it needs no trustline. LOVE needs one to hold it.</span>
              {trustMsg && <span className="text-[11px] font-bold text-zinc-300">{trustMsg}</span>}
            </div>
          </div>
        </section>
      )}

      {/* Market */}
      <section className="max-w-6xl mx-auto w-full rise rise-3">
        <div className="surface overflow-hidden">
          <header className="px-7 py-5 border-b border-white/5 flex items-center justify-between">
            <div>
              <div className="text-[10px] font-extrabold uppercase tracking-[0.24em] text-zinc-500">{isLuma ? 'Mainnet tokens' : 'Network trading pairs'}</div>
              <div className="text-lg font-extrabold text-white tracking-tight mt-0.5">{isLuma ? 'Assets on LUMA' : 'Trade the ecosystem'}</div>
            </div>
            <div className="w-10 h-10 rounded-xl bg-primary/12 border border-primary/25 flex items-center justify-center text-primary"><Repeat size={16} /></div>
          </header>

          <div className={`hidden ${MARKET_GRID} gap-4 px-7 py-3 border-b border-white/5 text-[10px] font-black uppercase tracking-[0.2em] text-zinc-400`}>
            <div>Token</div><div>Price {nativeUsd ? '(USD)' : ''}</div><div>24h PNL</div><div>24h volume</div><div>Market cap</div><div className="w-[180px] text-right">Actions</div>
          </div>
          {isLuma ? (
            LUMA_TOKENS.map(t => (
              <div key={t.symbol} className={`flex flex-col ${MARKET_GRID} gap-4 px-5 md:px-7 py-5 border-b border-white/5 last:border-0 hover:bg-white/[0.025] transition-colors`}>
                <div className="flex items-center gap-4">
                  <div className="w-11 h-11 rounded-2xl flex items-center justify-center text-[10px] font-black text-white tracking-wider" style={{ background: 'var(--primary-gradient)' }}>{t.symbol.slice(0, 4)}</div>
                  <div>
                    <div className="text-lg font-black text-white">{t.symbol}</div>
                    <div className="text-[11px] text-zinc-500 font-semibold">{t.supply ? `Supply ${t.supply}` : t.note}</div>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-3 md:contents"><MarketCells k={t.symbol} /></div>
                <div className="flex gap-2.5 flex-wrap md:justify-end">
                  {t.symbol === 'LOVE' && (lovePool === 'live'
                    ? <button onClick={() => goSwap('LOVE')} className="btn-primary h-10 px-5 text-xs cursor-pointer"><Repeat size={12} /> Swap LOVE / LUMA</button>
                    : <button disabled className="btn-ghost h-10 px-5 text-xs opacity-60 cursor-not-allowed" title="The swap unlocks as soon as the LOVE/LUMA AMM pool is created">{lovePool === 'checking' ? 'Checking pool…' : 'No LOVE/LUMA pool yet'}</button>)}
                  {t.symbol !== 'LUMA' && trusted[t.symbol] && <span className="inline-flex items-center gap-1.5 h-10 px-4 rounded-full bg-emerald-500/10 border border-emerald-500/25 text-[11px] font-extrabold text-emerald-400"><ShieldCheck size={13} /> Trustline set</span>}
                  <a href={cfg.walletUrl} target="_blank" rel="noreferrer" className="btn-ghost h-10 px-5 text-xs">Trade in Starsky <ExternalLink size={12} /></a>
                </div>
              </div>
            ))
          ) : (
            pairs.map((pair, idx) => (
              <div key={idx} className={`flex flex-col ${MARKET_GRID} gap-4 px-5 md:px-7 py-5 border-b border-white/5 last:border-0 group hover:bg-white/[0.025] transition-colors`}>
                <div className="flex items-center gap-4">
                  <div className="w-11 h-11 rounded-full bg-black/60 border border-white/10 group-hover:border-primary/50 transition-colors flex items-center justify-center text-[10px] font-black text-zinc-200">{pair.short}</div>
                  <div className="text-lg font-black text-white tracking-tight">{pair.base} <span className="text-zinc-600 mx-0.5">/</span> {pair.quote}</div>
                </div>
                <div className="grid grid-cols-2 gap-3 md:contents"><MarketCells k={pair.base} /></div>
                <div className="flex gap-2.5 md:justify-end">
                  {(trusted[pair.base] || (pair.base === 'LOVE' && hasLoveTrust))
                    ? <span className="inline-flex items-center gap-1.5 h-10 px-4 rounded-full bg-emerald-500/10 border border-emerald-500/25 text-[11px] font-extrabold text-emerald-400"><ShieldCheck size={13} /> Trustline set</span>
                    : <button onClick={() => handleTrustline(pair.trustline)} className="btn-ghost h-10 px-5 text-xs cursor-pointer">Trustline</button>}
                  <button onClick={() => goSwap(pair.base)} className="btn-primary h-10 px-6 text-xs cursor-pointer">Swap</button>
                </div>
              </div>
            ))
          )}
          <footer className="px-7 py-4 bg-black/25 border-t border-white/5 flex justify-center">
            <button onClick={() => (isLuma ? onNavigate(AppView.LUMA_NETWORK) : onNavigate(AppView.TRADE_SWAP))} className="flex items-center gap-2 text-[11px] font-extrabold uppercase tracking-[0.3em] text-zinc-400 hover:text-white transition-colors cursor-pointer">
              {isLuma ? 'Network details' : 'More trading pairs'} <ChevronRight size={14} />
            </button>
          </footer>
        </div>
      </section>

      {/* Navigation grid */}
      <section className="max-w-6xl mx-auto w-full rise rise-4">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {dashboardColumns.map((col, cIdx) => (
            <div key={cIdx} className="surface p-6 md:p-7 flex flex-col gap-5 relative overflow-hidden">
              <div className="absolute -top-16 -right-16 w-44 h-44 rounded-full blur-3xl opacity-25" style={{ background: 'var(--primary-gradient)' }} />
              <div className="relative">
                <h3 className="text-lg font-extrabold tracking-tight text-white">{col.title}</h3>
                <p className="text-xs text-zinc-500 font-medium leading-relaxed mt-1">{col.subtitle}</p>
              </div>
              <div className="relative space-y-2.5">
                {col.items.map(card => {
                  const CardIcon = card.icon;
                  return (
                    <button
                      key={card.id}
                      onClick={() => {
                        if (card.id === AppView.LOVEPRIZE) {
                          localStorage.setItem('love_active_game_tab', 'scratchers');
                          onNavigate(AppView.LOVE_GAMES);
                        } else {
                          onNavigate(card.id);
                        }
                      }}
                      className="w-full text-left p-3.5 rounded-2xl bg-black/30 hover:bg-white/[0.04] border border-white/[0.06] hover:border-primary/35 transition-all group flex items-center gap-3.5 cursor-pointer"
                    >
                      <div className="w-10 h-10 rounded-xl bg-primary/10 border border-primary/20 group-hover:bg-primary/20 flex items-center justify-center shrink-0 transition-colors">
                        <CardIcon className="text-primary" size={18} />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="text-[13px] font-bold text-white truncate">{card.label}</div>
                        <div className="text-[11px] text-zinc-500 truncate">{card.desc}</div>
                      </div>
                      <ChevronRight size={15} className="text-zinc-700 group-hover:text-primary group-hover:translate-x-0.5 transition-all" />
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      </section>

      {isLuma ? (
        <section className="max-w-6xl mx-auto w-full">
          <div className="flex items-end justify-between mb-6">
            <div>
              <div className="text-[10px] font-extrabold uppercase tracking-[0.24em] text-zinc-500 mb-1">LUMA toolkit</div>
              <h3 className="text-2xl md:text-3xl font-black tracking-tight text-white">Everything you need on LUMA</h3>
            </div>
            <button onClick={() => setNetwork('XRPL')} className="btn-ghost h-10 px-5 text-xs cursor-pointer hidden sm:inline-flex">Use XRPL modules</button>
          </div>
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {[
              { t: 'Starsky wallet', d: 'Send, receive, swap, portfolio, leverage and the Social network — Mainnet and Testnet.', href: 'https://starsky-luma.org', i: WalletIcon },
              { t: 'LUMA Scan', d: 'Explorer and monitor for ledgers, transactions, accounts and tokens.', href: 'https://lumanetwork.org', i: Globe },
              { t: 'Bridge', d: 'Move USD, XRPZ, MAGIC, MINT and more between LUMA and the XRP Ledger.', href: 'https://starsky-luma.org', i: ArrowRightLeft },
              { t: 'Holder rewards', d: 'Hold tokens on LUMA and collect rewards in Starsky — 10% APY on LUMA, 5% on other tokens.', href: 'https://starsky-luma.org', i: Coins },
              { t: 'Run a node', d: 'Join as a supporting public node and strengthen network reach.', view: AppView.LUMA_NETWORK, i: Terminal },
              { t: 'Network details', d: 'Live ledger status, token issuers, bridge lanes and developer endpoints.', view: AppView.LUMA_NETWORK, i: Orbit },
            ].map((x: any) => {
              const Inner = (
                <>
                  <div className="w-12 h-12 rounded-2xl bg-primary/12 border border-primary/25 flex items-center justify-center text-primary mb-5 group-hover:scale-105 transition-transform"><x.i size={22} /></div>
                  <div className="text-base font-extrabold text-white mb-1.5 flex items-center gap-2">{x.t}{x.href && <ExternalLink size={13} className="text-zinc-600" />}</div>
                  <p className="text-[13px] text-zinc-400 leading-relaxed">{x.d}</p>
                </>
              );
              return x.href ? (
                <a key={x.t} href={x.href} target="_blank" rel="noreferrer" className="group surface surface-hover p-6 block">{Inner}</a>
              ) : (
                <button key={x.t} onClick={() => onNavigate(x.view)} className="group surface surface-hover p-6 text-left cursor-pointer">{Inner}</button>
              );
            })}
          </div>
        </section>
      ) : (
      <>
      {/* NEW SECTION: ON-CHAIN PORTAL & INTERACTIVE LIVE TERMINALS */}
      <section className="max-w-6xl mx-auto w-full">
        <div className="flex flex-col items-center mb-10">
          <div className="flex items-center gap-3 mb-2">
            <Activity size={24} className="text-primary animate-pulse" />
            <h3 className="text-3xl font-black uppercase tracking-tighter text-white">On-Chain <span className="red-gradient-text">Interactive Modules</span></h3>
          </div>
          <div className="text-[10px] font-black text-zinc-600 uppercase tracking-[0.4em] mb-4">Live cryptographic systems & emissions triggers</div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
          
          {/* MODULE 1: HOURLY EMISSION FAUCET */}
          <div className="glass-panel p-8 bg-[#070707]/90 rounded-[3rem] border-white/5 shadow-2xl relative overflow-hidden flex flex-col justify-between">
            <div className="absolute top-0 right-0 w-32 h-32 bg-primary/5 blur-[45px] rounded-full pointer-events-none"></div>
            
            <div className="space-y-6">
              <div className="flex items-center justify-between pb-4 border-b border-white/5">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 bg-primary/10 rounded-xl flex items-center justify-center border border-primary/20">
                    <Droplets className="text-primary" size={20} />
                  </div>
                  <div>
                    <h4 className="text-sm font-black uppercase tracking-widest text-white">Daily $LOVE Emission Reserve</h4>
                    <p className="text-[8.5px] text-zinc-500 font-bold uppercase tracking-wider">Gateway Protocol emissions</p>
                  </div>
                </div>
                <div className="px-3 py-1 bg-green-500/10 text-green-400 border border-green-500/20 rounded-full text-[8px] font-black uppercase tracking-widest">
                  Live Reserve
                </div>
              </div>

              {activeWallet ? (
                <div className="p-4 bg-zinc-950/40 rounded-2xl border border-white/5 space-y-2">
                  <div className="flex justify-between text-[9px] font-black uppercase tracking-widest text-zinc-500">
                    <span>Cryptographic Address</span>
                    <span className="text-emerald-400">Connected Key</span>
                  </div>
                  <div className="text-xs font-mono text-white select-all break-all">{activeWallet.address}</div>
                   <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mt-2 pt-2 border-t border-white/5">
                     <div>
                       <div className="text-[8px] text-zinc-650 font-black uppercase">Your Balance (XRP)</div>
                       <div className="text-lg font-black text-white font-mono">{walletXrpBalance}</div>
                     </div>
                     <div>
                       <div className="text-[8px] text-zinc-650 font-black uppercase">Appreciation Rewards ($LOVE)</div>
                       <div className="text-lg font-black text-primary font-mono">{walletLoveBalance}</div>
                     </div>
                   </div>
                </div>
              ) : (
                <div className="p-6 bg-zinc-950/30 rounded-2xl border border-dashed border-white/5 text-center space-y-4">
                  <p className="text-zinc-500 text-xs font-bold leading-relaxed">
                    Set up a wallet using the Portal Configuration, or generate a brand new secure private seed on-chain with 1-click:
                  </p>
                  <button 
                    onClick={handleOneClickKeyGen}
                    className="px-6 py-2.5 bg-zinc-900 hover:bg-zinc-800 text-white rounded-xl text-[10px] font-black uppercase tracking-wider transition-all border border-white/5 active:scale-95 cursor-pointer"
                  >
                    🚀 Fast 1-Click Cryptographic Generate
                  </button>
                </div>
              )}

              {faucetSuccess && (
                <div className="p-4 bg-green-500/10 border border-green-500/20 text-green-400 rounded-2xl flex items-start gap-3">
                  <CheckCircle2 size={16} className="shrink-0 mt-0.5" />
                  <div className="text-[10px] font-bold uppercase leading-normal tracking-wide">{faucetSuccess}</div>
                </div>
              )}

              {faucetError && (
                <div className="p-4 bg-red-500/10 border border-red-500/20 text-red-400 rounded-2xl flex items-start gap-3">
                  <AlertCircle size={16} className="shrink-0 mt-0.5" />
                  <div className="text-[10px] font-bold uppercase leading-normal tracking-wide">{faucetError}</div>
                </div>
              )}
            </div>

            <div className="mt-8 pt-4 border-t border-white/5 flex flex-col sm:flex-row items-center justify-between gap-4">
              <div className="text-left">
                <div className="text-[8.5px] text-zinc-650 font-black uppercase tracking-widest">Next Emission Available</div>
                <div className="text-sm font-black text-white font-mono mt-0.5">
                  {canClaimFaucet ? (
                    <span className="text-green-400 animate-pulse flex items-center gap-1.5"><Award size={14} /> Ready to Claim</span>
                  ) : (
                    <span className="text-amber-500 flex items-center gap-1.5"><Clock size={14} /> Cooldown: {faucetTimeLeft}</span>
                  )}
                </div>
              </div>

              <button
                disabled={faucetLoading || !canClaimFaucet || !activeWallet}
                onClick={handleDashboardFaucetClaim}
                className={`px-8 py-3.5 rounded-2xl text-[10px] font-black uppercase tracking-widest transition-all text-center flex items-center gap-2 border border-white/10 shadow-lg cursor-pointer ${
                  canClaimFaucet && activeWallet && !faucetLoading
                    ? 'bg-gradient-to-r from-red-500 to-amber-500 hover:scale-[1.02] text-white shadow-primary/20'
                    : 'bg-zinc-900 border-white/5 text-zinc-700 cursor-not-allowed shadow-none'
                }`}
              >
                {faucetLoading ? <Loader2 className="animate-spin" size={14} /> : <Droplets size={14} />}
                {faucetLoading ? "Submitting Ledger Request..." : "CLAIM COIN REWARDS"}
              </button>
            </div>
          </div>

          {/* MODULE 2: Automated LP Trading ROBOT */}
          <div className="glass-panel p-8 bg-[#070707]/90 rounded-[3rem] border-white/5 shadow-2xl relative overflow-hidden flex flex-col justify-between">
            <div className="absolute top-0 right-0 w-32 h-32 bg-amber-500/5 blur-[45px] rounded-full pointer-events-none"></div>

            <div className="space-y-6">
              <div className="flex items-center justify-between pb-4 border-b border-white/5">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 bg-amber-500/10 rounded-xl flex items-center justify-center border border-amber-500/20">
                    <Bot className="text-amber-500" size={20} />
                  </div>
                  <div>
                    <h4 className="text-sm font-black uppercase tracking-widest text-white">LoveBot Automated LP Scalper</h4>
                    <p className="text-[8.5px] text-zinc-500 font-bold uppercase tracking-wider">Background arbitrage & spread compiler</p>
                  </div>
                </div>
                <div className={`px-3 py-1 border rounded-full text-[8px] font-black uppercase tracking-widest flex items-center gap-1 ${
                  botRunningState 
                    ? 'bg-green-500/10 text-green-400 border-green-500/20' 
                    : 'bg-zinc-900 text-zinc-600 border-white/5'
                }`}>
                  <span className={`w-1.5 h-1.5 rounded-full ${botRunningState ? 'bg-green-400 animate-ping' : 'bg-zinc-700'}`}></span>
                  {botRunningState ? 'Live on Ledger' : 'Suspended'}
                </div>
              </div>

               <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                 <div className="p-4 bg-zinc-950/30 rounded-2xl border border-white/5">
                   <div className="text-[8px] text-zinc-500 font-black uppercase tracking-wider">AMM Spot Reference</div>
                   <div className="text-lg font-black text-white font-mono mt-1">1 XRP = {botSpotPrice ? (1 / botSpotPrice).toFixed(1) : "---"} $LOVE</div>
                   <div className="text-[8.5px] text-zinc-650 font-bold uppercase mt-1">Spot: {botSpotPrice ? botSpotPrice.toFixed(6) : "Fetching..."} XRP</div>
                 </div>

                 <div className="p-4 bg-zinc-950/30 rounded-2xl border border-white/5">
                   <div className="text-[8px] text-zinc-500 font-black uppercase tracking-wider">System Status Line</div>
                   <div className="text-[10px] font-bold text-zinc-400 leading-normal line-clamp-2 mt-1 uppercase tracking-wide">
                     {botSubStatus}
                   </div>
                 </div>
               </div>

               <div className="p-4 bg-zinc-950/40 rounded-2xl border border-white/5 space-y-3">
                 <div className="text-[8px] text-zinc-600 font-black uppercase tracking-widest">Active Reserve Liquidity Gateways</div>
                 <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[10px] font-semibold text-zinc-400 font-mono">
                   <div className="flex justify-between p-2.5 bg-black/60 rounded-xl border border-white/5">
                     <span className="text-zinc-600 font-sans font-bold uppercase text-[8px]">XRP Bal:</span>
                     <span className="text-white">{botXrpBal.toFixed(2)}</span>
                   </div>
                   <div className="flex justify-between p-2.5 bg-black/60 rounded-xl border border-white/5">
                     <span className="text-zinc-600 font-sans font-bold uppercase text-[8px]">$LOVE Bal:</span>
                     <span className="text-primary font-black">{botLoveBal.toLocaleString(undefined, { maximumFractionDigits: 0 })}</span>
                   </div>
                 </div>
               </div>
            </div>

            <div className="mt-8 pt-4 border-t border-white/5 flex items-center justify-between">
              <button 
                onClick={() => onNavigate(AppView.LOVEBOT)}
                className="text-[10px] font-black uppercase tracking-[0.2em] text-zinc-400 hover:text-white flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                Configure Parameters <ChevronRight size={14} />
              </button>

              <button
                onClick={handleToggleBot}
                disabled={botSyncing}
                className={`px-8 py-3.5 rounded-2xl text-[10px] font-black uppercase tracking-widest transition-all flex items-center gap-2 border border-white/10 shadow-lg cursor-pointer ${
                  botRunningState 
                    ? 'bg-zinc-900 border-white/5 text-red-400 hover:bg-zinc-800' 
                    : 'bg-amber-500 hover:bg-amber-600 text-black font-black hover:scale-[1.02] shadow-amber-500/10'
                }`}
              >
                {botSyncing ? (
                  <Loader2 className="animate-spin" size={14} />
                ) : botRunningState ? (
                  <Square size={14} />
                ) : (
                  <Play size={14} />
                )}
                {botRunningState ? 'TERMINATE ENGINE' : 'ACTIVATE ROBOT'}
              </button>
            </div>
          </div>

          {/* MODULE 3: INSTANT DEX SWAP CALCULATOR */}
          <div className="glass-panel p-8 bg-[#070707]/90 rounded-[3rem] border-white/5 shadow-2xl relative overflow-hidden flex flex-col justify-between">
            <div className="absolute top-0 right-0 w-32 h-32 bg-emerald-500/5 blur-[45px] rounded-full pointer-events-none"></div>

            <div className="space-y-6">
              <div className="flex items-center justify-between pb-4 border-b border-white/5">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 bg-emerald-500/10 rounded-xl flex items-center justify-center border border-emerald-500/20">
                    <Repeat className="text-emerald-400" size={20} />
                  </div>
                  <div>
                    <h4 className="text-sm font-black uppercase tracking-widest text-white">AMM Exchange & Swaps</h4>
                    <p className="text-[8.5px] text-zinc-500 font-bold uppercase tracking-wider">Fast-route automated order router</p>
                  </div>
                </div>
                <div className="text-[10px] font-mono text-zinc-650">SLIPPAGE: 1.0%</div>
              </div>

              <div className="space-y-4">
                <div className="space-y-1.5">
                  <label className="text-[8.5px] font-black text-zinc-500 uppercase tracking-widest">You Swap (XRP Balance)</label>
                  <div className="relative">
                    <input 
                      type="number" 
                      value={swapInputXrp} 
                      onChange={(e) => setSwapInputXrp(e.target.value)}
                      placeholder="Enter XRP amount"
                      className="w-full bg-zinc-950 border border-white/5 p-4 rounded-2xl text-white font-mono text-sm leading-relaxed outline-none focus:border-emerald-500/30 transition-all font-semibold"
                    />
                    <span className="absolute right-4 top-1/2 -translate-y-1/2 text-xs font-black uppercase tracking-widest text-zinc-400">XRP</span>
                  </div>
                </div>

                <div className="flex justify-center my-1">
                  <div className="w-8 h-8 rounded-full bg-zinc-900 flex items-center justify-center border border-white/5 shadow-md">
                    <ArrowRightLeft size={12} className="text-zinc-500 rotate-90" />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label className="text-[8.5px] font-black text-zinc-500 uppercase tracking-widest">You Receive (Est. Volume)</label>
                  <div className="relative">
                    <div className="w-full bg-zinc-950 border border-white/5 p-4 rounded-2xl text-primary font-mono text-sm leading-relaxed outline-none font-bold">
                      {swapOutputLove}
                    </div>
                    <span className="absolute right-4 top-1/2 -translate-y-1/2 text-xs font-black uppercase tracking-widest text-primary">LOVE</span>
                  </div>
                </div>
              </div>
            </div>

            <div className="mt-8 pt-4 border-t border-white/5 flex items-center justify-between">
              <span className="text-[8.5px] text-zinc-500 font-bold uppercase">Estimated rate loaded live from AMM</span>
              <button
                onClick={executeSimpleSwap}
                disabled={isSwapping}
                className="px-8 py-3.5 bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-teal-500 hover:to-emerald-500 font-black text-[10px] uppercase tracking-widest text-white border border-white/10 rounded-2xl shadow-lg transition-all active:scale-95 cursor-pointer"
              >
                {isSwapping ? "Routing Swap..." : "EXECUTE SWAP"}
              </button>
            </div>
          </div>

          {/* MODULE 4: RETRO XRPL CLI TERMINAL */}
          <div className="glass-panel p-8 bg-zinc-950 rounded-[3rem] border-white/5 shadow-2xl relative overflow-hidden flex flex-col h-full min-h-[380px]">
            <div className="flex items-center justify-between pb-4 border-b border-white/5 shrink-0 bg-transparent">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 bg-zinc-900 rounded-xl flex items-center justify-center border border-white/10">
                  <Terminal className="text-white" size={18} />
                </div>
                <div>
                  <h4 className="text-sm font-black uppercase tracking-widest text-white font-mono">xrpl-cli-ng</h4>
                  <p className="text-[8.5px] text-zinc-650 font-bold uppercase tracking-wider font-mono">Secure sandboxed shell terminal</p>
                </div>
              </div>
              <div className="w-3 h-3 rounded-full bg-emerald-500 animate-pulse"></div>
            </div>

            <div className="flex-1 overflow-y-auto mt-4 p-4 bg-black rounded-2xl border border-white/5 text-xs text-zinc-400 font-mono space-y-2 h-[220px] max-h-[220px] custom-scrollbar selection:bg-emerald-500/20 selection:text-white flex flex-col">
              <div className="flex-1 overflow-y-auto w-full space-y-1">
                {cliOutput.map((line, idx) => (
                  <div key={idx} className="whitespace-pre-wrap leading-relaxed select-text font-mono text-[11px]">
                    {line.startsWith('xrpl-cli-ng$') ? (
                      <span className="text-emerald-400 font-bold font-mono">{line}</span>
                    ) : line.startsWith('tesSUCCESS') ? (
                      <span className="text-green-400 font-bold font-mono">{line}</span>
                    ) : line.startsWith('Error') || line.startsWith('Fatal') || line.startsWith('Transaction Rejected') ? (
                      <span className="text-red-400 font-bold font-mono">{line}</span>
                    ) : (
                      line
                    )}
                  </div>
                ))}
                <div ref={terminalBottomRef} />
              </div>
            </div>

            <form onSubmit={handleSendCli} className="mt-4 shrink-0 flex items-center gap-2">
              <span className="text-emerald-400 font-bold font-mono text-xs shrink-0 select-none">xrpl-cli-ng$</span>
              <input
                type="text"
                value={cliInput}
                onChange={(e) => setCliInput(e.target.value)}
                placeholder="Type 'help' to review ledger commands..."
                className="flex-1 bg-black border border-white/5 p-3 rounded-xl text-white font-mono text-xs leading-none outline-none focus:border-emerald-500/30 transition-all"
              />
              <button 
                type="submit"
                className="px-4 py-3 bg-zinc-900 hover:bg-zinc-800 text-emerald-400 font-mono text-xs font-bold rounded-xl border border-white/5 active:scale-95 transition-all uppercase tracking-widest cursor-pointer"
              >
                Send
              </button>
            </form>
          </div>

        </div>
      </section>
      </>
      )}

      {!isLuma && (
      <>
      {/* Network Age Counter */}
      <div className="max-w-6xl mx-auto w-full">
        <div className="surface hairline p-6 md:p-9 flex flex-col md:flex-row items-center justify-between gap-6 md:gap-10">
          <div className="flex items-center gap-4 md:gap-6 self-start md:self-auto">
            <div className="w-12 h-12 md:w-16 md:h-16 bg-primary/10 rounded-xl md:rounded-2xl flex items-center justify-center border border-primary/20 shrink-0">
              <History size={24} className="text-primary md:w-8 md:h-8" />
            </div>
            <div>
              <h3 className="text-xl md:text-3xl font-black tracking-tight text-white text-left">Network <span className="red-gradient-text">uptime</span></h3>
              <p className="text-zinc-650 text-[8px] md:text-[9px] font-black uppercase tracking-[0.2em] md:tracking-[0.4em] mt-1 text-left">Live on the XRP Ledger since Sep 2021</p>
            </div>
          </div>
          <div className="flex items-center gap-6 md:gap-12 justify-between w-full md:w-auto border-t border-white/5 pt-4 md:border-t-0 md:pt-0">
            <div className="text-center md:text-left">
              <div className="text-3xl md:text-5xl font-black text-white tracking-tighter mb-1 num">{age.years} <span className="text-sm md:text-xl text-zinc-650">Y</span></div>
              <div className="text-[8px] md:text-[9px] text-zinc-700 font-black uppercase tracking-wider md:tracking-widest">Years Active</div>
            </div>
            <div className="w-px h-10 bg-zinc-900 hidden md:block"></div>
            <div className="text-center md:text-left">
              <div className="text-3xl md:text-5xl font-black text-white tracking-tighter mb-1 num">{age.days} <span className="text-sm md:text-xl text-zinc-650">D</span></div>
              <div className="text-[8px] md:text-[9px] text-zinc-700 font-black uppercase tracking-wider md:tracking-widest">Days Logged</div>
            </div>
            <div className="w-px h-10 bg-zinc-900 hidden md:block"></div>
            <div className="text-center md:text-left">
              <div className="text-3xl md:text-5xl font-black red-gradient-text tracking-tighter mb-1 font-mono tabular-nums">{age.seconds.toString().padStart(2, '0')}</div>
              <div className="text-[8px] md:text-[9px] text-zinc-700 font-black uppercase tracking-wider md:tracking-widest">Heartbeat</div>
            </div>
          </div>
        </div>
      </div>

      {/* Legacy Stats (Twitter Legacy) */}
      <div className="max-w-6xl mx-auto w-full">
        <div className="surface p-6 md:p-12 relative overflow-hidden">
          <div className="absolute top-0 left-0 w-full h-1 bg-primary opacity-30 animate-pulse"></div>
          <div className="flex flex-col md:flex-row items-center justify-between mb-10 md:mb-16 gap-6 md:gap-10">
            <div className="flex items-center gap-4 md:gap-8 text-left w-full md:w-auto">
              <div className="w-14 h-14 md:w-20 md:h-20 bg-primary/10 rounded-2xl md:rounded-3xl flex items-center justify-center text-primary shadow-xl border border-primary/20 shrink-0">
                <Twitter className="w-7 h-7 md:w-11 md:h-11" />
              </div>
              <div>
                <h3 className="text-2xl md:text-5xl font-black tracking-tight uppercase text-white font-sans">Twitter <span className="text-primary">Legacy</span></h3>
                <p className="text-zinc-500 text-[10px] md:text-sm font-black uppercase tracking-[0.2em] md:tracking-[0.4em] mt-1 md:mt-2 opacity-60">#1 Tipped Protocol on XRPL</p>
              </div>
            </div>
          </div>
          
          <div className="grid grid-cols-1 md:grid-cols-3 gap-8 md:gap-16">
            {[
              { label: 'Total Tips Sent', value: '20,000+', icon: Zap },
              { label: 'Asset Rank', value: '#1', icon: Star },
              { label: 'Holders', value: '5,000+', icon: HeartPulse }
            ].map((stat, idx) => (
              <div key={idx} className="group relative text-center md:text-left space-y-3 md:space-y-6">
                <stat.icon className="mx-auto md:mx-0 text-zinc-800 group-hover:text-primary transition-all w-8 h-8 md:w-10 md:h-10" />
                <div>
                  <div className="text-4xl md:text-6xl font-black text-white mb-2 md:mb-3 tracking-tighter group-hover:text-primary transition-colors num">{stat.value}</div>
                  <div className="text-[10px] md:text-[11px] text-zinc-605 uppercase tracking-[0.3em] md:tracking-[0.5em] font-black opacity-80">{stat.label}</div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
      </>
      )}

      {/* OFFICIAL PARTNERSHIPS SECTION */}
      <section className="max-w-6xl mx-auto w-full">
        <div className="flex flex-col items-center mb-10">
           <div className="flex items-center gap-3 mb-2">
              <Handshake size={20} className="text-primary" />
              <h3 className="text-3xl font-black uppercase tracking-tighter text-white">Official <span className="red-gradient-text">Partnerships</span></h3>
           </div>
           <div className="text-[10px] font-black text-zinc-650 uppercase tracking-[0.4em] mb-8">Love Coin Network Institutional Allies</div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
           {partnerships.map((partner, idx) => (
             partner.url === 'internal' ? (
               <button
                 key={idx}
                 onClick={() => onNavigate(AppView.JOY_AI)}
                 className="surface surface-hover p-6 transition-all group flex flex-col items-center justify-center text-center space-y-3 shadow-xl cursor-pointer"
               >
                 <partner.icon className={`${partner.color} group-hover:scale-110 transition-transform`} size={24} />
                 <div className="text-[11px] font-black uppercase tracking-widest text-white">{partner.name}</div>
                 <div className="text-[8px] font-black text-zinc-600 uppercase tracking-widest font-mono">INTERNAL BOT</div>
               </button>
             ) : (
               <a
                 key={idx}
                 href={partner.url}
                 target="_blank"
                 className="surface surface-hover p-6 transition-all group flex flex-col items-center justify-center text-center space-y-3 shadow-xl"
               >
                 <partner.icon className={`${partner.color} group-hover:scale-110 transition-transform`} size={24} />
                 <div className="text-[11px] font-black uppercase tracking-widest text-white">{partner.name}</div>
                 <div className="text-[8px] font-black text-zinc-600 uppercase tracking-widest flex items-center gap-1 font-mono">
                   {partner.url.replace('https://', '')} <ExternalLink size={8} />
                 </div>
               </a>
             )
           ))}
        </div>
      </section>

      {/* Sub Links */}
      <div className="flex flex-wrap justify-center items-center gap-x-12 gap-y-6 text-[11px] font-black uppercase tracking-[0.5em] text-zinc-600 mt-4">
         <button onClick={() => onNavigate(AppView.TREASURY)} className="hover:text-primary transition-colors flex items-center gap-2 group cursor-pointer"><LockKeyhole size={14} /> Treasury</button>
         <button onClick={() => onNavigate(AppView.ABOUT)} className="hover:text-primary transition-colors flex items-center gap-2 group cursor-pointer"><Info size={14} /> About Network</button>
         <a href="https://discord.gg/w47Rd5Fj65" target="_blank" className="hover:text-primary transition-colors flex items-center gap-2 group"><FileText size={14} /> Whitepaper</a>
      </div>
    </div>
  );
};

export default Dashboard;
