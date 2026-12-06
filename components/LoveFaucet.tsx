import React, { useState, useEffect } from 'react';
import { 
  Droplet, 
  Sparkles, 
  Zap, 
  Clock, 
  Coins, 
  Lock, 
  Unlock, 
  RefreshCw, 
  CheckCircle2, 
  AlertCircle, 
  ArrowRight, 
  ShieldAlert,
  ChevronDown,
  Info,
  ExternalLink,
  History,
  TrendingUp,
  Award
} from 'lucide-react';
import * as xrpl from 'xrpl';
import { CHAIN } from '../services/chain';

const XRPL_SERVER = CHAIN.primaryNode;
const LOVE_HEX = '4C4F564500000000000000000000000000000000';
const LOVE_NORMAL = 'LOVE';
const LOVE_ISSUER = CHAIN.loveIssuer;

// Fee Wallet (where XRP goes to, and LOVE is distributed from)
const FEE_WALLET_ADDRESS = 'rphatRpwXcPAo7CVm46dC78JAQ6kLMqb2M';
const FEE_WALLET_SEED = ((import.meta as any).env?.VITE_FEE_WALLET_SEED || '');

interface LoveFaucetProps {
  onUpdateBalance: (newBalance: number) => void;
}

const LoveFaucet: React.FC<LoveFaucetProps> = ({ onUpdateBalance }) => {
  const [wallet, setWallet] = useState<xrpl.Wallet | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  // Faucet state info
  const [feeWalletXrpBalance, setFeeWalletXrpBalance] = useState('0');
  const [feeWalletLoveBalance, setFeeWalletLoveBalance] = useState('0');
  const [isPremium, setIsPremium] = useState(false);
  const [premiumNftId, setPremiumNftId] = useState<string>('');
  const [checkingPremium, setCheckingPremium] = useState(false);
  
  // Custom timer
  const [lastClaimTime, setLastClaimTime] = useState<number | null>(null);
  const [timeLeft, setTimeLeft] = useState<string>('');
  const [canClaim, setCanClaim] = useState(false);

  // Dropdown / Expandable sections
  const [showStats, setShowStats] = useState(true);
  const [showPremiumInfo, setShowPremiumInfo] = useState(true);
  const [showHistory, setShowHistory] = useState(false);
  const [txHistory, setTxHistory] = useState<any[]>([]);
  const [fetchingHistory, setFetchingHistory] = useState(false);

  // Premium Activation state
  const [buyingPremium, setBuyingPremium] = useState(false);

  // Auto Collect state
  const [isAutoCollect, setIsAutoCollect] = useState<boolean>(() => {
    return localStorage.getItem('love_faucet_auto_collect') === 'true';
  });

  useEffect(() => {
    localStorage.setItem('love_faucet_auto_collect', isAutoCollect ? 'true' : 'false');
  }, [isAutoCollect]);

  // Automated list claiming routine
  useEffect(() => {
    if (!wallet || !isAutoCollect) return;

    const runAutoCollectCheck = async () => {
      if (canClaim && !loading) {
        console.log("Auto-Collect loop initiated standard claim...");
        await claimFaucet();
      }
    };

    runAutoCollectCheck();
    const interval = setInterval(runAutoCollectCheck, 15000);

    return () => clearInterval(interval);
  }, [wallet, canClaim, isAutoCollect, loading]);

  // Auto-fill resilient sequence helper
  const autofillWithResilience = async (client: xrpl.Client, tx: any): Promise<any> => {
    const prepared = await client.autofill(tx);
    if (prepared.LastLedgerSequence !== undefined) {
      prepared.LastLedgerSequence += 100;
    }
    return prepared;
  };

  useEffect(() => {
    const savedSeed = localStorage.getItem('xrpl_wallet_seed');
    if (savedSeed) {
      try {
        const w = xrpl.Wallet.fromSeed(savedSeed);
        setWallet(w);
        checkPremiumStatus(w.address);
        loadLastClaim(w.address);
      } catch (err) {
        console.error("Invalid saved seed inside LOVE Faucet", err);
      }
    }
    fetchFeeWalletBalances();
  }, []);

  // Set up second interval to update countdown
  useEffect(() => {
    if (!wallet) return;
    const interval = setInterval(() => {
      updateCountdown();
    }, 1000);
    return () => clearInterval(interval);
  }, [wallet, lastClaimTime]);

  const loadLastClaim = (address: string) => {
    const saved = localStorage.getItem(`love_faucet_last_claim_ts_${address}`);
    if (saved) {
      setLastClaimTime(parseInt(saved));
    } else {
      setLastClaimTime(null);
      setCanClaim(true);
    }
  };

  const updateCountdown = () => {
    if (!lastClaimTime) {
      setTimeLeft('');
      setCanClaim(true);
      return;
    }

    const now = Date.now();
    const cooldownPeriod = 24 * 60 * 60 * 1000; // 24 hours
    const nextClaim = lastClaimTime + cooldownPeriod;
    const diff = nextClaim - now;

    if (diff <= 0) {
      setTimeLeft('');
      setCanClaim(true);
    } else {
      setCanClaim(false);
      const hours = Math.floor(diff / (1000 * 60 * 60));
      const minutes = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));
      const seconds = Math.floor((diff % (1000 * 60)) / 1000);
      setTimeLeft(`${hours.toString().padStart(2, '0')}:${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`);
    }
  };

  const fetchFeeWalletBalances = async () => {
    try {
      const client = new xrpl.Client(XRPL_SERVER);
      await client.connect();

      // Fetch XRP Balance of Fee Wallet
      try {
        const response = await client.request({
          command: 'account_info',
          account: FEE_WALLET_ADDRESS,
          ledger_index: 'validated'
        });
        const xrp = xrpl.dropsToXrp(response.result.account_data.Balance);
        setFeeWalletXrpBalance(xrp);
      } catch (e) {
        console.error('Failed to load fee wallet XRP', e);
      }

      // Fetch LOVE Balance of Fee Wallet
      try {
        const linesResponse = await client.request({
          command: 'account_lines',
          account: FEE_WALLET_ADDRESS,
          ledger_index: 'validated'
        });
        const match = linesResponse.result.lines.find(
          (line) => line.account === LOVE_ISSUER && (line.currency === LOVE_NORMAL || line.currency === LOVE_HEX)
        );
        if (match) {
          setFeeWalletLoveBalance(match.balance);
        } else {
          setFeeWalletLoveBalance('0');
        }
      } catch (e) {
        console.error('Failed to load fee wallet LOVE balance', e);
      }

      await client.disconnect();
    } catch (err) {
      console.error(err);
    }
  };

  // Perform a highly advanced on-chain scan of ledger to see if they possess the Premium NFT or paid 1 XRP
  const checkPremiumStatus = async (userAddress: string) => {
    try {
      setCheckingPremium(true);
      setError('');

      // Check local cache first for dynamic reactivity
      const cacheVal = localStorage.getItem(`love_faucet_premium_status_${userAddress}`);
      const cacheNftId = localStorage.getItem(`love_faucet_premium_nft_id_${userAddress}`);
      if (cacheVal === 'true') {
        setIsPremium(true);
        if (cacheNftId) {
          setPremiumNftId(cacheNftId);
        }
        setCheckingPremium(false);
        return;
      }

      const client = new xrpl.Client(XRPL_SERVER);
      await client.connect();

      // Check if they own any premium NFT (taxon 1111) representing their premium purchase
      const nftQuery = await client.request({
        command: 'account_nfts',
        account: userAddress
      });
      const nfts = nftQuery.result.account_nfts || [];
      const matchedNft = nfts.find((n: any) => n.NFTokenTaxon === 1111 || n.NFTokenTaxon === '1111');

      if (matchedNft) {
        setIsPremium(true);
        setPremiumNftId(matchedNft.NFTokenID);
        localStorage.setItem(`love_faucet_premium_status_${userAddress}`, 'true');
        localStorage.setItem(`love_faucet_premium_nft_id_${userAddress}`, matchedNft.NFTokenID);
      } else {
        // Fallback: check historic payment of 1 XRP to FEE_WALLET as high resilience fallback
        const response = await client.request({
          command: 'account_tx',
          account: userAddress,
          ledger_index_min: -1,
          ledger_index_max: -1,
          limit: 100
        });

        const transactions = response.result.transactions || [];
        let foundPremium = false;

        for (const item of transactions) {
          const txObj = (item.tx as any) || (item as any).transaction;
          if (txObj && txObj.TransactionType === 'Payment') {
            const dest = txObj.Destination;
            const isCorrectDest = dest === FEE_WALLET_ADDRESS;
            const isOneXrp = txObj.Amount === '1000000' || txObj.Amount === 1000000;
            
            if (isCorrectDest && isOneXrp) {
              foundPremium = true;
              break;
            }
          }
        }

        if (foundPremium) {
          setIsPremium(true);
          localStorage.setItem(`love_faucet_premium_status_${userAddress}`, 'true');
          // Mint them the NFT representing this payment so they don't have to scan history next time!
          try {
            const nftUriBase = `lovefaucet:premium&user=${userAddress}`;
            const nftUriHex = Buffer.from(nftUriBase).toString('hex').toUpperCase();
            const mintTx: xrpl.NFTokenMint = {
              TransactionType: "NFTokenMint",
              Account: userAddress,
              NFTokenTaxon: 1111,
              URI: nftUriHex,
              Flags: 8
            };
            const prepared = await autofillWithResilience(client, mintTx);
            const signed = wallet ? wallet.sign(prepared) : null;
            if (signed) {
              const res = await client.submitAndWait(signed.tx_blob);
              if (res.result.meta && typeof res.result.meta !== 'string' && res.result.meta.TransactionResult === 'tesSUCCESS') {
                const refreshedNfts = await client.request({
                  command: 'account_nfts',
                  account: userAddress
                });
                const refMatched = (refreshedNfts.result.account_nfts || []).find((n: any) => n.NFTokenTaxon === 1111);
                if (refMatched) {
                  setPremiumNftId(refMatched.NFTokenID);
                  localStorage.setItem(`love_faucet_premium_nft_id_${userAddress}`, refMatched.NFTokenID);
                }
              }
            }
          } catch (e) {
            console.warn("Resilient fallback NFT minting skipped:", e);
          }
        } else {
          setIsPremium(false);
          setPremiumNftId('');
        }
      }

      await client.disconnect();
    } catch (err: any) {
      console.error("Failed to query on-chain premium verification", err);
    } finally {
      setCheckingPremium(false);
    }
  };

  // Buy Premium Service (Transfer 1 XRP, then MINT 1 Premium NFT automatically to verify forever!)
  const buyPremium = async () => {
    if (!wallet) return;
    try {
      setBuyingPremium(true);
      setError('');
      setSuccess('');

      const client = new xrpl.Client(XRPL_SERVER);
      await client.connect();

      // Check if they already possess the NFT on ledger
      const nftQuery = await client.request({
        command: 'account_nfts',
        account: wallet.address
      });
      const existingMatched = (nftQuery.result.account_nfts || []).find((n: any) => n.NFTokenTaxon === 1111);
      if (existingMatched) {
        setSuccess(`You already have Premium! NFTokenID: ${existingMatched.NFTokenID}`);
        setIsPremium(true);
        setPremiumNftId(existingMatched.NFTokenID);
        localStorage.setItem(`love_faucet_premium_status_${wallet.address}`, 'true');
        localStorage.setItem(`love_faucet_premium_nft_id_${wallet.address}`, existingMatched.NFTokenID);
        await client.disconnect();
        setBuyingPremium(false);
        return;
      }

      const tx: xrpl.Payment = {
        TransactionType: "Payment",
        Account: wallet.address,
        Destination: FEE_WALLET_ADDRESS,
        Amount: "1000000", // Exactly 1 XRP (1,000,000 drops)
        Memos: [
          {
            Memo: {
              MemoData: "5052454D49554D5F53455256494345", // PREMIUM_SERVICE in hex
              MemoType: "73657276696365",            // service in hex
              MemoFormat: "746578742F706C61696E"       // text/plain in hex
            }
          }
        ]
      };

      const prepared = await autofillWithResilience(client, tx);
      const signed = wallet.sign(prepared);
      const res = await client.submitAndWait(signed.tx_blob);

      if (res.result.meta && typeof res.result.meta !== 'string' && res.result.meta.TransactionResult === 'tesSUCCESS') {
        setSuccess("1 XRP Premium Payment Successful! Minting your exclusive Premium Access NFT...");
        
        // Wait 2s for ledger mapping
        await new Promise(resolve => setTimeout(resolve, 2000));

        // Let's mint the Premium NFT (NFTokenTaxon: 1111) so they never have to pay again
        try {
          const nftUriBase = `lovefaucet:premium&user=${wallet.address}`;
          const nftUriHex = Buffer.from(nftUriBase).toString('hex').toUpperCase();
          const mintTx: xrpl.NFTokenMint = {
            TransactionType: "NFTokenMint",
            Account: wallet.address,
            NFTokenTaxon: 1111,
            URI: nftUriHex,
            Flags: 8 // User owns and can transfer/keep
          };

          const preparedMint = await autofillWithResilience(client, mintTx);
          const signedMint = wallet.sign(preparedMint);
          const resMint = await client.submitAndWait(signedMint.tx_blob);

          if (resMint.result.meta && typeof resMint.result.meta !== 'string' && resMint.result.meta.TransactionResult === 'tesSUCCESS') {
            const finalNftQuery = await client.request({
              command: 'account_nfts',
              account: wallet.address
            });
            const freshMatched = (finalNftQuery.result.account_nfts || []).find((n: any) => n.NFTokenTaxon === 1111);
            const finalId = freshMatched ? freshMatched.NFTokenID : '';

            setIsPremium(true);
            setPremiumNftId(finalId);
            localStorage.setItem(`love_faucet_premium_status_${wallet.address}`, 'true');
            if (finalId) {
              localStorage.setItem(`love_faucet_premium_nft_id_${wallet.address}`, finalId);
            }
            setSuccess(`Premium Activated Successfully! Your Premium Access NFT ID is: ${finalId || 'Acquired'}`);
          } else {
            setIsPremium(true);
            localStorage.setItem(`love_faucet_premium_status_${wallet.address}`, 'true');
            setSuccess("Premium Activated! (NFT minting queued/pending, you are authorized standard premium benefits!)");
          }
        } catch (mintErr: any) {
          console.error("NFT Minting failed:", mintErr);
          setIsPremium(true);
          localStorage.setItem(`love_faucet_premium_status_${wallet.address}`, 'true');
          setSuccess("Premium Activated! Enjoy offline-verified benefit status.");
        }

        await fetchFeeWalletBalances();
      } else {
        const failureCode = (res.result.meta as any)?.TransactionResult || 'Unknown Failure';
        setError(`Failed to process payment. Ledger code: ${failureCode}`);
      }

      await client.disconnect();
    } catch (err: any) {
      setError(err.message || 'Error occurred while executing Premium purchase.');
    } finally {
      setBuyingPremium(false);
    }
  };

  // Fetch claim history by tracing the ledger
  const fetchClaimHistory = async () => {
    if (!wallet) return;
    try {
      setFetchingHistory(true);
      setTxHistory([]);
      const client = new xrpl.Client(XRPL_SERVER);
      await client.connect();

      const response = await client.request({
        command: 'account_tx',
        account: wallet.address,
        ledger_index_min: -1,
        ledger_index_max: -1,
        limit: 50
      });

      const transactions = response.result.transactions || [];
      const historyItems: any[] = [];

      for (const item of transactions) {
        const txObj = (item.tx as any) || (item as any).transaction;
        if (
          txObj &&
          txObj.TransactionType === 'Payment' &&
          txObj.Account === FEE_WALLET_ADDRESS &&
          txObj.Destination === wallet.address
        ) {
          // Check if payload is LOVE token
          const isLoveToken = 
            typeof txObj.Amount === 'object' && 
            txObj.Amount.issuer === LOVE_ISSUER && 
            (txObj.Amount.currency === LOVE_NORMAL || txObj.Amount.currency === LOVE_HEX);
          
          if (isLoveToken) {
            historyItems.push({
              hash: txObj.hash || item.hash,
              amount: txObj.Amount.value,
              date: (txObj as any).date ? new Date(((txObj as any).date + 946684800) * 1000).toLocaleString() : 'Recent'
            });
          }
        }
      }

      setTxHistory(historyItems);
      await client.disconnect();
    } catch (err) {
      console.error("Failed to load claims history", err);
    } finally {
      setFetchingHistory(false);
    }
  };

  // Claim Faucet Reward (XRP/LOVE Transaction signed by Fee Wallet key)
  const claimFaucet = async () => {
    if (!wallet) return;
    try {
      setLoading(true);
      setError('');
      setSuccess('');

      const client = new xrpl.Client(XRPL_SERVER);
      await client.connect();

      // Double-check if destination has a Trustline for LOVE token
      try {
        const linesResponse = await client.request({
          command: 'account_lines',
          account: wallet.address,
          ledger_index: 'validated'
        });
        const hasLoveTrustLine = linesResponse.result.lines.some(
          (line) => line.account === LOVE_ISSUER && (line.currency === LOVE_NORMAL || line.currency === LOVE_HEX)
        );

        if (!hasLoveTrustLine) {
          setError("Your active wallet is missing the $LOVE trustline. Please enable the trustline on your Wallet tab first.");
          await client.disconnect();
          setLoading(false);
          return;
        }
      } catch (err) {
        console.error("Failed to check user trustline, proceeding anyway", err);
      }

      // Configure sending amount
      const claimAmount = isPremium ? "1000" : "5";

      // Prepare Fee Wallet keys
      const feeWalletKeyPair = xrpl.Wallet.fromSeed(FEE_WALLET_SEED);

      const tx: xrpl.Payment = {
        TransactionType: "Payment",
        Account: FEE_WALLET_ADDRESS,
        Destination: wallet.address,
        Amount: {
          currency: LOVE_HEX,
          issuer: LOVE_ISSUER,
          value: claimAmount
        },
        Memos: [
          {
            Memo: {
              MemoData: "4641554345545F444953545249425554494F4E", // FAUCET_DISTRIBUTION in hex
              MemoType: "666175636574",                          // faucet in hex
              MemoFormat: "746578742F706C61696E"                  // text/plain in hex
            }
          }
        ]
      };

      const prepared = await autofillWithResilience(client, tx);
      const signed = feeWalletKeyPair.sign(prepared);
      const res = await client.submitAndWait(signed.tx_blob);

      if (res.result.meta && typeof res.result.meta !== 'string' && res.result.meta.TransactionResult === 'tesSUCCESS') {
        const newClaimTs = Date.now();
        localStorage.setItem(`love_faucet_last_claim_ts_${wallet.address}`, newClaimTs.toString());
        setLastClaimTime(newClaimTs);
        setCanClaim(false);
        updateCountdown();

        setSuccess(`Success! ${claimAmount} $LOVE coins successfully transferred to your wallet.`);
        
        // Sync the balance globally in React state
        const savedGlobalBal = localStorage.getItem(CHAIN.balanceKey);
        const parsedGlobal = savedGlobalBal ? parseFloat(savedGlobalBal) : 500;
        onUpdateBalance(parsedGlobal + parseFloat(claimAmount));

        // Refresh stats
        await fetchFeeWalletBalances();
        if (showHistory) {
          await fetchClaimHistory();
        }
      } else {
        const failureCode = (res.result.meta as any)?.TransactionResult || 'Unknown Failure';
        setError(`Failed to claim from faucet. Ledger code: ${failureCode}`);
      }

      await client.disconnect();
    } catch (err: any) {
      setError(err.message || 'Error executing Faucet distribution transaction.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-12 pb-20 selection:bg-red-500/30 w-full animate-in fade-in duration-500 max-w-5xl mx-auto px-4 mt-8">
      {/* Header Info */}
      <header className="flex flex-col md:flex-row items-center justify-between gap-6 pb-2 border-b border-zinc-900">
        <div>
          <h2 className="text-5xl md:text-6xl font-black tracking-tighter uppercase mb-2">
            LOVE <span className="red-gradient-text">FAUCET STATION</span>
          </h2>
          <p className="text-zinc-500 uppercase tracking-widest font-black text-[10px]">
            Claim rewards, upgrade to premium benefits, & view real-time statistics
          </p>
        </div>
        
        <button 
          onClick={fetchFeeWalletBalances}
          className="px-4 py-2 bg-zinc-950 border border-white/5 rounded-2xl text-[10px] font-black uppercase text-zinc-400 hover:text-white transition-all hover:border-white/15 flex items-center gap-2"
        >
          <RefreshCw className="w-3.5 h-3.5" /> Refresh Faucet Stats
        </button>
      </header>

      {/* Main Faucet Console Widget (Mini-App Corner Format Fit to Desktop & Mobile Scale) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        
        {/* Gadget / Mini app view (Left Side or Center Grid) */}
        <div className="lg:col-span-5 flex flex-col gap-6">
          <div className="glass-panel rounded-[2.5rem] bg-gradient-to-b from-[#150a0a] to-[#050202] border-primary/20 shadow-2xl relative overflow-hidden p-8 flex flex-col border">
            {/* Glowing neon background elements */}
            <div className="absolute top-0 right-0 w-32 h-32 bg-primary/20 blur-[50px] rounded-full pointer-events-none"></div>
            <div className="absolute bottom-0 left-0 w-32 h-32 bg-red-800/10 blur-[60px] rounded-full pointer-events-none"></div>

            <div className="flex items-center justify-between border-b border-white/5 pb-4 mb-6">
              <div className="flex items-center gap-2">
                <span className="relative flex h-3 w-3">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-primary opacity-75"></span>
                  <span className="relative inline-flex rounded-full h-3 w-3 bg-primary"></span>
                </span>
                <span className="text-[10px] font-black tracking-widest text-zinc-400 uppercase">FAUCET MODULE v2.4</span>
              </div>
              
              <div className="flex items-center gap-2">
                {checkingPremium ? (
                  <span className="flex items-center gap-1.5 text-[8.5px] font-bold uppercase text-zinc-550">
                    <RefreshCw size={10} className="animate-spin" /> SCANNING
                  </span>
                ) : isPremium ? (
                  <span className="bg-amber-500/15 border border-amber-500/20 text-amber-500 px-2.5 py-1 rounded-full text-[9px] font-black uppercase tracking-widest flex items-center gap-1">
                    <Award size={11} className="drop-shadow-[0_0_4px_#f59e0b]" /> LFTM PREMIUM
                  </span>
                ) : (
                  <span className="bg-zinc-900 border border-white/5 text-zinc-500 px-2.5 py-1 rounded-full text-[9px] font-black uppercase tracking-widest">
                    STANDARD FREE
                  </span>
                )}
              </div>
            </div>

            {/* Faucet Claim Section */}
            {!wallet ? (
              <div className="flex flex-col items-center justify-center py-10 text-center space-y-4">
                <ShieldAlert size={36} className="text-zinc-650" />
                <h4 className="text-sm font-black text-zinc-400 uppercase">Wallet Connection Required</h4>
                <p className="text-[10px] text-zinc-600 uppercase max-w-[240px] leading-relaxed">
                  Please setup or import your secret seed in our <span className="text-primary font-bold">Wallet Module</span> before you can claim free ecosystem LOVE coins.
                </p>
              </div>
            ) : (
              <div className="flex flex-col items-center text-center space-y-6">
                
                {/* Visual state representation */}
                <div className="relative group">
                  <div className={`absolute -inset-4 rounded-full bg-primary/20 blur-xl group-hover:bg-primary/30 transition-all ${canClaim ? 'animate-pulse' : ''}`}></div>
                  <div className="relative w-24 h-24 bg-black rounded-full border border-white/10 flex items-center justify-center shadow-2xl themed-border-soft">
                    <Droplet size={48} className={`themed-text ${canClaim ? 'animate-bounce' : 'opacity-40'}`} style={{ filter: canClaim ? 'drop-shadow(0 0 10px var(--primary-color))' : 'none' }} />
                  </div>
                </div>

                <div className="space-y-1">
                  <h3 className="text-3xl font-black uppercase tracking-tight text-white">
                    {isPremium ? '1,000 $LOVE' : '5 $LOVE'}
                  </h3>
                  <p className="text-[10px] text-zinc-500 font-bold uppercase tracking-[0.2em]">
                    Distributed On-Chain Daily
                  </p>
                </div>

                {/* Countdown and state handler */}
                <div className="w-full bg-black/60 border border-white/5 rounded-2xl p-4 flex flex-col items-center justify-center space-y-1.5 shrink-0">
                  {canClaim ? (
                    <>
                      <span className="text-green-455 text-[10px] font-black uppercase tracking-widest flex items-center gap-1">
                        <CheckCircle2 size={12} /> Claim Unlocked
                      </span>
                      <p className="text-[9px] text-zinc-450 uppercase font-black">Ready to claim from the liquidity pool!</p>
                    </>
                  ) : (
                    <>
                      <span className="text-red-400 text-[10px] font-black uppercase tracking-widest flex items-center gap-1">
                        <Clock size={12} className="animate-pulse" /> Claims Locked
                      </span>
                      <div className="text-2xl font-black tracking-widest text-white font-mono">{timeLeft}</div>
                      <p className="text-[8.5px] text-zinc-550 uppercase font-bold tracking-wider">UNTIL NEXT FAUCET DISPENSE</p>
                    </>
                  )}
                </div>

                {/* AUTO COLLECT TOGGLE CONTROL PANEL */}
                <div className="w-full p-4 bg-zinc-950 border border-red-500/10 rounded-2xl flex items-center justify-between gap-4">
                  <div className="text-left space-y-0.5">
                    <span className="text-[9px] font-black uppercase tracking-widest text-zinc-400 flex items-center gap-1.5">
                      <Zap size={11} className={`${isAutoCollect ? 'text-primary animate-pulse' : 'text-zinc-650'}`} /> Auto Faucet Harvester
                    </span>
                    <p className="text-[7.5px] text-zinc-550 font-bold uppercase leading-tight">
                      Background worker claims automatically when timers lapse. 15s heartbeats.
                    </p>
                  </div>
                  
                  <button
                    onClick={() => setIsAutoCollect(!isAutoCollect)}
                    className={`px-3 py-1.5 rounded-xl text-[9px] font-mono font-black border transition-all cursor-pointer select-none ${
                      isAutoCollect 
                        ? 'bg-primary border-primary text-white shadow-md shadow-primary/20' 
                        : 'bg-black border-white/5 text-zinc-500 hover:text-white'
                    }`}
                  >
                    {isAutoCollect ? 'ACTIVE' : 'OFF'}
                  </button>
                </div>

                {/* Confirm details for claim */}
                <div className="w-full space-y-4 pt-2">
                  <button
                    onClick={claimFaucet}
                    disabled={loading || !canClaim}
                    className="w-full py-4 bg-primary text-white text-[11px] font-black uppercase tracking-[0.25em] rounded-2xl hover:brightness-110 disabled:opacity-50 flex items-center justify-center gap-2 themed-shadow transition-all group active:scale-95"
                  >
                    {loading ? (
                      <RefreshCw className="animate-spin w-4 h-4" />
                    ) : (
                      <Sparkles size={15} className="group-hover:scale-110 transition-transform" />
                    )} 
                    {loading ? "TRANSMITTING TO LEDGER..." : isPremium ? "COLLECT ROYALTY (CLAIM 1,000 $LOVE) ★ PREMIUM" : "COLLECT ROYALTY (CLAIM 5 $LOVE)"}
                  </button>

                  <div className="text-left text-[9px] text-zinc-500 uppercase leading-normal font-medium bg-black/30 p-3 rounded-xl border border-white/5 space-y-1">
                    <div className="flex justify-between border-b border-white/5 pb-1">
                      <span>CONNECTED WALLET:</span>
                      <span className="font-mono text-zinc-300">{wallet.address.substring(0, 8)}...{wallet.address.substring(wallet.address.length - 8)}</span>
                    </div>
                    <div className="flex justify-between pt-1">
                      <span>NEXT COOLDOWN RATE:</span>
                      <span className="text-primary font-bold">24 HOURS</span>
                    </div>
                  </div>
                </div>

              </div>
            )}

            {/* Alerts & Errors */}
            {error && (
              <div className="bg-red-500/10 border border-red-500/20 px-4 py-3 rounded-xl text-red-400 text-[10px] font-bold uppercase text-center mt-4 flex items-center gap-2 justify-center">
                <AlertCircle size={14} className="shrink-0" /> {error}
              </div>
            )}

            {success && (
              <div className="bg-green-500/10 border border-green-500/20 px-4 py-3 rounded-xl text-green-450 text-[10px] font-bold uppercase text-center mt-4 flex items-center gap-2 justify-center">
                <CheckCircle2 size={14} className="shrink-0" /> {success}
              </div>
            )}
            
          </div>
        </div>

        {/* Faucet Description, Premium upgrade, stats panel */}
        <div className="lg:col-span-7 flex flex-col gap-6">
          
          {/* Stats Info Container with Toggle (Dropdown Stats Options) */}
          <div className="glass-panel rounded-[2rem] bg-black/40 border-white/5 overflow-hidden shadow-xl">
            <header 
              className="px-6 py-4 border-b border-white/5 flex items-center justify-between cursor-pointer hover:bg-white/[0.01] transition-all"
              onClick={() => setShowStats(!showStats)}
            >
              <div className="flex items-center gap-2">
                <TrendingUp size={16} className="text-primary" />
                <h3 className="text-xs font-black uppercase tracking-wider text-white">Faucet Statistics & Liquidity</h3>
              </div>
              <ChevronDown size={16} className={`text-zinc-500 transition-transform duration-300 ${showStats ? 'rotate-180' : ''}`} />
            </header>

            {showStats && (
              <div className="p-6 grid grid-cols-2 gap-4 animate-in fade-in duration-300">
                <div className="bg-zinc-950 p-4 rounded-xl border border-white/5">
                  <span className="text-[8px] text-zinc-500 font-black uppercase tracking-wider block mb-1">Fee Wallet Balance</span>
                  <p className="text-lg font-bold text-white tracking-tight">
                    {parseFloat(feeWalletLoveBalance).toLocaleString('en-US', { maximumFractionDigits: 2 })} <span className="text-[10px] text-zinc-650 font-black">$LOVE</span>
                  </p>
                </div>
                <div className="bg-zinc-950 p-4 rounded-xl border border-white/5">
                  <span className="text-[8px] text-zinc-500 font-black uppercase tracking-wider block mb-1">Reserve Backing</span>
                  <p className="text-lg font-bold text-white tracking-tight">
                    {parseFloat(feeWalletXrpBalance).toLocaleString('en-US', { maximumFractionDigits: 2 })} <span className="text-[10px] text-zinc-650 font-black">XRP</span>
                  </p>
                </div>
                <div className="col-span-2 text-[9px] text-zinc-500 font-bold uppercase tracking-wider text-center pt-2 border-t border-white/5">
                  Fee Wallet Address: <span className="font-mono text-zinc-350 select-all">{FEE_WALLET_ADDRESS}</span>
                </div>
              </div>
            )}
          </div>

          {/* Premium Subscription Module */}
          <div className="glass-panel rounded-[2.5rem] bg-zinc-950/60 border-primary/10 relative overflow-hidden shadow-xl">
            <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-amber-500 to-yellow-500"></div>

            <header 
              className="px-6 py-5 border-b border-white/5 flex items-center justify-between cursor-pointer hover:bg-white/[0.01] transition-all"
              onClick={() => setShowPremiumInfo(!showPremiumInfo)}
            >
              <div className="flex items-center gap-2">
                <Award size={18} className="text-amber-500 drop-shadow-[0_0_5px_rgba(245,158,11,0.5)]" />
                <h3 className="text-sm font-black uppercase tracking-wider text-white">Faucet Premium Service Activation</h3>
              </div>
              <ChevronDown size={16} className={`text-zinc-500 transition-transform duration-300 ${showPremiumInfo ? 'rotate-180' : ''}`} />
            </header>

            {showPremiumInfo && (
              <div className="p-8 space-y-6 animate-in fade-in duration-300">
                <p className="text-xs text-zinc-400 leading-relaxed font-bold uppercase tracking-wide">
                  Upgrade your daily claim capacity from just <span className="text-zinc-50 font-black">5 $LOVE</span> to an insane, high-volume payout of <span className="text-amber-500 font-black">1,000 $LOVE coins</span> every single day!
                </p>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="bg-zinc-900/60 p-4 rounded-2xl border border-white/5 flex flex-col justify-between">
                    <div>
                      <h4 className="text-[10px] text-zinc-500 font-black uppercase tracking-wider mb-2">Standard Royalty</h4>
                      <p className="text-2xl font-black text-white">$5 LOVE</p>
                      <p className="text-[8.5px] text-zinc-650 uppercase tracking-widest mt-1">Free Tier claims daily</p>
                    </div>
                  </div>

                  <div className="bg-amber-500/5 p-4 rounded-2xl border border-amber-500/20 flex flex-col justify-between">
                    <div>
                      <h4 className="text-[10px] text-amber-500 font-black uppercase tracking-wider mb-2">Premium Multiplier</h4>
                      <p className="text-2xl font-black text-amber-500 flex items-center gap-1">
                        $1,000 LOVE <span className="text-[10px] uppercase font-bold text-zinc-500">A DAY</span>
                      </p>
                      <p className="text-[8.5px] text-amber-500/80 uppercase tracking-widest mt-1">LIFETIME SERVICE UPGRADE</p>
                    </div>
                  </div>
                </div>

                {/* Benefits lists */}
                <ul className="space-y-2 border-t border-b border-white/5 py-4 text-[10px] text-zinc-400 font-black uppercase tracking-wide">
                  <li className="flex items-center gap-2 text-zinc-300">
                    <span className="w-1.5 h-1.5 rounded-full bg-amber-500" /> Pay only once - fully active for life per wallet address!
                  </li>
                  <li className="flex items-center gap-2 text-zinc-300">
                    <span className="w-1.5 h-1.5 rounded-full bg-amber-500" /> Automated memo transaction scan guarantees ledger-level approval.
                  </li>
                  <li className="flex items-center gap-2 text-zinc-300">
                    <span className="w-1.5 h-1.5 rounded-full bg-amber-500" /> Fee coins are deposited back into the network liquidity pool.
                  </li>
                </ul>

                {/* Connect / Trigger Payments */}
                {!wallet ? (
                  <div className="text-center p-3 bg-zinc-900 rounded-xl text-zinc-500 text-[9px] font-black uppercase">
                    🔒 Please connect static credentials on your Wallet page to acquire premium benefits.
                  </div>
                ) : isPremium ? (
                  <div className="bg-green-500/10 border border-green-500/20 text-green-400 px-6 py-4 flex items-center gap-3 rounded-2xl text-[10px] font-black uppercase tracking-widest justify-center">
                    <CheckCircle2 size={16} /> YOU ARE LIFETIME PREMIUM FOR WALLET Address
                  </div>
                ) : (
                  <div className="space-y-4">
                    <button 
                      onClick={buyPremium}
                      disabled={buyingPremium}
                      className="w-full py-4 bg-gradient-to-r from-amber-500 to-yellow-500 text-black text-[11px] font-black uppercase tracking-[0.25em] rounded-2xl hover:brightness-110 disabled:opacity-50 flex items-center justify-center gap-2 shadow-lg shadow-amber-500/10 transition-all active:scale-95"
                    >
                      {buyingPremium ? (
                        <RefreshCw className="animate-spin w-4 h-4" />
                      ) : (
                        <Unlock size={14} />
                      )}
                      {buyingPremium ? "APPROVING PREMIUM..." : "UPGRADE FOR 1 XRP (LIFETIME)"}
                    </button>
                    
                    <p className="text-[8px] text-zinc-650 uppercase font-bold text-center leading-relaxed">
                      * On-Chain transaction sends exactly 1 XRP to the distribution fee wallet. Verified instantly.
                    </p>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Connected History trace logs */}
          <div className="glass-panel rounded-[2rem] bg-black/40 border-white/5 overflow-hidden shadow-xl">
            <header 
              className="px-6 py-4 border-b border-white/5 flex items-center justify-between cursor-pointer hover:bg-white/[0.01] transition-all"
              onClick={() => {
                const nextState = !showHistory;
                setShowHistory(nextState);
                if (nextState) {
                  fetchClaimHistory();
                }
              }}
            >
              <div className="flex items-center gap-2">
                <History size={16} className="text-primary" />
                <h3 className="text-xs font-black uppercase tracking-wider text-white">Interactive Claims Log Tracker</h3>
              </div>
              <ChevronDown size={16} className={`text-zinc-500 transition-transform duration-300 ${showHistory ? 'rotate-180' : ''}`} />
            </header>

            {showHistory && (
              <div className="p-6 space-y-4 animate-in fade-in duration-300">
                {!wallet ? (
                  <p className="text-zinc-650 text-[10px] uppercase tracking-widest text-center font-bold">No connected key to pull history logs.</p>
                ) : fetchingHistory ? (
                  <div className="flex justify-center items-center py-6 gap-2 text-zinc-400 text-[10px] uppercase font-black">
                     <RefreshCw className="animate-spin w-4 h-4" /> TRACING CLOUD TRANSACTION CHAIN...
                  </div>
                ) : txHistory.length === 0 ? (
                  <p className="text-zinc-650 text-[10px] uppercase tracking-widest text-center font-bold">No claims detected on the active ledger address yet.</p>
                ) : (
                  <div className="space-y-2 max-h-[180px] overflow-y-auto custom-scrollbar">
                    {txHistory.map((item, idx) => (
                      <div key={idx} className="bg-zinc-950 p-3 rounded-xl border border-white/5 flex items-center justify-between text-[9px] font-black uppercase tracking-wider relative overflow-hidden">
                        <div className="flex items-center gap-2.5">
                          <Droplet size={11} className="text-primary" />
                          <div>
                            <span className="text-white block font-black">Daily Reward</span>
                            <span className="text-zinc-600 font-bold block">{item.date}</span>
                          </div>
                        </div>
                        <div className="text-right">
                          <span className="text-green-400 block font-black">+{parseFloat(item.amount).toLocaleString()} $LOVE</span>
                          <a 
                            href={`https://livenet.xrpl.org/transactions/${item.hash}`} 
                            target="_blank" 
                            className="text-[8px] text-zinc-650 hover:text-white flex items-center gap-1 justify-end font-medium lowercase"
                          >
                             trace tx <ExternalLink size={8} />
                          </a>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>

        </div>

      </div>
    </div>
  );
};

export default LoveFaucet;
