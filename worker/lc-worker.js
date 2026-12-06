// LoveCoin payout module (faucet, reward vaults, auto-claims, stats). Dependency-free: signs ed25519 with WebCrypto.
// Own Worker. Secrets: REWARD_SEED (rphat… XRPL payout key), LUMA_PAYOUT_SEED (LUMA genesis key). KV: CLAIMS.
(() => {
const RPHAT = 'rphatRpwXcPAo7CVm46dC78JAQ6kLMqb2M', GENESIS = 'rrsJ6WLyS4rUYJPfiT6gEnH8VbBz37VbMC';
const payer = c => (c === 'LUMA' ? GENESIS : RPHAT);
const seedOf = (env, a) => (a === GENESIS ? env.LUMA_PAYOUT_SEED : env.REWARD_SEED);
const ALPHA = 'rpshnaf39wBUDNEGHJKLM4PQRST7VWXYZ2bcdeCg65jkm8oFqi1tuvAxyz';
const DAY = 86400000, FAUCET_STD = 5, FAUCET_PREM = 1000, IP_MAX = 3, RESERVE_CAP = 0.02, HEAD = 8 * 3600 * 1000;
const CH = {
  XRPL: { id: 0, love: 'rDpdyF9LtYpwRdHZs8sghaPscE8rH9sgfs', rpc: ['https://xrplcluster.com', 'https://s1.ripple.com:51234', 'https://s2.ripple.com:51234'] },
  LUMA: { id: 4242, love: 'rf4D8RCwu3GsMtguZdM4xEE87Kwg2mFNV', rpc: ['https://luma-node.aixalpha.workers.dev', 'https://node.starsky-luma.org', 'https://node.lumanetwork.org'] },
};
const REW = {
  XRPL: {
    LOVE: { apy: 25, issuer: 'rDpdyF9LtYpwRdHZs8sghaPscE8rH9sgfs', names: ['LOVE'] },
    UNIONCOIN: { apy: 100, issuer: 'rMYeffeDZeJtMWDM7StFj3hQxpB5KL6hfa', names: ['UnionCoin', 'UNIONCOIN'] },
    DRIPPED: { apy: 10, issuer: 'rKtfM2S7EVkp3vF5WVM44L8RyGjrmE4ZG5', names: ['DRIPPED'] },
    JOY: { apy: 100, issuer: 'rLPDd1bGyfJT4DFq95aP825mJbLpTczpnc', names: ['JOY'] },
    ROBIN: { apy: 100, issuer: 'r3T5NyAWDbH4cWqnN7beRjESyyH3HpDwXS', names: ['ROBIN'] },
    GOLDPEPE: { apy: 100, issuer: 'rsVBF9xgCCWJuNWkMn7qa4KZovtWnpPF4G', names: ['GOLDPEPE'] },
  },
  LUMA: {
    LOVE: { apy: 5, issuer: 'rf4D8RCwu3GsMtguZdM4xEE87Kwg2mFNV', names: ['LOVE'] },
    AIX: { apy: 5, issuer: 'rEzKBPVZT3tJcRdqsYXM31CFVBuxsBTuBE', names: ['AIX'] },
    UNION: { apy: 5, issuer: 'rGKK4SmaEmbjWNAtQVTtUd5PRawCkMmGs4', names: ['UNION'] },
    BONSAI: { apy: 5, issuer: 'rQf1oGMAWkAfCpGmiVkVEri4NgdPzn8FdF', names: ['BONSAI'] },
  },
};
const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'content-type', 'access-control-allow-methods': 'POST,GET,OPTIONS' };
const J = (o, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { 'content-type': 'application/json', ...cors } });

// ---------- base58 / addresses ----------
const sha256 = async b => new Uint8Array(await crypto.subtle.digest('SHA-256', b));
const hex = b => Array.from(b, x => x.toString(16).padStart(2, '0')).join('').toUpperCase();
const unhex = h => new Uint8Array((h.match(/../g) || []).map(x => parseInt(x, 16)));
const cat = (...a) => { const o = new Uint8Array(a.reduce((n, x) => n + x.length, 0)); let p = 0; for (const x of a) { o.set(x, p); p += x.length; } return o; };
const u32 = n => new Uint8Array([n >>> 24 & 255, n >>> 16 & 255, n >>> 8 & 255, n & 255]);
const vl = b => { if (b.length > 192) throw new Error('vl'); return cat(new Uint8Array([b.length]), b); };
function b58dec(s) { let n = 0n; for (const c of s) { const i = ALPHA.indexOf(c); if (i < 0) throw new Error('bad base58'); n = n * 58n + BigInt(i); } const bytes = []; while (n > 0n) { bytes.unshift(Number(n & 255n)); n >>= 8n; } let z = 0; while (z < s.length && s[z] === ALPHA[0]) z++; return new Uint8Array([...new Array(z).fill(0), ...bytes]); }
function b58enc(b) { let n = 0n; for (const x of b) n = n * 256n + BigInt(x); let s = ''; while (n > 0n) { s = ALPHA[Number(n % 58n)] + s; n /= 58n; } for (const x of b) { if (x === 0) s = ALPHA[0] + s; else break; } return s; }
async function decodeChecked(s) { const raw = b58dec(s); const body = raw.slice(0, -4); const ck = (await sha256(await sha256(body))).slice(0, 4); for (let i = 0; i < 4; i++) if (ck[i] !== raw[raw.length - 4 + i]) throw new Error('checksum'); return body; }
async function encodeChecked(body) { const ck = (await sha256(await sha256(body))).slice(0, 4); return b58enc(cat(body, ck)); }
const acctId = async a => (await decodeChecked(a)).slice(1);
const toR = async a => (a && a[0] !== 'r') ? encodeChecked(cat(new Uint8Array([0]), await acctId(a))) : a;
const toL = async a => encodeChecked(cat(new Uint8Array([48]), await acctId(a)));
const validAddr = async a => { try { const b = await decodeChecked(String(a)); return b.length === 21 && (b[0] === 0 || b[0] === 48); } catch { return false; } };
const hexCur = n => n.length === 40 ? n.toUpperCase() : hex(new TextEncoder().encode(n)).padEnd(40, '0');

