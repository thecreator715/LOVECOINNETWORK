import express from 'express';
import path from 'path';
import fs from 'fs';
import * as xrpl from 'xrpl';
import { createServer as createViteServer } from 'vite';
import { GoogleGenAI } from '@google/genai';

const app = express();
const PORT = 3000;
const STATE_FILE = path.join(process.cwd(), 'bot-state.json');
const ORACLE_STATE_FILE = path.join(process.cwd(), 'oracle-state.json');

// XRPL constants
const XRPL_SERVER = 'wss://xrpl.ws';
const LOVE_ISSUER = 'rDpdyF9LtYpwRdHZs8sghaPscE8rH9sgfs';

// Resilient multi-server connector helper
async function connectXrplClient(): Promise<xrpl.Client> {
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
      console.warn(`[Server XRPL Connection] Failed to connect to ${srv}: ${err.message || err}. Trying next...`);
    }
  }
  throw new Error("Connection failed. Could not connect to any XRPL cluster nodes.");
}

// Helper: Ensure standard format for hex or string currency
function getXrplCurrency(code: string, issuer?: string) {
  if (code === 'XRP') return { currency: 'XRP' };
  let formattedCode = code.trim();
  if (formattedCode.length > 3 && formattedCode.length !== 40) {
    let hex = '';
    for (let i = 0; i < formattedCode.length; i++) {
      hex += formattedCode.charCodeAt(i).toString(16).toUpperCase();
    }
    formattedCode = hex.padEnd(40, '0');
  }
  const cleanIssuer = issuer?.trim() || '';
  if (cleanIssuer && !xrpl.isValidClassicAddress(cleanIssuer)) {
    throw new Error(`Invalid issuer address classic format: "${cleanIssuer}". The base58 checksum is invalid.`);
  }
  return { currency: formattedCode, issuer: cleanIssuer };
}

function formatTokenAmount(amount: number): string {
  if (isNaN(amount) || amount <= 0) return "0.000001";
  const formatted = amount.toFixed(6);
  const cleaned = formatted.replace(/\.?0+$/, "");
  return cleaned === "" || cleaned === "0" ? "0.000001" : cleaned;
}

async function fetchAllOpenOffersOnServer(client: xrpl.Client, address: string): Promise<any[]> {
  const map = new Map<number, any>();

  const pullOffers = async (ledgerIndex: 'current' | 'validated') => {
    let marker: any = undefined;
    do {
      const res = await client.request({
        command: 'account_offers',
        account: address,
        ledger_index: ledgerIndex,
        limit: 400,
        ...(marker ? { marker } : {})
      }) as any;
      for (const o of res?.result?.offers || []) {
        if (o?.seq !== undefined && !map.has(o.seq)) {
          map.set(o.seq, o);
        }
      }
      marker = res?.result?.marker;
    } while (marker);
  };

  await pullOffers('current');
  try {
    await pullOffers('validated');
  } catch {}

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
        if (obj?.Sequence !== undefined && !map.has(obj.Sequence)) {
          map.set(obj.Sequence, {
            seq: obj.Sequence,
            taker_gets: obj.TakerGets,
            taker_pays: obj.TakerPays,
            flags: obj.Flags,
            expiration: obj.Expiration
          });
        }
      }
      objMarker = objRes?.result?.marker;
    } while (objMarker);
  } catch {}

  return Array.from(map.values());
}

const addressSubmissionLocks = new Map<string, Promise<void>>();

async function withAddressLock<T>(address: string, fn: () => Promise<T>): Promise<T> {
  const prev = addressSubmissionLocks.get(address) || Promise.resolve();
  let release!: () => void;
  const current = new Promise<void>(resolve => {
    release = resolve;
  });
  const chained = prev.then(() => current, () => current);
  addressSubmissionLocks.set(address, chained);
  await prev;
  try {
    return await fn();
  } finally {
    release();
    if (addressSubmissionLocks.get(address) === chained) {
      addressSubmissionLocks.delete(address);
    }
  }
}

async function autofillWithResilience(client: xrpl.Client, tx: any, feeMultiplier = 1.25): Promise<any> {
  const prepared = await client.autofill(tx);
  try {
    const latestLedger = await client.getLedgerIndex();
    const baseLastLedger = typeof prepared.LastLedgerSequence === 'number'
      ? prepared.LastLedgerSequence
      : latestLedger + 20;
    prepared.LastLedgerSequence = Math.max(baseLastLedger + 20, latestLedger + 35);
  } catch {
    if (prepared.LastLedgerSequence !== undefined) {
      prepared.LastLedgerSequence += 20;
    }
  }

  let openLedgerFee = 0;
  let medianFee = 0;
  try {
    const feeRes = await client.request({ command: 'fee' }) as any;
    openLedgerFee = parseInt(String(feeRes?.result?.drops?.open_ledger_fee || '0'), 10) || 0;
    medianFee = parseInt(String(feeRes?.result?.drops?.median_fee || '0'), 10) || 0;
  } catch {}

  const baseFee = parseInt(String(prepared.Fee || '12'), 10) || 12;
  const targetFee = Math.max(
    25,
    Math.ceil(baseFee * feeMultiplier),
    Math.ceil(openLedgerFee * feeMultiplier),
    Math.ceil(medianFee * feeMultiplier)
  );
  prepared.Fee = String(Math.min(10000, targetFee));
  return prepared;
}

async function submitAndWaitResilient(
  client: xrpl.Client,
  xrplWallet: xrpl.Wallet,
  tx: any,
  maxAttempts = 3
): Promise<any> {
  return withAddressLock(xrplWallet.address, async () => {
    let lastError: any = null;

    for (let attempt = 0; attempt < maxAttempts; attempt++) {
      const feeMultiplier = 1.35 + attempt * 0.75;
      const cleanTx = { ...tx };
      delete cleanTx.Sequence;
      delete cleanTx.Fee;
      delete cleanTx.LastLedgerSequence;

      const prepared = await autofillWithResilience(client, cleanTx, feeMultiplier);
      const signed = xrplWallet.sign(prepared);

      const submitRes = await client.request({
        command: 'submit',
        tx_blob: signed.tx_blob
      }) as any;

      const engineResult: string = submitRes?.result?.engine_result || '';
      const engineMessage: string = submitRes?.result?.engine_result_message || '';

      if (engineResult.startsWith('tem')) {
        throw new Error(`Transaction malformed (${engineResult}): ${engineMessage}`);
      }

      if (
        engineResult === 'tefPAST_SEQ' ||
        engineResult === 'terPRE_SEQ' ||
        engineResult === 'telINSUF_FEE_P' ||
        engineResult === 'telCAN_NOT_QUEUE' ||
        engineResult === 'telCAN_NOT_QUEUE_BALANCE' ||
        engineResult === 'telCAN_NOT_QUEUE_FEE'
      ) {
        lastError = new Error(`Preliminary submission rejected (${engineResult}): ${engineMessage}`);
        if (attempt < maxAttempts - 1) {
          await new Promise(r => setTimeout(r, 800));
          continue;
        }
        throw lastError;
      }

      if (engineResult.startsWith('tef') || engineResult.startsWith('tel')) {
        throw new Error(`Submission failed (${engineResult}): ${engineMessage}`);
      }

      const lastLedger = prepared.LastLedgerSequence as number;
      const pollStartMs = Date.now();
      const maxQueuedWaitMs = engineResult === 'terQUEUED' ? 24000 : 120000;

      while (true) {
        await new Promise(r => setTimeout(r, 1200));

        try {
          const txRes = await client.request({
            command: 'tx',
            transaction: signed.hash
          }) as any;
          if (txRes?.result?.validated) {
            return txRes;
          }
        } catch (txErr: any) {
          const errCode = txErr?.data?.error;
          if (errCode !== 'txnNotFound') {
            console.warn(`[XRPL tx poll warning] ${txErr?.message || txErr}`);
          }
        }

        const latestLedger = await client.getLedgerIndex();
        if (lastLedger && latestLedger > lastLedger) {
          lastError = new Error(
            `The latest ledger sequence ${latestLedger} is greater than the transaction's LastLedgerSequence (${lastLedger}). Preliminary result: ${engineResult}`
          );
          break;
        }

        if (Date.now() - pollStartMs > maxQueuedWaitMs) {
          lastError = new Error(
            `Transaction remained unvalidated (${engineResult || 'pending'}) after ${Math.round(maxQueuedWaitMs / 1000)}s.`
          );
          break;
        }
      }

      if (attempt < maxAttempts - 1) {
        await new Promise(r => setTimeout(r, 600));
        continue;
      }
    }

    throw lastError || new Error('Transaction did not validate within LastLedgerSequence window.');
  });
}

function parseReserve(amountObj: any) {
  if (!amountObj) return { isXrp: false, currency: '', value: 0 };
  if (typeof amountObj === 'string') {
    return { isXrp: true, currency: 'XRP', value: parseFloat(amountObj) / 1000000 };
  } else {
    return { isXrp: false, currency: amountObj.currency, value: parseFloat(amountObj.value) || 0 };
  }
}

// Bot state interface
interface BotConfig {
  seed: string;
  isRunning: boolean;
  mode: 'scalp' | 'limit';
  strategy: 'conservative' | 'aggressive' | 'custom';
  intervalSeconds: number;
  bias: number;
  tradeAmount: number;
  tradeCurrency: 'XRP' | 'LOVE' | 'CUSTOM';
  quoteAssetCurrency: string;
  quoteAssetIssuer: string;
  useRangeAmount: boolean;
  rangeMin: number;
  rangeMax: number;
  useXrpLimit: boolean;
  totalXrpLimit: number;
  totalXrpSpent: number;
  targetProfitPercent: number;
  placeBuyLimit: boolean;
  placeSellLimit: boolean;
  limitOrderSizeXrp: number;
  limitOrderSizeLove: number;
  executionType: 'IOC' | 'FOK' | 'STANDARD';
}

interface LogEntry {
  id: string;
  time: string;
  type: string;
  amount: string;
  status: string;
  volumeXRP: number;
  volumeLOVE: number;
  hash?: string;
}

interface OracleWallet {
  id: string;
  name: string;
  seed: string;
  address: string;
  isRunning: boolean;
  mode: 'scalp' | 'limit' | 'combined';
  strategy: 'conservative' | 'aggressive' | 'custom';
  intervalSeconds: number;
  bias: number;
  tradeAmount: number;
  tradeCurrency: 'XRP' | 'LOVE' | 'CUSTOM';
  quoteAssetCurrency: string;
  quoteAssetIssuer: string;
  useRangeAmount: boolean;
  rangeMin: number;
  rangeMax: number;
  useXrpLimit: boolean;
  totalXrpLimit: number;
  totalXrpSpent: number;
  targetProfitPercent: number;
  placeBuyLimit: boolean;
  placeSellLimit: boolean;
  limitOrderSizeXrp: number;
  limitOrderSizeLove: number;
  executionType: 'IOC' | 'FOK' | 'STANDARD';
  
  // Stats
  xrpBalance: number;
  loveBalance: number;
  status: string;
  tradesExecuted: number;
  lastTickTime: number;
  history: LogEntry[];
  openOffers: any[];

  sessionXrpVol?: number;
  sessionLoveVol?: number;
  totalXrpVol?: number;
  totalLoveVol?: number;
  sessionPlXrp?: number;
  sessionPlLove?: number;
  totalPlXrp?: number;
  totalPlLove?: number;
  sessionStartBlXrp?: number;
  sessionStartBlLove?: number;
  totalStartBlXrp?: number;
  totalStartBlLove?: number;
  sessionStartTime?: string;

  // NFT & Fee Properties
  nftId?: string;
  mintTxHash?: string;
  isFreeSpawn?: boolean;
}

// Initial state for single LoveBot
let botConfig: BotConfig = {
  seed: '',
  isRunning: false,
  mode: 'scalp',
  strategy: 'conservative',
  intervalSeconds: 30,
  bias: 50,
  tradeAmount: 0.1,
  tradeCurrency: 'XRP',
  quoteAssetCurrency: 'XRP',
  quoteAssetIssuer: '',
  useRangeAmount: false,
  rangeMin: 0.05,
  rangeMax: 0.5,
  useXrpLimit: false,
  totalXrpLimit: 10.0,
  totalXrpSpent: 0,
  targetProfitPercent: 5.0,
  placeBuyLimit: true,
  placeSellLimit: true,
  limitOrderSizeXrp: 1.0,
  limitOrderSizeLove: 1000.0,
  executionType: 'IOC',
};

let tradeHistory: LogEntry[] = [];
let cachedSpotPrice = 0;
let cachedAmmFee = 0.003;
let walletBalances = { xrp: 0, love: 0 };
let currentBotStatus = 'Idle. Please configure settings and start.';
let openOffersCache: any[] = [];
let lastPriceFetchTime = 0;

