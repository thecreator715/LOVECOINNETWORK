/**
 * Active-chain constants for every module in the app. They are resolved once at load from the
 * saved network choice; switching networks reloads the app, so every module sees one
 * consistent chain (XRPL or LUMA) — node list, LOVE issuer, native coin and storage keys.
 *
 * LUMA nodes speak classic XRPL JSON-RPC: accounts are the same 20-byte IDs as r… addresses
 * (shown as L… to users), so every RPC/transaction uses the r… form.
 */
export type ChainId = 'XRPL' | 'LUMA';

const NET_KEY = 'love_network_v1';
export const LUMA_WSS_KEY = 'luma_wss_override_v1';

export function readActiveChain(): ChainId {
  try { const v = localStorage.getItem(NET_KEY); if (v === 'LUMA' || v === 'XRPL') return v; } catch {}
  try { const m = /love_net=(XRPL|LUMA)/.exec(window.name || ''); if (m) return m[1] as ChainId; } catch {}
  return 'XRPL';
}

export function persistChain(c: ChainId) {
  try { localStorage.setItem(NET_KEY, c); } catch {}
  try { window.name = (window.name || '').replace(/love_net=(XRPL|LUMA);?/g, '') + `love_net=${c};`; } catch {}
}

const lumaPrimary = (() => { try { return localStorage.getItem(LUMA_WSS_KEY) || ''; } catch { return ''; } })();
const LUMA_NODES = [lumaPrimary, 'wss://luma-node.aixalpha.workers.dev', 'wss://node.starsky-luma.org', 'wss://node.lumanetwork.org'].filter((u, i, a) => u && a.indexOf(u) === i);
const XRPL_NODE_LIST = ['wss://xrpl.ws', 'wss://s2.ripple.com', 'wss://s1.ripple.com', 'wss://xrplcluster.com'];

const id = readActiveChain();
const isLuma = id === 'LUMA';

export const CHAIN = {
  id,
  isLuma,
  nodes: isLuma ? LUMA_NODES : XRPL_NODE_LIST,
  primaryNode: (isLuma ? LUMA_NODES : XRPL_NODE_LIST)[0],
  /** LOVE issuer in the classic r… form every node call needs. */
  loveIssuer: isLuma ? 'rf4D8RCwu3GsMtguZdM4xEE87Kwg2mFNV' : 'rDpdyF9LtYpwRdHZs8sghaPscE8rH9sgfs',
  native: isLuma ? 'LUMA' : 'XRP',
  networkId: isLuma ? 4242 : undefined as number | undefined,
  /** Storage key for the cached LOVE balance, separate per chain. */
  balanceKey: isLuma ? 'love_global_balance_v2_luma' : 'love_global_balance_v2',
};

/** Node lists / LOVE issuers for both chains (used by the cross-chain Portfolio). */
export const CHAIN_INFO = {
  XRPL: { nodes: XRPL_NODE_LIST, loveIssuer: 'rDpdyF9LtYpwRdHZs8sghaPscE8rH9sgfs', native: 'XRP', explorer: 'https://xrpscan.com/account/' },
  LUMA: { nodes: LUMA_NODES, loveIssuer: 'rf4D8RCwu3GsMtguZdM4xEE87Kwg2mFNV', native: 'LUMA', explorer: 'https://lumanetwork.org/account/' },
} as const;
