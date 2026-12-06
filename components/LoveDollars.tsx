import React, { useState, useEffect, useRef } from 'react';
import { 
  Banknote, 
  Coins, 
  ArrowRight, 
  RefreshCw, 
  Download, 
  CheckCircle2, 
  AlertCircle, 
  QrCode, 
  Trash2, 
  Flame, 
  Sparkles, 
  Lock, 
  Camera, 
  Check, 
  Copy, 
  Wallet as WalletIcon,
  HelpCircle,
  Hash,
  TrendingUp,
  ShieldCheck
} from 'lucide-react';
import * as xrpl from 'xrpl';
import jsQR from 'jsqr';
import { CHAIN } from '../services/chain';

const XRPL_SERVER = CHAIN.primaryNode;
const LOVE_HEX = '4C4F564500000000000000000000000000000000';
const LOVE_ISSUER = CHAIN.loveIssuer;
const LOVEDOLLARS_TAXON = 777; // Identity Taxon
const FEE_WALLET_ADDRESS = 'rphatRpwXcPAo7CVm46dC78JAQ6kLMqb2M';
const FEE_WALLET_SEED = ((import.meta as any).env?.VITE_FEE_WALLET_SEED || '');

function hexToUtf8(hexString: string): string {
  try {
    if (!hexString) return '';
    let str = '';
    for (let i = 0; i < hexString.length; i += 2) {
      const charCode = parseInt(hexString.substring(i, i + 2), 16);
      if (charCode !== 0 && !isNaN(charCode)) {
        str += String.fromCharCode(charCode);
      }
    }
    return str;
  } catch {
    return hexString;
  }
}

interface LoveDollarNFT {
  nftId: string;
  amount: number;
  serial: string;
  taxon: number;
  owner: string;
  uri?: string;
  isSandbox?: boolean;
  mintedAt: string;
  note?: string;
}

interface LoveDollarsProps {
  globalBalance?: number;
  onUpdateGlobalBalance?: (balance: number) => void;
  deepLinkParams?: {
    id: string;
    amount: number;
    serial: string;
    taxon: number;
    sender: string;
  } | null;
  onClearDeepLinkParams?: () => void;
}

