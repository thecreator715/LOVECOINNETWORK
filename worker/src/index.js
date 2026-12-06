// LoveCoin payout Worker: faucet (and reusable for reward claims). Keys live ONLY here, as secrets.
//   XRPL_PAYOUT_SEED  seed of rphatRpwXcPAo7CVm46dC78JAQ6kLMqb2M
//   LUMA_PAYOUT_SEED  seed of the LUMA genesis wallet (LKGEx5eo…)
// KV binding: CLAIMS
import { Wallet, isValidClassicAddress } from 'xrpl';

const COOLDOWN = 24 * 3600 * 1000;
const STANDARD = 5, PREMIUM = 1000, IP_DAILY_MAX = 3;
const LOVE_HEX = '4C4F564500000000000000000000000000000000';
const CHAINS = {
  XRPL: { issuer: 'rDpdyF9LtYpwRdHZs8sghaPscE8rH9sgfs', rpc: ['https://xrplcluster.com', 'https://s1.ripple.com:51234', 'https://s2.ripple.com:51234'], seed: 'XRPL_PAYOUT_SEED' },
  LUMA: { issuer: 'rf4D8RCwu3GsMtguZdM4xEE87Kwg2mFNV', rpc: ['https://luma-node.aixalpha.workers.dev', 'https://node.starsky-luma.org', 'https://node.lumanetwork.org'], seed: 'LUMA_PAYOUT_SEED', networkId: 4242 },
};

const cors = { 'access-control-allow-origin': '*', 'access-control-allow-methods': 'POST, GET, OPTIONS', 'access-control-allow-headers': 'content-type' };
const json = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { 'content-type': 'application/json', ...cors } });

async function rpc(chain, env, method, params = {}) {
  const urls = (chain === 'LUMA' && env.LUMA_RPC ? [env.LUMA_RPC] : []).concat(CHAINS[chain].rpc);
  let lastErr;
  for (const u of urls) {
    try {
      const r = await fetch(u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ method, params: [params] }), signal: AbortSignal.timeout(8000) });
      const j = await r.json();
      if (j.result && j.result.status !== 'error') return j.result;
      lastErr = new Error(j.result?.error_message || j.result?.error || 'rpc error'); lastErr.code = j.result?.error;
      if (j.result?.error === 'actNotFound') throw lastErr;
    } catch (e) { if (e.code === 'actNotFound') throw e; lastErr = e; }
  }
  throw lastErr || new Error('no node reachable');
}

const hasLine = (lines, issuer) => lines.some(l => l.account === issuer && (l.currency === 'LOVE' || l.currency === LOVE_HEX));

async function linesOf(chain, env, account) {
  let marker, all = [];
  do { const r = await rpc(chain, env, 'account_lines', { account, ledger_index: 'validated', limit: 400, ...(marker ? { marker } : {}) }); all = all.concat(r.lines || []); marker = r.marker; } while (marker && all.length < 4000);
  return all;
}

async function isPremium(chain, env, address) {
  if (chain !== 'XRPL') return false;
  try { const r = await rpc(chain, env, 'account_nfts', { account: address }); return (r.account_nfts || []).some(n => Number(n.NFTokenTaxon) === 1111); } catch { return false; }
}

async function pay(chain, env, wallet, dest, amount, currency = LOVE_HEX, issuer, memo = '4641554345545F444953545249425554494F4E') {
  const c = CHAINS[chain]; issuer = issuer || c.issuer;
  for (let attempt = 0; attempt < 2; attempt++) {
    const ai = await rpc(chain, env, 'account_info', { account: wallet.address, ledger_index: 'current' });
    const led = await rpc(chain, env, 'ledger_current');
    const fee = await rpc(chain, env, 'fee').catch(() => null);
    const tx = {
      TransactionType: 'Payment', Account: wallet.address, Destination: dest,
      Amount: { currency, issuer, value: String(amount) },
      Sequence: ai.account_data.Sequence, Fee: String(Math.max(parseInt(fee?.drops?.open_ledger_fee || '12'), 12) * 2),
      LastLedgerSequence: led.ledger_current_index + 20,
      Memos: [{ Memo: { MemoType: '666175636574', MemoData: memo, MemoFormat: '746578742F706C61696E' } }],
      ...(c.networkId ? { NetworkID: c.networkId } : {}),
    };
    const signed = wallet.sign(tx);
    const sub = await rpc(chain, env, 'submit', { tx_blob: signed.tx_blob });
    const code = sub.engine_result;
    if ((code === 'tefPAST_SEQ' || code === 'terPRE_SEQ') && attempt === 0) continue;
    if (!['tesSUCCESS', 'terQUEUED'].includes(code)) throw new Error(sub.engine_result_message || code || 'rejected');
    for (let i = 0; i < 12; i++) {
      await new Promise(r => setTimeout(r, 2000));
      try { const t = await rpc(chain, env, 'tx', { transaction: signed.hash }); if (t.validated) { if (t.meta?.TransactionResult === 'tesSUCCESS') return signed.hash; throw new Error(t.meta?.TransactionResult || 'failed'); } } catch (e) { if (e.code && e.code !== 'txnNotFound') throw e; }
    }
    throw new Error('Payment not validated yet. Check the explorer before retrying.');
  }
}