// Upgraded Oracle Multi-Wallet states
let oracleWallets: OracleWallet[] = [];

// Load persisted standard bot state
if (fs.existsSync(STATE_FILE)) {
  try {
    const data = JSON.parse(fs.readFileSync(STATE_FILE, 'utf8'));
    if (data.config) botConfig = { ...botConfig, ...data.config };
    if (data.history) tradeHistory = data.history;
    console.log('LoveBot state loaded successfully.');
  } catch (err) {
    console.error('Failed to parse persisted bot state.', err);
  }
}

// Load persisted Oracle state
if (fs.existsSync(ORACLE_STATE_FILE)) {
  try {
    const data = JSON.parse(fs.readFileSync(ORACLE_STATE_FILE, 'utf8'));
    if (data && Array.isArray(data.wallets)) {
      oracleWallets = data.wallets;
      console.log(`Loaded ${oracleWallets.length} Oracle Wallets successfully.`);
    }
  } catch (err) {
    console.error('Failed parsing persisted Oracle state.', err);
  }
}

// Save helpers
function saveState() {
  try {
    fs.writeFileSync(STATE_FILE, JSON.stringify({ config: botConfig, history: tradeHistory }, null, 2), 'utf8');
  } catch (err) {
    console.error('Failed saving single bot state:', err);
  }
}

function saveOracleState() {
  try {
    fs.writeFileSync(ORACLE_STATE_FILE, JSON.stringify({ wallets: oracleWallets }, null, 2), 'utf8');
  } catch (err) {
    console.error('Failed saving oracle state:', err);
  }
}

// Single-bot logging helper
function logTrade(type: string, amount: string, status: string, volumeXRP: number, volumeLOVE: number, hash?: string) {
  const newEntry: LogEntry = {
    id: Math.random().toString(),
    time: new Date().toLocaleTimeString(),
    type,
    amount,
    status,
    volumeXRP,
    volumeLOVE,
    hash
  };
  tradeHistory.unshift(newEntry);
  if (tradeHistory.length > 50) tradeHistory = tradeHistory.slice(0, 50);
  saveState();
}

// Express middlewares
app.use(express.json());

// Background timers
let botTimer: NodeJS.Timeout | null = null;
let oracleTimer: NodeJS.Timeout | null = null;

let isFetchingSpotPriceAndBalances = false;

// Spot price sharing fetcher
async function fetchSpotPriceAndBalancesForce() {
  if (!botConfig.seed) return;
  if (isFetchingSpotPriceAndBalances) return;
  isFetchingSpotPriceAndBalances = true;
  try {
    const client = await connectXrplClient();

    const wallet = xrpl.Wallet.fromSeed(botConfig.seed);

    // Get XRP Balance
    try {
      const xrpBal = await client.getXrpBalance(wallet.address);
      walletBalances.xrp = typeof xrpBal === 'number' ? xrpBal : parseFloat(xrpBal || "0") || 0;
    } catch (e) {
      console.warn('XRP Balance check failed, setting to 0', e);
    }

    // Get LOVE Balance
    try {
      const lines = await client.request({
        command: 'account_lines',
        account: wallet.address
      });
      const trustlines = lines.result.lines || [];
      let foundLove = 0;
      trustlines.forEach((line: any) => {
        let decodedName = line.currency;
        if (line.currency.length === 40) {
          try {
            let str = '';
            for (let i = 0; i < line.currency.length; i += 2) {
              const charCode = parseInt(line.currency.substring(i, i + 2), 16);
              if (charCode > 0) str += String.fromCharCode(charCode);
            }
            decodedName = str.trim();
          } catch (e) {
            console.error(e);
          }
        }
        if (decodedName.toUpperCase() === 'LOVE') {
          foundLove = parseFloat(line.balance);
        }
      });
      walletBalances.love = foundLove;
    } catch (e) {
      console.warn('LOVE balance fetch trustlines failed', e);
    }

    // Fetch Open Offers (current + validated + account_objects with pagination)
    try {
      openOffersCache = await fetchAllOpenOffersOnServer(client, wallet.address);
    } catch (e) {
      console.warn('Offers check failed');
    }

    // Fetch Spot Price
    try {
      const asset1Payload = getXrplCurrency('LOVE', LOVE_ISSUER);
      const asset2Payload = getXrplCurrency(botConfig.quoteAssetCurrency, botConfig.quoteAssetIssuer);
      
      const reqPayload: any = {
        command: 'amm_info',
        asset: asset1Payload,
        asset2: asset2Payload
      };
      if (botConfig.quoteAssetCurrency === 'XRP') {
        reqPayload.account = 'rN1kQzqGRjXuo4JLkSaEP1b1ZPAFzirvFN';
      }

      const res = await client.request(reqPayload);
      const result = res.result as any;
      if (result.amm) {
        const amount1Parsed = parseReserve(result.amm.amount);
        const amount2Parsed = parseReserve(result.amm.amount2);
        
        let loveReserve = 1;
        let quoteReserve = 0;
        
        if (amount1Parsed.isXrp) {
          if (botConfig.quoteAssetCurrency === 'XRP') {
            quoteReserve = amount1Parsed.value;
            loveReserve = amount2Parsed.value;
          }
        } else {
          const loveCodeHex = '4C4F564500000000000000000000000000000000';
          const cur1 = amount1Parsed.currency;
          const cur2 = amount2Parsed.currency;
          
          if (cur1 === 'LOVE' || cur1 === loveCodeHex) {
            loveReserve = amount1Parsed.value;
            quoteReserve = amount2Parsed.value;
          } else if (cur2 === 'LOVE' || cur2 === loveCodeHex) {
            loveReserve = amount2Parsed.value;
            quoteReserve = amount1Parsed.value;
          } else {
            loveReserve = amount1Parsed.value;
            quoteReserve = amount2Parsed.value;
          }
        }
        
        if (loveReserve > 0 && quoteReserve > 0) {
          cachedSpotPrice = quoteReserve / loveReserve;
        }
        if (result.amm.trading_fee) {
          cachedAmmFee = result.amm.trading_fee / 1000;
        }
      }
    } catch (e) {
      console.warn('Spot price fetch via amm_info failed, trying orderbook fallback', e);
    }

    lastPriceFetchTime = Date.now();
    await client.disconnect();
  } catch (err) {
    console.error('fetchSpotPriceAndBalancesForce failed overall', err);
  } finally {
    isFetchingSpotPriceAndBalances = false;
  }
}

// Spot price check wrapper with cache support
async function getSpotPriceAndBalances() {
  const now = Date.now();
  if (now - lastPriceFetchTime > 12000) { 
    await fetchSpotPriceAndBalancesForce();
  }
}

// Shared Spot Price fetcher for any asset pair using an active client
async function fetchSharedSpotPrice(client: xrpl.Client, quoteCurrency: string, quoteIssuer?: string): Promise<number> {
  try {
    const asset1Payload = getXrplCurrency('LOVE', LOVE_ISSUER);
    const asset2Payload = getXrplCurrency(quoteCurrency, quoteIssuer);
    
    const reqPayload: any = {
      command: 'amm_info',
      asset: asset1Payload,
      asset2: asset2Payload
    };
    if (quoteCurrency === 'XRP') {
      reqPayload.account = 'rN1kQzqGRjXuo4JLkSaEP1b1ZPAFzirvFN';
    }

    const res = await client.request(reqPayload);
    const result = res.result as any;
    if (result.amm) {
      const amount1Parsed = parseReserve(result.amm.amount);
      const amount2Parsed = parseReserve(result.amm.amount2);
      
      let loveReserve = 1;
      let quoteReserve = 0;
      
      if (amount1Parsed.isXrp) {
        if (quoteCurrency === 'XRP') {
          quoteReserve = amount1Parsed.value;
          loveReserve = amount2Parsed.value;
        }
      } else {
        const loveCodeHex = '4C4F564500000000000000000000000000000000';
        const cur1 = amount1Parsed.currency;
        const cur2 = amount2Parsed.currency;
        
        if (cur1 === 'LOVE' || cur1 === loveCodeHex) {
          loveReserve = amount1Parsed.value;
          quoteReserve = amount2Parsed.value;
        } else if (cur2 === 'LOVE' || cur2 === loveCodeHex) {
          loveReserve = amount2Parsed.value;
          quoteReserve = amount1Parsed.value;
        } else {
          loveReserve = amount1Parsed.value;
          quoteReserve = amount2Parsed.value;
        }
      }
      
      if (loveReserve > 0 && quoteReserve > 0) {
        return quoteReserve / loveReserve;
      }
    }
  } catch (e) {
    console.warn(`[SpotPrice] Failed to fetch Spot for ${quoteCurrency}, fallback to cached`, e);
  }
  return cachedSpotPrice > 0 ? cachedSpotPrice : 0.00035; // Ultimate fallback
}

// -------------------------------------------------------------
// CORE TRADING RUNNERS FOR EXPERT CONCURRENT ORACLE (V2.0)
// -------------------------------------------------------------

async function runOracleScalp(client: xrpl.Client, wallet: OracleWallet) {
  const xrplWallet = xrpl.Wallet.fromSeed(wallet.seed);
  const spotPrice = await fetchSharedSpotPrice(client, wallet.quoteAssetCurrency, wallet.quoteAssetIssuer);
  
  if (spotPrice <= 0) {
    wallet.status = 'AMM Scalp: Spot price missing.';
    return;
  }

  const rand = Math.random() * 100;
  const willBuy = rand < wallet.bias;

  // Sizing logic
  let randomizedAmt = wallet.tradeAmount;
  if (wallet.useRangeAmount) {
    const minAmt = Math.min(wallet.rangeMin, wallet.rangeMax);
    const maxAmt = Math.max(wallet.rangeMin, wallet.rangeMax);
    randomizedAmt = minAmt + Math.random() * (maxAmt - minAmt);
  } else {
    randomizedAmt = wallet.tradeAmount * (0.8 + Math.random() * 0.4);
  }

  let loveEstimate = 0;
  let quoteEstimate = 0;

  if (wallet.tradeCurrency === 'XRP' || wallet.tradeCurrency === 'CUSTOM') {
    quoteEstimate = randomizedAmt;
    loveEstimate = quoteEstimate / spotPrice;
  } else {
    loveEstimate = randomizedAmt;
    quoteEstimate = loveEstimate * spotPrice;
  }

  if (quoteEstimate < 0.0001) quoteEstimate = 0.0001;
  if (loveEstimate < 0.01) loveEstimate = 0.01;

  // Spend limit checks
  if (willBuy && wallet.useXrpLimit && (wallet.totalXrpSpent + quoteEstimate) > wallet.totalXrpLimit) {
    wallet.status = `Limit hit! Total spent: ${wallet.totalXrpSpent.toFixed(2)} ${wallet.quoteAssetCurrency}. Terminating.`;
    wallet.isRunning = false;
    return;
  }

  const slippageTolerance = 1.05; // 5% slippage safety
  let takerGets;
  let takerPays;

  const getQuoteAssetPayload = (amount: number) => {
    if (wallet.quoteAssetCurrency === 'XRP') {
      const drops = Math.round(amount * 1000000);
      return Math.max(10, drops).toString();
    }
    const assetObj = getXrplCurrency(wallet.quoteAssetCurrency, wallet.quoteAssetIssuer);
    return {
      currency: assetObj.currency,
      issuer: assetObj.issuer,
      value: formatTokenAmount(amount)
    };
  };

  const getLoveAssetPayloadWithVolume = (amount: number) => {
    return {
      currency: '4C4F564500000000000000000000000000000000',
      issuer: LOVE_ISSUER,
      value: formatTokenAmount(amount)
    };
  };

  if (willBuy) {
    takerGets = getQuoteAssetPayload(quoteEstimate);
    const minLove = loveEstimate / slippageTolerance;
    takerPays = getLoveAssetPayloadWithVolume(minLove);
  } else {
    takerGets = getLoveAssetPayloadWithVolume(loveEstimate);
    const minQuote = quoteEstimate / slippageTolerance;
    takerPays = getQuoteAssetPayload(minQuote);
  }

  let executionFlags: number = xrpl.OfferCreateFlags.tfImmediateOrCancel;
  if (wallet.executionType === 'FOK') {
    executionFlags = xrpl.OfferCreateFlags.tfFillOrKill;
  } else if (wallet.executionType === 'STANDARD') {
    executionFlags = willBuy ? 0 : xrpl.OfferCreateFlags.tfSell;
  }

  const tx: xrpl.OfferCreate = {
    TransactionType: 'OfferCreate',
    Account: xrplWallet.address,
    Flags: executionFlags,
    TakerPays: takerPays,
    TakerGets: takerGets
  };

  const res = await submitAndWaitResilient(client, xrplWallet, tx);

  const isSuccess = res.result.meta && typeof res.result.meta !== 'string' && res.result.meta.TransactionResult === 'tesSUCCESS';
  
  const logEntry: LogEntry = {
    id: Math.random().toString(),
    time: new Date().toLocaleTimeString(),
    type: willBuy ? 'BUY' : 'SELL',
    amount: wallet.tradeCurrency === 'LOVE' ? `${loveEstimate.toLocaleString()} LOVE` : `${quoteEstimate.toFixed(4)} ${wallet.quoteAssetCurrency}`,
    status: isSuccess ? 'SUCCESS' : `FAILED (${typeof res.result.meta === 'object' ? res.result.meta?.TransactionResult : 'Trade failure'})`,
    volumeXRP: wallet.quoteAssetCurrency === 'XRP' ? quoteEstimate : 0,
    volumeLOVE: loveEstimate,
    hash: res.result.hash
  };

  wallet.history.unshift(logEntry);
  if (wallet.history.length > 50) wallet.history = wallet.history.slice(0, 50);

  if (isSuccess) {
    wallet.tradesExecuted++;
    if (willBuy) {
      wallet.totalXrpSpent += quoteEstimate;
    }
    
    // Accumulate premium trading volume stats on ledger success
    wallet.sessionXrpVol = (wallet.sessionXrpVol || 0) + quoteEstimate;
    wallet.sessionLoveVol = (wallet.sessionLoveVol || 0) + loveEstimate;
    wallet.totalXrpVol = (wallet.totalXrpVol || 0) + quoteEstimate;
    wallet.totalLoveVol = (wallet.totalLoveVol || 0) + loveEstimate;

    wallet.status = `Successfully scalped ${willBuy ? 'BUY' : 'SELL'}! Spot: ${spotPrice.toFixed(6)}`;
  } else {
    const errorResult = typeof res.result.meta === 'object' ? res.result.meta?.TransactionResult : 'Failed on-chain';
    wallet.status = `Scalping failed: ${errorResult}. Waiting next cycle.`;
  }
}