// ---------- ed25519 signing (XRPL secp-free path) ----------
async function keyFromSeed(seed) {
  const t = await decodeChecked(seed);
  if (t[0] !== 1 || t[1] !== 225 || t[2] !== 75) throw new Error('payout seed is not an ed25519 seed');
  const priv = new Uint8Array(await crypto.subtle.digest('SHA-512', t.slice(3))).slice(0, 32);
  const key = await crypto.subtle.importKey('pkcs8', cat(unhex('302e020100300506032b657004220420'), priv), { name: 'Ed25519' }, true, ['sign']);
  const jwk = await crypto.subtle.exportKey('jwk', key);
  const x = Uint8Array.from(atob(jwk.x.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
  return { key, pub: 'ED' + hex(x) };
}
function iouAmount(value, curHex, issuerBytes) {
  let [r, o = ''] = String(value).split('.'); let m = BigInt((r + o).replace(/^0+/, '') || '0'); let e = -o.length;
  if (m === 0n) return cat(unhex('8000000000000000'), unhex(curHex), issuerBytes);
  while (m < 10n ** 15n) { m *= 10n; e--; } while (m >= 10n ** 16n) { m /= 10n; e++; }
  const w = (1n << 63n) | (1n << 62n) | (BigInt(e + 97) << 54n) | m;
  return cat(unhex(w.toString(16).padStart(16, '0')), unhex(curHex), issuerBytes);
}
async function serialize(t, sig) {
  const p = [new Uint8Array([0x12, 0, 0])];
  if (t.NetworkID) p.push(new Uint8Array([0x21]), u32(t.NetworkID));
  p.push(new Uint8Array([0x24]), u32(t.Sequence));
  p.push(new Uint8Array([0x20, 0x1b]), u32(t.LastLedgerSequence));
  p.push(new Uint8Array([0x61]), iouAmount(t.value, t.curHex, await acctId(t.issuer)));
  p.push(new Uint8Array([0x68]), unhex((0x4000000000000000n | BigInt(t.Fee)).toString(16).padStart(16, '0')));
  p.push(new Uint8Array([0x73]), vl(unhex(t.pub)));
  if (sig) p.push(new Uint8Array([0x74]), vl(sig));
  p.push(new Uint8Array([0x81, 0x14]), await acctId(t.Account), new Uint8Array([0x83, 0x14]), await acctId(t.Destination));
  p.push(new Uint8Array([0xf9, 0xea, 0x7c]), vl(unhex(t.memoType)), new Uint8Array([0x7d]), vl(unhex(t.memoData)), new Uint8Array([0xe1, 0xf1]));
  return cat(...p);
}
async function signPayment(env, t) {
  const { key, pub } = await keyFromSeed(seedOf(env, t.Account)); t = { ...t, pub };
  const sig = new Uint8Array(await crypto.subtle.sign('Ed25519', key, cat(unhex('53545800'), await serialize(t))));
  const blob = await serialize(t, sig);
  return { blob: hex(blob), hash: hex((await sha256(cat(unhex('54584E00'), blob))).slice(0, 32)) };
}
const fmtVal = n => { const t = Number(n.toPrecision(15)); return t.toString().includes('e') ? t.toFixed(12).replace(/\.?0+$/, '') : t.toString(); };

// ---------- RPC ----------
async function rpc(chain, method, params = {}) {
  let last;
  for (const u of CH[chain].rpc) {
    try {
      const r = await (await fetch(u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ method, params: [params] }), signal: AbortSignal.timeout(8000) })).json();
      const res = r.result ?? r;
      if (res.status === 'error') { last = Object.assign(new Error(res.error_message || res.error), { code: res.error }); if (['actNotFound', 'txnNotFound'].includes(res.error)) throw last; continue; }
      return res;
    } catch (e) { last = e; if (['actNotFound', 'txnNotFound'].includes(e.code)) throw e; }
  }
  throw last || new Error('no node reachable');
}
// LUMA nodes may want r… or L…; try r first then L.
async function rpcA(chain, method, addr, extra = {}) {
  try { return await rpc(chain, method, { account: await toR(addr), ...extra }); }
  catch (e) { if (chain === 'LUMA' && !['actNotFound'].includes(e.code)) return rpc(chain, method, { account: await toL(await toR(addr)), ...extra }); throw e; }
}
async function lines(chain, addr) {
  let marker, all = [];
  do { const r = await rpcA(chain, 'account_lines', addr, { ledger_index: 'validated', limit: 400, ...(marker ? { marker } : {}) }); all = all.concat(r.lines || []); marker = r.marker; } while (marker && all.length < 4000);
  return all;
}
const want = names => new Set(names.flatMap(n => [n.toUpperCase(), hexCur(n)]));
const findLine = (ls, issuer, names) => { const w = want(names); return ls.find(l => l.account === issuer && w.has(String(l.currency).toUpperCase())); };

