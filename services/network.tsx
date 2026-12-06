import { paramsToR } from './lumaAddr';
import { CHAIN, persistChain } from './chain';
import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';

/**
 * Network layer: lets the whole app switch between the XRP Ledger and the LUMA Network.
 * - Live ledger stats are read over a plain WebSocket (server_info + ledger stream), so they
 *   work for LUMA too (LUMA addresses are not XRPL "r" addresses, so xrpl.js is not used here).
 * - Everything shown is live: when a node is unreachable the UI says so. There is no mock data.
 */

export type NetworkId = 'XRPL' | 'LUMA';

export interface NetworkTokenInfo {
  symbol: string;
  name: string;
  supply?: string;
  issuer?: string;
  note?: string;
}

export interface NetworkConfig {
  id: NetworkId;
  name: string;
  short: string;
  native: string;
  tagline: string;
  wss: string[];
  explorer: string;
  explorerLabel: string;
  walletUrl: string;
  walletLabel: string;
  addressPrefix: string;
  loveIssuer: string;
  theme: { gradient: string; color: string; accent: string; glow: string; border: string; surface: string };
}

export const LUMA_DEFAULT_WSS = 'wss://luma-node.aixalpha.workers.dev';
const LUMA_FALLBACKS = ['wss://node.starsky-luma.org', 'wss://node.lumanetwork.org'];
const LUMA_WSS_KEY = 'luma_wss_override_v1';

export const NETWORKS: Record<NetworkId, NetworkConfig> = {
  XRPL: {
    id: 'XRPL',
    name: 'XRP Ledger',
    short: 'XRPL',
    native: 'XRP',
    tagline: 'The original home of $LOVE',
    wss: ['wss://xrplcluster.com', 'wss://s2.ripple.com', 'wss://xrpl.ws'],
    explorer: 'https://xrpscan.com',
    explorerLabel: 'XRPSCAN',
    walletUrl: 'https://www.xaman.app',
    walletLabel: 'Xaman',
    addressPrefix: 'r',
    loveIssuer: 'rDpdyF9LtYpwRdHZs8sghaPscE8rH9sgfs',
    theme: {
      gradient: 'linear-gradient(135deg, #ff4d4d 0%, #b30000 100%)',
      color: '#ff4d4d',
      accent: '#ff9a62',
      glow: 'rgba(239, 68, 68, 0.4)',
      border: 'rgba(239, 68, 68, 0.2)',
      surface: '#1a0505',
    },
  },
  LUMA: {
    id: 'LUMA',
    name: 'LUMA Network',
    short: 'LUMA',
    native: 'LUMA',
    tagline: 'A product by BONSAI',
    wss: [LUMA_DEFAULT_WSS, ...LUMA_FALLBACKS],
    explorer: 'https://lumanetwork.org',
    explorerLabel: 'LUMA SCAN',
    walletUrl: 'https://starsky-luma.org',
    walletLabel: 'Starsky',
    addressPrefix: 'L',
    loveIssuer: 'LKLK7zjVEZ4KJw2in6ceeyKrzggS8Pmnvo',
    theme: {
      gradient: 'linear-gradient(135deg, #a855f7 0%, #f97316 100%)',
      color: '#b36bff',
      accent: '#ff9a3c',
      glow: 'rgba(168, 85, 247, 0.45)',
      border: 'rgba(168, 85, 247, 0.24)',
      surface: '#0d0618',
    },
  },
};

/** Tokens minted on LUMA Mainnet (supply and issuers as published by the LUMA genesis wallet). */
export const LUMA_TOKENS: NetworkTokenInfo[] = [
  { symbol: 'LOVE', name: 'LoveCoin', supply: '1,000,000,000', issuer: 'LKLK7zjVEZ4KJw2in6ceeyKrzggS8Pmnvo' },
  { symbol: 'AIX', name: 'AIX', supply: '100,000,000', issuer: 'L2DGSboPXo3M1NKzDgWeQtj26QHNwLwWHY' },
  { symbol: 'UNION', name: 'UnionCoin', supply: '50,000,000,000', issuer: 'L2YGdChvLRq8mses2dTB7e89dJXAmobS3t' },
  { symbol: 'BONSAI', name: 'BONSAI', supply: '1,000,000,000', issuer: 'L5Lqh7CmbRBwuFxApdj8Xpv3Stzg37UTao' },
  { symbol: 'USD', name: 'LUMA USD', note: 'One USD token, pegged at $1.00 and backed by burned LUMA' },
];