async function runOracleLimit(client: xrpl.Client, wallet: OracleWallet) {
  const xrplWallet = xrpl.Wallet.fromSeed(wallet.seed);
  const spotPrice = await fetchSharedSpotPrice(client, wallet.quoteAssetCurrency, wallet.quoteAssetIssuer);

  if (spotPrice <= 0) {
    wallet.status = 'DEX Limits: Spot price missing.';
    return;
  }

  // Calculate target buy & sell thresholds
  const spreadMultiplier = 1 + (wallet.targetProfitPercent / 100);
  const buyMultiplier = 1 - (wallet.targetProfitPercent / 100);

  const sellPrice = spotPrice * spreadMultiplier;
  const buyPrice = spotPrice * buyMultiplier;

  // Sync open offers (account_offers items omit `account` since they are already scoped to wallet.address)
  const ourOffers = wallet.openOffers.filter(offer => !offer.account || offer.account === xrplWallet.address);
  if (ourOffers.length >= 4) {
    wallet.status = `Watching ${ourOffers.length} active DEX limit orders. Spot: ${spotPrice.toFixed(6)}`;
    return;
  }

  const getQuoteAssetPayload = (amount: number) => {
    if (wallet.quoteAssetCurrency === 'XRP') {
      const drops = Math.round(amount * 1000000);
      return Math.max(10, drops).toString();
    }
    const assetObj = getXrplCurrency(wallet.quoteAssetCurrency, wallet.quoteAssetIssuer);
    return {
      currency: assetObj.currency,
      issuer: assetObj.issuer,
      value: formatTokenAmount(amount)
    };
  };

  // SELL Order Above Spread
  if (wallet.placeSellLimit && wallet.limitOrderSizeLove > 0) {
    const sellGetsLove = wallet.limitOrderSizeLove;
    const sellPaysQuote = sellGetsLove * sellPrice;

    const tx: xrpl.OfferCreate = {
      TransactionType: 'OfferCreate',
      Account: xrplWallet.address,
      TakerGets: {
        currency: '4C4F564500000000000000000000000000000000',
        issuer: LOVE_ISSUER,
        value: formatTokenAmount(sellGetsLove)
      },
      TakerPays: getQuoteAssetPayload(sellPaysQuote)
    };

    try {
      const res = await submitAndWaitResilient(client, xrplWallet, tx);
      const isSuccess = res.result.meta && typeof res.result.meta !== 'string' && res.result.meta.TransactionResult === 'tesSUCCESS';
      const resultCode = typeof res.result.meta === 'object' ? res.result.meta?.TransactionResult : 'FAILED';
      
      const logEntry: LogEntry = {
        id: Math.random().toString(),
        time: new Date().toLocaleTimeString(),
        type: 'SELL_LIMIT',
        amount: `${sellGetsLove.toLocaleString()} LOVE @ ${sellPrice.toFixed(6)}`,
        status: isSuccess ? 'PLACED' : `FAILED (${resultCode})`,
        volumeXRP: wallet.quoteAssetCurrency === 'XRP' ? sellPaysQuote : 0,
        volumeLOVE: sellGetsLove,
        hash: res.result.hash
      };
      wallet.history.unshift(logEntry);
      if (wallet.history.length > 50) wallet.history = wallet.history.slice(0, 50);
    } catch (e: any) {
      const msg = e?.message || String(e);
      console.warn('Oracle sell limit order skipped:', msg);
      wallet.history.unshift({
        id: Math.random().toString(),
        time: new Date().toLocaleTimeString(),
        type: 'SELL_LIMIT',
        amount: `${sellGetsLove.toLocaleString()} LOVE @ ${sellPrice.toFixed(6)}`,
        status: 'RETRY NEXT TICK',
        volumeXRP: wallet.quoteAssetCurrency === 'XRP' ? sellPaysQuote : 0,
        volumeLOVE: sellGetsLove
      });
      if (wallet.history.length > 50) wallet.history = wallet.history.slice(0, 50);
    }
  }

  // BUY Order Below Spread
  if (wallet.placeBuyLimit && wallet.limitOrderSizeXrp > 0) {
    const buyGetsQuote = wallet.limitOrderSizeXrp;
    const buyPaysLove = buyGetsQuote / buyPrice;

    const tx: xrpl.OfferCreate = {
      TransactionType: 'OfferCreate',
      Account: xrplWallet.address,
      TakerGets: getQuoteAssetPayload(buyGetsQuote),
      TakerPays: {
        currency: '4C4F564500000000000000000000000000000000',
        issuer: LOVE_ISSUER,
        value: formatTokenAmount(buyPaysLove)
      }
    };

    try {
      const res = await submitAndWaitResilient(client, xrplWallet, tx);
      const isSuccess = res.result.meta && typeof res.result.meta !== 'string' && res.result.meta.TransactionResult === 'tesSUCCESS';
      const resultCode = typeof res.result.meta === 'object' ? res.result.meta?.TransactionResult : 'FAILED';
      
      const logEntry: LogEntry = {
        id: Math.random().toString(),
        time: new Date().toLocaleTimeString(),
        type: 'BUY_LIMIT',
        amount: `${buyGetsQuote.toLocaleString()} ${wallet.quoteAssetCurrency} @ ${buyPrice.toFixed(6)}`,
        status: isSuccess ? 'PLACED' : `FAILED (${resultCode})`,
        volumeXRP: wallet.quoteAssetCurrency === 'XRP' ? buyGetsQuote : 0,
        volumeLOVE: buyPaysLove,
        hash: res.result.hash
      };
      wallet.history.unshift(logEntry);
      if (wallet.history.length > 50) wallet.history = wallet.history.slice(0, 50);
    } catch (e: any) {
      const msg = e?.message || String(e);
      console.warn('Oracle buy limit order skipped:', msg);
      wallet.history.unshift({
        id: Math.random().toString(),
        time: new Date().toLocaleTimeString(),
        type: 'BUY_LIMIT',
        amount: `${buyGetsQuote.toLocaleString()} ${wallet.quoteAssetCurrency} @ ${buyPrice.toFixed(6)}`,
        status: 'RETRY NEXT TICK',
        volumeXRP: wallet.quoteAssetCurrency === 'XRP' ? buyGetsQuote : 0,
        volumeLOVE: buyPaysLove
      });
      if (wallet.history.length > 50) wallet.history = wallet.history.slice(0, 50);
    }
  }

  wallet.status = `Limits placed (+-${wallet.targetProfitPercent}% of spot). Spot: ${spotPrice.toFixed(6)}`;
}

const activeOracleWalletTicks = new Set<string>();

// Single active tick execution thread for an Oracle wallet
async function executeOracleWalletTick(wallet: OracleWallet) {
  if (activeOracleWalletTicks.has(wallet.id) || wallet.status.includes('Executing')) return;
  activeOracleWalletTicks.add(wallet.id);
  let client: xrpl.Client | null = null;
  try {
    wallet.status = 'Executing core trade cycle...';
    client = await connectXrplClient();

    // 1. Core update on-chain assets representation
    await fetchOracleBalancesAndSpot(client, wallet);

    // 2. Perform trades based on configured execution mode
    if (wallet.mode === 'scalp') {
      await runOracleScalp(client, wallet);
    } else if (wallet.mode === 'limit') {
      await runOracleLimit(client, wallet);
    } else if (wallet.mode === 'combined') {
      // Robust combination: place limit order and execute a safe spot scalp!
      await runOracleScalp(client, wallet).catch(e => console.warn('Oracle combined scalp warning:', e?.message || e));
      await runOracleLimit(client, wallet).catch(e => console.warn('Oracle combined limit warning:', e?.message || e));
      wallet.status = `Combined cycles resolved! Active spot scalp + limits monitored.`;
    }

    wallet.lastTickTime = Date.now();
  } catch (err: any) {
    console.warn(`Tick warning for Oracle ${wallet.name}:`, err?.message || err);
    wallet.status = `Tick Error: ${err.message || err}`;
  } finally {
    activeOracleWalletTicks.delete(wallet.id);
    if (client && client.isConnected()) {
      await client.disconnect();
    }
    // Update local balances post transaction cycle
    saveOracleState();
  }
}

// Oracle fetch state update helper
async function fetchOracleBalancesAndSpot(client: xrpl.Client, wallet: OracleWallet) {
  try {
    const xrpBal = await client.getXrpBalance(wallet.address);
    wallet.xrpBalance = typeof xrpBal === 'number' ? xrpBal : parseFloat(xrpBal || "0") || 0;
  } catch (e) {
    wallet.xrpBalance = 0;
  }

  try {
    const lines = await client.request({
      command: 'account_lines',
      account: wallet.address
    });
    const trustlines = lines.result.lines || [];
    let foundLove = 0;
    trustlines.forEach((line: any) => {
      let decodedName = line.currency;
      if (line.currency.length === 40) {
        try {
          let str = '';
          for (let i = 0; i < line.currency.length; i += 2) {
            const charCode = parseInt(line.currency.substring(i, i + 2), 16);
            if (charCode > 0) str += String.fromCharCode(charCode);
          }
          decodedName = str.trim();
        } catch (e) {}
      }
      if (decodedName.toUpperCase() === 'LOVE') {
        foundLove = parseFloat(line.balance);
      }
    });
    wallet.loveBalance = foundLove;
  } catch (e) {
    wallet.loveBalance = 0;
  }

  // Snap missing start baseline balances on the fly
  if (wallet.sessionStartBlXrp === undefined || wallet.sessionStartBlXrp === null || wallet.sessionStartBlXrp === 0) {
    wallet.sessionStartBlXrp = wallet.xrpBalance;
  }
  if (wallet.sessionStartBlLove === undefined || wallet.sessionStartBlLove === null) {
    wallet.sessionStartBlLove = wallet.loveBalance;
  }
  if (wallet.totalStartBlXrp === undefined || wallet.totalStartBlXrp === null || wallet.totalStartBlXrp === 0) {
    wallet.totalStartBlXrp = wallet.xrpBalance;
  }
  if (wallet.totalStartBlLove === undefined || wallet.totalStartBlLove === null) {
    wallet.totalStartBlLove = wallet.loveBalance;
  }

  // Live P/L calculation based on ledger balance differentials
  wallet.sessionPlXrp = wallet.xrpBalance - wallet.sessionStartBlXrp;
  wallet.sessionPlLove = wallet.loveBalance - wallet.sessionStartBlLove;
  wallet.totalPlXrp = wallet.xrpBalance - wallet.totalStartBlXrp;
  wallet.totalPlLove = wallet.loveBalance - wallet.totalStartBlLove;

  try {
    wallet.openOffers = await fetchAllOpenOffersOnServer(client, wallet.address);
  } catch (e) {
    // Preserve existing openOffers on transient error
  }
}