// ---------- payment (serialised per isolate) ----------
let chainLock = Promise.resolve();
const pay = (env, chain, dest, value, curHex, issuer, mType, mData) => (chainLock = chainLock.then(() => payInner(env, chain, dest, value, curHex, issuer, mType, mData), () => payInner(env, chain, dest, value, curHex, issuer, mType, mData)));
async function payInner(env, chain, dest, value, curHex, issuer, mType, mData) {
  const acct = payer(chain);
  for (let attempt = 0; attempt < 2; attempt++) {
    const ai = await rpcA(chain, 'account_info', acct, { ledger_index: 'current' });
    const led = await rpc(chain, 'ledger_current', {}).catch(() => null);
    const fee = await rpc(chain, 'fee', {}).catch(() => null);
    const t = {
      Account: acct, Destination: await toR(dest), value: fmtVal(+value), curHex, issuer, Sequence: ai.account_data.Sequence,
      Fee: String(Math.max(12, Math.ceil(Number(fee?.drops?.open_ledger_fee ?? 10) * 1.3))), LastLedgerSequence: led?.ledger_current_index ? led.ledger_current_index + 20 : 0,
      NetworkID: CH[chain].id || 0, memoType: hex(new TextEncoder().encode(mType)), memoData: hex(new TextEncoder().encode(mData)),
    };
    const s = await signPayment(env, t);
    const sub = await rpc(chain, 'submit', { tx_blob: s.blob });
    const code = sub.engine_result;
    if ((code === 'tefPAST_SEQ' || code === 'terPRE_SEQ') && attempt === 0) continue;
    if (!/^(tes|ter)/.test(code || '')) throw new Error(`${code}: ${sub.engine_result_message || 'rejected'}`);
    for (let i = 0; i < 14; i++) {
      await new Promise(r => setTimeout(r, 2000));
      try { const x = await rpc(chain, 'tx', { transaction: s.hash }); if (x.validated) { if (x.meta?.TransactionResult === 'tesSUCCESS') return s.hash; throw new Error(x.meta?.TransactionResult || 'failed'); } } catch (e) { if (e.code && e.code !== 'txnNotFound') throw e; if (/^te[cf]/.test(e.message || '')) throw e; }
    }
    throw new Error('Not validated yet. Check the explorer before retrying.');
  }
}

// ---------- state helpers ----------
const getN = async (env, k) => parseInt(await env.CLAIMS.get(k) || '0') || 0;
async function logActivity(env, chain, kind, token, to, amount, hash) {
  const ts = Date.now(); const inv = String(1e13 - ts).padStart(14, '0');
  await env.CLAIMS.put(`act:${chain}:${inv}:${hash.slice(0, 6)}`, JSON.stringify({ ts, kind, token, to, amount, hash }), { expirationTtl: 30 * 86400 });
  const k = `tot:${chain}`; let t; try { t = JSON.parse(await env.CLAIMS.get(k) || '{}'); } catch { t = {}; }
  t.since = t.since || ts; t[kind === 'faucet' ? 'faucet' : token] = t[kind === 'faucet' ? 'faucet' : token] || { count: 0, amount: 0 };
  const e = t[kind === 'faucet' ? 'faucet' : token]; e.count++; e.amount += amount; t.all = t.all || { count: 0 }; t.all.count++;
  await env.CLAIMS.put(k, JSON.stringify(t));
}
const premium = async (chain, addr) => { if (chain !== 'XRPL') return false; try { const r = await rpcA(chain, 'account_nfts', addr); return (r.account_nfts || []).some(n => Number(n.NFTokenTaxon) === 1111); } catch { return false; } };

// ---------- faucet ----------
async function doFaucet(env, chain, address, ip) {
  const key = `f:${chain}:${address}`; const last = await getN(env, key);
  if (last && Date.now() - last < DAY) return { status: 429, error: 'You already claimed in the last 24 hours.', nextClaimAt: last + DAY };
  const ikey = ip ? `fi:${chain}:${ip}:${new Date().toISOString().slice(0, 10)}` : null;
  if (ikey && (await getN(env, ikey)) >= IP_MAX) return { status: 429, error: 'Too many claims from this connection today.' };
  let ls; try { ls = await lines(chain, address); } catch (e) { if (e.code === 'actNotFound') return { status: 400, error: 'This account is not activated on the network yet.' }; throw e; }
  if (!findLine(ls, CH[chain].love, ['LOVE'])) return { status: 400, error: 'Add the LOVE trustline first.' };
  const amount = (await premium(chain, address)) ? FAUCET_PREM : FAUCET_STD;
  const mine = await lines(chain, payer(chain)).catch(() => []); const bal = findLine(mine, CH[chain].love, ['LOVE']);
  if (!bal || Math.abs(parseFloat(bal.balance)) < amount) return { status: 503, error: 'The faucet reserve is empty right now. Please try later.' };
  await env.CLAIMS.put(key, String(Date.now()), { expirationTtl: 90000 });
  try {
    const hash = await pay(env, chain, address, amount, hexCur('LOVE'), CH[chain].love, 'faucet', 'FAUCET_DISTRIBUTION');
    if (ikey) await env.CLAIMS.put(ikey, String((await getN(env, ikey)) + 1), { expirationTtl: 90000 });
    await logActivity(env, chain, 'faucet', 'LOVE', address, amount, hash);
    return { status: 200, ok: true, hash, amount };
  } catch (e) { await env.CLAIMS.delete(key); return { status: 502, error: String(e.message || e).slice(0, 200) }; }
}

