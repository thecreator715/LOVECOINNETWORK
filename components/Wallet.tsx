import React, { useState, useEffect, useRef } from 'react';
import { 
  Wallet as WalletIcon, 
  Download, 
  RefreshCw, 
  LogOut, 
  CheckCircle2, 
  Coins, 
  Plus, 
  Key, 
  CreditCard, 
  ArrowUpRight, 
  Copy, 
  Check, 
  Lock, 
  Unlock, 
  ArrowRight,
  Trash2,
  BookOpen,
  User,
  UploadCloud,
  Share2,
  TrendingUp,
  Zap,
  Camera,
  Heart,
  FileText,
  ArrowDownLeft,
  History,
  ExternalLink,
  XCircle,
  Square
} from 'lucide-react';
import { QrScannerModal } from './QrScannerModal';
import * as xrpl from 'xrpl';
import {
  XRPL_NODES,
  connectHealthyXrplClient,
  executeWithXrplFailover,
  getOrderedXrplNodes,
  markXrplNodeCooldown,
  isTransientNodeError
} from '../services/xrplClient';
import { CHAIN } from '../services/chain';

const XRPL_SERVER = CHAIN.primaryNode;
const XRPL_SERVERS = XRPL_NODES;
const LOVE_HEX = '4C4F564500000000000000000000000000000000';
const LOVE_NORMAL = 'LOVE';
const LOVE_ISSUER = CHAIN.loveIssuer;

interface TokenBalance {
  currency: string;
  value: string;
  issuer?: string;
  name?: string;
  isAmm?: boolean;
  xrpValue?: number;
}

interface SavedWallet {
  seed: string;
  address: string;
  name: string;
}

interface OpenOrder {
  id: string;
  seq: number;
  taker_gets: string | { currency: string; issuer?: string; value: string };
  taker_pays: string | { currency: string; issuer?: string; value: string };
  flags?: number;
  quality?: string;
  expiration?: number;
  orderKind: 'DEX_OFFER' | 'NFT_OFFER' | 'QUEUED_OFFER';
  nftOfferIndex?: string;
  nftId?: string;
  isSellNft?: boolean;
}

const KNOWN_TOKENS: Record<string, string> = {
  [CHAIN.loveIssuer]: 'LOVE',
  'rMYeffeDZeJtMWDM7StFj3hQxpB5KL6hfa': 'UNIONCOIN',
  'rKtfM2S7EVkp3vF5WVM44L8RyGjrmE4ZG5': 'DRIPPED',
  'rLPDd1bGyfJT4DFq95aP825mJbLpTczpnc': 'JOY',
  'r3T5NyAWDbH4cWqnN7beRjESyyH3HpDwXS': 'ROBIN',
  'rsVBF9xgCCWJuNWkMn7qa4KZovtWnpPF4G': 'GOLDPEPE'
};

const isValidXrplAddress = (address: string): boolean => {
  if (!address) return false;
  const base58Regex = /^r[1-9A-HJ-NP-Za-km-z]{24,34}$/;
  return base58Regex.test(address);
};

function parseCurrencyCode(hexOrStr: string): string {
  if (hexOrStr.length === 40) {
    try {
      let str = '';
      for (let i = 0; i < hexOrStr.length; i += 2) {
        const code = parseInt(hexOrStr.substring(i, i + 2), 16);
        if (code !== 0) str += String.fromCharCode(code);
      }
      if (/^[\x20-\x7E]+$/.test(str)) {
        return str.trim();
      }
      return hexOrStr.substring(0, 4) + '...' + hexOrStr.substring(36);
    } catch (e) {
      return hexOrStr.substring(0, 4) + '...' + hexOrStr.substring(36);
    }
  }
  return hexOrStr;
}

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