export const LUMA_GENESIS_WALLET = 'LKGEx5eoXpEEofnHpbgyXaMY6oZGBx2wbz';

export interface LedgerStats {
  status: 'connecting' | 'online' | 'offline';
  endpoint: string;
  ledgerIndex: number | null;
  ledgerHash: string | null;
  baseFee: number | null;
  reserveBase: number | null;
  reserveInc: number | null;
  serverState: string | null;
  peers: number | null;
  build: string | null;
  uptime: number | null;
  avgCloseSeconds: number | null;
  lastCloseAt: number | null;
  latencyMs: number | null;
  error: string | null;
}

const EMPTY_STATS = (endpoint: string, status: LedgerStats['status'] = 'connecting'): LedgerStats => ({
  status,
  endpoint,
  ledgerIndex: null,
  ledgerHash: null,
  baseFee: null,
  reserveBase: null,
  reserveInc: null,
  serverState: null,
  peers: null,
  build: null,
  uptime: null,
  avgCloseSeconds: null,
  lastCloseAt: null,
  latencyMs: null,
  error: null,
});

export interface LedgerEvent {
  seq: number;
  at: number;          // local receive time (ms)
  txn: number;         // transactions in that ledger
  closeSec: number | null; // seconds since the previous ledger we saw
}

interface NetworkContextValue {
  history: LedgerEvent[];
  request: (command: string, params?: Record<string, any>) => Promise<any>;
  subscribeLedger: (cb: (e: LedgerEvent) => void) => () => void;
  network: NetworkId;
  cfg: NetworkConfig;
  isLuma: boolean;
  setNetwork: (n: NetworkId) => void;
  toggleNetwork: () => void;
  stats: LedgerStats;
  lumaEndpoint: string;
  setLumaEndpoint: (url: string) => void;
  reconnect: () => void;
}

const NetworkContext = createContext<NetworkContextValue | null>(null);

function readStoredNetwork(): NetworkId {
  return CHAIN.id;
}