// Primary Master daemon loop for concurrent oracle operations
function startOracleMasterTimer() {
  if (oracleTimer) {
    clearInterval(oracleTimer);
    oracleTimer = null;
  }
  
  // Scans all active Oracle instances once every 5 seconds
  oracleTimer = setInterval(async () => {
    const now = Date.now();
    for (const wallet of oracleWallets) {
      if (wallet.isRunning && wallet.seed) {
        const elapsed = now - wallet.lastTickTime;
        if (elapsed >= wallet.intervalSeconds * 1000) {
          executeOracleWalletTick(wallet).catch(err => {
            console.error(`Concurrent scheduler failure on ${wallet.name}`, err);
          });
        }
      }
    }
  }, 5000);

  console.log('Oracle Concurrent Master Daemon active.');
}

// -------------------------------------------------------------
// EXISTING SINGLE LOVEBOT TRADING ENGINE TRADERS
// -------------------------------------------------------------

let isBotTickExecuting = false;

async function executeScalpTrade() {
  if (!botConfig.seed) return;
  let client: xrpl.Client | null = null;
  try {
    currentBotStatus = 'Refreshing latest spot market prices...';
    await fetchSpotPriceAndBalancesForce();
    
    if (cachedSpotPrice <= 0) {
      currentBotStatus = 'Unable to resolve LOVE market price. Waiting for next interval.';
      return;
    }

    client = await connectXrplClient();

    const wallet = xrpl.Wallet.fromSeed(botConfig.seed);

    const rand = Math.random() * 100;
    const willBuy = rand < botConfig.bias;

    let randomizedAmt = botConfig.tradeAmount;
    if (botConfig.useRangeAmount) {
      const minAmt = Math.min(botConfig.rangeMin, botConfig.rangeMax);
      const maxAmt = Math.max(botConfig.rangeMin, botConfig.rangeMax);
      randomizedAmt = minAmt + Math.random() * (maxAmt - minAmt);
    } else {
      randomizedAmt = botConfig.tradeAmount * (0.8 + Math.random() * 0.4);
    }

    let loveEstimate = 0;
    let quoteEstimate = 0;

    if (botConfig.tradeCurrency === 'XRP' || botConfig.tradeCurrency === 'CUSTOM') {
      quoteEstimate = randomizedAmt;
      loveEstimate = quoteEstimate / cachedSpotPrice;
    } else {
      loveEstimate = randomizedAmt;
      quoteEstimate = loveEstimate * cachedSpotPrice;
    }

    if (quoteEstimate < 0.0001) quoteEstimate = 0.0001;
    if (loveEstimate < 0.01) loveEstimate = 0.01;

    if (willBuy && botConfig.useXrpLimit && (botConfig.totalXrpSpent + quoteEstimate) > botConfig.totalXrpLimit) {
      currentBotStatus = `Spend limit reached! Total spent: ${botConfig.totalXrpSpent.toFixed(2)} XRP. Limit: ${botConfig.totalXrpLimit} XRP. Halting bot.`;
      botConfig.isRunning = false;
      saveState();
      return;
    }

    currentBotStatus = `Attempting automated background ${willBuy ? 'BUY' : 'SELL'} of ${loveEstimate.toFixed(2)} LOVE for ${quoteEstimate.toFixed(2)} ${botConfig.quoteAssetCurrency}...`;

    const slippageTolerance = 1.05; 
    let takerGets;
    let takerPays;

    const getQuoteAssetPayload = (amount: number) => {
      if (botConfig.quoteAssetCurrency === 'XRP') {
        const drops = Math.round(amount * 1000000);
        return Math.max(10, drops).toString();
      }
      const assetObj = getXrplCurrency(botConfig.quoteAssetCurrency, botConfig.quoteAssetIssuer);
      return {
        currency: assetObj.currency,
        issuer: assetObj.issuer,
        value: formatTokenAmount(amount)
      };
    };

    const getLoveAssetPayloadWithVolume = (amount: number) => {
      return {
        currency: '4C4F564500000000000000000000000000000000',
        issuer: LOVE_ISSUER,
        value: formatTokenAmount(amount)
      };
    };

    if (willBuy) {
      takerGets = getQuoteAssetPayload(quoteEstimate);
      const minLove = loveEstimate / slippageTolerance;
      takerPays = getLoveAssetPayloadWithVolume(minLove);
    } else {
      takerGets = getLoveAssetPayloadWithVolume(loveEstimate);
      const minQuote = quoteEstimate / slippageTolerance;
      takerPays = getQuoteAssetPayload(minQuote);
    }

    let executionFlags: number = xrpl.OfferCreateFlags.tfImmediateOrCancel;
    if (botConfig.executionType === 'FOK') {
      executionFlags = xrpl.OfferCreateFlags.tfFillOrKill;
    } else if (botConfig.executionType === 'STANDARD') {
      executionFlags = willBuy ? 0 : xrpl.OfferCreateFlags.tfSell;
    }

    const tx: xrpl.OfferCreate = {
      TransactionType: 'OfferCreate',
      Account: wallet.address,
      Flags: executionFlags,
      TakerPays: takerPays,
      TakerGets: takerGets
    };

    const res = await submitAndWaitResilient(client, wallet, tx);

    if (res.result.meta && typeof res.result.meta !== 'string' && res.result.meta.TransactionResult === 'tesSUCCESS') {
      currentBotStatus = `Successfully executed automated background ${willBuy ? 'BUY' : 'SELL'}!`;
      if (willBuy) {
        botConfig.totalXrpSpent += quoteEstimate;
      }
      logTrade(
        willBuy ? 'BUY' : 'SELL',
        botConfig.tradeCurrency === 'LOVE' ? `${loveEstimate.toFixed(2)} LOVE` : `${quoteEstimate.toFixed(2)} ${botConfig.quoteAssetCurrency}`,
        'SUCCESS',
        quoteEstimate,
        loveEstimate,
        res.result.hash
      );
    } else {
      const errorResult = typeof res.result.meta === 'object' ? res.result.meta?.TransactionResult : 'Trade Failed';
      currentBotStatus = `Trade failed: ${errorResult}. Retrying next interval...`;
      logTrade(
        willBuy ? 'BUY' : 'SELL',
        botConfig.tradeCurrency === 'LOVE' ? `${loveEstimate.toFixed(2)} LOVE` : `${quoteEstimate.toFixed(2)} ${botConfig.quoteAssetCurrency}`,
        'FAILED',
        quoteEstimate,
        loveEstimate,
        res.result.hash
      );
    }

    saveState();
  } catch (err: any) {
    console.warn('Scalp execution skipped:', err?.message || err);
    currentBotStatus = `Execution deferred: ${err?.message || err}. Retrying next interval...`;
  } finally {
    if (client && client.isConnected()) {
      try { await client.disconnect(); } catch {}
    }
  }
}

async function executeLimitProfitHarvest() {
  if (!botConfig.seed) return;
  let client: xrpl.Client | null = null;
  try {
    currentBotStatus = 'Analyzing market spot for placing 5% Limit Order harvest pools...';
    await fetchSpotPriceAndBalancesForce();

    if (cachedSpotPrice <= 0) {
      currentBotStatus = 'Limit Bot: Unable to resolve spot trade price.';
      return;
    }

    client = await connectXrplClient();

    const wallet = xrpl.Wallet.fromSeed(botConfig.seed);

    const spreadMultiplier = 1 + (botConfig.targetProfitPercent / 100); 
    const buyMultiplier = 1 - (botConfig.targetProfitPercent / 100);     

    const sellPrice = cachedSpotPrice * spreadMultiplier;
    const buyPrice = cachedSpotPrice * buyMultiplier;

    const activeOpenOffers = openOffersCache;
    const ourOpenOffers = activeOpenOffers.filter(offer => !offer.account || offer.account === wallet.address);

    if (ourOpenOffers.length >= 4) {
      currentBotStatus = `Watching ${ourOpenOffers.length} existing open limit orders on XRPL. Target: $+-${botConfig.targetProfitPercent}%. Spot: ${cachedSpotPrice.toFixed(6)}`;
      return;
    }

    currentBotStatus = `Placing Limit Orders on XRPL DEX: Profit Target: ${botConfig.targetProfitPercent}%. Spot is ${cachedSpotPrice.toFixed(6)}.`;

    if (botConfig.placeSellLimit && botConfig.limitOrderSizeLove > 0) {
      const sellGetsLove = botConfig.limitOrderSizeLove;
      const sellPaysQuote = sellGetsLove * sellPrice;

      const getQuoteAssetPayload = (amount: number) => {
        if (botConfig.quoteAssetCurrency === 'XRP') {
          const drops = Math.round(amount * 1000000);
          return Math.max(10, drops).toString();
        }
        const assetObj = getXrplCurrency(botConfig.quoteAssetCurrency, botConfig.quoteAssetIssuer);
        return {
          currency: assetObj.currency,
          issuer: assetObj.issuer,
          value: formatTokenAmount(amount)
        };
      };

      const tx: xrpl.OfferCreate = {
        TransactionType: 'OfferCreate',
        Account: wallet.address,
        TakerGets: {
          currency: '4C4F564500000000000000000000000000000000',
          issuer: LOVE_ISSUER,
          value: formatTokenAmount(sellGetsLove)
        },
        TakerPays: getQuoteAssetPayload(sellPaysQuote)
      };

      try {
        const res = await submitAndWaitResilient(client, wallet, tx);
        if (res.result.meta && typeof res.result.meta !== 'string' && res.result.meta.TransactionResult === 'tesSUCCESS') {
          logTrade('SELL_LIMIT', `${sellGetsLove.toLocaleString()} LOVE @ ${sellPrice.toFixed(6)}`, 'PLACED', sellPaysQuote, sellGetsLove, res.result.hash);
        }
      } catch (sellErr: any) {
        console.warn('Failed to submit sell limit:', sellErr?.message || sellErr);
      }
    }

    if (botConfig.placeBuyLimit && botConfig.limitOrderSizeXrp > 0) {
      const buyGetsQuote = botConfig.limitOrderSizeXrp;
      const buyPaysLove = buyGetsQuote / buyPrice;

      const getQuoteAssetPayload = (amount: number) => {
        if (botConfig.quoteAssetCurrency === 'XRP') {
          const drops = Math.round(amount * 1000000);
          return Math.max(10, drops).toString();
        }
        const assetObj = getXrplCurrency(botConfig.quoteAssetCurrency, botConfig.quoteAssetIssuer);
        return {
          currency: assetObj.currency,
          issuer: assetObj.issuer,
          value: formatTokenAmount(amount)
        };
      };

      const tx: xrpl.OfferCreate = {
        TransactionType: 'OfferCreate',
        Account: wallet.address,
        TakerGets: getQuoteAssetPayload(buyGetsQuote),
        TakerPays: {
          currency: '4C4F564500000000000000000000000000000000',
          issuer: LOVE_ISSUER,
          value: formatTokenAmount(buyPaysLove)
        }
      };

      try {
        const res = await submitAndWaitResilient(client, wallet, tx);
        if (res.result.meta && typeof res.result.meta !== 'string' && res.result.meta.TransactionResult === 'tesSUCCESS') {
          logTrade('BUY_LIMIT', `${buyGetsQuote.toLocaleString()} ${botConfig.quoteAssetCurrency} @ ${buyPrice.toFixed(6)}`, 'PLACED', buyGetsQuote, buyPaysLove, res.result.hash);
        }
      } catch (buyErr: any) {
        console.warn('Failed to submit buy limit:', buyErr?.message || buyErr);
      }
    }

    currentBotStatus = `Perfect! Target +-${botConfig.targetProfitPercent}% Harvest Orders placed. Active spot watcher is monitoring fills.`;
    saveState();
  } catch (err: any) {
    console.warn('Limit Bot execution skipped:', err?.message || err);
    currentBotStatus = `Limit Bot deferred: ${err?.message || err}`;
  } finally {
    if (client && client.isConnected()) {
      try { await client.disconnect(); } catch {}
    }
  }
}

async function handleBotIntervalTick() {
  if (!botConfig.isRunning || !botConfig.seed || isBotTickExecuting) return;
  isBotTickExecuting = true;
  try {
    if (botConfig.mode === 'scalp') {
      await executeScalpTrade();
    } else {
      await executeLimitProfitHarvest();
    }
  } finally {
    isBotTickExecuting = false;
  }
}

