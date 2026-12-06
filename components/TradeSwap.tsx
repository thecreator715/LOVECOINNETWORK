import React, { useState, useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import {
  Repeat,
  ArrowRightLeft,
  ExternalLink,
  Grid,
  List,
  ShieldCheck,
  HeartPulse,
  X,
  Monitor,
  Cpu,
  Wallet as WalletIcon,
  RefreshCw,
} from "lucide-react";
import * as xrpl from "xrpl";
import { executeWithXrplFailover, isTransientNodeError } from "../services/xrplClient";
import { CHAIN } from '../services/chain';
import { saveBal, readBal } from '../services/balanceCache';

const XRPL_SERVER = CHAIN.primaryNode;
const FEE_WALLET_ADDRESS = "rphatRpwXcPAo7CVm46dC78JAQ6kLMqb2M";
const FEE_WALLET_SEED: string = ((import.meta as any).env?.VITE_FEE_WALLET_SEED || '');
// Rewards only run when a fee-wallet seed is configured at build time (the public site ships without one).
const REWARDS_ON = !CHAIN.isLuma && FEE_WALLET_SEED.length > 20;
const LOVE_HEX = "4C4F564500000000000000000000000000000000";
const LOVE_ISSUER = CHAIN.loveIssuer;

function formatTokenAmount(amount: number): string {
  if (isNaN(amount) || amount <= 0) return "0.000001"; // safeguard against zero or invalid values
  const formatted = amount.toFixed(6);
  const cleaned = formatted.replace(/\.?0+$/, "");
  return cleaned === "" || cleaned === "0" ? "0.000001" : cleaned;
}

function getXrpDrops(amountXrp: number): string {
  if (isNaN(amountXrp) || amountXrp <= 0) return "10";
  const drops = Math.round(amountXrp * 1000000);
  return Math.max(10, drops).toString();
}

function safeXrpToDrops(amountXrp: number): string {
  if (isNaN(amountXrp) || amountXrp <= 0) return "1";
  const fixed = amountXrp.toFixed(6);
  return xrpl.xrpToDrops(fixed);
}

interface TradeSwapProps {
  onTerminalOpen?: () => void;
  initialAsset?: string | null;
  onClearInitialAsset?: () => void;
}

const TradeSwap: React.FC<TradeSwapProps> = ({
  onTerminalOpen,
  initialAsset,
  onClearInitialAsset,
}) => {
  const [viewMode, setViewMode] = useState<"grid" | "list">("grid");
  const [activeTerminalUrl, setActiveTerminalUrl] = useState<string | null>(
    null,
  );

  // Native Swap State
  const [swapMode, setSwapMode] = useState<"terminal" | "native">("native");
  const [walletConnected, setWalletConnected] = useState(false);
  const [activeWallet, setActiveWallet] = useState<xrpl.Wallet | null>(null);
  const [swapAmount, setSwapAmount] = useState("");
  const [swapAsset, setSwapAsset] = useState("LOVE");
  const [xrpUsdPrice, setXrpUsdPrice] = useState<number>(CHAIN.isLuma ? 0 : 0.55);
  const activeSeedRef = useRef<string | null>(null);

  const autofillWithResilience = async (client: xrpl.Client, tx: any): Promise<any> => {
    const prepared = await client.autofill(tx);
    if (prepared.LastLedgerSequence !== undefined) {
      prepared.LastLedgerSequence += 100;
    }
    return prepared;
  };

  useEffect(() => {
    const fetchXrpUsdPrice = async () => {
      try {
        const res = await fetch("https://min-api.cryptocompare.com/data/price?fsym=XRP&tsyms=USD");
        const data = await res.json();
        if (data && data.USD) {
          if (!CHAIN.isLuma) setXrpUsdPrice(data.USD);
        }
      } catch (err) {
        console.warn("Failed to fetch XRP fiat price", err);
      }
    };
    fetchXrpUsdPrice();
    const priceInterval = setInterval(fetchXrpUsdPrice, 15000);
    return () => clearInterval(priceInterval);
  }, []);

  useEffect(() => {
    if (initialAsset) {
      setSwapAsset(initialAsset);
      if (onClearInitialAsset) {
        onClearInitialAsset();
      }
    }
  }, [initialAsset, onClearInitialAsset]);
  const [swapDirection, setSwapDirection] = useState<"buy" | "sell">("buy"); // buy means buying asset with XRP
  const [isSwapping, setIsSwapping] = useState(false);
  const [swapStatus, setSwapStatus] = useState("");
  const [ammSpotPrice, setAmmSpotPrice] = useState<number>(0);
  const [ammFee, setAmmFee] = useState<number>(0);
  const [ammPoolXrp, setAmmPoolXrp] = useState<number>(0);
  const [ammPoolToken, setAmmPoolToken] = useState<number>(0);
  const [isEstimating, setIsEstimating] = useState(false);
  const loadPoolRef = useRef<((silent?: boolean) => Promise<void>) | null>(null);
  const [swapPhase, setSwapPhase] = useState<"idle" | "review" | "working" | "done" | "error">("idle");
  const [swapResult, setSwapResult] = useState<{ spent: string; received: string; hash?: string; note?: string; error?: string } | null>(null);
  const [ackImpact, setAckImpact] = useState(false);
  const [quoteAt, setQuoteAt] = useState<number>(Date.now());
  const [poolState, setPoolState] = useState<"loading" | "live" | "none" | "offline">("loading");
  const [slippagePercent, setSlippagePercent] = useState<number>(1); // Default to 1% slippage

  const getFallbackSpotPrice = (assetName: string): number => {
    switch (assetName.toUpperCase()) {
      case "LOVE": return 0.001;
      case "UNIONCOIN": return 0.1;
      case "DRIPPED": return 0.5;
      case "JOY": return 1.0;
      case "ROBIN": return 0.2;
      case "GOLDPEPE": return 0.005;
      default: return 0.1;
    }
  };
  const poolLive = () => ammPoolXrp > 0 && ammPoolToken > 0 && ammSpotPrice > 0;

  // Balance and Trustline States
  const [walletBalances, setWalletBalances] = useState<{
    [key: string]: number;
  }>({ XRP: 0 });
  const [activeTrustlines, setActiveTrustlines] = useState<any[]>([]);
  const [isLoadingBalances, setIsLoadingBalances] = useState(false);
  const [balancesLoaded, setBalancesLoaded] = useState(false);
  const [balancesStale, setBalancesStale] = useState(false);
  const [isAddingTrustline, setIsAddingTrustline] = useState(false);

  const pairs = [
    {
      base: "LOVE",
      quote: "XRP",
      trustline:
        "https://xrpl.services/?issuer=rDpdyF9LtYpwRdHZs8sghaPscE8rH9sgfs&currency=LOVE&limit=1000000000",
      link: "https://xmagnetic.org/dex/LOVE+rDpdyF9LtYpwRdHZs8sghaPscE8rH9sgfs_XRP+XRP?network=mainnet",
    },
    {
      base: "UNIONCOIN",
      quote: "XRP",
      trustline:
        "https://xrpl.services/?issuer=rMYeffeDZeJtMWDM7StFj3hQxpB5KL6hfa&currency=UnionCoin&limit=1000000000",
      link: "https://xmagnetic.org/dex/UnionCoin+rMYeffeDZeJtMWDM7StFj3hQxpB5KL6hfa_XRP+XRP?network=mainnet",
    },
    {
      base: "DRIPPED",
      quote: "XRP",
      trustline:
        "https://xrpl.services/?issuer=rKtfM2S7EVkp3vF5WVM44L8RyGjrmE4ZG5&currency=DRIPPED&limit=1000000000",
      link: "https://xmagnetic.org/dex/DRIPPED+rKtfM2S7EVkp3vF5WVM44L8RyGjrmE4ZG5_XRP+XRP?network=mainnet",
    },
    {
      base: "JOY",
      quote: "XRP",
      trustline:
        "https://xrpl.services/?issuer=rLPDd1bGyfJT4DFq95aP825mJbLpTczpnc&currency=JOY&limit=1000000000",
      link: "https://xmagnetic.org/dex/JOY+rLPDd1bGyfJT4DFq95aP825mJbLpTczpnc_XRP+XRP?network=mainnet",
    },
    {
      base: "ROBIN",
      quote: "XRP",
      trustline:
        "https://xrpl.services/?issuer=r3T5NyAWDbH4cWqnN7beRjESyyH3HpDwXS&currency=ROBIN&limit=1000000000",
      link: "https://xmagnetic.org/dex/ROBIN+r3T5NyAWDbH4cWqnN7beRjESyyH3HpDwXS_XRP+XRP?network=mainnet",
    },
    {
      base: "GOLDPEPE",
      quote: "XRP",
      trustline:
        "https://xrpl.services/?issuer=rsVBF9xgCCWJuNWkMn7qa4KZovtWnpPF4G&currency=GOLDPEPE&limit=1000000000",
      link: "https://xmagnetic.org/dex/GOLDPEPE+rsVBF9xgCCWJuNWkMn7qa4KZovtWnpPF4G_XRP+XRP?network=mainnet",
    },
  ];

  const getExtendedPairs = () => {
    // On LUMA only LOVE is a built-in pair; other LUMA tokens appear from the wallet's own trustlines
    const list = CHAIN.isLuma ? pairs.filter((p) => p.base === "LOVE") : [...pairs];
    activeTrustlines.forEach((line: any) => {
      let decodedName = line.currency;
      if (line.currency.length === 40) {
        try {
          let str = "";
          for (let i = 0; i < line.currency.length; i += 2) {
            const charCode = parseInt(line.currency.substring(i, i + 2), 16);
            if (charCode > 0) str += String.fromCharCode(charCode);
          }
          decodedName = str.trim();
        } catch (e) {
          console.error(e);
        }
      }

      const cleanName = decodedName.toUpperCase();
      const alreadyExists = list.some(
        (p) => p.base.toUpperCase() === cleanName,
      );
      if (!alreadyExists && cleanName !== "XRP") {
        list.push({
          base: decodedName,
          quote: "XRP",
          trustline: `https://xrpl.services/?issuer=${line.peer}&currency=${decodedName}&limit=1000000000`,
          link: `https://xmagnetic.org/dex/${decodedName}+${line.peer}_XRP+XRP?network=mainnet`,
        });
      }
    });
    return list;
  };

  const getAssetIssuer = (assetName: string): string => {
    const rawName = assetName.toUpperCase();
    if (rawName === "LOVE") return CHAIN.loveIssuer;
    if (rawName === "UNIONCOIN") return "rMYeffeDZeJtMWDM7StFj3hQxpB5KL6hfa";
    if (rawName === "DRIPPED") return "rKtfM2S7EVkp3vF5WVM44L8RyGjrmE4ZG5";
    if (rawName === "JOY") return "rLPDd1bGyfJT4DFq95aP825mJbLpTczpnc";
    if (rawName === "ROBIN") return "r3T5NyAWDbH4cWqnN7beRjESyyH3HpDwXS";
    if (rawName === "GOLDPEPE") return "rsVBF9xgCCWJuNWkMn7qa4KZovtWnpPF4G";

    // Scan active trustlines directly - this is extremely reliable for custom assets!
    const matchedLine = activeTrustlines.find((l) => {
      let dec = l.currency;
      if (l.currency.length === 40) {
        try {
          let str = "";
          for (let i = 0; i < l.currency.length; i += 2) {
            const charCode = parseInt(l.currency.substring(i, i + 2), 16);
            if (charCode > 0) str += String.fromCharCode(charCode);
          }
          dec = str.trim();
        } catch (e) {}
      }
      return dec.toUpperCase() === rawName;
    });

    if (matchedLine) return matchedLine.peer;

    // Fallback: examine extended pairs array
    const pair = getExtendedPairs().find((p) => p.base.toUpperCase() === rawName);
    if (pair) {
      if ((pair as any).issuer) return (pair as any).issuer;
      const match = pair.trustline.match(/issuer=([a-zA-Z0-9]+)/);
      if (match) return match[1];
    }
    return "";
  };

  const getCurrencyPayload = (currency: string, issuer: string) => {
    if (currency.length === 40) return { currency, issuer };
    if (currency.length === 3) return { currency, issuer };
    if (currency.toUpperCase() === "LOVE")
      return { currency: "4C4F564500000000000000000000000000000000", issuer };

    const pair = getExtendedPairs().find((p) => p.base.toUpperCase() === currency.toUpperCase());
    const actualName = pair ? pair.base : currency;
    const finalName = actualName.toUpperCase() === "UNIONCOIN" ? "UnionCoin" : actualName;

    let hex = "";
    for (let i = 0; i < finalName.length; i++) {
      hex += finalName.charCodeAt(i).toString(16);
    }
    return { currency: hex.toUpperCase().padEnd(40, "0"), issuer };
  };

  useEffect(() => {
    const fetchAmmInfo = async (silent = false) => {
      if (!silent) {
        setAmmSpotPrice(0);
        setAmmFee(0);
        setAmmPoolXrp(0);
        setAmmPoolToken(0);
        setPoolState("loading");
      }

      try {
        if (!silent) setIsEstimating(true);
        const targetPair = getExtendedPairs().find((p) => p.base === swapAsset);
        if (!targetPair) return;

        await executeWithXrplFailover(async (client) => {
          const issuer = getAssetIssuer(swapAsset);
          const asset2 = getCurrencyPayload(swapAsset, issuer);

          try {
            const natives = CHAIN.isLuma ? ["XRP", "LUMA"] : ["XRP"];
            let res: any = null;
            let lastErr: any = null;
            for (const nat of natives) {
              try {
                const reqPayload: any = {
                  command: "amm_info",
                  asset: { currency: nat },
                  asset2,
                };
                if (swapAsset === "LOVE" && !CHAIN.isLuma) {
                  reqPayload.account = "rN1kQzqGRjXuo4JLkSaEP1b1ZPAFzirvFN";
                }
                res = await client.request(reqPayload);
                lastErr = null;
                break;
              } catch (e: any) {
                if (isTransientNodeError(e)) throw e;
                lastErr = e;
              }
            }
            if (!res) throw lastErr || new Error("amm_info failed");

            const result = res.result as any;
            if (result.amm) {
              let xrpDropsVal = 0;
              let tokenAmountVal = 0;

              const amount1 = result.amm.amount;
              const amount2 = result.amm.amount2;

              if (typeof amount1 === "string") {
                xrpDropsVal = parseFloat(amount1);
              } else if (typeof amount2 === "string") {
                xrpDropsVal = parseFloat(amount2);
              }

              if (typeof amount1 === "object" && amount1 !== null) {
                tokenAmountVal = parseFloat((amount1 as any).value || "0");
              } else if (typeof amount2 === "object" && amount2 !== null) {
                tokenAmountVal = parseFloat((amount2 as any).value || "0");
              }

              if (xrpDropsVal > 0 && tokenAmountVal > 0) {
                 const xrpAmount = xrpDropsVal / 1000000;
                 setAmmPoolXrp(xrpAmount);
                 setAmmPoolToken(tokenAmountVal);

                 const price = xrpAmount / tokenAmountVal;
                 setAmmSpotPrice(price);
                 setPoolState("live");
              } else {
                 setPoolState("none");
                 setAmmPoolXrp(0);
                 setAmmPoolToken(0);
                 setAmmSpotPrice(0);
              }

              setAmmFee(
                result.amm.trading_fee
                  ? result.amm.trading_fee / 1000
                  : 0,
              );
            }
          } catch (e: any) {
            if (isTransientNodeError(e)) throw e;
            setPoolState("none");
            setAmmSpotPrice(0);
            setAmmFee(0);
            setAmmPoolXrp(0);
            setAmmPoolToken(0);
          }
        });
      } catch (err: any) {
        console.warn("AMM info fetch deferred:", err?.message || err);
        if (!silent) setPoolState("offline");
      } finally {
        if (!silent) setIsEstimating(false);
      }
    };

    loadPoolRef.current = fetchAmmInfo;
    fetchAmmInfo();
    const iv = setInterval(() => fetchAmmInfo(true), 15000);
    return () => clearInterval(iv);
  }, [swapAsset]);

  const loadWalletDetails = async (walletAddress: string) => {
    if (!walletAddress) return;
    setIsLoadingBalances(true);
    try {
      await executeWithXrplFailover(async (client) => {
        const newBalances: { [key: string]: number } = { XRP: 0 };

        try {
          const info = await client.request({
            command: "account_info",
            account: walletAddress,
            ledger_index: "validated",
          });
          newBalances.XRP =
            parseFloat(info.result.account_data.Balance) / 1000000;
        } catch (err: any) {
          if (isTransientNodeError(err)) throw err;
          console.warn("Account info failed", err);
        }

        let trustlinesList: any[] = [];
        try {
          let marker: any = undefined;
          do {
            const lines: any = await client.request({
              command: "account_lines",
              account: walletAddress,
              limit: 400,
              ...(marker ? { marker } : {})
            });
            if (lines?.result?.lines) {
              trustlinesList.push(...lines.result.lines);
            }
            marker = lines?.result?.marker;
          } while (marker);

          trustlinesList = trustlinesList.filter((line: any) => {
            const limitVal = parseFloat(line.limit || "0");
            const balanceVal = parseFloat(line.balance || "0");
            return !(limitVal === 0 && balanceVal === 0);
          });

          trustlinesList.forEach((line: any) => {
            let decodedName = line.currency;
            if (line.currency.length === 40) {
              try {
                let str = "";
                for (let i = 0; i < line.currency.length; i += 2) {
                  const charCode = parseInt(
                    line.currency.substring(i, i + 2),
                    16,
                  );
                  if (charCode > 0) str += String.fromCharCode(charCode);
                }
                decodedName = str.trim();
              } catch (e) {}
            }
            const matchedPair = pairs.find(
              (p) =>
                p.base === decodedName ||
                p.base.toUpperCase() === decodedName.toUpperCase(),
            );
            const keyName = matchedPair
              ? matchedPair.base
              : decodedName.toUpperCase();
            newBalances[keyName] = parseFloat(line.balance);
          });
        } catch (err: any) {
          if (isTransientNodeError(err)) throw err;
          console.warn("Account lines failed", err);
        }

        setWalletBalances(newBalances);
        setActiveTrustlines(trustlinesList);
        setBalancesLoaded(true);
        setBalancesStale(false);
        const tokens: Record<string, number> = {};
        Object.keys(newBalances).forEach(k => { if (k !== "XRP") tokens[k] = newBalances[k]; });
        saveBal(CHAIN.id, walletAddress, { native: newBalances.XRP || 0, love: newBalances["LOVE"] || 0, loveTrust: newBalances["LOVE"] !== undefined, tokens, lines: trustlinesList });
      });
    } catch (e: any) {
      console.warn("Failed to load balances:", e?.message || e);
      // Node unreachable: fall back to the last known balances instead of pretending the trustline is gone
      const c = readBal(CHAIN.id, walletAddress);
      if (c) {
        setWalletBalances({ XRP: c.native, ...c.tokens });
        if (c.lines) setActiveTrustlines(c.lines);
        setBalancesLoaded(true);
        setBalancesStale(true);
      }
    } finally {
      setIsLoadingBalances(false);
    }
  };

  // Only claim a trustline is missing once balances were actually read (live or last-known)
  const trustlineMissing = (assetName: string) => assetName !== "XRP" && balancesLoaded && !hasTrustline(assetName);

  const hasTrustline = (assetName: string) => {
    if (assetName === "XRP") return true;
    if (walletBalances[assetName] !== undefined) return true;

    const issuer = getAssetIssuer(assetName);
    const curPayload = getCurrencyPayload(assetName, issuer);

    return activeTrustlines.some((l) => {
      const isPeerMatch = l.peer === issuer;
      const isCurMatch =
        l.currency === curPayload.currency ||
        l.currency === assetName ||
        l.currency.toUpperCase() === assetName.toUpperCase();
      return isPeerMatch && isCurMatch;
    });
  };

  const handleAddTrustline = async (assetName: string) => {
    if (!activeWallet) return;
    setIsAddingTrustline(true);
    setSwapStatus(`Constructing trustline for ${assetName}...`);
    try {
      const client = new xrpl.Client(XRPL_SERVER);
      await client.connect();

      const issuer = getAssetIssuer(assetName);
      const curPayload = getCurrencyPayload(assetName, issuer);

      const tx: xrpl.TrustSet = {
        TransactionType: "TrustSet",
        Account: activeWallet.address,
        LimitAmount: {
          currency: curPayload.currency,
          issuer: issuer,
          value: "1000000000",
        },
      };

      setSwapStatus(`Submitting TrustSet transaction to ledger...`);
      const prepared = await client.autofill(tx);
      const signed = activeWallet.sign(prepared);
      const res = await client.submitAndWait(signed.tx_blob);

      if (
        res.result.meta &&
        typeof res.result.meta !== "string" &&
        res.result.meta.TransactionResult === "tesSUCCESS"
      ) {
        setSwapStatus(`Trustline for ${assetName} established successfully!`);
        await loadWalletDetails(activeWallet.address);
      } else {
        const errorResult =
          typeof res.result.meta === "object"
            ? res.result.meta?.TransactionResult
            : "Unknown Error";
        setSwapStatus(`Failed to add trustline: ${errorResult}`);
      }
      await client.disconnect();
    } catch (err: any) {
      setSwapStatus(`TrustSet Error: ${err.message}`);
    } finally {
      setIsAddingTrustline(false);
      setTimeout(() => setSwapStatus(""), 5000);
    }
  };

  const calculateEstimate = () => {
    if (!swapAmount || isNaN(parseFloat(swapAmount)))
      return "0.00";
    const val = parseFloat(swapAmount);

    // If pool reserves are loaded, use exact constant-product formula
    if (ammPoolXrp > 0 && ammPoolToken > 0) {
      const feeMultiplier = 1 - ammFee / 100;
      if (swapDirection === "buy") {
        const xrpInputWithFee = val * feeMultiplier;
        const tokenExpected =
          (ammPoolToken * xrpInputWithFee) / (ammPoolXrp + xrpInputWithFee);
        return formatTokenAmount(tokenExpected);
      } else {
        const tokenInputWithFee = val * feeMultiplier;
        const xrpExpected =
          (ammPoolXrp * tokenInputWithFee) / (ammPoolToken + tokenInputWithFee);
        return xrpExpected.toFixed(6);
      }
    }

    // No live pool reserves: never invent a price
    return "0.00";
  };

  const getLoveRewardEstimate = (): number => {
    if (swapAsset !== "LOVE" || !REWARDS_ON) return 0;
    const amt = parseFloat(swapAmount);
    if (!amt || isNaN(amt) || amt <= 0) return 0;
    
    if (swapDirection === "buy") {
      const loveEst = parseFloat(calculateEstimate());
      if (isNaN(loveEst) || loveEst <= 0) return 0;
      return loveEst * 0.01;
    } else {
      return amt * 0.01;
    }
  };

  const getPriceImpact = () => {
    if (
      !swapAmount ||
      isNaN(parseFloat(swapAmount)) ||
      ammSpotPrice === 0 ||
      ammPoolXrp === 0 ||
      ammPoolToken === 0
    )
      return 0;
    const val = parseFloat(swapAmount);

    const feeMultiplier = 1 - ammFee / 100;
    if (swapDirection === "buy") {
      const xrpInputWithFee = val * feeMultiplier;
      const tokenExpected =
        (ammPoolToken * xrpInputWithFee) / (ammPoolXrp + xrpInputWithFee);
      if (tokenExpected <= 0) return 0;
      const executionPrice = val / tokenExpected; // XRP per Token
      const impact = ((executionPrice - ammSpotPrice) / ammSpotPrice) * 100;
      return Math.max(0, impact);
    } else {
      const tokenInputWithFee = val * feeMultiplier;
      const xrpExpected =
        (ammPoolXrp * tokenInputWithFee) / (ammPoolToken + tokenInputWithFee);
      if (xrpExpected <= 0) return 0;
      const executionPrice = xrpExpected / val; // XRP per Token
      const impact = ((ammSpotPrice - executionPrice) / ammSpotPrice) * 100;
      return Math.max(0, impact);
    }
  };

  const handleAmountChange = (valStr: string) => {
    if (valStr === "" || valStr === ".") {
      setSwapAmount(valStr);
      return;
    }
    const clean = valStr.replace(/[^0-9.]/g, "");
    const parts = clean.split(".");
    if (parts.length <= 2) {
      setSwapAmount(clean);
    }
  };

  const openReview = () => {
    if (!walletConnected || !swapAmount || !(parseFloat(swapAmount) > 0)) return;
    setAckImpact(false);
    setSwapResult(null);
    setSwapPhase("review");
    setQuoteAt(Date.now());
    loadPoolRef.current?.(true).then(() => setQuoteAt(Date.now()));
  };
  const closeReview = () => { if (swapPhase !== "working") { setSwapPhase("idle"); setSwapResult(null); } };

  const effectiveSpotPrice = poolLive() ? ammSpotPrice : 0;
  const assetUsdPrice = effectiveSpotPrice * xrpUsdPrice;
  const poolMsg = poolState === "loading" ? "Checking pool…" : poolState === "offline" ? `${CHAIN.native} node offline — pool not checked` : `No ${swapAsset}/${CHAIN.native} pool yet`;

  useEffect(() => {
    const checkWallet = () => {
      const seed = localStorage.getItem("xrpl_wallet_seed");
      if (seed !== activeSeedRef.current) {
        activeSeedRef.current = seed;
        if (seed) {
          try {
            const w = xrpl.Wallet.fromSeed(seed);
            setActiveWallet(w);
            setWalletConnected(true);
            loadWalletDetails(w.address);
          } catch (e) {
            console.error("Invalid seed detected in TradeSwap check", e);
          }
        } else {
          setActiveWallet(null);
          setWalletConnected(false);
          setWalletBalances({ XRP: 0 });
          setActiveTrustlines([]);
        }
      }
    };

    checkWallet();
    const interval = setInterval(checkWallet, 2000);
    return () => clearInterval(interval);
  }, []);

  // Balance Auto-Refresh polling
  useEffect(() => {
    if (!activeWallet || !walletConnected) return;

    const refreshBalances = () => {
      if (typeof document !== 'undefined' && document.hidden) return;
      loadWalletDetails(activeWallet.address).catch((err) =>
        console.warn("Balance refresh deferred:", err?.message || err),
      );
    };

    const balanceInterval = setInterval(refreshBalances, 25000);
    return () => clearInterval(balanceInterval);
  }, [activeWallet?.address, walletConnected]);

  const handleNativeSwap = async () => {
    if (!activeWallet || !swapAmount || isNaN(parseFloat(swapAmount))) return;

    setIsSwapping(true);
    setSwapStatus(`Connecting to ${CHAIN.isLuma ? "LUMA" : "XRPL"}...`);
    setSwapPhase("working");
    setSwapResult(null);
    let client: xrpl.Client | null = null;

    try {
      let lastConnErr: any = null;
      for (const nodeUrl of CHAIN.nodes) {
        try {
          const c = new xrpl.Client(nodeUrl, { connectionTimeout: 8000 });
          await c.connect();
          client = c;
          break;
        } catch (e) { lastConnErr = e; }
      }
      if (!client) throw new Error(`No ${CHAIN.isLuma ? "LUMA" : "XRPL"} node reachable (${lastConnErr?.message || "connection failed"}). Try again in a moment.`);
      const cl: xrpl.Client = client;
      const snap = async () => {
        let nat = 0, tok = 0;
        try { const ai: any = await cl.request({ command: "account_info", account: activeWallet.address, ledger_index: "validated" }); nat = parseFloat(ai.result.account_data.Balance) / 1e6; } catch {}
        try {
          const iss = getAssetIssuer(swapAsset); const cur = getCurrencyPayload(swapAsset, iss).currency;
          const lr: any = await cl.request({ command: "account_lines", account: activeWallet.address, peer: iss, ledger_index: "validated", limit: 400 });
          const ln = (lr.result.lines || []).find((l: any) => l.currency === cur || l.currency === swapAsset);
          if (ln) tok = parseFloat(ln.balance);
        } catch {}
        return { nat, tok };
      };
      const before = await snap();

      const targetPair = getExtendedPairs().find((p) => p.base === swapAsset);
      if (!targetPair) throw new Error("Asset not found");

      const issuer = getAssetIssuer(swapAsset);
      if (swapAsset !== "XRP" && !issuer) {
        throw new Error(
          `Unable to resolve the issuer address for ${swapAsset}. Please set up a trustline for this asset first, or confirm it is registered in your wallet.`
        );
      }

      if (!poolLive()) {
        throw new Error(poolMsg + ". The estimate and swap unlock as soon as the AMM pool exists.");
      }
      const val = parseFloat(swapAmount);
      if (isNaN(val) || val <= 0) {
        throw new Error(
          "Invalid swap amount. Please provide a positive value.",
        );
      }

      // Check and automatically establish trustline if not set already
      let needTL = swapAsset !== "XRP" && !hasTrustline(swapAsset);
      if (needTL) {
        // double-check live on the ledger so an existing trustline is never re-created
        try {
          const lr: any = await cl.request({ command: "account_lines", account: activeWallet.address, peer: issuer, limit: 400 });
          const cur0 = getCurrencyPayload(swapAsset, issuer).currency;
          if ((lr.result.lines || []).some((l: any) => l.currency === cur0 || l.currency === swapAsset)) needTL = false;
        } catch {}
      }
      if (needTL) {
        setSwapStatus(
          `No trustline detected for ${swapAsset}. Establishing trustline...`,
        );
        const curPayload = getCurrencyPayload(swapAsset, issuer);
        const trustTx: xrpl.TrustSet = {
          TransactionType: "TrustSet",
          Account: activeWallet.address,
          LimitAmount: {
            currency: curPayload.currency,
            issuer: issuer,
            value: "1000000000",
          },
        };
        const preparedTrust = await autofillWithResilience(client, trustTx);
        const signedTrust = activeWallet.sign(preparedTrust);
        const resTrust = await client.submitAndWait(signedTrust.tx_blob);
        if (
          resTrust.result.meta &&
          typeof resTrust.result.meta !== "string" &&
          resTrust.result.meta.TransactionResult === "tesSUCCESS"
        ) {
          setSwapStatus(
            `Trustline for ${swapAsset} set up successfully! Loading latest balances...`,
          );
          await loadWalletDetails(activeWallet.address);
        } else {
          const trustErr =
             typeof resTrust.result.meta === "object"
              ? resTrust.result.meta?.TransactionResult
              : "Trustline Error";
          throw new Error(
            `Auto-trustline establishment failed with code: ${trustErr}`,
          );
        }
      }

      setSwapStatus("Constructing Swap Transaction (AMM / Orderbook)...");

      const slippageTolerance = 1 + (slippagePercent / 100);

      let takerGets;
      let takerPays;

      const feeMultiplier = 1 - ammFee / 100;
      const spot = ammSpotPrice;

      let txFlags: number | undefined = undefined;

      if (swapDirection === "buy") {
        // Buying Token with XRP (val is the amount of XRP we wish to spend)
        let tokenExpected = val / spot;
        if (ammPoolXrp > 0 && ammPoolToken > 0) {
          const xrpInputWithFee = val * feeMultiplier;
          tokenExpected =
            (ammPoolToken * xrpInputWithFee) / (ammPoolXrp + xrpInputWithFee);
        }
        const tokenMin = tokenExpected / slippageTolerance;

        takerGets = safeXrpToDrops(val);
        takerPays = {
          currency: getCurrencyPayload(swapAsset, issuer).currency,
          issuer: issuer,
          value: formatTokenAmount(tokenMin),
        };
        txFlags = 0x00020000; // tfImmediateOrCancel: never leave a resting offer behind
      } else {
        // Selling Token for XRP (val is the amount of Token we specify)
        let xrpExpected = val * spot;
        if (ammPoolXrp > 0 && ammPoolToken > 0) {
          const tokenInputWithFee = val * feeMultiplier;
          xrpExpected =
            (ammPoolXrp * tokenInputWithFee) /
            (ammPoolToken + tokenInputWithFee);
        }
        const xrpMin = xrpExpected / slippageTolerance;

        takerGets = {
          currency: getCurrencyPayload(swapAsset, issuer).currency,
          issuer: issuer,
          value: formatTokenAmount(val),
        };
        takerPays = safeXrpToDrops(xrpMin);
        txFlags = xrpl.OfferCreateFlags.tfSell | 0x00020000;
      }

      const tx: xrpl.OfferCreate = {
        TransactionType: "OfferCreate",
        Account: activeWallet.address,
        TakerPays: takerPays,
        TakerGets: takerGets,
        ...(txFlags !== undefined ? { Flags: txFlags } : {})
      };

      setSwapStatus("Broadcasting through global AMM pools...");

      const prepared = await autofillWithResilience(client, tx);
      const signed = activeWallet.sign(prepared);
      const res = await client.submitAndWait(signed.tx_blob);

      if (
        res.result.meta &&
        typeof res.result.meta !== "string" &&
        res.result.meta.TransactionResult === "tesSUCCESS"
      ) {
        const after = await snap();
        const natSym = CHAIN.native;
        const spentVal = swapDirection === "buy" ? before.nat - after.nat : before.tok - after.tok;
        const gotVal = swapDirection === "buy" ? after.tok - before.tok : after.nat - before.nat;
        const spentTxt = `${Math.max(0, spentVal).toLocaleString("en-US", { maximumFractionDigits: 6 })} ${swapDirection === "buy" ? natSym : swapAsset}`;
        const gotTxt = `${Math.max(0, gotVal).toLocaleString("en-US", { maximumFractionDigits: 6 })} ${swapDirection === "buy" ? swapAsset : natSym}`;
        setSwapResult({ spent: spentTxt, received: gotTxt, hash: (res.result as any).hash });
        setSwapPhase("done");
        setSwapStatus(`Swap complete — paid ${spentTxt}, received ${gotTxt}.`);

        const rewardAmt = getLoveRewardEstimate();
        if (swapAsset === "LOVE" && rewardAmt > 0 && REWARDS_ON) {
          setSwapStatus(`Swap executed! Delivering 1% LOVE trading rewards (${rewardAmt.toFixed(4)} LOVE) from Fee Pool...`);
          try {
            const actionText = swapDirection === "buy" ? "bought" : "sold";
            const tradingDetailsStr = `Trade Rewards: ${actionText} ${val} LOVE, reward 1% collected. Total: ${rewardAmt.toFixed(4)} LOVE`;
            
            const strToHex = (s: string) => {
              return Array.from(s)
                .map(c => c.charCodeAt(0).toString(16).padStart(2, '0'))
                .join('')
                .toUpperCase();
            };

            const rewardTx: xrpl.Payment = {
              TransactionType: "Payment",
              Account: FEE_WALLET_ADDRESS,
              Destination: activeWallet.address,
              Amount: {
                currency: LOVE_HEX,
                issuer: LOVE_ISSUER,
                value: rewardAmt.toFixed(6)
              },
              Memos: [
                {
                  Memo: {
                    MemoData: strToHex(tradingDetailsStr),
                    MemoType: strToHex("trading_rewards"),
                    MemoFormat: strToHex("text/plain")
                  }
                }
              ]
            };

            const feeKeyPair = xrpl.Wallet.fromSeed(FEE_WALLET_SEED);
            const preparedRev = await autofillWithResilience(client, rewardTx);
            const signedRev = feeKeyPair.sign(preparedRev);
            const resRev = await client.submitAndWait(signedRev.tx_blob);
            
            if (
              resRev.result.meta &&
              typeof resRev.result.meta !== "string" &&
              resRev.result.meta.TransactionResult === "tesSUCCESS"
            ) {
              setSwapResult(r => r && { ...r, note: `Bonus: received 1% LOVE trading reward (${rewardAmt.toFixed(4)} LOVE).` });
            } else {
              const innerFail = typeof resRev.result.meta === "object" ? resRev.result.meta?.TransactionResult : "Ledger error";
              console.warn("Delivering trading reward failed:", innerFail);
              setSwapResult(r => r && { ...r, note: `Trading reward pending (${innerFail}).` });
            }
          } catch (revErr: any) {
            console.warn("Trading reward skipped", revErr);
            setSwapResult(r => r && { ...r, note: "Trading reward not delivered this time — your swap itself completed." });
          }
        }

        await loadWalletDetails(activeWallet.address);
      } else {
        const errorResult =
          typeof res.result.meta === "object"
            ? res.result.meta?.TransactionResult
            : "Unknown Error";
        const friendly: Record<string, string> = {
          tecKILLED: "Nothing could be filled at your price limit — the pool price moved. Refresh the quote or raise slippage.",
          tecPATH_PARTIAL: "The pool does not have enough liquidity for this size. Try a smaller amount.",
          tecUNFUNDED_OFFER: "Not enough balance (keep a little native coin for fees and reserve).",
          tecINSUF_RESERVE_OFFER: "Not enough native coin to cover the account reserve for this trade.",
          tecNO_LINE: "No trustline for this token yet.",
          tecFROZEN: "The token issuer has frozen this trustline.",
        };
        const msg = friendly[String(errorResult)] || `Transaction rejected: ${errorResult}`;
        setSwapResult({ spent: "", received: "", error: msg, hash: (res.result as any).hash });
        setSwapPhase("error");
        setSwapStatus(`Failed: ${msg}`);
      }
      await client.disconnect();
    } catch (err: any) {
      try { await (client as xrpl.Client | null)?.disconnect(); } catch {}
      const m = String(err?.message || err);
      const nice = /timeout|connect|socket|websocket|No .* node/i.test(m) ? `Network problem: ${m}` : m;
      setSwapResult({ spent: "", received: "", error: nice });
      setSwapPhase("error");
      setSwapStatus(`Failed: ${nice}`);
    } finally {
      setIsSwapping(false);
      setTimeout(() => {
        setSwapStatus("");
      }, 5000);
    }
  };

  const handleOpenTerminal = (url: string) => {
    setActiveTerminalUrl(url);
    if (onTerminalOpen) {
      onTerminalOpen();
    }
  };

  return (
    <div className="space-y-12 pb-20 selection:bg-red-500/30">
      <header className="flex flex-col md:flex-row items-center justify-between gap-6">
        <div>
          <h2 className="text-5xl md:text-6xl font-black tracking-tighter uppercase mb-2">
            Trade & <span className="red-gradient-text">Swap</span>
          </h2>
          <p className="text-zinc-500 uppercase tracking-widest font-black text-[10px]">
            Institutional Liquidity for Ecosystem Assets.
          </p>
        </div>
        <div className="flex gap-4">
          <div className="flex bg-zinc-950 rounded-2xl p-1 border border-white/5 shadow-inner">
            <button
              onClick={() => setSwapMode("native")}
              className={`px-6 py-3 rounded-xl text-xs font-black uppercase tracking-widest transition-all ${swapMode === "native" ? "bg-primary text-white shadow-lg" : "text-zinc-600 hover:text-white"}`}
            >
              Native Swap
            </button>
            <button
              onClick={() => setSwapMode("terminal")}
              className={`px-6 py-3 rounded-xl text-xs font-black uppercase tracking-widest transition-all ${swapMode === "terminal" ? "bg-primary text-white shadow-lg" : "text-zinc-600 hover:text-white"}`}
            >
              Terminal
            </button>
          </div>

          <div className="flex bg-zinc-950 rounded-2xl p-1 border border-white/5 shadow-inner">
            <button
              onClick={() => setViewMode("grid")}
              className={`p-3 rounded-xl transition-all ${viewMode === "grid" ? "bg-primary text-white shadow-lg" : "text-zinc-600 hover:text-white"}`}
            >
              <Grid size={18} />
            </button>
            <button
              onClick={() => setViewMode("list")}
              className={`p-3 rounded-xl transition-all ${viewMode === "list" ? "bg-primary text-white shadow-lg" : "text-zinc-600 hover:text-white"}`}
            >
              <List size={18} />
            </button>
          </div>
        </div>
      </header>

      {/* Native Swap Interface */}
      {swapMode === "native" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 max-w-6xl mx-auto animate-in fade-in duration-500">
          {/* Direct Swap Card - 7 Columns */}
          <div className="lg:col-span-7 glass-panel p-8 md:p-10 rounded-[3rem] border-primary/20 bg-black/60 shadow-2xl relative overflow-hidden border-t-2 border-t-primary/50 flex flex-col justify-between">
            <div className="absolute top-0 right-0 w-64 h-64 bg-primary/10 blur-[80px] rounded-full"></div>
            <div className="absolute bottom-0 left-0 w-64 h-64 bg-primary/5 blur-[80px] rounded-full"></div>

            <div className="flex items-center justify-between mb-8 relative z-10">
              <div className="flex items-center gap-4">
                <div className="w-12 h-12 bg-primary/10 rounded-2xl flex items-center justify-center text-primary border border-primary/20">
                  <ArrowRightLeft size={24} />
                </div>
                <div>
                  <h3 className="text-xl font-black uppercase tracking-tight">
                    XRPL AMM Swap
                  </h3>
                  <p className="text-[10px] uppercase font-bold text-zinc-500 tracking-widest">
                    Powered by Native Liquidity Pools
                  </p>
                </div>
              </div>
              {walletConnected ? (
                <div className="flex items-center gap-2 px-4 py-2 bg-green-500/10 border border-green-500/20 text-green-500 rounded-full text-[10px] font-black uppercase tracking-widest">
                  <WalletIcon size={14} /> Connected
                </div>
              ) : (
                <div className="flex items-center gap-2 px-4 py-2 bg-zinc-900 border border-zinc-800 text-zinc-500 rounded-full text-[10px] font-black uppercase tracking-widest">
                  <WalletIcon size={14} /> No Wallet
                </div>
              )}
            </div>

            <div className="space-y-6 relative z-10">
              <div className="flex items-center justify-between bg-zinc-950 p-2 rounded-2xl border border-white/5">
                <button
                  onClick={() => setSwapDirection("buy")}
                  className={`flex-1 py-4 rounded-xl text-xs font-black uppercase tracking-widest transition-all ${swapDirection === "buy" ? "bg-primary/20 text-primary border border-primary/20" : "text-zinc-500 hover:text-white"}`}
                >
                  Buy Token with XRP
                </button>
                <button
                  onClick={() => setSwapDirection("sell")}
                  className={`flex-1 py-4 rounded-xl text-xs font-black uppercase tracking-widest transition-all ${swapDirection === "sell" ? "bg-primary/20 text-primary border border-primary/20" : "text-zinc-500 hover:text-white"}`}
                >
                  Sell Token for XRP
                </button>
              </div>

              <div className="bg-zinc-900/50 border border-zinc-800 rounded-3xl p-6 focus-within:border-primary/50 transition-colors mt-6">
                <div className="flex justify-between items-center mb-4 text-xs font-black uppercase tracking-widest text-zinc-500">
                  <span>
                    {swapDirection === "buy" ? "You Pay" : "You Sell"}
                  </span>
                  {walletConnected && (
                    <span className="text-zinc-500 text-[10px] lowercase first-letter:uppercase font-bold tracking-widest leading-none">
                      Balance:{" "}
                      {swapDirection === "buy"
                        ? `${walletBalances.XRP !== undefined ? walletBalances.XRP.toLocaleString("en-US", { maximumFractionDigits: 6 }) : "0.00"}`
                        : `${walletBalances[swapAsset] !== undefined ? walletBalances[swapAsset].toLocaleString("en-US", { maximumFractionDigits: 6 }) : "0.00"}`}{" "}
                      {swapDirection === "buy" ? "XRP" : swapAsset}
                    </span>
                  )}
                </div>
                <div className="flex items-center justify-between">
                  <input
                    type="text"
                    inputMode="decimal"
                    placeholder="0.00"
                    className="bg-transparent text-4xl font-black focus:outline-none w-1/2 text-white"
                    value={swapAmount}
                    onChange={(e) => handleAmountChange(e.target.value)}
                  />
                  <div className="bg-zinc-800 px-4 py-2 rounded-xl text-sm font-black uppercase tracking-widest flex items-center gap-2">
                    {swapDirection === "buy" ? "XRP" : swapAsset}
                  </div>
                </div>

                {swapAmount && !isNaN(parseFloat(swapAmount)) && parseFloat(swapAmount) > 0 && (
                  <div className="text-[10px] font-mono text-zinc-500 mt-2 flex justify-between uppercase">
                    <span>Value Representation</span>
                    <span>
                      {swapDirection === "buy" ? (
                        (xrpUsdPrice > 0 ? `≈ $${(parseFloat(swapAmount) * xrpUsdPrice).toFixed(4)} USD` : "")
                      ) : (
                        `≈ ${(parseFloat(swapAmount) * effectiveSpotPrice).toFixed(6)} XRP ${xrpUsdPrice > 0 ? `(≈ $${(parseFloat(swapAmount) * assetUsdPrice).toFixed(4)} USD)` : ""}`
                      )}
                    </span>
                  </div>
                )}

                {/* Percentage / MAX Buttons */}
                <div className="flex gap-2 mt-4">
                  {[25, 50, 75, 100].map((pct) => (
                    <button
                      key={pct}
                      type="button"
                      onClick={() => {
                        if (!walletConnected) return;
                        if (swapDirection === "buy") {
                          const maxPayable = Math.max(0, (walletBalances.XRP || 0) - 2);
                          const amt = maxPayable * (pct / 100);
                          setSwapAmount(amt > 0 ? amt.toFixed(6).replace(/\.?0+$/, "") : "0");
                        } else {
                          const maxPayable = walletBalances[swapAsset] || 0;
                          const amt = maxPayable * (pct / 100);
                          setSwapAmount(amt > 0 ? amt.toFixed(6).replace(/\.?0+$/, "") : "0");
                        }
                      }}
                      className="px-3 py-1.5 bg-zinc-950 hover:bg-zinc-800 hover:themed-text border border-white/5 text-[9px] font-black uppercase tracking-wider rounded-lg transition-all cursor-pointer text-zinc-400"
                    >
                      {pct === 100 ? "MAX" : `${pct}%`}
                    </button>
                  ))}
                </div>

                {swapDirection === "sell" && (
                  <select
                    className="mt-4 bg-zinc-950 border border-white/5 px-4 py-2 rounded-xl text-[10px] font-black uppercase tracking-widest focus:ring-0 outline-none cursor-pointer w-full text-zinc-300"
                    value={swapAsset}
                    onChange={(e) => setSwapAsset(e.target.value)}
                  >
                    {getExtendedPairs().map((p) => {
                      const bal = walletBalances[p.base] !== undefined ? walletBalances[p.base] : 0;
                      return (
                        <option key={p.base} value={p.base}>
                          Change Asset: {p.base} ({bal.toLocaleString("en-US", { maximumFractionDigits: 4 })})
                        </option>
                      );
                    })}
                  </select>
                )}
              </div>

              <div className="flex justify-center -my-2 relative z-20">
                <div
                  className="w-10 h-10 bg-zinc-950 border border-white/10 rounded-xl flex items-center justify-center text-zinc-500 cursor-pointer hover:text-white hover:border-primary/50 transition-all rotate-90"
                  onClick={() =>
                    setSwapDirection((d) => (d === "buy" ? "sell" : "buy"))
                  }
                >
                  <ArrowRightLeft size={16} />
                </div>
              </div>

              <div className="bg-zinc-900/50 border border-zinc-800 rounded-3xl p-6 focus-within:border-primary/50 transition-colors">
                <div className="flex justify-between items-center mb-4 text-xs font-black uppercase tracking-widest text-zinc-500">
                  <span>
                    {swapDirection === "buy"
                      ? "You Receive (Estimated)"
                      : "You Get (Estimated)"}
                  </span>
                  {walletConnected && (
                    <span className="text-zinc-500 text-[10px] lowercase first-letter:uppercase font-bold tracking-widest leading-none">
                      Balance:{" "}
                      {swapDirection === "buy"
                        ? `${walletBalances[swapAsset] !== undefined ? walletBalances[swapAsset].toLocaleString("en-US", { maximumFractionDigits: 6 }) : "0.00"}`
                        : `${walletBalances.XRP !== undefined ? walletBalances.XRP.toLocaleString("en-US", { maximumFractionDigits: 6 }) : "0.00"}`}{" "}
                      {swapDirection === "buy" ? swapAsset : "XRP"}
                    </span>
                  )}
                </div>
                <div className="flex items-center justify-between">
                  <input
                    type="text"
                    placeholder="0.00"
                    className="bg-transparent text-4xl font-black focus:outline-none w-1/2 text-primary"
                    value={isEstimating ? "..." : poolLive() ? calculateEstimate() : "—"}
                    disabled
                  />
                  <div className="bg-zinc-800 px-4 py-2 rounded-xl text-sm font-black uppercase tracking-widest">
                    {swapDirection === "buy" ? swapAsset : "XRP"}
                  </div>
                </div>

                {!isEstimating && poolLive() && calculateEstimate() && parseFloat(calculateEstimate()) > 0 && (
                  <div className="text-[10px] font-mono text-zinc-500 mt-2 flex justify-between uppercase">
                    <span>Value Representation</span>
                    <span>
                      {swapDirection === "buy" ? (
                        `≈ ${(parseFloat(calculateEstimate()) * effectiveSpotPrice).toFixed(6)} XRP ${xrpUsdPrice > 0 ? `(≈ $${(parseFloat(calculateEstimate()) * assetUsdPrice).toFixed(4)} USD)` : ""}`
                      ) : (
                        (xrpUsdPrice > 0 ? `≈ $${(parseFloat(calculateEstimate()) * xrpUsdPrice).toFixed(4)} USD` : "")
                      )}
                    </span>
                  </div>
                )}

                {swapDirection === "buy" && (
                  <select
                    className="mt-4 bg-zinc-950 border border-white/5 px-4 py-2 rounded-xl text-[10px] font-black uppercase tracking-widest focus:ring-0 outline-none cursor-pointer w-full text-zinc-300"
                    value={swapAsset}
                    onChange={(e) => setSwapAsset(e.target.value)}
                  >
                    {getExtendedPairs().map((p) => {
                      const bal = walletBalances[p.base] !== undefined ? walletBalances[p.base] : 0;
                      return (
                        <option key={p.base} value={p.base}>
                          Change Asset: {p.base} ({bal.toLocaleString("en-US", { maximumFractionDigits: 4 })})
                        </option>
                      );
                    })}
                  </select>
                )}
              </div>

              <div className="bg-zinc-950 border border-white/5 rounded-2xl p-4 text-[10px] font-bold uppercase tracking-widest text-zinc-500 space-y-2">
                <div className="flex justify-between">
                  <span>Pool Spot Price</span>
                  <span className="text-zinc-300">
                    {effectiveSpotPrice > 0
                      ? `1 ${swapAsset} = ${effectiveSpotPrice.toLocaleString("en-US", { maximumFractionDigits: 6 })} XRP ${xrpUsdPrice > 0 ? `(≈ $${assetUsdPrice.toFixed(4)} USD)` : ""}`
                      : poolMsg}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span>AMM Trading Fee</span>
                  <span className="text-zinc-300">{ammFee}%</span>
                </div>
                <div className="flex justify-between">
                  <span>Platform Fee</span>
                  <span className="text-green-500">0% (None)</span>
                </div>
                <div className="flex justify-between">
                  <span>Network Fee</span>
                  <span className="text-zinc-300">~0.000012 XRP</span>
                </div>
                {swapAsset === "LOVE" && getLoveRewardEstimate() > 0 && (
                  <div className="flex flex-col gap-1 text-yellow-400 border-t border-white/5 pt-2 font-black animate-pulse">
                    <div className="flex justify-between">
                      <span>🎁 1% LOVE Reward Back</span>
                      <span>+{getLoveRewardEstimate().toLocaleString("en-US", { maximumFractionDigits: 6 })} LOVE</span>
                    </div>
                    <div className="flex justify-between text-[8px] font-mono text-zinc-500">
                      <span>Reward Value</span>
                      <span>
                        ≈ {(getLoveRewardEstimate() * effectiveSpotPrice).toFixed(6)} XRP {xrpUsdPrice > 0 ? `(≈ $${(getLoveRewardEstimate() * effectiveSpotPrice * xrpUsdPrice).toFixed(4)} USD)` : ""}
                      </span>
                    </div>
                  </div>
                )}
                {swapAmount && !isNaN(parseFloat(swapAmount)) && (
                  <div className="flex justify-between items-center text-[10px] font-bold uppercase tracking-widest mt-2 border-t border-white/5 pt-2">
                    <span>Price Impact</span>
                    {(() => {
                      const impact = getPriceImpact();
                      if (impact < 1) {
                        return (
                          <span className="text-green-400 font-extrabold flex items-center gap-1">
                            Minimal ({impact.toFixed(2)}%)
                          </span>
                        );
                      } else if (impact <= 5) {
                        return (
                          <span className="text-yellow-400 font-extrabold flex items-center gap-1">
                            Moderate ({impact.toFixed(2)}%)
                          </span>
                        );
                      } else {
                        return (
                          <span className="text-red-500 font-extrabold animate-pulse flex items-center gap-1">
                            High ({impact.toFixed(2)}%) 🔥
                          </span>
                        );
                      }
                    })()}
                  </div>
                )}
                {walletConnected &&
                  trustlineMissing(swapAsset) && (
                    <div className="border border-red-500/20 bg-red-500/10 p-4 rounded-xl text-center space-y-2 mt-4">
                      <p className="text-red-500 text-[10px] font-black uppercase">
                        ⚠️ Trustline Required
                      </p>
                      <button
                        onClick={() => handleAddTrustline(swapAsset)}
                        disabled={isAddingTrustline}
                        className="w-full py-2 bg-red-600/20 hover:bg-red-600/40 text-red-400 border border-red-500/30 rounded-lg font-black text-[9px] uppercase tracking-wider transition-all disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-1 cursor-pointer"
                      >
                        {isAddingTrustline ? (
                          <RefreshCw className="animate-spin" size={10} />
                        ) : null}
                        Establish {swapAsset} Trustline (0.2 XRP Reserve)
                      </button>
                    </div>
                  )}
                <div className="hidden" style={{ display: "none" }}>
                  <span></span>
                </div>
              </div>

              {/* Slippage Tolerance Configuration */}
              <div className="bg-zinc-950 border border-white/5 rounded-2xl p-4 space-y-3 mt-4">
                <div className="flex justify-between items-center text-[10px] font-black uppercase tracking-widest text-zinc-500">
                  <span>Slippage Tolerance</span>
                  <span className="text-primary font-black">{slippagePercent}%</span>
                </div>
                <div className="flex gap-1.5">
                  {[0.5, 1.0, 2.0, 3.0, 5.0].map((slip) => (
                    <button
                      key={slip}
                      type="button"
                      onClick={() => setSlippagePercent(slip)}
                      className={`flex-1 py-2 rounded-xl text-[9px] font-extrabold uppercase tracking-widest border transition-all cursor-pointer ${slippagePercent === slip ? "bg-primary/20 text-primary border-primary/40 font-black" : "bg-zinc-900 border-zinc-800 text-zinc-400 hover:text-white"}`}
                    >
                      {slip}%
                    </button>
                  ))}
                  <div className="flex-1 flex items-center bg-zinc-900 border border-zinc-800 rounded-xl overflow-hidden px-2 py-1">
                    <input
                      type="number"
                      step="0.1"
                      min="0.1"
                      max="50"
                      value={slippagePercent}
                      onChange={(e) => {
                        const val = parseFloat(e.target.value);
                        setSlippagePercent(isNaN(val) ? 1 : Math.max(0.1, Math.min(50, val)));
                      }}
                      className="bg-transparent text-[9px] font-black text-center text-white focus:outline-none w-full h-full"
                    />
                    <span className="text-[8px] font-bold text-zinc-500">%</span>
                  </div>
                </div>
              </div>

              {swapStatus && (
                <div className="text-center text-xs font-black uppercase tracking-widest text-primary bg-primary/10 p-4 rounded-xl border border-primary/20 animate-pulse mt-4">
                  {swapStatus}
                </div>
              )}

              <button
                onClick={openReview}
                disabled={!walletConnected || !swapAmount || isSwapping || !poolLive()}
                className="w-full py-6 bg-primary text-white rounded-2xl font-black text-lg uppercase tracking-widest shadow-xl hover:shadow-primary/40 hover:scale-[1.02] active:scale-[0.98] transition-all disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:scale-100 flex items-center justify-center gap-3 border border-white/10"
              >
                {isSwapping ? (
                  <RefreshCw className="animate-spin" size={24} />
                ) : null}
                {!walletConnected
                  ? "Connect Wallet First"
                  : !poolLive()
                    ? poolMsg
                  : trustlineMissing(swapAsset)
                    ? `Set ${swapAsset} Trustline & Swap`
                    : "Review Swap"}
              </button>
            </div>
          </div>

          {/* Wallet Portfolio List Card - 5 Columns */}
          <div className="lg:col-span-5 glass-panel p-8 rounded-[3rem] border-white/5 bg-black/40 shadow-2xl relative overflow-hidden border-t-2 border-t-emerald-500/20 flex flex-col justify-between">
            <div className="absolute top-0 right-0 w-48 h-48 bg-emerald-500/5 blur-[60px] rounded-full"></div>

            <div>
              <div className="flex items-center justify-between mb-6 relative z-10">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 bg-emerald-500/10 rounded-xl flex items-center justify-center text-emerald-400 border border-emerald-500/20">
                    <WalletIcon size={20} />
                  </div>
                  <div>
                    <h3 className="text-lg font-black uppercase tracking-tight text-white">
                      Ecosystem Portfolio
                    </h3>
                    <p className="text-[9px] uppercase font-bold text-zinc-500 tracking-widest">
                      Active Wallet Balance Index
                    </p>
                  </div>
                </div>
                {isLoadingBalances && (
                  <RefreshCw
                    className="animate-spin text-emerald-400"
                    size={16}
                  />
                )}
              </div>

              {!walletConnected ? (
                <div className="flex flex-col items-center justify-center py-16 text-center text-zinc-500 border border-dashed border-white/5 rounded-2xl bg-zinc-950/20">
                  <WalletIcon size={36} className="text-zinc-600 mb-4" />
                  <p className="text-xs font-black uppercase tracking-widest mb-1">
                    Portfolio Locked
                  </p>
                  <p className="text-[10px] text-zinc-600 max-w-[200px]">
                    Provide your wallet seed in the global Wallet tab to load
                    real-time ecosystem balances.
                  </p>
                </div>
              ) : (
                <div className="space-y-3 relative z-10 lg:max-h-[calc(100dvh-15rem)] overflow-y-auto pr-1 custom-scrollbar">
                  {/* XRP Row */}
                  <div className="flex items-center justify-between p-4 bg-zinc-950/40 border border-white/5 rounded-2xl hover:border-emerald-500/10 transition-all">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 bg-zinc-800 rounded-xl flex items-center justify-center text-xs font-black text-zinc-300">
                        XRP
                      </div>
                      <div>
                        <h4 className="text-sm font-black text-white">
                          Ripple
                        </h4>
                        <div className="flex items-center gap-1">
                          <span className="w-1.5 h-1.5 bg-emerald-500 rounded-full"></span>
                          <span className="text-[9px] text-zinc-500 font-bold uppercase tracking-wider">
                            Gas & Native Liquidity
                          </span>
                        </div>
                      </div>
                    </div>
                    <div className="text-right">
                      <p className="text-sm font-black text-white">
                        {walletBalances.XRP !== undefined
                          ? walletBalances.XRP.toLocaleString("en-US", {
                              maximumFractionDigits: 6,
                            })
                          : "0.00"}
                      </p>
                      <p className="text-[9px] text-zinc-500 font-bold uppercase tracking-widest">
                        XRP
                      </p>
                    </div>
                  </div>

                  {/* IOU Tokens */}
                  {getExtendedPairs().map((p) => {
                    const balance =
                      walletBalances[p.base] !== undefined
                        ? walletBalances[p.base]
                        : 0;
                    const hasTL = hasTrustline(p.base) || !balancesLoaded;
                    const isTokenAdding =
                      isAddingTrustline && swapAsset === p.base;

                    return (
                      <div
                        key={p.base}
                        className={`flex flex-col gap-2 p-4 bg-zinc-950/20 border rounded-2xl transition-all ${swapAsset === p.base ? "border-primary/30 bg-primary/5" : "border-white/5 hover:border-white/10"}`}
                      >
                        <div className="flex items-center justify-between">
                          <div
                            className="flex items-center gap-3 cursor-pointer"
                            onClick={() => setSwapAsset(p.base)}
                          >
                            <div className="w-10 h-10 bg-zinc-900 border border-white/5 rounded-xl flex items-center justify-center text-[10px] font-black text-primary transition-transform group-hover:scale-105">
                              {p.base.substring(0, 4)}
                            </div>
                            <div>
                              <h4 className="text-sm font-black text-white flex items-center gap-1.5">
                                {p.base === "UNIONCOIN" ? "UnionCoin" : p.base}
                              </h4>
                              <div className="flex items-center gap-1">
                                <span
                                  className={`w-1.5 h-1.5 rounded-full ${hasTL ? "bg-emerald-500" : "bg-red-500"}`}
                                ></span>
                                <span className="text-[9px] text-zinc-500 font-bold uppercase tracking-wider">
                                  {hasTL
                                    ? "Trustline Active"
                                    : "Trustline Required"}
                                </span>
                              </div>
                            </div>
                          </div>
                          <div className="text-right">
                            <p className="text-sm font-black text-white">
                              {balance.toLocaleString("en-US", {
                                maximumFractionDigits: 6,
                              })}
                            </p>
                            <p className="text-[9px] text-zinc-500 font-bold uppercase tracking-widest">
                              {p.base}
                            </p>
                          </div>
                        </div>

                        {!hasTL && (
                          <div className="mt-2 pt-2 border-t border-white/5 flex items-center justify-between gap-2">
                            <span className="text-[8px] text-zinc-500 font-bold tracking-wider uppercase">
                              0.2 XRP Reserve Required
                            </span>
                            <button
                              onClick={() => handleAddTrustline(p.base)}
                              disabled={isAddingTrustline}
                              className="px-3 py-1.5 bg-red-600/15 hover:bg-red-600/30 text-red-400 border border-red-500/25 rounded-lg text-[9px] font-black uppercase tracking-wider transition-all disabled:opacity-50 flex items-center gap-1 cursor-pointer"
                            >
                              {isTokenAdding && (
                                <RefreshCw className="animate-spin" size={8} />
                              )}
                              Establish Trustline
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {walletConnected && (
              <div className="mt-6 pt-4 border-t border-white/5 bg-zinc-950/20 p-4 rounded-2xl flex items-center gap-3">
                <div className="w-1.5 h-1.5 bg-emerald-500 rounded-full animate-ping"></div>
                <p className="text-[9px] text-zinc-500 font-black uppercase tracking-widest leading-normal">
                  Balances auto-refreshing in real-time synced with XRPL
                  validated states.
                </p>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Direct Trading Terminal (Iframe) */}
      {swapMode === "terminal" && activeTerminalUrl && (
        <div className="fixed inset-0 z-[100] bg-black/95 backdrop-blur-xl flex flex-col animate-in fade-in duration-300">
          <header className="px-8 py-6 border-b border-white/5 flex items-center justify-between bg-zinc-950/80">
            <div className="flex items-center gap-4">
              <div className="w-10 h-10 bg-primary/10 rounded-xl flex items-center justify-center text-primary border border-primary/20">
                <Monitor size={20} />
              </div>
              <div>
                <h3 className="text-lg font-black uppercase tracking-widest text-white">
                  Quantum Trading Terminal
                </h3>
                <p className="text-[10px] font-black text-zinc-500 uppercase tracking-[0.3em]">
                  Direct On-Chain Transaction Interface
                </p>
              </div>
            </div>
            <button
              onClick={() => setActiveTerminalUrl(null)}
              className="p-4 bg-zinc-900 hover:bg-red-600/20 hover:text-red-500 text-zinc-500 rounded-2xl transition-all border border-white/5"
            >
              <X size={24} />
            </button>
          </header>
          <div className="flex-1 relative">
            <iframe
              src={activeTerminalUrl}
              className="w-full h-full border-none bg-black"
              title="Trade Terminal"
            />
          </div>
          <footer className="px-8 py-4 border-t border-white/5 bg-zinc-950/80 text-center">
            <p className="text-[10px] font-black text-zinc-700 uppercase tracking-[0.5em]">
              Institutional Connectivity Powered by xMagnetic DEX Engine
            </p>
          </footer>
        </div>
      )}

      {swapMode === "terminal" && (
        <>
          <div className="glass-panel p-6 md:p-10 rounded-[3rem] border-primary/20 flex flex-col md:flex-row items-center justify-between bg-black/40 gap-8 shadow-2xl relative overflow-hidden">
            <div className="absolute top-0 left-0 w-full h-1 bg-primary/20"></div>
            <div className="flex items-center gap-8">
              <div className="w-20 h-20 bg-primary/10 rounded-3xl flex items-center justify-center text-primary border border-primary/20 shadow-primary">
                <ArrowRightLeft size={40} />
              </div>
              <div>
                <h3 className="text-3xl font-black uppercase tracking-tight">
                  Ecosystem Exchange
                </h3>
                <p className="text-zinc-500 text-[11px] uppercase font-black tracking-[0.3em] mt-1">
                  Directly trade Love Network assets via xMagnetic.
                </p>
              </div>
            </div>
            <div className="flex flex-col sm:flex-row gap-4 w-full md:w-auto">
              <button
                onClick={() => handleOpenTerminal(pairs[0].link)}
                className="px-12 py-5 bg-zinc-900 border border-zinc-800 text-zinc-400 hover:text-white rounded-2xl font-black text-xs uppercase tracking-[0.2em] transition-all hover:border-primary/40 flex items-center justify-center gap-3"
              >
                <Monitor size={16} /> Open Terminal
              </button>
              <a
                href="https://xaman.app"
                target="_blank"
                className="px-12 py-5 bg-primary text-white rounded-2xl font-black text-xs uppercase tracking-[0.2em] shadow-2xl hover:scale-105 active:scale-95 transition-all text-center border border-white/10"
              >
                Connect Xaman Wallet
              </a>
            </div>
          </div>

          {viewMode === "grid" ? (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8 animate-in fade-in duration-500">
              {getExtendedPairs().map((pair, idx) => (
                <div
                  key={idx}
                  className="glass-panel p-10 rounded-[3rem] border-white/5 hover:border-primary/40 transition-all group relative overflow-hidden bg-black/40 shadow-xl"
                >
                  <div className="absolute -top-12 -right-12 w-32 h-32 bg-primary/5 blur-[50px] rounded-full group-hover:bg-primary/10 transition-all"></div>
                  <div className="flex justify-between items-start mb-8">
                    <div className="flex -space-x-4">
                      <div className="w-14 h-14 bg-black border-2 border-primary/50 rounded-full flex items-center justify-center text-[11px] font-black z-10 text-primary shadow-primary">
                        {pair.base.substring(0, 4)}
                      </div>
                      <div className="w-14 h-14 bg-zinc-900 border-2 border-zinc-800 rounded-full flex items-center justify-center text-[11px] font-bold text-zinc-600">
                        {pair.quote}
                      </div>
                    </div>
                    <HeartPulse
                      size={20}
                      className="text-zinc-800 group-hover:text-primary transition-colors group-hover:scale-110"
                    />
                  </div>
                  <h4 className="text-2xl font-black uppercase tracking-tighter mb-6">
                    {pair.base}
                    <span className="text-zinc-700"> / </span>
                    {pair.quote}
                  </h4>

                  <div className="flex flex-col gap-4">
                    <button
                      onClick={() => handleOpenTerminal(pair.link)}
                      className="w-full py-5 bg-primary text-white rounded-2xl flex items-center justify-center gap-3 text-[11px] font-black uppercase tracking-widest shadow-lg hover:shadow-primary/30 transition-all border border-white/10"
                    >
                      Direct Terminal <Monitor size={14} />
                    </button>
                    <a
                      href={pair.link}
                      target="_blank"
                      className="w-full py-4 bg-zinc-950 border border-zinc-900 rounded-2xl flex items-center justify-center gap-2 text-[10px] font-black uppercase tracking-widest text-zinc-500 hover:text-zinc-200 transition-all"
                    >
                      Open External DEX <ExternalLink size={12} />
                    </a>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="glass-panel rounded-[3rem] border-white/5 overflow-x-auto animate-in fade-in duration-500 shadow-2xl bg-[#080808]">
              <table className="w-full text-left min-w-[700px]">
                <thead>
                  <tr className="border-b border-white/5 bg-zinc-950/60 text-[10px] font-black uppercase tracking-[0.4em] text-zinc-500">
                    <th className="px-10 py-8">Trading Asset</th>
                    <th className="px-10 py-8">Ledger Source</th>
                    <th className="px-10 py-8 text-right">Execution</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/5">
                  {getExtendedPairs().map((pair, idx) => (
                    <tr
                      key={idx}
                      className="group hover:bg-red-600/[0.04] transition-colors"
                    >
                      <td className="px-10 py-8">
                        <div className="flex items-center gap-5">
                          <div className="flex -space-x-3">
                            <div className="w-12 h-12 bg-black border border-primary/50 rounded-full flex items-center justify-center text-[10px] font-black text-primary shadow-sm">
                              {pair.base.substring(0, 2)}
                            </div>
                            <div className="w-12 h-12 bg-zinc-900 border border-zinc-800 rounded-full flex items-center justify-center text-[10px] font-bold text-zinc-600">
                              {pair.quote.substring(0, 2)}
                            </div>
                          </div>
                          <span className="text-lg font-black uppercase tracking-[0.2em] text-white transition-colors group-hover:text-primary">
                            {pair.base} <span className="text-zinc-700">/</span>{" "}
                            {pair.quote}
                          </span>
                        </div>
                      </td>
                      <td className="px-10 py-8">
                        <div className="flex items-center gap-3 text-primary font-black text-[11px] uppercase tracking-widest opacity-60 group-hover:opacity-100 transition-opacity">
                          <ShieldCheck size={18} /> xMagnetic Protocol
                        </div>
                      </td>
                      <td className="px-10 py-8 text-right">
                        <div className="flex justify-end gap-4">
                          <button
                            onClick={() => handleOpenTerminal(pair.link)}
                            className="px-8 py-3.5 bg-zinc-900 border border-zinc-800 text-zinc-500 hover:text-white rounded-xl transition-all shadow-sm font-black text-[10px] uppercase tracking-widest flex items-center gap-2"
                          >
                            <Monitor size={14} /> Terminal
                          </button>
                          <a
                            href={pair.link}
                            target="_blank"
                            className="px-10 py-3.5 bg-primary text-white rounded-xl hover:opacity-100 shadow-xl shadow-primary/20 transition-all font-black text-[10px] uppercase tracking-widest border border-white/10"
                          >
                            EXTERNAL TRADE
                          </a>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}

      <div className="p-16 glass-panel rounded-[4rem] text-center border-primary/10 space-y-6 bg-black/40 shadow-2xl relative overflow-hidden">
        <div className="absolute inset-0 bg-primary/5 blur-[120px] opacity-10"></div>
        <Cpu className="mx-auto text-primary relative z-10" size={48} />
        <h3 className="text-4xl font-black uppercase tracking-tighter relative z-10">
          Institutional <span className="text-zinc-600">Trading</span>
        </h3>
        <p className="text-zinc-600 text-[11px] font-black uppercase tracking-[0.5em] max-w-2xl mx-auto relative z-10 opacity-70 leading-relaxed">
          The LoveCoin Network interacts directly with the XRP Ledger's Native
          Decentralized Exchange. Our Trading Terminal provides a refined
          interface for deep on-chain liquidity using the xMagnetic protocol.
        </p>
      </div>
      {swapPhase !== "idle" && typeof document !== "undefined" && createPortal(
        (() => {
          const nat = CHAIN.native;
          const buy = swapDirection === "buy";
          const payCur = buy ? nat : swapAsset;
          const getCur = buy ? swapAsset : nat;
          const pay = parseFloat(swapAmount) || 0;
          const est = parseFloat(calculateEstimate()) || 0;
          const slip = slippagePercent;
          const minRecv = est / (1 + slip / 100);
          const impact = getPriceImpact();
          const feeAmt = pay * (ammFee / 100);
          const execPrice = est > 0 ? (buy ? pay / est : est / pay) : 0; // native per token
          const reward = getLoveRewardEstimate();
          const needsTL = trustlineMissing(swapAsset);
          const nativeBal = walletBalances.XRP ?? 0;
          const payBal = buy ? nativeBal : (walletBalances[swapAsset] ?? 0);
          const insufficient = pay > payBal - (buy ? 0.3 : 0);
          const poolShare = buy ? (ammPoolXrp > 0 ? (pay / ammPoolXrp) * 100 : 0) : (ammPoolToken > 0 ? (pay / ammPoolToken) * 100 : 0);
          const impactLevel = impact >= 15 ? "danger" : impact >= 5 ? "warn" : "ok";
          const stale = Date.now() - quoteAt > 45000;
          const f = (n: number, d = 6) => n.toLocaleString("en-US", { maximumFractionDigits: d });
          const blocked = !poolLive() || est <= 0 || insufficient || (impactLevel === "danger" && !ackImpact);
          const Row = ({ k, v, tone }: { k: string; v: React.ReactNode; tone?: string }) => (
            <div className="flex justify-between gap-4 py-2 border-b border-white/5 last:border-0 text-[12px]">
              <span className="text-zinc-500 font-semibold uppercase tracking-wider text-[10px] pt-0.5">{k}</span>
              <span className={`font-bold text-right ${tone || "text-white"}`}>{v}</span>
            </div>
          );
          return (
            <div className="fixed inset-0 z-[200] flex items-end sm:items-center justify-center p-0 sm:p-4" data-keep-chain>
              <div className="absolute inset-0 bg-black/75 backdrop-blur-sm" onClick={closeReview} />
              <div className="relative w-full sm:max-w-md max-h-[92dvh] overflow-y-auto rounded-t-[2rem] sm:rounded-[2rem] bg-zinc-950 border border-white/10 shadow-2xl p-6 sm:p-7">
                <div className="flex items-center justify-between mb-5">
                  <div>
                    <div className="text-[10px] font-extrabold uppercase tracking-[0.24em] text-primary">{swapPhase === "done" ? "Swap complete" : swapPhase === "error" ? "Swap failed" : swapPhase === "working" ? "Processing" : "Review swap"}</div>
                    <div className="text-xl font-black text-white tracking-tight">{CHAIN.isLuma ? "LUMA" : "XRPL"} AMM · {buy ? `Buy ${swapAsset}` : `Sell ${swapAsset}`}</div>
                  </div>
                  <button onClick={closeReview} disabled={swapPhase === "working"} className="w-9 h-9 rounded-full bg-white/5 text-zinc-300 hover:bg-white/10 disabled:opacity-30 cursor-pointer">✕</button>
                </div>

                {(swapPhase === "review") && (
                  <>
                    <div className="rounded-2xl bg-black/50 border border-white/10 p-4">
                      <div className="text-[10px] font-extrabold uppercase tracking-widest text-zinc-500">You pay</div>
                      <div className="text-3xl font-black text-white num mt-1">{f(pay)} <span className="text-base text-zinc-400">{payCur}</span></div>
                      <div className="flex justify-center my-2 text-zinc-600">↓</div>
                      <div className="text-[10px] font-extrabold uppercase tracking-widest text-zinc-500">You receive (estimate)</div>
                      <div className="text-3xl font-black text-primary num mt-1">{poolLive() && est > 0 ? f(est) : "—"} <span className="text-base text-zinc-400">{getCur}</span></div>
                    </div>

                    {!poolLive() ? (
                      <div className="mt-4 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-300 text-[12px] p-3">{poolMsg}. The quote appears as soon as the pool exists.</div>
                    ) : (
                      <div className="mt-4">
                        <Row k={`Minimum received (${slip}% slippage)`} v={`${f(minRecv)} ${getCur}`} />
                        <Row k="Pool price" v={`1 ${swapAsset} = ${f(ammSpotPrice, 8)} ${nat}`} />
                        <Row k="Your price" v={est > 0 ? `1 ${swapAsset} = ${f(execPrice, 8)} ${nat}` : "—"} />
                        <Row k="Price impact" v={`${impact.toFixed(2)}%`} tone={impactLevel === "danger" ? "text-red-400" : impactLevel === "warn" ? "text-amber-400" : "text-emerald-400"} />
                        <Row k="Share of pool" v={`${poolShare.toFixed(3)}%`} />
                        <Row k={`AMM fee (${ammFee}%)`} v={`${f(feeAmt)} ${payCur}`} />
                        <Row k="Platform fee" v="0 (none)" tone="text-emerald-400" />
                        <Row k="Network fee" v={`~0.00001 ${nat}`} />
                        <Row k="Pool reserves" v={`${f(ammPoolXrp, 2)} ${nat} · ${f(ammPoolToken, 2)} ${swapAsset}`} />
                        {reward > 0 && <Row k="1% LOVE reward" v={`+${f(reward, 4)} LOVE`} tone="text-amber-300" />}
                        {needsTL && <Row k="Trustline" v={`Will be added (0.2 ${nat} reserve)`} tone="text-amber-300" />}
                      </div>
                    )}

                    {insufficient && <div className="mt-3 rounded-xl bg-red-500/10 border border-red-500/30 text-red-300 text-[12px] p-3">Balance too low: you have {f(payBal, 6)} {payCur}{buy ? " (keeping ~0.3 for fees and reserve)" : ""}.</div>}
                    {impactLevel !== "ok" && poolLive() && (
                      <div className={`mt-3 rounded-xl border text-[12px] p-3 ${impactLevel === "danger" ? "bg-red-500/10 border-red-500/30 text-red-300" : "bg-amber-500/10 border-amber-500/30 text-amber-300"}`}>
                        {impactLevel === "danger" ? "Very high price impact — this trade moves the pool price a lot and you may get a poor rate." : "High price impact — consider a smaller amount."}
                        {impactLevel === "danger" && <label className="flex items-center gap-2 mt-2 cursor-pointer"><input type="checkbox" checked={ackImpact} onChange={e => setAckImpact(e.target.checked)} /> I understand, swap anyway</label>}
                      </div>
                    )}
                    <div className="text-[10px] text-zinc-500 mt-3 flex items-center justify-between">
                      <span>{stale ? "Quote may be stale — refresh" : "Live pool quote · refreshes every 15s"}</span>
                      <button onClick={() => { setQuoteAt(Date.now()); loadPoolRef.current?.(true).then(() => setQuoteAt(Date.now())); }} className="text-primary font-bold uppercase tracking-widest cursor-pointer">Refresh</button>
                    </div>
                    <div className="grid grid-cols-2 gap-3 mt-5">
                      <button onClick={closeReview} className="h-12 rounded-2xl bg-white/5 border border-white/10 text-sm font-black uppercase tracking-widest text-zinc-300 cursor-pointer">Cancel</button>
                      <button disabled={blocked} onClick={handleNativeSwap} className="h-12 rounded-2xl bg-primary text-white text-sm font-black uppercase tracking-widest disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer">Confirm swap</button>
                    </div>
                    <div className="text-[10px] text-zinc-600 mt-3 text-center">Fill-or-cancel: if the price moves beyond your slippage, nothing is traded and no resting order is left behind.</div>
                  </>
                )}

                {swapPhase === "working" && (
                  <div className="py-10 text-center">
                    <RefreshCw className="animate-spin text-primary mx-auto mb-4" size={32} />
                    <div className="text-white font-bold">{swapStatus || "Working…"}</div>
                    <div className="text-[11px] text-zinc-500 mt-2">Don’t close this window.</div>
                  </div>
                )}

                {swapPhase === "done" && swapResult && (
                  <div>
                    <div className="w-14 h-14 mx-auto rounded-full bg-emerald-500/15 border border-emerald-500/30 text-emerald-400 flex items-center justify-center text-2xl mb-4">✓</div>
                    <Row k="You paid" v={swapResult.spent} />
                    <Row k="You received" v={swapResult.received} tone="text-emerald-400" />
                    {swapResult.note && <div className="text-[12px] text-amber-300 mt-3">{swapResult.note}</div>}
                    {swapResult.hash && <div className="text-[10px] text-zinc-500 mt-3 mono break-all">tx {swapResult.hash}</div>}
                    <button onClick={() => { setSwapPhase("idle"); setSwapResult(null); setSwapAmount(""); }} className="w-full h-12 mt-5 rounded-2xl bg-primary text-white text-sm font-black uppercase tracking-widest cursor-pointer">Done</button>
                  </div>
                )}

                {swapPhase === "error" && (
                  <div>
                    <div className="w-14 h-14 mx-auto rounded-full bg-red-500/15 border border-red-500/30 text-red-400 flex items-center justify-center text-2xl mb-4">!</div>
                    <div className="text-center text-[13px] text-red-300 leading-relaxed">{swapResult?.error || swapStatus}</div>
                    {swapResult?.hash && <div className="text-[10px] text-zinc-500 mt-3 mono break-all">tx {swapResult.hash}</div>}
                    <div className="grid grid-cols-2 gap-3 mt-5">
                      <button onClick={closeReview} className="h-12 rounded-2xl bg-white/5 border border-white/10 text-sm font-black uppercase tracking-widest text-zinc-300 cursor-pointer">Close</button>
                      <button onClick={openReview} className="h-12 rounded-2xl bg-primary text-white text-sm font-black uppercase tracking-widest cursor-pointer">Try again</button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          );
        })(),
        document.body
      )}
    </div>
  );
};

export default TradeSwap;