function readLumaEndpoint(): string {
  try {
    const v = localStorage.getItem(LUMA_WSS_KEY);
    if (v && /^wss?:\/\//.test(v)) return v;
  } catch {}
  return LUMA_DEFAULT_WSS;
}

export const NetworkProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [network, setNetworkState] = useState<NetworkId>(readStoredNetwork);
  const [lumaEndpoint, setLumaEndpointState] = useState<string>(readLumaEndpoint);
  const [nonce, setNonce] = useState(0);
  const cfg = NETWORKS[network];

  const endpoints = useMemo(
    () => (network === 'LUMA' ? [lumaEndpoint, ...NETWORKS.LUMA.wss.filter(u => u !== lumaEndpoint)] : NETWORKS.XRPL.wss),
    [network, lumaEndpoint]
  );
  const [stats, setStats] = useState<LedgerStats>(() => EMPTY_STATS(endpoints[0]));
  const [history, setHistory] = useState<LedgerEvent[]>([]);
  const wsRef = useRef<WebSocket | null>(null);
  const pendingRef = useRef(new Map<string, { res: (v: any) => void; rej: (e: Error) => void; timer: ReturnType<typeof setTimeout> }>());
  const listenersRef = useRef(new Set<(e: LedgerEvent) => void>());
  const rpcSeq = useRef(0);

  const networkRef = useRef<NetworkId>(network);
  networkRef.current = network;
  const request = useCallback(async (command: string, params0: Record<string, any> = {}) => {
    // LUMA nodes take classic r… addresses; accept L… everywhere in the app.
    const params = networkRef.current === 'LUMA' ? await paramsToR(params0) : params0;
    return new Promise<any>((res, rej) => {
    const w = wsRef.current;
    if (!w || w.readyState !== WebSocket.OPEN) return rej(new Error('Not connected to the node'));
    const id = `rpc:${++rpcSeq.current}`;
    const timer = setTimeout(() => { pendingRef.current.delete(id); rej(new Error('Node did not answer in time')); }, 9000);
    pendingRef.current.set(id, { res, rej, timer });
    w.send(JSON.stringify({ id, command, ...params }));
    });
  }, []);

  const subscribeLedger = useCallback((cb: (e: LedgerEvent) => void) => {
    listenersRef.current.add(cb);
    return () => { listenersRef.current.delete(cb); };
  }, []);

  const setNetwork = useCallback((n: NetworkId) => {
    if (n === CHAIN.id) { setNetworkState(n); return; }
    // Every module resolves its chain (nodes, LOVE issuer, balances) at load, so a switch reloads the app.
    persistChain(n);
    setNetworkState(n);
    try { window.location.reload(); } catch {}
  }, []);
  const toggleNetwork = useCallback(() => setNetwork(network === 'XRPL' ? 'LUMA' : 'XRPL'), [network, setNetwork]);
  const setLumaEndpoint = useCallback((url: string) => {
    setLumaEndpointState(url);
    try { localStorage.setItem(LUMA_WSS_KEY, url); } catch {}
  }, []);
  const reconnect = useCallback(() => setNonce(n => n + 1), []);

  // One live connection for the active network, shared by the header, dashboard and LUMA page.
  useEffect(() => {
    let disposed = false;
    let ws: WebSocket | null = null;
    let retryTimer: ReturnType<typeof setTimeout> | null = null;
    let pingTimer: ReturnType<typeof setInterval> | null = null;
    let connectTimer: ReturnType<typeof setTimeout> | null = null;
    let attempt = 0;
    let epIndex = 0;
    const closeTimes: number[] = [];

    setStats(EMPTY_STATS(endpoints[0]));
    setHistory([]);

    const connect = () => {
      if (disposed) return;
      const url = endpoints[epIndex % endpoints.length];
      setStats(s => ({ ...s, endpoint: url, status: s.ledgerIndex ? s.status : 'connecting', error: null }));
      let opened = false;
      let sentAt = 0;
      try {
        ws = new WebSocket(url);
        wsRef.current = ws;
        const pending = ws;
        // A node that never answers must not leave the app "syncing" forever.
        connectTimer = setTimeout(() => { if (!opened && ws === pending) { try { pending.close(); } catch {} ; if (!opened) { ws = null; scheduleRetry('Node did not respond'); } } }, 7000);
      } catch (e: any) {
        scheduleRetry(String(e?.message || e));
        return;
      }

      const requestInfo = () => {
        if (ws && ws.readyState === WebSocket.OPEN) {
          sentAt = performance.now();
          ws.send(JSON.stringify({ id: 'info', command: 'server_info' }));
        }
      };

      ws.onopen = () => {
        opened = true;
        if (connectTimer) { clearTimeout(connectTimer); connectTimer = null; }
        attempt = 0;
        ws?.send(JSON.stringify({ id: 'sub', command: 'subscribe', streams: ['ledger'] }));
        requestInfo();
        pingTimer = setInterval(requestInfo, 15000);
      };

      ws.onmessage = ev => {
        if (disposed) return;
        let msg: any;
        try { msg = JSON.parse(ev.data as string); } catch { return; }

        if (typeof msg.id === 'string' && msg.id.startsWith('rpc:')) {
          const p = pendingRef.current.get(msg.id);
          if (p) {
            clearTimeout(p.timer);
            pendingRef.current.delete(msg.id);
            if (msg.status === 'error' || msg.error) p.rej(new Error(msg.error_message || msg.error || 'Request failed'));
            else p.res(msg.result);
          }
          return;
        }

        if (msg.type === 'ledgerClosed') {
          const now = Date.now();
          const prevAt = closeTimes.length ? closeTimes[closeTimes.length - 1] : null;
          const ev: LedgerEvent = { seq: msg.ledger_index, at: now, txn: Number(msg.txn_count ?? 0), closeSec: prevAt ? (now - prevAt) / 1000 : null };
          setHistory(h => (h.length && h[h.length - 1].seq === ev.seq ? h : [...h, ev].slice(-60)));
          listenersRef.current.forEach(cb => { try { cb(ev); } catch {} });
          closeTimes.push(now);
          if (closeTimes.length > 12) closeTimes.shift();
          let avg: number | null = null;
          if (closeTimes.length > 1) {
            avg = (closeTimes[closeTimes.length - 1] - closeTimes[0]) / (closeTimes.length - 1) / 1000;
          }
          setStats(s => ({
            ...s,
            status: 'online',
            ledgerIndex: msg.ledger_index ?? s.ledgerIndex,
            ledgerHash: msg.ledger_hash ?? s.ledgerHash,
            lastCloseAt: now,
            avgCloseSeconds: avg ?? s.avgCloseSeconds,
          }));
          return;
        }

        if (msg.id === 'sub' && msg.result?.ledger_index) {
          const r = msg.result;
          setStats(s => ({
            ...s,
            status: 'online',
            ledgerIndex: r.ledger_index,
            ledgerHash: r.ledger_hash ?? s.ledgerHash,
            baseFee: r.fee_base != null ? Number(r.fee_base) / 1_000_000 : s.baseFee,
            reserveBase: r.reserve_base != null ? Number(r.reserve_base) / 1_000_000 : s.reserveBase,
            reserveInc: r.reserve_inc != null ? Number(r.reserve_inc) / 1_000_000 : s.reserveInc,
          }));
          return;
        }

        if (msg.id === 'info' && msg.result?.info) {
          const i = msg.result.info;
          const v = i.validated_ledger || {};
          setStats(s => ({
            ...s,
            status: 'online',
            ledgerIndex: v.seq ?? s.ledgerIndex,
            ledgerHash: v.hash ?? s.ledgerHash,
            baseFee: v.base_fee_xrp ?? s.baseFee,
            reserveBase: v.reserve_base_xrp ?? s.reserveBase,
            reserveInc: v.reserve_inc_xrp ?? s.reserveInc,
            serverState: i.server_state ?? null,
            peers: typeof i.peers === 'number' ? i.peers : s.peers,
            build: i.build_version ?? null,
            uptime: typeof i.uptime === 'number' ? i.uptime : null,
            latencyMs: Math.round(performance.now() - sentAt),
            error: null,
          }));
        }
      };

      ws.onerror = () => { /* onclose follows */ };
      ws.onclose = () => {
        if (connectTimer) { clearTimeout(connectTimer); connectTimer = null; }
        if (!ws) return;
        pendingRef.current.forEach(p => { clearTimeout(p.timer); p.rej(new Error('Connection closed')); });
        pendingRef.current.clear();
        if (pingTimer) { clearInterval(pingTimer); pingTimer = null; }
        if (disposed) return;
        scheduleRetry(opened ? 'Connection to the node closed' : 'Node unreachable');
      };
    };

    const scheduleRetry = (reason: string) => {
      if (disposed) return;
      attempt += 1;
      epIndex += 1;
      setStats(s => ({ ...s, status: 'offline', error: reason, latencyMs: null }));
      const delay = Math.min(30000, 2000 * attempt);
      retryTimer = setTimeout(connect, delay);
    };

    connect();

    return () => {
      disposed = true;
      if (retryTimer) clearTimeout(retryTimer);
      if (connectTimer) clearTimeout(connectTimer);
      if (pingTimer) clearInterval(pingTimer);
      try { ws?.close(); } catch {}
    };
  }, [endpoints, nonce]);

  // Reflect the active network on <html> for CSS hooks.
  useEffect(() => {
    document.documentElement.setAttribute('data-network', network);
  }, [network]);

  const value: NetworkContextValue = {
    network,
    cfg,
    isLuma: network === 'LUMA',
    setNetwork,
    toggleNetwork,
    stats,
    lumaEndpoint,
    setLumaEndpoint,
    reconnect,
    history,
    request,
    subscribeLedger,
  };

  return <NetworkContext.Provider value={value}>{children}</NetworkContext.Provider>;
};

export function useNetwork(): NetworkContextValue {
  const ctx = useContext(NetworkContext);
  if (!ctx) throw new Error('useNetwork must be used inside <NetworkProvider>');
  return ctx;
}

export function hexToRgbTriplet(hex: string): string {
  const h = hex.replace('#', '');
  const full = h.length === 3 ? h.split('').map(c => c + c).join('') : h;
  const n = parseInt(full, 16);
  return `${(n >> 16) & 255} ${(n >> 8) & 255} ${n & 255}`;
}

export function formatUptime(seconds: number | null): string {
  if (seconds == null) return '—';
  const d = Math.floor(seconds / 86400);
  const h = Math.floor((seconds % 86400) / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  if (d > 0) return `${d}d ${h}h`;
  if (h > 0) return `${h}h ${m}m`;
  return `${m}m`;
}