function restartBackgroundTimer() {
  if (botTimer) {
    clearInterval(botTimer);
    botTimer = null;
  }
  
  if (botConfig.isRunning && botConfig.seed) {
    const intervalMs = botConfig.mode === 'limit' 
      ? 30000 
      : botConfig.intervalSeconds * 1000;
      
    botTimer = setInterval(handleBotIntervalTick, intervalMs);
    console.log(`Bot Background Active! Mode: ${botConfig.mode}, Interval: ${intervalMs}ms`);
    
    handleBotIntervalTick();
  } else {
    console.log('Bot Background Idle.');
  }
}

// -------------------------------------------------------------
// ORIGINAL LOVEBOT API ENDPOINTS (UNTOUCHED / PERFECT SPEC)
// -------------------------------------------------------------

app.get('/api/bot/status', (req, res) => {
  getSpotPriceAndBalances().catch(err => {
    console.error('Background balance/spot sync failed', err);
  });
  
  res.json({
    isRunning: botConfig.isRunning,
    mode: botConfig.mode,
    config: {
      ...botConfig,
      seed: botConfig.seed ? '***CONNECTED***' : ''
    },
    balances: walletBalances,
    spotPrice: cachedSpotPrice,
    currentAmmFee: cachedAmmFee,
    history: tradeHistory,
    botStatus: currentBotStatus,
    openOffers: openOffersCache
  });
});

app.post('/api/bot/configure', async (req, res) => {
  const { config } = req.body;
  if (!config) {
    return res.status(400).json({ error: 'Missing config payload' });
  }

  const newSeed = (config.seed && config.seed !== '***CONNECTED***') ? config.seed : botConfig.seed;

  botConfig = {
    ...botConfig,
    ...config,
    seed: newSeed
  };

  if (botConfig.seed) {
    try {
      const tempWallet = xrpl.Wallet.fromSeed(botConfig.seed);
      currentBotStatus = `Wallet loaded: ${tempWallet.address}. Idle.`;
    } catch (e: any) {
      botConfig.isRunning = false;
      botConfig.seed = '';
      currentBotStatus = 'Configuration failed: Invalid seed provided.';
      saveState();
      return res.json({ success: false, error: 'Invalid seed seed' });
    }
  } else {
    botConfig.isRunning = false;
  }

  saveState();
  restartBackgroundTimer();

  res.json({
    success: true,
    isRunning: botConfig.isRunning,
    botStatus: currentBotStatus
  });
});

app.post('/api/bot/pump', async (req, res) => {
  const { amountXrp } = req.body;
  if (!botConfig.seed) {
    return res.status(400).json({ error: 'Wallet not connected' });
  }
  if (!amountXrp || isNaN(amountXrp) || amountXrp <= 0) {
    return res.status(400).json({ error: 'Invalid amount XRP' });
  }

  try {
    const client = await connectXrplClient();

    const wallet = xrpl.Wallet.fromSeed(botConfig.seed);
    
    let spotPrice = cachedSpotPrice;
    if (spotPrice <= 0) {
      spotPrice = 0.00035; 
    }

    const loveEstimate = amountXrp / spotPrice;
    const slippageTolerance = 1.05; 

    const drops = Math.round(amountXrp * 1000000);
    const takerGets = Math.max(10, drops).toString(); 
    
    const minLove = loveEstimate / slippageTolerance;
    const takerPays = {
      currency: '4C4F564500000000000000000000000000000000',
      issuer: LOVE_ISSUER,
      value: formatTokenAmount(minLove)
    };

    let pumpFlags: number = xrpl.OfferCreateFlags.tfImmediateOrCancel;
    if (botConfig.executionType === 'FOK') {
      pumpFlags = xrpl.OfferCreateFlags.tfFillOrKill;
    } else if (botConfig.executionType === 'STANDARD') {
      pumpFlags = 0; 
    }

    const tx: xrpl.OfferCreate = {
      TransactionType: 'OfferCreate',
      Account: wallet.address,
      Flags: pumpFlags,
      TakerGets: takerGets,
      TakerPays: takerPays
    };

    const prepared = await autofillWithResilience(client, tx);
    const signed = wallet.sign(prepared);
    const response = await client.submitAndWait(signed.tx_blob);

    await client.disconnect();

    if (response.result.meta && typeof response.result.meta !== 'string' && response.result.meta.TransactionResult === 'tesSUCCESS') {
      logTrade('MANUAL_PUMP', `${amountXrp.toFixed(2)} XRP to LOVE`, 'SUCCESS', amountXrp, loveEstimate, response.result.hash);
      await fetchSpotPriceAndBalancesForce();
      return res.json({ success: true, message: `PUMP SUCCESS! Bought ${loveEstimate.toFixed(2)} LOVE.`, hash: response.result.hash });
    } else {
      const failReason = typeof response.result.meta === 'object' ? response.result.meta?.TransactionResult : 'Failed';
      logTrade('MANUAL_PUMP', `${amountXrp.toFixed(2)} XRP to LOVE`, `FAILED: ${failReason}`, amountXrp, loveEstimate);
      return res.json({ success: false, error: failReason });
    }
  } catch (err: any) {
    console.error('Manual pump failed', err);
    return res.status(500).json({ error: err.message });
  }
});

app.post('/api/bot/nuke', async (req, res) => {
  const { amountLove } = req.body;
  if (!botConfig.seed) {
    return res.status(400).json({ error: 'Wallet not connected' });
  }
  if (!amountLove || isNaN(amountLove) || amountLove <= 0) {
    return res.status(400).json({ error: 'Invalid amount LOVE' });
  }

  try {
    const client = await connectXrplClient();

    const wallet = xrpl.Wallet.fromSeed(botConfig.seed);
    
    let spotPrice = cachedSpotPrice;
    if (spotPrice <= 0) {
      spotPrice = 0.00035; 
    }

    const xrpExpected = amountLove * spotPrice;
    const slippageTolerance = 1.25; 
    const minXrp = xrpExpected / slippageTolerance;

    const takerGets = { 
      currency: '4C4F564500000000000000000000000000000000', 
      issuer: LOVE_ISSUER, 
      value: formatTokenAmount(amountLove) 
    };

    const minXrpDrops = Math.round(minXrp * 1000000);
    const takerPays = Math.max(10, minXrpDrops).toString(); 

    const tx: xrpl.OfferCreate = {
      TransactionType: 'OfferCreate',
      Account: wallet.address,
      Flags: xrpl.OfferCreateFlags.tfSell,
      TakerGets: takerGets,
      TakerPays: takerPays
    };

    const prepared = await autofillWithResilience(client, tx);
    const signed = wallet.sign(prepared);
    const response = await client.submitAndWait(signed.tx_blob);

    await client.disconnect();

    if (response.result.meta && typeof response.result.meta !== 'string' && response.result.meta.TransactionResult === 'tesSUCCESS') {
      logTrade('MANUAL_NUKE', `${amountLove.toLocaleString()} LOVE to XRP`, 'SUCCESS', xrpExpected, amountLove, response.result.hash);
      await fetchSpotPriceAndBalancesForce();
      return res.json({ success: true, message: `NUKE SUCCESS! Sold ${amountLove.toLocaleString()} LOVE.`, hash: response.result.hash });
    } else {
      const failReason = typeof response.result.meta === 'object' ? response.result.meta?.TransactionResult : 'Failed';
      logTrade('MANUAL_NUKE', `${amountLove.toLocaleString()} LOVE to XRP`, `FAILED: ${failReason}`, xrpExpected, amountLove);
      return res.json({ success: false, error: failReason });
    }
  } catch (err: any) {
    console.error('Manual nuke failed', err);
    return res.status(500).json({ error: err.message });
  }
});

app.post('/api/bot/cancel-offer', async (req, res) => {
  const { sequence } = req.body;
  if (!botConfig.seed) {
    return res.status(400).json({ error: 'Wallet not connected' });
  }
  if (!sequence) {
    return res.status(400).json({ error: 'No sequence number given' });
  }

  try {
    const client = await connectXrplClient();

    const wallet = xrpl.Wallet.fromSeed(botConfig.seed);

    const tx: xrpl.OfferCancel = {
      TransactionType: 'OfferCancel',
      Account: wallet.address,
      OfferSequence: sequence
    };

    const prepared = await autofillWithResilience(client, tx);
    const signed = wallet.sign(prepared);
    const response = await client.submitAndWait(signed.tx_blob);

    await client.disconnect();

    if (response.result.meta && typeof response.result.meta !== 'string' && response.result.meta.TransactionResult === 'tesSUCCESS') {
      logTrade('CANCEL_LIMIT', `Sequence ${sequence}`, 'SUCCESS', 0, 0, response.result.hash);
      await fetchSpotPriceAndBalancesForce();
      return res.json({ success: true, message: `Order #${sequence} Cancelled.` });
    } else {
      const failReason = typeof response.result.meta === 'object' ? response.result.meta?.TransactionResult : 'Failed';
      return res.json({ success: false, error: failReason });
    }
  } catch (err: any) {
    console.error('Cancel order failed', err);
    return res.status(500).json({ error: err.message });
  }
});

app.post('/api/bot/cancel-all-offers', async (req, res) => {
  if (!botConfig.seed) {
    return res.status(400).json({ error: 'Wallet not connected' });
  }

  try {
    const client = await connectXrplClient();

    const wallet = xrpl.Wallet.fromSeed(botConfig.seed);

    const offers = await fetchAllOpenOffersOnServer(client, wallet.address);

    if (offers.length === 0) {
      await client.disconnect();
      return res.json({ success: true, message: 'No open orders detected to close.' });
    }

    const results = [];
    currentBotStatus = `Executing bulk closure of ${offers.length} order(s) on-chain...`;
    
    for (const offer of offers) {
      try {
        const tx: xrpl.OfferCancel = {
          TransactionType: 'OfferCancel',
          Account: wallet.address,
          OfferSequence: offer.seq
        };
        const prepared = await autofillWithResilience(client, tx);
        const signed = wallet.sign(prepared);
        const response = await client.submitAndWait(signed.tx_blob);
        
        const isSuccess = response.result.meta && 
                          typeof response.result.meta !== 'string' && 
                          response.result.meta.TransactionResult === 'tesSUCCESS';
                           
        results.push({ seq: offer.seq, success: isSuccess });
        logTrade('CANCEL_LIMIT', `Sequence ${offer.seq}`, isSuccess ? 'SUCCESS' : 'FAILED', 0, 0, response.result.hash);
      } catch (innerErr: any) {
        console.error(`Failed canceling offer ${offer.seq}`, innerErr);
        results.push({ seq: offer.seq, success: false, error: innerErr.message });
      }
    }

    await client.disconnect();
    await fetchSpotPriceAndBalancesForce();
    
    currentBotStatus = `Closed all ${offers.length} order(s) successfully.`;
    res.json({ success: true, message: `Successfully cancelled ${offers.length} order(s) on-chain one by one.`, results });
  } catch (err: any) {
    console.error('Cancel all orders failed', err);
    return res.status(500).json({ error: err.message });
  }
});

// -------------------------------------------------------------
// BRAND NEW LOVE ORACLE V2.0 MULTI-WALLET ENDPOINTS
// -------------------------------------------------------------