// ---------- reward vaults ----------
async function doReward(env, chain, address, token, start) {
  const cfg = REW[chain]?.[token]; if (!cfg) return { status: 400, error: 'Unknown reward vault' };
  const key = `r:${chain}:${token}:${address}`; const now = Date.now(); const stored = await getN(env, key);
  if (start) { const st = stored || now - HEAD; if (!stored) await env.CLAIMS.put(key, String(st)); return { status: 200, ok: true, nextClaimAt: st + DAY }; }
  if (!stored) { await env.CLAIMS.put(key, String(now - HEAD)); return { status: 429, error: 'Vault started. Your first claim opens in 16 hours.', nextClaimAt: now - HEAD + DAY }; }
  if (now - stored < DAY) return { status: 429, error: 'Not ready yet.', nextClaimAt: stored + DAY };
  const ls = await lines(chain, address).catch(e => { if (e.code === 'actNotFound') return []; throw e; });
  const mine = findLine(ls, cfg.issuer, cfg.names); if (!mine) return { status: 400, error: `Add the ${token} trustline first.` };
  const bal = parseFloat(mine.balance); let amount = +(bal * cfg.apy / 100 / 365).toFixed(6);
  if (!(amount >= 0.000001)) return { status: 400, error: `You need to hold ${token} to earn rewards.` };
  const pl = await lines(chain, payer(chain)).catch(() => []); const res = findLine(pl, cfg.issuer, cfg.names);
  const reserve = res ? Math.abs(parseFloat(res.balance)) : 0;
  amount = Math.min(amount, +(reserve * RESERVE_CAP).toFixed(6));
  if (!(amount >= 0.000001)) return { status: 503, error: `The ${token} rewards reserve is empty right now. Please try later.` };
  await env.CLAIMS.put(key, String(now));
  try {
    const hash = await pay(env, chain, address, amount, hexCur(mine.currency), cfg.issuer, 'reward', `${token}_${cfg.apy}_APY`);
    await env.CLAIMS.put(`rl:${chain}:${token}:${address}`, String(Date.now()));
    await logActivity(env, chain, 'reward', token, address, amount, hash);
    return { status: 200, ok: true, hash, amount, token };
  } catch (e) { await env.CLAIMS.put(key, String(stored)); return { status: 502, error: String(e.message || e).slice(0, 200) }; }
}

// ---------- auto-claim (cron) ----------
async function autoRun(env) {
  let cursor, n = 0;
  do {
    const l = await env.CLAIMS.list({ prefix: 'auto:', cursor, limit: 100 }); cursor = l.list_complete ? undefined : l.cursor;
    for (const k of l.keys) {
      if (n >= 20) return;
      let reg; try { reg = JSON.parse(await env.CLAIMS.get(k.name) || 'null'); } catch { reg = null; } if (!reg) continue;
      const [, chain, address] = k.name.split(':');
      if (reg.faucet) { const last = await getN(env, `f:${chain}:${address}`); if (!last || Date.now() - last >= DAY) { n++; await doFaucet(env, chain, address, null).catch(() => {}); } }
      for (const t of reg.vaults || []) { const st = await getN(env, `r:${chain}:${t}:${address}`); if (st && Date.now() - st >= DAY && n < 20) { n++; await doReward(env, chain, address, t, false).catch(() => {}); } }
    }
  } while (cursor);
}


