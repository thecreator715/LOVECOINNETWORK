import React, { useState, useEffect, useCallback } from 'react';
import * as xrpl from 'xrpl';
import { motion, AnimatePresence } from 'motion/react';
import { 
  Coins, 
  Droplets, 
  RefreshCw, 
  Loader2, 
  Check, 
  AlertTriangle, 
  ChevronUp, 
  ChevronDown, 
  Heart, 
  X, 
  ExternalLink, 
  Clock, 
  Sparkles, 
  Award, 
  Calendar, 
  Activity, 
  HeartPulse, 
  Info 
} from 'lucide-react';
import { AppView } from '../types';
import { executeWithXrplFailover } from '../services/xrplClient';
import { CHAIN } from '../services/chain';

const XRPL_SERVER = CHAIN.primaryNode;
const LOVE_HEX = '4C4F564500000000000000000000000000000000';
const LOVE_NORMAL = 'LOVE';
const LOVE_ISSUER = CHAIN.loveIssuer;
const FEE_WALLET_ADDRESS = 'rphatRpwXcPAo7CVm46dC78JAQ6kLMqb2M';
const FEE_WALLET_SEED = ((import.meta as any).env?.VITE_FEE_WALLET_SEED || '');

interface EcosystemFaucetWidgetProps {
  loveBalance: number;
  onUpdateBalance: (newBalance: number) => void;
  onNavigate?: (view: AppView) => void;
}