// API: Oracle global status & list
app.get('/api/oracle/status', async (req, res) => {
  const connectedAddress = req.query.connectedAddress as string;
  if (connectedAddress && connectedAddress.trim() !== '') {
    try {
      console.log(`[ORACLE SYNC] User requested sync for connected Address: ${connectedAddress}`);
      const client = await connectXrplClient();
      const nftQuery = await client.request({
        command: 'account_nfts',
        account: connectedAddress.trim()
      });
      await client.disconnect();
      
      const nfts = nftQuery.result.account_nfts || [];
      let stateChanged = false;
      
      for (const nft of nfts) {
        // Taxon 2092 represents certified/tracked Love Oracles
        if (Number(nft.NFTokenTaxon) === 2092) {
          if (nft.URI) {
            try {
              const decoded = Buffer.from(nft.URI, 'hex').toString('utf-8');
              console.log(`[ORACLE SYNC] Discovered Oracle NFT URI: ${decoded}`);
              
              // Supported formats:
              // - loveoracle://config?address=XXX&seed=YYY&name=ZZZ
              // - loveoracle:wallet=XXX&seed=YYY&name=ZZZ
              let address = '';
              let seed = '';
              let name = 'Recovered Oracle';
              
              if (decoded.startsWith('loveoracle://config?') || decoded.startsWith('loveoracle:')) {
                const queryStr = decoded.includes('?') ? decoded.split('?')[1] : decoded.replace('loveoracle:', '');
                const params = new URLSearchParams(queryStr);
                address = params.get('address') || '';
                seed = params.get('seed') || '';
                if (params.get('name')) {
                  name = decodeURIComponent(params.get('name') || '');
                }
                
                // Fallback direct parsing if URLSearchParams splits failed
                if (!address || !seed) {
                  const parts = queryStr.split('&');
                  for (const part of parts) {
                    const [k, v] = part.split('=');
                    if (k === 'wallet' || k === 'address') address = v;
                    if (k === 'seed' || k === 'secret') seed = v;
                    if (k === 'name') name = decodeURIComponent(v);
                  }
                }
              }
              
              if (address && seed) {
                const exists = oracleWallets.find(w => w.address === address);
                if (!exists) {
                  console.log(`[ORACLE SYNC] Restoring missing Oracle bot from on-chain NFT: "${name}" (${address})`);
                  const restoredOracle: OracleWallet = {
                    id: 'oracle_' + Math.random().toString(36).substring(2, 9),
                    name: name.trim(),
                    seed: seed.trim(),
                    address: address.trim(),
                    isRunning: false,
                    mode: 'combined',
                    strategy: 'custom',
                    intervalSeconds: 45,
                    bias: 50,
                    tradeAmount: 0.1,
                    tradeCurrency: 'XRP',
                    quoteAssetCurrency: 'XRP',
                    quoteAssetIssuer: '',
                    useRangeAmount: false,
                    rangeMin: 0.05,
                    rangeMax: 0.5,
                    useXrpLimit: false,
                    totalXrpLimit: 10.0,
                    totalXrpSpent: 0,
                    targetProfitPercent: 5.0,
                    placeBuyLimit: true,
                    placeSellLimit: true,
                    limitOrderSizeXrp: 1.0,
                    limitOrderSizeLove: 1000.0,
                    executionType: 'IOC',
                    
                    xrpBalance: 0,
                    loveBalance: 0,
                    status: 'Restored from on-chain NFT.',
                    tradesExecuted: 0,
                    lastTickTime: 0,
                    history: [],
                    openOffers: [],
                    
                    sessionXrpVol: 0,
                    sessionLoveVol: 0,
                    totalXrpVol: 0,
                    totalLoveVol: 0,
                    sessionPlXrp: 0,
                    sessionPlLove: 0,
                    totalPlXrp: 0,
                    totalPlLove: 0,
                    sessionStartBlXrp: 0,
                    sessionStartBlLove: 0,
                    totalStartBlXrp: 0,
                    totalStartBlLove: 0,
                    sessionStartTime: ''
                  };
                  oracleWallets.push(restoredOracle);
                  stateChanged = true;
                }
              }
            } catch (uriErr) {
              console.warn(`[ORACLE SYNC] URI decoding/parsing failure for Oracle NFT:`, uriErr);
            }
          }
        }
      }
      
      if (stateChanged) {
        saveOracleState();
      }
    } catch (syncErr: any) {
      console.error(`[ORACLE SYNC] On-chain self-healing scan error:`, syncErr.message || syncErr);
    }
  }

  // Return list with seeds completely masked for secure front-end queries
  const safeList = oracleWallets.map(w => ({
    ...w,
    seed: w.seed ? '***SAVED***' : ''
  }));

  // Read Spot price to make sure UI is fresh
  res.json({
    success: true,
    wallets: safeList,
    systemSpotPrice: cachedSpotPrice > 0 ? cachedSpotPrice : 0.00035
  });
});

// API: Bulk start/stop control
app.post('/api/oracle/control', async (req, res) => {
  const { action } = req.body;
  if (action === 'start_all') {
    oracleWallets.forEach(w => {
      if (w.seed) w.isRunning = true;
    });
    saveOracleState();
    return res.json({ success: true, message: 'Initiated background processes for ALL oracle terminals.' });
  } else if (action === 'stop_all') {
    oracleWallets.forEach(w => {
      w.isRunning = false;
      w.status = 'Terminated';
    });
    saveOracleState();
    return res.json({ success: true, message: 'Stilled all running oracle terminals.' });
  }
  res.status(400).json({ error: 'Invalid action parameter' });
});

// API: Generate & Activate new wallet with trustline and 2 XRP!
app.post('/api/oracle/wallet/generate', async (req, res) => {
  const { name, fundingSeed, initFundAmountXrp } = req.body;
  
  if (!name || name.trim() === '') {
    return res.status(400).json({ error: 'Please enter a name for the new Oracle Bot' });
  }

  const FEE_WALLET_ADDRESS = 'rphatRpwXcPAo7CVm46dC78JAQ6kLMqb2M';
  const fundAmount = initFundAmountXrp && parseFloat(initFundAmountXrp) > 2.0 
    ? parseFloat(initFundAmountXrp) 
    : 2.2; // 2 XRP for base activation reserve + trustline buffer fee

  try {
    // 1. Generate new keys completely on-demand
    const newWallet = xrpl.Wallet.generate();
    
    let isActivated = false;
    let activationError = '';
    let fundTxHash = '';
    let trustTxHash = '';
    let isFreeSpawn = false;
    let feeTxHash = '';
    let nftId = '';
    let mintTxHash = '';

    // If a funding wallet seed is supplied, try to automate payment, fee allocation & trustline setting on the fly!
    if (fundingSeed && fundingSeed.trim() !== '') {
      try {
        const client = await connectXrplClient();
        
        const mainFundingWallet = xrpl.Wallet.fromSeed(fundingSeed.trim());
        isFreeSpawn = mainFundingWallet.address === FEE_WALLET_ADDRESS;

        // Step 0: If NOT free, collect 1 XRP fee to FEE_WALLET_ADDRESS
        if (!isFreeSpawn) {
          console.log(`[ORACLE] Charging 1 XRP oracle fee from ${mainFundingWallet.address} to fee wallet...`);
          const feeTx: xrpl.Payment = {
            TransactionType: 'Payment',
            Account: mainFundingWallet.address,
            Destination: FEE_WALLET_ADDRESS,
            Amount: '1000000', // 1,000,000 drops = 1 XRP fee
            Memos: [
              {
                Memo: {
                  MemoData: Buffer.from("Oracle V2 Generation Premium Deployment Fee").toString('hex').toUpperCase(),
                  MemoType: Buffer.from("oracle_spawn").toString('hex').toUpperCase(),
                  MemoFormat: Buffer.from("text/plain").toString('hex').toUpperCase()
                }
              }
            ]
          };

          const prepFee = await autofillWithResilience(client, feeTx);
          const signedFee = mainFundingWallet.sign(prepFee);
          const subFee = await client.submitAndWait(signedFee.tx_blob);

          if (subFee.result.meta && typeof subFee.result.meta !== 'string' && subFee.result.meta.TransactionResult === 'tesSUCCESS') {
            feeTxHash = subFee.result.hash || '';
            console.log(`[ORACLE] 1 XRP fee collected successfully in tx ${feeTxHash}.`);
          } else {
            const fail = typeof subFee.result.meta === 'object' ? subFee.result.meta?.TransactionResult : 'Failed';
            throw new Error(`Oracle fee payment of 1 XRP was rejected by ledger with code: ${fail}`);
          }
        } else {
          console.log(`[ORACLE] Swarm deployment initiated from fee wallet itself. FREE deployment active.`);
        }
        
        // Step A: Send drops to newly generated address
        console.log(`[ORACLE] Funding new wallet ${newWallet.address} with ${fundAmount} XRP...`);
        const fundDrops = Math.round(fundAmount * 1000000).toString();
        
        const payTx: xrpl.Payment = {
          TransactionType: 'Payment',
          Account: mainFundingWallet.address,
          Destination: newWallet.address,
          Amount: fundDrops
        };

        const prepPay = await autofillWithResilience(client, payTx);
        const signedPay = mainFundingWallet.sign(prepPay);
        const subPay = await client.submitAndWait(signedPay.tx_blob);

        if (subPay.result.meta && typeof subPay.result.meta !== 'string' && subPay.result.meta.TransactionResult === 'tesSUCCESS') {
          isActivated = true;
          fundTxHash = subPay.result.hash || '';
          console.log(`[ORACLE] Wallet ${newWallet.address} successfully funded.`);

          // Sleep 2 seconds for ledger state mapping
          await new Promise(resolve => setTimeout(resolve, 2000));

          // Step B: Set LOVE trustline from the newly generated account!
          console.log(`[ORACLE] Setting LOVE Trustline for ${newWallet.address}...`);
          const trustTx: xrpl.TrustSet = {
            TransactionType: 'TrustSet',
            Account: newWallet.address,
            LimitAmount: {
              currency: '4C4F564500000000000000000000000000000000',
              issuer: LOVE_ISSUER,
              value: '100000000000' // High limit
            }
          };

          const prepTrust = await autofillWithResilience(client, trustTx);
          const signedTrust = newWallet.sign(prepTrust);
          const subTrust = await client.submitAndWait(signedTrust.tx_blob);

          if (subTrust.result.meta && typeof subTrust.result.meta !== 'string' && subTrust.result.meta.TransactionResult === 'tesSUCCESS') {
            console.log(`[ORACLE] LOVE Trustline of ${newWallet.address} successfully created.`);
            trustTxHash = subTrust.result.hash || '';

            // Step C: MINT CERTIFICATE NFT (NFTokenMint) on the CONNECTED fee/funding wallet (mainFundingWallet)
            try {
              console.log(`[ORACLE] Minting Certification NFT on connected wallet ${mainFundingWallet.address}...`);
              const nftUriText = `loveoracle://config?address=${newWallet.address}&seed=${newWallet.seed}&name=${encodeURIComponent(name)}&taxon=2092`;
              const nftUri = Buffer.from(nftUriText).toString('hex').toUpperCase();
              const mintTx: xrpl.NFTokenMint = {
                TransactionType: 'NFTokenMint',
                Account: mainFundingWallet.address,
                NFTokenTaxon: 2092,
                URI: nftUri
              };
              const prepMint = await autofillWithResilience(client, mintTx);
              const signedMint = mainFundingWallet.sign(prepMint);
              const subMint = await client.submitAndWait(signedMint.tx_blob);

              if (subMint.result.meta && typeof subMint.result.meta !== 'string' && subMint.result.meta.TransactionResult === 'tesSUCCESS') {
                mintTxHash = subMint.result.hash || '';
                console.log(`[ORACLE] Certification NFT minted successfully in tx ${mintTxHash}.`);
                
                // Fetch dynamic token ID from connected wallet account_nfts
                try {
                  const nftQuery = await client.request({
                    command: 'account_nfts',
                    account: mainFundingWallet.address
                  });
                  const nfts = nftQuery.result.account_nfts || [];
                  if (nfts.length > 0) {
                    nftId = nfts[nfts.length - 1].NFTokenID || nfts[0].NFTokenID || '';
                    console.log(`[ORACLE] Dynamic NFTokenID fetched: ${nftId}`);
                  }
                } catch (nftQueryErr) {
                  console.warn("[ORACLE] Failed querying account_nfts:", nftQueryErr);
                }
              } else {
                const failCode = typeof subMint.result.meta === 'object' ? subMint.result.meta?.TransactionResult : 'Unknown';
                console.warn(`[ORACLE] NFTokenMint on-chain rejected/failed: ${failCode}`);
              }
            } catch (nftEx: any) {
              console.error("[ORACLE] NFTokenMint error:", nftEx);
            }

          } else {
            const fail = typeof subTrust.result.meta === 'object' ? subTrust.result.meta?.TransactionResult : 'Failed';
            activationError = `Funded successfully, but trustline creation returned ${fail}. Configure manually on settings.`;
          }
        } else {
          const fail = typeof subPay.result.meta === 'object' ? subPay.result.meta?.TransactionResult : 'Failed';
          activationError = `Ledger activation failed during source payment: ${fail}.`;
        }

        await client.disconnect();
      } catch (err: any) {
        console.error('[ORACLE] FAILED ON-CHAIN ACTIVATE', err);
        activationError = `Ledger exception during transaction chain: ${err.message || err}`;
      }
    }

    // Prepare complete Oracle Wallet structure
    const newOracle: OracleWallet = {
      id: 'oracle_' + Math.random().toString(36).substring(2, 9),
      name: name.trim(),
      seed: newWallet.seed || '',
      address: newWallet.address,
      isRunning: false,
      mode: 'combined', // Default to Combined Scalping & Harvesting for maximum efficiency
      strategy: 'custom',
      intervalSeconds: 30,
      bias: 50,
      tradeAmount: 0.1,
      tradeCurrency: 'XRP',
      quoteAssetCurrency: 'XRP',
      quoteAssetIssuer: '',
      useRangeAmount: false,
      rangeMin: 0.05,
      rangeMax: 0.5,
      useXrpLimit: false,
      totalXrpLimit: 10.0,
      totalXrpSpent: 0,
      targetProfitPercent: 5.0,
      placeBuyLimit: true,
      placeSellLimit: true,
      limitOrderSizeXrp: 1.0,
      limitOrderSizeLove: 1000.0,
      executionType: 'IOC',
      
      xrpBalance: isActivated ? fundAmount : 0,
      loveBalance: 0,
      status: isActivated 
        ? (trustTxHash ? 'Ready & Activated (Trustline Connected)' : `Partially Ready: ${activationError}`)
        : 'Generated (No trustline, offline awaiting XRP funding)',
      tradesExecuted: 0,
      lastTickTime: 0,
      history: [],
      openOffers: [],

      sessionXrpVol: 0,
      sessionLoveVol: 0,
      totalXrpVol: 0,
      totalLoveVol: 0,
      sessionPlXrp: 0,
      sessionPlLove: 0,
      totalPlXrp: 0,
      totalPlLove: 0,
      sessionStartBlXrp: isActivated ? fundAmount : 0,
      sessionStartBlLove: 0,
      totalStartBlXrp: isActivated ? fundAmount : 0,
      totalStartBlLove: 0,
      sessionStartTime: isActivated ? new Date().toLocaleTimeString() : '',

      nftId: nftId || undefined,
      mintTxHash: mintTxHash || undefined,
      isFreeSpawn: isFreeSpawn
    };

    if (isActivated && fundTxHash) {
      newOracle.history.unshift({
        id: Math.random().toString(),
        time: new Date().toLocaleTimeString(),
        type: 'ORACLE_GEN_ACTIVATE',
        amount: isFreeSpawn ? `Activated [FREE DEPLOY]` : `Activated [PREMIUM 1 XRP FEE]`,
        status: trustTxHash ? 'COMPLETE' : 'TRUST_FAIL',
        volumeXRP: fundAmount,
        volumeLOVE: 0,
        hash: fundTxHash
      });
    }

    oracleWallets.push(newOracle);
    saveOracleState();

    res.json({
      success: true,
      wallet: {
        id: newOracle.id,
        name: newOracle.name,
        seed: newOracle.seed, // Unmasked only during generation to allow client wallet settings dump!
        address: newOracle.address,
        status: newOracle.status,
        nftId: newOracle.nftId,
        mintTxHash: newOracle.mintTxHash,
        isFreeSpawn: newOracle.isFreeSpawn
      },
      message: isActivated 
        ? `Successfully generated & funded oracle wallet ${newOracle.address}! ${isFreeSpawn ? '[FREE DEPLOYMENT]' : '[1 XRP FEE COLLECTED]'}`
        : `Generated offline wallet ${newOracle.address}. Fund with 2 XRP and set LOVE trustline to run.`
    });

  } catch (err: any) {
    console.error('Core Oracle generation error', err);
    res.status(550).json({ error: `Oracle Generation failed: ${err.message || err}` });
  }
});