// ---------- Love Bonds (LOVE-backed redeemable NFTs) ----------
const BOND_TAXON = 777, BOND_MIN = 1, BOND_MAX = 1e9;
const unhexStr = h => { try { return new TextDecoder().decode(unhex(String(h || ''))); } catch { return ''; } };
const J2 = async (env, k) => { try { return JSON.parse(await env.CLAIMS.get(k) || 'null'); } catch { return null; } };
async function getTx(chain, hash) {
  let x; try { x = await rpc(chain, 'tx', { transaction: hash }); } catch (e) { throw new Error(e.code === 'txnNotFound' ? 'Transaction not found yet. Wait a few seconds and retry.' : 'Could not read the transaction.'); }
  if (!x.validated) throw new Error('Transaction is not validated yet. Retry in a few seconds.');
  if ((x.meta?.TransactionResult || x.metaData?.TransactionResult) !== 'tesSUCCESS') throw new Error('That transaction did not succeed.');
  return { tx: x.tx_json || x, meta: x.meta || x.metaData };
}
async function verifyPayment(chain, hash, address, serial) {
  const { tx, meta } = await getTx(chain, hash);
  if (tx.TransactionType !== 'Payment') throw new Error('Not a payment transaction.');
  if ((await toR(tx.Account)) !== address) throw new Error('Payment was not sent by this wallet.');
  if ((await toR(tx.Destination)) !== payer(chain)) throw new Error('Payment did not go to the bond reserve wallet.');
  const d = meta?.delivered_amount ?? tx.Amount;
  if (!d || typeof d !== 'object') throw new Error('Payment was not LOVE.');
  if (!(['LOVE', hexCur('LOVE')].includes(String(d.currency).toUpperCase())) || (await toR(d.issuer)) !== CH[chain].love) throw new Error('Payment was not the real LOVE token.');
  const memo = (tx.Memos || []).map(m => unhexStr(m.Memo?.MemoData)).join('|');
  if (!memo.includes(`LB:${serial}`)) throw new Error('Payment memo does not match this bond serial.');
  const amount = parseFloat(d.value); if (!(amount >= BOND_MIN && amount <= BOND_MAX)) throw new Error('Bond amount out of range.');
  return amount;
}
async function bondTotals(env, chain, mut) {
  const k = `bt:${chain}`; const t = (await J2(env, k)) || { issued: { count: 0, amount: 0 }, redeemed: { count: 0, amount: 0 }, refunded: { count: 0, amount: 0 }, since: Date.now() };
  if (mut) { mut(t); await env.CLAIMS.put(k, JSON.stringify(t)); } return t;
}
async function bondLog(env, chain, type, serial, address, amount, hash) {
  const ts = Date.now(); const inv = String(1e13 - ts).padStart(14, '0');
  await env.CLAIMS.put(`bl:${chain}:${inv}:${serial.slice(-6)}`, JSON.stringify({ ts, type, serial, address, amount, hash }), { expirationTtl: 60 * 86400 });
}
async function findBondNft(chain, address, serial) {
  let marker, all = [];
  do { const r = await rpcA(chain, 'account_nfts', address, { limit: 400, ...(marker ? { marker } : {}) }); all = all.concat(r.account_nfts || []); marker = r.marker; } while (marker && all.length < 4000);
  return all.find(n => Number(n.NFTokenTaxon) === BOND_TAXON && unhexStr(n.URI).includes(`s=${serial}&`)) || null;
}
async function bondRegister(env, chain, address, serial, payHash) {
  if (!/^LB-[A-Z0-9]{4,24}$/.test(serial)) return { status: 400, error: 'Bad bond serial.' };
  const existing = await J2(env, `bond:${chain}:${serial}`); if (existing) return { status: 200, ok: true, bond: existing, already: true };
  if (await env.CLAIMS.get(`bondpay:${chain}:${payHash}`)) return { status: 409, error: 'That payment was already used.' };
  const amount = await verifyPayment(chain, payHash, address, serial);
  const nft = await findBondNft(chain, address, serial); if (!nft) return { status: 404, error: 'The bond NFT was not found in your wallet yet. Mint it first, or use refund.' };
  if ((await toR(nft.Issuer)) !== address) return { status: 400, error: 'Bond NFT must be minted by the payer.' };
  const bond = { serial, nftId: nft.NFTokenID, amount, owner: address, ts: Date.now(), status: 'active', payHash, chain };
  await env.CLAIMS.put(`bond:${chain}:${serial}`, JSON.stringify(bond)); await env.CLAIMS.put(`bondpay:${chain}:${payHash}`, serial); await env.CLAIMS.put(`bondnft:${chain}:${nft.NFTokenID.toUpperCase()}`, serial);
  await bondTotals(env, chain, t => { t.issued.count++; t.issued.amount += amount; });
  await bondLog(env, chain, 'mint', serial, address, amount, payHash);
  return { status: 200, ok: true, bond };
}
async function bondRedeem(env, chain, address, nftId, burnHash) {
  const serial = await env.CLAIMS.get(`bondnft:${chain}:${String(nftId).toUpperCase()}`); if (!serial) return { status: 404, error: 'This NFT is not a registered Love Bond.' };
  const bond = await J2(env, `bond:${chain}:${serial}`); if (!bond) return { status: 404, error: 'Bond record missing.' };
  if (bond.status !== 'active') return { status: 409, error: bond.status === 'redeemed' ? 'This bond was already redeemed.' : `Bond is ${bond.status}.` };
  const { tx } = await getTx(chain, burnHash);
  if (tx.TransactionType !== 'NFTokenBurn' || String(tx.NFTokenID).toUpperCase() !== String(nftId).toUpperCase()) return { status: 400, error: 'That transaction is not a burn of this bond NFT.' };
  if ((await toR(tx.Account)) !== address) return { status: 400, error: 'The burn was not made by this wallet.' };
  const mine = await lines(chain, payer(chain)).catch(() => []); const r = findLine(mine, CH[chain].love, ['LOVE']);
  if (!r || Math.abs(parseFloat(r.balance)) < bond.amount) return { status: 503, error: 'Bond reserve is temporarily short. Your burn is recorded; retry shortly.' };
  bond.status = 'redeeming'; await env.CLAIMS.put(`bond:${chain}:${serial}`, JSON.stringify(bond));
  try {
    const hash = await pay(env, chain, address, bond.amount, hexCur('LOVE'), CH[chain].love, 'bond', `REDEEM_${serial}`);
    bond.status = 'redeemed'; bond.redeemedBy = address; bond.redeemTx = burnHash; bond.payoutHash = hash; bond.redeemedAt = Date.now();
    await env.CLAIMS.put(`bond:${chain}:${serial}`, JSON.stringify(bond));
    await bondTotals(env, chain, t => { t.redeemed.count++; t.redeemed.amount += bond.amount; });
    await bondLog(env, chain, 'redeem', serial, address, bond.amount, hash);
    return { status: 200, ok: true, hash, amount: bond.amount, serial };
  } catch (e) { bond.status = 'active'; await env.CLAIMS.put(`bond:${chain}:${serial}`, JSON.stringify(bond)); return { status: 502, error: String(e.message || e).slice(0, 200) }; }
}
async function bondRefund(env, chain, address, serial, payHash) {
  if (await J2(env, `bond:${chain}:${serial}`)) return { status: 409, error: 'This serial is already a registered bond.' };
  if (await env.CLAIMS.get(`bondpay:${chain}:${payHash}`)) return { status: 409, error: 'That payment was already used.' };
  const amount = await verifyPayment(chain, payHash, address, serial);
  if (await findBondNft(chain, address, serial)) return { status: 409, error: 'The NFT exists in your wallet. Register the bond instead of refunding.' };
  await env.CLAIMS.put(`bondpay:${chain}:${payHash}`, `refund:${serial}`);
  try {
    const hash = await pay(env, chain, address, amount, hexCur('LOVE'), CH[chain].love, 'bond', `REFUND_${serial}`);
    await bondTotals(env, chain, t => { t.refunded.count++; t.refunded.amount += amount; }); await bondLog(env, chain, 'refund', serial, address, amount, hash);
    return { status: 200, ok: true, hash, amount };
  } catch (e) { await env.CLAIMS.delete(`bondpay:${chain}:${payHash}`); return { status: 502, error: String(e.message || e).slice(0, 200) }; }
}