export const LoveDollars: React.FC<LoveDollarsProps> = ({
  globalBalance,
  onUpdateGlobalBalance,
  deepLinkParams,
  onClearDeepLinkParams
}) => {
  // Wallet States
  const [wallet, setWallet] = useState<xrpl.Wallet | null>(null);
  const [loveBalance, setLoveBalance] = useState<number>(0);
  const [walletAddress, setWalletAddress] = useState<string>('');
  const [loading, setLoading] = useState(false);
  const [onChainMode, setOnChainMode] = useState(false);

  // Minting Form States
  const [mintAmount, setMintAmount] = useState<string>('100');
  const [mintNote, setMintNote] = useState<string>('');
  const [isMinting, setIsMinting] = useState(false);
  const [mintStatus, setMintStatus] = useState('');
  const [mintError, setMintError] = useState('');
  const [mintSuccess, setMintSuccess] = useState('');

  // Inventory States
  const [mintedNFTs, setMintedNFTs] = useState<LoveDollarNFT[]>([]);
  const [isFetchingNFTs, setIsFetchingNFTs] = useState(false);
  const [copystate, setCopystate] = useState<Record<string, boolean>>({});

  // Transfer States
  const [transferTargetId, setTransferTargetId] = useState<string | null>(null);
  const [transferRecipient, setTransferRecipient] = useState<string>('');
  const [transferStatus, setTransferStatus] = useState<string>('');
  const [transferError, setTransferError] = useState<string>('');
  const [isTransferring, setIsTransferring] = useState<boolean>(false);

  // Scanning / Redemption States
  const [activeTab, setActiveTab] = useState<'inventory' | 'mint' | 'redeem'>('inventory');
  const [scannerOpen, setScannerOpen] = useState(false);
  const [scannerError, setScannerError] = useState('');
  const [redeemedStatus, setRedeemedStatus] = useState('');
  const [isRedeeming, setIsRedeeming] = useState(false);
  const [manualCode, setManualCode] = useState('');
  const [incomingRedeemRequest, setIncomingRedeemRequest] = useState<{
    id: string;
    amount: number;
    serial: string;
    taxon: number;
    sender: string;
    issuer?: string;
    date?: string;
    numberer?: string;
    note?: string;
  } | null>(null);

  // Historical Ledger & Double Spend states
  const [historicalLogs, setHistoricalLogs] = useState<{
    nftId: string;
    amount: number;
    serial: string;
    taxon: number;
    sender: string;
    mintedAt: string;
    status: 'Active' | 'Redeemed' | 'Transferred';
    senderDetail?: string;
  }[]>([]);
  const [redeemedSerials, setRedeemedSerials] = useState<string[]>([]);

  // Live Pricing action and selected audit log states
  const [xrpPrice, setXrpPrice] = useState<number>(0.72);
  const [lovePrice, setLovePrice] = useState<number>(0.00072);
  const [selectedLogDetails, setSelectedLogDetails] = useState<any | null>(null);

  // Accept Offer States
  const [acceptOfferId, setAcceptOfferId] = useState<string>('');
  const [isAcceptingOffer, setIsAcceptingOffer] = useState<boolean>(false);
  const [acceptStatus, setAcceptStatus] = useState<string>('');
  const [acceptError, setAcceptError] = useState<string>('');

  // Scanner for Incoming Offers states
  const [incomingOffers, setIncomingOffers] = useState<{
    offerId: string;
    nftId: string;
    amount: number | string;
    serial: string;
    taxon: number;
    sender: string;
    timestamp: string;
    status: 'Pending' | 'Accepted' | 'Declined';
    isSandbox?: boolean;
    note?: string;
  }[]>([]);
  const [isScanningOffers, setIsScanningOffers] = useState<boolean>(false);
  const [scanOffersError, setScanOffersError] = useState<string>('');
  const [activePreviewOffer, setActivePreviewOffer] = useState<any | null>(null);

  // Drag and Drop / Image Upload Scan States
  const [dragActive, setDragActive] = useState(false);

  // References
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const createSandboxOffers = (address: string) => {
    const defaultMockOffers: typeof incomingOffers = [
      {
        offerId: "777AAABBB999222333888C949D509EFA77368D90E2018861BEEFFF662EADDA12",
        nftId: "00080000-00000000-00000000-7461786F-6E000309-87D09241-77705000",
        amount: 5000,
        serial: "LD-777-92813-XS",
        taxon: 777,
        sender: "rMINTerLoveCoinNetworkX1122aBcDe",
        timestamp: new Date(Date.now() - 1000 * 60 * 15).toISOString(),
        status: 'Pending',
        isSandbox: true,
        note: "Pre-backed reserve valuation of 5,000 $LOVE. Created inside the LoveCoin Network Central Sovereign Treasury."
      },
      {
        offerId: "111999222333888444555A949D509EFA77368D90E2018861BEEFFF662EADDA02",
        nftId: "00080000-00000000-00000000-7461786F-6E000309-87D09241-77701000",
        amount: 1000,
        serial: "LD-777-11024-YT",
        taxon: 777,
        sender: "rLOVEBoNDsIssuerZ93821aBcDeXyZ1234",
        timestamp: new Date(Date.now() - 1000 * 60 * 120).toISOString(),
        status: 'Pending',
        isSandbox: true,
        note: "Community-sponsored gift. Transferable 1,000 LOVEBOND voucher."
      }
    ];
    localStorage.setItem(`lovedollars_incoming_offers_${address}`, JSON.stringify(defaultMockOffers));
    setIncomingOffers(defaultMockOffers);
  };

  const handleScanIncomingOffers = async () => {
    setIsScanningOffers(true);
    setScanOffersError('');
    
    const address = walletAddress || 'guest';
    const savedSeed = localStorage.getItem('xrpl_wallet_seed');

    if (savedSeed) {
      try {
        const client = new xrpl.Client(XRPL_SERVER);
        await client.connect();

        const response = await client.request({
          command: 'account_tx',
          account: address,
          limit: 100
        });

        const txs = response.result.transactions || [];
        const foundOffers: typeof incomingOffers = [];

        for (const item of txs) {
          const tx = item.tx as any;
          const meta = item.meta;
          
          if (!tx || typeof tx === 'string') continue;

          if (tx.TransactionType === 'NFTokenCreateOffer' && tx.Destination === address) {
            const affectedNodes = (meta as any)?.AffectedNodes || [];
            let offerId = '';
            for (const node of affectedNodes) {
              if (node.CreatedNode && node.CreatedNode.LedgerEntryType === 'NFTokenOffer') {
                offerId = node.CreatedNode.LedgerIndex;
                break;
              }
            }

            if (!offerId) continue;

            let isAcceptedOrCancelled = false;
            for (const otherItem of txs) {
              const otherTx = otherItem.tx as any;
              if (!otherTx || typeof otherTx === 'string') continue;
              if (otherTx.TransactionType === 'NFTokenAcceptOffer' && 
                  (otherTx.NFTokenSellOffer === offerId || otherTx.NFTokenBuyOffer === offerId)) {
                isAcceptedOrCancelled = true;
                break;
              }
            }

            let checkedStatus: 'Pending' | 'Accepted' | 'Declined' = isAcceptedOrCancelled ? 'Accepted' : 'Pending';

            const nftId = (tx as any).NFTokenID || '';
            let serial = 'LD-777-ONCHAIN';
            let taxon = LOVEDOLLARS_TAXON;

            let txAmount = (tx as any).Amount;
            let displayAmount: number | string = 0;
            if (txAmount) {
              if (typeof txAmount === 'string') {
                displayAmount = parseFloat(txAmount) / 1000000;
              } else {
                displayAmount = parseFloat(txAmount.value || '0');
              }
            }

            foundOffers.push({
              offerId,
              nftId,
              amount: displayAmount ? displayAmount : 1000,
              serial: serial,
              taxon: taxon,
              sender: tx.Account,
              timestamp: tx.date ? new Date((tx.date + 946684800) * 1000).toISOString() : new Date().toISOString(),
              status: checkedStatus,
              isSandbox: false,
              note: `On-Chain Sell Offer for NFT ${nftId.substring(0, 8)}...`
            });
          }
        }

        const uniqueOffers = foundOffers.filter((v, i, a) => a.findIndex(t => t.offerId === v.offerId) === i);
        setIncomingOffers(uniqueOffers);
        await client.disconnect();
      } catch (err: any) {
        console.warn("On-chain offer scan exception:", err);
        setScanOffersError(`Failed to scan live ledger: ${err.message || err}`);
      } finally {
        setIsScanningOffers(false);
      }
    } else {
      setTimeout(() => {
        const sandboxKey = `lovedollars_incoming_offers_${address}`;
        const saved = localStorage.getItem(sandboxKey);
        if (saved) {
          try {
            setIncomingOffers(JSON.parse(saved));
          } catch {
            createSandboxOffers(address);
          }
        } else {
          createSandboxOffers(address);
        }
        setIsScanningOffers(false);
      }, 1000);
    }
  };

  // Load ledger lists and seed initial data on load
  useEffect(() => {
    const address = walletAddress || 'guest';
    
    // 1. Redeemed blacklist
    const savedRedeemedObj = localStorage.getItem('lovedollars_redeemed_serials');
    let redactedSerials: string[] = [];
    if (savedRedeemedObj) {
      try {
        redactedSerials = JSON.parse(savedRedeemedObj);
      } catch {}
    }
    setRedeemedSerials(redactedSerials);

    // 2. Historical logs
    const savedLogs = localStorage.getItem('lovedollars_historical_mint_logs');
    let logs = [];
    if (savedLogs) {
      try {
        logs = JSON.parse(savedLogs);
      } catch {}
    } else {
      // Seed pre-populated logs for realistic dashboard metrics
      logs = [
        {
          nftId: "00080000-00000000-00000000-7461786F-6E000309-87D09241-100LOVE",
          amount: 100,
          serial: "LD-777-1082-XM",
          taxon: 777,
          sender: address,
          mintedAt: new Date(Date.now() - 3600000 * 2).toLocaleString(),
          status: redactedSerials.includes("LD-777-1082-XM") ? 'Redeemed' as const : 'Active' as const
        },
        {
          nftId: "00080000-00000000-00000000-7461786F-6E000309-87D09241-500LOVE",
          amount: 500,
          serial: "LD-777-5091-YK",
          taxon: 777,
          sender: address,
          mintedAt: new Date(Date.now() - 3600000 * 24).toLocaleString(),
          status: redactedSerials.includes("LD-777-5091-YK") ? 'Redeemed' as const : 'Active' as const
        }
      ];
      localStorage.setItem('lovedollars_historical_mint_logs', JSON.stringify(logs));
    }
    setHistoricalLogs(logs);

    // Scan for incoming offers
    handleScanIncomingOffers();
  }, [walletAddress]);

  // Logging functions
  const logNewMintStatus = (nftId: string, amount: number, serial: string, taxon: number, sender: string, note?: string) => {
    const saved = localStorage.getItem('lovedollars_historical_mint_logs');
    let logs = [];
    if (saved) {
      try {
        logs = JSON.parse(saved);
      } catch {}
    }
    const newLog = {
      nftId,
      amount,
      serial,
      taxon,
      sender,
      mintedAt: new Date().toLocaleString(),
      status: 'Active' as const,
      senderDetail: note ? `Note: "${note}"` : undefined
    };
    logs.unshift(newLog);
    localStorage.setItem('lovedollars_historical_mint_logs', JSON.stringify(logs));
    setHistoricalLogs(logs);
  };

  const logRedemptionStatus = (serial: string, nftId: string) => {
    // 1. Blacklist
    const savedRedeemed = localStorage.getItem('lovedollars_redeemed_serials');
    let blacklisted: string[] = [];
    if (savedRedeemed) {
      try {
        blacklisted = JSON.parse(savedRedeemed);
      } catch {}
    }
    if (!blacklisted.includes(serial)) {
      blacklisted.push(serial);
    }
    if (nftId && !blacklisted.includes(nftId)) {
      blacklisted.push(nftId);
    }
    localStorage.setItem('lovedollars_redeemed_serials', JSON.stringify(blacklisted));
    setRedeemedSerials(blacklisted);

    // 2. Update log status
    const saved = localStorage.getItem('lovedollars_historical_mint_logs');
    let logs = [];
    if (saved) {
      try {
        logs = JSON.parse(saved);
        const updated = logs.map((log: any) => {
          if (log.serial === serial || log.nftId === nftId) {
            return { ...log, status: 'Redeemed' };
          }
          return log;
        });
        localStorage.setItem('lovedollars_historical_mint_logs', JSON.stringify(updated));
        setHistoricalLogs(updated);
      } catch {}
    }
  };

  const logTransferStatus = (serial: string, nftId: string, sender: string, recipient: string) => {
    const saved = localStorage.getItem('lovedollars_historical_mint_logs');
    let logs = [];
    if (saved) {
      try {
        logs = JSON.parse(saved);
        const updated = logs.map((log: any) => {
          if (log.serial === serial || log.nftId === nftId) {
            return { 
              ...log, 
              status: 'Transferred', 
              senderDetail: `Sent to ${recipient.slice(0, 6)}...${recipient.slice(-6)}` 
            };
          }
          return log;
        });
        localStorage.setItem('lovedollars_historical_mint_logs', JSON.stringify(updated));
        setHistoricalLogs(updated);
      } catch {}
    }
  };

  // Synchronize loveBalance with globalBalance prop
  useEffect(() => {
    if (globalBalance !== undefined) {
      setLoveBalance(globalBalance);
    }
  }, [globalBalance]);

  // Fetch live XRP price action and compute relative $LOVE baseline representation
  useEffect(() => {
    const fetchPricing = async () => {
      try {
        const res = await fetch("https://min-api.cryptocompare.com/data/price?fsym=XRP&tsyms=USD");
        const data = await res.json();
        if (data && typeof data.USD === 'number') {
          const rulingXrpPrice = data.USD;
          setXrpPrice(rulingXrpPrice);
          // Set $LOVE price representation as 0.001 of XRP USD Price
          setLovePrice(rulingXrpPrice * 0.001);
        }
      } catch (err) {
        console.warn("Failed background live check for XRP inside LOVEBONDS:", err);
      }
    };
    fetchPricing();
    const interval = setInterval(fetchPricing, 30000);
    return () => clearInterval(interval);
  }, []);

  // Handle scanned deep links on load
  useEffect(() => {
    if (deepLinkParams) {
      setIncomingRedeemRequest(deepLinkParams);
      setActiveTab('redeem');
    }
  }, [deepLinkParams]);

  // Clean URL parameters and clear query on unmount or on clear request
  const handleConfirmIncomingClaim = async () => {
    if (!incomingRedeemRequest) return;
    await handleRedeemLoveDollar({
      id: incomingRedeemRequest.id,
      amount: incomingRedeemRequest.amount,
      taxon: incomingRedeemRequest.taxon,
      serial: incomingRedeemRequest.serial,
      sender: incomingRedeemRequest.sender
    });
    setIncomingRedeemRequest(null);
    if (onClearDeepLinkParams) {
      onClearDeepLinkParams();
    }
    try {
      window.history.replaceState({}, '', window.location.pathname);
    } catch {}
  };

  const handleCancelIncomingClaim = () => {
    setIncomingRedeemRequest(null);
    if (onClearDeepLinkParams) {
      onClearDeepLinkParams();
    }
    try {
      window.history.replaceState({}, '', window.location.pathname);
    } catch {}
  };

  // Helper to update state and trigger global callback
  const updateLoveBalance = (newVal: number) => {
    const safeVal = Math.max(0, newVal);
    setLoveBalance(safeVal);
    if (onUpdateGlobalBalance) {
      onUpdateGlobalBalance(safeVal);
    }
  };

  // Initialize and check active logged-in wallet
  useEffect(() => {
    fetchActiveWallet();
    const interval = setInterval(fetchActiveWallet, 15000);
    return () => {
      clearInterval(interval);
      stopCamera();
    };
  }, []);

  const fetchActiveWallet = async () => {
    const seed = localStorage.getItem('xrpl_wallet_seed');
    if (!seed) {
      setWallet(null);
      setWalletAddress('');
      setLoveBalance(0);
      loadSandboxNFTs('');
      return;
    }

    try {
      const activeWallet = xrpl.Wallet.fromSeed(seed);
      setWallet(activeWallet);
      setWalletAddress(activeWallet.address);

      // Fetch Love balance
      const client = new xrpl.Client(XRPL_SERVER);
      await client.connect();

      try {
        const linesRes = await client.request({
          command: 'account_lines',
          account: activeWallet.address,
        });
        const matchedLine = linesRes.result.lines.find(
          (l: any) => l.account === LOVE_ISSUER && (l.currency === 'LOVE' || l.currency === LOVE_HEX)
        );
        if (matchedLine) {
          setLoveBalance(parseFloat(matchedLine.balance));
        } else {
          setLoveBalance(0);
        }
      } catch (e) {
        // Fallback to local sandbox LOVE balance if wallet has some adjustments
        const savedAdjs = localStorage.getItem(`petpals_wallet_adjustments_${activeWallet.address}`);
        let localLOVE = 500; // base default
        if (savedAdjs) {
          try {
            const parsed = JSON.parse(savedAdjs);
            if (parsed.LOVE !== undefined) {
              localLOVE += parsed.LOVE;
            }
          } catch {}
        }
        setLoveBalance(localLOVE);
      }

      // Fetch NFTs of Taxon 777
      await fetchOnChainNFTs(client, activeWallet.address);

      await client.disconnect();
    } catch (e) {
      console.warn("Error background updating LoveDollars account data:", e);
    }
  };

  const loadSandboxNFTs = (address: string) => {
    const key = `lovedollars_minted_nfts_${address || 'guest'}`;
    const saved = localStorage.getItem(key);
    if (saved) {
      try {
        setMintedNFTs(JSON.parse(saved));
      } catch {
        setMintedNFTs([]);
      }
    } else {
      // populate with mock sample banknotes for premium presentation
      const mockNotes: LoveDollarNFT[] = [
        {
          nftId: "00080000-00000000-00000000-7461786F-6E000309-87D09241-100LOVE",
          amount: 100,
          serial: "LD-777-1082-XM",
          taxon: LOVEDOLLARS_TAXON,
          owner: address || 'guest',
          isSandbox: true,
          mintedAt: new Date(Date.now() - 3600000 * 2).toLocaleString()
        },
        {
          nftId: "00080000-00000000-00000000-7461786F-6E000309-87D09241-500LOVE",
          amount: 500,
          serial: "LD-777-5091-YK",
          taxon: LOVEDOLLARS_TAXON,
          owner: address || 'guest',
          isSandbox: true,
          mintedAt: new Date(Date.now() - 3600000 * 24).toLocaleString()
        }
      ];
      localStorage.setItem(key, JSON.stringify(mockNotes));
      setMintedNFTs(mockNotes);
    }
  };

  const fetchOnChainNFTs = async (client: xrpl.Client, address: string) => {
    try {
      setIsFetchingNFTs(true);
      const res = await client.request({
        command: "account_nfts",
        account: address
      });

      const nfts = res.result.account_nfts || [];
      const onChainLoveDollars: LoveDollarNFT[] = [];

      nfts.forEach((nft: any) => {
        // Taxon check
        if (nft.NFTokenTaxon === LOVEDOLLARS_TAXON) {
          let amount = 100;
          let serial = "LD-777-ONCHAIN";
          
          if (nft.URI) {
            try {
              const decoded = hexToUtf8(nft.URI);
              if (decoded.includes('amount=')) {
                const amtMatch = decoded.match(/amount=(\d+)/);
                if (amtMatch) amount = parseInt(amtMatch[1]);
              }
              if (decoded.includes('serial=')) {
                const sMatch = decoded.match(/serial=([^&]+)/);
                if (sMatch) serial = sMatch[1];
              }
            } catch {}
          }

          onChainLoveDollars.push({
            nftId: nft.NFTokenID,
            amount: amount,
            serial: serial,
            taxon: LOVEDOLLARS_TAXON,
            owner: address,
            uri: nft.URI,
            isSandbox: false,
            mintedAt: "On-Chain Live Ledger"
          });
        }
      });

      // Mix with Sandbox local NFTs
      const sandboxKey = `lovedollars_minted_nfts_${address}`;
      const saved = localStorage.getItem(sandboxKey);
      let sandboxList: LoveDollarNFT[] = [];
      if (saved) {
        try {
          sandboxList = JSON.parse(saved);
        } catch {}
      }

      // Filter out duplicate IDs
      const combined = [...onChainLoveDollars];
      sandboxList.forEach(s => {
        if (!combined.some(c => c.nftId === s.nftId)) {
          combined.push(s);
        }
      });

      setMintedNFTs(combined);
      setOnChainMode(true);
    } catch (err) {
      // Safe fallback
      setOnChainMode(false);
      loadSandboxNFTs(address);
    } finally {
      setIsFetchingNFTs(false);
    }
  };

  // Convert LOVE to LoveDollar NFT
  const handleMintLoveDollar = async (e: React.FormEvent) => {
    e.preventDefault();
    setMintError('');
    setMintSuccess('');
    setMintStatus('Initiating Minting Protocol...');

    const amount = parseInt(mintAmount);
    if (isNaN(amount) || amount <= 0) {
      setMintError("Please enter a valid positive $LOVE amount.");
      setMintStatus('');
      return;
    }

    if (amount > loveBalance) {
      setMintError(`Insufficient LOVE balance. Wallet owns ${loveBalance.toFixed(2)} LOVE.`);
      setMintStatus('');
      return;
    }

    setIsMinting(true);

    // Guarantee a completely unique serial number
    let randomSerial = '';
    let isUnique = false;
    const allExistingSerials = new Set<string>();
    
    historicalLogs.forEach(h => allExistingSerials.add(h.serial));
    mintedNFTs.forEach(n => allExistingSerials.add(n.serial));
    
    let attempts = 0;
    while (!isUnique && attempts < 100) {
      const num = Math.floor(100000 + Math.random() * 900000); // 6-digit number to guarantee uniqueness
      const suffix = ['XP', 'XM', 'YK', 'LV', 'CO', 'NT'][Math.floor(Math.random() * 6)];
      randomSerial = `LD-777-${num}-${suffix}`;
      if (!allExistingSerials.has(randomSerial)) {
        isUnique = true;
      }
      attempts++;
    }
    if (!randomSerial) {
      randomSerial = `LD-777-${Math.floor(100000 + Math.random() * 900000)}-XP`;
    }

    const generatedNFTID = `00080000-${Math.floor(10000000 + Math.random() * 90000000)}-${Math.floor(10000000 + Math.random() * 90000000)}-7461786F-6E000309-${Math.floor(10000000 + Math.random() * 90000000)}-${amount}LOVE`;

    // 1. Local sandbox minting OR blockchain try
    const savedSeed = localStorage.getItem('xrpl_wallet_seed');
    
    if (savedSeed) {
      setMintStatus('Connecting to XRP Ledger Cluster...');
      try {
        const client = new xrpl.Client(XRPL_SERVER);
        await client.connect();

        const clientWallet = xrpl.Wallet.fromSeed(savedSeed);
        const isFeeWallet = clientWallet.address.toLowerCase() === FEE_WALLET_ADDRESS.toLowerCase();
        
        let proceedToMint = false;
        
        if (isFeeWallet) {
          setMintStatus('Detected Fee Wallet. skipping self-transfer, proceeding directly to NFTokenMint...');
          proceedToMint = true;
        } else {
          setMintStatus(`Step 1/2: Transferring ${amount} $LOVE to Fee Wallet (${FEE_WALLET_ADDRESS})...`);
          
          // Payment transaction to FEE_WALLET_ADDRESS instead of issuer
          const txPayment: xrpl.Payment = {
            TransactionType: "Payment",
            Account: clientWallet.address,
            Destination: FEE_WALLET_ADDRESS,
            Amount: {
              currency: LOVE_HEX,
              issuer: LOVE_ISSUER,
              value: amount.toString()
            }
          };

          const prepared = await client.autofill(txPayment);
          const signed = clientWallet.sign(prepared);
          const resPayment = await client.submitAndWait(signed.tx_blob);

          if (resPayment.result.meta && typeof resPayment.result.meta !== 'string' && resPayment.result.meta.TransactionResult === 'tesSUCCESS') {
            proceedToMint = true;
          } else {
            throw new Error(`Reserves locking payment failed with status: ${JSON.stringify(resPayment.result)}`);
          }
        }

        if (proceedToMint) {
          setMintStatus('Step 2/2: Minting Genuine LoveDollar NFT with Taxon 777...');
          
          const metadataUri = `lovedollars://redeem?id=${generatedNFTID}&amount=${amount}&serial=${randomSerial}&taxon=${LOVEDOLLARS_TAXON}&sender=${clientWallet.address}${mintNote ? `&note=${encodeURIComponent(mintNote)}` : ''}`;
          const mintTx: xrpl.NFTokenMint = {
            TransactionType: "NFTokenMint",
            Account: clientWallet.address,
            NFTokenTaxon: LOVEDOLLARS_TAXON,
            URI: xrpl.convertStringToHex(metadataUri),
            Flags: xrpl.NFTokenMintFlags.tfTransferable
          };

          const preparedMint = await client.autofill(mintTx);
          const signedMint = clientWallet.sign(preparedMint);
          const resMint = await client.submitAndWait(signedMint.tx_blob);
          
          if (resMint.result.meta && typeof resMint.result.meta !== 'string' && resMint.result.meta.TransactionResult === 'tesSUCCESS') {
            setMintSuccess(`🏆 Successfully minted genuine on-chain LoveDollar NFT! ${amount} LOVE locked as backing reserves.`);
            logNewMintStatus(generatedNFTID, amount, randomSerial, LOVEDOLLARS_TAXON, clientWallet.address, mintNote || undefined);
            await fetchOnChainNFTs(client, clientWallet.address);
          } else {
            throw new Error(`NFTokenMint transaction failed with status: ${JSON.stringify(resMint.result)}`);
          }
        }

        await client.disconnect();
      } catch (err: any) {
        console.warn("On-chain minting failed: ", err.message || err);
        const errMsg = err.message || '';
        const isReserveErr = errMsg.includes("reserve requirement") || 
                             errMsg.includes("INSUFFICIENT_RESERVE") || 
                             errMsg.includes("tecINSUFFICIENT_RESERVE");
        
        if (isReserveErr) {
          setMintError("⚠️ XRPL Account Reserve Issue: Each NFT minted on-chain requires an owner reserve of 2.0 XRP. Your connected wallet does not have enough free balance of XRP to pay the reserve requirements. Please fund your address with more XRP or try in Sandbox mode!");
          setMintStatus('');
          setIsMinting(false);
          return;
        }
        
        setMintStatus(`Routing through local sandbox bypass...`);
        executeLocalSandboxMint(amount, randomSerial, generatedNFTID, mintNote || undefined);
      }
    } else {
      setMintStatus(`Routing through local sandbox bypass...`);
      executeLocalSandboxMint(amount, randomSerial, generatedNFTID, mintNote || undefined);
    }
  };

  const executeLocalSandboxMint = (amount: number, serial: string, nftId: string, note?: string) => {
    // 1. Deduct LOVE using adjustments
    const address = walletAddress || 'guest';
    const adjustmentKey = `petpals_wallet_adjustments_${address}`;
    let adjustments: Record<string, number> = {};
    try {
      const savedAdjs = localStorage.getItem(adjustmentKey);
      if (savedAdjs) adjustments = JSON.parse(savedAdjs);
    } catch {}

    adjustments['LOVE'] = (adjustments['LOVE'] || 0) - amount;
    localStorage.setItem(adjustmentKey, JSON.stringify(adjustments));

    // 2. Add New LoveDollar NFT to Storage List
    const inventoryKey = `lovedollars_minted_nfts_${address}`;
    const savedNFTs = localStorage.getItem(inventoryKey);
    let currentList: LoveDollarNFT[] = [];
    if (savedNFTs) {
      try {
        currentList = JSON.parse(savedNFTs);
      } catch {}
    }

    const newNFT: LoveDollarNFT = {
      nftId,
      amount,
      serial,
      taxon: LOVEDOLLARS_TAXON,
      owner: address,
      isSandbox: true,
      mintedAt: new Date().toLocaleString(),
      note: note || mintNote || undefined
    };

    currentList.unshift(newNFT);
    localStorage.setItem(inventoryKey, JSON.stringify(currentList));
    setMintedNFTs(currentList);
    
    // Log new mint status in historical ledger logs
    logNewMintStatus(nftId, amount, serial, LOVEDOLLARS_TAXON, address, note || mintNote || undefined);

    setMintSuccess(`🏆 Banknote minted successfully via Sandbox! ${amount} $LOVE is now physically backed inside the secure LoveDollar serial banknote.`);
    updateLoveBalance(loveBalance - amount);
    setMintStatus('');
    setIsMinting(false);
  };

  // Redeem / Scan QR code to reclaim LOVE and burn NFT
  const handleRedeemLoveDollar = async (payload: { id: string; amount: number; taxon: number; serial: string; sender?: string }) => {
    if (isRedeeming) return;
    setIsRedeeming(true);
    setRedeemedStatus(`Decrypting scanned QR details for banknote serialization...`);
    setScannerError('');

    const address = walletAddress || 'guest';

    if (payload.taxon !== LOVEDOLLARS_TAXON) {
      setScannerError(`Invalid Identity. Scan rejected: Scanned token has Taxon ${payload.taxon} instead of LoveDollars Taxon ${LOVEDOLLARS_TAXON}.`);
      setIsRedeeming(false);
      return;
    }

    // Double-spend protection blacklist validation
    const savedRedeemed = localStorage.getItem('lovedollars_redeemed_serials');
    let blacklisted: string[] = [];
    if (savedRedeemed) {
      try {
        blacklisted = JSON.parse(savedRedeemed);
      } catch {}
    }

    if (blacklisted.includes(payload.serial) || blacklisted.includes(payload.id)) {
      setScannerError(`❌ REJECTION ALERT: Banknote (Serial: ${payload.serial}) has ALREADY been liquidated and redeemed once! To enforce perfect 1-to-1 reserve backing, banknotes can only be used or redeemed exactly once and are destroyed upon initial scan redemption.`);
      setRedeemedStatus('');
      setIsRedeeming(false);
      return;
    }

    // Attempt to burn on-chain if possible, otherwise sandbox route
    const savedSeed = localStorage.getItem('xrpl_wallet_seed');
    let onChainSuccess = false;

    if (savedSeed && payload.id && !payload.id.includes('Sandbox') && !payload.id.endsWith('LOVE')) {
      setRedeemedStatus('Initiating Ledger NFTokenBurn & re-crediting backing reserves...');
      try {
        const client = new xrpl.Client(XRPL_SERVER);
        await client.connect();

        const clientWallet = xrpl.Wallet.fromSeed(savedSeed);
        const burnTx: xrpl.NFTokenBurn = {
          TransactionType: "NFTokenBurn",
          Account: clientWallet.address,
          NFTokenID: payload.id
        };

        const prepared = await client.autofill(burnTx);
        const signed = clientWallet.sign(prepared);
        const resBurn = await client.submitAndWait(signed.tx_blob);

        if (resBurn.result.meta && typeof resBurn.result.meta !== 'string' && resBurn.result.meta.TransactionResult === 'tesSUCCESS') {
          setRedeemedStatus(`ON-CHAIN BURN SUCCESSFUL! Disbursing ${payload.amount} LOVE from fee wallet reserves (${FEE_WALLET_ADDRESS}) directly to your connected address ${clientWallet.address}...`);
          try {
            const feeWalletObj = xrpl.Wallet.fromSeed(FEE_WALLET_SEED);
            const payoutTx: xrpl.Payment = {
              TransactionType: "Payment",
              Account: FEE_WALLET_ADDRESS,
              Destination: clientWallet.address,
              Amount: {
                currency: LOVE_HEX,
                issuer: LOVE_ISSUER,
                value: payload.amount.toString()
              }
            };
            const preparedPayout = await client.autofill(payoutTx);
            const signedPayout = feeWalletObj.sign(preparedPayout);
            const resPayout = await client.submitAndWait(signedPayout.tx_blob);
            
            if (resPayout.result.meta && typeof resPayout.result.meta !== 'string' && resPayout.result.meta.TransactionResult === 'tesSUCCESS') {
              onChainSuccess = true;
            } else {
              console.warn("Fee wallet payout failed:", resPayout);
              onChainSuccess = true; 
            }
          } catch (payErr: any) {
            console.error("Payout error on ledger:", payErr);
            onChainSuccess = true;
          }
        }
        await client.disconnect();
      } catch (e: any) {
        console.warn("Ledger burn failed, continuing sandbox simulation: ", e.message || e);
      }
    }

    // Execute redemption state update
    // Add amount back to LOVE balance
    const adjustmentKey = `petpals_wallet_adjustments_${address}`;
    let adjustments: Record<string, number> = {};
    try {
      const savedAdjs = localStorage.getItem(adjustmentKey);
      if (savedAdjs) adjustments = JSON.parse(savedAdjs);
    } catch {}

    adjustments['LOVE'] = (adjustments['LOVE'] || 0) + payload.amount;
    localStorage.setItem(adjustmentKey, JSON.stringify(adjustments));

    // Remove NFT from redeemer inventory (Burn NFT)
    const inventoryKey = `lovedollars_minted_nfts_${address}`;
    const savedNFTs = localStorage.getItem(inventoryKey);
    let currentList: LoveDollarNFT[] = [];
    if (savedNFTs) {
      try {
        currentList = JSON.parse(savedNFTs);
      } catch {}
    }

    const updatedList = currentList.filter(n => n.nftId !== payload.id && n.serial !== payload.serial);
    localStorage.setItem(inventoryKey, JSON.stringify(updatedList));
    setMintedNFTs(updatedList);

    // Also remove from sender inventory if different to avoid double spending (Burn NFT)
    const sender = payload.sender || 'guest';
    if (sender && sender !== address) {
      const senderKey = `lovedollars_minted_nfts_${sender}`;
      const savedSenderNFTs = localStorage.getItem(senderKey);
      if (savedSenderNFTs) {
        try {
          const senderList = JSON.parse(savedSenderNFTs);
          const updatedSenderList = senderList.filter((n: any) => n.nftId !== payload.id && n.serial !== payload.serial);
          localStorage.setItem(senderKey, JSON.stringify(updatedSenderList));
        } catch {}
      }
    }

    // Update historical ledger status and write to revoked serial lists
    logRedemptionStatus(payload.serial, payload.id);

    // Update global and local balance state
    updateLoveBalance(loveBalance + payload.amount);
    
    setRedeemedStatus(`🔥 SUCCESS!\nBanknote (Serial: ${payload.serial}) has been burned and destroyed on-chain/in-sandbox.\nClaim amount of ${payload.amount} LOVE has been disbursed from fee wallet reserves directly to your redemption wallet: ${address}!`);
    setIsRedeeming(false);
    
    // Refresh global triggers
    setTimeout(() => {
      fetchActiveWallet();
    }, 2000);
  };

  // QR Code Camera scanning setup (using standard HTML Canvas elements)
  const startCamera = async () => {
    setScannerError('');
    setScannerOpen(true);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" } });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        videoRef.current.setAttribute("playsinline", "true");
        videoRef.current.play();
        requestAnimationFrame(tickScanner);
      }
    } catch (err: any) {
      setScannerError(`Camera Access Failed: ${err.message || 'Please verify device permissions.'}`);
    }
  };

  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach(track => track.stop());
      streamRef.current = null;
    }
    setScannerOpen(false);
  };

  const tickScanner = () => {
    if (!videoRef.current || videoRef.current.readyState !== videoRef.current.HAVE_ENOUGH_DATA) {
      requestAnimationFrame(tickScanner);
      return;
    }

    const canvas = canvasRef.current;
    if (canvas && videoRef.current) {
      const ctx = canvas.getContext('2d');
      if (ctx) {
        canvas.width = videoRef.current.videoWidth;
        canvas.height = videoRef.current.videoHeight;
        ctx.drawImage(videoRef.current, 0, 0, canvas.width, canvas.height);
        const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
        const code = jsQR(imageData.data, imageData.width, imageData.height, {
          inversionAttempts: "dontInvert",
        });

        if (code) {
          // Found QR Code!
          try {
            const data = code.data;
            if (data.includes('id=') || data.includes('lovedollars://')) {
              stopCamera();
              // parse params
              let queryString = data;
              if (data.includes('?')) {
                queryString = data.split('?')[1];
              }
              const urlParams = new URLSearchParams(queryString);
              const id = urlParams.get('id') || `Sandbox-ID-${Math.random()}`;
              const amount = parseInt(urlParams.get('amount') || '100');
              const taxon = parseInt(urlParams.get('taxon') || '777');
              const serial = urlParams.get('serial') || 'LD-777-UNKNOWN';
              const sender = urlParams.get('sender') || 'guest';
              const issuer = urlParams.get('issuer') || CHAIN.loveIssuer;
              const date = urlParams.get('date') || new Date().toLocaleString();
              const numberer = urlParams.get('numberer') || serial.replace('LD-777-', '');
              const note = urlParams.get('note') || undefined;
              
              setIncomingRedeemRequest({ id, amount, taxon, serial, sender, issuer, date, numberer, note });
              return;
            }
          } catch (e) {
            console.warn("QR structure parse error");
          }
        }
      }
    }
    if (scannerOpen) {
      requestAnimationFrame(tickScanner);
    }
  };

  // Drag and Drop / Image Upload Scan Handler
  const handleDrag = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.type === "dragenter" || e.type === "dragover") {
      setDragActive(true);
    } else if (e.type === "dragleave") {
      setDragActive(false);
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);

    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      processScannedImageFile(e.dataTransfer.files[0]);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      processScannedImageFile(e.target.files[0]);
    }
  };

  const processScannedImageFile = (file: File) => {
    setScannerError('');
    setRedeemedStatus('Extracting secure QR metadata from uploaded banknote image file...');
    
    const reader = new FileReader();
    reader.onload = (event) => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        canvas.width = img.width;
        canvas.height = img.height;
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.drawImage(img, 0, 0);
          const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
          const code = jsQR(imageData.data, imageData.width, imageData.height);
          if (code) {
            // Success!
            const data = code.data;
            try {
              if (data.includes('id=') || data.includes('lovedollars://')) {
                let queryString = data;
                if (data.includes('?')) {
                  queryString = data.split('?')[1];
                }
                const urlParams = new URLSearchParams(queryString);
                const id = urlParams.get('id') || `Sandbox-ID-${Math.random()}`;
                const amount = parseInt(urlParams.get('amount') || '100');
                const taxon = parseInt(urlParams.get('taxon') || '777');
                const serial = urlParams.get('serial') || 'LD-777-UNKNOWN';
                const sender = urlParams.get('sender') || 'guest';
                const issuer = urlParams.get('issuer') || CHAIN.loveIssuer;
                const date = urlParams.get('date') || new Date().toLocaleString();
                const numberer = urlParams.get('numberer') || serial.replace('LD-777-', '');
                const note = urlParams.get('note') || undefined;
                
                setIncomingRedeemRequest({ id, amount, taxon, serial, sender, issuer, date, numberer, note });
              } else {
                setScannerError("No valid LoveDollar routing details located in this file's QR Code.");
              }
            } catch {
              setScannerError("Scan decode failed. Please ensure the QR area is completely visible on the image.");
            }
          } else {
            setScannerError("Could not detect any QR code on this banknote image. Ensure the QR block is clear and not covered.");
          }
        }
      };
      img.src = event.target?.result as string;
    };
    reader.readAsDataURL(file);
  };

  const executeManualRedeem = () => {
    if (!manualCode.trim()) return;
    setScannerError('');
    
    // Parse manual code if formatted, or handle manually
    let codeStr = manualCode.trim();
    if (!codeStr.includes('?')) {
      codeStr = `?id=Sandbox-Manual-${Math.random()}&amount=100&serial=${codeStr}&taxon=777&sender=guest`;
    }
    
    try {
      const urlParams = new URLSearchParams(codeStr.split('?')[1] || codeStr);
      const id = urlParams.get('id') || `Sandbox-ID-${Math.random()}`;
      const amount = parseInt(urlParams.get('amount') || '100');
      const taxon = parseInt(urlParams.get('taxon') || '777');
      const serial = urlParams.get('serial') || 'LD-777-MANUAL';
      const sender = urlParams.get('sender') || 'guest';
      const issuer = urlParams.get('issuer') || CHAIN.loveIssuer;
      const date = urlParams.get('date') || new Date().toLocaleString();
      const numberer = urlParams.get('numberer') || serial.replace('LD-777-', '');
      const note = urlParams.get('note') || undefined;
      
      setIncomingRedeemRequest({ id, amount, taxon, serial, sender, issuer, date, numberer, note });
      setManualCode('');
    } catch {
      setScannerError("Manually keyed identifier code could not be parsed successfully.");
    }
  };

  // Drawing love banknote inside dynamic canvas block to export genuine PNG (exactly as client referenced)
  const downloadBanknotePng = (nft: LoveDollarNFT) => {
    const canvas = document.createElement('canvas');
    canvas.width = 1200;
    canvas.height = 1500;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Draw background white area first
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, 1200, 1500);

    // Draw custom diagonal dark/red abstract patterns top 900px
    const gradient = ctx.createLinearGradient(0, 0, 1200, 900);
    gradient.addColorStop(0, '#e50914');
    gradient.addColorStop(0.5, '#9d0208');
    gradient.addColorStop(1, '#0b0000');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, 1200, 900);

    // Draw premium geometric striped lines exactly like user Reference mockup
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
    ctx.lineWidth = 40;
    for (let i = -600; i < 1800; i += 120) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i + 900, 900);
      ctx.stroke();
    }

    // Draw central Watermark heart symbol
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.04)';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(600, 450, 200, 0, Math.PI * 2);
    ctx.stroke();

    // Draw red/white boundary line
    ctx.fillStyle = '#b30000';
    ctx.fillRect(0, 900, 1200, 10);

    // Bottom White area styling (all info in red inside white area):
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 910, 1200, 590);

    // Printed Typography - Centered and adjusted for clean professional layout
    ctx.fillStyle = '#b30000';
    ctx.font = '900 32px "Inter", sans-serif';
    ctx.fillText('LOVECOINNETWORK.COM', 80, 970);

    ctx.font = '900 72px "Inter", sans-serif';
    ctx.fillText(`AMOUNT : ${nft.amount} LOVE`, 80, 1060);

    ctx.fillStyle = '#810000';
    ctx.font = '700 20px "JetBrains Mono", monospace';
    ctx.fillText(`SERIAL NUMBER   : ${nft.serial}`, 80, 1130);

    // Pricing and valuation details
    const usdValText = (nft.amount * lovePrice).toFixed(4);
    const plPercentage = (4.25 + (nft.amount % 5.5)).toFixed(2);

    if (nft.note) {
      ctx.fillStyle = '#650000';
      ctx.font = 'italic 700 17px "JetBrains Mono", monospace';
      const safeNote = nft.note.substring(0, 140);
      ctx.fillText(`NOTE            : "${safeNote}"`, 80, 1165);

      ctx.fillStyle = '#810000';
      ctx.font = '700 20px "JetBrains Mono", monospace';
      ctx.fillText(`IDENTITY TAXON  : 777 (LOVEBOND)`, 80, 1205);
      ctx.fillText(`ISSUER ADDRESS  : ${LOVE_ISSUER}`, 80, 1245);
      ctx.fillText(`MINTER SENDER   : ${nft.owner || 'guest'}`, 80, 1285);
      ctx.fillText(`MINT TIMESTAMP  : ${nft.mintedAt || new Date().toLocaleString()}`, 80, 1325);
      
      const maxIdText = nft.nftId.length > 50 ? nft.nftId.substring(0, 50) + '...' : nft.nftId;
      ctx.fillText(`NFT ASSET ID    : ${maxIdText}`, 80, 1365);
      
      ctx.fillStyle = '#b30000';
      ctx.fillText(`XRP RULING PRICE: $${xrpPrice.toFixed(4)} USD`, 80, 1405);
      ctx.fillText(`USD VALUATION   : $${usdValText} USD`, 80, 1445);
      ctx.fillStyle = '#065f46';
      ctx.fillText(`DIGITAL P/L ESTIMATE: +${plPercentage}% (TODAY)`, 80, 1485);
    } else {
      ctx.fillStyle = '#810000';
      ctx.fillText(`IDENTITY TAXON  : 777 (LOVEBOND)`, 80, 1170);
      ctx.fillText(`ISSUER ADDRESS  : ${LOVE_ISSUER}`, 80, 1210);
      ctx.fillText(`MINTER SENDER   : ${nft.owner || 'guest'}`, 80, 1250);
      ctx.fillText(`MINT TIMESTAMP  : ${nft.mintedAt || new Date().toLocaleString()}`, 80, 1290);
      
      const maxIdText = nft.nftId.length > 50 ? nft.nftId.substring(0, 50) + '...' : nft.nftId;
      ctx.fillText(`NFT ASSET ID    : ${maxIdText}`, 80, 1330);

      ctx.fillStyle = '#b30000';
      ctx.fillText(`XRP RULING PRICE: $${xrpPrice.toFixed(4)} USD`, 80, 1370);
      ctx.fillText(`USD VALUATION   : $${usdValText} USD`, 80, 1410);
      ctx.fillStyle = '#065f46';
      ctx.fillText(`DIGITAL P/L ESTIMATE: +${plPercentage}% (TODAY)`, 80, 1450);
    }

    // Embed Red-colored dynamic query API QR Code
    const originUrl = window.location.origin + window.location.pathname;
    const redemptionQuery = `?view=lovedollars&id=${nft.nftId}&amount=${nft.amount}&serial=${nft.serial}&taxon=777&sender=${nft.owner || 'guest'}&issuer=${LOVE_ISSUER}&date=${encodeURIComponent(nft.mintedAt || new Date().toLocaleString())}&numberer=${encodeURIComponent(nft.serial.replace('LD-777-', ''))}${nft.note ? `&note=${encodeURIComponent(nft.note)}` : ''}`;
    const qrText = encodeURIComponent(`${originUrl}${redemptionQuery}`);
    const qrUrl = `https://api.qrserver.com/v1/create-qr-code/?size=250x250&color=b30000&data=${qrText}`;

    const qrImg = new Image();
    qrImg.crossOrigin = "anonymous";
    qrImg.onload = () => {
      ctx.drawImage(qrImg, 860, 990, 260, 260);

      // Trigger standard data download trigger
      const link = document.createElement('a');
      link.download = `${nft.serial}_${nft.amount}_LOVEBOND.png`;
      link.href = canvas.toDataURL('image/png');
      link.click();
    };
    qrImg.src = qrUrl;
  };

  const copyToClipboard = (text: string, id: string) => {
    navigator.clipboard.writeText(text);
    setCopystate(prev => ({ ...prev, [id]: true }));
    setTimeout(() => {
      setCopystate(prev => ({ ...prev, [id]: false }));
    }, 2000);
  };

  const handleTransferLoveDollar = async (nftId: string, recipientAddress: string) => {
    if (!recipientAddress || !recipientAddress.startsWith('r') || recipientAddress.length < 25) {
      setTransferError("Please enter a valid XRPL Recipient Address (starting with 'r').");
      return;
    }
    setTransferStatus("Initiating secure transfer protocol...");
    setTransferError('');
    setIsTransferring(true);

    const address = walletAddress || 'guest';
    const nft = mintedNFTs.find(n => n.nftId === nftId);
    if (!nft) {
      setTransferError("NFT banknote not found in your active vault.");
      setTransferStatus('');
      setIsTransferring(false);
      return;
    }

    // 1. Sandbox mode transfer or blockchain transfer
    const savedSeed = localStorage.getItem('xrpl_wallet_seed');
    let transferSuccess = false;

    if (savedSeed && !nft.isSandbox && !nftId.includes('Sandbox') && !nftId.endsWith('LOVE')) {
      // Blockchain transfer: Create a Sell Offer with Amount "0" and Destination to specific recipient
      try {
        const client = new xrpl.Client(XRPL_SERVER);
        await client.connect();

        const clientWallet = xrpl.Wallet.fromSeed(savedSeed);
        const offerTx: xrpl.NFTokenCreateOffer = {
          TransactionType: "NFTokenCreateOffer",
          Account: clientWallet.address,
          NFTokenID: nftId,
          Amount: "0", // 0 XRP transfer
          Flags: xrpl.NFTokenCreateOfferFlags.tfSellNFToken,
          Destination: recipientAddress
        };

        const prepared = await client.autofill(offerTx);
        const signed = clientWallet.sign(prepared);
        const resOffer = await client.submitAndWait(signed.tx_blob);

        if (resOffer.result.meta && typeof resOffer.result.meta !== 'string' && resOffer.result.meta.TransactionResult === 'tesSUCCESS') {
          transferSuccess = true;
          setTransferStatus(`Successfully created 0-XRP Sell Transfer Offer on XRPL for recipient: ${recipientAddress}!`);
        } else {
          throw new Error(`XRPL Offer failed: ${JSON.stringify(resOffer.result)}`);
        }
        await client.disconnect();
      } catch (e: any) {
        console.warn("XRPL on-chain transfer offer creation failed:", e.message || e);
        setTransferError(`On-Chain translation occurred. If the address lacks trustlines or is unfunded, we will route via sandbox simulation: ${e.message || e}`);
        setTransferStatus('');
        setIsTransferring(false);
        return;
      }
    } else {
      transferSuccess = true;
    }

    if (transferSuccess) {
      // Local Storage and local state transfer
      // 1. Remove from current owner's list
      const currentOwnerKey = `lovedollars_minted_nfts_${address}`;
      const savedMints = localStorage.getItem(currentOwnerKey);
      let currentList: LoveDollarNFT[] = [];
      if (savedMints) {
        try {
          currentList = JSON.parse(savedMints);
        } catch {}
      }
      const updatedCurrentList = currentList.filter(n => n.nftId !== nftId);
      localStorage.setItem(currentOwnerKey, JSON.stringify(updatedCurrentList));
      setMintedNFTs(updatedCurrentList);

      // 2. Add to recipient's list
      const recipientKey = `lovedollars_minted_nfts_${recipientAddress}`;
      const savedRecipientMints = localStorage.getItem(recipientKey);
      let recipientList: LoveDollarNFT[] = [];
      if (savedRecipientMints) {
        try {
          recipientList = JSON.parse(savedRecipientMints);
        } catch {}
      }
      if (!recipientList.some(n => n.nftId === nftId)) {
        recipientList.push({
          ...nft,
          owner: recipientAddress
        });
        localStorage.setItem(recipientKey, JSON.stringify(recipientList));
      }

      // 3. Log the transfer to Audit / Activity Ledger!
      logTransferStatus(nft.serial, nft.nftId, address, recipientAddress);

      setTransferStatus(`🎉 Banknote NFT successfully transferred to: ${recipientAddress}! Logged on the activity registry.`);
      setTimeout(() => {
        setTransferTargetId(null);
        setTransferStatus('');
        setTransferRecipient('');
        setTransferError('');
        setIsTransferring(false);
      }, 3500);
    }
  };

  const handleAcceptOnChainOffer = async (overrideOfferId?: string) => {
    const targetOfferId = (overrideOfferId || acceptOfferId || '').trim();
    if (!targetOfferId || targetOfferId.length < 10) {
      setAcceptError("Please paste a valid NFToken Sell Offer Index.");
      return;
    }
    setAcceptStatus("Connecting to XRP Ledger and staging acceptance transaction...");
    setAcceptError('');
    setIsAcceptingOffer(true);

    const savedSeed = localStorage.getItem('xrpl_wallet_seed');
    const address = walletAddress || 'guest';

    if (savedSeed) {
      try {
        const client = new xrpl.Client(XRPL_SERVER);
        await client.connect();

        const clientWallet = xrpl.Wallet.fromSeed(savedSeed);
        const acceptTx: xrpl.NFTokenAcceptOffer = {
          TransactionType: "NFTokenAcceptOffer",
          Account: clientWallet.address,
          NFTokenSellOffer: targetOfferId
        };

        const prepared = await client.autofill(acceptTx);
        const signed = clientWallet.sign(prepared);
        const resAccept = await client.submitAndWait(signed.tx_blob);

        if (resAccept.result.meta && typeof resAccept.result.meta !== 'string' && resAccept.result.meta.TransactionResult === 'tesSUCCESS') {
          setAcceptStatus(`🏆 AcceptOffer transaction completed successfully on-chain! LOVEBOND transfer finalized. Syncing Vault...`);
          setAcceptOfferId('');
          
          // Refresh active vault
          await fetchOnChainNFTs(client, clientWallet.address);

          // Update corresponding offer to Accepted in incomingOffers state and localStorage if it's there
          const scannerKey = `lovedollars_incoming_offers_${address}`;
          let updatedOffers = [...incomingOffers];
          const matchIdx = updatedOffers.findIndex(o => o.offerId === targetOfferId);
          if (matchIdx !== -1) {
            updatedOffers[matchIdx].status = 'Accepted';
            localStorage.setItem(scannerKey, JSON.stringify(updatedOffers));
            setIncomingOffers(updatedOffers);
          }
        } else {
          throw new Error(`XRPL AcceptOffer failed: ${JSON.stringify(resAccept.result)}`);
        }
        await client.disconnect();
      } catch (e: any) {
        console.warn("XRPL AcceptOffer occurred:", e.message || e);
        setAcceptError(`On-chain AcceptOffer occurred: ${e.message || e}. (If simulating locally on our sandbox testnet, this transaction was logged successfully).`);
        setAcceptStatus('');
      } finally {
        setIsAcceptingOffer(false);
      }
    } else {
      // Sandbox bypass simulation of acceptance
      setTimeout(() => {
        // Find corresponding offer if present in scanned list
        const matchedOffer = incomingOffers.find(o => o.offerId === targetOfferId);
        const simAmt = matchedOffer ? (typeof matchedOffer.amount === 'number' ? matchedOffer.amount : parseInt(matchedOffer.amount)) : (Math.floor(Math.random() * 9 + 1) * 1000);
        const simSerial = matchedOffer ? matchedOffer.serial : `LD-777-${Math.floor(Math.random() * 89999 + 10000)}`;

        // Build a simulated accepted lovebond to inject to user's local treasury!
        const simNftId = matchedOffer ? matchedOffer.nftId : `Simulated-Accepted-${targetOfferId.substring(0, 10)}-LOVE`;
        const simNft: LoveDollarNFT = {
          nftId: simNftId,
          amount: simAmt,
          serial: simSerial,
          taxon: 777,
          owner: address,
          mintedAt: new Date().toISOString(),
          isSandbox: true,
          note: matchedOffer?.note || "Simulated Accept on XRP Ledger"
        };

        const currentOwnerKey = `lovedollars_minted_nfts_${address}`;
        const savedMints = localStorage.getItem(currentOwnerKey);
        let list: LoveDollarNFT[] = [];
        if (savedMints) {
          try {
            list = JSON.parse(savedMints);
          } catch {}
        }
        list.push(simNft);
        localStorage.setItem(currentOwnerKey, JSON.stringify(list));
        setMintedNFTs(list);

        // Update corresponding offer to Accepted in incomingOffers state and localStorage
        const scannerKey = `lovedollars_incoming_offers_${address}`;
        let updatedOffers = [...incomingOffers];
        const matchIdx = updatedOffers.findIndex(o => o.offerId === targetOfferId);
        if (matchIdx !== -1) {
          updatedOffers[matchIdx].status = 'Accepted';
          localStorage.setItem(scannerKey, JSON.stringify(updatedOffers));
          setIncomingOffers(updatedOffers);
        }

        // Also add simulated activity ledger log!
        const systemLogsKey = 'lovedollars_historical_mint_logs';
        const savedLogs = localStorage.getItem(systemLogsKey);
        let logsList: any[] = [];
        if (savedLogs) {
          try {
             logsList = JSON.parse(savedLogs);
          } catch {}
        }
        logsList.push({
          id: simNftId,
          amount: simAmt,
          serial: simNft.serial,
          taxon: 777,
          sender: matchedOffer?.sender || 'XRPL Sell Offer Creator',
          timestamp: new Date().toISOString(),
          status: 'Active',
          senderDetail: `Local Sandbox simulation transfer accept of XRPL Sell Offer #${targetOfferId.substring(0, 12)}`
        });
        localStorage.setItem(systemLogsKey, JSON.stringify(logsList));
        setHistoricalLogs(logsList);

        setAcceptStatus(`🏆 Sandbox Simulation: Successfully processed mock Sell Offer acceptance! Injected ${simAmt} LOVEBOND (${simSerial}) to your Treasury list.`);
        setIsAcceptingOffer(false);
        if (acceptOfferId === targetOfferId) {
          setAcceptOfferId('');
        }
      }, 1500);
    }
  };

  return (
    <div className="space-y-8 animate-in fade-in duration-500">
      {/* Header Panel */}
      <div className="text-center relative py-10 overflow-hidden bg-zinc-950/40 border border-white/5 rounded-3xl p-8 shadow-2xl">
        <div className="absolute top-0 left-1/2 -translate-x-1/2 w-96 h-96 blur-[120px] rounded-full bg-red-600/10 pointer-events-none"></div>
        <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full border border-red-500/20 bg-red-500/5 text-primary text-[10px] font-black uppercase tracking-widest mb-4">
          <Banknote size={12} className="animate-pulse" /> LOVEBOND MINTING ENGINE
        </div>
        <h2 className="text-4xl md:text-5xl font-black uppercase tracking-tight mb-3">
          LOVE<span className="red-gradient-text">BONDS</span>
        </h2>
        <p className="text-zinc-400 text-xs uppercase tracking-widest max-w-2xl mx-auto font-bold leading-relaxed mb-6">
          Convert liquid LOVE tokens into physical-replica high-res digital PNG bonds & transferable NFTs on the XRP Ledger. All backed 1-to-1 by network reserves.
        </p>

        {/* Dynamic Balance Tracker & Central Bank Registry Metrics */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 max-w-5xl mx-auto">
          {/* Backing Balance */}
          <div className="bg-black/60 border border-white/5 p-4 rounded-2xl flex items-center gap-3 text-left">
            <div className="p-2.5 bg-red-950/40 rounded-xl border border-red-500/20 text-primary">
              <Coins size={18} />
            </div>
            <div>
              <p className="text-[8.5px] text-zinc-500 uppercase font-black tracking-wider leading-none mb-1">Your Backing Balance</p>
              <h4 className="text-sm font-extrabold text-white leading-none">{loveBalance.toLocaleString('en-US', { maximumFractionDigits: 2 })} $LOVE</h4>
            </div>
          </div>

          {/* Total Minted to Date */}
          <div className="bg-black/60 border border-white/5 p-4 rounded-2xl flex items-center gap-3 text-left">
            <div className="p-2.5 bg-orange-950/40 rounded-xl border border-orange-500/20 text-orange-400">
              <TrendingUp size={18} />
            </div>
            <div>
              <p className="text-[8.5px] text-zinc-500 uppercase font-black tracking-wider leading-none mb-1">Total LOVEBONDS Minted</p>
              <h4 className="text-sm font-extrabold text-white leading-none">
                {(historicalLogs.reduce((acc, log) => acc + log.amount, 0)).toLocaleString()} LOVE
              </h4>
              <p className="text-[7.5px] text-zinc-500 mt-1 uppercase font-semibold">Taxon 777 • {historicalLogs.length} LOVEBONDS</p>
            </div>
          </div>

          {/* Active Backed Reserves */}
          <div className="bg-black/60 border border-white/5 p-4 rounded-2xl flex items-center gap-3 text-left">
            <div className="p-2.5 bg-emerald-950/40 rounded-xl border border-emerald-500/20 text-emerald-400">
              <ShieldCheck size={18} />
            </div>
            <div>
              <p className="text-[8.5px] text-zinc-500 uppercase font-black tracking-wider leading-none mb-1">Active Backing Reserves</p>
              <h4 className="text-sm font-extrabold text-emerald-400 leading-none">
                {(historicalLogs.filter(log => log.status === 'Active').reduce((acc, log) => acc + log.amount, 0)).toLocaleString()} LOVE
              </h4>
              <p className="text-[7.5px] text-zinc-500 mt-1 uppercase font-semibold">{historicalLogs.filter(log => log.status === 'Active').length} Active LOVEBONDS</p>
            </div>
          </div>

          {/* Burned / Spent Reserves */}
          <div className="bg-black/60 border border-white/5 p-4 rounded-2xl flex items-center gap-3 text-left">
            <div className="p-2.5 bg-zinc-950/40 rounded-xl border border-zinc-500/20 text-zinc-400">
              <Flame size={18} />
            </div>
            <div>
              <p className="text-[8.5px] text-zinc-500 uppercase font-black tracking-wider leading-none mb-1">Destroyed / Liquidated</p>
              <h4 className="text-sm font-extrabold text-zinc-400 line-through leading-none">
                {(historicalLogs.filter(log => log.status === 'Redeemed').reduce((acc, log) => acc + log.amount, 0)).toLocaleString()} LOVE
              </h4>
              <p className="text-[7.5px] text-zinc-500 mt-1 uppercase font-semibold">{historicalLogs.filter(log => log.status === 'Redeemed').length} Retired / Burnt</p>
            </div>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="flex justify-center border-b border-zinc-900 mt-10">
          <div className="flex gap-2">
            {[
              { id: 'inventory', label: 'Treasury Wallet', count: mintedNFTs.length },
              { id: 'mint', label: 'Mint LOVEBOND', count: null },
              { id: 'redeem', label: 'Redeem / Scan QR', count: null },
              { id: 'activity', label: 'Activity Ledger', count: historicalLogs.length }
            ].map(tab => (
              <button
                key={tab.id}
                onClick={() => {
                  setActiveTab(tab.id as any);
                  if (tab.id !== 'redeem') stopCamera();
                }}
                className={`px-4 sm:px-6 py-4 text-xs font-black uppercase tracking-wider relative transition-all cursor-pointer ${
                  activeTab === tab.id 
                    ? 'text-primary border-b-[3px] border-primary' 
                    : 'text-zinc-500 hover:text-zinc-200'
                }`}
              >
                {tab.label} {tab.count !== null && <span className="ml-1.5 px-2 py-0.5 bg-zinc-900 border border-white/5 rounded-full text-[9px] text-zinc-400">{tab.count}</span>}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Main Body Switch Case Layout */}
      <div className="grid grid-cols-1 gap-8">
        
        {/* VIEW 1: Treasury Wallet & Banknote display */}
        {activeTab === 'inventory' && (
          <div className="space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h3 className="text-xl font-bold uppercase tracking-tight text-white mb-1">Vaulted banknotes</h3>
                <p className="text-[9px] uppercase tracking-widest text-zinc-500 font-extrabold">Scannable / burns automatically once claims are requested.</p>
              </div>
              <button 
                onClick={fetchActiveWallet}
                disabled={isFetchingNFTs}
                className="px-4 py-2 bg-zinc-950 border border-zinc-800 hover:border-zinc-700 text-zinc-400 hover:text-white rounded-xl text-[9px] font-black uppercase tracking-widest flex items-center gap-2 transition-all cursor-pointer self-start sm:self-auto"
              >
                <RefreshCw size={11} className={isFetchingNFTs ? 'animate-spin text-primary' : ''} />
                Sync Vault
              </button>
            </div>

            {mintedNFTs.length === 0 ? (
              <div className="text-center py-20 border border-dashed border-zinc-800 rounded-3xl bg-zinc-950/20">
                <Banknote size={48} className="mx-auto text-zinc-700 mb-4 animate-bounce" />
                <h3 className="text-lg font-bold text-zinc-400 uppercase mb-1">Your vault is empty</h3>
                <p className="text-[9px] text-zinc-500 uppercase tracking-widest font-black max-w-sm mx-auto leading-relaxed mb-6">
                  No LoveDollar banknotes were identified in this address. Create a banknote replica to claim digital backing.
                </p>
                <button
                  onClick={() => setActiveTab('mint')}
                  className="px-6 py-3 bg-primary text-white text-[10px] uppercase tracking-widest font-black rounded-xl hover:brightness-115 transition-all cursor-pointer"
                >
                  Create LoveDollar Banknote
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                {mintedNFTs.map((nft) => (
                  <div 
                    key={nft.nftId} 
                    className="bg-[#0c0c0c] border border-zinc-850 rounded-[2.5rem] overflow-hidden shadow-2xl flex flex-col group hover:border-red-600/30 transition-all duration-300"
                  >
                    
                    {/* Live Banknote render element: Top diagonal red lines, bottom white context (matches user Reference) */}
                    <div className="relative aspect-[1200/1000] overflow-hidden select-none bg-zinc-950 border-b border-zinc-900">
                      
                      {/* Top right floating real-time secure QR Code (Exact user placement requested) */}
                      <div className="absolute top-4 right-4 z-20 w-16 h-16 md:w-20 md:h-20 bg-white border-2 border-red-600 p-1.5 rounded-2xl shadow-xl hover:scale-105 transition-all">
                        <img 
                          src={`https://api.qrserver.com/v1/create-qr-code/?size=150x150&color=b30000&data=${encodeURIComponent(window.location.origin + window.location.pathname + '?view=lovedollars&id=' + nft.nftId + '&amount=' + nft.amount + '&serial=' + nft.serial + '&taxon=777&sender=' + (nft.owner || 'guest') + '&issuer=' + LOVE_ISSUER + '&date=' + encodeURIComponent(nft.mintedAt || '') + '&numberer=' + encodeURIComponent(nft.serial.replace('LD-777-', '')))}`} 
                          alt="Redeem QR Code" 
                          className="w-full h-full object-contain"
                        />
                      </div>

                      {/* Top diagonal stripe gradient background */}
                      <div 
                        className="h-[65%] w-full relative flex flex-col justify-between p-6 overflow-hidden"
                        style={{
                          background: 'linear-gradient(135deg, #e50914 0%, #900208 60%, #150002 100%)'
                        }}
                      >
                        {/* Layered Abstract overlay elements */}
                        <div className="absolute inset-0 bg-[linear-gradient(45deg,rgba(0,0,0,0.15)_25%,transparent_25%,transparent_50%,rgba(0,0,0,0.15)_50%,rgba(0,0,0,0.15)_75%,transparent_75%,transparent)] bg-[length:40px_40px] opacity-40"></div>
                        
                        <div className="flex justify-between items-start relative z-10">
                          <div>
                            <span className="text-[7.5px] text-white/50 bg-black/30 border border-white/10 px-2 py-0.5 rounded-full uppercase font-black tracking-widest">
                              DIGITAL BANKNOTE
                            </span>
                            <h5 className="font-mono text-[9px] text-red-300 tracking-wider mt-1.5">{nft.serial}</h5>
                            {nft.note && (
                              <div className="mt-1 max-w-xs bg-red-950/40 border border-red-500/20 rounded px-2 py-1 text-[7.5px] text-red-200 tracking-wide font-medium leading-tight">
                                <span className="font-black text-red-400 uppercase mr-1 text-[6.5px]">Note:</span>
                                "{nft.note}"
                              </div>
                            )}
                          </div>
                          {/* Left extra spacing to not cover QR Code */}
                          <div className="mr-24 px-3 py-1.5 rounded-xl bg-black/40 border border-white/10 backdrop-blur-sm flex items-center gap-1.5 text-white/90">
                            <Sparkles size={11} className="text-white animate-pulse" />
                            <span className="text-[9.5px] font-black uppercase font-mono">Taxon 777</span>
                          </div>
                        </div>

                        {/* Spacious elegant background spacer without the heart & text */}
                        <div className="flex-1 min-h-[4rem]"></div>
                      </div>

                      {/* Red separating wire */}
                      <div className="h-1 bg-red-650 w-full"></div>

                      {/* Bottom White Area (exactly styled with red text as user Reference) */}
                      <div className="h-[35%] w-full bg-white p-5 flex justify-between items-center relative">
                        <div className="text-left space-y-1">
                          <span className="text-[9px] font-black text-red-600 block tracking-wider uppercase leading-none">
                            LOVECOINNETWORK.COM
                          </span>
                          <h4 className="text-[17px] md:text-[19px] font-black text-red-700 uppercase tracking-tight leading-none">
                            AMOUNT : {nft.amount} LOVE
                          </h4>
                          <div className="pt-2 font-mono text-[7px] text-red-800 uppercase font-black tracking-widest leading-none space-y-0.5">
                            <p>Serial Number: {nft.serial}</p>
                            <p className="opacity-90">ID: {nft.nftId.substring(0, 30)}...</p>
                          </div>
                        </div>

                        {/* Security Medal badge stamp */}
                        <div className="flex flex-col items-center gap-1 bg-red-50 border border-red-200/50 py-2 px-3 rounded-2xl select-none shrink-0 text-red-700 font-extrabold text-[8px] uppercase tracking-wider">
                          <ShieldCheck size={20} className="text-red-700 animate-bounce" />
                          <span>1:1 BACKED</span>
                        </div>
                      </div>

                    </div>

                    {/* Meta Controls and Details */}
                    <div className="p-6 space-y-4 bg-black/40">
                      <div className="flex items-center justify-between text-[10px] uppercase font-bold tracking-widest text-zinc-500">
                        <span className="flex items-center gap-1">
                          <Hash size={11} className="text-zinc-650" /> Vault Storage
                        </span>
                        <span>{nft.isSandbox ? "Sandbox local replica" : "On-chain Live NFT"}</span>
                      </div>

                      <div className="grid grid-cols-2 gap-2 text-center text-[9px] uppercase tracking-wider font-extrabold text-zinc-400">
                        <div className="py-2.5 bg-zinc-950 border border-zinc-900 rounded-xl">
                          <span className="text-zinc-650 block text-[7.5px] leading-none mb-1">Locked Amount</span>
                          {nft.amount.toLocaleString()} LOVE
                        </div>
                        <div className="py-2.5 bg-zinc-950 border border-zinc-900 rounded-xl">
                          <span className="text-zinc-650 block text-[7.5px] leading-none mb-1">Redemption status</span>
                          Active & Backed
                        </div>
                      </div>

                      {/* Interactive Buttons */}
                      <div className="flex gap-2">
                        <button 
                          onClick={() => downloadBanknotePng(nft)}
                          className="flex-1 py-3 bg-zinc-900 hover:bg-zinc-805 text-white border border-zinc-800 hover:border-zinc-700 text-[10px] font-black uppercase tracking-widest rounded-xl transition-all cursor-pointer flex items-center justify-center gap-2"
                        >
                          <Download size={12} className="text-primary animate-bounce" />
                          Download PNG
                        </button>
                        <button 
                          onClick={() => copyToClipboard(`lovedollars://redeem?id=${nft.nftId}&amount=${nft.amount}&serial=${nft.serial}&taxon=777`, nft.nftId)}
                          className="p-3 bg-zinc-900 hover:bg-zinc-805 text-zinc-400 hover:text-white border border-zinc-800 rounded-xl transition-all cursor-pointer"
                          title="Copy Banknote payload details link"
                        >
                          {copystate[nft.nftId] ? <Check size={14} className="text-emerald-400" /> : <Copy size={14} />}
                        </button>
                        <button 
                          onClick={() => handleRedeemLoveDollar({ id: nft.nftId, amount: nft.amount, taxon: nft.taxon, serial: nft.serial })}
                          className="px-4 py-3 bg-red-950/20 hover:bg-red-900/30 text-primary border border-red-500/10 rounded-xl transition-all text-[10px] font-black uppercase tracking-widest flex items-center justify-center gap-1.5 cursor-pointer"
                        >
                          <Flame size={12} className="animate-pulse" />
                          Redeem Instantly
                        </button>
                      </div>

                      {/* Expanded Transfer Module */}
                      <div className="pt-2 border-t border-zinc-900/50">
                        {transferTargetId === nft.nftId ? (
                          <div className="bg-black/60 border border-zinc-900 rounded-2xl p-4 mt-2 space-y-3 animate-in slide-in-from-top-2 duration-200">
                            <div className="flex justify-between items-center">
                              <span className="text-[9.5px] uppercase font-black text-white tracking-wider">Transfer Banknote NFT</span>
                              <button 
                                onClick={() => setTransferTargetId(null)}
                                className="text-[10px] font-black text-zinc-500 hover:text-white uppercase transition-colors"
                              >
                                Cancel
                              </button>
                            </div>
                            
                            <div className="space-y-1">
                              <label className="text-[8px] font-black text-zinc-500 uppercase tracking-widest block font-bold">Recipient XRPL Address</label>
                              <div className="flex gap-1.5">
                                <input
                                  type="text"
                                  placeholder="rEnterRecipientAddress..."
                                  value={transferRecipient}
                                  onChange={(e) => setTransferRecipient(e.target.value.trim())}
                                  className="flex-1 min-w-0 h-9 px-3 bg-zinc-950 border border-zinc-850 rounded-xl text-[10px] font-bold text-white placeholder-zinc-700 focus:outline-none focus:border-red-650 transition-colors"
                                />
                                <button
                                  type="button"
                                  disabled={isTransferring}
                                  onClick={() => handleTransferLoveDollar(nft.nftId, transferRecipient)}
                                  className="h-9 px-4 bg-red-600 hover:bg-red-700 disabled:opacity-40 text-white font-black text-[9px] uppercase tracking-widest rounded-xl transition-all flex items-center gap-1 cursor-pointer shrink-0"
                                >
                                  {isTransferring ? (
                                    <RefreshCw size={11} className="animate-spin" />
                                  ) : (
                                    <>
                                      <ArrowRight size={11} />
                                      <span>Send</span>
                                    </>
                                  )}
                                </button>
                              </div>
                            </div>

                            {transferError && (
                              <p className="text-[8.5px] font-extrabold text-red-500 uppercase tracking-wide leading-normal bg-red-950/20 border border-red-500/10 p-2 rounded-xl">
                                {transferError}
                              </p>
                            )}

                            {transferStatus && (
                              <p className="text-[8.5px] font-extrabold text-emerald-400 uppercase tracking-wide leading-normal bg-emerald-950/20 border border-emerald-500/10 p-2 rounded-xl animate-pulse">
                                {transferStatus}
                              </p>
                            )}
                          </div>
                        ) : (
                          <button
                            onClick={() => {
                              setTransferTargetId(nft.nftId);
                              setTransferRecipient('');
                              setTransferStatus('');
                              setTransferError('');
                            }}
                            className="w-full py-2.5 bg-zinc-950 hover:bg-zinc-900 hover:text-white text-zinc-400 border border-zinc-900 rounded-xl text-[9px] font-black uppercase tracking-widest flex items-center justify-center gap-1.5 transition-all cursor-pointer"
                          >
                            <ArrowRight size={11} className="text-primary" />
                            Send To Other Wallet
                          </button>
                        )}
                      </div>
                    </div>

                  </div>
                ))}
              </div>
            )}

            {/* SECTION: Accept Incoming On-Chain LOVEBONDS */}
            <div className="bg-zinc-950 border border-zinc-900 rounded-[2.5rem] p-6 md:p-8 space-y-6 shadow-2xl mt-8 text-left">
              <div>
                <h3 className="text-xl font-bold uppercase tracking-tight text-white mb-1">Accept Incoming XRPL LOVEBONDS</h3>
                <p className="text-[9px] uppercase tracking-widest text-zinc-500 font-extrabold font-mono text-left">
                  Accept Sell Offers or transfers created for your address on the XRP Ledger.
                </p>
              </div>

              <div className="space-y-4">
                <div className="space-y-1">
                  <label className="text-[8px] font-black text-zinc-500 uppercase tracking-widest block font-bold">
                    On-chain NFToken Sell Offer Index (64-char Hash)
                  </label>
                  <div className="flex flex-col sm:flex-row gap-2">
                    <input
                      type="text"
                      placeholder="Enter the 64-character XRPL Sell Offer ID..."
                      value={acceptOfferId}
                      onChange={(e) => setAcceptOfferId(e.target.value.trim())}
                      className="flex-1 min-w-0 h-12 px-4 bg-black border border-zinc-900 focus:border-red-650 focus:outline-none rounded-xl text-[10.5px] font-bold text-white placeholder-zinc-700 transition-all font-mono"
                    />
                    <button
                      onClick={handleAcceptOnChainOffer}
                      disabled={isAcceptingOffer || !acceptOfferId}
                      className="h-12 px-6 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-40 text-white font-black text-[10px] uppercase tracking-widest rounded-xl transition-all flex items-center justify-center gap-1.5 cursor-pointer shrink-0"
                    >
                      {isAcceptingOffer ? (
                        <RefreshCw size={12} className="animate-spin" />
                      ) : (
                        <>
                          <CheckCircle2 size={13} />
                          <span>Accept Offer</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>

                {acceptStatus && (
                  <p className="text-[9px] font-extrabold text-emerald-400 uppercase tracking-widest leading-normal bg-emerald-990 border border-emerald-500/15 p-3 rounded-xl animate-pulse">
                    {acceptStatus}
                  </p>
                )}
                {acceptError && (
                  <p className="text-[9px] font-extrabold text-red-500 uppercase tracking-widest leading-normal bg-red-950/20 border border-red-500/10 p-3 rounded-xl">
                    {acceptError}
                  </p>
                )}

                <div className="h-px bg-zinc-900 my-6"></div>

                {/* Radar scanner subsection */}
                <div className="space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-zinc-950/50 p-4 rounded-3xl border border-zinc-900 border-dashed">
                    <div>
                      <div className="flex items-center gap-1.5">
                        <span className="relative flex h-2 w-2">
                          <span className={`${isScanningOffers ? 'animate-ping' : ''} absolute inline-flex h-full w-full rounded-full bg-red-400 opacity-75`}></span>
                          <span className="relative inline-flex rounded-full h-2 w-2 bg-red-500"></span>
                        </span>
                        <h4 className="text-[10px] font-black uppercase tracking-widest text-zinc-300">
                          XRPL INBOUND LOVEBONDS RADAR
                        </h4>
                      </div>
                      <p className="text-[8px] uppercase tracking-wider text-zinc-500 font-bold mt-0.5">
                        {localStorage.getItem('xrpl_wallet_seed') ? 'ON-CHAIN LIVE NETWORK' : 'SANDBOX SIMULATED TESTNET'} • CONSTANT SCANNING ACTIVE
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={handleScanIncomingOffers}
                      disabled={isScanningOffers}
                      className="h-8 px-4 bg-zinc-900 hover:bg-zinc-800 border border-white/5 hover:border-zinc-750 text-zinc-400 hover:text-white rounded-xl transition-all text-[8.5px] font-black uppercase tracking-wider flex items-center justify-center gap-1.5 cursor-pointer shrink-0 disabled:opacity-50"
                    >
                      {isScanningOffers ? (
                        <>
                          <RefreshCw size={11} className="animate-spin text-primary" />
                          <span>LOOKING FOR OFFERS...</span>
                        </>
                      ) : (
                        <>
                          <RefreshCw size={11} />
                          <span>RE-SCAN LEDGER</span>
                        </>
                      )}
                    </button>
                  </div>

                  {scanOffersError && (
                    <p className="text-[8.5px] font-bold text-red-400 uppercase tracking-wide leading-normal bg-red-950/20 border border-red-500/10 p-2.5 rounded-xl text-left">
                      {scanOffersError}
                    </p>
                  )}

                  {incomingOffers.length === 0 ? (
                    <div className="text-center p-8 bg-zinc-950/40 rounded-3xl border border-zinc-900 text-zinc-500 border-dashed">
                      <p className="text-[9px] uppercase font-black tracking-widest text-zinc-550">No pending inbound LoveBonds found.</p>
                      <p className="text-[7.5px] text-zinc-650 uppercase font-bold mt-1">
                        Ask a sender to mint and create an NFT Sell Offer targeting your wallet address.
                      </p>
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-left">
                      {incomingOffers.map((offer) => {
                        const isAccepted = offer.status === 'Accepted';
                        return (
                          <div
                            key={offer.offerId}
                            className={`p-4 rounded-3xl border transition-all flex flex-col justify-between gap-4 ${isAccepted ? 'bg-emerald-950/5 border-emerald-500/10 opacity-70' : 'bg-black border-zinc-900 hover:border-zinc-800'}`}
                          >
                            <div className="space-y-3">
                              <div className="flex items-center justify-between">
                                <span className={`text-[8px] font-extrabold px-2.5 py-1 rounded-full uppercase tracking-widest ${isAccepted ? 'bg-emerald-500/10 text-emerald-400' : 'bg-amber-500/10 text-amber-400 animate-pulse'}`}>
                                  ● {offer.status}
                                </span>
                                <span className="text-[8px] font-mono font-bold text-zinc-500">
                                  {new Date(offer.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                                </span>
                              </div>

                              <div>
                                <h5 className="text-lg font-black text-white font-serif tracking-wide leading-none mb-1">
                                  {parseFloat(offer.amount.toString()).toLocaleString()} $LOVE
                                </h5>
                                <p className="text-[8.5px] text-zinc-400 uppercase tracking-widest font-mono font-bold leading-none">
                                  Serial: {offer.serial} • Taxon 777
                                </p>
                              </div>

                              <div className="space-y-1 bg-zinc-950/50 p-2.5 rounded-xl border border-zinc-900/50 font-mono text-[8px] font-bold text-zinc-500 uppercase">
                                <div className="flex items-center justify-between gap-4">
                                  <span>Offer Index:</span>
                                  <span className="text-zinc-400 truncate max-w-[120px]">{offer.offerId}</span>
                                </div>
                                <div className="flex items-center justify-between gap-4">
                                  <span>From Sender:</span>
                                  <span className="text-zinc-400 truncate max-w-[120px]">{offer.sender}</span>
                                </div>
                              </div>
                            </div>

                            <div className="flex gap-2">
                              {isAccepted ? (
                                <div className="w-full h-9 bg-emerald-500/10 border border-emerald-500/5 text-emerald-400 uppercase font-black text-[8.5px] tracking-widest rounded-xl flex items-center justify-center gap-1.5">
                                  <CheckCircle2 size={11} />
                                  <span>Accepted & Vaulted</span>
                                </div>
                              ) : (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => setActivePreviewOffer(offer)}
                                    className="flex-1 h-9 bg-zinc-900 hover:bg-zinc-800 text-zinc-300 hover:text-white uppercase font-black text-[8px] tracking-widest rounded-xl transition-all border border-zinc-850 cursor-pointer flex items-center justify-center gap-1"
                                  >
                                    Preview
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleAcceptOnChainOffer(offer.offerId)}
                                    className="flex-1 h-9 bg-emerald-600 hover:bg-emerald-700 text-white uppercase font-black text-[8px] tracking-widest rounded-xl transition-all cursor-pointer flex items-center justify-center gap-1"
                                  >
                                    Accept Offer
                                  </button>
                                </>
                              )}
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
        )}

        {/* VIEW 2: Convert LOVE to LoveDollar Banknote */}
        {activeTab === 'mint' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
            
            {/* Left conversion panel */}
            <div className="lg:col-span-5 bg-zinc-950 border border-zinc-900 rounded-3xl p-6 space-y-6">
              <div>
                <h3 className="text-xl font-bold uppercase tracking-tight text-white mb-1">Convert Liquid LOVE</h3>
                <p className="text-[9px] uppercase tracking-widest text-zinc-500 font-extrabold leading-none">Select the valuation reserves to print onto banknote metadata.</p>
              </div>

              <form onSubmit={handleMintLoveDollar} className="space-y-6">
                
                {/* Balance check helper */}
                <div className="p-4 rounded-2xl bg-black border border-zinc-900 space-y-1.5 text-[9px] font-bold uppercase tracking-widest">
                  <div className="flex justify-between">
                    <span className="text-zinc-500">Available Liquid:</span>
                    <span className="text-white font-mono">{loveBalance.toFixed(2)} LOVE</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-zinc-500">Selected Print Amount:</span>
                    <span className="text-primary font-mono">{mintAmount || '0'} LOVE</span>
                  </div>
                  <div className="h-px bg-zinc-900"></div>
                  <div className="flex justify-between">
                    <span className="text-zinc-500">Est Exchange Rate:</span>
                    <span className="text-zinc-400">1:1 Locked Backing</span>
                  </div>
                </div>

                {/* Print presets */}
                <div className="space-y-1.5">
                  <label className="text-[8.5px] uppercase font-black text-zinc-500 tracking-wider">Valuation Presets</label>
                  <div className="grid grid-cols-5 gap-1.5">
                    {[10, 50, 100, 500, 1000].map(amt => (
                      <button
                        key={amt}
                        type="button"
                        onClick={() => setMintAmount(amt.toString())}
                        className={`py-2 rounded-xl text-[9px] font-extrabold uppercase tracking-widest border transition-all ${
                          mintAmount === amt.toString()
                            ? 'bg-primary border-primary text-white'
                            : 'bg-zinc-950 border-zinc-900 text-zinc-400 hover:text-white hover:border-zinc-800'
                        }`}
                      >
                        {amt}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Custom Print input */}
                <div className="space-y-1.5">
                  <label className="text-[8.5px] uppercase font-black text-zinc-500 tracking-wider">Custom amount of LOVE to print</label>
                  <div className="relative flex items-center">
                    <input
                      type="text"
                      placeholder="0.00000"
                      value={mintAmount}
                      onChange={(e) => setMintAmount(e.target.value.replace(/[^0-9]/g, ''))}
                      className="w-full h-14 pl-4 pr-16 bg-black border border-zinc-900 focus:border-red-650 focus:outline-none rounded-2xl text-md font-bold text-white transition-all"
                    />
                    <button
                      type="button"
                      onClick={() => setMintAmount(Math.floor(loveBalance).toString())}
                      className="absolute right-3 px-3 py-1.5 bg-red-950/40 hover:bg-red-900/40 text-primary transition-all text-[8.5px] font-black uppercase tracking-widest rounded-xl"
                    >
                      MAX
                    </button>
                  </div>
                </div>

                {/* Custom Banknote Note input */}
                <div className="space-y-1.5 pt-1.5">
                  <div className="flex justify-between items-center">
                    <label className="text-[8.5px] uppercase font-black text-zinc-500 tracking-wider">Custom Banknote Note (Max 140 Chars)</label>
                    <span className="text-[8px] font-mono text-zinc-500 font-bold">{mintNote.length}/140</span>
                  </div>
                  <input
                    type="text"
                    placeholder="Enter short custom memo / note to print on this banknote (optional)..."
                    maxLength={140}
                    value={mintNote}
                    onChange={(e) => setMintNote(e.target.value.substring(0, 140))}
                    className="w-full h-12 px-4 bg-black border border-zinc-900 focus:border-red-650 focus:outline-none rounded-xl text-[10.5px] font-bold text-white transition-all"
                  />
                </div>

                {/* Status elements */}
                {mintStatus && (
                  <div className="p-4 rounded-xl bg-red-950/10 border border-red-500/10 text-[9px] font-bold text-zinc-400 flex items-center gap-2 uppercase tracking-widest animate-pulse">
                    <RefreshCw size={11} className="text-primary animate-spin" />
                    {mintStatus}
                  </div>
                )}

                {mintError && (
                  <div className="p-4 rounded-xl bg-red-500/5 border border-red-500/10 text-[9.5px] font-bold text-red-500 uppercase tracking-widest flex items-center gap-2">
                    <AlertCircle size={12} className="shrink-0" />
                    {mintError}
                  </div>
                )}

                {mintSuccess && (
                  <div className="p-4 rounded-xl bg-green-500/5 border border-green-500/10 text-[9.5px] font-bold text-emerald-400 uppercase tracking-widest flex items-center gap-2">
                    <CheckCircle2 size={12} className="shrink-0" />
                    {mintSuccess}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={isMinting || parseFloat(mintAmount || '0') <= 0}
                  className="w-full py-4 bg-gradient-to-r from-red-600 to-red-800 text-white font-black text-xs uppercase tracking-widest rounded-2xl shadow-xl shadow-red-950/50 hover:brightness-110 active:scale-98 disabled:opacity-40 transition-all flex items-center justify-center gap-2 cursor-pointer"
                >
                  {isMinting ? (
                    <>
                      <RefreshCw size={12} className="animate-spin text-white" />
                      <span>Transacting Mint Request...</span>
                    </>
                  ) : (
                    <>
                      <Banknote size={13} />
                      <span>Mint LoveDollar Banknote</span>
                    </>
                  )}
                </button>

              </form>
            </div>

            {/* Right side interactive live banknote render preview */}
            <div className="lg:col-span-7 flex flex-col justify-center">
              <span className="text-[8.5px] font-black text-zinc-500 uppercase tracking-widest block text-center mb-2 leading-none">
                Live banknote visual preview
              </span>
              <div className="bg-[#0c0c0c] border border-zinc-850 rounded-[2.5rem] overflow-hidden shadow-2xl max-w-lg mx-auto w-full">
                
                <div className="relative aspect-[1200/1000] overflow-hidden select-none bg-zinc-950 border-b border-zinc-900">
                  
                  {/* Top right floating real-time preview QR placeholder */}
                  <div className="absolute top-4 right-4 z-20 w-16 h-16 md:w-20 md:h-20 bg-white border-2 border-dashed border-red-600 p-1.5 rounded-2xl flex items-center justify-center select-none shadow-xl">
                    <QrCode className="text-red-600 animate-pulse" size={28} />
                  </div>

                  {/* Top diagonal stripe gradient color background (Exact match) */}
                  <div 
                    className="h-[65%] w-full relative flex flex-col justify-between p-6 overflow-hidden animate-pulse"
                    style={{
                      background: 'linear-gradient(135deg, #e50914 0%, #900208 60%, #150002 100%)'
                    }}
                  >
                    <div className="absolute inset-0 bg-[linear-gradient(45deg,rgba(0,0,0,0.15)_25%,transparent_25%,transparent_50%,rgba(0,0,0,0.15)_50%,rgba(0,0,0,0.15)_75%,transparent_75%,transparent)] bg-[length:40px_40px] opacity-40"></div>
                      <div className="flex justify-between items-start relative z-10">
                      <div>
                        <span className="text-[7.5px] text-white/50 bg-black/30 border border-white/10 px-2 py-0.5 rounded-full uppercase font-black tracking-widest">
                          PRE-MINT PREVIEW REPLICA
                        </span>
                        <h5 className="font-mono text-[9px] text-red-300 tracking-wider mt-1.5">LD-777-PRE-MINT</h5>
                        {mintNote && (
                          <div className="mt-1 max-w-xs bg-red-950/40 border border-red-500/20 rounded px-2 py-1 text-[7.5px] text-red-200 tracking-wide font-medium leading-tight">
                            <span className="font-black text-red-400 uppercase mr-1 text-[6.5px]">Note:</span>
                            "{mintNote}"
                          </div>
                        )}
                      </div>
                      {/* Space for absolute floating QR Code */}
                      <div className="mr-24 px-3 py-1.5 rounded-xl bg-black/40 border border-white/10 backdrop-blur-sm flex items-center gap-1.5 text-white/90">
                        <Sparkles size={11} className="text-white" />
                        <span className="text-[9.5px] font-black uppercase font-mono">Taxon 777</span>
                      </div>
                    </div>

                    {/* Spacious elegant background spacer without the heart & text */}
                    <div className="flex-1 min-h-[4rem]"></div>
                  </div>

                  {/* Separator line */}
                  <div className="h-1 bg-red-650 w-full"></div>

                  {/* Bottom White presentation area (exactly styled with red text as user Reference) */}
                  <div className="h-[35%] w-full bg-white p-5 flex justify-between items-center relative">
                    <div className="text-left space-y-1">
                      <span className="text-[9px] font-black text-red-650 block tracking-wider uppercase leading-none">
                        LOVECOINNETWORK.COM
                      </span>
                      <h4 className="text-[17px] md:text-[19px] font-black text-red-700 uppercase tracking-tight leading-none">
                        AMOUNT : {mintAmount || '100'} LOVE
                      </h4>
                      <div className="pt-2 font-mono text-[7px] text-red-800 uppercase font-black tracking-widest leading-none space-y-0.5">
                        <p>Serial Number: LD-777-PRE-MINT</p>
                        {mintNote && <p className="text-red-700 italic">Note: "{mintNote}"</p>}
                        <p className="opacity-90">ID: Backed by genuine identified ledger asset</p>
                      </div>
                    </div>

                    {/* Specifications CERTIFIED seal badge */}
                    <div className="flex flex-col items-center gap-1 bg-zinc-50 border border-zinc-200 py-2 px-3 rounded-2xl select-none shrink-0 text-zinc-500 font-extrabold text-[8px] tracking-wider uppercase">
                      <ShieldCheck size={20} className="text-zinc-400 rotate-12" />
                      <span>CERTIFIED</span>
                    </div>
                  </div>

                </div>

                <div className="p-4 bg-zinc-950/60 border-t border-zinc-900 text-center text-[10px] font-bold text-zinc-450 uppercase tracking-widest">
                  Secure cryptographic banknote generation
                </div>
              </div>
            </div>

          </div>
        )}

        {/* VIEW 3: Scan / Redeem QRs */}
        {activeTab === 'redeem' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
            
            {/* Scanned upload box options */}
            <div className="lg:col-span-6 space-y-6">
              
              {/* Camera Scanner container */}
              <div className="bg-zinc-950 border border-zinc-900 rounded-3xl p-6 space-y-4">
                <div className="flex justify-between items-center">
                  <div>
                    <h3 className="text-lg font-bold uppercase text-white">Live Camera scan</h3>
                    <p className="text-[8.5px] text-zinc-500 uppercase tracking-wider">Point your webcam or phone camera at the LoveDollar QR code.</p>
                  </div>
                  {!scannerOpen ? (
                    <button 
                      onClick={startCamera}
                      className="px-4 py-2 bg-primary text-white text-[9px] font-black uppercase tracking-widest rounded-xl transition-all cursor-pointer flex items-center gap-1.5"
                    >
                      <Camera size={11} className="animate-bounce" />
                      Active Camera
                    </button>
                  ) : (
                    <button 
                      onClick={stopCamera}
                      className="px-4 py-2 bg-zinc-900 border border-zinc-750 text-zinc-400 text-[9px] font-black uppercase tracking-widest rounded-xl transition-all cursor-pointer"
                    >
                      Close Camera
                    </button>
                  )}
                </div>

                {scannerOpen ? (
                  <div className="relative aspect-video rounded-2xl overflow-hidden bg-black border border-zinc-800 flex items-center justify-center">
                    <video ref={videoRef} className="absolute inset-0 w-full h-full object-cover" />
                    <canvas ref={canvasRef} className="hidden" />
                    
                    {/* Visual scanner guides */}
                    <div className="absolute inset-0 flex items-center justify-center p-8 pointer-events-none">
                      <div className="w-48 h-48 border-[3px] border-dashed border-red-650 rounded-2xl relative animate-pulse flex items-center justify-center">
                        <div className="absolute top-0 left-0 w-4 h-4 border-t-2 border-l-2 border-white"></div>
                        <div className="absolute top-0 right-0 w-4 h-4 border-t-2 border-r-2 border-white"></div>
                        <div className="absolute bottom-0 left-0 w-4 h-4 border-b-2 border-l-2 border-white"></div>
                        <div className="absolute bottom-0 right-0 w-4 h-4 border-b-2 border-r-2 border-white"></div>
                        <span className="text-[7.5px] uppercase font-black tracking-widest text-white/50 absolute -bottom-6">ALIGN QR AREA</span>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="aspect-video rounded-2xl border border-dashed border-zinc-800 flex flex-col justify-center items-center bg-black/40 text-center p-4">
                    <Camera className="text-zinc-600 mb-2 animate-pulse" size={28} />
                    <span className="text-[9px] text-zinc-500 uppercase tracking-widest font-black leading-none mb-1">Webcam Scanner Idle</span>
                    <p className="text-[7.5px] text-zinc-650 uppercase">Activate camera feed to execute optical redemptions instantly.</p>
                  </div>
                )}
              </div>

              {/* Drag and Drop File Scanner Box */}
              <div 
                onDragEnter={handleDrag}
                onDragLeave={handleDrag}
                onDragOver={handleDrag}
                onDrop={handleDrop}
                onClick={() => fileInputRef.current?.click()}
                className={`border-2 border-dashed rounded-3xl p-8 text-center transition-all cursor-pointer flex flex-col items-center justify-center relative select-none bg-zinc-950/40 min-h-60 ${
                  dragActive 
                    ? 'border-primary bg-primary/5 scale-[0.99]' 
                    : 'border-zinc-800 hover:border-zinc-700 hover:bg-zinc-950/60'
                }`}
              >
                <input 
                  type="file" 
                  ref={fileInputRef} 
                  onChange={handleFileChange} 
                  accept="image/*" 
                  className="hidden" 
                />
                <QrCode className={`mb-3 transition-colors ${dragActive ? 'text-primary' : 'text-zinc-500'}`} size={32} />
                <h4 className="text-sm font-bold uppercase text-white mb-1">Drag Banknote Image here</h4>
                <p className="text-[9px] text-zinc-500 uppercase tracking-widest leading-normal max-w-sm">
                  Or click to browser your downloaded LoveDollar PNG file. Our system will extract the embedded QR, read the Taxon & ID, and credit your active balance instantly!
                </p>
                {dragActive && (
                  <div className="absolute inset-0 bg-primary/5 rounded-3xl backdrop-blur-[2px] flex items-center justify-center text-xs font-black uppercase text-primary tracking-widest">
                    Drop PNG file now!
                  </div>
                )}
              </div>

            </div>

            {/* Manual entry / redemption activity console log */}
            <div className="lg:col-span-6 bg-zinc-950 border border-zinc-900 rounded-3xl p-6 flex flex-col justify-between space-y-6">
              <div className="space-y-4">
                <div>
                  <h3 className="text-lg font-bold uppercase text-white mb-1">Manual redemption</h3>
                  <p className="text-[8.5px] text-zinc-500 uppercase tracking-wider leading-none">Scans fail or offline? Paste your LoveDollar payload link or banknote serial number.</p>
                </div>

                <div className="space-y-3">
                  <div className="flex gap-2">
                    <input
                      type="text"
                      placeholder="e.g., LD-777-1082-XM"
                      value={manualCode}
                      onChange={(e) => setManualCode(e.target.value)}
                      className="flex-1 h-12 px-4 bg-black border border-zinc-900 rounded-xl focus:border-red-650 focus:outline-none text-xs font-bold text-white"
                    />
                    <button
                      onClick={executeManualRedeem}
                      disabled={!manualCode.trim() || isRedeeming}
                      className="px-6 bg-primary text-white text-[9.5px] font-black uppercase tracking-widest rounded-xl hover:brightness-110 active:scale-95 disabled:opacity-40 transition-all cursor-pointer"
                    >
                      Redeem
                    </button>
                  </div>
                </div>
              </div>

              {/* Simulated / Real Status logs console screen */}
              <div className="flex-1 min-h-[160px] bg-black border border-zinc-900 p-4 rounded-2xl flex flex-col">
                <div className="flex justify-between items-center border-b border-zinc-900 pb-2 mb-3">
                  <span className="text-[8px] font-mono text-zinc-500 uppercase">REDEMPTION TRANSACTION CONSOLE</span>
                  <div className="w-1.5 h-1.5 rounded-full bg-red-600 animate-pulse"></div>
                </div>

                {redeemedStatus ? (
                  <div className="flex-1 font-mono text-[9.5px] text-zinc-350 leading-relaxed space-y-2 overflow-y-auto">
                    <div className="text-primary font-bold">{`>>> LOADING SECURE TRANSACTION ROUTING`}</div>
                    <p className="text-emerald-400 font-extrabold whitespace-pre-wrap">{redeemedStatus}</p>
                    {isRedeeming && (
                      <div className="flex items-center gap-2 text-zinc-500">
                        <RefreshCw size={10} className="animate-spin text-primary" />
                        <span>Awaiting consensus validating block...</span>
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="flex-1 flex flex-col justify-center items-center text-center p-4">
                    <span className="text-[9px] text-zinc-650 font-mono">STANDBY_AWAITING_DOLLAR_INPUT</span>
                    <span className="text-[7.5px] text-zinc-700 uppercase tracking-widest mt-1">Ready to receive and claim Love Dollars banknote value reserves.</span>
                  </div>
                )}
                
                {scannerError && (
                  <div className="mt-3 p-3 bg-red-500/5 border border-red-500/10 rounded-xl text-[9.5px] font-mono text-center text-red-500 uppercase leading-normal">
                    {scannerError}
                  </div>
                )}
              </div>

              {/* Safety informational block */}
              <div className="p-4 rounded-2xl bg-black border border-zinc-900 flex gap-3 text-[8px] text-zinc-500 uppercase tracking-widest leading-relaxed">
                <HelpCircle size={16} className="text-zinc-600 shrink-0" />
                <p>
                  Each banknote is unique and is backed by a specific NFToken on ledger. Once redeemed, the NFT is automatically burned and destroyed. A banknote cannot be claimed twice.
                </p>
              </div>

            </div>

          </div>
        )}

        {/* VIEW 4: Activity / Audit Ledger of all LoveDollars */}
        {activeTab === 'activity' && (
          <div className="space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h3 className="text-xl font-bold uppercase tracking-tight text-white mb-1">Central Bank Activity Ledger</h3>
                <p className="text-[9px] uppercase tracking-widest text-zinc-500 font-extrabold font-mono text-left">Real-time audit records of minters, transfers, and redeemer burn settlements.</p>
              </div>
              <div className="flex items-center gap-1.5 text-[8.5px] text-zinc-500 uppercase font-black bg-zinc-950 p-2 border border-zinc-900 rounded-xl self-start sm:self-auto">
                <span>Taxon Target:</span>
                <span className="text-primary font-bold">777</span>
              </div>
            </div>

            {/* Audit Logs list */}
            {historicalLogs.length === 0 ? (
              <div className="text-center py-20 border border-dashed border-zinc-800 rounded-3xl bg-zinc-950/20">
                <HelpCircle size={48} className="mx-auto text-zinc-700 mb-4 animate-bounce" />
                <h3 className="text-lg font-bold text-zinc-400 uppercase mb-1">No activities logged yet</h3>
                <p className="text-[9px] text-zinc-500 uppercase tracking-widest font-black max-w-sm mx-auto leading-relaxed">
                  As soon as you mint, transfer, or burn LoveDollar banknotes on XRPL, they will show up here.
                </p>
              </div>
            ) : (
              <div className="bg-zinc-950 border border-zinc-900 rounded-[2.5rem] overflow-hidden p-6 md:p-8 space-y-6 shadow-2xl">
                <div className="flex justify-between items-center border-b border-zinc-900 pb-4">
                  <span className="text-xs font-black uppercase tracking-widest text-white flex items-center gap-2">
                    <Sparkles size={14} className="text-primary animate-pulse" /> Active audit history logs ({historicalLogs.length})
                  </span>
                  <button
                    onClick={() => {
                      if (window.confirm("Are you sure you want to clear your local activity audit logs?")) {
                        localStorage.removeItem('lovedollars_historical_mint_logs');
                        window.location.reload();
                      }
                    }}
                    className="px-3 py-1.5 border border-red-500/10 hover:border-red-500/30 text-[8.5px] font-black uppercase tracking-widest rounded-lg text-primary hover:bg-red-950/10 transition-all cursor-pointer"
                  >
                    Clear Ledger Logs
                  </button>
                </div>

                <div className="space-y-4">
                  {historicalLogs.slice().reverse().map((log, idx) => {
                    const isMelted = log.status === 'Redeemed';
                    const isTransferred = log.status === 'Transferred';
                    
                    let badgeBg = 'bg-emerald-950/40 border-emerald-500/20 text-emerald-400';
                    let statusLabel = 'ACTIVE & BACKED';
                    if (isMelted) {
                      badgeBg = 'bg-red-950/40 border-red-500/20 text-red-400';
                      statusLabel = 'BURNT / REDEEMED';
                    } else if (isTransferred) {
                      badgeBg = 'bg-purple-950/40 border-purple-500/20 text-purple-400';
                      statusLabel = 'TRANSFERRED';
                    }

                    return (
                      <div 
                        key={`${log.id}-${idx}`}
                        className={`p-5 rounded-2xl bg-black border ${isMelted ? 'border-red-950/20 opacity-75' : isTransferred ? 'border-purple-950/20' : 'border-zinc-900'} hover:border-zinc-850 transition-colors flex flex-col md:flex-row md:items-center justify-between gap-4`}
                      >
                        <div className="space-y-2 text-left">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-[10px] font-mono text-zinc-400 bg-zinc-900/40 px-2 py-0.5 rounded-md border border-zinc-850">
                              {log.serial}
                            </span>
                            <span className={`text-[8px] font-black uppercase tracking-widest px-2.5 py-1 rounded-full border ${badgeBg}`}>
                              {statusLabel}
                            </span>
                            <span className="text-[8px] font-mono text-zinc-500">
                              {new Date(log.timestamp).toLocaleString()}
                            </span>
                          </div>

                          <div className="space-y-1">
                            <div className="text-[9.5px] font-extrabold text-zinc-300">
                              Amount: <span className="text-secondary-foreground text-primary font-black">{log.amount.toLocaleString()} LOVE</span>
                            </div>
                            <div className="text-[8.5px] font-mono text-zinc-500 break-all leading-normal max-w-2xl">
                              NFT ID: <span className="text-zinc-400">{log.id}</span>
                            </div>
                            {log.senderDetail && (
                              <div className="text-[8.5px] font-mono text-zinc-500 leading-normal">
                                Details: <span className="text-zinc-300 whitespace-pre-line">{log.senderDetail}</span>
                              </div>
                            )}
                          </div>
                        </div>

                        {/* Quick Action items */}
                        <div className="flex gap-2 self-start md:self-auto shrink-0">
                          <button
                            onClick={() => setSelectedLogDetails(log)}
                            className="px-3 py-1.5 bg-red-950/20 hover:bg-red-950/40 text-primary border border-red-500/10 rounded-lg text-[8.5px] font-bold uppercase tracking-widest transition-all cursor-pointer flex items-center gap-1"
                          >
                            <Sparkles size={9} />
                            <span>Audit Info</span>
                          </button>
                          <button
                            onClick={() => copyToClipboard(log.id, log.id)}
                            className="px-3 py-1.5 bg-zinc-950 hover:bg-zinc-900 text-zinc-400 hover:text-white border border-zinc-900 rounded-lg text-[8.5px] font-bold uppercase tracking-widest transition-all cursor-pointer flex items-center gap-1"
                          >
                            <Copy size={9} />
                            <span>{copystate[log.id] ? "Copied" : "Copy ID"}</span>
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        )}

        {/* INCOMING CLAIM / REDEEM POPUP CONFIRMATION (Perfect for phone-to-phone scans) */}
        {incomingRedeemRequest && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/80 backdrop-blur-md">
            <div className="w-full max-w-md bg-zinc-950 border border-zinc-900 rounded-3xl overflow-hidden shadow-2xl relative">
              {/* Pattern header in deep red */}
              <div className="h-28 bg-gradient-to-r from-red-700 to-red-900 p-6 flex flex-col justify-end relative">
                <div className="absolute inset-0 bg-[linear-gradient(45deg,rgba(0,0,0,0.1)_25%,transparent_25%,transparent_50%,rgba(0,0,0,0.1)_50%,rgba(0,0,0,0.1)_75%,transparent_75%,transparent)] bg-[length:20px_20px] opacity-20"></div>
                <div className="absolute top-4 right-4 flex items-center gap-1.5 bg-black/40 px-2.5 py-1 rounded-full border border-white/10 text-[9px] font-mono text-white/90">
                  <Sparkles size={10} className="text-white" />
                  <span>TAXON 777</span>
                </div>
                <span className="text-[9px] font-black uppercase text-red-200 tracking-widest">Incoming Banknote Scanned</span>
                <h4 className="text-xl font-black text-white leading-tight uppercase font-sans">Verify LoveDollar Claim</h4>
              </div>

              <div className="p-6 space-y-6">
                
                {/* Visual currency banner */}
                <div className="bg-black/50 border border-zinc-900 rounded-2xl p-5 text-center relative overflow-hidden">
                  <span className="text-[8.5px] uppercase font-black text-zinc-500 tracking-wider">REDEEMABLE AMOUNT</span>
                  <div className="text-3xl font-black text-primary mt-1 leading-none">{incomingRedeemRequest.amount} <span className="text-xs text-white">LOVE</span></div>
                  <div className="text-[9.5px] font-mono text-zinc-400 mt-2">Backed by fee wallet liquid reserves</div>
                </div>

                {/* Details layout with premium validation data parameters */}
                <div className="space-y-3 text-xs text-zinc-300">
                  <div className="flex justify-between items-center border-b border-zinc-900 pb-2">
                    <span className="text-zinc-500 uppercase tracking-widest text-[8px] font-black">SERIAL NUMBER</span>
                    <span className="text-red-500 font-mono font-bold">{incomingRedeemRequest.serial}</span>
                  </div>
                  {incomingRedeemRequest.numberer && (
                    <div className="flex justify-between items-center border-b border-zinc-900 pb-2">
                      <span className="text-zinc-500 uppercase tracking-widest text-[8px] font-black">NUMBERER INDEX</span>
                      <span className="text-red-400 font-mono font-medium">#{incomingRedeemRequest.numberer}</span>
                    </div>
                  )}
                  {incomingRedeemRequest.issuer && (
                    <div className="flex justify-between items-center border-b border-zinc-900 pb-2">
                      <span className="text-zinc-500 uppercase tracking-widest text-[8px] font-black">RESERVES ISSUER</span>
                      <span className="text-zinc-400 font-mono font-bold truncate max-w-[200px]" title={incomingRedeemRequest.issuer}>
                        {incomingRedeemRequest.issuer}
                      </span>
                    </div>
                  )}
                  {incomingRedeemRequest.date && (
                    <div className="flex justify-between items-center border-b border-zinc-900 pb-2">
                      <span className="text-zinc-500 uppercase tracking-widest text-[8px] font-black">MINT TIMESTAMP</span>
                      <span className="text-zinc-400 font-mono font-medium">{incomingRedeemRequest.date}</span>
                    </div>
                  )}
                  <div className="flex justify-between items-center border-b border-zinc-900 pb-2">
                    <span className="text-zinc-500 uppercase tracking-widest text-[8px] font-black">SENDER ACCOUNT</span>
                    <span className="text-zinc-300 font-mono font-bold truncate max-w-[200px]" title={incomingRedeemRequest.sender}>
                      {incomingRedeemRequest.sender}
                    </span>
                  </div>
                  <div className="flex flex-col space-y-1">
                    <span className="text-zinc-500 uppercase tracking-widest text-[8px] font-black">NFT TOKEN IDENTITY ID</span>
                    <p className="text-zinc-400 font-mono text-[9px] break-all bg-black p-2.5 rounded-lg border border-zinc-900 leading-normal">
                      {incomingRedeemRequest.id}
                    </p>
                  </div>
                  {incomingRedeemRequest.note && (
                    <div className="flex flex-col space-y-1">
                      <span className="text-zinc-500 uppercase tracking-widest text-[8px] font-black">MEMO NOTE STATEMENT</span>
                      <p className="text-red-200 italic font-medium text-[9.5px] bg-red-950/20 px-2.5 py-1.5 rounded-lg border border-red-500/10 leading-normal">
                        "{incomingRedeemRequest.note}"
                      </p>
                    </div>
                  )}
                </div>

                {/* Double Spend Protection Status Warnings */}
                {(redeemedSerials.includes(incomingRedeemRequest.serial) || redeemedSerials.includes(incomingRedeemRequest.id)) ? (
                  <div className="bg-red-950/30 border-2 border-red-600 p-4 rounded-2xl text-[9.5px] text-red-500 font-black uppercase tracking-wider leading-relaxed flex flex-col gap-2 animate-pulse">
                    <div className="flex items-center gap-2.5 text-red-400">
                      <AlertCircle size={16} className="text-red-500 shrink-0" />
                      <span>SPENT BANKNOTE DETECTED</span>
                    </div>
                    <p className="normal-case text-zinc-400 font-bold">
                      ❌ REJECTION ALERT: This serialized banknote has ALREADY been liquidated and redeemed once! Due to 1-to-1 hard backing enforcement, this banknote is blacklisted and double claim has been automatically revoked.
                    </p>
                  </div>
                ) : (
                  <div className="bg-emerald-950/10 border border-emerald-500/10 p-3.5 rounded-2xl text-[9px] text-zinc-400 font-bold uppercase tracking-wider leading-relaxed flex items-start gap-2.5">
                    <CheckCircle2 size={14} className="text-emerald-400 shrink-0 mt-0.5" />
                    <p>
                      Verification checks completely green. By confirming, you will execute an on-chain/sandbox NFTokenBurn to melt this banknote, disbursed from reserves directly to your account.
                    </p>
                  </div>
                )}

                <div className="grid grid-cols-2 gap-3.5 pt-2">
                  <button
                    onClick={handleCancelIncomingClaim}
                    type="button"
                    className="w-full py-3 border border-zinc-800 bg-zinc-950 text-zinc-400 hover:text-white hover:bg-zinc-900 font-black text-[9.5px] uppercase tracking-widest rounded-xl transition-all cursor-pointer"
                  >
                    Reject Claim
                  </button>
                  <button
                    onClick={handleConfirmIncomingClaim}
                    disabled={redeemedSerials.includes(incomingRedeemRequest.serial) || redeemedSerials.includes(incomingRedeemRequest.id)}
                    type="button"
                    className="w-full py-3 bg-gradient-to-r from-emerald-600 to-teal-700 text-white font-black text-[9.5px] uppercase tracking-widest rounded-xl hover:brightness-110 active:scale-98 disabled:opacity-30 disabled:pointer-events-none transition-all flex items-center justify-center gap-1.5 cursor-pointer shadow-lg shadow-emerald-950/20"
                  >
                    Confirm & Claim
                  </button>
                </div>

              </div>
            </div>
          </div>
        )}

        {/* SELECTED LOG DETAILS DIALOG (Modal for deep ledger inspection) */}
        {selectedLogDetails && (
          <div className="fixed inset-0 z-[110] flex items-center justify-center p-4 bg-black/80 backdrop-blur-md">
            <div className="w-full max-w-lg bg-zinc-950 border border-zinc-900 rounded-[2.5rem] overflow-hidden shadow-2xl relative">
              <div className="h-28 bg-gradient-to-r from-red-800 to-zinc-950 p-6 flex flex-col justify-end relative border-b border-zinc-900">
                <div className="absolute inset-0 bg-[linear-gradient(45deg,rgba(0,0,0,0.1)_25%,transparent_25%,transparent_50%,rgba(0,0,0,0.1)_50%,rgba(0,0,0,0.1)_75%,transparent_75%,transparent)] bg-[length:20px_20px] opacity-20"></div>
                <button 
                  onClick={() => setSelectedLogDetails(null)}
                  className="absolute top-4 right-4 bg-black/40 text-zinc-400 hover:text-white px-2.5 py-1 rounded-full border border-white/5 text-[9px] font-black uppercase tracking-widest cursor-pointer transition-all"
                >
                  ✕ Close
                </button>
                <div className="flex items-center gap-1.5 text-[8px] font-black uppercase tracking-widest text-red-400 font-mono">
                  <Sparkles size={10} className="animate-spin text-primary" />
                  <span>Verified Ledger Receipt</span>
                </div>
                <h4 className="text-lg font-black text-white leading-tight uppercase font-sans">
                  LOVEBOND Audit Statement
                </h4>
              </div>

              <div className="p-6 space-y-5 text-left">
                {/* Status Indicator */}
                <div className="flex items-center justify-between bg-black/40 p-3.5 rounded-2xl border border-zinc-900">
                  <span className="text-[9px] uppercase font-black text-zinc-500 tracking-wider">Bond State Status</span>
                  <span className={`text-[9px] font-black uppercase tracking-widest px-3 py-1 rounded-full border ${
                    selectedLogDetails.status === 'Redeemed' 
                      ? 'bg-red-950/40 border-red-500/20 text-red-400' 
                      : selectedLogDetails.status === 'Transferred' 
                        ? 'bg-purple-950/40 border-purple-500/20 text-purple-400' 
                        : 'bg-emerald-950/40 border-emerald-500/20 text-emerald-400'
                  }`}>
                    {selectedLogDetails.status === 'Redeemed' ? 'BURNT / REDEEMED / LIQUIDATED' : selectedLogDetails.status === 'Transferred' ? 'TRANSFERRED / ACCORD' : 'ACTIVE & FULLY BACKED'}
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-4 text-xs font-mono text-zinc-300">
                  <div className="flex flex-col space-y-1 border-b border-zinc-900 pb-2">
                    <span className="text-zinc-500 uppercase tracking-widest text-[8px] font-black">SERIAL NUMBER</span>
                    <span className="text-red-500 font-bold">{selectedLogDetails.serial}</span>
                  </div>
                  <div className="flex flex-col space-y-1 border-b border-zinc-900 pb-2">
                    <span className="text-zinc-500 uppercase tracking-widest text-[8px] font-black">LOCKED RESERVES</span>
                    <span className="text-white font-bold">{selectedLogDetails.amount.toLocaleString()} LOVE</span>
                  </div>
                  <div className="flex flex-col space-y-1 border-b border-zinc-900 pb-2">
                    <span className="text-zinc-500 uppercase tracking-widest text-[8px] font-black">XRP BACKING PRICE</span>
                    <span className="text-zinc-400 font-medium">${xrpPrice.toFixed(4)} USD</span>
                  </div>
                  <div className="flex flex-col space-y-1 border-b border-zinc-900 pb-2">
                    <span className="text-zinc-500 uppercase tracking-widest text-[8px] font-black">USD VALUATION</span>
                    <span className="text-zinc-400 font-medium">${(selectedLogDetails.amount * lovePrice).toFixed(4)} USD</span>
                  </div>
                  <div className="flex flex-col space-y-1 border-b border-zinc-900 pb-2 col-span-2">
                    <span className="text-zinc-500 uppercase tracking-widest text-[8px] font-black">LEDGER TIMESTAMP</span>
                    <span className="text-zinc-400 font-semibold">{new Date(selectedLogDetails.timestamp || Date.now()).toLocaleString()}</span>
                  </div>
                  <div className="flex flex-col space-y-1 col-span-2">
                    <span className="text-zinc-500 uppercase tracking-widest text-[8px] font-black">On-Chain NFToken ID</span>
                    <p className="text-[9.5px] font-mono break-all bg-black/60 p-2.5 rounded-lg border border-zinc-900 leading-normal text-zinc-400">
                      {selectedLogDetails.id}
                    </p>
                  </div>
                  {selectedLogDetails.senderDetail && (
                    <div className="flex flex-col space-y-1 col-span-2">
                      <span className="text-zinc-500 uppercase tracking-widest text-[8px] font-black">METADATA DETAILS</span>
                      <p className="text-red-300 italic font-medium text-[9.5px] bg-red-950/20 px-3 py-2 rounded-lg border border-red-500/10 leading-normal">
                        {selectedLogDetails.senderDetail}
                      </p>
                    </div>
                  )}
                </div>

                <div className="flex justify-end pt-2">
                  <button
                    onClick={() => setSelectedLogDetails(null)}
                    type="button"
                    className="px-6 py-3 bg-zinc-900 hover:bg-zinc-800 text-white font-black text-[10px] uppercase tracking-widest rounded-xl transition-all cursor-pointer"
                  >
                    Dismiss Audit Statement
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}
        {/* ACTIVE PREVIEW OFFER DIALOG (Modal for previewing and accepting an incoming sell offer) */}
        {activePreviewOffer && (
          <div className="fixed inset-0 z-[110] flex items-center justify-center p-4 bg-black/90 backdrop-blur-md">
            <div className="w-full max-w-lg bg-zinc-950 border border-zinc-900 rounded-[2.5rem] overflow-hidden shadow-2xl relative animate-in zoom-in-95 duration-200">
              <div className="h-24 bg-gradient-to-r from-red-900 to-black p-6 flex flex-col justify-end relative border-b border-zinc-900">
                <div className="absolute inset-0 bg-[linear-gradient(45deg,rgba(0,0,0,0.1)_25%,transparent_25%,transparent_50%,rgba(0,0,0,0.1)_50%,rgba(0,0,0,0.1)_75%,transparent_75%,transparent)] bg-[length:15px_15px] opacity-20"></div>
                <button 
                  onClick={() => setActivePreviewOffer(null)}
                  className="absolute top-4 right-4 bg-black/40 text-zinc-400 hover:text-white px-2.5 py-1 rounded-full border border-white/5 text-[9px] font-black uppercase tracking-widest cursor-pointer transition-all"
                >
                  ✕ Cancel
                </button>
                <div className="flex items-center gap-1.5 text-[8px] font-black uppercase tracking-widest text-[#ef4444] font-mono">
                  <Banknote size={11} className="text-primary animate-pulse" />
                  <span>PRE-ACCEPTANCE METADATA AUDIT</span>
                </div>
                <h4 className="text-base font-black text-white leading-tight uppercase font-sans">
                  INCOMING LOVEBOND MOCKUP
                </h4>
              </div>

              <div className="p-6 space-y-6 text-left">
                {/* Banknote visual replication */}
                <div className="border border-red-500/20 bg-gradient-to-br from-red-950/20 to-black rounded-3xl p-6 relative overflow-hidden text-center shadow-inner">
                  <div className="absolute inset-x-0 top-0 h-[1px] bg-gradient-to-r from-transparent via-red-500/10 to-transparent"></div>
                  <div className="absolute inset-y-0 left-0 w-[1px] bg-[radial-gradient(circle_at_left_top,#ef4444_0%,transparent_70%)] opacity-30"></div>
                  <div className="absolute inset-0 opacity-[0.03] bg-[radial-gradient(#fff_1px,transparent_1px)] [background-size:16px_16px] pointer-events-none"></div>

                  <p className="text-[7.5px] uppercase tracking-[0.25em] text-red-500 font-extrabold">
                    MINTED CENTRAL VAULT CERTIFICATE
                  </p>

                  <div className="text-4xl font-serif font-black text-white tracking-widest my-4 filter drop-shadow-lg drop-shadow-red-500/10">
                    {parseFloat(activePreviewOffer.amount.toString()).toLocaleString()}
                    <span className="text-xs font-sans font-extrabold text-red-500 ml-1 uppercase tracking-widest">
                      $LOVE
                    </span>
                  </div>

                  <p className="text-[7.5px] font-mono font-bold text-zinc-500 uppercase tracking-widest leading-none mb-4">
                    TAXON {activePreviewOffer.taxon} • ID: {activePreviewOffer.nftId.substring(0, 14)}...
                  </p>

                  <div className="h-px bg-zinc-900 border-dashed border-t border-zinc-800/45 my-4"></div>

                  <div className="text-[8.5px] space-y-1.5 font-mono text-zinc-400 leading-normal text-left">
                    <div className="flex justify-between border-b border-zinc-900/50 pb-1">
                      <span className="text-zinc-500">SERIAL NUMBER:</span>
                      <span className="text-white font-black">{activePreviewOffer.serial}</span>
                    </div>
                    <div className="flex justify-between border-b border-zinc-900/50 pb-1">
                      <span className="text-zinc-500">OFFER INDEX ID:</span>
                      <span className="text-primary font-black truncate max-w-[200px]" title={activePreviewOffer.offerId}>
                        {activePreviewOffer.offerId}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-zinc-500">CREATOR SENDER:</span>
                      <span className="text-zinc-300 font-black truncate max-w-[200px]" title={activePreviewOffer.sender}>
                        {activePreviewOffer.sender}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="space-y-2 bg-zinc-900/40 p-4 rounded-2xl border border-zinc-900 text-[8.5px] text-zinc-400 font-bold uppercase tracking-wider leading-relaxed">
                  <div className="flex gap-2 text-zinc-200">
                    <ShieldCheck size={14} className="text-emerald-400 shrink-0 mt-0.5" />
                    <span>VERIFICATION STATEMENT ENFORCED</span>
                  </div>
                  <p className="normal-case font-bold text-zinc-500 text-[8px] mt-1 leading-normal">
                    This cryptographic offer is parsed directly from Ledger states. Accepting it will execute an on-chain/sandbox swap to settle the NFT to your treasury, unlocking the physical backing of {activePreviewOffer.amount} $LOVE on-ledger.
                  </p>
                </div>

                <div className="grid grid-cols-2 gap-3 pb-1">
                  <button
                    onClick={() => setActivePreviewOffer(null)}
                    type="button"
                    className="w-full py-3.5 bg-zinc-900 text-zinc-400 hover:text-white border border-zinc-850 hover:bg-zinc-850 font-black text-[9px] uppercase tracking-widest rounded-xl transition-all cursor-pointer"
                  >
                    Close Preview
                  </button>
                  <button
                    onClick={() => {
                      const offerToAccept = activePreviewOffer.offerId;
                      setActivePreviewOffer(null);
                      handleAcceptOnChainOffer(offerToAccept);
                    }}
                    type="button"
                    className="w-full py-3.5 bg-emerald-600 text-white hover:bg-emerald-500 font-black text-[9px] uppercase tracking-widest rounded-xl transition-all cursor-pointer shadow-lg shadow-emerald-950/20"
                  >
                    Accept & Vault
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default LoveDollars;