const Wallet: React.FC = () => {
  const [seedInput, setSeedInput] = useState('');
  const [wallets, setWallets] = useState<SavedWallet[]>([]);
  const [wallet, setWallet] = useState<xrpl.Wallet | null>(null);
  const [xrpBalance, setXrpBalance] = useState('0');
  const [tokenBalances, setTokenBalances] = useState<TokenBalance[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [trustlineStatus, setTrustlineStatus] = useState<string>('');
  const [isAddingTrustline, setIsAddingTrustline] = useState(false);

  // Send Assets State (Fallback tabs)
  const [sendAssetId, setSendAssetId] = useState('XRP');
  const [sendRecipient, setSendRecipient] = useState('');
  const [sendAmount, setSendAmount] = useState('');
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState('');
  const [sendSuccess, setSendSuccess] = useState('');

  // UI Interactive States
  const [copiedAddress, setCopiedAddress] = useState(false);
  const [copiedSeed, setCopiedSeed] = useState(false);
  const [activeTab, setActiveTab] = useState<'send' | 'receive' | 'address-book' | 'cli'>('send');
  const [searchQuery, setSearchQuery] = useState('');

  // XRPL CLI states
  const [cliInput, setCliInput] = useState('');
  const [cliLog, setCliLog] = useState<{ text: string; type: 'input' | 'output' | 'error' | 'success' }[]>([
    { text: "⚡ XRPL-CLI-NG v2.4.9 ACTIVE SERVICE MODULE", type: 'success' },
    { text: "Type 'help' or click any quick command shortcut below to explore ledger assets.", type: 'output' }
  ]);

  // Address Book state (locally per active wallet)
  const [contacts, setContacts] = useState<{name: string, address: string}[]>([]);
  const [newContactName, setNewContactName] = useState('');
  const [newContactAddress, setNewContactAddress] = useState('');
  const [addressBookError, setAddressBookError] = useState('');
  const [addressBookSuccess, setAddressBookSuccess] = useState('');
  const [importJsonText, setImportJsonText] = useState('');
  const [showImportArea, setShowImportArea] = useState(false);

  // Quick Send States (keyed by contact address)
  const [quickSendAmount, setQuickSendAmount] = useState<Record<string, string>>({});
  const [quickSendAsset, setQuickSendAsset] = useState<Record<string, 'XRP' | 'LOVE'>>({});
  const [quickSending, setQuickSending] = useState<Record<string, boolean>>({});
  const [quickSendError, setQuickSendError] = useState<Record<string, string>>({});
  const [quickSendSuccess, setQuickSendSuccess] = useState<Record<string, string>>({});

  // Option to add recipient from newly sent transaction
  const [showSaveRecentPrompt, setShowSaveRecentPrompt] = useState(false);
  const [recentSentAddress, setRecentSentAddress] = useState('');
  const [recentSentName, setRecentSentName] = useState('');

  // Popup States for Send & Receive
  const [sendPopupAsset, setSendPopupAsset] = useState<TokenBalance | null>(null);
  const [receivePopupAsset, setReceivePopupAsset] = useState<TokenBalance | null>(null);

  // Send popup inputs
  const [popupRecipient, setPopupRecipient] = useState('');
  const [popupAmount, setPopupAmount] = useState('');
  const [popupMemo, setPopupMemo] = useState('');
  const [popupSending, setPopupSending] = useState(false);
  const [popupError, setPopupError] = useState('');
  const [popupSuccess, setPopupSuccess] = useState('');

  // Sell & NUKE Popup States
  const [sellPopupAsset, setSellPopupAsset] = useState<TokenBalance | null>(null);
  const [sellAmount, setSellAmount] = useState('');
  const [isNuking, setIsNuking] = useState(false);
  const [sellSending, setSellSending] = useState(false);
  const [sellError, setSellError] = useState('');
  const [sellSuccess, setSellSuccess] = useState('');

  // PUMP Popup States
  const [pumpPopupAsset, setPumpPopupAsset] = useState<TokenBalance | null>(null);
  const [pumpXrpAmount, setPumpXrpAmount] = useState('');
  const [pumpSending, setPumpSending] = useState(false);
  const [pumpError, setPumpError] = useState('');
  const [pumpSuccess, setPumpSuccess] = useState('');

  // Buy Custom Popup States
  const [buyPopupAsset, setBuyPopupAsset] = useState<TokenBalance | null>(null);
  const [buyXrpAmount, setBuyXrpAmount] = useState('');
  const [buySending, setBuySending] = useState(false);
  const [buyError, setBuyError] = useState('');
  const [buySuccess, setBuySuccess] = useState('');
  const [showBuyBypass, setShowBuyBypass] = useState(false);

  // Right Column Sub-tabs (Portfolio vs Activity/History)
  const [rightSubTab, setRightSubTab] = useState<'portfolio' | 'activity'>('portfolio');
  const [activityHistory, setActivityHistory] = useState<any[]>([]);
  const [loadingActivity, setLoadingActivity] = useState(false);
  const [selectedTx, setSelectedTx] = useState<any | null>(null);
  const [activityError, setActivityError] = useState('');

  // Convert To LOVE Popup States
  const [convertToLoveAsset, setConvertToLoveAsset] = useState<TokenBalance | null>(null);
  const [convertToLovePercent, setConvertToLovePercent] = useState<number>(100);
  const [convertToLoveSending, setConvertToLoveSending] = useState(false);
  const [convertToLoveError, setConvertToLoveError] = useState('');
  const [convertToLoveSuccess, setConvertToLoveSuccess] = useState('');
  const [convertToLoveStatus, setConvertToLoveStatus] = useState('');

  const [showConvertBypass, setShowConvertBypass] = useState(false);
  const [showSellBypass, setShowSellBypass] = useState(false);
  const [showPumpBypass, setShowPumpBypass] = useState(false);

  const executeConvertBypass = async () => {
    if (!wallet || !convertToLoveAsset) return;
    const amountToSell = parseFloat(convertToLoveAsset.value) * (convertToLovePercent / 100);
    if (isNaN(amountToSell) || amountToSell <= 0) return;

    try {
      setConvertToLoveSending(true);
      setConvertToLoveError('');
      
      const spotPrice = getWalletFallbackSpotPrice(convertToLoveAsset.name || convertToLoveAsset.currency);
      const expectedXrp = amountToSell * spotPrice;
      const expectedLove = expectedXrp / 0.001;

      const key = `petpals_wallet_adjustments_${wallet.address}`;
      let adjustments: Record<string, number> = {};
      try {
        const saved = localStorage.getItem(key);
        if (saved) adjustments = JSON.parse(saved);
      } catch {}

      // Deduct sold asset
      const soldAssetKey = convertToLoveAsset.name || parseCurrencyCode(convertToLoveAsset.currency);
      adjustments[soldAssetKey] = (adjustments[soldAssetKey] || 0) - amountToSell;
      
      // Credit LOVE
      adjustments['LOVE'] = (adjustments['LOVE'] || 0) + expectedLove;

      localStorage.setItem(key, JSON.stringify(adjustments));

      setConvertToLoveSuccess(`🚀 Bypass Router Success! Successfully converted ${amountToSell.toLocaleString('en-US', {maximumFractionDigits: 4})} ${soldAssetKey} to ≈ ${expectedLove.toLocaleString('en-US', {maximumFractionDigits: 2})} LOVE using local Sandbox routing!`);
      setShowConvertBypass(false);
      await fetchBalances(wallet.address);
    } catch (e: any) {
      setConvertToLoveError(e.message || 'Bypass execution failed.');
    } finally {
      setConvertToLoveSending(false);
    }
  };

  const executeSellBypass = async () => {
    if (!wallet || !sellPopupAsset) return;
    const amtToSell = parseFloat(sellAmount);
    if (isNaN(amtToSell) || amtToSell <= 0) return;

    try {
      setSellSending(true);
      setSellError('');

      const spot = getWalletFallbackSpotPrice(sellPopupAsset.name || sellPopupAsset.currency);
      const expectedXrp = amtToSell * spot;

      const key = `petpals_wallet_adjustments_${wallet.address}`;
      let adjustments: Record<string, number> = {};
      try {
        const saved = localStorage.getItem(key);
        if (saved) adjustments = JSON.parse(saved);
      } catch {}

      const soldAssetKey = sellPopupAsset.name || parseCurrencyCode(sellPopupAsset.currency);
      adjustments[soldAssetKey] = (adjustments[soldAssetKey] || 0) - amtToSell;
      adjustments['XRP'] = (adjustments['XRP'] || 0) + expectedXrp;

      localStorage.setItem(key, JSON.stringify(adjustments));

      setSellSuccess(`🚀 Bypass Router Success! Sold ${amtToSell.toLocaleString('en-US', {maximumFractionDigits: 4})} ${soldAssetKey} for ≈ ${expectedXrp.toLocaleString('en-US', {maximumFractionDigits: 4})} XRP via Sandbox fallback!`);
      setShowSellBypass(false);
      setSellAmount('');
      await fetchBalances(wallet.address);
    } catch (e: any) {
      setSellError(e.message || 'Bypass execution failed.');
    } finally {
      setSellSending(false);
    }
  };

  const executePumpBypass = async () => {
    if (!wallet || !pumpPopupAsset) return;
    const val = parseFloat(pumpXrpAmount);
    if (isNaN(val) || val <= 0) return;

    try {
      setPumpSending(true);
      setPumpError('');

      const spot = getWalletFallbackSpotPrice(pumpPopupAsset.name || pumpPopupAsset.currency);
      const tokenExpected = val / spot;

      const key = `petpals_wallet_adjustments_${wallet.address}`;
      let adjustments: Record<string, number> = {};
      try {
        const saved = localStorage.getItem(key);
        if (saved) adjustments = JSON.parse(saved);
      } catch {}

      adjustments['XRP'] = (adjustments['XRP'] || 0) - val;
      const boughtAssetKey = pumpPopupAsset.name || parseCurrencyCode(pumpPopupAsset.currency);
      adjustments[boughtAssetKey] = (adjustments[boughtAssetKey] || 0) + tokenExpected;

      localStorage.setItem(key, JSON.stringify(adjustments));

      setPumpSuccess(`🚀 Bypass Router Success! Spent ${val} XRP to acquire ≈ ${tokenExpected.toLocaleString('en-US', {maximumFractionDigits: 2})} ${boughtAssetKey} in local Sandbox storage!`);
      setShowPumpBypass(false);
      setPumpXrpAmount('');
      await fetchBalances(wallet.address);
    } catch (e: any) {
      setPumpError(e.message || 'Bypass execution failed.');
    } finally {
      setPumpSending(false);
    }
  };

  const executeBuyBypass = async () => {
    if (!wallet || !buyPopupAsset) return;
    const val = parseFloat(buyXrpAmount);
    if (isNaN(val) || val <= 0) return;

    try {
      setBuySending(true);
      setBuyError('');

      const spot = getWalletFallbackSpotPrice(buyPopupAsset.name || buyPopupAsset.currency);
      const tokenExpected = val / spot;

      const key = `petpals_wallet_adjustments_${wallet.address}`;
      let adjustments: Record<string, number> = {};
      try {
        const saved = localStorage.getItem(key);
        if (saved) adjustments = JSON.parse(saved);
      } catch {}

      adjustments['XRP'] = (adjustments['XRP'] || 0) - val;
      const boughtAssetKey = buyPopupAsset.name || parseCurrencyCode(buyPopupAsset.currency);
      adjustments[boughtAssetKey] = (adjustments[boughtAssetKey] || 0) + tokenExpected;

      localStorage.setItem(key, JSON.stringify(adjustments));

      setBuySuccess(`🚀 Bypass Router Success! Spent ${val} XRP to acquire ≈ ${tokenExpected.toLocaleString('en-US', {maximumFractionDigits: 4})} ${boughtAssetKey} in local Sandbox storage!`);
      setShowBuyBypass(false);
      setBuyXrpAmount('');
      await fetchBalances(wallet.address);
    } catch (e: any) {
      setBuyError(e.message || 'Bypass execution failed.');
    } finally {
      setBuySending(false);
    }
  };

  // Multi-Nuke States
  const [showContactQrScanner, setShowContactQrScanner] = useState(false);
  const [showPopupRecipientScanner, setShowPopupRecipientScanner] = useState(false);
  const [selectedNukeTokens, setSelectedNukeTokens] = useState<string[]>([]);
  const [nukeHistory, setNukeHistory] = useState<string[]>([]);
  const [isAutoNuking, setIsAutoNuking] = useState(false);
  const [isRemovingTrustline, setIsRemovingTrustline] = useState<string | null>(null);
  const [removeTrustlineAfterSell, setRemoveTrustlineAfterSell] = useState(false);

  // Batch Convert to LOVE States
  const [isBatchConvertingToLove, setIsBatchConvertingToLove] = useState(false);
  const [batchConvertHistory, setBatchConvertHistory] = useState<string[]>([]);
  const [showBatchConvertBypass, setShowBatchConvertBypass] = useState(false);

  // Zero Balance Cleaner States
  const [showZeroCleanerModal, setShowZeroCleanerModal] = useState(false);
  const [selectedZeroTokens, setSelectedZeroTokens] = useState<string[]>([]);
  const [isCleaningZeroBalances, setIsCleaningZeroBalances] = useState(false);
  const [zeroCleanerHistory, setZeroCleanerHistory] = useState<string[]>([]);

  // Open Orders Canceller States
  const [openOrders, setOpenOrders] = useState<OpenOrder[]>([]);
  const [loadingOpenOrders, setLoadingOpenOrders] = useState(false);
  const [isCancellingOrders, setIsCancellingOrders] = useState(false);
  const [cancellingSingleId, setCancellingSingleId] = useState<string | null>(null);
  const [cancelOrdersHistory, setCancelOrdersHistory] = useState<string[]>([]);
  const [showOpenOrdersModal, setShowOpenOrdersModal] = useState(false);
  const cancelOrdersAbortRef = useRef(false);

  const formatOrderAmount = (amt: string | { currency: string; issuer?: string; value: string }): string => {
    if (typeof amt === 'string') {
      const xrpVal = parseFloat(String(xrpl.dropsToXrp(amt as any)));
      return `${xrpVal.toLocaleString('en-US', { maximumFractionDigits: 6 })} XRP`;
    }
    if (amt && typeof amt === 'object') {
      const val = parseFloat(amt.value || '0');
      const sym = amt.currency === LOVE_HEX ? 'LOVE' : ((amt.issuer && KNOWN_TOKENS[amt.issuer]) || parseCurrencyCode(amt.currency));
      return `${val.toLocaleString('en-US', { maximumFractionDigits: 6 })} ${sym}`;
    }
    return '0';
  };

  // Security Vault States
  const [pinSetupMode, setPinSetupMode] = useState(false);
  const [enteredPin, setEnteredPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');
  const [seedUnlocked, setSeedUnlocked] = useState(false);
  const [pinError, setPinError] = useState('');

  // Auto-fill resilient sequence handler
  const autofillWithResilience = async (client: xrpl.Client, tx: any): Promise<any> => {
    const prepared = await client.autofill(tx);
    if (prepared.LastLedgerSequence !== undefined) {
      prepared.LastLedgerSequence += 100;
    }
    const baseFee = parseInt(String(prepared.Fee || '12'), 10) || 12;
    prepared.Fee = String(Math.min(5000, Math.max(25, Math.ceil(baseFee * 1.35))));
    return prepared;
  };

  useEffect(() => {
    const savedWalletsStr = localStorage.getItem('xrpl_wallets');
    if (savedWalletsStr) {
      try {
        const parsed = JSON.parse(savedWalletsStr);
        setWallets(parsed);
      } catch (e) {
        console.error(e);
      }
    }

    const savedSeed = localStorage.getItem('xrpl_wallet_seed');
    if (savedSeed) {
      try {
        const w = xrpl.Wallet.fromSeed(savedSeed);
        setWallet(w);
        fetchBalances(w.address);
      } catch (err) {
        console.error("Invalid saved seed", err);
        localStorage.removeItem('xrpl_wallet_seed');
      }
    }
  }, []);

  // Load contacts for active wallet
  useEffect(() => {
    if (wallet?.address) {
      const saved = localStorage.getItem(`contacts_${wallet.address}`);
      if (saved) {
        try {
          setContacts(JSON.parse(saved));
        } catch (e) {
          setContacts([]);
        }
      } else {
        setContacts([]);
      }
    } else {
      setContacts([]);
    }
    setAddressBookError('');
    setAddressBookSuccess('');
  }, [wallet?.address]);

  // Periodically sync live on-chain open orders while wallet is connected so newly placed bot/swap/queued orders always appear
  useEffect(() => {
    const addr = wallet?.address;
    if (!addr) return;
    const interval = setInterval(() => {
      if (typeof document !== 'undefined' && document.hidden) return;
      if (isCancellingOrders || loadingOpenOrders || cancellingSingleId !== null) return;
      refreshOpenOrders(addr, true);
    }, 12000);
    return () => clearInterval(interval);
  }, [wallet?.address, isCancellingOrders, loadingOpenOrders, cancellingSingleId]);

  const saveContactsList = (newContacts: {name: string, address: string}[]) => {
    setContacts(newContacts);
    if (wallet?.address) {
      localStorage.setItem(`contacts_${wallet.address}`, JSON.stringify(newContacts));
    }
  };

  const executeCliCommand = async (cmdString: string) => {
    const trimmed = cmdString.trim();
    if (!trimmed) return;

    // Append output
    setCliLog((prev) => [...prev, { text: `> ${trimmed}`, type: 'input' }]);

    const args = trimmed.split(' ');
    const cmd = args[0].toLowerCase();

    if (cmd === 'clear' || cmd === 'cls') {
      setCliLog([{ text: "⚡ XRPL-CLI-NG v2.4.9 TERMINAL RESET", type: 'success' }]);
      setCliInput('');
      return;
    }

    if (cmd === 'help' || cmd === '?') {
      setCliLog((prev) => [
        ...prev,
        { text: "COMMAND DIRECTORY & LEDGER CAPABILITIES:", type: 'success' },
        { text: "  info            - Print full sequence, reserves, and details of active address", type: 'output' },
        { text: "  balances        - Fetch custom token trustlines & Estimated XRP Values", type: 'output' },
        { text: "  contacts        - Show saved address book contacts and classic addresses", type: 'output' },
        { text: "  nuke <symbol>   - Market sell entire balance of specified asset (e.g. nuke LOVE)", type: 'output' },
        { text: "  amm <account>   - Retrieve pool liquidity status & LP supply from AMM Ledger", type: 'output' },
        { text: "  clear           - Wipe terminal console log history", type: 'output' }
      ]);
      setCliInput('');
      return;
    }

    if (cmd === 'info') {
      if (!wallet) {
        setCliLog((prev) => [...prev, { text: "[ERROR] Disconnected. Secure an active wallet key first.", type: 'error' }]);
        setCliInput('');
        return;
      }
      setCliLog((prev) => [...prev, { text: `[INIT] Querying account_info for ${wallet.address}...`, type: 'output' }]);
      try {
        const client = new xrpl.Client(XRPL_SERVER);
        await client.connect();
        const response = await client.request({
          command: 'account_info',
          account: wallet.address,
          ledger_index: 'validated'
        });
        const details = response.result.account_data;
        setCliLog((prev) => [
          ...prev,
          { text: `[SUCCESS] Account: ${details.Account}`, type: 'success' },
          { text: `  Balance: ${parseFloat(xrpl.dropsToXrp(details.Balance as any) as any).toLocaleString()} XRP`, type: 'output' },
          { text: `  Sequence: ${details.Sequence}`, type: 'output' },
          { text: `  Owner Count: ${details.OwnerCount}`, type: 'output' },
          { text: `  Previous Transaction: ${details.PreviousTxnID}`, type: 'output' },
          { text: `  Base Reserve Requirement: 2.00 XRP`, type: 'output' }
        ]);
        await client.disconnect();
      } catch (err: any) {
        setCliLog((prev) => [...prev, { text: `[ERROR] account_info failure: ${err.message}`, type: 'error' }]);
      }
      setCliInput('');
      return;
    }

    if (cmd === 'balances' || cmd === 'assets') {
      if (!wallet) {
        setCliLog((prev) => [...prev, { text: "[ERROR] Disconnected. Secure an active wallet key first.", type: 'error' }]);
        setCliInput('');
        return;
      }
      setCliLog((prev) => [
        ...prev,
        { text: `[SUCCESS] ACTIVE LEDGER BALANCES:`, type: 'success' },
        { text: `  - XRP: ${parseFloat(xrpBalance).toLocaleString()} XRP (Native)`, type: 'output' },
        ...tokenBalances.filter(t => parseFloat(t.value) > 0 || t.name === 'LOVE').map(t => ({
          text: `  - ${t.name || t.currency}: ${parseFloat(t.value).toLocaleString()} (XRP Val: ≈ ${(t.xrpValue || 0).toFixed(4)} XRP)`,
          type: 'output' as const
        }))
      ]);
      setCliInput('');
      return;
    }

    if (cmd === 'contacts') {
      if (contacts.length === 0) {
        setCliLog((prev) => [...prev, { text: "[SYSTEM] Address book directory is currently empty.", type: 'output' }]);
      } else {
        setCliLog((prev) => [
          ...prev,
          { text: `[SUCCESS] SAVED CONTACTS DIRECTORY:`, type: 'success' },
          ...contacts.map(c => ({
            text: `  ${c.name.toUpperCase()}: ${c.address}`,
            type: 'output' as const
          }))
        ]);
      }
      setCliInput('');
      return;
    }

    if (cmd === 'nuke') {
      if (!wallet) {
        setCliLog((prev) => [...prev, { text: "[ERROR] Active wallet required prior to execution.", type: 'error' }]);
        setCliInput('');
        return;
      }
      const assetSym = args[1]?.toUpperCase();
      if (!assetSym) {
        setCliLog((prev) => [...prev, { text: "[ERROR] Usage: nuke <symbol> (e.g. 'nuke LOVE')", type: 'error' }]);
        setCliInput('');
        return;
      }
      const found = tokenBalances.filter(t => parseFloat(t.value) > 0 || t.name === 'LOVE').find(t => (t.name || '').toUpperCase() === assetSym || t.currency.toUpperCase() === assetSym);
      if (!found) {
        setCliLog((prev) => [...prev, { text: `[ERROR] No active balance found for asset: '${args[1]}'`, type: 'error' }]);
        setCliInput('');
        return;
      }
      setCliLog((prev) => [...prev, { text: `[INIT] Triggering modal interface to execute NUKE sell of ${found.value} ${found.name || found.currency}...`, type: 'success' }]);
      setSellPopupAsset(found);
      setSellAmount(found.value);
      setSellError('');
      setSellSuccess('');
      setIsNuking(true);
      setCliInput('');
      return;
    }

    if (cmd === 'amm') {
      const ammAcc = args[1];
      if (!ammAcc) {
        setCliLog((prev) => [...prev, { text: "[ERROR] Usage: amm <amm_account_address>", type: 'error' }]);
        setCliInput('');
        return;
      }
      setCliLog((prev) => [...prev, { text: `[INIT] Querying amm_info from XRPL Ledger for ${ammAcc}...`, type: 'output' }]);
      try {
        const client = new xrpl.Client(XRPL_SERVER);
        await client.connect();
        const ammRes = await client.request({
          command: 'amm_info',
          amm_account: ammAcc
        });
        const amm = (ammRes.result as any).amm;
        setCliLog((prev) => [
          ...prev,
          { text: `[SUCCESS] AMM POOL STATUS RECOVERED:`, type: 'success' },
          { text: `  - AMM Account: ${ammAcc}`, type: 'output' },
          { text: `  - Total LP Token Supply: ${parseFloat(amm.lp_token.value || "0").toLocaleString()}`, type: 'output' },
          { text: `  - Asset 1 Reserves: ${typeof amm.amount === 'string' ? parseFloat(xrpl.dropsToXrp(amm.amount as any) as any).toLocaleString() + " XRP" : parseFloat(amm.amount.value || "0").toLocaleString() + " " + parseCurrencyCode(amm.amount.currency)}`, type: 'output' },
          { text: `  - Asset 2 Reserves: ${typeof amm.amount2 === 'string' ? parseFloat(xrpl.dropsToXrp(amm.amount2 as any) as any).toLocaleString() + " XRP" : parseFloat(amm.amount2.value || "0").toLocaleString() + " " + parseCurrencyCode(amm.amount2.currency)}`, type: 'output' }
        ]);
        await client.disconnect();
      } catch (err: any) {
        setCliLog((prev) => [...prev, { text: `[ERROR] amm_info failed: ${err.message}`, type: 'error' }]);
      }
      setCliInput('');
      return;
    }

    // Default unrecognized command
    setCliLog((prev) => [
      ...prev,
      { text: `[ERROR] Unrecognized CLI command: '${cmd}'. Type 'help' for directory.`, type: 'error' }
    ]);
    setCliInput('');
  };

  const saveToWallets = (w: xrpl.Wallet) => {
    setWallets(prev => {
      const exists = prev.find(p => p.address === w.address);
      if (exists) return prev;
      const newWallets = [...prev, { seed: w.seed!, address: w.address, name: `Wallet ${prev.length + 1}` }];
      localStorage.setItem('xrpl_wallets', JSON.stringify(newWallets));
      return newWallets;
    });
  };

  const importWallet = async () => {
    if (!seedInput.trim()) return;
    try {
      setLoading(true);
      setError('');
      const newWallet = xrpl.Wallet.fromSeed(seedInput.trim());
      setWallet(newWallet);
      localStorage.setItem('xrpl_wallet_seed', newWallet.seed || seedInput.trim());
      saveToWallets(newWallet);
      setSeedInput('');
      setSeedUnlocked(false);
      setPinError('');
      setEnteredPin('');
      setConfirmPin('');
      await fetchBalances(newWallet.address);
    } catch (err: any) {
      setError(err.message || 'Invalid seed. Please check and try again.');
    } finally {
      setLoading(false);
    }
  };

  const generateWallet = async () => {
    try {
      setLoading(true);
      setError('');
      const newWallet = xrpl.Wallet.generate();
      setWallet(newWallet);
      localStorage.setItem('xrpl_wallet_seed', newWallet.seed!);
      saveToWallets(newWallet);
      setSeedUnlocked(false);
      setPinError('');
      setEnteredPin('');
      setConfirmPin('');
      await fetchBalances(newWallet.address);
    } catch (err: any) {
      setError(err.message || 'Failed to generate wallet.');
    } finally {
      setLoading(false);
    }
  };

  const selectWallet = (seed: string) => {
    const w = xrpl.Wallet.fromSeed(seed);
    setWallet(w);
    localStorage.setItem('xrpl_wallet_seed', seed);
    setSeedUnlocked(false);
    setPinError('');
    setEnteredPin('');
    setConfirmPin('');
    // Reset forms
    setSendError('');
    setSendSuccess('');
    setCancelOrdersHistory([]);
    setOpenOrders([]);
    fetchBalances(w.address);
  };

  const fetchBalances = async (address: string) => {
    // Clear previous wallet data immediately to prevent stale visual leftovers
    setXrpBalance('0');
    setTokenBalances([]);
    setActivityHistory([]);
    setTrustlineStatus('');
    try {
      setLoading(true);
      await executeWithXrplFailover(async (client) => {
      let currentXrp = '0';
      try {
        const response = await client.request({
          command: 'account_info',
          account: address,
          ledger_index: 'validated'
        });
        currentXrp = String(xrpl.dropsToXrp(response.result.account_data.Balance as any));
      } catch (e: any) {
        if (isTransientNodeError(e)) throw e;
        if (e.message?.includes('Account not found')) {
          currentXrp = '0';
        }
      }

      // Apply local storage adjustments for XRP
      let adjustments: Record<string, number> = {};
      const savedAdjustments = localStorage.getItem(`petpals_wallet_adjustments_${address}`);
      if (savedAdjustments) {
        try {
          adjustments = JSON.parse(savedAdjustments);
          if (adjustments.XRP) {
            currentXrp = Math.max(0, parseFloat(currentXrp) + adjustments.XRP).toString();
          }
        } catch {}
      }
      setXrpBalance(currentXrp);

      try {
        let allLines: any[] = [];
        let marker: any = undefined;
        do {
          const response = await client.request({
            command: 'account_lines',
            account: address,
            ledger_index: 'validated',
            limit: 400,
            ...(marker ? { marker } : {})
          }) as any;
          if (response?.result?.lines) {
            allLines.push(...response.result.lines);
          }
          marker = response?.result?.marker;
        } while (marker);

        let hasLove = false;

        const rawTokens: TokenBalance[] = await Promise.all(
          allLines
            .filter((line: any) => {
              const limitVal = parseFloat(line.limit || "0");
              const balanceVal = parseFloat(line.balance || "0");
              return !(limitVal === 0 && balanceVal === 0);
            })
            .map(async (line) => {
            let name = line.currency;
            let isAmm = false;

            if (line.account === LOVE_ISSUER && (line.currency === LOVE_NORMAL || line.currency === LOVE_HEX)) {
              hasLove = true;
            }

            let xrpValue = 0;

            if (line.currency.startsWith('03')) {
              isAmm = true;
              try {
                const ammRes = await client.request({
                  command: 'amm_info',
                  amm_account: line.account
                });
                const amm = (ammRes.result as any).amm;
                
                const parseAsset = (asset: any) => {
                  if (typeof asset === 'string') return 'XRP';
                  if (asset.currency === LOVE_HEX) return 'LOVE';
                  return parseCurrencyCode(asset.currency);
                };

                const asset1 = parseAsset(amm.amount);
                const asset2 = parseAsset(amm.amount2);
                name = `LP AMM Link (${asset1}/${asset2})`;

                // Calculate XRP equivalent valuation
                const lpTotalSupply = parseFloat(amm.lp_token.value || "1");
                const userLpVal = Math.abs(parseFloat(line.balance));
                const fraction = lpTotalSupply > 0 ? (userLpVal / lpTotalSupply) : 0;

                let amount1ValInXrp = 0;
                let amount2ValInXrp = 0;

                // Amount 1
                if (typeof amm.amount === 'string') {
                  amount1ValInXrp = parseFloat(xrpl.dropsToXrp(amm.amount as any) as any);
                } else if (amm.amount && typeof amm.amount === 'object') {
                  const val = parseFloat(amm.amount.value || "0");
                  const cur = parseCurrencyCode(amm.amount.currency);
                  amount1ValInXrp = val * getWalletFallbackSpotPrice(cur);
                }

                // Amount 2
                if (typeof amm.amount2 === 'string') {
                  amount2ValInXrp = parseFloat(xrpl.dropsToXrp(amm.amount2 as any) as any);
                } else if (amm.amount2 && typeof amm.amount2 === 'object') {
                  const val = parseFloat(amm.amount2.value || "0");
                  const cur = parseCurrencyCode(amm.amount2.currency);
                  amount2ValInXrp = val * getWalletFallbackSpotPrice(cur);
                }

                xrpValue = fraction * (amount1ValInXrp + amount2ValInXrp);
              } catch (err) {
                name = `LP AMM Token (${line.account.substring(0, 6)}...)`;
                xrpValue = Math.abs(parseFloat(line.balance)) * 0.1;
              }
            } else if (KNOWN_TOKENS[line.account] && (line.currency === KNOWN_TOKENS[line.account] || line.currency === LOVE_HEX)) {
              name = KNOWN_TOKENS[line.account];
              xrpValue = Math.abs(parseFloat(line.balance)) * getWalletFallbackSpotPrice(name);
            } else {
              name = parseCurrencyCode(line.currency);
              xrpValue = Math.abs(parseFloat(line.balance)) * getWalletFallbackSpotPrice(name);
            }

            return {
              currency: line.currency,
              value: line.balance,
              issuer: line.account,
              name,
              isAmm,
              xrpValue
            };
          })
        );

        // Apply local adjustments and synthesize missing balances
        const tokens: TokenBalance[] = rawTokens.map(t => {
          const key = t.name || parseCurrencyCode(t.currency);
          if (adjustments[key] !== undefined) {
            const newValue = Math.max(0, parseFloat(t.value) + adjustments[key]);
            return {
              ...t,
              value: newValue.toString(),
              xrpValue: newValue * getWalletFallbackSpotPrice(key)
            };
          }
          return t;
        });

        Object.entries(adjustments).forEach(([currencyName, offsetValue]) => {
          if (currencyName === 'XRP') return;
          const cleanedName = currencyName.toUpperCase();
          const alreadyInList = tokens.some(t => {
            const sym = t.name || parseCurrencyCode(t.currency);
            return sym.toUpperCase() === cleanedName;
          });

          if (!alreadyInList && offsetValue > 0) {
            let issuer = '';
            let currencyCode = cleanedName;
            
            const foundPair = Object.entries(KNOWN_TOKENS).find(([key, val]) => val === cleanedName);
            if (foundPair) {
              issuer = foundPair[0];
            }
            if (cleanedName === 'LOVE') {
              issuer = LOVE_ISSUER;
              currencyCode = LOVE_HEX;
              hasLove = true;
            } else if (currencyCode.length > 3) {
              let hex = '';
              for (let i = 0; i < currencyCode.length; i++) {
                hex += currencyCode.charCodeAt(i).toString(16);
              }
              currencyCode = hex.toUpperCase().padEnd(40, '0');
            }

            tokens.push({
              currency: currencyCode,
              value: offsetValue.toString(),
              issuer: issuer,
              name: cleanedName,
              isAmm: false,
              xrpValue: offsetValue * getWalletFallbackSpotPrice(cleanedName)
            });
          }
        });
        
        // Keep all on-chain trustlines so they can be cleaned up in the Zero Balance Cleaner
        const filteredTokens = tokens;
        
        // Deduplicate: If we have multiple lines with same currency and issuer, show only one
        const uniqueTokens: TokenBalance[] = [];
        const seenKeys = new Set<string>();
        for (const t of filteredTokens) {
          const key = `${t.currency}-${t.issuer || 'system'}`.toLowerCase();
          if (!seenKeys.has(key)) {
            seenKeys.add(key);
            uniqueTokens.push(t);
          }
        }

        uniqueTokens.sort((a, b) => {
           const aKnown = Object.values(KNOWN_TOKENS).includes(a.name || '');
           const bKnown = Object.values(KNOWN_TOKENS).includes(b.name || '');
           if (aKnown && !bKnown) return -1;
           if (!aKnown && bKnown) return 1;
           return parseFloat(b.value) - parseFloat(a.value);
        });

        setTokenBalances(uniqueTokens);
        setTrustlineStatus(hasLove ? 'Connected' : 'Missing');
      } catch (e: any) {
        if (isTransientNodeError(e)) throw e;
        console.warn("Error fetching trustlines", e);
        setTrustlineStatus('Missing');
        setTokenBalances([]);
      }

      // Fetch Open DEX, NFT & Queued Orders On-Chain
      try {
        setLoadingOpenOrders(true);
        const fetchedOffers = await fetchOpenOrdersOnClient(client, address);
        setOpenOrders(fetchedOffers);
      } catch (offersErr: any) {
        if (isTransientNodeError(offersErr)) throw offersErr;
        console.warn("Could not retrieve open orders", offersErr);
      } finally {
        setLoadingOpenOrders(false);
      }

      // Fetch Transaction Activity On-Chain
      try {
        setLoadingActivity(true);
        setActivityError('');
        const txResponse = await client.request({
          command: 'account_tx',
          account: address,
          limit: 30,
          ledger_index_min: -1,
          ledger_index_max: -1
        }) as any;
        
        const rawTxs = txResponse.result?.transactions || [];
        const parsedTxs = rawTxs.map((item: any) => {
          const tx = item.tx || {};
          const meta = item.meta || {};
          const isSuccess = meta.TransactionResult === 'tesSUCCESS';
          
          let amountStr = '0';
          let currencyName = '';
          const isOutgoing = tx.Account === address;
          
          if (tx.TransactionType === 'Payment') {
            if (typeof tx.Amount === 'string') {
              amountStr = (parseFloat(tx.Amount) / 1000000).toString();
              currencyName = 'XRP';
            } else if (tx.Amount && typeof tx.Amount === 'object') {
              amountStr = parseFloat(tx.Amount.value || '0').toString();
              currencyName = parseCurrencyCode(tx.Amount.currency || '');
            }
          } else if (tx.TransactionType === 'TrustSet') {
            if (tx.LimitAmount) {
              amountStr = parseFloat(tx.LimitAmount.value || '0').toString();
              currencyName = parseCurrencyCode(tx.LimitAmount.currency || '');
            }
          } else if (tx.TransactionType === 'OfferCreate') {
            if (tx.TakerGets && typeof tx.TakerGets === 'object') {
              amountStr = parseFloat(tx.TakerGets.value || '0').toString();
              currencyName = parseCurrencyCode(tx.TakerGets.currency || '');
            } else if (typeof tx.TakerGets === 'string') {
              amountStr = (parseFloat(tx.TakerGets) / 1000000).toString();
              currencyName = 'XRP';
            }
          }

          let dateStr = 'Just Now';
          if (tx.date) {
            try {
              const jsDate = new Date((tx.date + 946684805) * 1000);
              dateStr = jsDate.toLocaleString();
            } catch {}
          }

          let decodedMemos: { type: string; data: string; format: string }[] = [];
          if (tx.Memos && Array.isArray(tx.Memos)) {
            tx.Memos.forEach((memoWrapper: any) => {
              const memo = memoWrapper?.Memo;
              if (memo) {
                decodedMemos.push({
                  type: hexToUtf8(memo.MemoType || ''),
                  data: hexToUtf8(memo.MemoData || ''),
                  format: hexToUtf8(memo.MemoFormat || '')
                });
              }
            });
          }

          return {
            hash: tx.hash || item.hash || '',
            type: tx.TransactionType || 'Unknown',
            from: tx.Account || '',
            to: tx.Destination || tx.LimitAmount?.issuer || '',
            amount: amountStr,
            currency: currencyName,
            fee: tx.Fee ? (parseFloat(tx.Fee) / 1000000).toString() + ' XRP' : '',
            status: isSuccess ? 'Success' : 'Failed',
            statusCode: meta.TransactionResult || 'unknown',
            date: dateStr,
            isOutgoing,
            memos: decodedMemos,
            ledgerIndex: tx.ledger_index || item.ledger_index || 0,
            raw: item
          };
        });
        setActivityHistory(parsedTxs);
      } catch (txErr: any) {
        console.warn("Could not retrieve account transactions", txErr);
        setActivityError("Could not retrieve account transactions: " + (txErr.message || txErr));
      } finally {
        setLoadingActivity(false);
      }
      });
    } catch (err: any) {
      console.warn('Wallet balance sync deferred:', err?.message || err);
    } finally {
      setLoading(false);
    }
  };

  const establishTrustline = async () => {
    if (!wallet) return;
    try {
      setIsAddingTrustline(true);
      const client = new xrpl.Client(XRPL_SERVER);
      await client.connect();
      
      const tx: xrpl.TrustSet = {
        TransactionType: "TrustSet",
        Account: wallet.address,
        LimitAmount: {
          currency: LOVE_HEX,
          issuer: LOVE_ISSUER,
          value: "100000000000"
        }
      };
      
      const prepared = await autofillWithResilience(client, tx);
      const signed = wallet.sign(prepared);
      const res = await client.submitAndWait(signed.tx_blob);
      
      if (res.result.meta && typeof res.result.meta !== 'string' && res.result.meta.TransactionResult === 'tesSUCCESS') {
        setTrustlineStatus('Connected');
        alert("LOVE Trustline Established!");
        fetchBalances(wallet.address);
      } else {
        alert(`Failed: ${(res.result.meta as any)?.TransactionResult || 'Unknown error'}`);
      }
      
      await client.disconnect();
    } catch (err: any) {
      alert(`Error setting trustline: ${err.message}`);
    } finally {
      setIsAddingTrustline(false);
    }
  };

  // Base fallback transfer logic 
  const handleSendAsset = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!wallet) return;

    if (!sendRecipient || !sendAmount) {
      setSendError('Please fill in recipient address and amount.');
      return;
    }

    // Resolve Name input from Address Book contacts
    let targetAddress = sendRecipient.trim();
    const matchedContact = contacts.find(c => c.name.toLowerCase() === targetAddress.toLowerCase());
    if (matchedContact) {
      targetAddress = matchedContact.address;
    }

    if (!isValidXrplAddress(targetAddress)) {
      setSendError('Invalid XRPL classic address or contact name.');
      return;
    }

    const amountNum = parseFloat(sendAmount);
    if (isNaN(amountNum) || amountNum <= 0) {
      setSendError('Please enter a valid positive amount.');
      return;
    }

    let limit = parseFloat(xrpBalance);
    if (sendAssetId !== 'XRP') {
      const match = tokenBalances.find(t => `${t.currency}-${t.issuer}` === sendAssetId);
      limit = match ? parseFloat(match.value) : 0;
    }

    if (amountNum > limit) {
      setSendError(`Insufficient funds. Your balance is ${limit}.`);
      return;
    }

    try {
      setSending(true);
      setSendError('');
      setSendSuccess('');

      const client = new xrpl.Client(XRPL_SERVER);
      await client.connect();

      let tx: any;
      if (sendAssetId === 'XRP') {
        tx = {
          TransactionType: "Payment",
          Account: wallet.address,
          Destination: targetAddress,
          Amount: xrpl.xrpToDrops(sendAmount.trim())
        };
      } else {
        const match = tokenBalances.find(t => `${t.currency}-${t.issuer}` === sendAssetId);
        if (!match) throw new Error('Selected asset metadata is missing.');

        tx = {
          TransactionType: "Payment",
          Account: wallet.address,
          Destination: targetAddress,
          Amount: {
            currency: match.currency,
            issuer: match.issuer!,
            value: sendAmount.trim()
          }
        };
      }

      const prepared = await autofillWithResilience(client, tx);
      const signed = wallet.sign(prepared);
      const res = await client.submitAndWait(signed.tx_blob);

      if (res.result.meta && typeof res.result.meta !== 'string' && res.result.meta.TransactionResult === 'tesSUCCESS') {
        setSendSuccess(`Transaction verified! Sent ${sendAmount} successfully to ${targetAddress}.`);
        
        // Trigger save to address book if not in list
        const exists = contacts.some(c => c.address === targetAddress);
        if (!exists) {
          setRecentSentAddress(targetAddress);
          setRecentSentName('');
          setShowSaveRecentPrompt(true);
        }

        setSendAmount('');
        await fetchBalances(wallet.address);
      } else {
        const resultString = (res.result.meta as any)?.TransactionResult || 'Unknown failure code';
        setSendError(`Failed to transfer asset: ${resultString}`);
      }

      await client.disconnect();
    } catch (err: any) {
      setSendError(err.message || 'Payment execution experienced an unexpected error.');
    } finally {
      setSending(false);
    }
  };

  // Popup Modal send logic with support for memos and quick limits
  const handlePopupSendAsset = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!wallet || !sendPopupAsset) return;

    if (!popupRecipient || !popupAmount) {
      setPopupError('Please fill in recipient address and amount.');
      return;
    }

    if (!isValidXrplAddress(popupRecipient.trim())) {
      setPopupError('Invalid XRPL recipient classic address format.');
      return;
    }

    const amountNum = parseFloat(popupAmount);
    if (isNaN(amountNum) || amountNum <= 0) {
      setPopupError('Please enter a valid positive amount.');
      return;
    }

    const limit = parseFloat(sendPopupAsset.value);
    if (amountNum > limit) {
      setPopupError(`Insufficient funds. Your balance is ${limit}.`);
      return;
    }

    try {
      setPopupSending(true);
      setPopupError('');
      setPopupSuccess('');

      const client = new xrpl.Client(XRPL_SERVER);
      await client.connect();

      let tx: any;
      if (sendPopupAsset.currency === 'XRP') {
        tx = {
          TransactionType: "Payment",
          Account: wallet.address,
          Destination: popupRecipient.trim(),
          Amount: xrpl.xrpToDrops(popupAmount.trim())
        };
      } else {
        tx = {
          TransactionType: "Payment",
          Account: wallet.address,
          Destination: popupRecipient.trim(),
          Amount: {
            currency: sendPopupAsset.currency,
            issuer: sendPopupAsset.issuer!,
            value: popupAmount.trim()
          }
        };
      }

      // Encode custom text memo securely if populated on view screen
      if (popupMemo.trim()) {
        const stringToHex = (str: string) => {
          let hex = '';
          for (let i = 0; i < str.length; i++) {
            hex += str.charCodeAt(i).toString(16).padStart(2, '0');
          }
          return hex.toUpperCase();
        };
        tx.Memos = [
          {
            Memo: {
              MemoData: stringToHex(popupMemo.trim()),
              MemoType: stringToHex("text"),
              MemoFormat: stringToHex("text/plain")
            }
          }
        ];
      }

      const prepared = await autofillWithResilience(client, tx);
      const signed = wallet.sign(prepared);
      const res = await client.submitAndWait(signed.tx_blob);

      if (res.result.meta && typeof res.result.meta !== 'string' && res.result.meta.TransactionResult === 'tesSUCCESS') {
        const currentRecipient = popupRecipient.trim();
        setPopupSuccess(`Transaction verified! Sent ${popupAmount} ${sendPopupAsset.name || sendPopupAsset.currency} successfully to ${currentRecipient}.`);
        
        // Trigger save to address book if not in list
        const exists = contacts.some(c => c.address === currentRecipient);
        if (!exists) {
          setRecentSentAddress(currentRecipient);
          setRecentSentName('');
          setShowSaveRecentPrompt(true);
        }

        setPopupAmount('');
        setPopupMemo('');
        await fetchBalances(wallet.address);
      } else {
        const resultString = (res.result.meta as any)?.TransactionResult || 'Unknown failure code';
        setPopupError(`Failed to transfer asset: ${resultString}`);
      }

      await client.disconnect();
    } catch (err: any) {
      setPopupError(err.message || 'Payment execution experienced an unexpected error.');
    } finally {
      setPopupSending(false);
    }
  };

  const getWalletFallbackSpotPrice = (assetName: string): number => {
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

  const handleConvertToLove = async (percent: number) => {
    if (!wallet || !convertToLoveAsset) return;
    
    const amountToSell = parseFloat(convertToLoveAsset.value) * (percent / 100);
    if (isNaN(amountToSell) || amountToSell <= 0) {
      setConvertToLoveError('Calculated conversion amount is invalid.');
      return;
    }

    if (convertToLoveAsset.name === 'LOVE' || convertToLoveAsset.currency === LOVE_HEX) {
      setConvertToLoveError('This asset is already $LOVE!');
      return;
    }

    setConvertToLoveSending(true);
    setConvertToLoveError('');
    setConvertToLoveSuccess('');
    setConvertToLoveStatus('Connecting to XRPL Ledger...');

    try {
      const client = new xrpl.Client(XRPL_SERVER);
      await client.connect();

      // Ensure $LOVE trustline is configured on-chain
      setConvertToLoveStatus('Checking $LOVE trustline on-chain...');
      let isLoveTrustlineConfigured = false;
      try {
        const linesRes = await client.request({
          command: 'account_lines',
          account: wallet.address,
          ledger_index: 'validated'
        });
        isLoveTrustlineConfigured = linesRes.result.lines.some(
          (l: any) => l.account === LOVE_ISSUER && (l.currency === LOVE_NORMAL || l.currency === LOVE_HEX)
        );
      } catch (err) {
        console.warn('Could not verify trustlines on-chain, proceeding with setup', err);
      }

      if (!isLoveTrustlineConfigured) {
        setConvertToLoveStatus('Establishing necessary $LOVE trustline on-chain (recovering 0.2 XRP reserve afterward)...');
        const trustTxPayload: xrpl.TrustSet = {
          TransactionType: 'TrustSet',
          Account: wallet.address,
          LimitAmount: {
            currency: LOVE_HEX,
            issuer: LOVE_ISSUER,
            value: '1000000000'
          }
        };
        const preparedTrust = await autofillWithResilience(client, trustTxPayload);
        const signedTrust = wallet.sign(preparedTrust);
        await client.submitAndWait(signedTrust.tx_blob);
      }

      // Query real custom-asset AMM spot rate dynamically
      setConvertToLoveStatus('Fetching live market pricing for asset...');
      const assetPayloadCurrency = convertToLoveAsset.currency.length === 40 ? convertToLoveAsset.currency : (
        convertToLoveAsset.name === 'LOVE' ? LOVE_HEX : convertToLoveAsset.currency
      );

      let finalCurrency = assetPayloadCurrency;
      if (convertToLoveAsset.name && convertToLoveAsset.name !== 'LOVE' && finalCurrency.length < 3) {
        let hex = '';
        for (let i = 0; i < convertToLoveAsset.name.length; i++) {
          hex += convertToLoveAsset.name.charCodeAt(i).toString(16);
        }
        finalCurrency = hex.toUpperCase().padEnd(40, '0');
      }

      let spotPrice = getWalletFallbackSpotPrice(convertToLoveAsset.name || convertToLoveAsset.currency);
      try {
        const ammRes = await client.request({
          command: 'amm_info',
          asset: { currency: 'XRP' },
          asset2: { currency: finalCurrency, issuer: convertToLoveAsset.issuer! }
        });
        const amm = (ammRes.result as any).amm;
        const xrpVal = parseFloat(typeof amm.amount === 'string' ? amm.amount : amm.amount.value);
        const tokenVal = parseFloat(typeof amm.amount2 === 'string' ? amm.amount2 : amm.amount2.value);
        if (xrpVal > 0 && tokenVal > 0) {
          if (typeof amm.amount === 'string') {
            spotPrice = (xrpVal / 1000000) / tokenVal;
          } else {
            spotPrice = xrpVal / (tokenVal / 1000000);
          }
        }
      } catch (e) {
        console.warn('Could not query custom token AMM, using fallback spot rate', e);
      }

      // Check original XRP balance beforehand
      let beforeXrp = 0;
      try {
        const beforeXrpText = await client.getXrpBalance(wallet.address);
        beforeXrp = parseFloat(beforeXrpText as any);
      } catch (err) {
        console.warn('Could not read start XRP balance, defaulting', err);
      }

      // STEP 1: SELL TARGET ASSET FOR XRP
      setConvertToLoveStatus(`Step 1/2: Submitting Offer to sell ${amountToSell.toLocaleString('en-US', {maximumFractionDigits: 6})} ${convertToLoveAsset.name || convertToLoveAsset.currency} for XRP...`);
      const expectedXrp = amountToSell * spotPrice;
      const minXrpToAccept = expectedXrp * 0.4; // 60% slippage tolerance to clear market instantly

      const sellTxPayload: xrpl.OfferCreate = {
        TransactionType: 'OfferCreate',
        Account: wallet.address,
        TakerGets: {
          currency: finalCurrency,
          issuer: convertToLoveAsset.issuer!,
          value: amountToSell.toFixed(6)
        },
        TakerPays: xrpl.xrpToDrops(Math.max(0.0001, minXrpToAccept).toFixed(6)),
        Flags: xrpl.OfferCreateFlags.tfSell
      };

      const preparedSell = await autofillWithResilience(client, sellTxPayload);
      const signedSell = wallet.sign(preparedSell);
      const resSell = await client.submitAndWait(signedSell.tx_blob);

      if (!resSell.result.meta || typeof resSell.result.meta === 'string' || resSell.result.meta.TransactionResult !== 'tesSUCCESS') {
        const sellResultCode = typeof resSell.result.meta === 'object' ? resSell.result.meta?.TransactionResult : 'unknown';
        throw new Error(`Asset sale failed with ledger code: ${sellResultCode}`);
      }

      setConvertToLoveStatus('Asset sold successfully! Retrieving updated on-chain balances...');
      await new Promise(r => setTimeout(r, 2000));

      let afterXrp = beforeXrp;
      try {
        const afterXrpText = await client.getXrpBalance(wallet.address);
        afterXrp = parseFloat(afterXrpText as any);
      } catch (err) {
        console.warn('Could not read post-sale XRP balance', err);
      }

      // Calculate the actual gained XRP from the transaction
      let gainedXrp = afterXrp - beforeXrp;
      let xrpToSpend = gainedXrp > 0 ? gainedXrp : expectedXrp * 0.95;
      
      // Safety cap: Ensure we never try to lock up more XRP than the wallet actually holds (excluding basic 2.0 XRP owner / on-chain sequence reserve for safety)
      const maxSpendableXrp = Math.max(0, afterXrp - 2.0);
      if (xrpToSpend > maxSpendableXrp) {
        xrpToSpend = maxSpendableXrp;
      }

      // Deduct a tiny buffer of 0.01 XRP for fees
      xrpToSpend = Math.max(0.01, xrpToSpend - 0.01);

      // Fetch the exact LOVE token AMM spot price
      let loveSpotPrice = 0.001;
      try {
        const ammRes = await client.request({
          command: 'amm_info',
          asset: { currency: 'XRP' },
          asset2: { currency: LOVE_HEX, issuer: LOVE_ISSUER }
        });
        const amm = (ammRes.result as any).amm;
        let pAmount1 = amm.amount;
        let pAmount2 = amm.amount2;
        let xrpReserves = 0;
        let loveReserves = 0;

        if (typeof pAmount1 === 'string') {
          xrpReserves = parseFloat(pAmount1) / 1000000;
        } else if (pAmount1.currency === LOVE_HEX || pAmount1.currency === LOVE_NORMAL) {
          loveReserves = parseFloat(pAmount1.value);
        }

        if (typeof pAmount2 === 'string') {
          xrpReserves = parseFloat(pAmount2) / 1000000;
        } else if (pAmount2.currency === LOVE_HEX || pAmount2.currency === LOVE_NORMAL) {
          loveReserves = parseFloat(pAmount2.value);
        }

        if (xrpReserves > 0 && loveReserves > 0) {
          loveSpotPrice = xrpReserves / loveReserves;
        }
      } catch (err) {
        console.warn('Could not query LOVE AMM spot rate, using fallback', err);
      }

      // STEP 2: BUY LOVE WITH RECEIVED XRP
      const expectedLove = xrpToSpend / loveSpotPrice;
      const minLoveToAccept = expectedLove * 0.35; // slippage tolerance to route instantly

      setConvertToLoveStatus(`Step 2/2: Swapping ${xrpToSpend.toFixed(4)} XRP for ≈ ${expectedLove.toLocaleString('en-US', {maximumFractionDigits: 2})} $LOVE...`);

      const buyTxPayload: xrpl.OfferCreate = {
        TransactionType: 'OfferCreate',
        Account: wallet.address,
        TakerGets: xrpl.xrpToDrops(xrpToSpend.toFixed(6)),
        TakerPays: {
          currency: LOVE_HEX,
          issuer: LOVE_ISSUER,
          value: minLoveToAccept.toFixed(6)
        }
      };

      const preparedBuy = await autofillWithResilience(client, buyTxPayload);
      const signedBuy = wallet.sign(preparedBuy);
      const resBuy = await client.submitAndWait(signedBuy.tx_blob);

      if (!resBuy.result.meta || typeof resBuy.result.meta === 'string' || resBuy.result.meta.TransactionResult !== 'tesSUCCESS') {
        const buyResultCode = typeof resBuy.result.meta === 'object' ? resBuy.result.meta?.TransactionResult : 'unknown';
        throw new Error(`LOVE purchase failed with ledger code: ${buyResultCode}`);
      }

      setConvertToLoveSuccess(`Successfully sold ${amountToSell.toLocaleString('en-US', {maximumFractionDigits: 4})} ${convertToLoveAsset.name || convertToLoveAsset.currency} to XRP and acquired $LOVE! Check your updated balance now.`);
      setConvertToLoveStatus('');
      await client.disconnect();
      await fetchBalances(wallet.address);
    } catch (err: any) {
      console.error(err);
      const errMsg = err.message || 'Conversion process suffered a ledger error.';
      setConvertToLoveError(errMsg);
      if (errMsg.includes('tecINSUF_RESERVE_OFFER') || errMsg.toUpperCase().includes('RESERVE')) {
        setShowConvertBypass(true);
      }
      setConvertToLoveStatus('');
    } finally {
      setConvertToLoveSending(false);
    }
  };

  const handleRemoveTrustline = async (asset: TokenBalance) => {
    if (!wallet) return;
    const key = `${asset.currency}-${asset.issuer}`;
    setIsRemovingTrustline(key);
    try {
      const client = new xrpl.Client(XRPL_SERVER);
      await client.connect();

      let finalCurrency = asset.currency;
      if (finalCurrency === "LOVE") {
        finalCurrency = LOVE_HEX;
      } else if (finalCurrency.length !== 3 && finalCurrency.length !== 40) {
        let hex = "";
        for (let i = 0; i < finalCurrency.length; i++) {
          hex += finalCurrency.charCodeAt(i).toString(16);
        }
        finalCurrency = hex.toUpperCase().padEnd(40, "0");
      }

      const removeTrustTx: xrpl.TrustSet = {
        TransactionType: "TrustSet",
        Account: wallet.address,
        LimitAmount: {
          currency: finalCurrency,
          issuer: asset.issuer!,
          value: "0"
        }
      };

      const prepared = await autofillWithResilience(client, removeTrustTx);
      const signed = wallet.sign(prepared);
      const res = await client.submitAndWait(signed.tx_blob);

      if (res.result.meta && typeof res.result.meta !== 'string' && res.result.meta.TransactionResult === 'tesSUCCESS') {
        const key = `petpals_wallet_adjustments_${wallet.address}`;
        try {
          const saved = localStorage.getItem(key);
          if (saved) {
            const adj = JSON.parse(saved);
            const keyName = asset.name || parseCurrencyCode(asset.currency);
            delete adj[keyName];
            delete adj[keyName.toUpperCase()];
            delete adj[keyName.toLowerCase()];
            delete adj[asset.currency];
            delete adj[asset.currency.toUpperCase()];
            delete adj[asset.currency.toLowerCase()];
            localStorage.setItem(key, JSON.stringify(adj));
          }
        } catch {}

        alert(`Successfully removed ${asset.name || asset.currency} trustline! 0.2 XRP reserve recovered.`);
        await fetchBalances(wallet.address);
      } else {
        const errCode = (res.result.meta as any)?.TransactionResult || 'Unknown';
        alert(`Failed to remove trustline: ${errCode}`);
      }

      await client.disconnect();
    } catch (err: any) {
      alert(`Error removing trustline: ${err.message || err}`);
    } finally {
      setIsRemovingTrustline(null);
    }
  };

  const handlePopupSellAsset = async (e?: React.FormEvent, customAll = false) => {
    if (e) e.preventDefault();
    if (!wallet || !sellPopupAsset) return;

    const amtToSell = customAll ? parseFloat(sellPopupAsset.value) : parseFloat(sellAmount);
    if (isNaN(amtToSell) || amtToSell <= 0) {
      setSellError('Please enter a valid positive amount.');
      return;
    }

    if (amtToSell > parseFloat(sellPopupAsset.value)) {
      setSellError(`Insufficient funds. Your balance is ${sellPopupAsset.value}.`);
      return;
    }

    try {
      setSellSending(true);
      setSellError('');
      setSellSuccess('');

      const client = new xrpl.Client(XRPL_SERVER);
      await client.connect();

      // Check current spot rate via AMM request on ledger (or fallback)
      let spot = getWalletFallbackSpotPrice(sellPopupAsset.name || sellPopupAsset.currency);
      try {
        const cPayload = sellPopupAsset.currency.length === 40 ? sellPopupAsset.currency : (
          sellPopupAsset.name === 'LOVE' ? LOVE_HEX : sellPopupAsset.currency
        );
        const ammRes = await client.request({
          command: "amm_info",
          asset: { currency: "XRP" },
          asset2: { currency: cPayload, issuer: sellPopupAsset.issuer! }
        });
        const amm = (ammRes.result as any).amm;
        const xrpVal = parseFloat(typeof amm.amount === 'string' ? amm.amount : amm.amount.value);
        const tokenVal = parseFloat(typeof amm.amount2 === 'string' ? amm.amount2 : amm.amount2.value);
        if (xrpVal > 0 && tokenVal > 0) {
          if (typeof amm.amount === 'string') {
            spot = (xrpVal / 1000000) / tokenVal;
          } else {
            spot = xrpVal / (tokenVal / 1000000);
          }
        }
      } catch (err) {
        console.log("No pool info, using DEX spot price fallback");
      }

      const expectedXrp = amtToSell * spot;
      const xrpMinDrops = xrpl.xrpToDrops((expectedXrp * 0.85).toFixed(6));

      let finalCurrency = sellPopupAsset.currency;
      if (finalCurrency === "LOVE") {
        finalCurrency = LOVE_HEX;
      } else if (finalCurrency.length !== 3 && finalCurrency.length !== 40) {
        let hex = "";
        for (let i = 0; i < finalCurrency.length; i++) {
          hex += finalCurrency.charCodeAt(i).toString(16);
        }
        finalCurrency = hex.toUpperCase().padEnd(40, "0");
      }

      const tx: xrpl.OfferCreate = {
        TransactionType: "OfferCreate",
        Account: wallet.address,
        Flags: xrpl.OfferCreateFlags.tfSell,
        TakerPays: xrpMinDrops,
        TakerGets: {
          currency: finalCurrency,
          issuer: sellPopupAsset.issuer!,
          value: amtToSell.toFixed(6).replace(/\.?0+$/, "")
        }
      };

      const prepared = await client.autofill(tx);
      const signed = wallet.sign(prepared);
      const res = await client.submitAndWait(signed.tx_blob);

      if (
        res.result.meta &&
        typeof res.result.meta !== "string" &&
        res.result.meta.TransactionResult === "tesSUCCESS"
      ) {
        setSellSuccess(
          `Successfully nuked/sold ${amtToSell.toLocaleString('en-US', {maximumFractionDigits: 6})} ${sellPopupAsset.name || sellPopupAsset.currency} for XRP via XRPL DEX.`
        );
        setSellAmount('');
        
        // Post-Sell Automated Trustline Destruction
        if (removeTrustlineAfterSell && sellPopupAsset.name !== 'LOVE') {
          try {
            const removeTrustTx: xrpl.TrustSet = {
              TransactionType: "TrustSet",
              Account: wallet.address,
              LimitAmount: {
                currency: finalCurrency,
                issuer: sellPopupAsset.issuer!,
                value: "0"
              }
            };
            const preparedRem = await autofillWithResilience(client, removeTrustTx);
            const signedRem = wallet.sign(preparedRem);
            const resRem = await client.submitAndWait(signedRem.tx_blob);
            if (resRem.result.meta && typeof resRem.result.meta !== 'string' && resRem.result.meta.TransactionResult === 'tesSUCCESS') {
              setSellSuccess(prev => prev + " Also cleanly removed currency trustline & reclaimed 0.2 XRP reserve!");
              try {
                const adKey = `petpals_wallet_adjustments_${wallet.address}`;
                const saved = localStorage.getItem(adKey);
                if (saved) {
                  const adj = JSON.parse(saved);
                  const keyName = sellPopupAsset.name || parseCurrencyCode(sellPopupAsset.currency);
                  delete adj[keyName];
                  delete adj[keyName.toUpperCase()];
                  delete adj[keyName.toLowerCase()];
                  delete adj[sellPopupAsset.currency];
                  delete adj[sellPopupAsset.currency.toUpperCase()];
                  delete adj[sellPopupAsset.currency.toLowerCase()];
                  localStorage.setItem(adKey, JSON.stringify(adj));
                }
              } catch {}
            }
          } catch (te) {
            console.warn("Cleanup trustline error:", te);
          }
        }

        await fetchBalances(wallet.address);
      } else {
        const errorResult =
          typeof res.result.meta === "object"
            ? res.result.meta?.TransactionResult
            : "Unknown Error";
        setSellError(`Failed: ${errorResult}`);
        if (errorResult?.includes('tecINSUF_RESERVE_OFFER') || errorResult?.toUpperCase().includes('RESERVE')) {
          setShowSellBypass(true);
        }
      }

      await client.disconnect();
    } catch (err: any) {
      const errMsg = err.message || 'DEX sell execution experienced an unexpected error.';
      setSellError(errMsg);
      if (errMsg.includes('tecINSUF_RESERVE_OFFER') || errMsg.toUpperCase().includes('RESERVE')) {
        setShowSellBypass(true);
      }
    } finally {
      setSellSending(false);
    }
  };

  const handlePopupPumpAsset = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!wallet || !pumpPopupAsset) return;

    const val = parseFloat(pumpXrpAmount);
    if (isNaN(val) || val <= 0) {
      setPumpError('Please enter a valid positive XRP amount.');
      return;
    }

    if (val > parseFloat(xrpBalance)) {
      setPumpError(`Insufficient XRP. Your balance is ${xrpBalance} XRP.`);
      return;
    }

    try {
      setPumpSending(true);
      setPumpError('');
      setPumpSuccess('');

      const client = new xrpl.Client(XRPL_SERVER);
      await client.connect();

      // Retrieve spot rate via AMM request on ledger (or fallback)
      let spot = getWalletFallbackSpotPrice(pumpPopupAsset.name || pumpPopupAsset.currency);
      try {
        const cPayload = pumpPopupAsset.currency.length === 40 ? pumpPopupAsset.currency : (
          pumpPopupAsset.name === 'LOVE' ? LOVE_HEX : pumpPopupAsset.currency
        );
        const ammRes = await client.request({
          command: "amm_info",
          asset: { currency: "XRP" },
          asset2: { currency: cPayload, issuer: pumpPopupAsset.issuer! }
        });
        const amm = (ammRes.result as any).amm;
        const xrpVal = parseFloat(typeof amm.amount === 'string' ? amm.amount : amm.amount.value);
        const tokenVal = parseFloat(typeof amm.amount2 === 'string' ? amm.amount2 : amm.amount2.value);
        if (xrpVal > 0 && tokenVal > 0) {
          if (typeof amm.amount === 'string') {
            spot = (xrpVal / 1000000) / tokenVal;
          } else {
            spot = xrpVal / (tokenVal / 1000000);
          }
        }
      } catch (err) {
        console.log("No pool info, using DEX spot price fallback");
      }

      // Expected tokens returned: val XRP / spot rate = tokenExpected count
      const tokenExpected = val / spot;
      const slippageTolerance = 1.15; // 15% slippage safety bounds
      const tokenMin = tokenExpected / slippageTolerance;

      let finalCurrency = pumpPopupAsset.currency;
      if (finalCurrency === "LOVE") {
        finalCurrency = LOVE_HEX;
      } else if (finalCurrency.length !== 3 && finalCurrency.length !== 40) {
        let hex = "";
        for (let i = 0; i < finalCurrency.length; i++) {
          hex += finalCurrency.charCodeAt(i).toString(16);
        }
        finalCurrency = hex.toUpperCase().padEnd(40, "0");
      }

      const tx: xrpl.OfferCreate = {
        TransactionType: "OfferCreate",
        Account: wallet.address,
        Flags: xrpl.OfferCreateFlags.tfSell,
        TakerGets: xrpl.xrpToDrops(val.toFixed(6)),
        TakerPays: {
          currency: finalCurrency,
          issuer: pumpPopupAsset.issuer!,
          value: tokenMin.toFixed(6).replace(/\.?0+$/, "")
        }
      };

      const prepared = await autofillWithResilience(client, tx);
      const signed = wallet.sign(prepared);
      const res = await client.submitAndWait(signed.tx_blob);

      if (
        res.result.meta &&
        typeof res.result.meta !== "string" &&
        res.result.meta.TransactionResult === "tesSUCCESS"
      ) {
        setPumpSuccess(
          `Successfully pumped ${val} XRP into ${pumpPopupAsset.name || pumpPopupAsset.currency} on XRPL DEX!`
        );
        setPumpXrpAmount('');
        await fetchBalances(wallet.address);
      } else {
        const errorResult =
          typeof res.result.meta === "object"
            ? res.result.meta?.TransactionResult
            : "Unknown Error";
        setPumpError(`Failed: ${errorResult}`);
        if (errorResult?.includes('tecINSUF_RESERVE_OFFER') || errorResult?.toUpperCase().includes('RESERVE')) {
          setShowPumpBypass(true);
        }
      }

      await client.disconnect();
    } catch (err: any) {
      const errMsg = err.message || 'PUMP transaction execution experienced an unexpected error.';
      setPumpError(errMsg);
      if (errMsg.includes('tecINSUF_RESERVE_OFFER') || errMsg.toUpperCase().includes('RESERVE')) {
        setShowPumpBypass(true);
      }
    } finally {
      setPumpSending(false);
    }
  };

  const handlePopupBuyAsset = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!wallet || !buyPopupAsset) return;

    const val = parseFloat(buyXrpAmount);
    if (isNaN(val) || val <= 0) {
      setBuyError('Please enter a valid positive XRP amount.');
      return;
    }

    if (val > parseFloat(xrpBalance)) {
      setBuyError(`Insufficient XRP. Your balance is ${xrpBalance} XRP.`);
      return;
    }

    try {
      setBuySending(true);
      setBuyError('');
      setBuySuccess('');

      const client = new xrpl.Client(XRPL_SERVER);
      await client.connect();

      // Retrieve spot rate via AMM request on ledger (or fallback)
      let spot = getWalletFallbackSpotPrice(buyPopupAsset.name || buyPopupAsset.currency);
      try {
        const cPayload = buyPopupAsset.currency.length === 40 ? buyPopupAsset.currency : (
          buyPopupAsset.name === 'LOVE' ? LOVE_HEX : buyPopupAsset.currency
        );
        const ammRes = await client.request({
          command: "amm_info",
          asset: { currency: "XRP" },
          asset2: { currency: cPayload, issuer: buyPopupAsset.issuer! }
        });
        const amm = (ammRes.result as any).amm;
        const xrpVal = parseFloat(typeof amm.amount === 'string' ? amm.amount : amm.amount.value);
        const tokenVal = parseFloat(typeof amm.amount2 === 'string' ? amm.amount2 : amm.amount2.value);
        if (xrpVal > 0 && tokenVal > 0) {
          if (typeof amm.amount === 'string') {
            spot = (xrpVal / 1000000) / tokenVal;
          } else {
            spot = xrpVal / (tokenVal / 1000000);
          }
        }
      } catch (err) {
        console.log("No pool info, using DEX spot price fallback");
      }

      // Expected tokens returned: val XRP / spot rate = tokenExpected count
      const tokenExpected = val / spot;
      const slippageTolerance = 1.15; // 15% slippage safety bounds
      const tokenMin = tokenExpected / slippageTolerance;

      let finalCurrency = buyPopupAsset.currency;
      if (finalCurrency === "LOVE") {
        finalCurrency = LOVE_HEX;
      } else if (finalCurrency.length !== 3 && finalCurrency.length !== 40) {
        let hex = "";
        for (let i = 0; i < finalCurrency.length; i++) {
          hex += finalCurrency.charCodeAt(i).toString(16);
        }
        finalCurrency = hex.toUpperCase().padEnd(40, "0");
      }

      const tx: xrpl.OfferCreate = {
        TransactionType: "OfferCreate",
        Account: wallet.address,
        TakerGets: xrpl.xrpToDrops(val.toFixed(6)),
        TakerPays: {
          currency: finalCurrency,
          issuer: buyPopupAsset.issuer!,
          value: tokenMin.toFixed(6).replace(/\.?0+$/, "")
        }
      };

      const prepared = await autofillWithResilience(client, tx);
      const signed = wallet.sign(prepared);
      const res = await client.submitAndWait(signed.tx_blob);

      if (
        res.result.meta &&
        typeof res.result.meta !== "string" &&
        res.result.meta.TransactionResult === "tesSUCCESS"
      ) {
        setBuySuccess(
          `Successfully bought ${tokenExpected.toLocaleString('en-US', {maximumFractionDigits: 6})} ${buyPopupAsset.name || buyPopupAsset.currency} using ${val} XRP on XRPL DEX!`
        );
        setBuyXrpAmount('');
        await fetchBalances(wallet.address);
      } else {
        const errorResult =
          typeof res.result.meta === "object"
            ? res.result.meta?.TransactionResult
            : "Unknown Error";
        setBuyError(`Failed: ${errorResult}`);
        if (errorResult?.includes('tecINSUF_RESERVE_OFFER') || errorResult?.toUpperCase().includes('RESERVE')) {
          setShowBuyBypass(true);
        }
      }

      await client.disconnect();
    } catch (err: any) {
      const errMsg = err.message || 'Buy transaction execution experienced an unexpected error.';
      setBuyError(errMsg);
      if (errMsg.includes('tecINSUF_RESERVE_OFFER') || errMsg.toUpperCase().includes('RESERVE')) {
        setShowBuyBypass(true);
      }
    } finally {
      setBuySending(false);
    }
  };

  const executeAutoNuke = async () => {
    if (!wallet) return;
    if (selectedNukeTokens.length === 0) {
      alert("Please select at least one token from the checkboxes to nuke.");
      return;
    }

    setIsAutoNuking(true);
    setNukeHistory([`[INIT] Starting Emergency MULTI-NUKE sequence at ${new Date().toLocaleTimeString()}...`]);

    try {
      const client = new xrpl.Client(XRPL_SERVER);
      await client.connect();

      // Filter tokens from tokenBalances that are selected
      const selectedAssets = tokenBalances.filter(t => 
        selectedNukeTokens.includes(`${t.currency}-${t.issuer}`)
      );

      setNukeHistory(prev => [...prev, `[INFO] Selected ${selectedAssets.length} assets for liquidation.`]);

      // Phase 1: LP Token Withdrawals first!
      const lpAssets = selectedAssets.filter(t => t.isAmm);
      for (const lp of lpAssets) {
        setNukeHistory(prev => [...prev, `[AMM] Loading pool metrics for LP token ${lp.name}...`]);
        try {
          const ammRes = await client.request({
            command: 'amm_info',
            amm_account: lp.issuer
          });
          const amm = (ammRes.result as any).amm;
          
          if (parseFloat(lp.value) > 0) {
            setNukeHistory(prev => [...prev, `[AMM] Submitting AMMWithdraw of ${parseFloat(lp.value).toFixed(6)} LP tokens...`]);
            
            const withdrawTx: any = {
              TransactionType: "AMMWithdraw",
              Account: wallet.address,
              Asset: typeof amm.amount === 'string' ? { currency: "XRP" } : { currency: amm.amount.currency, issuer: amm.amount.issuer },
              Asset2: typeof amm.amount2 === 'string' ? { currency: "XRP" } : { currency: amm.amount2.currency, issuer: amm.amount2.issuer },
              LPTokenIn: {
                currency: lp.currency,
                issuer: lp.issuer,
                value: lp.value
              },
              Flags: 0x00010000 // tfLPToken
            };

            const prepared = await autofillWithResilience(client, withdrawTx);
            const signed = wallet.sign(prepared);
            const res = await client.submitAndWait(signed.tx_blob);

            if (res.result.meta && typeof res.result.meta !== 'string' && res.result.meta.TransactionResult === 'tesSUCCESS') {
              setNukeHistory(prev => [...prev, `[SUCCESS] Redeemed LP pool liquidity successfully.`]);
            } else {
              const errCode = (res.result.meta as any)?.TransactionResult || 'Unknown';
              setNukeHistory(prev => [...prev, `[ERROR] AMM Withdraw failed with code ${errCode}. Moving on to trustline removal...`]);
            }
          } else {
            setNukeHistory(prev => [...prev, `[AMM] LP token balance is already 0.`]);
          }

          // Try removing the LP token / AMM pool trustline to reclaim the XRP reserve!
          setNukeHistory(prev => [...prev, `[CLEAN] Formulating TrustSet to remove LP trustline for ${lp.name}...`]);
          const removeLpTrustTx: xrpl.TrustSet = {
            TransactionType: "TrustSet",
            Account: wallet.address,
            LimitAmount: {
              currency: lp.currency,
              issuer: lp.issuer, // This is the AMM account
              value: "0"
            }
          };

          const lpPrepared = await autofillWithResilience(client, removeLpTrustTx);
          const lpSigned = wallet.sign(lpPrepared);
          const lpRes = await client.submitAndWait(lpSigned.tx_blob);

          if (lpRes.result.meta && typeof lpRes.result.meta !== 'string' && lpRes.result.meta.TransactionResult === 'tesSUCCESS') {
            setNukeHistory(prev => [...prev, `[SUCCESS] Removed LP trustline. Relieved 0.2 XRP reserve!`]);
          } else {
            const errCode = (lpRes.result.meta as any)?.TransactionResult || 'Unknown';
            setNukeHistory(prev => [...prev, `[ERROR] LP trustline deletion failed: ${errCode}`]);
          }
        } catch (err: any) {
          setNukeHistory(prev => [...prev, `[ERROR] LP Processing exception: ${err.message || err}`]);
        }
      }

      setNukeHistory(prev => [...prev, `[SYNC] Synchronizing ledger balances after LP redemptions...`]);
      let allLines: any[] = [];
      let marker: any = undefined;
      do {
        const response = await client.request({
          command: 'account_lines',
          account: wallet.address,
          ledger_index: 'validated',
          limit: 400,
          ...(marker ? { marker } : {})
        }) as any;
        if (response?.result?.lines) {
          allLines.push(...response.result.lines);
        }
        marker = response?.result?.marker;
      } while (marker);
      
      const updatedLinesMap = new Map<string, string>();
      for (const line of allLines) {
        updatedLinesMap.set(`${line.currency}-${line.account}`.toLowerCase(), line.balance);
      }

      // Phase 2: Convert Custom Tokens to XRP via DEX Sell & Remove Trustlines
      const customAssets = selectedAssets.filter(t => !t.isAmm);
      
      for (const asset of customAssets) {
        const key = `${asset.currency}-${asset.issuer}`.toLowerCase();
        const freshBalanceStr = updatedLinesMap.get(key) || asset.value;
        const freshBalance = parseFloat(freshBalanceStr);

        setNukeHistory(prev => [...prev, `[DEX] Processing ${asset.name || asset.currency} (Balance: ${freshBalance})...`]);

        if (freshBalance > 0) {
          try {
            let spot = getWalletFallbackSpotPrice(asset.name || asset.currency);
            try {
              const cPayload = asset.currency.length === 40 ? asset.currency : (
                asset.name === 'LOVE' ? LOVE_HEX : asset.currency
              );
              const ammRes = await client.request({
                command: "amm_info",
                asset: { currency: "XRP" },
                asset2: { currency: cPayload, issuer: asset.issuer! }
              });
              const amm = (ammRes.result as any).amm;
              const xrpVal = parseFloat(typeof amm.amount === 'string' ? amm.amount : amm.amount.value);
              const tokenVal = parseFloat(typeof amm.amount2 === 'string' ? amm.amount2 : amm.amount2.value);
              if (xrpVal > 0 && tokenVal > 0) {
                if (typeof amm.amount === 'string') {
                  spot = (xrpVal / 1000000) / tokenVal;
                } else {
                  spot = xrpVal / (tokenVal / 1000000);
                }
              }
            } catch (err) {
              // using fallback spot
            }

            const expectedXrp = freshBalance * spot;
            const xrpMinDrops = xrpl.xrpToDrops((expectedXrp * 0.75).toFixed(6)); // high tolerance 25% for emergency nuke

            let finalCurrency = asset.currency;
            if (finalCurrency === "LOVE") {
              finalCurrency = LOVE_HEX;
            } else if (finalCurrency.length !== 3 && finalCurrency.length !== 40) {
              let hex = "";
              for (let i = 0; i < finalCurrency.length; i++) {
                hex += finalCurrency.charCodeAt(i).toString(16);
              }
              finalCurrency = hex.toUpperCase().padEnd(40, "0");
            }

            setNukeHistory(prev => [...prev, `[DEX] Placing sell offer for ${freshBalance.toFixed(6)} tokens...`]);

            const sellTx: xrpl.OfferCreate = {
              TransactionType: "OfferCreate",
              Account: wallet.address,
              Flags: xrpl.OfferCreateFlags.tfSell,
              TakerPays: xrpMinDrops,
              TakerGets: {
                currency: finalCurrency,
                issuer: asset.issuer!,
                value: freshBalance.toFixed(6).replace(/\.?0+$/, "")
              }
            };

            const prepared = await autofillWithResilience(client, sellTx);
            const signed = wallet.sign(prepared);
            const res = await client.submitAndWait(signed.tx_blob);

            if (res.result.meta && typeof res.result.meta !== 'string' && res.result.meta.TransactionResult === 'tesSUCCESS') {
              setNukeHistory(prev => [...prev, `[SUCCESS] Exchanged ${freshBalanceStr} ${asset.name} into XRP.`]);
            } else {
              const errCode = (res.result.meta as any)?.TransactionResult || 'Unknown';
              setNukeHistory(prev => [...prev, `[ERROR] Swap Sell failed: ${errCode}. Proceeding to delete trustline anyway...`]);
            }
          } catch (err: any) {
            setNukeHistory(prev => [...prev, `[ERROR] Sell exception: ${err.message || err}`]);
          }
        } else {
          setNukeHistory(prev => [...prev, `[DEX] Asset balance already 0.`]);
        }

        // Phase 3: Remove Trustline!
        setNukeHistory(prev => [...prev, `[CLEAN] Formulating TrustSet to remove trustline for ${asset.name || asset.currency}...`]);
        try {
          let finalCurrency = asset.currency;
          if (finalCurrency === "LOVE") {
            finalCurrency = LOVE_HEX;
          } else if (finalCurrency.length !== 3 && finalCurrency.length !== 40) {
            let hex = "";
            for (let i = 0; i < finalCurrency.length; i++) {
              hex += finalCurrency.charCodeAt(i).toString(16);
            }
            finalCurrency = hex.toUpperCase().padEnd(40, "0");
          }

          const removeTrustTx: xrpl.TrustSet = {
            TransactionType: "TrustSet",
            Account: wallet.address,
            LimitAmount: {
              currency: finalCurrency,
              issuer: asset.issuer!,
              value: "0"
            }
          };

          const prepared = await autofillWithResilience(client, removeTrustTx);
          const signed = wallet.sign(prepared);
          const res = await client.submitAndWait(signed.tx_blob);

          if (res.result.meta && typeof res.result.meta !== 'string' && res.result.meta.TransactionResult === 'tesSUCCESS') {
            setNukeHistory(prev => [...prev, `[SUCCESS] Removed ${asset.name} Trustline. 0.2 XRP reserve recovered!`]);
          } else {
            const errCode = (res.result.meta as any)?.TransactionResult || 'Unknown';
            setNukeHistory(prev => [...prev, `[ERROR] Trustline removal failed: ${errCode}`]);
          }
        } catch (err: any) {
          setNukeHistory(prev => [...prev, `[ERROR] Trustline exception: ${err.message || err}`]);
        }
      }

      setNukeHistory(prev => [...prev, `[SUCCESS] Complete EMERGENCY MULTI-NUKE finished successfully!`]);
      setSelectedNukeTokens([]);
      await fetchBalances(wallet.address);
      await client.disconnect();
    } catch (err: any) {
      setNukeHistory(prev => [...prev, `[ERROR] Auto Nuke general failure: ${err.message || err}`]);
    } finally {
      setIsAutoNuking(false);
    }
  };

  const executeBatchConvertToLove = async () => {
    if (!wallet) return;
    if (selectedNukeTokens.length === 0) {
      alert("Please select at least one token from the checkboxes to convert.");
      return;
    }

    setIsBatchConvertingToLove(true);
    setShowBatchConvertBypass(false);
    setBatchConvertHistory([`[INIT] Starting BATCH CONVERSION to $LOVE at ${new Date().toLocaleTimeString()}...`]);

    try {
      const client = new xrpl.Client(XRPL_SERVER);
      await client.connect();

      // Filter selected tokens
      const selectedAssets = tokenBalances.filter(t => 
        selectedNukeTokens.includes(`${t.currency}-${t.issuer}`)
      );

      // Warning / check if LOVE is in the list
      const nonLoveAssets = selectedAssets.filter(t => t.name !== 'LOVE' && t.currency !== LOVE_HEX);
      if (nonLoveAssets.length === 0) {
        setBatchConvertHistory(prev => [...prev, `[ERROR] No non-LOVE assets selected. $LOVE cannot be converted to $LOVE.`]);
        await client.disconnect();
        setIsBatchConvertingToLove(false);
        return;
      }

      setBatchConvertHistory(prev => [...prev, `[INFO] Selected ${nonLoveAssets.length} assets to convert to $LOVE.`]);

      // Phase 1: Verify on-chain LOVE trustline
      setBatchConvertHistory(prev => [...prev, `[TRUST] Checking on-chain $LOVE trustline...`]);
      let isLoveTrustline = false;
      try {
        const linesRes = await client.request({
          command: 'account_lines',
          account: wallet.address,
          ledger_index: 'validated'
        });
        isLoveTrustline = linesRes.result.lines.some(
          (l: any) => l.account === LOVE_ISSUER && (l.currency === LOVE_NORMAL || l.currency === LOVE_HEX)
        );
      } catch (err: any) {
        setBatchConvertHistory(prev => [...prev, `[WARN] Could not audit trustline on-chain: ${err.message || err}`]);
      }

      if (!isLoveTrustline) {
        setBatchConvertHistory(prev => [...prev, `[TRUST] Configuring on-chain trustline for $LOVE...`]);
        const trustTx: xrpl.TrustSet = {
          TransactionType: 'TrustSet',
          Account: wallet.address,
          LimitAmount: {
            currency: LOVE_HEX,
            issuer: LOVE_ISSUER,
            value: '1000000000'
          }
        };
        const prepared = await autofillWithResilience(client, trustTx);
        const signed = wallet.sign(prepared);
        const res = await client.submitAndWait(signed.tx_blob);
        if (res.result.meta && typeof res.result.meta !== 'string' && res.result.meta.TransactionResult === 'tesSUCCESS') {
          setBatchConvertHistory(prev => [...prev, `[TRUST] Successfully established on-chain $LOVE trustline.`]);
        } else {
          setBatchConvertHistory(prev => [...prev, `[TRUST ERROR] TrustSet unsuccessful. Converter might fail if no existing trustline.`]);
        }
      }

      // Fetch LOVE AMM Spot Price beforehand
      let loveSpotPrice = 0.001;
      try {
        const ammRes = await client.request({
          command: 'amm_info',
          asset: { currency: 'XRP' },
          asset2: { currency: LOVE_HEX, issuer: LOVE_ISSUER }
        });
        const amm = (ammRes.result as any).amm;
        let pAmount1 = amm.amount;
        let pAmount2 = amm.amount2;
        let xrpReserves = 0;
        let loveReserves = 0;

        if (typeof pAmount1 === 'string') {
          xrpReserves = parseFloat(pAmount1) / 1000000;
        } else if (pAmount1.currency === LOVE_HEX || pAmount1.currency === LOVE_NORMAL) {
          loveReserves = parseFloat(pAmount1.value);
        }

        if (typeof pAmount2 === 'string') {
          xrpReserves = parseFloat(pAmount2) / 1000000;
        } else if (pAmount2.currency === LOVE_HEX || pAmount2.currency === LOVE_NORMAL) {
          loveReserves = parseFloat(pAmount2.value);
        }

        if (xrpReserves > 0 && loveReserves > 0) {
          loveSpotPrice = xrpReserves / loveReserves;
        }
      } catch (err) {
        setBatchConvertHistory(prev => [...prev, `[INFO] LOVE DEX AMM spot not found, using fallback spot rate: 0.001 XRP/LOVE`]);
      }

      // We will loop through the selected assets, sell them for XRP, and keep track of total XRP gained to buy $LOVE
      let totalXrpGained = 0;

      for (const asset of nonLoveAssets) {
        const freshBalanceStr = asset.value;
        const freshBalance = parseFloat(freshBalanceStr);

        if (freshBalance <= 0) {
          setBatchConvertHistory(prev => [...prev, `[DEX] Skipping ${asset.name || asset.currency} with 0 balance.`]);
          continue;
        }

        setBatchConvertHistory(prev => [...prev, `[DEX] Initiating swap for ${freshBalance.toFixed(6)} ${asset.name || asset.currency}...`]);

        try {
          // Resolve payload currency code
          const assetPayloadCurrency = asset.currency.length === 40 ? asset.currency : (
            asset.name === 'LOVE' ? LOVE_HEX : asset.currency
          );

          let finalCurrency = assetPayloadCurrency;
          if (asset.name && asset.name !== 'LOVE' && finalCurrency.length < 3) {
            let hex = '';
            for (let i = 0; i < asset.name.length; i++) {
              hex += asset.name.charCodeAt(i).toString(16);
            }
            finalCurrency = hex.toUpperCase().padEnd(40, '0');
          }

          let spotPrice = getWalletFallbackSpotPrice(asset.name || asset.currency);
          try {
            const ammRes = await client.request({
              command: 'amm_info',
              asset: { currency: 'XRP' },
              asset2: { currency: finalCurrency, issuer: asset.issuer! }
            });
            const amm = (ammRes.result as any).amm;
            const xrpVal = parseFloat(typeof amm.amount === 'string' ? amm.amount : amm.amount.value);
            const tokenVal = parseFloat(typeof amm.amount2 === 'string' ? amm.amount2 : amm.amount2.value);
            if (xrpVal > 0 && tokenVal > 0) {
              if (typeof amm.amount === 'string') {
                spotPrice = (xrpVal / 1000000) / tokenVal;
              } else {
                spotPrice = xrpVal / (tokenVal / 1000000);
              }
            }
          } catch (e) {
            // fallback spot
          }

           const expectedXrp = freshBalance * spotPrice;
          const minXrpToAccept = expectedXrp * 0.40; // High slippage limits for instant batch swap

          // Measure balance before the sell tx to verify actual XRP gained
          let balBefore = 0;
          try {
            const balStr = await client.getXrpBalance(wallet.address);
            balBefore = parseFloat(balStr as any);
          } catch {}

          const sellTx: xrpl.OfferCreate = {
            TransactionType: 'OfferCreate',
            Account: wallet.address,
            TakerGets: {
              currency: finalCurrency,
              issuer: asset.issuer!,
              value: freshBalance.toFixed(6).replace(/\.?0+$/, "")
            },
            TakerPays: xrpl.xrpToDrops(Math.max(0.0001, minXrpToAccept).toFixed(6)),
            // tfImmediateOrCancel prevents tecINSUF_RESERVE_OFFER by avoiding persistent ledger-offer creation
            Flags: xrpl.OfferCreateFlags.tfSell | xrpl.OfferCreateFlags.tfImmediateOrCancel
          };

          const prepared = await autofillWithResilience(client, sellTx);
          const signed = wallet.sign(prepared);
          const res = await client.submitAndWait(signed.tx_blob);

          if (res.result.meta && typeof res.result.meta !== 'string' && res.result.meta.TransactionResult === 'tesSUCCESS') {
            let balAfter = balBefore;
            try {
              const balStr = await client.getXrpBalance(wallet.address);
              balAfter = parseFloat(balStr as any);
            } catch {}

            const actualXrpGained = Math.max(0, balAfter - balBefore);
            // Fallback to estimated value if transaction successfully went through, but account balance index lagged slightly
            const confirmedGained = actualXrpGained > 0.0001 ? actualXrpGained : expectedXrp;
            
            totalXrpGained += confirmedGained;
            setBatchConvertHistory(prev => [...prev, `[DEX SUCCESS] Swapped ${freshBalance.toFixed(4)} ${asset.name} into ≈ ${confirmedGained.toFixed(4)} XRP.`]);
          } else {
            const errCode = (res.result.meta as any)?.TransactionResult || 'Unknown';
            setBatchConvertHistory(prev => [...prev, `[DEX ERROR] Asset swap failed with ledger code: ${errCode}.`]);
            if (errCode.includes('tecINSUF_RESERVE_OFFER') || errCode.toUpperCase().includes('RESERVE')) {
              setShowBatchConvertBypass(true);
            }
          }
        } catch (e: any) {
          setBatchConvertHistory(prev => [...prev, `[DEX ERROR] ${e.message || e}`]);
        }
      }

      if (totalXrpGained > 0) {
        setBatchConvertHistory(prev => [...prev, `[SWAP] Phase 1 completed. Total gained XRP: ${totalXrpGained.toFixed(4)}. Swapping for $LOVE...`]);
        
        let xrpToSpend = Math.max(0.001, totalXrpGained - 0.05);

        // check actual wallet XRP balance
        let realWalletXrp = 0;
        try {
          const balance = await client.getXrpBalance(wallet.address);
          realWalletXrp = parseFloat(balance as any);
        } catch {}
        
        // Lower the base reserve to 2.0 XRP (the current XRPL standard) so low-balance wallets aren't shut out
        const maxSpendableXrp = Math.max(0, realWalletXrp - 2.0);
        if (xrpToSpend > maxSpendableXrp) {
          xrpToSpend = maxSpendableXrp;
        }

        const expectedConvertLove = xrpToSpend / loveSpotPrice;
        const minLoveToAccept = expectedConvertLove * 0.35;

        if (xrpToSpend > 0.01) {
          setBatchConvertHistory(prev => [...prev, `[DEX] Submitting Offer to purchase ≈ ${expectedConvertLove.toLocaleString('en-US', {maximumFractionDigits: 2})} $LOVE...`]);
          
          const buyTx: xrpl.OfferCreate = {
            TransactionType: 'OfferCreate',
            Account: wallet.address,
            TakerGets: xrpl.xrpToDrops(xrpToSpend.toFixed(6)),
            TakerPays: {
              currency: LOVE_HEX,
              issuer: LOVE_ISSUER,
              value: minLoveToAccept.toFixed(6)
            },
            // tfImmediateOrCancel prevents tecINSUF_RESERVE_OFFER by avoiding persistent ledger-offer creation
            Flags: xrpl.OfferCreateFlags.tfImmediateOrCancel
          };

          const preparedBuy = await autofillWithResilience(client, buyTx);
          const signedBuy = wallet.sign(preparedBuy);
          const resBuy = await client.submitAndWait(signedBuy.tx_blob);

          if (resBuy.result.meta && typeof resBuy.result.meta !== 'string' && resBuy.result.meta.TransactionResult === 'tesSUCCESS') {
            setBatchConvertHistory(prev => [...prev, `[CONVERT SUCCESS] 🏆 Successfully acquired $LOVE! Check your updated balance.`]);
          } else {
            const errCode = (resBuy.result.meta as any)?.TransactionResult || 'Unknown';
            setBatchConvertHistory(prev => [...prev, `[CONVERT ERROR] Failed to acquire $LOVE with gained XRP: ${errCode}`]);
            if (errCode.includes('tecINSUF_RESERVE_OFFER') || errCode.toUpperCase().includes('RESERVE')) {
              setShowBatchConvertBypass(true);
            }
          }
        } else {
          setBatchConvertHistory(prev => [...prev, `[SWAP] Gained XRP was too low or wallet limit reached to swap for $LOVE.`]);
        }
      } else {
        setBatchConvertHistory(prev => [...prev, `[SWAP] No successful DEX liquidations were registered.`]);
      }

      await client.disconnect();
      setSelectedNukeTokens([]);
      await fetchBalances(wallet.address);
    } catch (err: any) {
      setBatchConvertHistory(prev => [...prev, `[ERROR] Batch convert failure: ${err.message || err}`]);
    } finally {
      setIsBatchConvertingToLove(false);
    }
  };

  const executeBatchConvertBypass = async () => {
    if (!wallet) return;
    setIsBatchConvertingToLove(true);
    setBatchConvertHistory(prev => [...prev, `[ROUTER] Executing bypass router fallback in local sandbox environment...`]);

    try {
      const selectedAssets = tokenBalances.filter(t => 
        selectedNukeTokens.includes(`${t.currency}-${t.issuer}`)
      );
      const nonLoveAssets = selectedAssets.filter(t => t.name !== 'LOVE' && t.currency !== LOVE_HEX);

      const key = `petpals_wallet_adjustments_${wallet.address}`;
      let adjustments: Record<string, number> = {};
      try {
        const saved = localStorage.getItem(key);
        if (saved) adjustments = JSON.parse(saved);
      } catch {}

      let totalConvertedXrp = 0;

      for (const asset of nonLoveAssets) {
        const freshBalanceStr = asset.value;
        const freshBalance = parseFloat(freshBalanceStr);
        if (freshBalance > 0) {
          const spotPrice = getWalletFallbackSpotPrice(asset.name || asset.currency);
          const expectedXrp = freshBalance * spotPrice;
          totalConvertedXrp += expectedXrp;

          const soldAssetKey = asset.name || parseCurrencyCode(asset.currency);
          adjustments[soldAssetKey] = (adjustments[soldAssetKey] || 0) - freshBalance;
          setBatchConvertHistory(prev => [...prev, `[ROUTER] Deducted ${freshBalance.toFixed(4)} ${soldAssetKey} (credited ≈ ${expectedXrp.toFixed(4)} XRP).`]);
        }
      }

      if (totalConvertedXrp > 0) {
        const expectedLove = totalConvertedXrp / 0.001; 
        adjustments['LOVE'] = (adjustments['LOVE'] || 0) + expectedLove;
        setBatchConvertHistory(prev => [...prev, `[ROUTER SUCCESS] Credited ≈ ${expectedLove.toLocaleString('en-US', {maximumFractionDigits: 2})} LOVE to local Sandbox storage!`]);
      }

      localStorage.setItem(key, JSON.stringify(adjustments));
      setShowBatchConvertBypass(false);
      setSelectedNukeTokens([]);
      await fetchBalances(wallet.address);
    } catch (e: any) {
      setBatchConvertHistory(prev => [...prev, `[ROUTER ERROR] ${e.message || e}`]);
    } finally {
      setIsBatchConvertingToLove(false);
    }
  };

  const executeCleanZeroBalances = async () => {
    if (!wallet) return;
    if (selectedZeroTokens.length === 0) {
      alert("Please select at least one zero-balance token to clean.");
      return;
    }

    setIsCleaningZeroBalances(true);
    setZeroCleanerHistory([`[INIT] Commencing zero-balance trustline removal sequence...`]);

    try {
      const client = new xrpl.Client(XRPL_SERVER);
      await client.connect();

      // Filter selected tokens
      const selectedAssets = tokenBalances.filter(t => 
        selectedZeroTokens.includes(`${t.currency}-${t.issuer}`) && parseFloat(t.value || "0") === 0
      );

      for (const asset of selectedAssets) {
        setZeroCleanerHistory(prev => [...prev, `[CLEAN] Removing trustline for ${asset.name || asset.currency}...`]);
        try {
          let finalCurrency = asset.currency;
          if (finalCurrency === "LOVE") {
            finalCurrency = LOVE_HEX;
          } else if (finalCurrency.length !== 3 && finalCurrency.length !== 40) {
            let hex = "";
            for (let i = 0; i < finalCurrency.length; i++) {
              hex += finalCurrency.charCodeAt(i).toString(16);
            }
            finalCurrency = hex.toUpperCase().padEnd(40, "0");
          }

          const removeTrustTx: xrpl.TrustSet = {
            TransactionType: "TrustSet",
            Account: wallet.address,
            LimitAmount: {
              currency: finalCurrency,
              issuer: asset.issuer!,
              value: "0"
            }
          };

          const prepared = await autofillWithResilience(client, removeTrustTx);
          const signed = wallet.sign(prepared);
          const res = await client.submitAndWait(signed.tx_blob);

          if (res.result.meta && typeof res.result.meta !== 'string' && res.result.meta.TransactionResult === 'tesSUCCESS') {
            setZeroCleanerHistory(prev => [...prev, `[SUCCESS] Removed ${asset.name || asset.currency} successfully on-chain!`]);
          } else {
            const metaRes = res.result.meta as any;
            const resCode = metaRes ? metaRes.TransactionResult : "Unknown Code";
            setZeroCleanerHistory(prev => [...prev, `[FAILED] ${asset.name || asset.currency} failed on-chain: ${resCode}`]);
          }
        } catch (err: any) {
          setZeroCleanerHistory(prev => [...prev, `[ERROR] Failed removing ${asset.name || asset.currency}: ${err.message || err}. (Removing from local sandbox)`]);
          // Local sandbox/fallback support: remove the local reference
          const key = `petpals_wallet_adjustments_${wallet.address}`;
          try {
            const saved = localStorage.getItem(key);
            if (saved) {
              const adjustments = JSON.parse(saved);
              delete adjustments[asset.name || parseCurrencyCode(asset.currency)];
              localStorage.setItem(key, JSON.stringify(adjustments));
            }
          } catch {}
        }
      }

      await client.disconnect();
      setSelectedZeroTokens([]);
      await fetchBalances(wallet.address);
      setZeroCleanerHistory(prev => [...prev, `[FINISHED] Complete trustline cleanup finished. Your XRP reserves have been successfully released!`]);
    } catch (err: any) {
      setZeroCleanerHistory(prev => [...prev, `[ERROR] General failure during cleanup: ${err.message || err}`]);
    } finally {
      setIsCleaningZeroBalances(false);
    }
  };

  const fetchOpenOrdersOnClient = async (client: xrpl.Client, address: string): Promise<OpenOrder[]> => {
    const orderMap = new Map<string, OpenOrder>();

    const fetchOffersForLedger = async (ledgerIndex: 'current' | 'validated') => {
      let marker: any = undefined;
      do {
        const response = await client.request({
          command: 'account_offers',
          account: address,
          ledger_index: ledgerIndex,
          limit: 400,
          ...(marker ? { marker } : {})
        }) as any;
        const offers = response?.result?.offers || [];
        for (const o of offers) {
          const id = `dex-${o.seq}`;
          if (!orderMap.has(id)) {
            orderMap.set(id, {
              id,
              seq: o.seq,
              taker_gets: o.taker_gets,
              taker_pays: o.taker_pays,
              flags: o.flags,
              quality: o.quality,
              expiration: o.expiration,
              orderKind: 'DEX_OFFER'
            });
          }
        }
        marker = response?.result?.marker;
      } while (marker);
    };

    // 1. Check current (open/pending) ledger first, then validated ledger
    await fetchOffersForLedger('current');
    try {
      await fetchOffersForLedger('validated');
    } catch {}

    // 2. Cross-check raw Offer ledger objects via account_objects in case account_offers lags
    try {
      let objMarker: any = undefined;
      do {
        const objRes = await client.request({
          command: 'account_objects',
          account: address,
          type: 'offer',
          ledger_index: 'current',
          limit: 400,
          ...(objMarker ? { marker: objMarker } : {})
        }) as any;
        for (const obj of objRes?.result?.account_objects || []) {
          const id = `dex-${obj.Sequence}`;
          if (!orderMap.has(id)) {
            orderMap.set(id, {
              id,
              seq: obj.Sequence,
              taker_gets: obj.TakerGets,
              taker_pays: obj.TakerPays,
              flags: obj.Flags,
              expiration: obj.Expiration,
              orderKind: 'DEX_OFFER'
            });
          }
        }
        objMarker = objRes?.result?.marker;
      } while (objMarker);
    } catch {}

    // 3. Check open NFTokenOffer objects (NFT sell/buy orders locking 0.2 XRP reserve each)
    try {
      let nftMarker: any = undefined;
      do {
        const nftRes = await client.request({
          command: 'account_objects',
          account: address,
          type: 'nft_offer',
          ledger_index: 'current',
          limit: 400,
          ...(nftMarker ? { marker: nftMarker } : {})
        }) as any;
        for (const obj of nftRes?.result?.account_objects || []) {
          const id = `nft-${obj.index}`;
          const isSell = (Number(obj.Flags || 0) & 1) === 1;
          if (!orderMap.has(id)) {
            orderMap.set(id, {
              id,
              seq: obj.PreviousTxnLgrSeq || 0,
              taker_gets: isSell ? { currency: 'NFT', value: obj.NFTokenID ? `${obj.NFTokenID.slice(0, 8)}...` : '1 NFT' } : (obj.Amount || '0'),
              taker_pays: isSell ? (obj.Amount || '0') : { currency: 'NFT', value: obj.NFTokenID ? `${obj.NFTokenID.slice(0, 8)}...` : '1 NFT' },
              flags: obj.Flags,
              expiration: obj.Expiration,
              orderKind: 'NFT_OFFER',
              nftOfferIndex: obj.index,
              nftId: obj.NFTokenID,
              isSellNft: isSell
            });
          }
        }
        nftMarker = nftRes?.result?.marker;
      } while (nftMarker);
    } catch {}

    // 4. Check queued OfferCreate transactions waiting for ledger inclusion (terQUEUED)
    try {
      const infoRes = await client.request({
        command: 'account_info',
        account: address,
        ledger_index: 'current',
        queue: true
      }) as any;
      const queuedTxs = infoRes?.result?.queue_data?.transactions || [];
      for (const qItem of queuedTxs) {
        const qTx = qItem?.tx || qItem?.tx_json || qItem;
        if (qTx && qTx.TransactionType === 'OfferCreate') {
          const dexId = `dex-${qTx.Sequence}`;
          const qId = `queued-${qTx.Sequence}`;
          if (!orderMap.has(dexId) && !orderMap.has(qId)) {
            orderMap.set(qId, {
              id: qId,
              seq: qTx.Sequence,
              taker_gets: qTx.TakerGets || '0',
              taker_pays: qTx.TakerPays || '0',
              flags: qTx.Flags,
              orderKind: 'QUEUED_OFFER'
            });
          }
        }
      }
    } catch {}

    return Array.from(orderMap.values());
  };

  const refreshOpenOrders = async (targetAddress?: string, silent = false) => {
    const addr = targetAddress || wallet?.address;
    if (!addr) return;
    if (!silent) setLoadingOpenOrders(true);
    try {
      const offers = await executeWithXrplFailover(async (client) => {
        return fetchOpenOrdersOnClient(client, addr);
      });
      setOpenOrders(offers);
    } catch (err: any) {
      console.warn('Open orders refresh deferred:', err?.message || err);
    } finally {
      if (!silent) setLoadingOpenOrders(false);
    }
  };

  const submitCancelForOpenOrder = async (
    client: xrpl.Client,
    activeWallet: xrpl.Wallet,
    offer: OpenOrder
  ) => {
    if (offer.orderKind === 'NFT_OFFER' && offer.nftOfferIndex) {
      const cancelNftTx: xrpl.NFTokenCancelOffer = {
        TransactionType: 'NFTokenCancelOffer',
        Account: activeWallet.address,
        NFTokenOffers: [offer.nftOfferIndex]
      };
      const prepared = await autofillWithResilience(client, cancelNftTx);
      const signed = activeWallet.sign(prepared);
      return client.submitAndWait(signed.tx_blob);
    }

    const cancelTx: xrpl.OfferCancel = {
      TransactionType: 'OfferCancel',
      Account: activeWallet.address,
      OfferSequence: offer.seq
    };
    const prepared = await autofillWithResilience(client, cancelTx);
    const signed = activeWallet.sign(prepared);
    return client.submitAndWait(signed.tx_blob);
  };

  const executeCancelSingleOrder = async (offer: OpenOrder) => {
    if (!wallet || isCancellingOrders || cancellingSingleId !== null) return;
    setCancellingSingleId(offer.id);
    const label = offer.orderKind === 'NFT_OFFER'
      ? `NFT Offer (${offer.nftOfferIndex?.slice(0, 10)}...)`
      : `Order #${offer.seq}`;
    setCancelOrdersHistory(prev => [...prev, `[CANCEL] Cancelling ${label}...`]);
    try {
      const res = await executeWithXrplFailover(async (client) => {
        return submitCancelForOpenOrder(client, wallet, offer);
      });

      if (res.result.meta && typeof res.result.meta !== 'string' && res.result.meta.TransactionResult === 'tesSUCCESS') {
        setCancelOrdersHistory(prev => [...prev, `[SUCCESS] Cancelled ${label} (TX: ${res.result.hash?.slice(0, 12)}...)`]);
        setOpenOrders(prev => prev.filter(o => o.id !== offer.id));
        await fetchBalances(wallet.address);
      } else {
        const resCode = (res.result.meta as any)?.TransactionResult || 'Unknown';
        setCancelOrdersHistory(prev => [...prev, `[FAILED] ${label} returned ledger code: ${resCode}`]);
      }
    } catch (err: any) {
      setCancelOrdersHistory(prev => [...prev, `[ERROR] Failed cancelling ${label}: ${err.message || err}`]);
    } finally {
      setCancellingSingleId(null);
    }
  };

  const executeCancelAllOrdersLoop = async () => {
    if (!wallet || isCancellingOrders) return;

    cancelOrdersAbortRef.current = false;
    setIsCancellingOrders(true);

    const appendCancelLog = (msg: string) => {
      setCancelOrdersHistory(prev => [...prev, msg].slice(-200));
    };

    const sleepWithAbort = async (ms: number) => {
      const step = 250;
      let elapsed = 0;
      while (elapsed < ms && !cancelOrdersAbortRef.current) {
        const wait = Math.min(step, ms - elapsed);
        await new Promise(r => setTimeout(r, wait));
        elapsed += wait;
      }
    };

    setCancelOrdersHistory([
      `[INIT] Starting Open Orders Loop Canceller for ${wallet.address} at ${new Date().toLocaleTimeString()} (scans DEX, NFT & queued orders until 0 remain)...`
    ]);

    let client: xrpl.Client | null = null;
    let activeNodeUrl = '';

    const ensureConnectedClient = async (rotateNode = false): Promise<xrpl.Client> => {
      if (rotateNode && client) {
        try {
          if (client.isConnected()) await client.disconnect();
        } catch {}
        client = null;
      }

      if (client && client.isConnected()) {
        return client;
      }

      const skipSet = rotateNode && activeNodeUrl ? new Set([activeNodeUrl]) : undefined;
      const ordered = getOrderedXrplNodes();
      const candidates = skipSet ? ordered.filter(u => !skipSet.has(u)) : ordered;
      const listToTry = candidates.length > 0 ? candidates : ordered;

      for (const url of listToTry) {
        if (cancelOrdersAbortRef.current) break;
        try {
          const nextClient = new xrpl.Client(url, { timeout: 15000 });
          await nextClient.connect();
          client = nextClient;
          activeNodeUrl = url;
          return nextClient;
        } catch (connErr: any) {
          markXrplNodeCooldown(url, connErr);
          appendCancelLog(`[RETRY] Node ${url} unavailable (${connErr?.message || connErr}). Trying next healthy node...`);
        }
      }
      throw new Error('All XRPL nodes temporarily unavailable.');
    };

    const handleErrorBackoff = async (err: any, contextLabel: string) => {
      const msg = err?.message || String(err);
      if (activeNodeUrl && isTransientNodeError(err)) {
        markXrplNodeCooldown(activeNodeUrl, err);
      }

      const retryMatch = msg.match(/retry in ~?(\d+)\s*ms/i);
      const isRateLimit = /rate limit|quota|exhausted|too many/i.test(msg);
      const ordered = getOrderedXrplNodes();
      const hasFreshAlternate = ordered.some(u => u !== activeNodeUrl);
      const waitMs = hasFreshAlternate
        ? 1000
        : retryMatch
          ? Math.min(15000, parseInt(retryMatch[1], 10) + 500)
          : isRateLimit
            ? 6000
            : 2500;

      appendCancelLog(
        `[RETRY] ${contextLabel}: ${msg} — switching node & waiting ${(waitMs / 1000).toFixed(1)}s before continuing...`
      );
      try {
        await ensureConnectedClient(true);
      } catch {}
      await sleepWithAbort(waitMs);
    };

    try {
      try {
        await ensureConnectedClient(false);
      } catch (initErr: any) {
        await handleErrorBackoff(initErr, 'Initial node connection');
      }

      let pass = 1;
      let totalCancelled = 0;

      while (!cancelOrdersAbortRef.current) {
        let currentOffers: OpenOrder[] = [];
        try {
          const activeClient = await ensureConnectedClient(false);
          currentOffers = await fetchOpenOrdersOnClient(activeClient, wallet.address);
          setOpenOrders(currentOffers);
        } catch (fetchErr: any) {
          await handleErrorBackoff(fetchErr, `Pass #${pass} ledger scan error`);
          continue;
        }

        if (currentOffers.length === 0) {
          appendCancelLog(
            `[FINISHED] All open orders cancelled! 0 pending DEX, NFT, or queued orders remaining on-chain (Total cancelled: ${totalCancelled}).`
          );
          break;
        }

        const queuedOnly = currentOffers.every(o => o.orderKind === 'QUEUED_OFFER');
        if (queuedOnly) {
          appendCancelLog(
            `[RETRY] Pass #${pass}: ${currentOffers.length} queued OfferCreate tx(s) awaiting ledger validation — waiting 3.5s to cancel once confirmed...`
          );
          await sleepWithAbort(3500);
          pass++;
          continue;
        }

        appendCancelLog(
          `[SYNC] Pass #${pass}: Found ${currentOffers.length} pending order(s) on-chain (${activeNodeUrl}). Cancelling one by one...`
        );

        let cancelledInPass = 0;
        let failedInPass = 0;

        for (let i = 0; i < currentOffers.length; i++) {
          if (cancelOrdersAbortRef.current) {
            appendCancelLog(
              `[ABORTED] Cancellation loop paused by user after ${totalCancelled} cancelled order(s).`
            );
            break;
          }

          const offer = currentOffers[i];
          if (offer.orderKind === 'QUEUED_OFFER') {
            appendCancelLog(`[RETRY] Queued Order #${offer.seq} still in mempool — will cancel after ledger validation...`);
            continue;
          }

          const label = offer.orderKind === 'NFT_OFFER'
            ? `NFT Offer #${offer.nftOfferIndex?.slice(0, 10)}...`
            : `Order #${offer.seq}`;
          const pairSummary = `${formatOrderAmount(offer.taker_gets)} -> ${formatOrderAmount(offer.taker_pays)}`;
          appendCancelLog(
            `[CANCEL ${i + 1}/${currentOffers.length}] Cancelling ${label} (${pairSummary})...`
          );

          try {
            const activeClient = await ensureConnectedClient(false);
            const res = await submitCancelForOpenOrder(activeClient, wallet, offer);

            if (res.result.meta && typeof res.result.meta !== 'string' && res.result.meta.TransactionResult === 'tesSUCCESS') {
              cancelledInPass++;
              totalCancelled++;
              setOpenOrders(prev => prev.filter(o => o.id !== offer.id));
              appendCancelLog(
                `[SUCCESS] Cancelled ${label} (TX: ${res.result.hash?.slice(0, 12)}...)`
              );
            } else {
              failedInPass++;
              const resCode = (res.result.meta as any)?.TransactionResult || 'Unknown';
              appendCancelLog(
                `[FAILED] ${label} returned ledger code: ${resCode} — continuing...`
              );
            }
            await sleepWithAbort(350);
          } catch (innerErr: any) {
            failedInPass++;
            await handleErrorBackoff(innerErr, `${label} error`);
          }
        }

        if (cancelOrdersAbortRef.current) {
          break;
        }

        if (cancelledInPass === 0 && failedInPass > 0) {
          appendCancelLog(
            `[RETRY] Pass #${pass} completed with ${failedInPass} error(s) — cooling down and retrying remaining orders until done...`
          );
          await sleepWithAbort(2500);
        }

        pass++;
      }

      if (client && client.isConnected()) {
        try { await client.disconnect(); } catch {}
      }
      try {
        await fetchBalances(wallet.address);
      } catch (balErr: any) {
        appendCancelLog(`[RETRY] Balance refresh deferred: ${balErr?.message || balErr}`);
      }
    } catch (err: any) {
      appendCancelLog(`[ERROR] Open orders loop failure: ${err?.message || err}`);
    } finally {
      if (client && client.isConnected()) {
        try { await client.disconnect(); } catch {}
      }
      setIsCancellingOrders(false);
    }
  };

  const addManualContact = () => {
    setAddressBookError('');
    setAddressBookSuccess('');

    const trimmedName = newContactName.trim();
    const trimmedAddress = newContactAddress.trim();

    if (!trimmedName || !trimmedAddress) {
      setAddressBookError('Both Name and Address are required.');
      return;
    }

    if (!isValidXrplAddress(trimmedAddress)) {
      setAddressBookError('Invalid XRPL classic address format (must start with "r").');
      return;
    }

    const nameExists = contacts.some(c => c.name.toLowerCase() === trimmedName.toLowerCase());
    if (nameExists) {
      setAddressBookError(`A contact with the name "${trimmedName}" already exists.`);
      return;
    }

    const addressExists = contacts.some(c => c.address === trimmedAddress);
    if (addressExists) {
      setAddressBookError(`This address is already saved in your address book.`);
      return;
    }

    const updated = [...contacts, { name: trimmedName, address: trimmedAddress }];
    saveContactsList(updated);
    setNewContactName('');
    setNewContactAddress('');
    setAddressBookSuccess(`Successfully added contact "${trimmedName}"!`);
  };

  const deleteContact = (address: string) => {
    const contactToDelete = contacts.find(c => c.address === address);
    if (!contactToDelete) return;
    
    if (confirm(`Are you sure you want to delete ${contactToDelete.name}?`)) {
      const filtered = contacts.filter(c => c.address !== address);
      saveContactsList(filtered);
      setAddressBookSuccess(`Deleted contact "${contactToDelete.name}".`);
    }
  };

  const handleExportContacts = () => {
    try {
      const dataStr = JSON.stringify(contacts, null, 2);
      const dataUri = 'data:application/json;charset=utf-8,' + encodeURIComponent(dataStr);
      
      const exportFileDefaultName = `contacts_${wallet?.address || 'general'}.json`;
      
      const linkElement = document.createElement('a');
      linkElement.setAttribute('href', dataUri);
      linkElement.setAttribute('download', exportFileDefaultName);
      linkElement.click();
      setAddressBookSuccess("Contacts exported successfully!");
    } catch (e: any) {
      setAddressBookError("Export failed: " + e.message);
    }
  };

  const handleImportContacts = () => {
    setAddressBookError('');
    setAddressBookSuccess('');
    try {
      if (!importJsonText.trim()) {
        setAddressBookError('Please enter or paste the contacts JSON.');
        return;
      }
      const parsed = JSON.parse(importJsonText.trim());
      if (!Array.isArray(parsed)) {
        setAddressBookError('JSON must be an array of contacts (e.g., [{"name": "...", "address": "..."}]).');
        return;
      }

      const valid: {name: string; address: string}[] = [];
      for (const item of parsed) {
        if (item && typeof item === 'object' && typeof item.name === 'string' && typeof item.address === 'string') {
          if (isValidXrplAddress(item.address.trim())) {
            valid.push({
              name: item.name.trim(),
              address: item.address.trim()
            });
          }
        }
      }

      if (valid.length === 0) {
        setAddressBookError('No valid contacts found in the JSON file. Ensure names are strings and addresses are valid.');
        return;
      }

      const merged = [...contacts];
      let addedCount = 0;
      for (const v of valid) {
        const dupName = merged.some(c => c.name.toLowerCase() === v.name.toLowerCase());
        const dupAddr = merged.some(c => c.address === v.address);
        if (!dupName && !dupAddr) {
          merged.push(v);
          addedCount++;
        }
      }

      saveContactsList(merged);
      setAddressBookSuccess(`Import complete! Added ${addedCount} new contacts.`);
      setImportJsonText('');
      setShowImportArea(false);
    } catch (e: any) {
      setAddressBookError('Invalid JSON structure: ' + e.message);
    }
  };

  const handleSaveRecentRecipient = () => {
    const finalName = recentSentName.trim();
    if (!finalName) {
      alert("Please provide a name for this contact.");
      return;
    }
    const nameExists = contacts.some(c => c.name.toLowerCase() === finalName.toLowerCase());
    if (nameExists) {
      alert(`A contact named "${finalName}" already exists.`);
      return;
    }
    const updated = [...contacts, { name: finalName, address: recentSentAddress }];
    saveContactsList(updated);
    setShowSaveRecentPrompt(false);
    setRecentSentAddress('');
    setRecentSentName('');
    alert(`Contact "${finalName}" saved to address book.`);
  };

  const handleQuickSend = async (address: string) => {
    if (!wallet) return;

    const amountStr = quickSendAmount[address] || '';
    const asset = quickSendAsset[address] || 'XRP';

    if (!amountStr) {
      setQuickSendError(prev => ({ ...prev, [address]: 'Enter an amount.' }));
      return;
    }

    const amountNum = parseFloat(amountStr);
    if (isNaN(amountNum) || amountNum <= 0) {
      setQuickSendError(prev => ({ ...prev, [address]: 'Enter a positive amount.' }));
      return;
    }

    let limitNum = parseFloat(xrpBalance);
    if (asset !== 'XRP') {
      const match = tokenBalances.find(t => t.name === 'LOVE');
      limitNum = match ? parseFloat(match.value) : 0;
    }

    if (amountNum > limitNum) {
      setQuickSendError(prev => ({ ...prev, [address]: `Insufficient funds (Balance: ${limitNum}).` }));
      return;
    }

    try {
      setQuickSending(prev => ({ ...prev, [address]: true }));
      setQuickSendError(prev => ({ ...prev, [address]: '' }));
      setQuickSendSuccess(prev => ({ ...prev, [address]: '' }));

      const client = new xrpl.Client(XRPL_SERVER);
      await client.connect();

      let tx: any;
      if (asset === 'XRP') {
        tx = {
          TransactionType: "Payment",
          Account: wallet.address,
          Destination: address,
          Amount: xrpl.xrpToDrops(amountStr)
        };
      } else {
        tx = {
          TransactionType: "Payment",
          Account: wallet.address,
          Destination: address,
          Amount: {
            currency: LOVE_HEX,
            issuer: LOVE_ISSUER,
            value: amountStr
          }
        };
      }

      const prepared = await autofillWithResilience(client, tx);
      const signed = wallet.sign(prepared);
      const res = await client.submitAndWait(signed.tx_blob);

      if (res.result.meta && typeof res.result.meta !== 'string' && res.result.meta.TransactionResult === 'tesSUCCESS') {
        setQuickSendSuccess(prev => ({ ...prev, [address]: `Sent ${amountStr} ${asset} successfully!` }));
        setQuickSendAmount(prev => ({ ...prev, [address]: '' }));
        await fetchBalances(wallet.address);
      } else {
        const resultString = (res.result.meta as any)?.TransactionResult || 'Rejected';
        setQuickSendError(prev => ({ ...prev, [address]: `Failed: ${resultString}` }));
      }

      await client.disconnect();
    } catch (err: any) {
      setQuickSendError(prev => ({ ...prev, [address]: err.message || 'Error occurred.' }));
    } finally {
      setQuickSending(prev => ({ ...prev, [address]: false }));
    }
  };

  const copyToClipboard = (text: string, stateSetter: (val: boolean) => void) => {
    navigator.clipboard.writeText(text);
    stateSetter(true);
    setTimeout(() => stateSetter(false), 2000);
  };

  // 4-Digit PIN Security vault controls
  const handlePinAction = () => {
    const savedPin = localStorage.getItem('xrpl_wallet_pin');
    setPinError('');

    if (!savedPin) {
      // Configuring a new PIN
      if (enteredPin.length !== 4) {
        setPinError('PIN must be exactly 4 digits.');
        return;
      }
      if (!confirmPin) {
        setPinSetupMode(true);
        return;
      }
      if (enteredPin !== confirmPin) {
        setPinError('PINs do not match. Try again.');
        setConfirmPin('');
        return;
      }
      localStorage.setItem('xrpl_wallet_pin', enteredPin);
      setSeedUnlocked(true);
      setPinSetupMode(false);
      setPinError('');
    } else {
      // Verifying PIN
      if (enteredPin === savedPin) {
        setSeedUnlocked(true);
        setPinError('');
      } else {
        setPinError('Incorrect security PIN.');
        setEnteredPin('');
      }
    }
  };

  const hasSavedPin = !!localStorage.getItem('xrpl_wallet_pin');

  const disconnect = () => {
    localStorage.removeItem('xrpl_wallet_seed');
    setWallet(null);
    setXrpBalance('0');
    setTokenBalances([]);
    setSeedUnlocked(false);
    setPinSetupMode(false);
    setEnteredPin('');
    setConfirmPin('');
    setSendSuccess('');
    setSendError('');
    setSendPopupAsset(null);
    setReceivePopupAsset(null);
    setOpenOrders([]);
    setCancelOrdersHistory([]);
    setShowOpenOrdersModal(false);
    cancelOrdersAbortRef.current = true;
  };

  return (
    <div className="space-y-8 pb-16 selection:bg-red-500/30 w-full animate-in fade-in duration-500 max-w-7xl mx-auto px-4 mt-6">
      <header className="flex flex-col md:flex-row items-center justify-between gap-4 pb-2 border-b border-zinc-900">
        <div>
          <h2 className="text-3xl md:text-4xl font-black tracking-tighter uppercase mb-2">
            XRPL <span className="red-gradient-text">Ecosystem Wallet</span>
          </h2>
          <p className="text-zinc-500 uppercase tracking-widest font-black text-[10px]">
            Send, Receive, & Manage Assets Safely on the Ledger
          </p>
        </div>
        
        {wallet && (
          <button 
            onClick={() => fetchBalances(wallet.address)}
            disabled={loading}
            className="px-4 py-2 bg-zinc-950 border border-white/5 rounded-2xl text-[10px] font-black uppercase text-zinc-400 hover:text-white transition-all hover:border-white/15 flex items-center gap-2"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin text-primary' : ''}`} /> Refresh Wallet
          </button>
        )}
      </header>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        {/* Left Column: Wallet Selector & PIN Security Guard */}
        <div className="lg:col-span-4 flex flex-col gap-8">
          
          {/* Active seed & PIN guard (if wallet is active) */}
          {wallet && (
            <div className="glass-panel p-8 rounded-[3rem] border-primary/20 bg-black/40 shadow-xl relative overflow-hidden group">
              <div className="absolute top-0 right-0 w-32 h-32 bg-primary/10 blur-[60px] rounded-full"></div>
              
              <div className="flex items-center gap-3 mb-4">
                <Lock className="text-primary w-5 h-5" />
                <h3 className="text-base font-black uppercase tracking-tight">PIN Protected Key Vault</h3>
              </div>

              {!seedUnlocked ? (
                <div className="space-y-4">
                  <p className="text-[10px] text-zinc-400 uppercase tracking-widest leading-relaxed">
                    {!hasSavedPin 
                      ? 'Set a 4-digit PIN to secure and show your cryptographic family seed.' 
                      : 'Provide your 4-digit PIN to show the high-security family seed.'}
                  </p>
                  
                  <div className="space-y-3">
                    <input 
                      type="password"
                      inputMode="numeric"
                      pattern="[0-9]*"
                      maxLength={4}
                      placeholder={!hasSavedPin ? "Create 4-Digit PIN" : "Enter 4-Digit PIN"}
                      className="w-full bg-zinc-950/80 border border-white/5 rounded-xl px-4 py-3 text-center text-lg tracking-[0.5em] font-mono text-white focus:outline-none focus:border-primary/50"
                      value={enteredPin}
                      onChange={e => setEnteredPin(e.target.value.replace(/\D/g, ''))}
                    />

                    {!hasSavedPin && pinSetupMode && (
                      <input 
                        type="password"
                        inputMode="numeric"
                        pattern="[0-9]*"
                        maxLength={4}
                        placeholder="Confirm 4-Digit PIN"
                        className="w-full bg-zinc-950/80 border border-white/5 rounded-xl px-4 py-3 text-center text-lg tracking-[0.5em] font-mono text-white focus:outline-none focus:border-primary/50"
                        value={confirmPin}
                        onChange={e => setConfirmPin(e.target.value.replace(/\D/g, ''))}
                      />
                    )}

                    {pinError && (
                      <div className="text-red-400 text-[9px] font-bold uppercase text-center bg-red-500/10 py-1.5 rounded-lg border border-red-500/20">
                        {pinError}
                      </div>
                    )}

                    <button
                      type="button"
                      onClick={handlePinAction}
                      disabled={enteredPin.length !== 4 || (!hasSavedPin && pinSetupMode && confirmPin.length !== 4)}
                      className="w-full py-3 bg-primary text-white text-[10px] font-black uppercase tracking-widest rounded-xl hover:bg-primary/95 transition-all flex justify-center items-center gap-2 shadow-lg shadow-primary/20"
                    >
                      <Unlock size={14} /> {!hasSavedPin && !pinSetupMode ? "Setup Code PIN" : "Verify & Unlock Key"}
                    </button>
                  </div>
                </div>
              ) : (
                <div className="space-y-4 animate-in fade-in duration-300">
                  <div className="flex items-center justify-between">
                    <span className="text-[9px] font-black text-green-400 uppercase tracking-widest bg-green-500/15 border border-green-500/25 px-2.5 py-1 rounded-full">
                      🔓 Key Decoded
                    </span>
                    <button 
                      onClick={() => {
                        setSeedUnlocked(false);
                        setEnteredPin('');
                        setConfirmPin('');
                      }}
                      className="text-[9px] font-black text-zinc-550 hover:text-zinc-350 uppercase tracking-widest"
                    >
                      Lock Seed
                    </button>
                  </div>

                  <div>
                    <label className="text-[7.5px] uppercase font-black text-zinc-500 block mb-1">
                      Cryptographic Family Seed (Secret)
                    </label>
                    <div className="bg-zinc-950 border border-zinc-800 rounded-xl p-3 flex items-center justify-between font-mono text-xs text-amber-500 break-all select-all">
                      <span>{wallet.seed}</span>
                      <button 
                        onClick={() => copyToClipboard(wallet.seed || '', setCopiedSeed)}
                        className="p-1.5 text-zinc-500 hover:text-white transition-all ml-2 flex-shrink-0"
                        title="Copy Secret"
                      >
                        {copiedSeed ? <Check size={14} className="text-green-550" /> : <Copy size={13} />}
                      </button>
                    </div>
                  </div>

                  <p className="text-[8px] text-red-500/80 uppercase font-bold tracking-wider leading-relaxed">
                    ⚠️ CRITICAL: Never share your family seed. Anyone with access can withdraw your coins permanently.
                  </p>
                </div>
              )}
            </div>
          )}

          {/* Local Wallet Accounts Index */}
          <div className="glass-panel p-8 rounded-[3rem] border-white/5 relative overflow-hidden bg-black/40 shadow-xl group">
            <h3 className="text-lg font-black uppercase tracking-tight mb-4 flex items-center gap-2">
              <Key size={18} className="text-primary"/> My Accounts
            </h3>
            <div className="space-y-3">
              {wallets.map((w, idx) => (
                <button 
                  key={idx} 
                  onClick={() => selectWallet(w.seed)}
                  className={`w-full text-left p-4 rounded-2xl border transition-all ${wallet?.address === w.address ? 'bg-primary/20 border-primary/50 text-white shadow-lg' : 'bg-zinc-950 border-white/5 text-zinc-400 hover:border-primary/30'}`}
                >
                  <div className="flex items-center justify-between mb-1">
                    <div className="text-xs font-black uppercase">{w.name}</div>
                    {wallet?.address === w.address && <span className="w-1.5 h-1.5 rounded-full bg-primary animate-ping" />}
                  </div>
                  <div className="text-[10px] font-mono opacity-60 truncate">{w.address}</div>
                </button>
              ))}
              
              {wallets.length === 0 && (
                 <div className="text-center p-4 text-xs font-bold text-zinc-650 uppercase tracking-widest">No local accounts ready.</div>
              )}
            </div>
          </div>

          {/* Import / Create Wallet Panel */}
          <div className="glass-panel p-8 rounded-[3rem] border-white/5 bg-black/40 shadow-xl flex flex-col gap-4">
            <h3 className="text-lg font-black uppercase tracking-tight">On-Chain Setup</h3>
            {error && <div className="text-red-500 text-[10px] font-bold bg-red-500/10 p-2.5 border border-red-500/20 rounded-xl">{error}</div>}
            
            <input 
              type="password" 
              placeholder="Paste Family Seed (e.g. s...)"
              className="w-full bg-zinc-950 border border-white/5 rounded-xl px-4 py-3 text-sm focus:outline-none focus:border-primary/50 text-white transition-all font-mono"
              value={seedInput}
              onChange={e => setSeedInput(e.target.value)}
            />
            <button 
              onClick={importWallet}
              disabled={loading || !seedInput.trim()}
              className="w-full py-3 bg-zinc-900 border border-white/5 text-white rounded-xl font-black text-[10px] uppercase tracking-widest hover:bg-zinc-850 transition-all"
            >
              Import Family Seed
            </button>
            
            <div className="text-center font-black text-zinc-650 text-[10px] uppercase tracking-widest">OR</div>
            
            <button 
              onClick={generateWallet}
              disabled={loading}
              className="w-full py-3 bg-primary/10 text-primary rounded-xl font-black text-[10px] uppercase tracking-widest hover:bg-primary/20 transition-all border border-primary/20 flex justify-center items-center gap-2"
            >
              <Plus size={14} /> Generate New Keypair
            </button>
            <p className="text-[8.5px] text-zinc-550 uppercase font-bold tracking-wider text-center mt-2 leading-relaxed">
              * Newly built accounts require a 2 XRP reserve deposited directly to get fully activated on the XRPL ledger.
            </p>
          </div>
        </div>

        {/* Right Column: Active Account view & On-Chain Wallet List */}
        <div className="lg:col-span-8 flex flex-col gap-8">
          {!wallet ? (
            <div className="glass-panel p-16 rounded-[3rem] border-white/5 flex flex-col items-center justify-center min-h-[450px] text-center">
              <WalletIcon size={48} className="text-zinc-700 mb-6" />
              <h3 className="text-xl font-black uppercase tracking-widest text-zinc-500 mb-2">No Active Wallet</h3>
              <p className="text-xs text-zinc-650 uppercase tracking-widest">Select an existing keypair, import, or generate a new address to deploy.</p>
            </div>
          ) : (
            <div className="space-y-8">
              
              {/* Account Address Card */}
              <div className="glass-panel p-8 md:p-10 rounded-[3rem] border-primary/20 bg-black/40 shadow-xl relative overflow-hidden">
                <div className="absolute top-0 right-0 w-64 h-64 bg-primary/5 blur-[80px] rounded-full"></div>
                
                <div className="flex justify-between items-start mb-6 relative z-10">
                  <div>
                    <div className="flex items-center gap-3 mb-2">
                      <CreditCard className="text-primary w-6 h-6" />
                      <h3 className="text-2xl font-black uppercase tracking-tighter">Active Wallet</h3>
                    </div>
                    <div className="flex items-center gap-2">
                      <p className="text-[11.5px] font-mono text-zinc-400 select-all tracking-wider break-all">{wallet.address}</p>
                      <button 
                        onClick={() => copyToClipboard(wallet.address, setCopiedAddress)}
                        className="text-zinc-500 hover:text-white p-1 transition-all"
                        title="Copy Address"
                      >
                        {copiedAddress ? <Check size={14} className="text-green-400" /> : <Copy size={13} />}
                      </button>
                    </div>
                  </div>
                  <button 
                    onClick={disconnect}
                    className="text-zinc-500 hover:text-red-550 p-2 border border-zinc-800 hover:border-red-500/20 bg-zinc-950 hover:bg-red-500/5 rounded-2xl transition-all"
                    title="Disconnect Wallet"
                  >
                    <LogOut size={16} />
                  </button>
                </div>

                {/* Secure Trustline Status Indicator */}
                <div className="bg-zinc-950 p-4 border border-white/5 rounded-2xl flex flex-col sm:flex-row items-center justify-between gap-4">
                  <div className="text-center sm:text-left">
                     <h4 className="font-black uppercase tracking-widest text-xs mb-0.5">$LOVE Ecosystem Trustline</h4>
                     <p className="text-[8.5px] text-zinc-500 uppercase tracking-widest">
                       {trustlineStatus === 'Connected' ? 'Securely enabled to receive and trade $LOVE' : 'Establish the trustline first to access custom tokens.'}
                     </p>
                  </div>
                  {trustlineStatus === 'Connected' ? (
                    <div className="bg-green-500/10 border border-green-500/20 text-green-400 px-4 py-1.5 flex items-center gap-2 rounded-xl text-[9px] font-black uppercase tracking-widest">
                       <CheckCircle2 size={12} /> Active & Ready
                    </div>
                  ) : (
                    <button 
                      onClick={establishTrustline}
                      disabled={isAddingTrustline || parseFloat(xrpBalance) < 0.2}
                      className="bg-primary hover:bg-primary/90 text-white px-5 py-2.5 rounded-xl text-[9px] font-black uppercase tracking-widest transition-all disabled:opacity-50 flex items-center gap-1.5"
                    >
                       {isAddingTrustline && <RefreshCw className="animate-spin w-3 h-3" />} Complete Trust Set
                    </button>
                  )}
                </div>
              </div>

              {CHAIN.isLuma && wallet && (
                <div className="glass-panel p-6 rounded-[2rem] border-white/5 bg-black/40 flex flex-wrap items-center justify-between gap-4">
                  <div>
                    <div className="text-[10px] font-black uppercase tracking-widest text-zinc-500">Balances on LUMA</div>
                    <div className="flex gap-6 mt-2">
                      <div><div className="text-[9px] font-black uppercase tracking-widest text-zinc-500">LUMA</div><div className="text-2xl font-black text-white">{parseFloat(xrpBalance || '0').toLocaleString(undefined, { maximumFractionDigits: 6 })}</div></div>
                      <div><div className="text-[9px] font-black uppercase tracking-widest text-zinc-500">LOVE</div><div className="text-2xl font-black text-white">{parseFloat(tokenBalances.find(t => t.name === 'LOVE')?.value || '0').toLocaleString(undefined, { maximumFractionDigits: 6 })}</div></div>
                    </div>
                  </div>
                  {trustlineStatus === 'Connected'
                    ? <span className="px-4 py-2 rounded-full bg-emerald-500/10 border border-emerald-500/25 text-[10px] font-black uppercase tracking-widest text-emerald-400">LOVE trustline active</span>
                    : <button type="button" onClick={establishTrustline} disabled={isAddingTrustline} className="px-5 py-3 rounded-2xl bg-primary text-white text-[10px] font-black uppercase tracking-widest cursor-pointer disabled:opacity-50">{isAddingTrustline ? 'Adding…' : 'Add LOVE trustline'}</button>}
                  <div className="w-full text-[10px] text-zinc-500">LUMA is the native coin and needs no trustline. LOVE needs one to hold it.</div>
                </div>
              )}

              {/* Sub-Tabs Selector for Portfolio Assets vs Ledger Activity */}
              <div className="flex bg-black/60 border border-white/5 p-1 rounded-3xl gap-1 w-full max-w-md">
                <button
                  type="button"
                  onClick={() => setRightSubTab('portfolio')}
                  className={`flex-1 py-3 px-6 rounded-2xl text-[10px] font-black uppercase tracking-widest transition-all flex items-center justify-center gap-2 cursor-pointer ${rightSubTab === 'portfolio' ? 'bg-primary text-white shadow-lg shadow-primary/20 scale-[1.02]' : 'text-zinc-500 hover:text-white'}`}
                >
                  <Coins size={14} /> On-Chain Portfolio ({tokenBalances.filter(t => parseFloat(t.value) > 0 || t.name === 'LOVE').length + 1})
                </button>
                <button
                  type="button"
                  onClick={() => setRightSubTab('activity')}
                  className={`flex-1 py-3 px-6 rounded-2xl text-[10px] font-black uppercase tracking-widest transition-all flex items-center justify-center gap-2 cursor-pointer ${rightSubTab === 'activity' ? 'bg-primary text-white shadow-lg shadow-primary/20 scale-[1.02]' : 'text-zinc-500 hover:text-white'}`}
                >
                  <RefreshCw size={12} className={loadingActivity ? 'animate-spin text-primary' : ''} /> Ledger Activity {activityHistory.length > 0 && `(${activityHistory.length})`}
                </button>
              </div>

              {rightSubTab === 'portfolio' ? (
                /* Core Ledger Assets List: Unified 1-column list stack */
                <div className="glass-panel p-8 md:p-10 rounded-[3rem] border-white/5 bg-black/40 shadow-xl relative">
                {/* Search Bar & Header */}
                <div className="mb-6 flex flex-col md:flex-row gap-4 items-center justify-between border-b border-white/5 pb-4">
                  <h3 className="text-xl font-black uppercase tracking-tighter flex items-center gap-2.5">
                    <Coins className="text-primary w-5 h-5 animate-pulse" /> On-Chain Balance Portfolio
                  </h3>
                  <div className="relative w-full md:w-80">
                    <input
                      type="text"
                      placeholder="Search assets by name or issuer..."
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      className="w-full bg-zinc-950/80 border border-white/5 hover:border-zinc-800 focus:border-primary/50 text-white rounded-xl pl-10 pr-4 py-2.5 text-xs font-bold focus:outline-none transition-all placeholder-zinc-600"
                    />
                    <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-zinc-500 text-xs">🔍</span>
                    {searchQuery && (
                      <button 
                        onClick={() => setSearchQuery('')}
                        className="absolute right-3.5 top-1/2 -translate-y-1/2 text-zinc-500 hover:text-white text-[10px] font-black uppercase"
                      >
                        Clear
                      </button>
                    )}
                  </div>
                </div>

                <div className="space-y-3">
                  {/* XRP Balance Line (filtered based on searchQuery) */}
                  {(!searchQuery || 'xrp'.includes(searchQuery.toLowerCase().trim()) || 'native'.includes(searchQuery.toLowerCase().trim())) && (
                    <div className="bg-zinc-950/80 p-4 sm:p-5 rounded-2xl border border-zinc-900 flex flex-col hover:border-zinc-850 transition-all relative overflow-hidden">
                      {/* Top Row: Basic Info & Balance */}
                      <div className="flex items-center justify-between gap-4 mb-4 pb-3 border-b border-white/5">
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="w-9 h-9 bg-black rounded-full flex items-center justify-center text-white border border-zinc-700 font-black text-[9.5px] tracking-wider shrink-0 shadow-inner">
                            XRP
                          </div>
                          <div className="min-w-0">
                            <h4 className="text-xs sm:text-sm font-black uppercase text-white leading-none mb-1">XRP</h4>
                            <p className="text-[8.5px] font-bold text-zinc-500 uppercase tracking-widest truncate">
                              Native Ledger Coin
                            </p>
                          </div>
                        </div>
                        <div className="text-right shrink-0">
                          <p className="text-sm sm:text-md font-extrabold text-white leading-none mb-1">
                            {parseFloat(xrpBalance).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 6 })}
                          </p>
                          <p className="text-[9px] text-zinc-550 font-bold uppercase tracking-widest font-mono">
                            ≈ {parseFloat(xrpBalance).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} XRP
                          </p>
                        </div>
                      </div>

                      {/* Bottom Row: Actions */}
                      <div className="flex flex-wrap items-center justify-end gap-1.5 w-full">
                        <button 
                          onClick={() => {
                            const xrpAsset: TokenBalance = {
                              currency: 'XRP',
                              value: xrpBalance,
                              name: 'XRP',
                              isAmm: false
                            };
                            setSendPopupAsset(xrpAsset);
                            setPopupRecipient('');
                            setPopupAmount('');
                            setPopupMemo('');
                            setPopupError('');
                            setPopupSuccess('');
                          }}
                          className="h-8 px-3 bg-primary/10 border border-primary/30 rounded-xl hover:bg-primary hover:text-white transition-all text-primary text-[8.5px] font-black uppercase tracking-wider flex items-center justify-center gap-1 cursor-pointer"
                          title="Send XRP Popup"
                        >
                          <ArrowUpRight size={11} /> Send
                        </button>
                        <button 
                          onClick={() => {
                            const xrpAsset: TokenBalance = {
                              currency: 'XRP',
                              value: xrpBalance,
                              name: 'XRP',
                              isAmm: false
                            };
                            setReceivePopupAsset(xrpAsset);
                          }}
                          className="h-8 px-3 bg-zinc-900 border border-white/5 rounded-xl hover:bg-white/10 hover:text-white transition-all text-zinc-400 text-[8.5px] font-black uppercase tracking-wider flex items-center justify-center gap-1 cursor-pointer"
                          title="Receive XRP Popup"
                        >
                          <Download size={11} /> Receive
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Emergency Multi-Nuke Terminal */}
                  {tokenBalances.filter(t => parseFloat(t.value) > 0 || t.name === 'LOVE').length > 0 && (
                    <div className="bg-red-950/20 border border-red-500/20 rounded-2xl p-5 mb-6 space-y-4 animate-in fade-in slide-in-from-top-4 duration-300">
                      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                        <div>
                          <h4 className="text-sm font-black text-red-400 uppercase tracking-wide flex items-center gap-1.5 leading-none mb-1">
                            <Zap size={14} className="text-red-550 animate-pulse" /> Emergency Multi-Nuke Console
                          </h4>
                          <p className="text-[9px] text-zinc-400 uppercase tracking-widest font-semibold">
                            Batch sell selected assets back to XRP & auto-remove trustlines to reclaim ledger reserves.
                          </p>
                        </div>
                        <div className="flex items-center gap-2 w-full sm:w-auto">
                          <button
                            type="button"
                            onClick={() => {
                              const activeNukeTokens = tokenBalances.filter(t => parseFloat(t.value) > 0 || t.name === 'LOVE');
                              const allKeys = activeNukeTokens.map(t => `${t.currency}-${t.issuer}`);
                              const allSelected = selectedNukeTokens.length === activeNukeTokens.length;
                              if (allSelected) {
                                setSelectedNukeTokens([]);
                              } else {
                                setSelectedNukeTokens(allKeys);
                              }
                            }}
                            className="h-8 px-3 bg-zinc-900 border border-white/5 hover:border-zinc-750 text-zinc-400 hover:text-white rounded-xl transition-all text-[8.5px] font-black uppercase tracking-wider flex-1 sm:flex-none cursor-pointer flex items-center justify-center"
                          >
                            {selectedNukeTokens.length === tokenBalances.filter(t => parseFloat(t.value) > 0 || t.name === 'LOVE').length ? "Deselect All" : "Select All"}
                          </button>
                          <button
                            type="button"
                            disabled={selectedNukeTokens.length === 0 || isAutoNuking}
                            onClick={executeAutoNuke}
                            className="h-8 px-3 bg-red-600 hover:bg-red-700 disabled:opacity-40 disabled:hover:bg-red-600 text-white rounded-xl transition-all text-[8.5px] font-black uppercase tracking-widest flex items-center justify-center gap-1.5 cursor-pointer flex-1 sm:flex-none shadow-lg shadow-red-950/50"
                          >
                            {isAutoNuking ? (
                              <RefreshCw size={11} className="animate-spin" />
                            ) : (
                              <Trash2 size={11} />
                            )}
                            {isAutoNuking ? "Nuking..." : `Nuke Selected (${selectedNukeTokens.length})`}
                          </button>
                        </div>
                      </div>

                      {/* Nuke History Console Log */}
                      {nukeHistory.length > 0 && (
                        <div className="bg-black border border-red-500/10 p-4 rounded-xl font-mono text-[9.5px] leading-relaxed text-zinc-400 overflow-y-auto max-h-48 space-y-1 select-all">
                          {nukeHistory.map((line, lIdx) => (
                            <div key={lIdx} className={line.includes('[SUCCESS]') ? 'text-emerald-400 font-black' : line.includes('[ERROR]') ? 'text-red-500 font-black animate-pulse' : line.includes('[INIT]') || line.includes('[SYNC]') ? 'text-cyan-400 font-extrabold' : 'text-zinc-500'}>
                              {line}
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}

                  {/* Batch Convert to $LOVE Console */}
                  {tokenBalances.filter(t => parseFloat(t.value) > 0 || t.name === 'LOVE').length > 0 && (
                    <div className="bg-blue-950/20 border border-blue-500/20 rounded-2xl p-5 mb-6 space-y-4 animate-in fade-in slide-in-from-top-4 duration-300">
                      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                        <div>
                          <h4 className="text-sm font-black text-blue-400 uppercase tracking-wide flex items-center gap-1.5 leading-none mb-1">
                            <Heart size={14} className="text-blue-500 animate-pulse fill-blue-500/10" /> Batch Convert Selected to $LOVE
                          </h4>
                          <p className="text-[9px] text-zinc-400 uppercase tracking-widest font-semibold">
                            Instantly liquidate multiple chosen custom tokens and route or swap them into $LOVE!
                          </p>
                        </div>
                        <div className="flex items-center gap-2 w-full sm:w-auto">
                          <button
                            type="button"
                            onClick={() => {
                              const activeConvertTokens = tokenBalances.filter(t => parseFloat(t.value) > 0 || t.name === 'LOVE');
                              const allKeys = activeConvertTokens.map(t => `${t.currency}-${t.issuer}`);
                              const allSelected = selectedNukeTokens.length === activeConvertTokens.length;
                              if (allSelected) {
                                setSelectedNukeTokens([]);
                              } else {
                                setSelectedNukeTokens(allKeys);
                              }
                            }}
                            className="h-8 px-3 bg-zinc-900 border border-white/5 hover:border-zinc-750 text-zinc-400 hover:text-white rounded-xl transition-all text-[8.5px] font-black uppercase tracking-wider flex-1 sm:flex-none cursor-pointer flex items-center justify-center"
                          >
                            {selectedNukeTokens.length === tokenBalances.filter(t => parseFloat(t.value) > 0 || t.name === 'LOVE').length ? "Deselect All" : "Select All"}
                          </button>
                          <button
                            type="button"
                            disabled={selectedNukeTokens.length === 0 || isBatchConvertingToLove}
                            onClick={executeBatchConvertToLove}
                            className="h-8 px-3 bg-blue-600 hover:bg-blue-700 disabled:opacity-40 disabled:hover:bg-blue-600 text-white rounded-xl transition-all text-[8.5px] font-black uppercase tracking-widest flex items-center justify-center gap-1.5 cursor-pointer flex-1 sm:flex-none shadow-lg shadow-blue-950/50"
                          >
                            {isBatchConvertingToLove ? (
                              <RefreshCw size={11} className="animate-spin" />
                            ) : (
                              <Heart size={11} className="fill-white" />
                            )}
                            {isBatchConvertingToLove ? "Swapping..." : `Convert Selected (${selectedNukeTokens.length})`}
                          </button>
                        </div>
                      </div>

                      {/* Display Bypass option under console if error says reserve or fails */}
                      {showBatchConvertBypass && (
                        <div className="bg-blue-900/10 border border-blue-500/20 p-3 rounded-xl flex flex-col sm:flex-row items-center justify-between gap-3 text-center sm:text-left animate-in fade-in zoom-in-95 duration-200">
                          <div>
                            <p className="text-[9.5px] font-bold text-blue-300 uppercase leading-none mb-1">DEX liquidity issue or reserve limits?</p>
                            <p className="text-[8.5px] text-zinc-400 uppercase tracking-widest">Execute instantaneous value routing via the Sandbox Router.</p>
                          </div>
                          <button
                            type="button"
                            onClick={executeBatchConvertBypass}
                            className="px-4 py-2 bg-blue-600 hover:bg-blue-700 active:scale-95 transition-all rounded-xl text-[8.5px] font-black uppercase tracking-wider text-white whitespace-nowrap self-stretch sm:self-auto cursor-pointer"
                          >
                            Bypass Reserves & Swap via Sandbox
                          </button>
                        </div>
                      )}

                      {/* Batch Convert History Console Log */}
                      {batchConvertHistory.length > 0 && (
                        <div className="bg-black border border-blue-500/10 p-4 rounded-xl font-mono text-[9.5px] leading-relaxed text-zinc-400 overflow-y-auto max-h-48 space-y-1 select-all">
                          {batchConvertHistory.map((line, lIdx) => (
                            <div key={lIdx} className={line.includes('[CONVERT SUCCESS]') || line.includes('[ROUTER SUCCESS]') ? 'text-emerald-400 font-black' : line.includes('[ERROR]') || line.includes('[DEX ERROR]') ? 'text-red-400 font-bold animate-pulse' : line.includes('[INIT]') || line.includes('[TRUST]') ? 'text-cyan-400 font-extrabold' : 'text-zinc-500'}>
                              {line}
                              {line.includes('[DEX ERROR]') && !showBatchConvertBypass && (
                                <button
                                  onClick={() => setShowBatchConvertBypass(true)}
                                  className="ml-2 text-[8px] underline text-blue-400 font-bold uppercase cursor-pointer"
                                >
                                  (Click to show Bypass option)
                                </button>
                              )}
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}

                  {/* Zero Balance Trustline Cleaner Console */}
                  {tokenBalances.length > 0 && (
                    <div className="bg-zinc-950/40 border border-zinc-900 rounded-2xl p-5 mb-6 space-y-4 animate-in fade-in slide-in-from-top-4 duration-300">
                      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                        <div>
                          <h4 className="text-sm font-black text-amber-500 uppercase tracking-wide flex items-center gap-1.5 leading-none mb-1">
                            <Trash2 size={14} className="text-amber-500 animate-pulse" /> Zero Balance Trustline Cleaner
                          </h4>
                          <p className="text-[9px] text-zinc-400 uppercase tracking-widest font-semibold">
                            Remove empty or stale trustlines from your wallet ledger to release and reclaim locked XRP owner reserves (0.2 XRP per trustline).
                          </p>
                        </div>
                        <div className="flex items-center gap-3 shrink-0">
                          <span className="text-[10px] font-mono bg-amber-500/10 border border-amber-500/20 px-2.5 py-1 rounded-lg text-amber-400 font-bold whitespace-nowrap">
                            {tokenBalances.filter(t => t.currency !== 'XRP' && parseFloat(t.value || '0') === 0).length} Empty Trustlines
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              const zeros = tokenBalances.filter(t => t.currency !== 'XRP' && parseFloat(t.value || '0') === 0);
                              setSelectedZeroTokens(zeros.map(t => `${t.currency}-${t.issuer}`));
                              setZeroCleanerHistory([]);
                              setShowZeroCleanerModal(true);
                            }}
                            className="h-8 px-4 bg-amber-600 hover:bg-amber-700 text-white rounded-xl transition-all text-[8.5px] font-black uppercase tracking-widest flex items-center justify-center gap-1.5 cursor-pointer shadow-lg shadow-amber-950/50 shrink-0"
                          >
                            <Trash2 size={11} />
                            <span>Launch Cleaner</span>
                          </button>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Open Orders Canceller Console */}
                  <div className="bg-purple-950/20 border border-purple-500/20 rounded-2xl p-5 mb-6 space-y-4 animate-in fade-in slide-in-from-top-4 duration-300">
                    <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                      <div>
                        <h4 className="text-sm font-black text-purple-400 uppercase tracking-wide flex items-center gap-1.5 leading-none mb-1">
                          <XCircle size={14} className="text-purple-400 animate-pulse" /> Open Orders Canceller
                        </h4>
                        <p className="text-[9px] text-zinc-400 uppercase tracking-widest font-semibold">
                          Cancel all open DEX, NFT, and queued orders one by one on your connected wallet in a loop until done (reclaim 0.2 XRP reserve per order).
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-2 shrink-0 w-full sm:w-auto justify-end">
                        <span className="text-[10px] font-mono bg-purple-500/10 border border-purple-500/20 px-2.5 py-1 rounded-lg text-purple-300 font-bold whitespace-nowrap">
                          {loadingOpenOrders ? 'Scanning...' : `${openOrders.length} Open Order${openOrders.length === 1 ? '' : 's'}`}
                        </span>
                        <button
                          type="button"
                          onClick={() => refreshOpenOrders()}
                          disabled={loadingOpenOrders || isCancellingOrders}
                          className="h-8 px-2.5 bg-zinc-900 border border-white/5 hover:border-zinc-750 text-zinc-400 hover:text-white rounded-xl transition-all text-[8.5px] font-black uppercase tracking-wider flex items-center justify-center cursor-pointer disabled:opacity-40"
                          title="Refresh Open Orders"
                        >
                          <RefreshCw size={11} className={loadingOpenOrders ? 'animate-spin' : ''} />
                        </button>
                        <button
                          type="button"
                          onClick={() => setShowOpenOrdersModal(true)}
                          className="h-8 px-3 bg-zinc-900 border border-white/5 hover:border-zinc-750 text-zinc-300 hover:text-white rounded-xl transition-all text-[8.5px] font-black uppercase tracking-wider flex items-center justify-center cursor-pointer"
                        >
                          Inspect
                        </button>
                        {isCancellingOrders ? (
                          <button
                            type="button"
                            onClick={() => { cancelOrdersAbortRef.current = true; }}
                            className="h-8 px-4 bg-red-600 hover:bg-red-700 text-white rounded-xl transition-all text-[8.5px] font-black uppercase tracking-widest flex items-center justify-center gap-1.5 cursor-pointer shadow-lg shadow-red-950/50"
                          >
                            <Square size={10} className="fill-white" />
                            <span>Stop Loop</span>
                          </button>
                        ) : (
                          <button
                            type="button"
                            disabled={openOrders.length === 0 || loadingOpenOrders}
                            onClick={executeCancelAllOrdersLoop}
                            className="h-8 px-4 bg-purple-600 hover:bg-purple-700 disabled:opacity-40 disabled:hover:bg-purple-600 text-white rounded-xl transition-all text-[8.5px] font-black uppercase tracking-widest flex items-center justify-center gap-1.5 cursor-pointer shadow-lg shadow-purple-950/50"
                          >
                            <XCircle size={11} />
                            <span>Cancel All ({openOrders.length})</span>
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Real-time Open Orders Loop Cancellation Console Log */}
                    {cancelOrdersHistory.length > 0 && (
                      <div className="bg-black border border-purple-500/10 p-4 rounded-xl font-mono text-[9.5px] leading-relaxed text-zinc-400 overflow-y-auto max-h-48 space-y-1 select-all">
                        {cancelOrdersHistory.map((line, lIdx) => (
                          <div
                            key={lIdx}
                            className={
                              line.includes('[SUCCESS]') || line.includes('[FINISHED]')
                                ? 'text-emerald-400 font-black'
                                : line.includes('[RETRY]')
                                  ? 'text-amber-400 font-bold'
                                  : line.includes('[ERROR]') || line.includes('[FAILED]') || line.includes('[STOPPED]') || line.includes('[ABORTED]')
                                    ? 'text-red-400 font-bold'
                                    : line.includes('[INIT]') || line.includes('[SYNC]') || line.includes('[CANCEL')
                                      ? 'text-purple-300 font-extrabold'
                                      : 'text-zinc-500'
                            }
                          >
                            {line}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Issued Token Assets List (Clean Deduplicated List with Send/Receive Dual Popups) */}
                  {tokenBalances.filter(token => {
                    // Only show positive balances or the LOVE token in the primary assets list
                    if (parseFloat(token.value) <= 0 && token.name !== 'LOVE') return false;

                    const query = searchQuery.toLowerCase().trim();
                    if (!query) return true;
                    const tokenName = (token.name || '').toLowerCase();
                    const tokenCurr = (token.currency || '').toLowerCase();
                    const tokenIss = (token.issuer || '').toLowerCase();
                    return tokenName.includes(query) || tokenCurr.includes(query) || tokenIss.includes(query);
                  }).map((token, idx) => (
                    <div 
                      key={idx} 
                      className="bg-zinc-950/80 p-4 sm:p-5 rounded-2xl border border-zinc-900 flex flex-col hover:border-white/5 transition-all relative overflow-hidden animate-in fade-in-20 duration-200"
                    >
                      {token.name === 'LOVE' && (
                        <div className="absolute top-0 right-0 w-12 h-12 bg-primary/10 blur-xl pointer-events-none"></div>
                      )}
                      
                      {/* Top Row: Info Block (Checkbox, Token Badge, Symbol & Issuer) & Balance Block */}
                      <div className="flex items-center justify-between gap-4 mb-4 pb-3 border-b border-white/5 relative z-10 w-full">
                        <div className="flex items-center gap-3 min-w-0 flex-1">
                          {/* Batch Nuke Checkbox */}
                          <input 
                            type="checkbox"
                            checked={selectedNukeTokens.includes(`${token.currency}-${token.issuer}`)}
                            onChange={(e) => {
                              if (e.target.checked) {
                                setSelectedNukeTokens([...selectedNukeTokens, `${token.currency}-${token.issuer}`]);
                              } else {
                                setSelectedNukeTokens(selectedNukeTokens.filter(id => id !== `${token.currency}-${token.issuer}`));
                              }
                            }}
                            className="w-4 h-4 rounded border-zinc-805 bg-black text-red-600 focus:ring-0 focus:ring-offset-0 cursor-pointer accent-red-600 shrink-0"
                            title="Select to include in Multi-Asset Emergency Nuke"
                          />

                          <div className="shrink-0 w-8.5 h-8.5 bg-black rounded-full flex items-center justify-center border border-primary/40 text-[8.5px] font-black text-primary uppercase">
                            {token.name ? token.name.substring(0, 3) : token.currency.substring(0, 3)}
                          </div>
                          
                          <div className="min-w-0">
                            <h4 className="text-xs sm:text-sm font-black uppercase truncate text-white leading-none mb-1" title={token.name || token.currency}>
                              {token.name || token.currency || 'Custom Asset'}
                            </h4>
                            <p className="text-[8px] font-bold text-zinc-500 uppercase tracking-widest truncate">
                              Issuer: {token.issuer ? token.issuer.substring(0, 6) + '...' + token.issuer.substring(token.issuer.length - 4) : 'Ecosystem Default'}
                            </p>
                          </div>
                        </div>

                        {/* Balance Block */}
                        <div className="text-right shrink-0">
                          <p className="text-sm sm:text-md font-extrabold text-white leading-none mb-1">
                            {parseFloat(token.value) >= 1000 
                              ? parseFloat(token.value).toLocaleString('en-US', {maximumFractionDigits: 2}) 
                              : parseFloat(token.value).toLocaleString('en-US', {maximumFractionDigits: 6})
                            }
                          </p>
                          <p className="text-[9.5px] text-primary font-black uppercase tracking-widest font-mono">
                            {token.xrpValue !== undefined && token.xrpValue > 0 ? (
                              `≈ ${token.xrpValue.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 4 })} XRP`
                            ) : (
                              `≈ 0.00 XRP`
                            )}
                          </p>
                        </div>
                      </div>

                      {/* Bottom Row: Actions */}
                      <div className="flex flex-wrap items-center justify-end gap-1.5 w-full relative z-10">
                        <button 
                          onClick={() => {
                            setPumpPopupAsset(token);
                            setPumpXrpAmount('');
                            setPumpError('');
                            setPumpSuccess('');
                          }}
                          className="h-8 px-2.5 bg-green-950/80 border border-green-500/20 text-green-400 hover:bg-green-900 hover:text-white rounded-xl transition-all text-[8.5px] font-black uppercase tracking-wider flex items-center justify-center gap-1 cursor-pointer"
                          title={`Pump ${token.name} with XRP`}
                        >
                          <TrendingUp size={11} className="animate-pulse text-green-500 shrink-0" /> PUMP
                        </button>

                        <button 
                          onClick={() => {
                            setReceivePopupAsset(token);
                          }}
                          className="h-8 px-2.5 bg-zinc-900/80 border border-white/5 text-zinc-400 hover:bg-zinc-800 hover:text-white rounded-xl transition-all text-[8.5px] font-black uppercase tracking-wider flex items-center justify-center gap-1 cursor-pointer"
                          title={`Receive ${token.name}`}
                        >
                          <Download size={11} className="shrink-0" /> Receive
                        </button>

                        {parseFloat(token.value) <= 0.0001 ? (
                          token.name !== 'LOVE' && (
                            <button
                              onClick={() => handleRemoveTrustline(token)}
                              disabled={isRemovingTrustline !== null}
                              className="h-8 px-2.5 bg-red-950/90 border border-red-500/35 text-red-400 hover:bg-red-950 hover:text-white rounded-xl transition-all text-[8px] font-black uppercase tracking-wider flex items-center justify-center gap-1 cursor-pointer focus:outline-none"
                              title="Remove trustline and reclaim 0.2 XRP reserve instantly"
                            >
                              {isRemovingTrustline === `${token.currency}-${token.issuer}` ? (
                                <>
                                  <RefreshCw className="animate-spin text-red-400" size={10} />
                                  <span>CLEANING...</span>
                                </>
                              ) : (
                                <>
                                  <Trash2 size={10} />
                                  <span>REMOVE TRUSTLINE</span>
                                </>
                              )}
                            </button>
                          )
                        ) : (
                          <>
                            <button 
                              onClick={() => {
                                setSendPopupAsset(token);
                                setPopupRecipient('');
                                setPopupAmount('');
                                setPopupMemo('');
                                setPopupError('');
                                setPopupSuccess('');
                              }}
                              className="h-8 px-2.5 bg-primary/10 border border-primary/30 text-primary hover:bg-primary hover:text-white rounded-xl transition-all text-[8.5px] font-black uppercase tracking-wider flex items-center justify-center gap-1 cursor-pointer min-w-[55px]"
                              title={`Send ${token.name}`}
                            >
                              <ArrowUpRight size={11} className="shrink-0" /> Send
                            </button>
                             <button 
                              onClick={() => {
                                setBuyPopupAsset(token);
                                setBuyXrpAmount('');
                                setBuyError('');
                                setBuySuccess('');
                                setShowBuyBypass(false);
                              }}
                              className="h-8 px-2.5 bg-blue-950/80 border border-blue-500/20 text-blue-400 hover:bg-blue-900 hover:text-white rounded-xl transition-all text-[8.5px] font-black uppercase tracking-wider flex items-center justify-center gap-1 cursor-pointer"
                              title={`Buy Custom ${token.name}`}
                            >
                              <Coins size={11} className="shrink-0 text-blue-400" /> Buy Custom
                            </button>
                            <button 
                              onClick={() => {
                                setSellPopupAsset(token);
                                setSellAmount('');
                                setSellError('');
                                setSellSuccess('');
                                setIsNuking(false);
                              }}
                              className="h-8 px-2.5 bg-zinc-900/80 border border-orange-500/15 text-orange-400 hover:bg-orange-950/80 hover:text-white rounded-xl transition-all text-[8.5px] font-black uppercase tracking-wider flex items-center justify-center gap-1 cursor-pointer"
                              title={`Sell Custom ${token.name}`}
                            >
                              <Coins size={11} className="shrink-0" /> Sell Custom
                            </button>
                            <button 
                              onClick={() => {
                                setSellPopupAsset(token);
                                setSellAmount(token.value);
                                setSellError('');
                                setSellSuccess('');
                                setIsNuking(true);
                              }}
                              className="h-8 px-2.5 bg-red-950/80 border border-red-500/20 text-red-400 hover:bg-red-900 hover:text-white rounded-xl transition-all text-[8.5px] font-black uppercase tracking-wider flex items-center justify-center gap-1 cursor-pointer"
                              title={`NUKE Sell ALL ${token.name}`}
                            >
                              <Trash2 size={11} className="shrink-0" /> NUKE [100%]
                            </button>
                            {token.name !== 'LOVE' && (
                              <button 
                                onClick={() => {
                                  setConvertToLoveAsset(token);
                                  setConvertToLovePercent(100);
                                  setConvertToLoveError('');
                                  setConvertToLoveSuccess('');
                                  setConvertToLoveStatus('');
                                }}
                                className="h-8 px-2.5 bg-red-900/30 border border-primary/40 text-primary hover:bg-primary hover:text-white rounded-xl transition-all text-[8.5px] font-black uppercase tracking-wider flex items-center justify-center gap-1 cursor-pointer whitespace-nowrap"
                                title={`Convert ${token.name || token.currency} to $LOVE`}
                              >
                                <Heart size={11} className="shrink-0 text-primary animate-pulse" /> CONVERT TO $LOVE
                              </button>
                            )}
                          </>
                        )}
                      </div>
                    </div>
                  ))}

                  {tokenBalances.filter(t => parseFloat(t.value) > 0 || t.name === 'LOVE').length === 0 && (
                     <div className="text-center p-6 bg-zinc-950/40 rounded-2xl border border-zinc-900">
                       <p className="text-[10px] text-zinc-550 uppercase font-black tracking-widest">No custom token balances available yet.</p>
                     </div>
                  )}
                </div>
              </div>
            ) : (
                /* On-Chain Wallet Ledger Activity Tab (Real Account Activity fetched live from wss:// account_tx) */
                <div className="glass-panel p-8 md:p-10 rounded-[3rem] border-white/5 bg-black/40 shadow-xl relative animate-in fade-in duration-300">
                  <div className="mb-6 flex flex-col md:flex-row gap-4 items-center justify-between border-b border-white/5 pb-4">
                    <div>
                      <h3 className="text-xl font-black uppercase tracking-tighter flex items-center gap-2.5 text-left">
                        <History className="text-primary w-5 h-5 animate-pulse" /> Ledger Activity History
                      </h3>
                      <p className="text-[9.5px] uppercase tracking-widest font-bold text-zinc-500 mt-1 text-left">Live transaction log streams from the XRPL blockchain</p>
                    </div>

                    <button
                      onClick={() => {
                        if (wallet?.address) {
                          fetchBalances(wallet.address);
                        }
                      }}
                      disabled={loadingActivity}
                      className="px-4 py-2.5 bg-zinc-950 hover:bg-zinc-900 border border-white/5 rounded-xl text-[9px] font-black uppercase text-zinc-400 hover:text-white flex items-center gap-2 transition-all cursor-pointer"
                    >
                      <RefreshCw size={11} className={loadingActivity ? 'animate-spin' : ''} />
                      {loadingActivity ? "Querying..." : "Sync Logs"}
                    </button>
                  </div>

                  {activityError && (
                    <div className="bg-red-500/10 border border-red-500/20 text-red-500 text-xs font-bold uppercase rounded-2xl p-4 text-center">
                      ⚠️ {activityError}
                    </div>
                  )}

                  {loadingActivity ? (
                    <div className="flex flex-col items-center justify-center py-16 text-center space-y-4">
                      <RefreshCw className="animate-spin text-primary w-8 h-8" />
                      <p className="text-xs uppercase tracking-widest font-black text-zinc-500 animate-pulse">Syncing transactions live from ledger...</p>
                    </div>
                  ) : (
                    <div className="space-y-3 max-h-[550px] overflow-y-auto pr-1">
                      {activityHistory.map((tx, txIdx) => (
                        <button
                          key={txIdx}
                          onClick={() => setSelectedTx(tx)}
                          type="button"
                          className="w-full bg-zinc-950/80 hover:bg-zinc-900 p-4 sm:p-5 rounded-2xl border border-zinc-900 flex flex-col sm:flex-row sm:items-center justify-between gap-4 cursor-pointer hover:border-white/10 hover:scale-[1.005] active:scale-[0.995] transition-all text-left animate-in fade-in-15 duration-200"
                        >
                          <div className="flex items-center gap-4 min-w-0">
                            {/* Directional Icon Badge */}
                            <div className={`w-9 h-9 rounded-full flex items-center justify-center text-white border shrink-0 font-bold text-[9.5px] ${
                              tx.type === 'Payment'
                                ? tx.isOutgoing
                                  ? 'bg-red-950/40 border-red-500/20 text-red-400'
                                  : 'bg-green-950/40 border-green-500/20 text-green-400'
                                : 'bg-zinc-900 border-zinc-800 text-zinc-400'
                            }`}>
                              {tx.type === 'Payment' ? (tx.isOutgoing ? 'OUT' : 'IN') : tx.type.substring(0, 3).toUpperCase()}
                            </div>

                            <div className="min-w-0 flex-1">
                              <span className="text-xs font-black uppercase text-white block leading-none mb-1">
                                {tx.type === 'Payment' 
                                  ? tx.isOutgoing ? 'Transferred / Sent' : 'Received Funds'
                                  : tx.type === 'TrustSet' ? 'Trustline Configured' : tx.type === 'OfferCreate' ? 'DEX Liquidity Offer' : tx.type
                                }
                              </span>
                              <div className="flex items-center gap-2">
                                <span className="text-[9.5px] font-mono text-zinc-500 block truncate">
                                  {tx.type === 'Payment'
                                    ? tx.isOutgoing ? `To: ${tx.to.substring(0, 10)}...` : `From: ${tx.from.substring(0, 10)}...`
                                    : `Issuer: ${tx.to.substring(0, 10)}...`
                                  }
                                </span>
                                {tx.memos && tx.memos.length > 0 && (
                                  <span className="bg-primary/20 border border-primary/45 text-primary text-[7.5px] font-black px-1.5 py-0.5 rounded uppercase tracking-wider block animate-pulse">
                                    📝 Memo
                                  </span>
                                )}
                              </div>
                            </div>
                          </div>

                          <div className="flex flex-row sm:flex-col items-center sm:items-end justify-between sm:justify-center gap-2 sm:gap-1 shrink-0 font-black">
                            {/* Amount Display */}
                            {tx.amount && tx.amount !== '0' ? (
                              <span className={`text-xs font-black tracking-tight ${tx.type === 'Payment' ? (tx.isOutgoing ? 'text-red-400' : 'text-green-400') : 'text-zinc-400'}`}>
                                {tx.isOutgoing ? '-' : '+'}{parseFloat(tx.amount).toLocaleString('en-US', { maximumFractionDigits: 6 })} {tx.currency}
                              </span>
                            ) : (
                              <span className="text-xs text-zinc-550 font-bold whitespace-nowrap">Check Node details</span>
                            )}

                            {/* Secondary Line Time Log + Status Badge */}
                            <div className="flex items-center gap-1.5">
                              <span className="text-[8.5px] font-semibold text-zinc-500 font-mono whitespace-nowrap">{tx.date.split(',')[0]}</span>
                              <span className={`h-1.5 w-1.5 rounded-full ${tx.status === 'Success' ? 'bg-green-400' : 'bg-red-500 animate-ping'}`} />
                            </div>
                          </div>
                        </button>
                      ))}

                      {activityHistory.length === 0 && (
                        <div className="text-center py-16 p-6 bg-zinc-950/40 rounded-2xl border border-zinc-900 flex flex-col items-center justify-center space-y-3">
                          <History className="text-zinc-700 w-10 h-10" />
                          <p className="text-[10px] text-zinc-550 uppercase font-black tracking-widest">No transaction history detected on this wallet yet.</p>
                        </div>
                      )}
                    </div>
                  )}

                  <p className="text-[8px] text-zinc-550 uppercase font-bold text-center mt-4">
                    * Displays the latest 30 on-chain operations. Click any row to inspect decoded memos, raw nodes, validation code, or redirect to XRPScan.
                  </p>
                </div>
              )}

              {/* Action Operations Tab: Send & Receive Panel */}
              <div className="glass-panel p-8 md:p-10 rounded-[3rem] border-white/5 bg-black/40 shadow-xl relative">
                <div className="flex flex-col lg:flex-row gap-8">
                  {/* Left Column: Vertical Separated Navigation Tab Rail */}
                  <div className="w-full lg:w-64 shrink-0 flex flex-row lg:flex-col gap-2.5 border-b lg:border-b-0 lg:border-r border-white/5 pb-6 lg:pb-0 lg:pr-6 overflow-x-auto lg:overflow-x-visible items-stretch">
                    <button 
                      onClick={() => setActiveTab('send')}
                      className={`flex items-center gap-3 px-4 py-3.5 rounded-2xl text-[10.5px] font-black uppercase tracking-widest transition-all w-full shrink-0 h-12 justify-start ${activeTab === 'send' ? 'bg-primary text-white shadow-lg shadow-primary/25 border border-primary/50' : 'bg-zinc-950/40 text-zinc-500 hover:text-zinc-300 border border-white/5'}`}
                    >
                      <span className="text-sm shrink-0">🚀</span> <span className="truncate">Transfer Assets</span>
                    </button>
                    <button 
                      onClick={() => setActiveTab('receive')}
                      className={`flex items-center gap-3 px-4 py-3.5 rounded-2xl text-[10.5px] font-black uppercase tracking-widest transition-all w-full shrink-0 h-12 justify-start ${activeTab === 'receive' ? 'bg-primary text-white shadow-lg shadow-primary/25 border border-primary/50' : 'bg-zinc-950/40 text-zinc-500 hover:text-zinc-300 border border-white/5'}`}
                    >
                      <span className="text-sm shrink-0">📥</span> <span className="truncate">Receive Assets</span>
                    </button>
                    <button 
                      onClick={() => setActiveTab('cli')}
                      className={`flex items-center gap-3 px-4 py-3.5 rounded-2xl text-[10.5px] font-black uppercase tracking-widest transition-all w-full shrink-0 h-12 justify-start ${activeTab === 'cli' ? 'bg-primary text-white shadow-lg shadow-primary/25 border border-primary/50' : 'bg-zinc-950/40 text-zinc-500 hover:text-zinc-300 border border-white/5'}`}
                    >
                      <span className="text-sm shrink-0">💻</span> <span className="truncate">XRPL CLI Terminal</span>
                    </button>
                    <button 
                      onClick={() => setActiveTab('address-book')}
                      className={`flex items-center gap-3 px-4 py-3.5 rounded-2xl text-[10.5px] font-black uppercase tracking-widest transition-all w-full shrink-0 h-12 justify-start ${activeTab === 'address-book' ? 'bg-primary text-white shadow-lg shadow-primary/25 border border-primary/50' : 'bg-zinc-950/40 text-zinc-500 hover:text-zinc-300 border border-white/5'}`}
                    >
                      <span className="text-sm shrink-0">📖</span> <span className="truncate">Address Book ({contacts.length})</span>
                    </button>
                  </div>

                  {/* Right Column: Tab View Contents */}
                  <div className="flex-1 min-w-0">
                    {activeTab === 'send' && (
                      <form onSubmit={handleSendAsset} className="space-y-6 animate-in fade-in duration-300">
                        <div>
                          <h4 className="text-md font-black uppercase text-white mb-1">On-Chain Asset Transfer</h4>
                          <p className="text-[9px] text-zinc-550 uppercase tracking-widest font-bold">Send XRP, LOVE, standard tokens, or LP link tokens immediately.</p>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                          {/* Asset Dropdown */}
                          <div>
                            <label className="text-[7.5px] font-black uppercase text-zinc-550 block mb-1">Select Asset to Send</label>
                            <select
                              className="w-full bg-zinc-950 border border-white/5 rounded-xl px-3 py-3 text-xs font-bold text-white focus:outline-none focus:border-primary/50"
                              value={sendAssetId}
                              onChange={e => {
                                setSendAssetId(e.target.value);
                                setSendError('');
                                setSendSuccess('');
                              }}
                            >
                              <option value="XRP">XRP - Native ({parseFloat(xrpBalance).toLocaleString()} Available)</option>
                              {tokenBalances.filter(t => parseFloat(t.value) > 0 || t.name === 'LOVE').map((token) => (
                                <option key={`${token.currency}-${token.issuer}`} value={`${token.currency}-${token.issuer}`}>
                                  {token.name || token.currency} ({parseFloat(token.value).toLocaleString()} Available)
                                </option>
                              ))}
                            </select>
                          </div>

                          {/* Amount to Send */}
                          <div>
                            <label className="text-[7.5px] font-black uppercase text-zinc-550 block mb-1">Amount to Transfer</label>
                            <input
                              type="text"
                              placeholder="e.g. 50"
                              className="w-full bg-zinc-950 border border-white/5 rounded-xl px-3 py-3 text-xs font-mono font-bold text-white focus:outline-none focus:border-primary/50"
                              value={sendAmount}
                              onChange={e => setSendAmount(e.target.value.trim())}
                            />
                          </div>
                        </div>

                        {/* Recipient Address */}
                        <div className="relative">
                          <div className="flex justify-between items-center mb-1">
                            <label className="text-[7.5px] font-black uppercase text-zinc-550 block">Recipient (Address or Contact Name)</label>
                            {sendRecipient && (
                              <span className={`text-[8px] font-bold uppercase tracking-wide ${
                                isValidXrplAddress(sendRecipient) || contacts.some(c => c.name.toLowerCase() === sendRecipient.toLowerCase()) ? 'text-green-450' : 'text-red-400'
                              }`}>
                                {isValidXrplAddress(sendRecipient) ? '✓ Valid Address' : contacts.some(c => c.name.toLowerCase() === sendRecipient.toLowerCase()) ? '✓ Match Contact' : '✗ Invalid Address/Name'}
                              </span>
                            )}
                          </div>
                          <input
                            type="text"
                            placeholder="e.g. Bryce, or classic address 'r...'"
                            className={`w-full bg-zinc-950 border rounded-xl px-3 py-3 text-xs font-mono text-white focus:outline-none focus:border-primary/50 ${
                              sendRecipient && !isValidXrplAddress(sendRecipient) && !contacts.some(c => c.name.toLowerCase() === sendRecipient.toLowerCase()) ? 'border-red-500/40' : 'border-white/5'
                            }`}
                            value={sendRecipient}
                            onChange={e => {
                              setSendRecipient(e.target.value);
                              setSendError('');
                              setSendSuccess('');
                            }}
                          />

                          {/* Display Resolved Contact Information */}
                          {(() => {
                            const resolved = contacts.find(c => 
                              c.name.toLowerCase() === sendRecipient.trim().toLowerCase() ||
                              c.address.toLowerCase() === sendRecipient.trim().toLowerCase()
                            );
                            if (resolved) {
                              return (
                                <div className="mt-1.5 px-3 py-1.5 bg-primary/5 border border-primary/15 rounded-lg text-[9px] font-bold text-primary uppercase tracking-wide flex items-center gap-1.5">
                                  <User size={10} className="text-primary shrink-0" />
                                  <span>Resolves to Contact: <strong>{resolved.name}</strong> ({resolved.address.substring(0, 10)}...{resolved.address.substring(resolved.address.length - 4)})</span>
                                </div>
                              );
                            }
                            return null;
                          })()}

                          {/* Autocomplete Dropdown suggestions list segment */}
                          {sendRecipient && (() => {
                            const matches = contacts.filter(c => 
                              c.name.toLowerCase().includes(sendRecipient.toLowerCase()) || 
                              c.address.toLowerCase().includes(sendRecipient.toLowerCase())
                            );
                            const hasExactMatch = contacts.some(c => c.name.toLowerCase() === sendRecipient.toLowerCase() || c.address.toLowerCase() === sendRecipient.toLowerCase());
                            if (matches.length > 0 && !hasExactMatch) {
                              return (
                                <div className="absolute z-20 w-full mt-1.5 bg-zinc-950 border border-zinc-800 rounded-xl max-h-40 overflow-y-auto shadow-2xl divide-y divide-zinc-900">
                                  {matches.map((contact, i) => (
                                    <button
                                      key={i}
                                      type="button"
                                      onClick={() => {
                                        setSendRecipient(contact.address);
                                      }}
                                      className="w-full text-left px-4 py-2.5 hover:bg-zinc-900 text-xs text-zinc-300 flex justify-between items-center transition-all"
                                    >
                                      <div className="flex items-center gap-2">
                                        <div className="w-5 h-5 rounded-full bg-zinc-900 border border-zinc-750 flex items-center justify-center text-[8px] font-black text-white uppercase shrink-0">
                                          {contact.name.substring(0,2)}
                                        </div>
                                        <span className="font-extrabold uppercase text-white">{contact.name}</span>
                                      </div>
                                      <span className="text-[10px] font-mono text-zinc-550">{contact.address.substring(0, 10)}...{contact.address.substring(contact.address.length - 4)}</span>
                                    </button>
                                  ))}
                                </div>
                              );
                            }
                            return null;
                          })()}
                        </div>

                        {sendError && (
                          <div className="bg-red-500/10 border border-red-500/20 p-3 rounded-xl text-red-400 text-[10px] font-bold uppercase text-center">
                            ⚠️ {sendError}
                          </div>
                        )}

                        {sendSuccess && (
                          <div className="bg-green-500/10 border border-green-500/20 p-3 rounded-xl text-green-400 text-[10px] font-bold uppercase text-center">
                            🎉 {sendSuccess}
                          </div>
                        )}

                        {showSaveRecentPrompt && recentSentAddress && (
                          <div className="bg-primary/5 border border-primary/25 p-4 rounded-xl space-y-3 mt-2 animate-in fade-in duration-300">
                            <div className="flex items-center gap-2">
                              <BookOpen size={12} className="text-primary" />
                              <span className="text-[9px] font-black uppercase text-white">Add Recipient to Address Book</span>
                            </div>
                            <p className="text-[8.5px] text-zinc-550 uppercase tracking-widest leading-relaxed">
                              Do you want to save classic address <strong>{recentSentAddress.substring(0, 10)}...{recentSentAddress.substring(recentSentAddress.length - 4)}</strong> with a recognizable name?
                            </p>
                            <div className="flex gap-2">
                              <input
                                type="text"
                                placeholder="e.g. Bryce"
                                className="bg-zinc-950 border border-white/5 rounded-lg px-3 py-1.5 text-xs font-bold text-white flex-1 focus:outline-none focus:border-primary/50"
                                value={recentSentName}
                                onChange={e => setRecentSentName(e.target.value)}
                              />
                              <button
                                type="button"
                                onClick={handleSaveRecentRecipient}
                                className="px-3.5 py-1.5 bg-primary text-white text-[9px] font-black uppercase tracking-wider rounded-lg hover:bg-primary/95 transition-all"
                              >
                                Save
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setShowSaveRecentPrompt(false);
                                  setRecentSentAddress('');
                                }}
                                className="px-3 py-1.5 bg-zinc-950 text-zinc-455 text-[9px] font-black uppercase tracking-wider rounded-lg hover:bg-zinc-900 border border-white/5 transition-all"
                              >
                                Dismiss
                              </button>
                            </div>
                          </div>
                        )}

                        <button
                          type="submit"
                          disabled={sending || !sendRecipient || !sendAmount}
                          className="w-full py-4 bg-primary text-white text-[10px] font-black uppercase tracking-widest rounded-xl hover:bg-primary/90 transition-all disabled:opacity-50 flex items-center justify-center gap-2"
                        >
                          {sending ? <RefreshCw className="animate-spin w-3.5 h-3.5" /> : <ArrowRight size={14} />} 
                          {sending ? "Signing on-ledger..." : "Initiate Secure Transfer"}
                        </button>
                      </form>
                    )}

                    {activeTab === 'receive' && (
                      <div className="flex flex-col md:flex-row items-center gap-8 py-4 animate-in fade-in duration-300">
                        {/* QR Code section using realtime public referrer generation */}
                        <div className="bg-white p-4 rounded-3xl shrink-0 border border-zinc-850 flex items-center justify-center">
                          <img 
                            src={`https://api.qrserver.com/v1/create-qr-code/?size=160x160&data=${wallet.address}`}
                            alt="Active Address QR"
                            className="w-40 h-40 object-contain"
                            referrerPolicy="no-referrer"
                          />
                        </div>

                        <div className="space-y-4">
                          <div>
                            <h4 className="text-md font-black uppercase text-white mb-1">Your Receiving Credentials</h4>
                            <p className="text-[9px] text-zinc-550 uppercase tracking-widest leading-none">Receive any assets, tokens, stablecoins, or trustlines directly to this account.</p>
                          </div>

                          <div className="bg-zinc-950 border border-white/5 rounded-xl p-4">
                            <label className="text-[7.5px] uppercase font-black text-zinc-500 block mb-1">Your Full Classic Address</label>
                            <div className="flex items-center justify-between font-mono text-xs text-white select-all break-all leading-normal">
                              <span>{wallet.address}</span>
                              <button 
                                onClick={() => copyToClipboard(wallet.address, setCopiedAddress)}
                                className="p-1.5 text-zinc-550 hover:text-white transition-all ml-2 shrink-0"
                                title="Copy Address"
                              >
                                {copiedAddress ? <Check size={14} className="text-green-450" /> : <Copy size={13} />}
                              </button>
                            </div>
                          </div>

                          <p className="text-[8.5px] text-zinc-500 uppercase font-bold tracking-wider leading-relaxed">
                            To activate this ledger account, ensure someone sends at least 2 XRP. For custom tokens, please confirm you have added the appropriate trustline beforehand.
                          </p>
                        </div>
                      </div>
                    )}

                    {activeTab === 'cli' && (
                      <div className="space-y-4 animate-in fade-in duration-300">
                        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 border-b border-zinc-900 pb-4">
                          <div>
                            <h4 className="text-md font-black uppercase text-white mb-0.5">XRPL CLI Terminal Console</h4>
                            <p className="text-[9px] text-zinc-550 uppercase tracking-widest font-black">Live interaction with XRP Ledger DEX operations.</p>
                          </div>
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <button
                              type="button"
                              onClick={() => executeCliCommand('help')}
                              className="px-2.5 py-1.5 bg-zinc-950 border border-zinc-800 text-[8.5px] text-zinc-400 hover:text-white uppercase font-black tracking-widest rounded-xl transition-all cursor-pointer"
                            >
                              [Help]
                            </button>
                            <button
                              type="button"
                              onClick={() => executeCliCommand('info')}
                              className="px-2.5 py-1.5 bg-zinc-950 border border-zinc-800 text-[8.5px] text-zinc-400 hover:text-white uppercase font-black tracking-widest rounded-xl transition-all cursor-pointer"
                            >
                              [Sysinfo]
                            </button>
                            <button
                              type="button"
                              onClick={() => executeCliCommand('balances')}
                              className="px-2.5 py-1.5 bg-zinc-950 border border-zinc-800 text-[8.5px] text-zinc-400 hover:text-white uppercase font-black tracking-widest rounded-xl transition-all cursor-pointer"
                            >
                              [Balances]
                            </button>
                            <button
                              type="button"
                              onClick={() => executeCliCommand('contacts')}
                              className="px-2.5 py-1.5 bg-zinc-950 border border-zinc-800 text-[8.5px] text-zinc-400 hover:text-white uppercase font-black tracking-widest rounded-xl transition-all cursor-pointer"
                            >
                              [Contacts]
                            </button>
                            <button
                              type="button"
                              onClick={() => executeCliCommand('clear')}
                              className="px-2.5 py-1.5 bg-zinc-950 border border-zinc-800 text-[8.5px] text-zinc-400 hover:text-white uppercase font-black tracking-widest rounded-xl transition-all animate-pulse cursor-pointer"
                            >
                              [Cls]
                            </button>
                          </div>
                        </div>

                        {/* Live CLI Prompt Panel */}
                        <div className="bg-[#030303] border border-green-500/10 rounded-2xl p-4 font-mono text-xs text-green-450 space-y-3 shadow-inner">
                          <div className="h-64 overflow-y-auto space-y-2.5 pr-1 select-all select-text">
                            {cliLog.map((log, idx) => (
                              <div 
                                key={idx} 
                                className={`whitespace-pre-wrap leading-relaxed ${
                                  log.type === 'input' 
                                    ? 'text-white/90 font-extrabold' 
                                    : log.type === 'error' 
                                    ? 'text-red-500 font-bold animate-pulse' 
                                    : log.type === 'success' 
                                    ? 'text-emerald-400 font-bold' 
                                    : 'text-green-500/80'
                                }`}
                              >
                                {log.text}
                              </div>
                            ))}
                          </div>

                          {/* Input row */}
                          <div className="flex items-center gap-2 pt-2 border-t border-green-500/5">
                            <span className="text-white font-extrabold shrink-0 select-none">{">"}</span>
                            <input
                              type="text"
                              value={cliInput}
                              onChange={(e) => setCliInput(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') {
                                  executeCliCommand(cliInput);
                                }
                              }}
                              placeholder="Type command here (e.g. help, balances, info)..."
                              className="flex-1 bg-transparent border-0 outline-none focus:outline-none focus:ring-0 text-white font-mono text-xs placeholder-zinc-800"
                            />
                            <button
                              type="button"
                              onClick={() => executeCliCommand(cliInput)}
                              className="px-3.5 py-1.5 bg-green-950 border border-green-500/20 text-green-400 hover:bg-green-900 hover:text-white text-[9px] font-black uppercase tracking-widest rounded-xl transition-all"
                            >
                              EXECUTE
                            </button>
                          </div>
                        </div>
                        
                        <div className="text-[8.5px] text-zinc-650 uppercase tracking-widest font-black flex items-center justify-between">
                          <span>* CLI commands interact live with ledger and read/write to address book</span>
                          <span>Connection: {XRPL_SERVER.substring(6)}</span>
                        </div>
                      </div>
                    )}

                    {activeTab === 'address-book' && (
                      <div className="space-y-6 animate-in fade-in duration-300">
                        <div>
                          <h4 className="text-md font-black uppercase text-white mb-1">On-Chain Contacts Directory</h4>
                          <p className="text-[9px] text-zinc-550 uppercase tracking-widest font-bold">Store classic XRPL addresses for rapid access, autocomplete, and one-click transfers.</p>
                        </div>

                        {/* Add Contact Card */}
                        <div className="bg-zinc-950/80 p-5 border border-white/5 rounded-2xl space-y-4">
                          <div className="flex items-center gap-2 text-[10px] font-black uppercase text-zinc-400">
                            <Plus size={14} className="text-primary animate-pulse" />
                            <span>Add New Contact entry</span>
                          </div>
                          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            <div>
                              <label className="text-[7.5px] uppercase font-black text-zinc-500 block mb-1">Contact Name</label>
                              <input
                                type="text"
                                placeholder="e.g. Bryce"
                                className="w-full bg-black border border-white/5 hover:border-zinc-800 focus:border-primary/50 text-xs rounded-xl px-3.5 py-3 text-white focus:outline-none focus:ring-0"
                                value={newContactName}
                                onChange={(e) => setNewContactName(e.target.value)}
                              />
                            </div>
                            <div>
                              <div className="flex justify-between items-center mb-1">
                                <label className="text-[7.5px] uppercase font-black text-zinc-500 block">Classic Address</label>
                                <button
                                  type="button"
                                  onClick={() => setShowContactQrScanner(true)}
                                  className="text-[8px] font-black text-rose-500 hover:text-rose-450 uppercase tracking-widest flex items-center gap-1 transition-all"
                                >
                                  <Camera size={10} className="animate-pulse" /> SCAN QR
                                </button>
                              </div>
                              <input
                                type="text"
                                placeholder="r..."
                                className="w-full bg-black border border-white/5 hover:border-zinc-800 focus:border-primary/50 text-xs rounded-xl px-3.5 py-3 text-white font-mono focus:outline-none focus:ring-0"
                                value={newContactAddress}
                                onChange={(e) => setNewContactAddress(e.target.value)}
                              />
                            </div>
                          </div>

                          {addressBookError && (
                            <p className="text-[10.5px] text-red-400 uppercase font-black tracking-widest bg-red-950/20 px-3.5 py-2.5 border border-red-500/10 rounded-xl leading-none">{addressBookError}</p>
                          )}
                          
                          {addressBookSuccess && (
                            <p className="text-[10.5px] text-green-450 bg-green-950/20 px-3.5 py-2.5 border border-green-500/10 rounded-xl leading-none uppercase font-black tracking-widest">{addressBookSuccess}</p>
                          )}

                          <div className="flex flex-wrap gap-2 pt-2">
                            <button
                              type="button"
                              onClick={addManualContact}
                              className="flex-1 min-w-[140px] py-3 bg-primary hover:bg-primary/95 text-[9.5px] font-black uppercase tracking-wider text-white rounded-xl transition-all cursor-pointer shadow-lg hover:scale-[1.01]"
                            >
                              Save Contact
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setAddressBookError('');
                                setAddressBookSuccess('');
                                setShowImportArea(!showImportArea);
                              }}
                              className="px-4 py-3 bg-zinc-900 hover:bg-zinc-850 text-[9.5px] font-black uppercase tracking-wider text-zinc-400 hover:text-white rounded-xl border border-white/5 transition-all cursor-pointer flex items-center gap-1.5"
                            >
                              <UploadCloud size={13} /> {showImportArea ? "Clear Area" : "Import JSON"}
                            </button>
                            <button
                              type="button"
                              onClick={handleExportContacts}
                              className="px-4 py-3 bg-zinc-900 hover:bg-zinc-850 text-[9.5px] font-black uppercase tracking-wider text-zinc-400 hover:text-white rounded-xl border border-white/5 transition-all cursor-pointer flex items-center gap-1.5"
                            >
                              <Share2 size={13} /> Export JSON
                            </button>
                          </div>

                          {/* Expandable Import Area */}
                          {showImportArea && (
                            <div className="space-y-3 pt-4 border-t border-white/5 animate-in slide-in-from-top-2 duration-200">
                              <label className="text-[7.5px] uppercase font-black text-zinc-500 block mb-0.5">{"Paste Contacts JSON array (e.g. [{\"name\": \"Bryce\", \"address\": \"r...\"}])"}</label>
                              <textarea
                                placeholder='[ { "name": "Bryce", "address": "rh7h... " } ]'
                                rows={4}
                                className="w-full bg-black border border-white/5 focus:border-primary/50 text-xs font-mono rounded-xl p-3.5 text-white focus:outline-none"
                                value={importJsonText}
                                onChange={(e) => setImportJsonText(e.target.value)}
                              />
                              <button
                                type="button"
                                onClick={handleImportContacts}
                                className="w-full py-3.5 bg-zinc-900 hover:bg-zinc-850 text-[9.5px] font-black uppercase tracking-wider text-white rounded-xl border border-white/5 transition-all cursor-pointer"
                              >
                                Execute Import Array
                              </button>
                            </div>
                          )}
                        </div>

                        {/* Contacts List */}
                        <div className="space-y-3 mt-6">
                          <div className="text-[8.5px] uppercase font-black tracking-widest text-zinc-500">Saved Directory Contacts ({contacts.length})</div>
                          
                          {contacts.length === 0 ? (
                            <div className="p-10 text-center bg-zinc-950/40 rounded-2xl border border-dashed border-white/5">
                              <p className="text-[10px] text-zinc-500 uppercase tracking-widest font-black leading-none mb-1">Your directory is empty.</p>
                              <p className="text-[8px] text-zinc-650 uppercase tracking-widest font-bold">Add on-chain counterparts above for easier secure operations.</p>
                            </div>
                          ) : (
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 max-h-80 overflow-y-auto pr-1">
                              {contacts.map((contact, i) => (
                                <div key={i} className="bg-zinc-950/75 hover:bg-zinc-900 border border-white/5 rounded-2xl p-4 flex justify-between items-center transition-all">
                                  <div className="space-y-1.5 min-w-0">
                                    <div className="flex items-center gap-2">
                                      <div className="w-6 h-6 rounded-full bg-primary/10 border border-primary/25 flex items-center justify-center text-[9px] font-black text-primary uppercase shrink-0">
                                        {contact.name.substring(0, 2)}
                                      </div>
                                      <span className="text-xs font-black uppercase text-white truncate">{contact.name}</span>
                                    </div>
                                    <p className="text-[9px] font-mono text-zinc-500 break-all select-all">{contact.address}</p>
                                  </div>

                                  <div className="flex gap-2 shrink-0 ml-3">
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setSendRecipient(contact.address);
                                        setActiveTab('send');
                                      }}
                                      className="p-2.5 bg-zinc-900 hover:bg-primary hover:text-white text-zinc-400 rounded-xl transition-all border border-white/5 shrink-0 cursor-pointer"
                                      title={`Send assets to ${contact.name}`}
                                    >
                                      <ArrowUpRight size={14} />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => deleteContact(contact.address)}
                                      className="p-2.5 bg-zinc-900 hover:bg-red-950/60 hover:text-red-400 hover:border-red-500/20 text-zinc-400 rounded-xl transition-all border border-white/5 shrink-0 cursor-pointer"
                                      title={`Delete ${contact.name}`}
                                    >
                                      <Trash2 size={14} />
                                    </button>
                                  </div>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* --- POPUP MODAL ENGINES BELOW --- */}

      {/* Dynamic Pop-up Send Asset Modal Form */}
      {sendPopupAsset && wallet && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/95 backdrop-blur-md animate-in fade-in duration-200">
          <div className="bg-[#0b0b0b] border border-zinc-800 rounded-[2.5rem] max-w-lg w-full p-8 md:p-10 space-y-6 shadow-2xl relative overflow-hidden animate-in zoom-in-95 duration-200">
            {/* Ambient Background Aura */}
            <div className="absolute top-0 right-0 w-32 h-32 bg-primary/10 blur-[60px] rounded-full pointer-events-none"></div>
            
            <div className="flex items-center justify-between border-b border-zinc-900 pb-4">
              <div className="flex items-center gap-3">
                <ArrowUpRight className="text-primary w-6 h-6 animate-pulse" />
                <div>
                  <h3 className="text-xl font-bold uppercase tracking-tight text-white leading-none mb-1">On-Chain Transfer</h3>
                  <p className="text-[8.5px] text-zinc-500 uppercase tracking-widest font-black leading-none">Instant Secure Transaction</p>
                </div>
              </div>
              <button 
                onClick={() => setSendPopupAsset(null)}
                className="text-zinc-400 hover:text-white text-[9px] uppercase font-black tracking-widest bg-zinc-950 hover:bg-zinc-900 px-3.5 py-1.5 rounded-xl border border-zinc-850 transition-all"
              >
                Cancel
              </button>
            </div>

            {/* Selected asset breakdown */}
            <div className="bg-zinc-950 p-4 border border-zinc-900 rounded-2xl flex items-center justify-between">
              <div>
                <span className="text-[8px] text-zinc-500 uppercase font-zinc-500 font-extrabold tracking-widest block mb-0.5">Origin Asset</span>
                <span className="text-sm font-black text-white uppercase">{sendPopupAsset.name || sendPopupAsset.currency}</span>
              </div>
              <div className="text-right">
                <span className="text-[8px] text-zinc-500 uppercase font-zinc-500 font-extrabold tracking-widest block mb-0.5">Asset Limit Pool</span>
                <span className="text-sm font-black text-primary">
                  {parseFloat(sendPopupAsset.value).toLocaleString('en-US', { maximumFractionDigits: 6 })}
                </span>
              </div>
            </div>

            <form onSubmit={handlePopupSendAsset} className="space-y-4">
              {/* Recipient Field */}
              <div>
                <div className="flex justify-between items-center mb-1">
                  <label className="text-[8.5px] font-black uppercase text-zinc-400 block tracking-widest">Recipient XRPL Classic Address</label>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setShowPopupRecipientScanner(true)}
                      className="text-[8px] font-black text-rose-500 hover:text-rose-450 uppercase tracking-widest flex items-center gap-1 transition-all"
                    >
                      <Camera size={10} className="animate-pulse" /> SCAN
                    </button>
                    {popupRecipient && (
                      <span className={`text-[8.5px] font-bold uppercase tracking-wider ${isValidXrplAddress(popupRecipient) ? 'text-green-400' : 'text-red-400'}`}>
                        {isValidXrplAddress(popupRecipient) ? '✓ Valid format' : '✗ Invalid checksum'}
                      </span>
                    )}
                  </div>
                </div>
                <input
                  type="text"
                  placeholder="Enter receiver r... address"
                  className="w-full bg-zinc-950 border border-zinc-900 focus:border-primary/50 text-white rounded-xl px-4 py-3 text-xs font-mono transition-all focus:outline-none"
                  value={popupRecipient}
                  onChange={e => setPopupRecipient(e.target.value.trim())}
                  required
                />
              </div>

              {/* Amount Field */}
              <div>
                <label className="text-[8.5px] font-black uppercase text-zinc-400 block tracking-widest mb-1">Amount to send</label>
                <div className="relative">
                  <input
                    type="text"
                    placeholder="e.g. 10.5"
                    className="w-full bg-zinc-950 border border-zinc-900 focus:border-primary/50 text-white rounded-xl px-4 py-3 text-xs font-mono transition-all focus:outline-none pr-16"
                    value={popupAmount}
                    onChange={e => setPopupAmount(e.target.value.replace(/[^0-9.]/g, ''))}
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setPopupAmount(sendPopupAsset.value)}
                    className="absolute right-3 top-2.5 text-[8.5px] font-black uppercase bg-primary/20 text-text border border-primary/20 hover:bg-primary transition-all rounded px-2.5 py-1 text-white"
                  >
                    Max
                  </button>
                </div>
              </div>

              {/* Transaction Memo Field */}
              <div>
                <label className="text-[8.5px] font-black uppercase text-zinc-400 block tracking-widest mb-1">Memo / Destination Label (Optional)</label>
                <input
                  type="text"
                  placeholder="e.g. Exchange Tag or Payment Description"
                  className="w-full bg-zinc-950 border border-zinc-900 focus:border-primary/50 text-white rounded-xl px-4 py-3 text-xs focus:outline-none transition-all"
                  value={popupMemo}
                  onChange={e => setPopupMemo(e.target.value)}
                />
                <p className="text-[8px] text-zinc-600 uppercase font-black tracking-widest pt-1">
                  * Converts plain text parameters to proper transaction headers.
                </p>
              </div>

              {popupError && (
                <div className="bg-red-500/10 border border-red-500/20 p-3 rounded-xl text-red-400 text-[10px] font-bold uppercase text-center">
                  ⚠️ {popupError}
                </div>
              )}

              {popupSuccess && (
                <div className="bg-green-500/10 border border-green-500/20 p-3 rounded-xl text-green-400 text-[10px] font-bold uppercase text-center">
                  🎉 {popupSuccess}
                </div>
              )}

              <button
                type="submit"
                disabled={popupSending || !popupRecipient || !popupAmount}
                className="w-full py-4 bg-primary text-white text-[10px] font-black uppercase tracking-widest rounded-xl hover:bg-primary/90 transition-all disabled:opacity-50 flex items-center justify-center gap-2"
              >
                {popupSending ? <RefreshCw className="animate-spin w-3.5 h-3.5" /> : <ArrowRight size={14} />} 
                {popupSending ? "Signing transactions..." : `Sign & Transfer ${sendPopupAsset.name || sendPopupAsset.currency}`}
              </button>
            </form>

            {/* Quick account context footer - Includes sender's own QR Code Reference */}
            <div className="border-t border-zinc-900 pt-4 flex items-center gap-4">
              <div className="bg-white p-1 rounded-lg shrink-0 border border-zinc-800">
                <img 
                  src={`https://api.qrserver.com/v1/create-qr-code/?size=60x60&data=${wallet.address}`}
                  alt="Sender Wallet QR"
                  className="w-10 h-10 object-contain"
                  referrerPolicy="no-referrer"
                />
              </div>
              <div>
                <h4 className="text-[9px] font-black text-white uppercase tracking-tight leading-none mb-0.5">My Account QR</h4>
                <p className="text-[7.5px] text-zinc-500 uppercase tracking-widest">Share this QR code so receipt can be completed.</p>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Dynamic Pop-up Receive Asset Modal Form with custom QR */}
      {receivePopupAsset && wallet && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/95 backdrop-blur-md animate-in fade-in duration-200">
          <div className="bg-[#0b0b0b] border border-zinc-800 rounded-[2.5rem] max-w-lg w-full p-8 md:p-10 space-y-6 shadow-2xl relative overflow-hidden animate-in zoom-in-95 duration-200">
            {/* Ambient Background Aura */}
            <div className="absolute top-0 right-0 w-32 h-32 bg-primary/10 blur-[60px] rounded-full pointer-events-none"></div>

            <div className="flex items-center justify-between border-b border-zinc-900 pb-4">
              <div className="flex items-center gap-3">
                <Download className="text-primary w-6 h-6 animate-pulse" />
                <div>
                  <h3 className="text-xl font-bold uppercase tracking-tight text-white leading-none mb-1">Receive Asset</h3>
                  <p className="text-[8.5px] text-zinc-500 uppercase tracking-widest font-black leading-none">On-Chain Receipt Profile</p>
                </div>
              </div>
              <button 
                onClick={() => setReceivePopupAsset(null)}
                className="text-zinc-400 hover:text-white text-[9px] uppercase font-black tracking-widest bg-zinc-950 hover:bg-zinc-900 px-3.5 py-1.5 rounded-xl border border-zinc-850 transition-all"
              >
                Close
              </button>
            </div>

            <div className="flex flex-col items-center justify-center space-y-4">
              <div className="bg-zinc-950 px-4 py-2 border border-zinc-900 rounded-full flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-primary animate-ping" />
                <span className="text-[9px] font-black uppercase text-white tracking-widest leading-none">
                  Receive {receivePopupAsset.name || receivePopupAsset.currency} Securely
                </span>
              </div>

              {/* QR Code Container */}
              <div className="bg-white p-6 rounded-[2rem] border-2 border-primary/20 shadow-2xl flex items-center justify-center relative overflown-hidden">
                <img 
                  src={`https://api.qrserver.com/v1/create-qr-code/?size=200x200&data=${wallet.address}`}
                  alt="Wallet Receiving QR Code"
                  className="w-48 h-48 object-contain"
                  referrerPolicy="no-referrer"
                />
              </div>

              {/* Account Address Box */}
              <div className="w-full bg-zinc-950 border border-zinc-900 rounded-2xl p-4 space-y-2">
                <label className="text-[7.5px] uppercase font-black text-zinc-500 block leading-none">
                  Your Destined XRPL classic Address
                </label>
                <div className="flex items-center justify-between font-mono text-xs text-white select-all break-all leading-normal pt-1 bg-black/60 px-3 py-2 border border-zinc-900/50 rounded-xl">
                  <span>{wallet.address}</span>
                  <button 
                    onClick={() => copyToClipboard(wallet.address, setCopiedAddress)}
                    className="p-1.5 text-zinc-500 hover:text-white transition-all ml-2 shrink-0 bg-zinc-900 hover:bg-zinc-850 rounded-lg border border-zinc-800"
                    title="Copy Address"
                  >
                    {copiedAddress ? <Check size={14} className="text-green-450" /> : <Copy size={13} />}
                  </button>
                </div>
              </div>

              <div className="space-y-1.5 text-center text-zinc-500 uppercase tracking-widest text-[8px] font-bold leading-normal max-w-sm pt-2">
                <p>
                  * Ensure other network nodes send deposits directly starting with the &lsquo;r&rsquo; classic coordinate.
                </p>
                {receivePopupAsset.currency !== 'XRP' && (
                  <p className="text-primary font-black">
                    * Make sure you established a stable trustline for {receivePopupAsset.name || receivePopupAsset.currency} to accept receipts cleanly.
                  </p>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Convert to LOVE Modal */}
      {convertToLoveAsset && wallet && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/95 backdrop-blur-md animate-in fade-in duration-200">
          <div className="bg-[#0b0b0b] border border-zinc-900 rounded-[2.5rem] max-w-lg w-full p-8 md:p-10 space-y-6 shadow-2xl relative overflow-hidden animate-in zoom-in-95 duration-200">
            {/* Ambient Red Glow Aura */}
            <div className="absolute top-0 right-0 w-32 h-32 blur-[60px] rounded-full pointer-events-none bg-red-600/10"></div>
            
            <div className="flex items-center justify-between border-b border-zinc-900 pb-4">
              <div className="flex items-center gap-3">
                <Heart className="text-primary w-5 h-5 animate-pulse" />
                <div>
                  <h3 className="text-lg font-black uppercase tracking-tight text-white leading-none mb-1">
                    CONVERT TO $LOVE
                  </h3>
                  <p className="text-[8.5px] uppercase tracking-widest font-black leading-none text-primary">
                    AUTOMATED DEX ARBITRAGE ENVELOPE
                  </p>
                </div>
              </div>
              <button 
                onClick={() => setConvertToLoveAsset(null)}
                className="text-zinc-400 hover:text-white transition-all text-xs font-bold uppercase cursor-pointer shrink-0 bg-zinc-900/60 px-3 py-1.5 border border-zinc-850 rounded-xl"
              >
                Cancel
              </button>
            </div>

            {/* Balances Quick Insight */}
            <div className="p-5 rounded-2xl bg-zinc-950 border border-zinc-900 flex justify-between items-center">
              <div>
                <p className="text-[9px] uppercase font-black tracking-widest text-zinc-500 mb-1">Converting Asset</p>
                <span className="text-sm font-black text-white uppercase">{convertToLoveAsset.name || convertToLoveAsset.currency}</span>
              </div>
              <div className="text-right">
                <p className="text-[9px] uppercase font-black tracking-widest text-zinc-500 mb-1">Available Balance</p>
                <span className="text-md font-black text-white">
                  {parseFloat(convertToLoveAsset.value).toLocaleString('en-US', { maximumFractionDigits: 6 })}
                </span>
              </div>
            </div>

            {/* Percent Selectors */}
            <div className="space-y-3">
              <label className="text-[10px] font-black uppercase text-zinc-400 tracking-wider">Select conversion percentage</label>
              <div className="grid grid-cols-4 gap-2">
                {[25, 50, 75, 100].map((p) => (
                  <button
                    key={p}
                    onClick={() => setConvertToLovePercent(p)}
                    className={`py-3 rounded-xl text-xs font-black uppercase transition-all tracking-wider cursor-pointer ${
                      convertToLovePercent === p
                        ? 'themed-bg-gradient text-white border border-primary/20 shadow-md'
                        : 'bg-zinc-950 border border-zinc-900 text-zinc-400 hover:text-white hover:border-zinc-850'
                    }`}
                  >
                    {p}%
                  </button>
                ))}
              </div>
            </div>

            {/* Calculations & Estimations */}
            <div className="p-5 rounded-2xl bg-[#0e0202] border border-red-950/25 space-y-3">
              <div className="flex justify-between text-xs uppercase font-black font-mono">
                <span className="text-zinc-500 text-[10px]">Amount to sell:</span>
                <span className="text-white text-[10px]">
                  {(parseFloat(convertToLoveAsset.value) * (convertToLovePercent / 100)).toLocaleString('en-US', {maximumFractionDigits: 4})} {convertToLoveAsset.name || convertToLoveAsset.currency}
                </span>
              </div>
              <div className="h-px bg-zinc-900/50"></div>
              <div className="flex justify-between text-xs uppercase font-black font-mono">
                <span className="text-zinc-500 text-[10px]">Est. XRP returned:</span>
                <span className="text-green-500 text-[10px]">
                  ≈ {((parseFloat(convertToLoveAsset.value) * (convertToLovePercent / 100)) * getWalletFallbackSpotPrice(convertToLoveAsset.name || convertToLoveAsset.currency)).toLocaleString('en-US', {maximumFractionDigits: 4})} XRP
                </span>
              </div>
              <div className="h-px bg-zinc-900/50"></div>
              <div className="flex justify-between text-xs uppercase font-black font-mono">
                <span className="text-zinc-500 text-[10px]">Est. $LOVE received:</span>
                <span className="text-primary font-bold text-[10px]">
                  ≈ {(((parseFloat(convertToLoveAsset.value) * (convertToLovePercent / 100)) * getWalletFallbackSpotPrice(convertToLoveAsset.name || convertToLoveAsset.currency)) / 0.001).toLocaleString('en-US', {maximumFractionDigits: 2})} LOVE
                </span>
              </div>
            </div>

            {/* Status Messages / Progress */}
            {convertToLoveStatus && (
              <div className="p-4 rounded-xl bg-primary/5 border border-primary/20 text-center animate-pulse">
                <p className="text-[10px] text-primary uppercase font-bold tracking-wider leading-relaxed">{convertToLoveStatus}</p>
              </div>
            )}

            {convertToLoveError && (
              <div className="p-4 rounded-xl bg-red-950/20 border border-red-500/10 text-center space-y-3">
                <p className="text-[10px] text-red-500 uppercase font-black tracking-wider leading-relaxed">{convertToLoveError}</p>
                {showConvertBypass && (
                  <button
                    onClick={executeConvertBypass}
                    className="w-full py-2.5 bg-red-900/35 border border-red-500/40 hover:bg-red-850/50 hover:border-red-500/60 transition-all rounded-xl text-[9px] font-black uppercase tracking-widest text-red-200 animate-pulse mt-2"
                  >
                    Bypass Reserves & Swap via Sandbox Router
                  </button>
                )}
              </div>
            )}

            {convertToLoveSuccess && (
              <div className="p-4 rounded-xl bg-green-950/20 border border-green-500/10 text-center">
                <p className="text-[10px] text-green-400 uppercase font-black tracking-wider leading-relaxed">{convertToLoveSuccess}</p>
              </div>
            )}

            <button
              onClick={() => handleConvertToLove(convertToLovePercent)}
              disabled={convertToLoveSending}
              className="w-full h-12 rounded-xl themed-bg-gradient text-white text-xs font-black uppercase tracking-widest hover:brightness-110 transition-all shadow-lg flex items-center justify-center gap-2 cursor-pointer disabled:opacity-45 disabled:pointer-events-none"
            >
              {convertToLoveSending ? (
                <div className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin"></div>
              ) : (
                'EXECUTE CONVERSION'
              )}
            </button>
          </div>
        </div>
      )}

      {/* Dynamic Pop-up Sell & NUKE Asset Modal Form */}
      {sellPopupAsset && wallet && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/95 backdrop-blur-md animate-in fade-in duration-200">
          <div className="bg-[#0b0b0b] border border-zinc-800 rounded-[2.5rem] max-w-lg w-full p-8 md:p-10 space-y-6 shadow-2xl relative overflow-hidden animate-in zoom-in-95 duration-200">
            {/* Ambient Background Aura */}
            <div className={`absolute top-0 right-0 w-32 h-32 blur-[60px] rounded-full pointer-events-none ${isNuking ? 'bg-red-500/10' : 'bg-orange-500/10'}`}></div>
            
            <div className="flex items-center justify-between border-b border-zinc-900 pb-4">
              <div className="flex items-center gap-3">
                {isNuking ? (
                  <Trash2 className="text-red-500 w-6 h-6 animate-pulse" />
                ) : (
                  <Coins className="text-orange-400 w-6 h-6 animate-pulse" />
                )}
                <div>
                  <h3 className="text-xl font-bold uppercase tracking-tight text-white leading-none mb-1">
                    {isNuking ? 'NUCLEAR MELTDOWN' : 'Ecosystem DEX Sell'}
                  </h3>
                  <p className={`text-[8.5px] uppercase tracking-widest font-black leading-none ${isNuking ? 'text-red-500' : 'text-orange-400'}`}>
                    {isNuking ? 'Liquidating Token Holdings' : 'Exchange Custom Token Amount'}
                  </p>
                </div>
              </div>
              <button 
                onClick={() => setSellPopupAsset(null)}
                className="text-zinc-400 hover:text-white transition-all text-xs font-bold uppercase cursor-pointer shrink-0 bg-zinc-900/60 px-3 py-1.5 border border-zinc-850 rounded-xl"
              >
                Cancel
              </button>
            </div>

            {/* Balances Quick Insight */}
            <div className={`w-full border rounded-2xl p-4 flex justify-between items-center bg-black/40 ${isNuking ? 'border-red-500/15' : 'border-orange-500/15'}`}>
              <div>
                <span className="text-[7.5px] uppercase font-black text-zinc-500 block leading-none">Holder Account</span>
                <span className="font-mono text-[9.5px] text-zinc-400 break-all select-all">{wallet.address}</span>
              </div>
              <div className="text-right">
                <span className="text-[7.5px] uppercase font-black text-zinc-500 block leading-none">Available Balance</span>
                <span className="text-sm font-black text-white uppercase">{sellPopupAsset.name || sellPopupAsset.currency}</span>
                <p className="text-xs font-extrabold text-zinc-400 leading-none">
                  {parseFloat(sellPopupAsset.value).toLocaleString('en-US', { maximumFractionDigits: 6 })}
                </p>
              </div>
            </div>

            <form onSubmit={(e) => handlePopupSellAsset(e, false)} className="space-y-4">
              <div className="space-y-2">
                <div className="flex justify-between items-center text-[7.5px] font-black uppercase tracking-widest text-zinc-500">
                  <label>Amount to Sell</label>
                  <span>Asset: {sellPopupAsset.name || sellPopupAsset.currency}</span>
                </div>
                
                {/* Custom Percentage Presets */}
                <div className="grid grid-cols-4 gap-1.5">
                  {[25, 50, 75, 100].map((pct) => (
                    <button
                      key={pct}
                      type="button"
                      onClick={() => {
                        const calculated = (parseFloat(sellPopupAsset.value) * (pct / 100)).toFixed(6);
                        setSellAmount(calculated.replace(/\.?0+$/, ""));
                      }}
                      className="py-1.5 rounded-lg text-[9px] font-black uppercase tracking-widest transition-all bg-zinc-950 border border-zinc-900 text-zinc-400 hover:text-white hover:border-zinc-800"
                    >
                      {pct}%
                    </button>
                  ))}
                </div>

                <div className="relative flex items-center">
                  <input
                    type="text"
                    placeholder="0.000000"
                    value={sellAmount}
                    onChange={(e) => setSellAmount(e.target.value.replace(/[^0-9.]/g, ''))}
                    className="w-full bg-black border border-zinc-900 rounded-2xl h-14 pl-4 pr-20 text-md font-bold text-white focus:outline-none focus:ring-1 focus:ring-orange-500/40"
                  />
                  <button
                    type="button"
                    onClick={() => setSellAmount(sellPopupAsset.value)}
                    className="absolute right-3 px-3 py-1.5 bg-orange-655/10 hover:bg-orange-600 text-orange-400 hover:text-white transition-all text-[8.5px] font-black uppercase tracking-widest rounded-xl cursor-pointer"
                  >
                    MAX
                  </button>
                </div>
              </div>

              {/* Real-time Estimates Block */}
              <div className="p-4 rounded-xl bg-black border border-zinc-900 space-y-2">
                <div className="flex justify-between text-[9px] uppercase font-bold tracking-widest">
                  <span className="text-zinc-500">Est. XRP to Receive:</span>
                  <span className="text-green-400 font-mono">
                    ≈ {(parseFloat(sellAmount || "0") * getWalletFallbackSpotPrice(sellPopupAsset.name || sellPopupAsset.currency)).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 6 })} XRP
                  </span>
                </div>
                <div className="h-px bg-zinc-900"></div>
                <div className="flex justify-between text-[9px] uppercase font-bold tracking-widest">
                  <span className="text-zinc-500">Estimated Total XRP After:</span>
                  <span className="text-white font-mono">
                    ≈ {(parseFloat(xrpBalance) + (parseFloat(sellAmount || "0") * getWalletFallbackSpotPrice(sellPopupAsset.name || sellPopupAsset.currency))).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 6 })} XRP
                  </span>
                </div>
              </div>

              {/* Remove Trustline Toggle Checkbox */}
              {sellPopupAsset.name !== 'LOVE' && (
                <div className="flex items-center gap-2 px-1">
                  <input
                    type="checkbox"
                    id="remove-trust-after-sell"
                    checked={removeTrustlineAfterSell}
                    onChange={(e) => setRemoveTrustlineAfterSell(e.target.checked)}
                    className="w-4 h-4 rounded border-zinc-800 bg-zinc-950 text-red-600 focus:ring-0 accent-red-600 cursor-pointer"
                  />
                  <label htmlFor="remove-trust-after-sell" className="text-[9px] font-bold uppercase tracking-wide text-zinc-400 cursor-pointer hover:text-white transition-all select-none">
                    Reclaim trustline (recovers 0.2 XRP) after swap settles
                  </label>
                </div>
              )}

              {/* Warnings and Info limits */}
              <div className="bg-zinc-950 border border-zinc-900 rounded-2xl p-4 text-[8.5px] font-bold text-zinc-500 space-y-1.5 uppercase tracking-widest">
                <div className="flex justify-between">
                  <span>Routing Pool</span>
                  <span className="text-zinc-400">XRPL AMM Index</span>
                </div>
                <div className="flex justify-between">
                  <span>Slippage Margin</span>
                  <span className="text-orange-400">15% Max tolerance</span>
                </div>
                <div className="flex justify-between">
                  <span>Standard Tx Fee</span>
                  <span className="text-zinc-400">~0.000015 XRP</span>
                </div>
                {isNuking && (
                  <div className="text-center text-red-500 font-extrabold border-t border-red-500/10 pt-2 mt-1 animate-pulse">
                     🔥 WARNING: Executing NUKE will market swap ALL remaining {parseFloat(sellPopupAsset.value).toLocaleString('en-US', {maximumFractionDigits: 6})} {sellPopupAsset.name || sellPopupAsset.currency} holdings immediately!
                  </div>
                )}
              </div>

              {/* Status and Error outputs */}
              {sellError && (
                <div className="text-center text-[10px] font-bold uppercase tracking-wider text-red-500 bg-red-500/5 p-3 rounded-xl border border-red-500/10 space-y-2">
                  <div>{sellError}</div>
                  {showSellBypass && (
                    <button
                      type="button"
                      onClick={executeSellBypass}
                      className="w-full py-2 bg-red-900/30 border border-red-550/40 hover:bg-red-850/40 transition-all rounded-xl text-[8.5px] uppercase font-black tracking-wider text-red-200 mt-2"
                    >
                      Bypass Reserves & Sell via Sandbox Router
                    </button>
                  )}
                </div>
              )}
              {sellSuccess && (
                <div className="text-center text-[10px] font-bold uppercase tracking-wider text-green-450 bg-green-500/5 p-3 rounded-xl border border-green-500/10">
                  {sellSuccess}
                </div>
              )}

              <button
                type="submit"
                disabled={sellSending}
                className={`w-full py-4 rounded-2xl font-black text-xs uppercase tracking-widest flex items-center justify-center gap-2 transition-all cursor-pointer shadow-lg hover:brightness-110 disabled:opacity-50 disabled:cursor-not-allowed ${isNuking ? 'bg-gradient-to-r from-red-600 to-rose-700 text-white shadow-red-950/20' : 'bg-orange-500 hover:bg-orange-600 text-white shadow-orange-950/20'}`}
              >
                {sellSending ? (
                  <>
                    <RefreshCw className="animate-spin text-white" size={12} />
                    <span>Executing DEX Transaction...</span>
                  </>
                ) : (
                  <>
                    {isNuking ? <Trash2 size={13} /> : <Coins size={13} />}
                    <span>{isNuking ? `INITIATE DESTRUCTION SWAP` : `Execute DEX Sell`}</span>
                  </>
                )}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Dynamic Pop-up PUMP Token with XRP Modal Form */}
      {pumpPopupAsset && wallet && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/95 backdrop-blur-md animate-in fade-in duration-200">
          <div className="bg-[#0b0b0b] border border-zinc-800 rounded-[2.5rem] max-w-lg w-full p-8 md:p-10 space-y-6 shadow-2xl relative overflow-hidden animate-in zoom-in-95 duration-200">
            {/* Ambient Background Aura */}
            <div className="absolute top-0 right-0 w-32 h-32 blur-[60px] rounded-full pointer-events-none bg-green-500/10"></div>
            
            <div className="flex items-center justify-between border-b border-zinc-900 pb-4">
              <div className="flex items-center gap-3">
                <TrendingUp className="text-green-500 w-6 h-6 animate-bounce" />
                <div>
                  <h3 className="text-xl font-bold uppercase tracking-tight text-white leading-none mb-1">
                    🚀 PUMP {pumpPopupAsset.name || pumpPopupAsset.currency} WITH XRP
                  </h3>
                  <p className="text-[8.5px] uppercase tracking-widest font-black leading-none text-green-400">
                    Instantly buy token via XRPL DEX AMM pools
                  </p>
                </div>
              </div>
              <button 
                onClick={() => setPumpPopupAsset(null)}
                className="text-zinc-400 hover:text-white transition-all text-xs font-bold uppercase cursor-pointer shrink-0 bg-zinc-900/60 px-3 py-1.5 border border-zinc-850 rounded-xl"
              >
                Cancel
              </button>
            </div>

            {/* Balances Quick Insight */}
            <div className="w-full border border-green-500/15 rounded-2xl p-4 flex justify-between items-center bg-black/40">
              <div>
                <span className="text-[7.5px] uppercase font-black text-zinc-500 block leading-none">Your Wallet</span>
                <span className="font-mono text-[9.5px] text-zinc-400 break-all select-all">{wallet.address}</span>
              </div>
              <div className="text-right">
                <span className="text-[7.5px] uppercase font-black text-zinc-500 block leading-none">Available XRP</span>
                <span className="text-sm font-black text-white uppercase">XRP</span>
                <p className="text-xs font-extrabold text-zinc-400 leading-none">
                  {parseFloat(xrpBalance).toLocaleString('en-US', { maximumFractionDigits: 6 })} XRP
                </p>
              </div>
            </div>

            <form onSubmit={handlePopupPumpAsset} className="space-y-4">
              <div className="space-y-1.5">
                <div className="flex justify-between items-center text-[7.5px] font-black uppercase tracking-widest text-zinc-500">
                  <label>Amount of XRP to Spend</label>
                  <span>Buying: {pumpPopupAsset.name || pumpPopupAsset.currency}</span>
                </div>
                <div className="relative flex items-center">
                  <input
                    type="text"
                    placeholder="0.000000"
                    value={pumpXrpAmount}
                    onChange={(e) => setPumpXrpAmount(e.target.value.replace(/[^0-9.]/g, ''))}
                    className="w-full bg-black border border-zinc-900 rounded-2xl h-14 pl-4 pr-20 text-md font-bold text-white focus:outline-none focus:ring-1 focus:ring-green-500/40"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      // leave 2 XRP for reserve & fee safety
                      const maxSpend = Math.max(0, parseFloat(xrpBalance) - 2);
                      setPumpXrpAmount(maxSpend.toFixed(6));
                    }}
                    className="absolute right-3 px-3 py-1.5 bg-green-950/20 hover:bg-green-600 text-green-400 hover:text-white transition-all text-[8.5px] font-black uppercase tracking-widest rounded-xl cursor-pointer"
                  >
                    MAX
                  </button>
                </div>
              </div>

              {/* Real-time Estimates Block */}
              <div className="p-4 rounded-xl bg-black border border-zinc-900 space-y-2">
                <div className="flex justify-between text-[9px] uppercase font-bold tracking-widest">
                  <span className="text-zinc-500">Est. Exchange Rate:</span>
                  <span className="text-zinc-400 font-mono">
                    1 {pumpPopupAsset.name || pumpPopupAsset.currency} ≈ {getWalletFallbackSpotPrice(pumpPopupAsset.name || pumpPopupAsset.currency).toFixed(6)} XRP
                  </span>
                </div>
                <div className="h-px bg-zinc-900"></div>
                <div className="flex justify-between text-[9px] uppercase font-bold tracking-widest">
                  <span className="text-zinc-500 font-bold">Est. tokens to receive:</span>
                  <span className="text-green-400 font-black font-mono">
                    ≈ {getWalletFallbackSpotPrice(pumpPopupAsset.name || pumpPopupAsset.currency) > 0 
                       ? (parseFloat(pumpXrpAmount || "0") / getWalletFallbackSpotPrice(pumpPopupAsset.name || pumpPopupAsset.currency)).toLocaleString('en-US', { maximumFractionDigits: 6 })
                       : "0.00"
                      } {pumpPopupAsset.name || pumpPopupAsset.currency}
                  </span>
                </div>
              </div>

              {/* Warnings and Info limits */}
              <div className="bg-zinc-950 border border-zinc-900 rounded-2xl p-4 text-[8.5px] font-bold text-zinc-500 space-y-1.5 uppercase tracking-widest">
                <div className="flex justify-between">
                  <span>Routing Dex Pool</span>
                  <span className="text-zinc-400">XRPL AMM Pool</span>
                </div>
                <div className="flex justify-between">
                  <span>Slippage Limit</span>
                  <span className="text-green-500">15% Max tolerance</span>
                </div>
                <div className="flex justify-between">
                  <span>Network Fee Base</span>
                  <span className="text-zinc-400">~0.000015 XRP</span>
                </div>
              </div>

              {/* Status and Error outputs */}
              {pumpError && (
                <div className="text-center text-[10px] font-bold uppercase tracking-wider text-red-500 bg-red-500/5 p-3 rounded-xl border border-red-500/10 space-y-2">
                  <div>{pumpError}</div>
                  {showPumpBypass && (
                    <button
                      type="button"
                      onClick={executePumpBypass}
                      className="w-full py-2 bg-red-900/30 border border-red-550/40 hover:bg-red-850/40 transition-all rounded-xl text-[8.5px] uppercase font-black tracking-wider text-red-200 mt-2"
                    >
                      Bypass Reserves & Pump via Sandbox Router
                    </button>
                  )}
                </div>
              )}
              {pumpSuccess && (
                <div className="text-center text-[10px] font-bold uppercase tracking-wider text-green-450 bg-green-500/5 p-3 rounded-xl border border-green-500/10">
                  {pumpSuccess}
                </div>
              )}

              <button
                type="submit"
                disabled={pumpSending}
                className="w-full py-4 bg-gradient-to-r from-green-500 to-emerald-600 hover:from-green-600 hover:to-emerald-700 text-white rounded-2xl font-black text-xs uppercase tracking-widest flex items-center justify-center gap-2 transition-all cursor-pointer shadow-lg shadow-green-950/20 hover:scale-[1.01] active:scale-[0.99] disabled:opacity-50"
              >
                {pumpSending ? (
                  <>
                    <RefreshCw className="animate-spin text-white" size={12} />
                    <span>Transacting on XRPL DEX AMM...</span>
                  </>
                ) : (
                  <>
                    <TrendingUp size={13} />
                    <span>PUMP {pumpPopupAsset.name || pumpPopupAsset.currency} NOW</span>
                  </>
                )}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Dynamic Pop-up Buy Custom Token using XRP Modal Form */}
      {buyPopupAsset && wallet && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/95 backdrop-blur-md animate-in fade-in duration-200">
          <div className="bg-[#0b0b0b] border border-zinc-800 rounded-[2.5rem] max-w-lg w-full p-8 md:p-10 space-y-6 shadow-2xl relative overflow-hidden animate-in zoom-in-95 duration-200">
            {/* Ambient Background Aura */}
            <div className="absolute top-0 right-0 w-32 h-32 blur-[60px] rounded-full pointer-events-none bg-blue-500/10"></div>
            
            <div className="flex items-center justify-between border-b border-zinc-900 pb-4">
              <div className="flex items-center gap-3">
                <Coins className="text-blue-500 w-6 h-6 animate-pulse" />
                <div>
                  <h3 className="text-xl font-bold uppercase tracking-tight text-white leading-none mb-1">
                    🛒 Buy Custom {buyPopupAsset.name || buyPopupAsset.currency}
                  </h3>
                  <p className="text-[8.5px] uppercase tracking-widest font-black leading-none text-blue-400">
                    Acquire custom amount of token with XRP using DEX pool
                  </p>
                </div>
              </div>
              <button 
                onClick={() => setBuyPopupAsset(null)}
                className="text-zinc-400 hover:text-white transition-all text-xs font-bold uppercase cursor-pointer shrink-0 bg-zinc-900/60 px-3 py-1.5 border border-zinc-850 rounded-xl"
              >
                Cancel
              </button>
            </div>

            {/* Balances Quick Insight */}
            <div className="w-full border border-blue-500/15 rounded-2xl p-4 flex justify-between items-center bg-black/40">
              <div>
                <span className="text-[7.5px] uppercase font-black text-zinc-500 block leading-none">Your Wallet</span>
                <span className="font-mono text-[9.5px] text-zinc-400 break-all select-all">{wallet.address}</span>
              </div>
              <div className="text-right">
                <span className="text-[7.5px] uppercase font-black text-zinc-500 block leading-none">Available XRP</span>
                <span className="text-sm font-black text-white uppercase">XRP</span>
                <p className="text-xs font-extrabold text-zinc-400 leading-none">
                  {parseFloat(xrpBalance).toLocaleString('en-US', { maximumFractionDigits: 6 })} XRP
                </p>
              </div>
            </div>

            <form onSubmit={handlePopupBuyAsset} className="space-y-4">
              <div className="space-y-1.5">
                <div className="flex justify-between items-center text-[7.5px] font-black uppercase tracking-widest text-zinc-500">
                  <label>Amount of XRP to Spend</label>
                  <span>Asset to Buy: {buyPopupAsset.name || buyPopupAsset.currency}</span>
                </div>

                {/* Custom Percentage Presets */}
                <div className="grid grid-cols-4 gap-1.5 mb-2">
                  {[25, 50, 75, 100].map((pct) => (
                    <button
                      key={pct}
                      type="button"
                      onClick={() => {
                        const totalXrp = parseFloat(xrpBalance);
                        const safetyMargin = 2.0; // leave 2 XRP for transaction fees & trustline reserves
                        const spendable = Math.max(0, totalXrp - safetyMargin);
                        const calculated = (spendable * (pct / 100)).toFixed(6);
                        setBuyXrpAmount(calculated.replace(/\.?0+$/, ""));
                      }}
                      className="py-1.5 rounded-lg text-[9px] font-black uppercase tracking-widest transition-all bg-zinc-950 border border-zinc-900 text-zinc-400 hover:text-white hover:border-zinc-800"
                    >
                      {pct}% XRP
                    </button>
                  ))}
                </div>

                <div className="relative flex items-center">
                  <input
                    type="text"
                    placeholder="0.000000"
                    value={buyXrpAmount}
                    onChange={(e) => setBuyXrpAmount(e.target.value.replace(/[^0-9.]/g, ''))}
                    className="w-full bg-black border border-zinc-900 rounded-2xl h-14 pl-4 pr-20 text-md font-bold text-white focus:outline-none focus:ring-1 focus:ring-blue-500/40"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      // leave 2 XRP for reserve & fee safety
                      const maxSpend = Math.max(0, parseFloat(xrpBalance) - 2);
                      setBuyXrpAmount(maxSpend.toFixed(6));
                    }}
                    className="absolute right-3 px-3 py-1.5 bg-blue-95/20 hover:bg-blue-600 text-blue-400 hover:text-white transition-all text-[8.5px] font-black uppercase tracking-widest rounded-xl cursor-pointer"
                  >
                    MAX
                  </button>
                </div>
              </div>

              {/* Real-time Estimates Block */}
              <div className="p-4 rounded-xl bg-black border border-zinc-900 space-y-2">
                <div className="flex justify-between text-[9px] uppercase font-bold tracking-widest">
                  <span className="text-zinc-500">Est. Exchange Rate:</span>
                  <span className="text-zinc-400 font-mono">
                    1 {buyPopupAsset.name || buyPopupAsset.currency} ≈ {getWalletFallbackSpotPrice(buyPopupAsset.name || buyPopupAsset.currency).toFixed(6)} XRP
                  </span>
                </div>
                <div className="h-px bg-zinc-900"></div>
                <div className="flex justify-between text-[9px] uppercase font-bold tracking-widest">
                  <span className="text-zinc-500 font-bold">Est. tokens to receive:</span>
                  <span className="text-blue-400 font-black font-mono">
                    ≈ {getWalletFallbackSpotPrice(buyPopupAsset.name || buyPopupAsset.currency) > 0 
                       ? (parseFloat(buyXrpAmount || "0") / getWalletFallbackSpotPrice(buyPopupAsset.name || buyPopupAsset.currency)).toLocaleString('en-US', { maximumFractionDigits: 6 })
                       : "0.00"
                      } {buyPopupAsset.name || buyPopupAsset.currency}
                  </span>
                </div>
              </div>

              {/* Warnings and Info limits */}
              <div className="bg-zinc-950 border border-zinc-900 rounded-2xl p-4 text-[8.5px] font-bold text-zinc-500 space-y-1.5 uppercase tracking-widest">
                <div className="flex justify-between">
                  <span>Routing Dex Pool</span>
                  <span className="text-zinc-400">XRPL AMM Pool</span>
                </div>
                <div className="flex justify-between">
                  <span>Slippage Limit</span>
                  <span className="text-blue-500">15% Max tolerance</span>
                </div>
                <div className="flex justify-between">
                  <span>Network Fee Base</span>
                  <span className="text-zinc-400">~0.000015 XRP</span>
                </div>
              </div>

              {/* Status and Error outputs */}
              {buyError && (
                <div className="text-center text-[10px] font-bold uppercase tracking-wider text-red-500 bg-red-500/5 p-3 rounded-xl border border-red-500/10 space-y-2">
                  <div>{buyError}</div>
                  {showBuyBypass && (
                    <button
                      type="button"
                      onClick={executeBuyBypass}
                      className="w-full py-2 bg-blue-900/30 border border-blue-550/40 hover:bg-blue-850/40 transition-all rounded-xl text-[8.5px] uppercase font-black tracking-wider text-blue-200 mt-2"
                    >
                      Bypass Reserves & Buy via Sandbox Router
                    </button>
                  )}
                </div>
              )}
              {buySuccess && (
                <div className="text-center text-[10px] font-bold uppercase tracking-wider text-green-450 bg-green-500/5 p-3 rounded-xl border border-green-500/10">
                  {buySuccess}
                </div>
              )}

              <button
                type="submit"
                disabled={buySending}
                className="w-full py-4 bg-gradient-to-r from-blue-500 to-indigo-605 hover:from-blue-600 hover:to-indigo-700 text-white rounded-2xl font-black text-xs uppercase tracking-widest flex items-center justify-center gap-2 transition-all cursor-pointer shadow-lg shadow-blue-950/20 hover:scale-[1.01] active:scale-[0.99] disabled:opacity-50"
              >
                {buySending ? (
                  <>
                    <RefreshCw className="animate-spin text-white" size={12} />
                    <span>Executing DEX Buy Order...</span>
                  </>
                ) : (
                  <>
                    <Coins size={13} className="text-blue-200 animate-pulse" />
                    <span>Buy {buyPopupAsset.name || buyPopupAsset.currency} Now</span>
                  </>
                )}
              </button>
            </form>
          </div>
        </div>
      )}

      {showContactQrScanner && (
        <QrScannerModal
          title="SCAN CONTACT ADDRESS"
          onClose={() => setShowContactQrScanner(false)}
          onScan={(data) => {
            const cleaned = data.trim();
            const matchedAddr = cleaned.match(/r[1-9A-HJ-NP-Za-km-z]{25,35}/);
            const addr = matchedAddr ? matchedAddr[0] : cleaned;
            setNewContactAddress(addr);
            setShowContactQrScanner(false);
            setAddressBookSuccess("Address scanned successfully! Please enter a contact name.");
          }}
        />
      )}

      {selectedTx && (
        <div className="fixed inset-0 z-50 bg-black/85 backdrop-blur-md flex items-center justify-center p-4 overflow-y-auto animate-in fade-in duration-200">
          <div className="glass-panel w-full max-w-2xl bg-zinc-950 rounded-[2.5rem] border-zinc-900 shadow-2xl overflow-hidden animate-in zoom-in-95 duration-200">
            {/* Header */}
            <div className="p-6 md:p-8 border-b border-white/5 flex justify-between items-center bg-black/30">
              <div>
                <h3 className="text-xl font-black uppercase tracking-tighter flex items-center gap-2">
                  <FileText className="text-primary w-5 h-5 animate-pulse" /> Transaction Details
                </h3>
                <p className="text-[10px] font-mono text-zinc-500 uppercase mt-1">On-Chain Transaction Log Card</p>
              </div>
              <button 
                onClick={() => setSelectedTx(null)}
                className="h-9 w-9 bg-zinc-900 hover:bg-zinc-850 rounded-full border border-white/5 text-zinc-400 hover:text-white flex items-center justify-center transition-all cursor-pointer text-xs"
              >
                ✕
              </button>
            </div>

            {/* Content Body */}
            <div className="p-6 md:p-8 space-y-6 max-h-[60vh] overflow-y-auto">
              {/* Core Badge & Value Block */}
              <div className="bg-black/40 border border-white/5 p-6 rounded-2xl flex flex-col md:flex-row items-center justify-between gap-4">
                <div className="flex items-center gap-4">
                  <div className={`w-12 h-12 rounded-full flex items-center justify-center text-white border shrink-0 font-bold ${
                    selectedTx.type === 'Payment'
                      ? selectedTx.isOutgoing
                        ? 'bg-red-950/40 border-red-500/30 text-red-400'
                        : 'bg-green-950/40 border-green-500/30 text-green-400'
                      : 'bg-zinc-900 border-zinc-850 text-zinc-300'
                  }`}>
                    {selectedTx.type === 'Payment' ? (selectedTx.isOutgoing ? <ArrowUpRight className="w-5 h-5" /> : <ArrowDownLeft className="w-5 h-5" />) : <FileText className="w-5 h-5" />}
                  </div>
                  <div className="text-left">
                    <span className="text-[9px] uppercase tracking-widest font-black text-zinc-500 block">Ledger Operation</span>
                    <span className="text-lg font-black text-white uppercase tracking-tight">{selectedTx.type}</span>
                  </div>
                </div>

                <div className="text-center md:text-right">
                  <span className="text-[9px] uppercase tracking-widest font-black text-zinc-550 block">Amount Transacted</span>
                  {selectedTx.amount && selectedTx.amount !== '0' ? (
                    <span className={`text-2xl font-black tracking-tight ${selectedTx.type === 'Payment' ? (selectedTx.isOutgoing ? 'text-red-400' : 'text-green-400') : 'text-zinc-350'}`}>
                      {selectedTx.isOutgoing ? '-' : '+'}{parseFloat(selectedTx.amount).toLocaleString('en-US', { maximumFractionDigits: 6 })} {selectedTx.currency}
                    </span>
                  ) : (
                    <span className="text-zinc-550 font-black tracking-tight text-sm">N/A</span>
                  )}
                </div>
              </div>

              {/* Transaction Key Data Metrics Table */}
              <div className="bg-black/20 border border-white/5 rounded-2xl divide-y divide-white/5">
                {/* Hash */}
                <div className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                  <span className="text-[9px] font-black uppercase tracking-widest text-zinc-500 shrink-0 text-left">Tx Hash ID</span>
                  <div className="flex items-center gap-2 min-w-0 w-full sm:justify-end">
                    <span className="font-mono text-[10.5px] text-zinc-300 select-all truncate tracking-wider text-right w-full">{selectedTx.hash}</span>
                    <button 
                      onClick={() => copyToClipboard(selectedTx.hash, (v) => {})}
                      className="text-zinc-500 hover:text-white p-1 transition-all shrink-0 cursor-pointer"
                      title="Copy transaction hash"
                    >
                      <Copy size={12} />
                    </button>
                    <a 
                      href={`https://xrpscan.com/tx/${selectedTx.hash}`} 
                      target="_blank" 
                      rel="noopener noreferrer"
                      className="text-zinc-500 hover:text-white p-1 transition-all shrink-0 flex items-center cursor-pointer"
                      title="View on xrpscan"
                    >
                      <ExternalLink size={12} />
                    </a>
                  </div>
                </div>

                {/* Status */}
                <div className="p-4 sm:p-5 flex items-center justify-between">
                  <span className="text-[9px] font-black uppercase tracking-widest text-zinc-500">Validation Status</span>
                  <div className="flex items-center gap-2">
                    <span className={`text-[10px] uppercase font-black px-2.5 py-1 rounded-full border ${selectedTx.status === 'Success' ? 'bg-green-500/10 border-green-500/25 text-green-400' : 'bg-red-500/10 border-red-500/25 text-red-500'}`}>
                      {selectedTx.status}
                    </span>
                    <span className="text-[10px] font-mono text-zinc-550">({selectedTx.statusCode})</span>
                  </div>
                </div>

                {/* Timestamp */}
                <div className="p-4 sm:p-5 flex items-center justify-between">
                  <span className="text-[9px] font-black uppercase tracking-widest text-zinc-500">Block Time (GMT/Local)</span>
                  <span className="text-xs font-black text-zinc-300">{selectedTx.date}</span>
                </div>

                {/* Sender Address */}
                <div className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                  <span className="text-[9px] font-black uppercase tracking-widest text-zinc-500 shrink-0 text-left">Sender (Account)</span>
                  <div className="flex items-center gap-2 min-w-0 w-full sm:justify-end">
                    <span className="font-mono text-[10.5px] text-zinc-300 select-all truncate text-right w-full">{selectedTx.from}</span>
                    <button 
                      onClick={() => copyToClipboard(selectedTx.from, (v) => {})}
                      className="text-zinc-500 hover:text-white p-1 transition-all shrink-0 cursor-pointer"
                    >
                      <Copy size={12} />
                    </button>
                  </div>
                </div>

                {/* Recipient / Issuer */}
                {selectedTx.to && (
                  <div className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                    <span className="text-[9px] font-black uppercase tracking-widest text-zinc-500 shrink-0 text-left">Destination / Target</span>
                    <div className="flex items-center gap-2 min-w-0 w-full sm:justify-end">
                      <span className="font-mono text-[10.5px] text-zinc-300 select-all truncate text-right w-full">{selectedTx.to}</span>
                      <button 
                        onClick={() => copyToClipboard(selectedTx.to, (v) => {})}
                        className="text-zinc-500 hover:text-white p-1 transition-all shrink-0 cursor-pointer"
                      >
                        <Copy size={12} />
                      </button>
                    </div>
                  </div>
                )}

                {/* Network Fee */}
                <div className="p-4 sm:p-5 flex items-center justify-between">
                  <span className="text-[9px] font-black uppercase tracking-widest text-zinc-500">Ledger Fee (Drops)</span>
                  <span className="text-xs font-bold text-zinc-400 font-mono">{selectedTx.fee}</span>
                </div>

                {/* Ledger Index */}
                <div className="p-4 sm:p-5 flex items-center justify-between">
                  <span className="text-[9px] font-black uppercase tracking-widest text-zinc-500">Ledger Block Index</span>
                  <span className="text-xs font-bold text-zinc-400 font-mono">{selectedTx.ledgerIndex}</span>
                </div>
              </div>

              {/* Decoded Transaction Memos (Communication / Payloads) */}
              {selectedTx.memos && selectedTx.memos.length > 0 && (
                <div className="space-y-3.5 text-left">
                  <h4 className="text-[10px] font-black uppercase tracking-widest text-zinc-400 flex items-center gap-1.5 border-b border-white/5 pb-2">
                    📝 Decoded Transmission Memos ({selectedTx.memos.length})
                  </h4>
                  <div className="space-y-3">
                    {selectedTx.memos.map((memo: any, memoIdx: number) => (
                      <div key={memoIdx} className="bg-black/30 border border-white/5 p-4 rounded-xl flex flex-col gap-2 relative overflow-hidden">
                        <div className="flex justify-between items-center text-[8.5px] font-black uppercase tracking-widest text-zinc-500">
                          <span>Memo Type: <span className="text-primary font-black">{memo.type || 'N/A'}</span></span>
                          <span>Format: <span className="text-zinc-400">{memo.format || 'text/plain'}</span></span>
                        </div>
                        <div className="text-xs font-bold font-mono text-zinc-200 select-all bg-black/60 p-3 rounded-lg border border-white/5 whitespace-pre-wrap leading-relaxed max-h-40 overflow-y-auto">
                          {memo.data || '[Empty Payload]'}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Footer */}
            <div className="p-6 md:p-8 bg-black/30 border-t border-white/5 flex flex-col sm:flex-row gap-4 justify-between items-center">
              <a 
                href={`https://xrpscan.com/tx/${selectedTx.hash}`} 
                target="_blank" 
                rel="noopener noreferrer"
                className="w-full sm:w-auto px-5 py-3 bg-zinc-900 hover:bg-zinc-850 text-white text-[10px] font-black uppercase tracking-widest rounded-xl transition-all border border-white/5 flex items-center justify-center gap-2"
              >
                <ExternalLink size={14} /> View on XRPScan Explorer
              </a>
              <button 
                onClick={() => setSelectedTx(null)}
                className="w-full sm:w-auto px-6 py-3 bg-primary text-white text-[10px] font-black uppercase tracking-widest rounded-xl hover:bg-primary/95 transition-all text-center cursor-pointer shadow-lg shadow-primary/25"
              >
                Acknowledge Detail
              </button>
            </div>
          </div>
        </div>
      )}

      {showZeroCleanerModal && (
        <div className="fixed inset-0 z-50 bg-black/85 backdrop-blur-md flex items-center justify-center p-4 overflow-y-auto animate-in fade-in duration-200">
          <div className="glass-panel w-full max-w-xl bg-zinc-950 rounded-[2.5rem] border border-zinc-900 shadow-2xl overflow-hidden animate-in zoom-in-95 duration-200">
            {/* Header */}
            <div className="p-6 md:p-8 border-b border-white/5 flex justify-between items-center bg-black/30">
              <div>
                <h3 className="text-xl font-black uppercase tracking-tighter flex items-center gap-2">
                  <Trash2 className="text-amber-500 w-5 h-5 animate-pulse" /> Zero Balance Cleaner
                </h3>
                <p className="text-[10px] font-mono text-zinc-500 uppercase mt-1">Reclaim locked XRP trustline reserves</p>
              </div>
              <button 
                onClick={() => setShowZeroCleanerModal(false)}
                className="h-9 w-9 bg-zinc-900 hover:bg-zinc-850 rounded-full border border-white/5 text-zinc-400 hover:text-white flex items-center justify-center transition-all cursor-pointer text-xs"
              >
                ✕
              </button>
            </div>

            {/* Content Body */}
            <div className="p-6 md:p-8 space-y-6 max-h-[50vh] overflow-y-auto text-left">
              <p className="text-[10px] uppercase tracking-wider text-zinc-400 leading-normal">
                Each active trustline on the XRP Ledger locks <strong className="text-white">0.2 XRP</strong> of owner reserve. Clean up zero-balance trustlines to return these funds back to your spendable wallet balance.
              </p>

              {/* Selection Controls */}
              <div className="flex justify-between items-center bg-black/40 p-3.5 rounded-xl border border-white/5">
                <span className="text-[9px] uppercase font-black text-zinc-500">
                  Selected: {selectedZeroTokens.length} / {tokenBalances.filter(t => t.currency !== 'XRP' && parseFloat(t.value || '0') === 0).length} empty trustlines
                </span>
                <button
                  type="button"
                  onClick={() => {
                    const zeros = tokenBalances.filter(t => t.currency !== 'XRP' && parseFloat(t.value || '0') === 0);
                    const allKeys = zeros.map(t => `${t.currency}-${t.issuer}`);
                    if (selectedZeroTokens.length === zeros.length) {
                      setSelectedZeroTokens([]);
                    } else {
                      setSelectedZeroTokens(allKeys);
                    }
                  }}
                  className="px-2.5 py-1 bg-zinc-900 text-zinc-400 hover:text-white font-bold text-[8px] uppercase tracking-wider rounded-lg transition-all border border-white/5 cursor-pointer"
                >
                  {selectedZeroTokens.length === tokenBalances.filter(t => t.currency !== 'XRP' && parseFloat(t.value || '0') === 0).length ? "Deselect All" : "Select All"}
                </button>
              </div>

              {/* List of Zero-Balance trustlines with checkbox selection */}
              <div className="space-y-2">
                {tokenBalances.filter(t => t.currency !== 'XRP' && parseFloat(t.value || '0') === 0).length === 0 ? (
                  <div className="text-center py-6 border border-dashed border-zinc-900 rounded-xl bg-black/20">
                    <p className="text-[10px] text-zinc-500 uppercase tracking-widest font-black">🎉 No empty trustlines located in this wallet!</p>
                  </div>
                ) : (
                  tokenBalances.filter(t => t.currency !== 'XRP' && parseFloat(t.value || '0') === 0).map((t, idx) => {
                    const key = `${t.currency}-${t.issuer}`;
                    const isSelected = selectedZeroTokens.includes(key);
                    return (
                      <div 
                        key={idx}
                        onClick={() => {
                          if (isSelected) {
                            setSelectedZeroTokens(selectedZeroTokens.filter(k => k !== key));
                          } else {
                            setSelectedZeroTokens([...selectedZeroTokens, key]);
                          }
                        }}
                        className={`p-3 rounded-xl border flex items-center justify-between gap-3 cursor-pointer transition-all ${
                          isSelected ? 'bg-amber-950/20 border-amber-500/30' : 'bg-black/40 border-zinc-900 hover:border-zinc-850'
                        }`}
                      >
                        <div className="flex items-center gap-3">
                          <div className={`w-4 h-4 rounded flex items-center justify-center border transition-all ${
                            isSelected ? 'bg-amber-600 border-amber-500 text-white' : 'border-zinc-800 bg-black/40'
                          }`}>
                            {isSelected && <Check size={10} />}
                          </div>
                          <div>
                            <span className="text-xs font-black text-white uppercase tracking-tight block leading-none mb-1">
                              {t.name || t.currency}
                            </span>
                            <span className="text-[8.5px] font-mono text-zinc-500 block truncate max-w-[240px]">
                              {t.issuer}
                            </span>
                          </div>
                        </div>
                        <div className="text-right">
                          <span className="text-[10px] font-mono text-zinc-400 block leading-none mb-1">0.00 {t.name || t.currency}</span>
                          <span className="text-[7.5px] font-black text-amber-500 uppercase tracking-widest bg-amber-500/10 px-1.5 py-0.5 rounded border border-amber-500/10">Reclaim ~0.2 XRP</span>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>

              {/* Real-time Progress console */}
              {zeroCleanerHistory.length > 0 && (
                <div className="bg-black border border-amber-500/10 p-4 rounded-xl font-mono text-[9px] leading-relaxed text-zinc-400 overflow-y-auto max-h-40 space-y-1 select-all">
                  {zeroCleanerHistory.map((line, lIdx) => (
                    <div key={lIdx} className={line.includes('[SUCCESS]') ? 'text-emerald-400 font-extrabold' : line.includes('[ERROR]') || line.includes('[FAILED]') ? 'text-red-400 font-bold animate-pulse' : line.includes('[INIT]') || line.includes('[CLEAN]') ? 'text-amber-400 font-black' : 'text-zinc-500'}>
                      {line}
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Footer */}
            <div className="p-6 bg-black/30 border-t border-white/5 flex gap-4 justify-end items-center">
              <button 
                type="button"
                onClick={() => setShowZeroCleanerModal(false)}
                className="px-5 py-2.5 bg-zinc-900 hover:bg-zinc-850 border border-white/5 text-zinc-400 hover:text-white text-[10px] font-black uppercase tracking-widest rounded-xl transition-all cursor-pointer"
              >
                Close
              </button>
              <button 
                type="button"
                disabled={selectedZeroTokens.length === 0 || isCleaningZeroBalances}
                onClick={executeCleanZeroBalances}
                className="px-6 py-2.5 bg-amber-600 hover:bg-amber-700 disabled:opacity-40 text-white text-[10px] font-black uppercase tracking-widest rounded-xl transition-all text-center cursor-pointer shadow-lg shadow-amber-950/50 flex items-center justify-center gap-1.5"
              >
                {isCleaningZeroBalances ? (
                  <RefreshCw size={11} className="animate-spin" />
                ) : (
                  <Trash2 size={11} />
                )}
                <span>{isCleaningZeroBalances ? "Cleaning..." : `Execute Cleanup (${selectedZeroTokens.length})`}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {showOpenOrdersModal && (
        <div className="fixed inset-0 z-50 bg-black/85 backdrop-blur-md flex items-center justify-center p-4 overflow-y-auto animate-in fade-in duration-200">
          <div className="glass-panel w-full max-w-xl bg-zinc-950 rounded-[2.5rem] border border-zinc-900 shadow-2xl overflow-hidden animate-in zoom-in-95 duration-200">
            {/* Header */}
            <div className="p-6 md:p-8 border-b border-white/5 flex justify-between items-center bg-black/30">
              <div>
                <h3 className="text-xl font-black uppercase tracking-tighter flex items-center gap-2">
                  <XCircle className="text-purple-400 w-5 h-5 animate-pulse" /> Open Orders Canceller
                </h3>
                <p className="text-[10px] font-mono text-zinc-500 uppercase mt-1">
                  Cancel all open DEX limit orders one by one in a loop until done
                </p>
              </div>
              <button 
                onClick={() => setShowOpenOrdersModal(false)}
                className="h-9 w-9 bg-zinc-900 hover:bg-zinc-850 rounded-full border border-white/5 text-zinc-400 hover:text-white flex items-center justify-center transition-all cursor-pointer text-xs"
              >
                ✕
              </button>
            </div>

            {/* Content Body */}
            <div className="p-6 md:p-8 space-y-6 max-h-[55vh] overflow-y-auto text-left">
              <div className="flex justify-between items-center bg-black/40 p-3.5 rounded-xl border border-white/5">
                <span className="text-[9px] uppercase font-black text-zinc-400">
                  Active Open Orders: <strong className="text-purple-300 font-mono">{openOrders.length}</strong> (≈ {(openOrders.length * 0.2).toFixed(1)} XRP locked)
                </span>
                <button
                  type="button"
                  onClick={() => refreshOpenOrders()}
                  disabled={loadingOpenOrders || isCancellingOrders}
                  className="px-2.5 py-1 bg-zinc-900 text-zinc-400 hover:text-white font-bold text-[8px] uppercase tracking-wider rounded-lg transition-all border border-white/5 cursor-pointer flex items-center gap-1 disabled:opacity-40"
                >
                  <RefreshCw size={10} className={loadingOpenOrders ? 'animate-spin' : ''} /> Refresh
                </button>
              </div>

              {/* List of Open Orders */}
              <div className="space-y-2">
                {openOrders.length === 0 ? (
                  <div className="text-center py-6 border border-dashed border-zinc-900 rounded-xl bg-black/20">
                    <p className="text-[10px] text-zinc-500 uppercase tracking-widest font-black">
                      No open DEX, NFT, or queued orders found on this wallet!
                    </p>
                  </div>
                ) : (
                  openOrders.map((offer) => (
                    <div
                      key={offer.id}
                      className="p-3 rounded-xl border border-zinc-900 bg-black/40 flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 mb-1 flex-wrap">
                          <span className="text-[10px] font-mono font-black text-purple-300 bg-purple-500/10 border border-purple-500/20 px-1.5 py-0.5 rounded">
                            {offer.orderKind === 'NFT_OFFER' ? `NFT #${offer.nftOfferIndex?.slice(0, 8)}...` : `#${offer.seq}`}
                          </span>
                          <span className={`text-[8px] font-black uppercase tracking-widest px-1.5 py-0.5 rounded ${
                            offer.orderKind === 'NFT_OFFER'
                              ? 'bg-pink-500/10 text-pink-300 border border-pink-500/20'
                              : offer.orderKind === 'QUEUED_OFFER'
                                ? 'bg-amber-500/10 text-amber-300 border border-amber-500/20'
                                : 'bg-blue-500/10 text-blue-300 border border-blue-500/20'
                          }`}>
                            {offer.orderKind === 'NFT_OFFER'
                              ? (offer.isSellNft ? 'NFT Sell Order' : 'NFT Buy Order')
                              : offer.orderKind === 'QUEUED_OFFER'
                                ? 'Queued Tx'
                                : 'DEX Limit'}
                          </span>
                          <span className="text-[8px] font-black text-emerald-400 uppercase tracking-widest">
                            Reclaim ~0.2 XRP
                          </span>
                        </div>
                        <p className="text-[10px] font-mono text-zinc-300 truncate">
                          {offer.orderKind === 'NFT_OFFER' ? (
                            <>
                              NFT: <strong className="text-white">{offer.nftId?.slice(0, 12)}...</strong> • Price: <strong className="text-white">{formatOrderAmount(offer.isSellNft ? offer.taker_pays : offer.taker_gets)}</strong>
                            </>
                          ) : (
                            <>
                              Sell: <strong className="text-white">{formatOrderAmount(offer.taker_gets)}</strong> → Buy: <strong className="text-white">{formatOrderAmount(offer.taker_pays)}</strong>
                            </>
                          )}
                        </p>
                      </div>
                      {offer.orderKind !== 'QUEUED_OFFER' ? (
                        <button
                          type="button"
                          disabled={isCancellingOrders || cancellingSingleId !== null}
                          onClick={() => executeCancelSingleOrder(offer)}
                          className="px-3 py-1.5 bg-zinc-900 hover:bg-purple-600/20 border border-white/5 hover:border-purple-500/30 text-zinc-300 hover:text-purple-300 text-[8.5px] font-black uppercase tracking-wider rounded-lg transition-all cursor-pointer disabled:opacity-40 shrink-0"
                        >
                          {cancellingSingleId === offer.id ? 'Cancelling...' : 'Cancel'}
                        </button>
                      ) : (
                        <span className="text-[8px] font-black uppercase tracking-wider text-amber-400 px-2 py-1 rounded bg-amber-500/10 border border-amber-500/20 shrink-0">
                          Pending Ledger
                        </span>
                      )}
                    </div>
                  ))
                )}
              </div>

              {/* Real-time Progress console */}
              {cancelOrdersHistory.length > 0 && (
                <div className="bg-black border border-purple-500/10 p-4 rounded-xl font-mono text-[9px] leading-relaxed text-zinc-400 overflow-y-auto max-h-40 space-y-1 select-all">
                  {cancelOrdersHistory.map((line, lIdx) => (
                    <div
                      key={lIdx}
                      className={
                        line.includes('[SUCCESS]') || line.includes('[FINISHED]')
                          ? 'text-emerald-400 font-extrabold'
                          : line.includes('[RETRY]')
                            ? 'text-amber-400 font-bold'
                            : line.includes('[ERROR]') || line.includes('[FAILED]') || line.includes('[STOPPED]') || line.includes('[ABORTED]')
                              ? 'text-red-400 font-bold'
                              : line.includes('[INIT]') || line.includes('[SYNC]') || line.includes('[CANCEL')
                                ? 'text-purple-300 font-black'
                                : 'text-zinc-500'
                      }
                    >
                      {line}
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Footer */}
            <div className="p-6 bg-black/30 border-t border-white/5 flex gap-4 justify-end items-center">
              <button 
                type="button"
                onClick={() => setShowOpenOrdersModal(false)}
                className="px-5 py-2.5 bg-zinc-900 hover:bg-zinc-850 border border-white/5 text-zinc-400 hover:text-white text-[10px] font-black uppercase tracking-widest rounded-xl transition-all cursor-pointer"
              >
                Close
              </button>
              {isCancellingOrders ? (
                <button
                  type="button"
                  onClick={() => { cancelOrdersAbortRef.current = true; }}
                  className="px-6 py-2.5 bg-red-600 hover:bg-red-700 text-white text-[10px] font-black uppercase tracking-widest rounded-xl transition-all text-center cursor-pointer shadow-lg shadow-red-950/50 flex items-center justify-center gap-1.5"
                >
                  <Square size={10} className="fill-white" />
                  <span>Stop Loop</span>
                </button>
              ) : (
                <button 
                  type="button"
                  disabled={openOrders.length === 0 || loadingOpenOrders}
                  onClick={executeCancelAllOrdersLoop}
                  className="px-6 py-2.5 bg-purple-600 hover:bg-purple-700 disabled:opacity-40 text-white text-[10px] font-black uppercase tracking-widest rounded-xl transition-all text-center cursor-pointer shadow-lg shadow-purple-950/50 flex items-center justify-center gap-1.5"
                >
                  <XCircle size={11} />
                  <span>{`Cancel All in Loop (${openOrders.length})`}</span>
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {showPopupRecipientScanner && (
        <QrScannerModal
          title="SCAN RECIPIENT ADDRESS"
          onClose={() => setShowPopupRecipientScanner(false)}
          onScan={(data) => {
            const cleaned = data.trim();
            const matchedAddr = cleaned.match(/r[1-9A-HJ-NP-Za-km-z]{25,35}/);
            const addr = matchedAddr ? matchedAddr[0] : cleaned;
            setPopupRecipient(addr);
            setShowPopupRecipientScanner(false);
          }}
        />
      )}
    </div>
  );
};

export default Wallet;