// ---------- Heartbeat (15s tap game) ----------
const HB = { TAP: 0.01, MAXTAPS: 180, CAP_ROUND: 60, CAP_DAY: 600, COOLDOWN: 8000, MIN_MS: 14000, MAX_MS: 60000, FREE: 35, FEE: 5, WINDOW: 86400000 };
const today = () => new Date().toISOString().slice(0, 10);
const cleanName = v => String(v || '').replace(/[^A-Za-z0-9 _.\-]/g, '').replace(/\s+/g, ' ').trim().slice(0, 16);
async function heartPlays(env, chain, address) {
  let p = await J2(env, `hp:${chain}:${address}`); if (!p || Date.now() - p.start >= HB.WINDOW) p = { start: Date.now(), n: 0 };
  return p;
}
async function verifyFee(chain, hash, address) {
  const { tx, meta } = await getTx(chain, hash);
  if (tx.TransactionType !== 'Payment') throw new Error('Not a payment transaction.');
  if ((await toR(tx.Account)) !== address) throw new Error('Payment was not sent by this wallet.');
  if ((await toR(tx.Destination)) !== payer(chain)) throw new Error('Payment did not go to the fee wallet.');
  const d = meta?.delivered_amount ?? tx.Amount;
  if (!d || typeof d !== 'object') throw new Error('Payment was not LOVE.');
  if (!(['LOVE', hexCur('LOVE')].includes(String(d.currency).toUpperCase())) || (await toR(d.issuer)) !== CH[chain].love) throw new Error('Payment was not the real LOVE token.');
  const memo = (tx.Memos || []).map(m => unhexStr(m.Memo?.MemoData)).join('|');
  if (!memo.includes('HEARTBEAT_PLAY')) throw new Error('Payment memo does not match a Heartbeat play.');
  if (!(parseFloat(d.value) >= HB.FEE)) throw new Error(`Play fee is ${HB.FEE} LOVE.`);
}
async function heartName(env, chain, address, name, hash) {
  const n = cleanName(name); if (n.length < 3) return { status: 400, error: 'Names need 3 to 16 letters, numbers, spaces, dots, dashes or underscores.' };
  if (!hash) return { status: 400, error: 'Sign the name with your wallet to save it.' };
  if (await env.CLAIMS.get(`hbnh:${chain}:${hash}`)) return { status: 400, error: 'That signature was already used.' };
  try {
    const { tx } = await getTx(chain, hash);
    if (tx.TransactionType !== 'AccountSet') throw new Error('Not a name signature.');
    if ((await toR(tx.Account)) !== address) throw new Error('Signature was not made by this wallet.');
    const memo = (tx.Memos || []).map(m => unhexStr(m.Memo?.MemoData)).join('|');
    if (memo !== `HBNAME:${n}`) throw new Error('Signature does not match this name.');
  } catch (e) { return { status: 400, error: String(e.message || e).slice(0, 160) }; }
  await env.CLAIMS.put(`hbnh:${chain}:${hash}`, address, { expirationTtl: 90 * 86400 });
  await env.CLAIMS.put(`hn:${chain}:${address}`, n); return { status: 200, ok: true, name: n };
}
async function heartStart(env, chain, address, payHash) {
  const last = await getN(env, `hl:${chain}:${address}`);
  if (last && Date.now() - last < HB.COOLDOWN) return { status: 429, error: 'The heart is resting. Wait a moment before the next round.', nextAt: last + HB.COOLDOWN };
  const dk = `hd:${chain}:${address}:${today()}`; const used = parseFloat(await env.CLAIMS.get(dk) || '0') || 0;
  if (used >= HB.CAP_DAY) return { status: 429, error: 'Daily Heartbeat prize limit reached. Come back tomorrow.' };
  const pl = await heartPlays(env, chain, address); let paid = false;
  if (pl.n >= HB.FREE && address !== payer(chain)) {
    if (!payHash) return { status: 402, error: `You have used your ${HB.FREE} free rounds. A round now costs ${HB.FEE} LOVE.`, needFee: true, fee: HB.FEE, resetAt: pl.start + HB.WINDOW };
    if (await env.CLAIMS.get(`hbpay:${chain}:${payHash}`)) return { status: 400, error: 'That payment was already used.' };
    try { await verifyFee(chain, payHash, address); } catch (e) { return { status: 400, error: String(e.message || e).slice(0, 160) }; }
    await env.CLAIMS.put(`hbpay:${chain}:${payHash}`, address, { expirationTtl: 90 * 86400 }); paid = true;
    const ft = (await J2(env, `hbf:${chain}`)) || { count: 0, amount: 0 }; ft.count++; ft.amount += HB.FEE; await env.CLAIMS.put(`hbf:${chain}`, JSON.stringify(ft));
  }
  pl.n++; await env.CLAIMS.put(`hp:${chain}:${address}`, JSON.stringify(pl), { expirationTtl: 90000 });
  const id = hex(crypto.getRandomValues(new Uint8Array(8)));
  await env.CLAIMS.put(`hs:${chain}:${address}`, JSON.stringify({ id, ts: Date.now() }), { expirationTtl: 300 });
  return { status: 200, ok: true, id, paid, startedAt: Date.now(), usedToday: used, dailyCap: HB.CAP_DAY, freeLeft: Math.max(0, HB.FREE - pl.n), resetAt: pl.start + HB.WINDOW };
}
async function heartClaim(env, chain, address, b) {
  const s = await J2(env, `hs:${chain}:${address}`); if (!s || s.id !== b.id) return { status: 400, error: 'Round not found. Start a new round.' };
  await env.CLAIMS.delete(`hs:${chain}:${address}`);
  const el = Date.now() - s.ts; if (el < HB.MIN_MS || el > HB.MAX_MS) return { status: 400, error: 'Round timing was invalid.' };
  const n = v => Math.max(0, Math.floor(Number(v) || 0)); const taps = n(b.taps), b10 = n(b.b10), b50 = n(b.b50), b100 = n(b.b100);
  if (taps > HB.MAXTAPS || b10 + b50 + b100 > taps) return { status: 400, error: 'Tap count rejected.' };
  const base = taps - b10 - b50 - b100; let amount = (base + b10 * 10 + b50 * 50 + b100 * 100) * HB.TAP; amount = Math.min(+amount.toFixed(2), HB.CAP_ROUND);
  const dk = `hd:${chain}:${address}:${today()}`; const used = parseFloat(await env.CLAIMS.get(dk) || '0') || 0; amount = Math.min(amount, +(HB.CAP_DAY - used).toFixed(2));
  await env.CLAIMS.put(`hl:${chain}:${address}`, String(Date.now()), { expirationTtl: 3600 });
  const record = async hash => {
    const entry = { a: address, taps, amount, ts: Date.now() };
    const bk = `hb:${chain}:${today()}`; let bd = (await J2(env, bk)) || []; bd.push(entry); bd.sort((x, y) => y.amount - x.amount); await env.CLAIMS.put(bk, JSON.stringify(bd.slice(0, 20)), { expirationTtl: 3 * 86400 });
    const ak = `hba:${chain}`; let ad = (await J2(env, ak)) || []; ad.push(entry); ad.sort((x, y) => y.amount - x.amount || y.taps - x.taps);
    const seen = new Set(); ad = ad.filter(e => !seen.has(e.a) && seen.add(e.a)).slice(0, 25); await env.CLAIMS.put(ak, JSON.stringify(ad));
    const tk = `hbt:${chain}`; const t = (await J2(env, tk)) || { rounds: 0, taps: 0, paid: 0, best: 0 }; t.rounds++; t.taps += taps; t.paid += hash ? amount : 0; t.best = Math.max(t.best, amount); await env.CLAIMS.put(tk, JSON.stringify(t));
  };
  if (amount < 0.01) { await record(); return { status: 200, ok: true, amount: 0, taps }; }
  if (address === payer(chain)) { await record(); return { status: 200, ok: true, amount: 0, taps, self: true }; }
  const mine = await lines(chain, payer(chain)).catch(() => []); const r = findLine(mine, CH[chain].love, ['LOVE']);
  if (!r || Math.abs(parseFloat(r.balance)) < amount) { await record(); return { status: 503, error: 'The Heartbeat prize pool is empty right now. Your score was still recorded.', taps }; }
  await env.CLAIMS.put(dk, String(used + amount), { expirationTtl: 90000 });
  try {
    const hash = await pay(env, chain, address, amount, hexCur('LOVE'), CH[chain].love, 'heartbeat', `HB_${taps}_${b10}_${b50}_${b100}`);
    await logActivity(env, chain, 'heartbeat', 'LOVE', address, amount, hash); await record(hash);
    return { status: 200, ok: true, hash, amount, taps };
  } catch (e) { await env.CLAIMS.put(dk, String(used)); await record(); return { status: 502, error: String(e.message || e).slice(0, 200) }; }
}