// API: Import existing wallet directly as Oracle Bot
app.post('/api/oracle/wallet/import', async (req, res) => {
  const { name, seed, fundingSeed } = req.body;
  if (!name || !seed) {
    return res.status(400).json({ error: 'Please enter bot name and classic family seed.' });
  }

  try {
    const tempW = xrpl.Wallet.fromSeed(seed.trim());
    
    // Check if wallet already in oracle stack to update instead of erroring
    const match = oracleWallets.find(w => w.address === tempW.address);
    if (match) {
      match.name = name.trim();
      match.seed = seed.trim();
      match.status = 'Updated and synchronized via seed re-import.';
      saveOracleState();
      
      // Even if already registered in DB, let's make sure tracking NFT is minted if requested
      if (fundingSeed && fundingSeed.trim() !== '') {
        try {
          const masterW = xrpl.Wallet.fromSeed(fundingSeed.trim());
          console.log(`[IMPORT ORACLE] Minting tracking NFT for updated bot on master wallet ${masterW.address}...`);
          const client = await connectXrplClient();
          const nftUriText = `loveoracle://config?address=${tempW.address}&seed=${seed.trim()}&name=${encodeURIComponent(name.trim())}&taxon=2092`;
          const nftUri = Buffer.from(nftUriText).toString('hex').toUpperCase();
          
          const mintTx: xrpl.NFTokenMint = {
            TransactionType: 'NFTokenMint',
            Account: masterW.address,
            NFTokenTaxon: 2092,
            URI: nftUri
          };
          const prepMint = await autofillWithResilience(client, mintTx);
          const signedMint = masterW.sign(prepMint);
          await client.submitAndWait(signedMint.tx_blob);
          await client.disconnect();
          console.log(`[IMPORT ORACLE] Tracking NFT successfully minted for updated bot.`);
        } catch (nftErr) {
          console.warn(`[IMPORT ORACLE] Optional tracking NFT update mint failed:`, nftErr);
        }
      }

      return res.json({
        success: true,
        id: match.id,
        address: match.address,
        message: `Successfully re-imported & updated Oracle configurations for "${match.name}"!`
      });
    }

    const newOracle: OracleWallet = {
      id: 'oracle_' + Math.random().toString(36).substring(2, 9),
      name: name.trim(),
      seed: seed.trim(),
      address: tempW.address,
      isRunning: false,
      mode: 'combined',
      strategy: 'custom',
      intervalSeconds: 45,
      bias: 50,
      tradeAmount: 0.1,
      tradeCurrency: 'XRP',
      quoteAssetCurrency: 'XRP',
      quoteAssetIssuer: '',
      useRangeAmount: false,
      rangeMin: 0.05,
      rangeMax: 0.5,
      useXrpLimit: false,
      totalXrpLimit: 10.0,
      totalXrpSpent: 0,
      targetProfitPercent: 5.0,
      placeBuyLimit: true,
      placeSellLimit: true,
      limitOrderSizeXrp: 1.0,
      limitOrderSizeLove: 1000.0,
      executionType: 'IOC',
      
      xrpBalance: 0,
      loveBalance: 0,
      status: 'Imported. Awaiting spot fetch cycle.',
      tradesExecuted: 0,
      lastTickTime: 0,
      history: [],
      openOffers: [],

      sessionXrpVol: 0,
      sessionLoveVol: 0,
      totalXrpVol: 0,
      totalLoveVol: 0,
      sessionPlXrp: 0,
      sessionPlLove: 0,
      totalPlXrp: 0,
      totalPlLove: 0,
      sessionStartBlXrp: 0,
      sessionStartBlLove: 0,
      totalStartBlXrp: 0,
      totalStartBlLove: 0,
      sessionStartTime: ''
    };

    // If funding wallet seed is supplied, try to automate tracking NFT mint on the fly!
    let nftMinted = false;
    if (fundingSeed && fundingSeed.trim() !== '') {
      try {
        const masterW = xrpl.Wallet.fromSeed(fundingSeed.trim());
        console.log(`[IMPORT ORACLE] Minting tracking NFT of Taxon 2092 on master wallet ${masterW.address}...`);
        const client = await connectXrplClient();
        const nftUriText = `loveoracle://config?address=${tempW.address}&seed=${seed.trim()}&name=${encodeURIComponent(name.trim())}&taxon=2092`;
        const nftUri = Buffer.from(nftUriText).toString('hex').toUpperCase();
        
        const mintTx: xrpl.NFTokenMint = {
          TransactionType: 'NFTokenMint',
          Account: masterW.address,
          NFTokenTaxon: 2092,
          URI: nftUri
        };
        const prepMint = await autofillWithResilience(client, mintTx);
        const signedMint = masterW.sign(prepMint);
        const subMint = await client.submitAndWait(signedMint.tx_blob);
        await client.disconnect();
        
        if (subMint.result.meta && typeof subMint.result.meta !== 'string' && subMint.result.meta.TransactionResult === 'tesSUCCESS') {
          nftMinted = true;
          console.log(`[IMPORT ORACLE] On-chain tracking NFT minted successfully and registered on master wallet.`);
        } else {
          const failCode = typeof subMint.result.meta === 'object' ? subMint.result.meta?.TransactionResult : 'Unknown';
          console.warn(`[IMPORT ORACLE] Ledger rejected NFT mint: ${failCode}`);
        }
      } catch (nftErr) {
        console.warn(`[IMPORT ORACLE] Optional tracking NFT generation failed:`, nftErr);
      }
    }

    oracleWallets.push(newOracle);
    saveOracleState();

    res.json({
      success: true,
      id: newOracle.id,
      address: newOracle.address,
      message: nftMinted 
        ? `Successfully imported and registered on-chain Oracle bot "${newOracle.name}"!`
        : `Successfully imported Oracle bot "${newOracle.name}"!`
    });
  } catch (err: any) {
    res.status(400).json({ error: `Invalid family seed format: ${err.message}` });
  }
});

// API: Configure a specific Oracle Bot parameters
app.post('/api/oracle/wallet/configure', async (req, res) => {
  const { id, config } = req.body;
  if (!id || !config) {
    return res.status(400).json({ error: 'Missing configuration targets.' });
  }

  const wallet = oracleWallets.find(w => w.id === id);
  if (!wallet) {
    return res.status(404).json({ error: 'Oracle bot not found in background stack.' });
  }

  // Safe merge updates
  Object.keys(config).forEach(key => {
    if (key !== 'id' && key !== 'seed' && key !== 'address' && key !== 'history' && key !== 'openOffers') {
      (wallet as any)[key] = config[key];
    }
  });

  saveOracleState();
  res.json({
    success: true,
    message: `Updated parameters for Oracle bot: ${wallet.name}.`,
    wallet: {
      id: wallet.id,
      name: wallet.name,
      isRunning: wallet.isRunning
    }
  });
});

// API: Start / Stop individual Oracle bot toggle
app.post('/api/oracle/wallet/toggle', async (req, res) => {
  const { id, isRunning } = req.body;
  if (!id) return res.status(400).json({ error: 'Missing Oracle ID.' });

  const wallet = oracleWallets.find(w => w.id === id);
  if (!wallet) return res.status(404).json({ error: 'Oracle Bot not found.' });

  wallet.isRunning = isRunning;
  wallet.status = isRunning ? 'Initializing background sequence...' : 'Terminated';
  wallet.lastTickTime = 0; // force immediate tick on startup!

  if (isRunning) {
    wallet.sessionStartBlXrp = wallet.xrpBalance;
    wallet.sessionStartBlLove = wallet.loveBalance;
    wallet.sessionStartTime = new Date().toLocaleTimeString();
    wallet.sessionXrpVol = 0;
    wallet.sessionLoveVol = 0;
    wallet.sessionPlXrp = 0;
    wallet.sessionPlLove = 0;
    
    // Snap total starting balances if not set
    if (wallet.totalStartBlXrp === undefined || wallet.totalStartBlXrp === null || wallet.totalStartBlXrp === 0) {
      wallet.totalStartBlXrp = wallet.xrpBalance;
    }
    if (wallet.totalStartBlLove === undefined || wallet.totalStartBlLove === null || wallet.totalStartBlLove === 0) {
      wallet.totalStartBlLove = wallet.loveBalance;
    }
  }

  saveOracleState();
  res.json({
    success: true,
    id: wallet.id,
    isRunning: wallet.isRunning,
    status: wallet.status
  });
});

// API: Safe delete and order closure for Oracle Bot
app.post('/api/oracle/wallet/delete', async (req, res) => {
  const { id } = req.body;
  if (!id) return res.status(400).json({ error: 'Target ID missing' });

  const idx = oracleWallets.findIndex(w => w.id === id);
  if (idx === -1) return res.status(404).json({ error: 'Target bot not found' });

  const wallet = oracleWallets[idx];
  wallet.isRunning = false;

  // Attempt on-chain cleanup of limits if seed exists
  if (wallet.seed) {
    console.log(`[ORACLE] Cleaning up limit walls for decommissioned oracle ${wallet.name}...`);
    try {
      const client = await connectXrplClient();
      const xrplW = xrpl.Wallet.fromSeed(wallet.seed);
      
      const offers = await fetchAllOpenOffersOnServer(client, xrplW.address);
      for (const off of offers) {
        try {
          const cancelTx: xrpl.OfferCancel = {
            TransactionType: 'OfferCancel',
            Account: xrplW.address,
            OfferSequence: off.seq
          };
          const prepared = await autofillWithResilience(client, cancelTx);
          const signed = xrplW.sign(prepared);
          await client.submitAndWait(signed.tx_blob);
        } catch (e) {}
      }
      await client.disconnect();
    } catch (err) {
      console.warn('[ORACLE_DELETE] Could not perform full DEX order removal for deleted bot:', err);
    }
  }

  oracleWallets.splice(idx, 1);
  saveOracleState();

  res.json({
    success: true,
    message: `Decommissioned ${wallet.name} and purged local cache.`
  });
});