// ---------- Coin Rewards (hold a token, claim its APY once every 24h) ----------
// rate = APY as a fraction. names = currency codes to recognise on the holder's trustline.
const REWARDS = {
  XRPL: {
    LOVE: { rate: 0.25, issuer: 'rDpdyF9LtYpwRdHZs8sghaPscE8rH9sgfs', names: ['LOVE'] },
    UNIONCOIN: { rate: 1.0, issuer: 'rMYeffeDZeJtMWDM7StFj3hQxpB5KL6hfa', names: ['UnionCoin', 'UNIONCOIN'] },
    DRIPPED: { rate: 0.10, issuer: 'rKtfM2S7EVkp3vF5WVM44L8RyGjrmE4ZG5', names: ['DRIPPED'] },
    JOY: { rate: 1.0, issuer: 'rLPDd1bGyfJT4DFq95aP825mJbLpTczpnc', names: ['JOY'] },
    ROBIN: { rate: 1.0, issuer: 'r3T5NyAWDbH4cWqnN7beRjESyyH3HpDwXS', names: ['ROBIN'] },
    GOLDPEPE: { rate: 1.0, issuer: 'rsVBF9xgCCWJuNWkMn7qa4KZovtWnpPF4G', names: ['GOLDPEPE'] },
  },
  LUMA: {
    LOVE: { rate: 0.05, issuer: 'rf4D8RCwu3GsMtguZdM4xEE87Kwg2mFNV', names: ['LOVE'] },
    AIX: { rate: 0.05, issuer: 'rEzKBPVZT3tJcRdqsYXM31CFVBuxsBTuBE', names: ['AIX'] },
    UNION: { rate: 0.05, issuer: 'rGKK4SmaEmbjWNAtQVTtUd5PRawCkMmGs4', names: ['UNION'] },
    BONSAI: { rate: 0.05, issuer: 'rQf1oGMAWkAfCpGmiVkVEri4NgdPzn8FdF', names: ['BONSAI'] },
  },
};
const hexName = n => n.length === 40 ? n.toUpperCase() : [...n].map(c => c.charCodeAt(0).toString(16).padStart(2, '0')).join('').toUpperCase().padEnd(40, '0');
const findLine = (lines, cfg) => { const want = new Set(cfg.names.flatMap(n => [n.toUpperCase(), hexName(n)])); return lines.find(l => l.account === cfg.issuer && want.has(String(l.currency).toUpperCase())); };
const REWARD_ENROLL_HEAD = 8 * 3600 * 1000; // new vaults start with 8h already accrued

