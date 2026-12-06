/**
 * LUMA user-facing addresses are the XRPL account ID with base58 version byte 48
 * (XRPL alphabet, double-SHA256 checksum): "L…" on mainnet. The node's JSON-RPC wants the
 * classic "r…" form (version byte 0), so queries convert on the way out.
 */
const ALPHA = 'rpshnaf39wBUDNEGHJKLM4PQRST7VWXYZ2bcdeCg65jkm8oFqi1tuvAxyz';

const sha256 = async (b: Uint8Array) => new Uint8Array(await crypto.subtle.digest('SHA-256', b));

const b58decode = (s: string): Uint8Array | null => {
  let n = 0n;
  for (const c of s) { const i = ALPHA.indexOf(c); if (i < 0) return null; n = n * 58n + BigInt(i); }
  const out = new Uint8Array(25);
  for (let i = 24; i >= 0; i--) { out[i] = Number(n & 0xffn); n >>= 8n; }
  return n === 0n ? out : null;
};

const b58encode = (b: Uint8Array): string => {
  let n = 0n; for (const x of b) n = (n << 8n) | BigInt(x);
  let s = ''; while (n > 0n) { s = ALPHA[Number(n % 58n)] + s; n /= 58n; }
  for (const x of b) { if (x === 0) s = ALPHA[0] + s; else break; }
  return s;
};

const check = async (p: Uint8Array) => (await sha256(await sha256(p))).slice(0, 4);

/** L… → r…; returns null if it is not a valid LUMA mainnet address. */
export async function lumaToR(addr: string): Promise<string | null> {
  if (!/^L[1-9A-Za-z]{24,34}$/.test(addr)) return null;
  const raw = b58decode(addr); if (!raw || raw[0] !== 48) return null;
  const ck = await check(raw.slice(0, 21));
  if (ck.some((v, i) => v !== raw[21 + i])) return null;
  const body = new Uint8Array(21); body[0] = 0; body.set(raw.slice(1, 21), 1);
  const full = new Uint8Array(25); full.set(body); full.set(await check(body), 21);
  return b58encode(full);
}

/** Convert every L… address found in a request's params (deeply). */
export async function paramsToR<T>(v: T): Promise<T> {
  if (typeof v === 'string') return ((await lumaToR(v)) ?? v) as any;
  if (Array.isArray(v)) return (await Promise.all(v.map(paramsToR))) as any;
  if (v && typeof v === 'object') {
    const o: any = {}; for (const k of Object.keys(v as any)) o[k] = await paramsToR((v as any)[k]); return o;
  }
  return v;
}

/** r… → L… (LUMA user-facing address, version byte 48). */
export async function rToL(addr: string): Promise<string | null> {
  if (!/^r[1-9A-Za-z]{24,34}$/.test(addr)) return null;
  const raw = b58decode(addr); if (!raw || raw[0] !== 0) return null;
  const ck = await check(raw.slice(0, 21));
  if (ck.some((v, i) => v !== raw[21 + i])) return null;
  const body = new Uint8Array(21); body[0] = 48; body.set(raw.slice(1, 21), 1);
  const full = new Uint8Array(25); full.set(body); full.set(await check(body), 21);
  return b58encode(full);
}