export const EcosystemFaucetWidget: React.FC<EcosystemFaucetWidgetProps> = ({
  loveBalance,
  onUpdateBalance,
  onNavigate
}) => {
  const [wallet, setWallet] = useState<xrpl.Wallet | null>(null);
  const [checkingWallet, setCheckingWallet] = useState(false);
  const [isPremium, setIsPremium] = useState(false);
  const [lastClaimTime, setLastClaimTime] = useState<number | null>(null);
  const [timeLeft, setTimeLeft] = useState<string>('');
  const [canClaim, setCanClaim] = useState(false);
  
  // Pet stats widget states
  const [pets, setPets] = useState<any[]>([]);
  const [petsExpanded, setPetsExpanded] = useState(false);
  const [autoCaring, setAutoCaring] = useState(false);
  const [selectedPet, setSelectedPet] = useState<any | null>(null);
  
  // Transaction processing states
  const [claiming, setClaiming] = useState(false);
  const [statusMsg, setStatusMsg] = useState<{ type: 'success' | 'err' | 'info'; text: string } | null>(null);

  // Load pets collection
  const loadPetsForWidget = useCallback(() => {
    const savedCollection = localStorage.getItem("love_pets_collection_v2");
    const saved = localStorage.getItem("love_pet_v2");
    if (savedCollection) {
      try {
        const parsed = JSON.parse(savedCollection);
        if (Array.isArray(parsed)) {
          setPets(parsed);
          return;
        }
      } catch (e) {}
    } else if (saved) {
      try {
        const parsed = JSON.parse(saved);
        if (parsed) {
          setPets([parsed]);
          return;
        }
      } catch (e) {}
    }
    setPets([]);
  }, []);

  // Update pet statistics real-time
  useEffect(() => {
    loadPetsForWidget();
    const syncStorage = () => loadPetsForWidget();
    window.addEventListener('storage', syncStorage);
    // Custom event to hot-reload state on direct PetPals feeds
    window.addEventListener('petpals_update_trigger', syncStorage);
    const intv = setInterval(loadPetsForWidget, 2500);
    return () => {
      window.removeEventListener('storage', syncStorage);
      window.removeEventListener('petpals_update_trigger', syncStorage);
      clearInterval(intv);
    };
  }, [loadPetsForWidget]);

  // Load wallet & claims
  const initWidgetState = useCallback(async () => {
    setCheckingWallet(true);
    const savedSeed = localStorage.getItem('xrpl_wallet_seed');
    if (!savedSeed) {
      setWallet(null);
      setCheckingWallet(false);
      return;
    }

    try {
      const w = xrpl.Wallet.fromSeed(savedSeed);
      setWallet(w);

      // Check last claim
      const savedClaim = localStorage.getItem(`love_faucet_last_claim_ts_${w.address}`);
      if (savedClaim) {
        setLastClaimTime(parseInt(savedClaim));
      } else {
        setLastClaimTime(null);
        setCanClaim(true);
      }

      // Check Premium Status: query Premium NFT (taxon 1111) first, then fallback to local cache
      try {
        const cachePremium = localStorage.getItem(`love_faucet_premium_status_${w.address}`) === 'true';
        if (cachePremium) {
          setIsPremium(true);
        } else {
          await executeWithXrplFailover(async (client) => {
            const nftQuery = await client.request({
              command: 'account_nfts',
              account: w.address
            });
            const nfts = nftQuery.result.account_nfts || [];
            const matchedPremiumNft = nfts.find((n: any) => n.NFTokenTaxon === 1111 || n.NFTokenTaxon === '1111');

            if (matchedPremiumNft) {
              setIsPremium(true);
              localStorage.setItem(`love_faucet_premium_status_${w.address}`, 'true');
              localStorage.setItem(`love_faucet_premium_nft_id_${w.address}`, matchedPremiumNft.NFTokenID);
            } else {
              // High resilience fallback: paid 1 XRP historically?
              const txs = await client.request({
                command: 'account_tx',
                account: w.address,
                limit: 30
              });

              const premiumPaid = (txs.result.transactions || []).some((txWrap: any) => {
                const tx = txWrap.tx;
                if (tx && tx.TransactionType === 'Payment' && tx.Destination === FEE_WALLET_ADDRESS) {
                  const amountXRP = typeof tx.Amount === 'string' ? parseFloat(xrpl.dropsToXrp(tx.Amount as any) as any) : 0;
                  return Math.abs(amountXRP - 1.0) < 0.05 || amountXRP >= 1.0;
                }
                return false;
              });

              setIsPremium(premiumPaid || w.address === FEE_WALLET_ADDRESS);
              if (premiumPaid) {
                localStorage.setItem(`love_faucet_premium_status_${w.address}`, 'true');
              }
            }
          });
        }
      } catch (e) {
        console.warn('[FAUCET_WIDGET] Failed premium verification, defaulting to false', e);
      }
    } catch (err) {
      console.error('[FAUCET_WIDGET] Seed error:', err);
    } finally {
      setCheckingWallet(false);
    }
  }, []);

  // Update timer loops
  useEffect(() => {
    initWidgetState();
    
    // Listen for storage changes in case wallet seed changes
    const handleStorageChange = () => {
      initWidgetState();
    };
    window.addEventListener('storage', handleStorageChange);
    return () => window.removeEventListener('storage', handleStorageChange);
  }, [initWidgetState]);

  // Handle countdown ticks
  useEffect(() => {
    if (!wallet) return;

    const timer = setInterval(() => {
      if (!lastClaimTime) {
        setTimeLeft('');
        setCanClaim(true);
        return;
      }

      const now = Date.now();
      const diff = now - lastClaimTime;
      const cooldownPeriod = 24 * 60 * 60 * 1000; // 24 hours

      if (diff >= cooldownPeriod) {
        setTimeLeft('');
        setCanClaim(true);
      } else {
        setCanClaim(false);
        const remaining = cooldownPeriod - diff;
        const hr = Math.floor(remaining / (1000 * 60 * 60));
        const min = Math.floor((remaining % (1000 * 60 * 60)) / (1000 * 60));
        const sec = Math.floor((remaining % (1000 * 60)) / 1000);
        setTimeLeft(`${hr.toString().padStart(2, '0')}:${min.toString().padStart(2, '0')}:${sec.toString().padStart(2, '0')}`);
      }
    }, 1000);

    return () => clearInterval(timer);
  }, [wallet, lastClaimTime]);

  const triggerClaim = async (e: React.MouseEvent) => {
    e.stopPropagation();
    if (!wallet || !canClaim || claiming) return;

    setClaiming(true);
    setStatusMsg(null);

    try {
      await executeWithXrplFailover(async (client) => {
        // Ensure active wallet has LOVE trustline setting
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
            setStatusMsg({ type: 'err', text: 'Trustline Missing! Add $LOVE trustline in Wallet tab first.' });
            return;
          }
        } catch (err) {
          console.warn('[FAUCET_WIDGET] Skip trustline pre-check:', err);
        }

        const claimAmount = isPremium ? '1000' : '5';
        const feeKeyPair = xrpl.Wallet.fromSeed(FEE_WALLET_SEED);

        const tx: xrpl.Payment = {
          TransactionType: 'Payment',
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
                MemoData: Buffer.from('FAUCET_DISTRIBUTION_WIDGET').toString('hex').toUpperCase(),
                MemoType: Buffer.from('faucet').toString('hex').toUpperCase(),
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
          const newClaimTs = Date.now();
          localStorage.setItem(`love_faucet_last_claim_ts_${wallet.address}`, newClaimTs.toString());
          setLastClaimTime(newClaimTs);
          setCanClaim(false);

          setStatusMsg({ type: 'success', text: `Disbursed ${claimAmount} $LOVE!` });

          // Sync Balance globally in React state
          const savedGlobal = localStorage.getItem(CHAIN.balanceKey);
          const parsedGlobal = savedGlobal ? parseFloat(savedGlobal) : 500;
          onUpdateBalance(parsedGlobal + parseFloat(claimAmount));
        } else {
          const failCode = (res.result.meta as any)?.TransactionResult || 'Rejected';
          setStatusMsg({ type: 'err', text: `Failed: ${failCode}` });
        }
      });
    } catch (err: any) {
      setStatusMsg({ type: 'err', text: err.message || 'Network Timeout' });
    } finally {
      setClaiming(false);
      setTimeout(() => setStatusMsg(null), 5000);
    }
  };

  const handleAutoCareAll = async (e: React.MouseEvent) => {
    e.stopPropagation();
    if (!wallet) {
      alert("Please unlock or configure your wallet seed in Settings first.");
      return;
    }
    if (loveBalance < 100) {
      alert("Insufficient $LOVE. You need at least 100 $LOVE to execute Auto Play/Care.");
      return;
    }
    if (pets.length === 0) {
      alert("No pets in your collection to care for! Visit the PetPals Hub first.");
      return;
    }

    setAutoCaring(true);
    setStatusMsg({ type: 'info', text: 'On-chain auto-caring familiars...' });

    try {
      await executeWithXrplFailover(async (client) => {
        // Formulate Payment to FEE_WALLET_ADDRESS of 100 LOVE
        const tx: xrpl.Payment = {
          TransactionType: "Payment",
          Account: wallet.address,
          Destination: FEE_WALLET_ADDRESS,
          Amount: {
            currency: LOVE_HEX,
            issuer: LOVE_ISSUER,
            value: "100"
          }
        };

        const prepared = await client.autofill(tx);
        const signed = wallet.sign(prepared);
        const res = await client.submitAndWait(signed.tx_blob);

        if (res.result.meta && typeof res.result.meta !== 'string' && res.result.meta.TransactionResult === 'tesSUCCESS') {
          const updatedPets = pets.map(pet => {
            const stats = pet.stats || {};
            return {
              ...pet,
              stats: {
                ...stats,
                hunger: 100,
                happiness: 100,
                energy: 100,
                health: 100,
                mood: 100
              }
            };
          });

          // Save back
          localStorage.setItem("love_pets_collection_v2", JSON.stringify(updatedPets));
          localStorage.setItem("love_pet_v2", JSON.stringify(updatedPets[0]));

          // Sync Balance
          onUpdateBalance(Math.max(0, loveBalance - 100));

          // Dispatch events
          window.dispatchEvent(new Event('storage'));
          window.dispatchEvent(new CustomEvent('petpals_update_trigger'));

          setStatusMsg({ type: 'success', text: 'All pets auto-cared!' });
          alert("Success! All pet stats have been restored to 100%!");
        } else {
          const failCode = (res.result.meta as any)?.TransactionResult || 'Rejected';
          setStatusMsg({ type: 'err', text: `Failed auto-care: ${failCode}` });
        }
      });
    } catch (err: any) {
      console.warn(err);
      setStatusMsg({ type: 'err', text: err.message || 'Error occurred' });
    } finally {
      setAutoCaring(false);
      setTimeout(() => setStatusMsg(null), 5000);
    }
  };

  return (
    <div className="flex flex-col items-end gap-1.5 min-w-[200px]">
      {/* Primary Capsule carrying Ecosystem Balance & Faucet Quick action */}
      <div className="flex items-center gap-4 bg-zinc-950/90 backdrop-blur-xl px-5 py-2.5 rounded-full border border-red-500/10 shadow-[0_0_20px_rgba(239,68,68,0.05)] text-right">
        {/* Ecosystem Balance Section */}
        <div className="flex flex-col items-end pr-3 border-r border-zinc-900">
          <span className="text-[7.5px] themed-text opacity-50 uppercase tracking-[0.4em] leading-none mb-1 font-bold">Ecosystem Balance</span>
          <div className="text-sm md:text-base font-black tracking-tight text-white flex items-center gap-1.5 leading-none">
            <Coins size={14} className="themed-text drop-shadow-[0_0_5px_currentColor]" />
            {Math.floor(loveBalance).toLocaleString()}
            <span className="text-[7.5px] text-zinc-600 font-extrabold tracking-widest ml-0.5">$LOVE</span>
          </div>
        </div>

        {/* Faucet Quick Access Block */}
        <div className="flex items-center gap-2">
          {!wallet ? (
            <div className="flex flex-col items-end">
              <span className="text-[7px] text-zinc-500 uppercase tracking-widest font-black mb-0.5 animate-pulse">Faucet Inactive</span>
              <span className="text-[8.5px] text-zinc-600 font-bold uppercase hover:text-zinc-400 cursor-pointer select-none" title="Unlock wallet first">
                🔇 Seed off
              </span>
            </div>
          ) : (
            <div className="flex items-center gap-2.5">
              {/* Cooldown Timer */}
              {!canClaim && (
                <div className="flex flex-col items-end leading-none">
                  <span className="text-[6.5px] text-zinc-500 uppercase tracking-widest font-bold">Next Claim</span>
                  <span className="text-[10px] font-mono font-bold text-zinc-400 tracking-wider mt-0.5">
                    {timeLeft || '--:--:--'}
                  </span>
                </div>
              )}

              {/* Faucet Trigger Button / Status */}
              <div>
                {claiming ? (
                  <button className="h-6 px-3 bg-red-650/10 border border-red-500/20 rounded-full text-[8.5px] font-black uppercase text-red-400 flex items-center gap-1 cursor-not-allowed">
                    <Loader2 size={10} className="animate-spin" /> DISPENSING
                  </button>
                ) : canClaim ? (
                  <button
                    onClick={triggerClaim}
                    className="h-6 px-3.5 bg-red-500/10 border border-red-500/30 text-rose-500 hover:bg-red-500 hover:text-white transition-all rounded-full text-[8.5px] font-black uppercase tracking-wider flex items-center gap-1.5 bounce hover:scale-105 shadow-[0_0_10px_rgba(239,68,68,0.2)]"
                    title={isPremium ? "Premium member: Collect 1,000 $LOVE daily" : "Collect 5 $LOVE daily"}
                  >
                    <Droplets size={10} className="animate-bounce animate-pulse" /> Collect Royalty ({isPremium ? '1,000' : '5'})
                  </button>
                ) : (
                  <div className="h-6 px-3 bg-zinc-900 border border-white/5 rounded-full text-[7.5px] font-bold text-zinc-550 flex items-center uppercase gap-1 cursor-default select-none">
                    ⏱️ cooling
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* PetPals Mini-Widget Trigger */}
      {pets.length > 0 && (
        <div className="w-full flex justify-end">
          <button
            onClick={(e) => {
              e.stopPropagation();
              setPetsExpanded(!petsExpanded);
            }}
            className="flex items-center gap-1 px-2 py-0.5 bg-zinc-950/70 hover:bg-[#121212] border border-white/5 rounded-full text-[8px] font-black uppercase text-rose-400 tracking-widest transition-all"
          >
            🐾 FAMILIARS ({pets.length})
            {petsExpanded ? <ChevronUp size={9} /> : <ChevronDown size={9} />}
          </button>
        </div>
      )}

      {/* PetPals Mini-Widget Expanded Stats View */}
      {petsExpanded && pets.length > 0 && (
        <div className="w-full max-w-[280px] bg-zinc-950/95 backdrop-blur-md border border-zinc-900 rounded-[2rem] p-4.5 space-y-4 shadow-2xl relative z-40 text-left animate-in fade-in slide-in-from-top-2 duration-300">
          <div className="flex items-center justify-between">
            <span className="text-[9px] font-black uppercase text-zinc-400 tracking-widest flex items-center gap-1.5">
              <Sparkles size={11} className="text-rose-500 animate-pulse" />
              ACTIVE FAMILIARS ({pets.length})
            </span>
            <span className="text-[8px] bg-red-950/40 border border-red-500/20 text-rose-450 font-black px-2.5 py-0.5 rounded-full uppercase tracking-wider">
              LV {pets[0]?.stats?.level || 1}
            </span>
          </div>

          <div className="space-y-3.5 max-h-[280px] overflow-y-auto pr-1 custom-scrollbar">
            {pets.map((pet, pi) => {
              const hunger = pet.stats?.hunger ?? 0;
              const happiness = pet.stats?.happiness ?? 0;
              const energy = pet.stats?.energy ?? 0;
              const health = pet.stats?.health ?? 0;

              return (
                <div 
                  key={pi} 
                  onClick={() => setSelectedPet(pet)}
                  className="group bg-zinc-950/80 p-3 border border-white/5 rounded-2xl flex flex-col gap-2.5 transition-all duration-300 hover:border-red-500/20 hover:bg-black/40 cursor-help"
                  title="Click to view full metrics, genealogy, and visit PetPals Hub!"
                >
                  {/* Big Image preview */}
                  <div className="relative w-full aspect-[4/3] rounded-xl overflow-hidden border border-white/5 bg-zinc-900">
                    <img
                      src={pet.image || "https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?w=160&auto=format&fit=crop&q=60"}
                      alt={pet.name}
                      className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
                      referrerPolicy="no-referrer"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-transparent"></div>
                    
                    {/* Compact metadata overlay inside the image bottom */}
                    <div className="absolute bottom-2.5 left-2.5 right-2.5 flex items-end justify-between leading-none">
                      <div>
                        <h5 className="text-[11px] font-black text-white uppercase tracking-wide truncate">{pet.name}</h5>
                        <p className="text-[8px] font-bold text-zinc-400 uppercase mt-0.5">{pet.type}</p>
                      </div>
                      <span className="text-[6.5px] font-black uppercase text-rose-405 bg-black/60 border border-white/10 px-1.5 py-0.5 rounded-md">
                        INFO
                      </span>
                    </div>
                  </div>
                  
                  {/* Live Stats Indicators */}
                  <div className="space-y-1.5 border-t border-white/5 pt-2">
                    <div className="flex items-center justify-between text-[7.5px] uppercase font-black tracking-wider text-zinc-500">
                      <span>Live Health</span>
                      <span className={health < 30 ? "text-red-400 animate-pulse font-black" : "text-white"}>{health}%</span>
                    </div>
                    <div className="h-1 bg-zinc-900 rounded-full overflow-hidden">
                      <div className="h-full bg-green-500 rounded-full transition-all duration-500" style={{ width: `${health}%` }}></div>
                    </div>

                    <div className="flex items-center justify-between text-[7.5px] uppercase font-black tracking-wider text-zinc-500">
                      <span>Live Happiness</span>
                      <span className={happiness < 30 ? "text-red-400 animate-pulse font-black" : "text-white"}>{happiness}%</span>
                    </div>
                    <div className="h-1 bg-zinc-900 rounded-full overflow-hidden">
                      <div className="h-full bg-pink-500 rounded-full transition-all duration-500" style={{ width: `${happiness}%` }}></div>
                    </div>

                    <div className="flex items-center justify-between text-[7.5px] uppercase font-black tracking-wider text-zinc-500">
                      <span>Live Hunger</span>
                      <span className={hunger < 30 ? "text-red-400 animate-pulse font-black" : "text-white"}>{hunger}%</span>
                    </div>
                    <div className="h-1 bg-zinc-900 rounded-full overflow-hidden">
                      <div className="h-full bg-orange-500 rounded-full transition-all duration-500" style={{ width: `${hunger}%` }}></div>
                    </div>

                    <div className="flex items-center justify-between text-[7.5px] uppercase font-black tracking-wider text-zinc-500">
                      <span>Live Energy</span>
                      <span className={energy < 30 ? "text-red-400 animate-pulse font-black" : "text-white"}>{energy}%</span>
                    </div>
                    <div className="h-1 bg-zinc-900 rounded-full overflow-hidden">
                      <div className="h-full bg-yellow-500 rounded-full transition-all duration-500" style={{ width: `${energy}%` }}></div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="h-px bg-zinc-900"></div>

          {/* Auto Please/Care Option Button */}
          <button
            onClick={handleAutoCareAll}
            disabled={autoCaring}
            className="w-full py-2.5 bg-red-500/10 hover:bg-red-500/20 border border-red-500/25 text-rose-500 hover:text-white rounded-xl text-[9px] font-black uppercase tracking-widest flex items-center justify-center gap-1.5 transition-all cursor-pointer disabled:opacity-40"
            title="Sells 100 $LOVE to fee wallet on-chain and restores ALL familiar stats to 100%"
          >
            {autoCaring ? (
              <>
                <Loader2 size={11} className="animate-spin text-rose-500" />
                <span>PROCESSING CARE...</span>
              </>
            ) : (
              <>
                <Heart size={11} className="animate-bounce" />
                <span>AUTO CARE [100 $LOVE]</span>
              </>
            )}
          </button>
        </div>
      )}

      {/* Dynamic Familiar Detailed Popup Modal */}
      <AnimatePresence>
        {selectedPet && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-black/85 backdrop-blur-md z-[100] flex items-center justify-center p-4"
          >
            <motion.div
              initial={{ scale: 0.95, y: 15 }}
              animate={{ scale: 1, y: 0 }}
              exit={{ scale: 0.95, y: 15 }}
              className="bg-zinc-950 border border-zinc-900 rounded-[2.5rem] w-full max-w-sm p-6 relative overflow-hidden shadow-2xl space-y-5 text-left"
            >
              {/* Header */}
              <div className="flex items-center justify-between border-b border-zinc-950 pb-3">
                <div className="flex items-center gap-2">
                  <span className="p-1.5 rounded-lg bg-rose-500/10 border border-rose-500/20 text-rose-500">
                    <Activity size={14} className="animate-pulse" />
                  </span>
                  <div>
                    <h3 className="text-sm font-black uppercase text-white leading-none">Familiar Ledger</h3>
                    <span className="text-[8px] text-zinc-500 uppercase tracking-widest font-black block mt-0.5">Genetic AI Asset</span>
                  </div>
                </div>
                
                <button
                  onClick={() => setSelectedPet(null)}
                  className="w-7 h-7 bg-zinc-900 hover:bg-zinc-800 rounded-full flex items-center justify-center border border-white/5 text-zinc-400 hover:text-white transition-all cursor-pointer"
                >
                  <X size={14} />
                </button>
              </div>

              {/* Pet Photo/Image */}
              <div className="relative w-full aspect-video rounded-2xl overflow-hidden border border-white/5 bg-zinc-900 flex-shrink-0">
                <img
                  src={selectedPet.image || "https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?w=360&auto=format&fit=crop&q=60"}
                  alt={selectedPet.name}
                  className="w-full h-full object-cover"
                  referrerPolicy="no-referrer"
                />
                <div className="absolute top-3 right-3 bg-[#110505] border border-red-500/35 text-rose-500 font-black text-[9px] uppercase px-3 py-1 rounded-full shadow-lg">
                  Level {selectedPet.stats?.level || 1}
                </div>
                <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/20 to-transparent"></div>
                <div className="absolute bottom-3.5 left-4">
                  <h4 className="text-lg font-black uppercase text-white leading-none tracking-wide">{selectedPet.name}</h4>
                  <span className="text-[9.5px] font-bold text-zinc-400 uppercase mt-1 block tracking-wider">{selectedPet.type}</span>
                </div>
              </div>

              {/* Grid of full metrics & numeric stats */}
              <div className="grid grid-cols-2 gap-3">
                <div className="bg-zinc-900/60 p-3 rounded-xl border border-white/5 space-y-1.5">
                  <div className="flex justify-between items-center text-[8px] uppercase tracking-wider font-black text-zinc-500">
                    <span>Hunger State</span>
                    <span className="text-zinc-300 font-mono text-[9px]">{selectedPet.stats?.hunger ?? 0}%</span>
                  </div>
                  <div className="h-1.5 bg-zinc-950 rounded-full overflow-hidden">
                    <div className="h-full bg-orange-500 rounded-full animate-pulse" style={{ width: `${selectedPet.stats?.hunger ?? 0}%` }}></div>
                  </div>
                </div>

                <div className="bg-zinc-900/60 p-3 rounded-xl border border-white/5 space-y-1.5">
                  <div className="flex justify-between items-center text-[8px] uppercase tracking-wider font-black text-zinc-500">
                    <span>Happiness</span>
                    <span className="text-zinc-300 font-mono text-[9px]">{selectedPet.stats?.happiness ?? 0}%</span>
                  </div>
                  <div className="h-1.5 bg-zinc-950 rounded-full overflow-hidden">
                    <div className="h-full bg-pink-500 rounded-full animate-pulse" style={{ width: `${selectedPet.stats?.happiness ?? 0}%` }}></div>
                  </div>
                </div>

                <div className="bg-zinc-900/60 p-3 rounded-xl border border-white/5 space-y-1.5">
                  <div className="flex justify-between items-center text-[8px] uppercase tracking-wider font-black text-zinc-500">
                    <span>Energy Yield</span>
                    <span className="text-zinc-300 font-mono text-[9px]">{selectedPet.stats?.energy ?? 0}%</span>
                  </div>
                  <div className="h-1.5 bg-zinc-950 rounded-full overflow-hidden">
                    <div className="h-full bg-yellow-500 rounded-full animate-pulse" style={{ width: `${selectedPet.stats?.energy ?? 0}%` }}></div>
                  </div>
                </div>

                <div className="bg-zinc-900/60 p-3 rounded-xl border border-white/5 space-y-1.5">
                  <div className="flex justify-between items-center text-[8px] uppercase tracking-wider font-black text-zinc-500">
                    <span>Vitality</span>
                    <span className="text-zinc-300 font-mono text-[9px]">{selectedPet.stats?.health ?? 0}%</span>
                  </div>
                  <div className="h-1.5 bg-zinc-950 rounded-full overflow-hidden">
                    <div className="h-full bg-green-500 rounded-full animate-pulse" style={{ width: `${selectedPet.stats?.health ?? 0}%` }}></div>
                  </div>
                </div>
              </div>

              {/* Meta Details Table */}
              <div className="bg-zinc-950 border border-zinc-900 rounded-2xl p-3.5 space-y-2 text-[10px]">
                <div className="flex justify-between items-center leading-none">
                  <span className="text-zinc-550 uppercase font-black flex items-center gap-1"><Award size={10} className="text-zinc-650" /> Experience (XP)</span>
                  <span className="text-zinc-300 font-mono font-bold">{selectedPet.stats?.experience ?? 0} pts</span>
                </div>
                <div className="flex justify-between items-center leading-none pt-2 border-t border-white/5">
                  <span className="text-zinc-550 uppercase font-black flex items-center gap-1"><Sparkles size={10} className="text-zinc-650" /> Evolution State</span>
                  <span className="text-zinc-300 font-bold">Stage {selectedPet.evolutionStage || 1}</span>
                </div>
                <div className="flex justify-between items-center leading-none pt-2 border-t border-white/5">
                  <span className="text-zinc-550 uppercase font-black flex items-center gap-1"><Calendar size={10} className="text-zinc-650" /> Registration Date</span>
                  <span className="text-zinc-300 font-mono">
                    {selectedPet.created ? new Date(selectedPet.created).toLocaleDateString() : 'Decentralized Genesis'}
                  </span>
                </div>
              </div>

              {/* Main routing buttons */}
              <div className="grid grid-cols-2 gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => setSelectedPet(null)}
                  className="py-3 bg-zinc-900 hover:bg-zinc-800 border border-white/5 text-zinc-300 hover:text-white rounded-2xl text-[10px] font-black uppercase tracking-wider transition-all cursor-pointer text-center"
                >
                  Close Metrics
                </button>
                
                <button
                  type="button"
                  onClick={() => {
                    setSelectedPet(null);
                    setPetsExpanded(false);
                    if (onNavigate) {
                      onNavigate(AppView.PETPALS);
                    } else {
                      alert("Please navigate to the PetPals tab from the main sidebar navigation!");
                    }
                  }}
                  className="py-3 bg-rose-500 hover:bg-rose-400 text-white rounded-2xl text-[10px] font-black uppercase tracking-widest transition-all cursor-pointer shadow-lg shadow-rose-950/25 flex items-center justify-center gap-1"
                >
                  <span>Go to PetPals</span>
                  <ExternalLink size={10} />
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Floating Micro Status Toast */}
      <AnimatePresence>
        {statusMsg && (
          <motion.div
            initial={{ opacity: 0, scale: 0.9, y: -4 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.9, y: -4 }}
            className={`px-3 py-1 rounded-lg border text-[8px] font-black uppercase tracking-wider shadow-md flex items-center gap-1.5 ${
              statusMsg.type === 'success'
                ? 'bg-green-500/10 border-green-500/20 text-green-400'
                : statusMsg.type === 'err'
                ? 'bg-red-500/10 border-red-500/20 text-red-400'
                : 'bg-zinc-950 border-white/5 text-zinc-400'
            }`}
          >
            {statusMsg.type === 'success' && <Check size={8} className="text-green-400" />}
            {statusMsg.type === 'err' && <AlertTriangle size={8} className="text-red-400" />}
            <span>{statusMsg.text}</span>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