// ---------- router ----------
async function handle(req, env, url) {
  const p = url.pathname; if (!p.startsWith('/lc/')) return null;
  if (req.method === 'OPTIONS') return new Response(null, { headers: cors });
  const q = url.searchParams; const chainOf = v => (v === 'LUMA' ? 'LUMA' : 'XRPL');
  try {
    if (p === '/lc/info') return J({ ok: true, payout: RPHAT, chains: ['XRPL', 'LUMA'], configured: { XRPL: !!env.REWARD_SEED, LUMA: !!env.LUMA_PAYOUT_SEED }, payer: { XRPL: RPHAT, LUMA: GENESIS } });
    if (p === '/lc/me' && req.method === 'GET') {
      const chain = chainOf(q.get('chain')), address = await toR(q.get('address') || ''); if (!(await validAddr(address))) return J({ error: 'Invalid address' }, 400);
      const vaultLast = {}, vaultNext = {}; for (const t of Object.keys(REW[chain])) { vaultLast[t] = await getN(env, `rl:${chain}:${t}:${address}`) || null; const st = await getN(env, `r:${chain}:${t}:${address}`); vaultNext[t] = st ? st + DAY : null; }
      let auto = null; try { auto = JSON.parse(await env.CLAIMS.get(`auto:${chain}:${address}`) || 'null'); } catch {}
      const f = await getN(env, `f:${chain}:${address}`);
      return J({ ok: true, faucetLast: f || null, vaultLast, vaultNext, auto: auto || { faucet: false, vaults: [] } });
    }
    if (p === '/lc/reserves') {
      const chain = chainOf(q.get('chain')); const acct = payer(chain); const out = {}; let native = null;
      try { const ai = await rpcA(chain, 'account_info', acct, { ledger_index: 'validated' }); native = Number(ai.account_data.Balance) / 1e6; } catch {}
      const ls = await lines(chain, acct).catch(() => []);
      for (const [t, c] of Object.entries(REW[chain])) { const l = findLine(ls, c.issuer, c.names); out[t] = l ? Math.abs(parseFloat(l.balance)) : 0; }
      return J({ ok: true, wallet: acct, native, tokens: out });
    }
    if (p === '/lc/bond/stats') {
      const chain = chainOf(q.get('chain')); const t = await bondTotals(env, chain); const acct = payer(chain); let reserve = null;
      const ls = await lines(chain, acct).catch(() => null); if (ls) { const l = findLine(ls, CH[chain].love, ['LOVE']); reserve = l ? Math.abs(parseFloat(l.balance)) : 0; }
      const out = Math.max(0, t.issued.amount - t.redeemed.amount - t.refunded.amount);
      return J({ ok: true, totals: t, outstanding: out, reserve, wallet: acct, reserveRatio: out > 0 && reserve != null ? reserve / out : null });
    }
    if (p === '/lc/bond/feed') {
      const chain = chainOf(q.get('chain')); const l = await env.CLAIMS.list({ prefix: `bl:${chain}:`, limit: 60 }); const items = [];
      for (const k of l.keys) { const v = await J2(env, k.name); if (v) items.push(v); } return J({ ok: true, items });
    }
    if (p === '/lc/bond/get') {
      const chain = chainOf(q.get('chain')); let serial = q.get('serial'); const id = q.get('id');
      if (!serial && id) serial = await env.CLAIMS.get(`bondnft:${chain}:${id.toUpperCase()}`);
      const b = serial ? await J2(env, `bond:${chain}:${serial}`) : null; return J({ ok: true, bond: b });
    }
    if (p === '/lc/bond/lookup') {
      const chain = chainOf(q.get('chain')); const ids = (q.get('ids') || '').split(',').filter(Boolean).slice(0, 60); const out = {};
      for (const id of ids) { const s2 = await env.CLAIMS.get(`bondnft:${chain}:${id.toUpperCase()}`); if (s2) out[id.toUpperCase()] = await J2(env, `bond:${chain}:${s2}`); }
      return J({ ok: true, bonds: out });
    }
    if (p === '/lc/heart/board') {
      const chain = chainOf(q.get('chain')); const nm = async e => ({ ...e, name: (await env.CLAIMS.get(`hn:${chain}:${e.a}`)) || '' });
      const bd = await Promise.all(((await J2(env, `hb:${chain}:${today()}`)) || []).slice(0, 10).map(nm)); const all = await Promise.all(((await J2(env, `hba:${chain}`)) || []).slice(0, 20).map(nm));
      const t = (await J2(env, `hbt:${chain}`)) || { rounds: 0, taps: 0, paid: 0, best: 0 };
      const me = q.get('address') ? await toR(q.get('address')) : null; let mine = null;
      if (me) { const pl = await heartPlays(env, chain, me); const used = parseFloat(await env.CLAIMS.get(`hd:${chain}:${me}:${today()}`) || '0') || 0; const last = await getN(env, `hl:${chain}:${me}`);
        mine = { name: (await env.CLAIMS.get(`hn:${chain}:${me}`)) || '', playsUsed: pl.n, freeLeft: Math.max(0, HB.FREE - pl.n), resetAt: pl.start + HB.WINDOW, usedToday: used, nextAt: last ? last + HB.COOLDOWN : 0 }; }
      return J({ ok: true, board: bd, allTime: all, totals: t, me: mine, dailyCap: HB.CAP_DAY, free: HB.FREE, fee: HB.FEE, tap: HB.TAP, feeWallet: payer(chain) });
    }
    if (p === '/lc/activity') {
      const chain = chainOf(q.get('chain')); const l = await env.CLAIMS.list({ prefix: `act:${chain}:`, limit: 100 }); const out = [];
      for (const k of l.keys) { try { out.push(JSON.parse(await env.CLAIMS.get(k.name))); } catch {} }
      return J({ ok: true, items: out });
    }
    if (p === '/lc/stats') {
      const chain = chainOf(q.get('chain')); let t = {}; try { t = JSON.parse(await env.CLAIMS.get(`tot:${chain}`) || '{}'); } catch {}
      const reg = await env.CLAIMS.list({ prefix: `auto:${chain}:`, limit: 1000 });
      return J({ ok: true, totals: t, autoEnrolled: reg.keys.length });
    }
    if (req.method !== 'POST') return J({ error: 'not found' }, 404);
    const b = await req.json().catch(() => null); if (!b) return J({ error: 'bad request' }, 400);
    const chain = chainOf(b.chain); const address = await toR(String(b.address || ''));
    if (!(await validAddr(address))) return J({ error: 'Invalid address' }, 400);
    if (!seedOf(env, payer(chain))) return J({ error: 'Payouts are not configured for this network yet.' }, 503);
    if (p === '/lc/faucet') { const r = await doFaucet(env, chain, address, req.headers.get('cf-connecting-ip') || 'x'); return J(r, r.status); }
    if (p === '/lc/rewards') { const r = await doReward(env, chain, address, String(b.token || '').toUpperCase(), !!b.start); return J(r, r.status); }
    if (p === '/lc/bond/register') { const r = await bondRegister(env, chain, address, String(b.serial || ''), String(b.payHash || '')); return J(r, r.status); }
    if (p === '/lc/bond/redeem') { const r = await bondRedeem(env, chain, address, String(b.nftId || ''), String(b.burnHash || '')); return J(r, r.status); }
    if (p === '/lc/bond/refund') { const r = await bondRefund(env, chain, address, String(b.serial || ''), String(b.payHash || '')); return J(r, r.status); }
    if (p === '/lc/heart/start') { const r = await heartStart(env, chain, address, String(b.payHash || '')); return J(r, r.status); }
    if (p === '/lc/heart/name') { const r = await heartName(env, chain, address, b.name, String(b.hash || '')); return J(r, r.status); }
    if (p === '/lc/heart/claim') { const r = await heartClaim(env, chain, address, b); return J(r, r.status); }
    if (p === '/lc/auto') {
      const reg = { faucet: !!b.faucet, vaults: (Array.isArray(b.vaults) ? b.vaults : []).map(x => String(x).toUpperCase()).filter(x => REW[chain][x]) };
      const k = `auto:${chain}:${address}`;
      if (!reg.faucet && !reg.vaults.length) await env.CLAIMS.delete(k); else await env.CLAIMS.put(k, JSON.stringify(reg));
      return J({ ok: true, auto: reg });
    }
    return J({ error: 'not found' }, 404);
  } catch (e) { return J({ error: String(e.message || e).slice(0, 200) }, 500); }
}
globalThis.__LC = { handle, autoRun, _test: { signPayment, serialize, keyFromSeed, toR, toL, hexCur, iouAmount } };
})();
export default {
  async fetch(req, env) { const u = new URL(req.url); if (u.pathname === '/' || u.pathname === '/health') return new Response(JSON.stringify({ ok: true, service: 'lovecoin-payout' }), { headers: { 'content-type': 'application/json', 'access-control-allow-origin': '*' } }); return (await globalThis.__LC.handle(req, env, u)) || new Response('not found', { status: 404 }); },
  async scheduled(e, env, ctx) { ctx.waitUntil(globalThis.__LC.autoRun(env)); },
};