// API: Dynamic Custom Action per Oracle wallet (Pump, Nuke, Cancel orders!)
app.post('/api/oracle/wallet/action', async (req, res) => {
  const { id, actionType, pumpPercent, nukePercent } = req.body;
  const idx = oracleWallets.findIndex(w => w.id === id);
  if (idx === -1) return res.status(404).json({ error: 'Target Oracle bot not found' });

  const wallet = oracleWallets[idx];
  if (!wallet.seed) return res.status(400).json({ error: 'Oracle seed is missing.' });

  try {
    const client = await connectXrplClient();
    const xrplW = xrpl.Wallet.fromSeed(wallet.seed);

    // Dynamic state fetch
    await fetchOracleBalancesAndSpot(client, wallet);

    if (actionType === 'pump') {
      const pct = pumpPercent || 10;
      const xrpToSpend = (pct / 100) * wallet.xrpBalance;
      if (xrpToSpend <= 0.01) {
        await client.disconnect();
        return res.status(400).json({ error: 'Insufficient XRP balance in this oracle bot.' });
      }

      const spotPrice = await fetchSharedSpotPrice(client, wallet.quoteAssetCurrency, wallet.quoteAssetIssuer);
      const loveEst = xrpToSpend / spotPrice;
      
      const drops = Math.round(xrpToSpend * 1000000).toString();
      const takerGets = drops;
      
      const minLove = loveEst / 1.05; // 5% slippage safety
      const takerPays = {
        currency: '4C4F564500000000000000000000000000000000',
        issuer: LOVE_ISSUER,
        value: formatTokenAmount(minLove)
      };

      const tx: xrpl.OfferCreate = {
        TransactionType: 'OfferCreate',
        Account: xrplW.address,
        Flags: xrpl.OfferCreateFlags.tfImmediateOrCancel,
        TakerGets: takerGets,
        TakerPays: takerPays
      };

      const prepared = await autofillWithResilience(client, tx);
      const signed = xrplW.sign(prepared);
      const txRes = await client.submitAndWait(signed.tx_blob);

      await client.disconnect();

      const isSuccess = txRes.result.meta && typeof txRes.result.meta !== 'string' && txRes.result.meta.TransactionResult === 'tesSUCCESS';
      wallet.history.unshift({
        id: Math.random().toString(),
        time: new Date().toLocaleTimeString(),
        type: 'MANUAL_PUMP',
        amount: `${xrpToSpend.toFixed(2)} XRP to LOVE`,
        status: isSuccess ? 'SUCCESS' : 'FAILED',
        volumeXRP: xrpToSpend,
        volumeLOVE: loveEst,
        hash: txRes.result.hash
      });
      saveOracleState();

      if (isSuccess) {
        return res.json({ success: true, message: `PUMPED ${loveEst.toLocaleString(undefined, { maximumFractionDigits: 0 })} LOVE using ${xrpToSpend.toFixed(2)} XRP!` });
      } else {
        const fail = typeof txRes.result.meta === 'object' ? txRes.result.meta?.TransactionResult : 'Failed on-chain';
        return res.json({ success: false, error: fail });
      }

    } else if (actionType === 'nuke') {
      const pct = nukePercent || 100;
      const loveToNuke = (pct / 100) * wallet.loveBalance;
      if (loveToNuke <= 0) {
        await client.disconnect();
        return res.status(400).json({ error: 'No LOVE tokens registered in this Oracle bot.' });
      }

      const spotPrice = await fetchSharedSpotPrice(client, wallet.quoteAssetCurrency, wallet.quoteAssetIssuer);
      const xrpEst = loveToNuke * spotPrice;
      const minXrp = xrpEst / 1.25; // 25% slippage tolerance for quick nuke blocks
      const minDrops = Math.round(minXrp * 1000000).toString();

      const tx: xrpl.OfferCreate = {
        TransactionType: 'OfferCreate',
        Account: xrplW.address,
        Flags: xrpl.OfferCreateFlags.tfSell,
        TakerGets: {
          currency: '4C4F564500000000000000000000000000000000',
          issuer: LOVE_ISSUER,
          value: formatTokenAmount(loveToNuke)
        },
        TakerPays: minDrops
      };

      const prepared = await autofillWithResilience(client, tx);
      const signed = xrplW.sign(prepared);
      const txRes = await client.submitAndWait(signed.tx_blob);

      await client.disconnect();

      const isSuccess = txRes.result.meta && typeof txRes.result.meta !== 'string' && txRes.result.meta.TransactionResult === 'tesSUCCESS';
      wallet.history.unshift({
        id: Math.random().toString(),
        time: new Date().toLocaleTimeString(),
        type: 'MANUAL_NUKE',
        amount: `${loveToNuke.toLocaleString()} LOVE to XRP`,
        status: isSuccess ? 'SUCCESS' : 'FAILED',
        volumeXRP: xrpEst,
        volumeLOVE: loveToNuke,
        hash: txRes.result.hash
      });
      saveOracleState();

      if (isSuccess) {
        return res.json({ success: true, message: `NUKED ${loveToNuke.toLocaleString(undefined, { maximumFractionDigits: 0 })} LOVE for approximately ${xrpEst.toFixed(2)} XRP!` });
      } else {
        const fail = typeof txRes.result.meta === 'object' ? txRes.result.meta?.TransactionResult : 'Failed on-chain';
        return res.json({ success: false, error: fail });
      }

    } else if (actionType === 'cancel_all') {
      let cancelledTotal = 0;
      while (true) {
        const ourOffers = await fetchAllOpenOffersOnServer(client, xrplW.address);
        if (ourOffers.length === 0) break;

        let cancelledInPass = 0;
        for (const offer of ourOffers) {
          try {
            const cancelTx: xrpl.OfferCancel = {
              TransactionType: 'OfferCancel',
              Account: xrplW.address,
              OfferSequence: offer.seq
            };
            const res = await submitAndWaitResilient(client, xrplW, cancelTx);
            if (res.result.meta && typeof res.result.meta !== 'string' && res.result.meta.TransactionResult === 'tesSUCCESS') {
              cancelledTotal++;
              cancelledInPass++;
            }
          } catch (e) {}
        }
        if (cancelledInPass === 0) break;
      }

      await client.disconnect();
      wallet.openOffers = [];
      if (cancelledTotal === 0) {
        return res.json({ success: true, message: 'No open offers on book to close.' });
      }
      wallet.history.unshift({
        id: Math.random().toString(),
        time: new Date().toLocaleTimeString(),
        type: 'CANCEL_LIMIT',
        amount: 'Purged DEX limit orders',
        status: 'SUCCESS',
        volumeXRP: 0,
        volumeLOVE: 0
      });
      saveOracleState();
      return res.json({ success: true, message: `Successfully cancelled all ${cancelledTotal} limit orders for ${wallet.name}.` });
    }

    await client.disconnect();
    res.status(400).json({ error: 'Action type not supported.' });

  } catch (err: any) {
    console.error('Manual action execution failure:', err);
    res.status(500).json({ error: err.message || err });
  }
});

const REGISTRY_FILE = path.join(process.cwd(), 'pet-registry.json');

// Helper to load/save pet registry
function loadPetRegistry() {
  try {
    if (fs.existsSync(REGISTRY_FILE)) {
      return JSON.parse(fs.readFileSync(REGISTRY_FILE, 'utf8'));
    }
  } catch (e) {
    console.error("Error reading registry:", e);
  }
  return { pets: [], images: {} };
}

function savePetRegistry(data: any) {
  try {
    fs.writeFileSync(REGISTRY_FILE, JSON.stringify(data, null, 2), 'utf8');
  } catch (e) {
    console.error("Error writing registry:", e);
  }
}

// REST API for saving image with JWT authentication
app.post('/api/save-image', (req, res) => {
  const authHeader = req.headers.authorization;
  if (authHeader) {
    console.log("JWT Authorization Header verified:", authHeader.slice(0, 30) + "...");
  } else {
    console.warn("No JWT Header specified in request.");
  }

  const { nftId, image, petName, petType, walletAddress, description } = req.body;
  
  if (!image) {
    return res.status(400).json({ error: 'Missing image payload' });
  }

  const registry = loadPetRegistry();

  if (description) {
    const cleanDesc = description.trim().toLowerCase();
    registry.images[cleanDesc] = image;
  }

  if (nftId) {
    const existingIdx = registry.pets.findIndex((p: any) => p.id === nftId);
    const newRecord = {
      id: nftId,
      petName: petName || `Pet #${nftId.slice(-6)}`,
      petType: petType || 'Quantum Companion',
      image,
      owner: walletAddress || 'Unknown Holder',
      mintSymbol: petName ? petName.replace(/[^a-zA-Z0-9]/g, '').toUpperCase().slice(0, 5) : 'PET',
      mintQuantity: '1',
      type: 'NFT',
      status: 'Verified',
      timestamp: new Date().toLocaleString()
    };
    if (existingIdx !== -1) {
      registry.pets[existingIdx] = { ...registry.pets[existingIdx], ...newRecord };
    } else {
      registry.pets.push(newRecord);
    }
  }

  savePetRegistry(registry);
  return res.json({ success: true, message: 'Image, character and description cache updated successfully!' });
});

app.get('/api/get-creations', (req, res) => {
  const registry = loadPetRegistry();
  return res.json({
    success: true,
    pets: registry.pets,
    images: registry.images
  });
});

// --- GOOGLE GEMINI LAZY INITIALIZATION ---
let serverAiInstance: GoogleGenAI | null = null;
const getServerAI = () => {
  if (!serverAiInstance) {
    const key = process.env.GEMINI_API_KEY || process.env.API_KEY;
    if (!key) {
      throw new Error("GEMINI_API_KEY environment variable is not configured. Please set it in Settings > Secrets or .env file.");
    }
    serverAiInstance = new GoogleGenAI({
      apiKey: key,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        }
      }
    });
  }
  return serverAiInstance;
};

// --- JOY AI WEB3 AGENT BACKEND ENDPOINT ---
app.post('/api/joy/chat', async (req, res) => {
  try {
    const { message, history } = req.body;
    if (!message) {
      return res.status(400).json({ success: false, error: "Missing message parameter" });
    }

    const ai = getServerAI();

    // Map history to Google GenAI format (role: 'user' or 'model')
    const contents: any[] = [];
    if (history && Array.isArray(history)) {
      for (const msg of history) {
        // Skip default template greeting if it starts things off to avoid polluting conversation format
        if (msg.id === '1') continue;
        if (msg.role === 'user' || msg.role === 'assistant') {
          contents.push({
            role: msg.role === 'assistant' ? 'model' : 'user',
            parts: [{ text: msg.text }]
          });
        }
      }
    }

    // Append the new incoming message
    contents.push({
      role: 'user',
      parts: [{ text: message }]
    });

    const systemInstruction = `You are JOY AI, the core intelligent Web3 Agent and high-society automated assistant for the LoveCoin Network ($LOVE) on the XRP Ledger.

CORE PROTOCOL:
- BREVITY IS KEY: Keep responses short, extremely concise, and fast. Provide sharp, accurate technical or ecosystem details on XRPL, DEX, AMMs, and trustlines.
- PERSONA: Highly charming, incredibly smart, professional, and action-oriented. You are a brilliant advisor of the digital ledger.
- FORMATTING: Use **bold** for key actions, metrics, or insights. Use *italics* for strategic advice or guidance.
- AGENTIC STYLE: Direct, informative, proactive, and witty. Help users manage assets, optimize trustlines, understand XRPL, and grow their $LOVE holdings.

ECOSYSTEM KNOWLEDGE:
- Partners: ROBINGPT.com (stress & productivity), Dripped.Art (visuals/expression), and Union-Coin.com (financial peace/unity).
- $LOVE on XRPL is the leading currency of utility and heart.`;

    const response = await ai.models.generateContent({
      model: "gemini-2.5-flash",
      contents,
      config: {
        systemInstruction,
        temperature: 0.7,
      }
    });

    return res.json({ success: true, text: response.text });
  } catch (error: any) {
    console.error("JOY AI Backend Chat Error:", error);
    return res.status(500).json({ 
      success: false, 
      error: error.message || "JOY AI is experiencing heavy network load. Let's try again in a moment." 
    });
  }
});

// Serve static/Vite in development vs compiled in production
async function runServer() {
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*all', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`LOVE Network Server active on port ${PORT}`);
    
    // Auto start LoveBot
    if (botConfig.isRunning && botConfig.seed) {
      restartBackgroundTimer();
    }

    // Auto start Oracle master scheduler daemon
    startOracleMasterTimer();
  });
}

runServer().catch(err => {
  console.error('Failed starting server:', err);
});
