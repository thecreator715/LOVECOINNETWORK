import * as xrpl from 'xrpl';
import { CHAIN } from './chain';

export const XRPL_NODES: string[] = CHAIN.nodes;

const COOLDOWN_STORAGE_KEY = 'xrpl_node_cooldowns_v1';
const memoryCooldowns: Record<string, number> = {};

function loadCooldowns(): Record<string, number> {
  try {
    const raw = typeof sessionStorage !== 'undefined' ? sessionStorage.getItem(COOLDOWN_STORAGE_KEY) : null;
    if (raw) {
      const parsed = JSON.parse(raw);
      return { ...parsed, ...memoryCooldowns };
    }
  } catch {}
  return { ...memoryCooldowns };
}

function saveCooldown(url: string, untilMs: number) {
  memoryCooldowns[url] = untilMs;
  try {
    if (typeof sessionStorage !== 'undefined') {
      const current = loadCooldowns();
      current[url] = untilMs;
      sessionStorage.setItem(COOLDOWN_STORAGE_KEY, JSON.stringify(current));
    }
  } catch {}
}

export function isRateLimitError(err: any): boolean {
  const msg = String(err?.message || err || '');
  return /rate limit|units quota|exhausted|too many requests|429/i.test(msg);
}

export function isTransientNodeError(err: any): boolean {
  const msg = String(err?.message || err || '');
  return (
    isRateLimitError(err) ||
    /NotConnectedError|DisconnectedError|TimeoutError|WebSocket|ECONNRESET|socket|connection|network|rippled/i.test(msg)
  );
}

export function markXrplNodeCooldown(url: string, err?: any): number {
  const msg = String(err?.message || err || '');
  const retryMatch = msg.match(/retry in ~?(\d+)\s*ms/i);
  let cooldownMs = 15000;
  if (retryMatch) {
    cooldownMs = Math.min(3600000, parseInt(retryMatch[1], 10) + 2000);
  } else if (isRateLimitError(err)) {
    cooldownMs = 120000;
  }
  saveCooldown(url, Date.now() + cooldownMs);
  return cooldownMs;
}

export function getOrderedXrplNodes(): string[] {
  const now = Date.now();
  const cooldowns = loadCooldowns();
  const available = XRPL_NODES.filter(url => (cooldowns[url] || 0) <= now);
  const cooled = XRPL_NODES
    .filter(url => (cooldowns[url] || 0) > now)
    .sort((a, b) => (cooldowns[a] || 0) - (cooldowns[b] || 0));
  return [...available, ...cooled];
}

export async function connectHealthyXrplClient(
  skipUrls?: Set<string>
): Promise<{ client: xrpl.Client; nodeUrl: string }> {
  const ordered = getOrderedXrplNodes().filter(u => !skipUrls?.has(u));
  const candidates = ordered.length > 0 ? ordered : getOrderedXrplNodes();

  let lastErr: any = null;
  for (const url of candidates) {
    const client = new xrpl.Client(url, { timeout: 15000 });
    try {
      await client.connect();
      return { client, nodeUrl: url };
    } catch (err: any) {
      lastErr = err;
      markXrplNodeCooldown(url, err);
      try {
        if (client.isConnected()) await client.disconnect();
      } catch {}
    }
  }
  throw lastErr || new Error('Could not connect to any XRPL node.');
}

export async function executeWithXrplFailover<T>(
  fn: (client: xrpl.Client, nodeUrl: string) => Promise<T>
): Promise<T> {
  const tried = new Set<string>();
  const ordered = getOrderedXrplNodes();
  let lastErr: any = null;

  for (let i = 0; i < ordered.length; i++) {
    let client: xrpl.Client | null = null;
    let nodeUrl = '';
    try {
      const conn = await connectHealthyXrplClient(tried);
      client = conn.client;
      nodeUrl = conn.nodeUrl;
      tried.add(nodeUrl);

      const result = await fn(client, nodeUrl);
      if (client.isConnected()) {
        try { await client.disconnect(); } catch {}
      }
      return result;
    } catch (err: any) {
      lastErr = err;
      if (client && client.isConnected()) {
        try { await client.disconnect(); } catch {}
      }
      if (nodeUrl && isTransientNodeError(err)) {
        markXrplNodeCooldown(nodeUrl, err);
        continue;
      }
      throw err;
    }
  }

  throw lastErr || new Error('All XRPL nodes exhausted or rate limited.');
}