async function claimReward(req, env, body) {
  const chain = body.chain === 'LUMA' ? 'LUMA' : 'XRPL';
  const token = String(body.token || '').toUpperCase();
  const cfg = REWARDS[chain][token];
  const address = String(body.address || '');
  if (!cfg) return json({ error: 'Unknown reward vault' }, 400);
  if (!isValidClassicAddress(address)) return json({ error: 'Invalid address' }, 400);
  if (!env[CHAINS[chain].seed]) return json({ error: `The ${chain} rewards payout is not configured yet.` }, 503);
  const key = `r:${chain}:${token}:${address}`;
  const now = Date.now();
  const stored = parseInt(await env.CLAIMS.get(key) || '0');
  if (body.start) { const st = stored || now - REWARD_ENROLL_HEAD; if (!stored) await env.CLAIMS.put(key, String(st)); return json({ ok: true, nextClaimAt: st + COOLDOWN }); }
  if (!stored) { await env.CLAIMS.put(key, String(now - REWARD_ENROLL_HEAD)); return json({ error: 'Vault started. Your first claim opens in 16 hours.', nextClaimAt: now - REWARD_ENROLL_HEAD + COOLDOWN }, 429); }
  if (now - stored < COOLDOWN) return json({ error: 'Not ready yet.', nextClaimAt: stored + COOLDOWN }, 429);

  const wallet = Wallet.fromSeed(env[CHAINS[chain].seed]);
  try {
    const lines = await linesOf(chain, env, address).catch(e => { if (e.code === 'actNotFound') return []; throw e; });
    const mine = findLine(lines, cfg);
    if (!mine) return json({ error: `Add the ${token} trustline first.` }, 400);
    const bal = parseFloat(mine.balance);
    const amount = +(bal * cfg.rate / 365).toFixed(6);
    if (!(amount >= 0.000001)) return json({ error: `You need to hold ${token} to earn rewards.` }, 400);
    const pl = await linesOf(chain, env, wallet.address).catch(() => []);
    const res = findLine(pl, cfg);
    if (!res || Math.abs(parseFloat(res.balance)) < amount) return json({ error: `The ${token} rewards reserve is empty right now. Please try later.` }, 503);
    await env.CLAIMS.put(key, String(now)); // reserve first: blocks double-claims
    try {
      const hash = await pay(chain, env, wallet, address, amount, mine.currency, cfg.issuer, '5245574152445F5041594F5554');
      return json({ ok: true, hash, amount, token });
    } catch (e) { await env.CLAIMS.put(key, String(stored)); throw e; }
  } catch (e) { return json({ error: String(e.message || e).slice(0, 200) }, 502); }
}

export default {
  async fetch(req, env) {
    if (req.method === 'OPTIONS') return new Response(null, { headers: cors });
    const url = new URL(req.url);
    if (url.pathname === '/health') return json({ ok: true, chains: Object.keys(CHAINS).filter(k => env[CHAINS[k].seed]) });
    if (!['/claim', '/rewards/claim'].includes(url.pathname) || req.method !== 'POST') return json({ error: 'not found' }, 404);

    let body; try { body = await req.json(); } catch { return json({ error: 'bad request' }, 400); }
    if (url.pathname === '/rewards/claim') return claimReward(req, env, body);
    const chain = body.chain === 'LUMA' ? 'LUMA' : 'XRPL';
    const address = String(body.address || '');
    if (!isValidClassicAddress(address)) return json({ error: 'Invalid address' }, 400);
    if (!env[CHAINS[chain].seed]) return json({ error: `The ${chain} faucet is not configured yet.` }, 503);

    const ip = req.headers.get('cf-connecting-ip') || 'x';
    const day = new Date().toISOString().slice(0, 10);
    const ckey = `c:${chain}:${address}`, ikey = `i:${chain}:${ip}:${day}`;
    const last = parseInt(await env.CLAIMS.get(ckey) || '0');
    if (last && Date.now() - last < COOLDOWN) return json({ error: 'You already claimed in the last 24 hours.', nextClaimAt: last + COOLDOWN }, 429);
    const ipN = parseInt(await env.CLAIMS.get(ikey) || '0');
    if (ipN >= IP_DAILY_MAX) return json({ error: 'Too many claims from this connection today.' }, 429);

    const wallet = Wallet.fromSeed(env[CHAINS[chain].seed]);
    try {
      let lines; try { lines = await linesOf(chain, env, address); } catch (e) { if (e.code === 'actNotFound') return json({ error: 'This account is not activated on the network yet.' }, 400); throw e; }
      if (!hasLine(lines, CHAINS[chain].issuer)) return json({ error: 'Add the LOVE trustline first.' }, 400);
      const amount = (await isPremium(chain, env, address)) ? PREMIUM : STANDARD;
      const mine = await linesOf(chain, env, wallet.address).catch(() => []);
      const bal = mine.find(l => l.account === CHAINS[chain].issuer && (l.currency === 'LOVE' || l.currency === LOVE_HEX));
      if (bal && Math.abs(parseFloat(bal.balance)) < amount) return json({ error: 'The faucet reserve is empty right now. Please try later.' }, 503);

      await env.CLAIMS.put(ckey, String(Date.now()), { expirationTtl: 90000 }); // reserve the slot first: blocks double-claims
      try {
        const hash = await pay(chain, env, wallet, address, amount);
        await env.CLAIMS.put(ikey, String(ipN + 1), { expirationTtl: 90000 });
        return json({ ok: true, hash, amount });
      } catch (e) { await env.CLAIMS.delete(ckey); throw e; }
    } catch (e) { return json({ error: String(e.message || e).slice(0, 200) }, 502); }
  },
};
