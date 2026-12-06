import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import * as xrpl from "xrpl";
import {
  ArrowLeftRight, ArrowDownUp, ExternalLink, RefreshCw, Droplets, BookOpen, Wallet as WalletIcon,
  Loader2, CheckCircle2, XCircle, Circle, Layers, Plus, Minus, PieChart, X,
} from "lucide-react";
import { CHAIN } from "../services/chain";
import { executeWithXrplFailover } from "../services/xrplClient";
import { openNode } from "../services/portfolio";
import { lumaToR, rToL } from "../services/lumaAddr";
import { LUMA_TOKENS, LUMA_GENESIS_WALLET } from "../services/network";
import { saveBal, readBal } from "../services/balanceCache";
import { AppView } from "../types";

/* ------------------------------------------------------------------ helpers */
const MONO: React.CSSProperties = { fontFamily: "'JetBrains Mono', ui-monospace, monospace" };
const inputCls = "w-full rounded-xl bg-white/[0.04] border border-white/10 px-3.5 py-3 text-sm font-semibold text-white outline-none focus:border-primary placeholder:text-zinc-600";
const labelCls = "block text-[10px] font-extrabold uppercase tracking-[0.16em] text-zinc-500 mb-1.5";
const tint = (a: number): React.CSSProperties => ({ background: `rgb(var(--primary-rgb) / ${a})` });

const hex = (s: string) => Array.from(s).map((c) => c.charCodeAt(0).toString(16).toUpperCase().padStart(2, "0")).join("").padEnd(40, "0");
const codesFor = (sym: string) => (sym.length === 3 ? [sym, hex(sym)] : [hex(sym), sym]);
const uniq = (a: string[]) => Array.from(new Set(a));
const pf = (v: unknown) => { const n = typeof v === "string" ? parseFloat(v) : typeof v === "number" ? v : NaN; return Number.isFinite(n) ? n : null; };
const amt = (x: any): number | null => (typeof x === "string" ? Number(x) / 1e6 : x && typeof x === "object" ? pf(x.value) : null);
const fmt = (n: number | null | undefined, d = 6) => (n == null ? "—" : n.toLocaleString(undefined, { maximumFractionDigits: d }));
const sigFig = (n: number, digits = 15) => { const s = Number(n.toPrecision(digits)); return s.toString().includes("e") ? s.toFixed(12).replace(/\.?0+$/, "") : s.toString(); };
const decodeCur = (c: string) => {
  if (c.length !== 40) return c;
  let s = ""; for (let i = 0; i < 40; i += 2) { const n = parseInt(c.slice(i, i + 2), 16); if (n > 0) s += String.fromCharCode(n); }
  return s.trim() || c;
};

interface Token { sym: string; issuer: string; codes: string[]; extra?: boolean }

/* One shared read connection with failover across the active chain's nodes. */
let conn: { rpc: (c: string, p?: any) => Promise<any>; close: () => void } | null = null;
async function ensureConn() {
  if (conn) return conn;
  let last: any = null;
  for (const url of CHAIN.nodes) { try { conn = await openNode(url, 5000); return conn; } catch (e) { last = e; } }
  throw last || new Error("No node reachable");
}
async function request(cmd: string, p: any = {}): Promise<any> {
  try { return await (await ensureConn()).rpc(cmd, p); }
  catch (e: any) {
    if (e?.code) throw e;
    try { conn?.close(); } catch {} conn = null;
    return await (await ensureConn()).rpc(cmd, p);
  }
}

const loadSeed = () => { try { return localStorage.getItem("xrpl_wallet_seed"); } catch { return null; } };
const loadWalletList = (): { seed: string; address: string; name?: string }[] => { try { return JSON.parse(localStorage.getItem("xrpl_wallets") || "[]"); } catch { return []; } };

/* ---------------------------------------------------------------- UI pieces */
const Panel: React.FC<{ title: string; meta?: React.ReactNode; icon?: React.ReactNode; className?: string; right?: React.ReactNode; children: React.ReactNode }> =
  ({ title, meta, icon, className = "", right, children }) => (
    <section className={`glass-panel rounded-3xl p-4 md:p-5 flex flex-col min-w-0 ${className}`}>
      <div className="flex items-center justify-between gap-3 mb-3">
        <div className="flex items-center gap-2 text-sm font-extrabold text-white">{icon}{title}</div>
        {right ?? (meta != null && <div className="text-[10px] tracking-[0.14em] uppercase font-bold text-zinc-500">{meta}</div>)}
      </div>
      {children}
    </section>
  );

const Seg: React.FC<{ options: { id: string; label: React.ReactNode }[]; value: string; onChange: (id: string) => void }> = ({ options, value, onChange }) => (
  <div className="flex rounded-xl bg-white/[0.04] border border-white/[0.07] p-1 gap-1">
    {options.map((o) => (
      <button key={o.id} onClick={() => onChange(o.id)} style={o.id === value ? { background: "var(--primary-gradient)" } : undefined}
        className={`flex-1 px-2.5 py-1.5 rounded-lg text-xs font-extrabold cursor-pointer ${o.id === value ? "text-white" : "text-zinc-400 hover:text-white"}`}>{o.label}</button>
    ))}
  </div>
);

type Step = { t: string; s: "wait" | "run" | "ok" | "err" };
type Proc = { steps: Step[]; done: boolean; ok: boolean; msg: string; hash?: string; title: string };

const ProcModal: React.FC<{ proc: Proc; sub: string; onClose: () => void }> = ({ proc, sub, onClose }) =>
  createPortal(
    <div className="fixed inset-0 z-[300] flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm" onClick={() => proc.done && onClose()}>
      <div className="glass-panel rounded-3xl p-6 w-full max-w-md max-h-[90dvh] overflow-y-auto" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-start justify-between gap-3">
          <div><h3 className="text-xl font-black text-white">{proc.done ? (proc.ok ? "Complete" : "Failed") : "Processing"}</h3><p className="text-xs text-zinc-500 mt-0.5">{sub}</p></div>
          {proc.done && <button onClick={onClose} className="text-zinc-500 hover:text-white cursor-pointer"><X size={18} /></button>}
        </div>
        <div className="space-y-2 mt-4">
          {proc.steps.map((st) => (
            <div key={st.t} className="flex items-center gap-3 rounded-xl bg-white/[0.03] border border-white/[0.06] px-3 py-2.5">
              {st.s === "run" ? <Loader2 className="w-4 h-4 text-primary animate-spin" /> : st.s === "ok" ? <CheckCircle2 className="w-4 h-4 text-emerald-400" /> : st.s === "err" ? <XCircle className="w-4 h-4 text-rose-400" /> : <Circle className="w-4 h-4 text-zinc-600" />}
              <span className={`text-sm ${st.s === "wait" ? "text-zinc-500" : "text-white"}`}>{st.t}</span>
            </div>
          ))}
        </div>
        {proc.msg && <p className={`text-xs mt-3 leading-relaxed ${proc.ok ? "text-emerald-400" : proc.done ? "text-rose-400" : "text-zinc-400"}`}>{proc.msg}</p>}
        {proc.hash && <a href={`${CHAIN.isLuma ? "https://lumanetwork.org/tx/" : "https://xrpscan.com/tx/"}${proc.hash}`} target="_blank" rel="noreferrer" className="text-xs text-primary inline-flex items-center gap-1 mt-2"><ExternalLink className="w-3 h-3" /> View on {CHAIN.isLuma ? "LUMA explorer" : "XRPSCAN"}</a>}
        {proc.done && <button onClick={onClose} className="btn-primary w-full mt-4">Close</button>}
      </div>
    </div>, document.body);

/* --------------------------------------------------------------- main page */
interface TradeSwapProps {
  onTerminalOpen?: () => void;
  initialAsset?: string | null;
  onClearInitialAsset?: () => void;
  onNavigate?: (v: AppView) => void;
}
interface PoolInfo { exists: boolean; a: number | null; b: number | null; fee: number | null; lp: number | null; lpCur?: any; total: number | null; codes?: { a: string; b: string }; account?: string }
const NO_POOL: PoolInfo = { exists: false, a: null, b: null, fee: null, lp: null, total: null };

const TradeSwap: React.FC<TradeSwapProps> = ({ initialAsset, onClearInitialAsset, onNavigate }) => {
  const NATIVE = CHAIN.native;
  const NID = CHAIN.isLuma ? 4242 : undefined;
  const SHORT = CHAIN.isLuma ? "LUMA" : "XRPL";

  /* ---- tokens ---- */
  const [lumaIssuers, setLumaIssuers] = useState<Record<string, string>>({});
  useEffect(() => {
    if (!CHAIN.isLuma) return;
    (async () => {
      const out: Record<string, string> = {};
      for (const t of LUMA_TOKENS) {
        const src = t.symbol === "USD" ? LUMA_GENESIS_WALLET : t.issuer;
        if (src) { const r = await lumaToR(src); if (r) out[t.symbol] = r; }
      }
      setLumaIssuers(out);
    })();
  }, []);
  const [disc, setDisc] = useState<Record<string, string[]>>({});
  const [extra, setExtra] = useState<Token[]>([]);
  const tokens: Token[] = useMemo(() => {
    const base: { sym: string; issuer: string }[] = CHAIN.isLuma
      ? [{ sym: "LOVE", issuer: CHAIN.loveIssuer }, ...LUMA_TOKENS.filter((t) => t.symbol !== "LOVE" && lumaIssuers[t.symbol]).map((t) => ({ sym: t.symbol, issuer: lumaIssuers[t.symbol] }))]
      : [
        { sym: "LOVE", issuer: CHAIN.loveIssuer },
        { sym: "UNIONCOIN", issuer: "rMYeffeDZeJtMWDM7StFj3hQxpB5KL6hfa" },
        { sym: "DRIPPED", issuer: "rKtfM2S7EVkp3vF5WVM44L8RyGjrmE4ZG5" },
        { sym: "JOY", issuer: "rLPDd1bGyfJT4DFq95aP825mJbLpTczpnc" },
        { sym: "ROBIN", issuer: "r3T5NyAWDbH4cWqnN7beRjESyyH3HpDwXS" },
        { sym: "GOLDPEPE", issuer: "rsVBF9xgCCWJuNWkMn7qa4KZovtWnpPF4G" },
      ];
    const t: Token[] = base.map((b) => ({ sym: b.sym, issuer: b.issuer, codes: uniq([...(disc[b.issuer] || []), ...codesFor(b.sym === "UNIONCOIN" ? "UnionCoin" : b.sym), ...codesFor(b.sym)]) }));
    extra.forEach((e) => { if (!t.some((x) => x.issuer === e.issuer && x.sym.toUpperCase() === e.sym.toUpperCase())) t.push({ ...e, codes: uniq([...e.codes, ...(disc[e.issuer] || [])]) }); });
    return t;
  }, [lumaIssuers, disc, extra]);

  /* ---- node status ---- */
  const [online, setOnline] = useState<"checking" | "online" | "offline">("checking");
  const [reserve, setReserve] = useState(1);
  const checkNode = useCallback(async () => {
    try { const r = await request("server_info"); setOnline("online"); const v = r?.info?.validated_ledger; if (v?.reserve_base_xrp != null) setReserve(Number(v.reserve_base_xrp)); return true; }
    catch { setOnline("offline"); return false; }
  }, []);

  /* ---- wallet ---- */
  const [wallets, setWallets] = useState<{ seed: string; address: string; name?: string }[]>([]);
  const [seed, setSeed] = useState<string | null>(null);
  useEffect(() => {
    const tick = () => { setSeed(loadSeed()); setWallets(loadWalletList()); };
    tick(); const i = setInterval(tick, 2000); return () => clearInterval(i);
  }, []);
  const wallet = useMemo(() => { if (!seed) return null; try { return xrpl.Wallet.fromSeed(seed); } catch { return null; } }, [seed]);
  const [lAddr, setLAddr] = useState<string | null>(null);
  useEffect(() => { setLAddr(null); if (CHAIN.isLuma && wallet) rToL(wallet.address).then(setLAddr); }, [wallet?.address]);
  const shownAddr = wallet ? (CHAIN.isLuma ? lAddr || wallet.address : wallet.address) : "";
  const pickWallet = (s: string) => { try { localStorage.setItem("xrpl_wallet_seed", s); } catch {} setSeed(s); };

  /* ---- selection ---- */
  const [ti, setTi] = useState(0);
  const [flip, setFlip] = useState(false);
  const [amount, setAmount] = useState("100");
  const [slip, setSlip] = useState("1");
  const [tab, setTab] = useState<"pool" | "portfolio" | "mine">("pool");
  const [q, setQ] = useState("");
  const tok = tokens[Math.min(ti, tokens.length - 1)] || tokens[0];
  useEffect(() => {
    if (!initialAsset) return;
    const i = tokens.findIndex((t) => t.sym.toUpperCase() === initialAsset.toUpperCase());
    if (i >= 0) { setTi(i); onClearInitialAsset?.(); }
  }, [initialAsset, tokens]);

  /* ---- pool + book for selected pair ---- */
  const [pool, setPool] = useState<PoolInfo>(NO_POOL);
  const [book, setBook] = useState<{ asks: any[]; bids: any[] }>({ asks: [], bids: [] });
  const [busy, setBusy] = useState(false);
  const [codes, setCodes] = useState<{ t: string } | null>(null);

  const tokSpec = (code: string) => ({ currency: code, issuer: tok.issuer });
  const natSpec = { currency: NATIVE };

  // Read the exact on-chain currency codes from each issuer
  const discover = useCallback(async () => {
    const out: Record<string, string[]> = {};
    const list = tokens.filter((t) => !t.extra || (tok && t.issuer === tok.issuer));
    for (const t of list) { try { const r = await request("gateway_balances", { account: t.issuer, ledger_index: "validated" }); out[t.issuer] = Object.keys(r?.obligations || {}); } catch {} }
    setDisc((d) => ({ ...d, ...out }));
  }, [tokens.filter((t) => !t.extra).map((t) => t.issuer).join(","), tok?.issuer]);

  const findPool = async (t: Token, account?: string): Promise<{ p: PoolInfo; code: string } | null> => {
    for (const code of t.codes) {
      try {
        const r = await request("amm_info", { asset: { currency: code, issuer: t.issuer }, asset2: { currency: NATIVE }, ...(account ? { account } : {}), ledger_index: "validated" });
        const amm = r?.amm; if (!amm) continue;
        const sides = [amm.amount, amm.amount2];
        const tk = sides.find((x: any) => x && typeof x === "object" && x.issuer === t.issuer);
        const nt = sides.find((x: any) => x !== tk);
        const p: PoolInfo = { exists: true, a: amt(tk), b: amt(nt), fee: amm.trading_fee != null ? Number(amm.trading_fee) / 1000 : null, lp: account ? pf(amm.lp_token?.value) : null, lpCur: amm.lp_token, total: null, codes: { a: code, b: NATIVE }, account: amm.account };
        return { p, code };
      } catch (e: any) { if (!e?.code || e.code === "actNotFound" || e.code === "entryNotFound") continue; }
    }
    return null;
  };
  const orderBook = async (code: string) => {
    try {
      const T = tokSpec(code);
      const [a, b] = await Promise.all([request("book_offers", { taker_gets: T, taker_pays: natSpec, limit: 8 }), request("book_offers", { taker_gets: natSpec, taker_pays: T, limit: 8 })]);
      const asks = (a?.offers || []).map((o: any) => { const g = amt(o.TakerGets), p = amt(o.TakerPays); return g && p ? { price: p / g, size: g } : null; }).filter(Boolean);
      const bids = (b?.offers || []).map((o: any) => { const g = amt(o.TakerGets), p = amt(o.TakerPays); return g && p ? { price: g / p, size: p } : null; }).filter(Boolean);
      return { asks, bids };
    } catch { return null; }
  };

  const loadPool = useCallback(async (silent = false) => {
    if (!tok) return;
    if (!silent) setBusy(true);
    const ok = await checkNode();
    if (!ok) { if (!silent) { setPool(NO_POOL); setBook({ asks: [], bids: [] }); } setBusy(false); return; }
    let p = NO_POOL, bk = { asks: [] as any[], bids: [] as any[] }, c: string | null = null;
    const f = await findPool(tok, wallet?.address);
    if (f) {
      p = f.p; c = f.code;
      try { const t = await request("amm_info", { amm_account: p.account, ledger_index: "validated" }); p.total = pf(t?.amm?.lp_token?.value); } catch {}
      bk = (await orderBook(c)) || bk;
    } else {
      for (const code of tok.codes) { const b = await orderBook(code); if (b && (b.asks.length || b.bids.length)) { bk = b; c = code; break; } }
    }
    setPool(p); setBook(bk); setCodes(c ? { t: c } : null); setBusy(false);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tok?.issuer, tok?.sym, tok?.codes.join(","), wallet?.address]);
  useEffect(() => { setFlip(false); }, [ti]);
  useEffect(() => { discover(); }, [discover]);
  useEffect(() => { loadPool(); const i = setInterval(() => loadPool(true), 15000); return () => clearInterval(i); }, [loadPool]);

  const price = pool.a && pool.b ? pool.b / pool.a : (book.asks[0]?.price ?? null); // native per token

  /* ---- balances ---- */
  const [bals, setBals] = useState<Record<string, number>>({});
  const [haveLine, setHaveLine] = useState<Record<string, boolean>>({});
  const [balState, setBalState] = useState<"none" | "live" | "cached">("none");
  const loadBals = useCallback(async () => {
    if (!wallet) { setBals({}); setHaveLine({}); setBalState("none"); return; }
    const cached = readBal(CHAIN.id, wallet.address);
    try {
      const info = await request("account_info", { account: wallet.address, ledger_index: "validated" });
      const nat = Number(info.account_data.Balance) / 1e6;
      const lines: any[] = [];
      let marker: any; let guard = 0;
      do { const r = await request("account_lines", { account: wallet.address, limit: 400, ...(marker ? { marker } : {}) }); lines.push(...(r?.lines || [])); marker = r?.marker; guard++; } while (marker && guard < 5);
      const b: Record<string, number> = { [NATIVE]: nat }; const has: Record<string, boolean> = {};
      const ex: Token[] = [];
      tokens.forEach((t) => { const l = lines.find((x) => x.account === t.issuer && t.codes.includes(x.currency)); b[t.sym] = l ? Number(l.balance) : 0; has[t.sym] = !!l; });
      if (!CHAIN.isLuma) lines.forEach((l) => {
        const nm = decodeCur(l.currency);
        if (/^[A-Za-z0-9._-]{2,12}$/.test(nm) && Number(l.balance) > 0 && !tokens.some((t) => t.issuer === l.account && t.codes.includes(l.currency)) && nm.toUpperCase() !== "XRP" && !ex.some((e) => e.issuer === l.account && e.sym === nm)) ex.push({ sym: nm, issuer: l.account, codes: [l.currency], extra: true });
      });
      ex.length = Math.min(ex.length, 80);
      ex.forEach((e) => { const l = lines.find((x) => x.account === e.issuer && x.currency === e.codes[0]); b[e.sym] = l ? Number(l.balance) : 0; has[e.sym] = true; });
      if (ex.length) setExtra((cur) => { const k = (a: Token[]) => a.map((x) => x.issuer + x.sym).join("|"); return k(cur) === k(ex) ? cur : ex; });
      setBals(b); setHaveLine(has); setBalState("live");
      const tk: Record<string, number> = {}; Object.keys(b).forEach((k) => { if (k !== NATIVE && b[k] > 0) tk[k.toUpperCase()] = b[k]; });
      saveBal(CHAIN.id, wallet.address, { native: nat, love: b["LOVE"] || 0, loveTrust: !!has["LOVE"], tokens: tk, lines });
    } catch (e: any) {
      if (e?.code === "actNotFound") { setBals({ [NATIVE]: 0 }); setHaveLine({}); setBalState("live"); return; }
      if (cached) {
        const b: Record<string, number> = { [NATIVE]: cached.native || 0, LOVE: cached.love || 0 };
        Object.entries(cached.tokens || {}).forEach(([k, v]) => { const t = tokens.find((x) => x.sym.toUpperCase() === k); b[t ? t.sym : k] = v as number; });
        setBals(b); setHaveLine({}); setBalState("cached");
      } else setBalState("none");
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wallet?.address, tokens.map((t) => t.issuer + t.codes.join("")).join(",")]);
  useEffect(() => { loadBals(); const i = setInterval(() => { if (!document.hidden) loadBals(); }, 25000); return () => clearInterval(i); }, [loadBals]);

  /* ---- estimate ---- */
  const nIn = pf(amount) ?? 0;
  const from = flip ? NATIVE : tok.sym, to = flip ? tok.sym : NATIVE;
  const fromBal = wallet && balState !== "none" ? bals[from] ?? 0 : null, toBal = wallet && balState !== "none" ? bals[to] ?? 0 : null;
  const est = useMemo(() => {
    if (!nIn) return null;
    let out: number | null = null, impact: number | null = null, spot: number | null = null, feePaid = 0, depth: number | null = null, route = "Order book";
    if (pool.a && pool.b) {
      const fee = pool.fee != null ? pool.fee / 100 : 0;
      const [x, y] = flip ? [pool.b, pool.a] : [pool.a, pool.b];
      const inn = nIn * (1 - fee); out = (y * inn) / (x + inn);
      spot = y / x; impact = (1 - out / (nIn * spot)) * 100; feePaid = nIn * fee; depth = (nIn / x) * 100; route = "AMM pool + order book (best price)";
    } else if (price) { out = flip ? nIn / price : nIn * price; spot = flip ? 1 / price : price; }
    if (out == null) return null;
    return { out, impact, spot, exec: out / nIn, feePaid, depth, route };
  }, [nIn, pool, flip, price]);
  const reserveKeep = reserve + 0.5;
  const maxIn = () => { if (fromBal == null) return; setAmount(sigFig(flip ? Math.max(0, fromBal - reserveKeep) : fromBal, 10)); };
  const overBal = fromBal != null && nIn > fromBal;
  const canSwap = !!wallet && !!codes && nIn > 0 && !!est && !overBal && online === "online";

  /* ---- signing ---- */
  const submit = async (tx: any): Promise<{ result: string; message: string; hash: string }> =>
    executeWithXrplFailover(async (client) => {
      const full: any = { ...tx, Account: wallet!.address };
      if (NID) full.NetworkID = NID;
      const prepared: any = await client.autofill(full);
      if (prepared.LastLedgerSequence !== undefined) prepared.LastLedgerSequence += 60;
      if (tx.Fee) prepared.Fee = tx.Fee;
      const signed = wallet!.sign(prepared);
      const res: any = await client.request({ command: "submit", tx_blob: signed.tx_blob } as any);
      return { result: res?.result?.engine_result, message: res?.result?.engine_result_message, hash: signed.hash };
    });
  const waitValidated = async (hash: string) => {
    for (let i = 0; i < 20; i++) {
      await new Promise((r) => setTimeout(r, 2000));
      try { const r = await request("tx", { transaction: hash }); if (r?.validated) return r?.meta?.TransactionResult as string; } catch {}
    }
    return null;
  };
  const wire = (code: string | null, v: number, issuer?: string) => (issuer ? { currency: code!, issuer, value: sigFig(v) } : String(Math.floor(v * 1e6)));

  /* ---- swap ---- */
  const [proc, setProc] = useState<Proc | null>(null);
  const [ack, setAck] = useState(false);
  const [review, setReview] = useState(false);
  useEffect(() => { setAck(false); }, [amount, flip, ti, slip]);
  const stepSet = (i: number, s: Step["s"], msg?: string) => setProc((p) => p && { ...p, steps: p.steps.map((x, j) => (j === i ? { ...x, s } : x)), msg: msg ?? p.msg });
  const failAt = (i: number, msg: string) => setProc((p) => p && { ...p, steps: p.steps.map((x, j) => (j === i ? { ...x, s: "err" } : x)), done: true, ok: false, msg });

  const doSwap = async () => {
    if (!wallet || !codes || !est) return;
    setReview(false);
    setProc({ title: `Swap ${fmt(nIn, 4)} ${from} → ${to}`, steps: [{ t: "Check balances & trustline", s: "run" }, { t: "Sign with your wallet", s: "wait" }, { t: `Submit to ${SHORT}`, s: "wait" }, { t: "Confirm on the ledger", s: "wait" }], done: false, ok: false, msg: "" });
    try {
      const before = await (async () => { try { const i = await request("account_info", { account: wallet.address, ledger_index: "validated" }); return { nat: Number(i.account_data.Balance) / 1e6, tok: bals[tok.sym] ?? 0 }; } catch { return null; } })();
      if (!flip) {
        // receiving native: nothing to set up. Paying a token needs the trustline we already hold.
      } else {
        const lines = await request("account_lines", { account: wallet.address, peer: tok.issuer, limit: 400 });
        if (!(lines?.lines || []).some((l: any) => l.currency === codes.t)) {
          stepSet(0, "run", `Adding a trustline for ${tok.sym}`);
          const t = await submit({ TransactionType: "TrustSet", LimitAmount: { currency: codes.t, issuer: tok.issuer, value: "1000000000000" }, Flags: 0x00020000 });
          if (!t.result?.startsWith("tes") && t.result !== "tecDUPLICATE") return failAt(0, `Trustline failed: ${t.result} ${t.message || ""}`);
          await waitValidated(t.hash);
        }
      }
      stepSet(0, "ok"); stepSet(1, "run");
      const minOut = est.out * (1 - Number(slip) / 100);
      const tx: any = { TransactionType: "OfferCreate", Flags: 0x00020000 | 0x00080000, TakerGets: wire(codes.t, nIn, flip ? undefined : tok.issuer), TakerPays: wire(codes.t, minOut, flip ? tok.issuer : undefined) };
      stepSet(1, "ok"); stepSet(2, "run");
      const r = await submit(tx);
      if (!r.result || !(r.result.startsWith("tes") || r.result.startsWith("ter"))) return failAt(2, `${r.result}: ${r.message || "rejected by the node"}`);
      stepSet(2, "ok"); stepSet(3, "run");
      const fin = await waitValidated(r.hash);
      if (fin === "tecKILLED") return failAt(3, "Nothing could be filled at your price limit (the pool price moved or liquidity is thin). Nothing was swapped; raise slippage or try a smaller amount.");
      if (fin === "tesSUCCESS") {
        let note = `Swapped ${fmt(nIn, 4)} ${from} for ${to}.`;
        try {
          const i = await request("account_info", { account: wallet.address, ledger_index: "validated" });
          const lines = await request("account_lines", { account: wallet.address, peer: tok.issuer, limit: 400 });
          const l = (lines?.lines || []).find((x: any) => x.currency === codes.t);
          if (before) {
            const dN = Number(i.account_data.Balance) / 1e6 - before.nat, dT = (l ? Number(l.balance) : 0) - before.tok;
            note = flip ? `Spent ~${fmt(-dN, 6)} ${NATIVE} (incl. fees) and received ${fmt(dT, 6)} ${tok.sym}.` : `Sold ${fmt(-dT, 6)} ${tok.sym} and received ~${fmt(dN, 6)} ${NATIVE} (after fees).`;
          }
        } catch {}
        setProc((p) => p && { ...p, steps: p.steps.map((x) => ({ ...x, s: "ok" as const })), done: true, ok: true, msg: note, hash: r.hash });
        loadBals(); loadPool(true);
      } else if (fin) failAt(3, `Ledger result: ${fin}. No funds were swapped.`);
      else failAt(3, "Not confirmed yet. Check your balance in a moment.");
    } catch (e: any) { failAt(1, e?.message || "Swap failed"); }
  };
  const impactHigh = est?.impact != null && est.impact > 5;
  const impactSevere = est?.impact != null && est.impact > 15;

  /* ---- ecosystem portfolio (prices for every token) ---- */
  const [eco, setEco] = useState<Record<string, { price: number | null; pool: boolean }>>({});
  const [ecoBusy, setEcoBusy] = useState(false);
  const loadEco = useCallback(async () => {
    if (online !== "online") return;
    setEcoBusy(true);
    const out: Record<string, { price: number | null; pool: boolean }> = {};
    await Promise.all(tokens.filter((t) => !t.extra).map(async (t) => { const f = await findPool(t); out[t.sym] = { price: f?.p.a && f.p.b ? f.p.b / f.p.a : null, pool: !!f }; }));
    setEco(out); setEcoBusy(false);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [online, tokens.filter((t) => !t.extra).map((t) => t.issuer + t.codes.join("")).join(",")]);
  useEffect(() => { if (tab === "portfolio") loadEco(); }, [tab, loadEco]);

  /* ---- pool manager ---- */
  const [pm, setPm] = useState<"deposit" | "withdraw" | "create">("deposit");
  const [pa, setPa] = useState(""); const [pb, setPb] = useState(""); const [pfee, setPfee] = useState("0.5");
  const [dep, setDep] = useState<"both" | "A" | "B">("both");
  const [wm, setWm] = useState<"pct" | "lp" | "A" | "B">("pct"); const [pct, setPct] = useState("100"); const [wv, setWv] = useState("");
  useEffect(() => { setPa(""); setPb(""); setWv(""); }, [ti, pm, dep, wm]);
  const share = pool.lp && pool.total ? (pool.lp / pool.total) * 100 : null;
  const ratio = pool.a && pool.b ? pool.b / pool.a : null;
  const onA = (v: string) => { setPa(v); if (pm === "deposit" && dep === "both" && ratio && pf(v)) setPb(sigFig(pf(v)! * ratio, 8)); };
  const onB = (v: string) => { setPb(v); if (pm === "deposit" && dep === "both" && ratio && pf(v)) setPa(sigFig(pf(v)! / ratio, 8)); };
  const pcodes = pool.codes || { a: tok.codes[0], b: NATIVE };
  const runPm = async (title: string, steps: string[], work: (set: (i: number, s: Step["s"]) => void) => Promise<string | void>) => {
    setProc({ title, steps: steps.map((t, i) => ({ t, s: i === 0 ? "run" : "wait" })), done: false, ok: false, msg: "" });
    try {
      const hash = await work((i, s) => stepSet(i, s));
      setProc((p) => p && { ...p, steps: p.steps.map((x) => ({ ...x, s: "ok" as const })), done: true, ok: true, msg: "Done.", hash: hash || undefined });
      loadBals(); loadPool(true);
    } catch (e: any) { setProc((p) => p && { ...p, steps: p.steps.map((x) => (x.s === "run" ? { ...x, s: "err" as const } : x)), done: true, ok: false, msg: e?.message || "Failed" }); }
  };
  const subm = async (tx: any) => { const r = await submit(tx); if (!r.result?.startsWith("tes") && !r.result?.startsWith("ter")) throw new Error(`${r.result}: ${r.message || "rejected by the node"}`); return r.hash; };
  const conf = async (h: string) => { const f = await waitValidated(h); if (f !== "tesSUCCESS") throw new Error(f ? `Ledger result: ${f}` : "Not confirmed yet. Check your balances shortly."); };
  const STEPS = ["Check balances", "Sign with your wallet", `Submit to ${SHORT}`, "Confirm on the ledger"];
  const tokW = (v: number) => ({ currency: pcodes.a, issuer: tok.issuer, value: sigFig(v) });
  const tokS = { currency: pcodes.a, issuer: tok.issuer };
  const doCreate = () => runPm(`Create ${tok.sym}/${NATIVE} pool`, STEPS, async (set) => {
    const va = pf(pa), vb = pf(pb); if (!va || !vb) throw new Error("Enter both amounts.");
    if (!haveLine[tok.sym]) throw new Error(`Add a trustline for ${tok.sym} first (you hold none).`);
    if ((bals[tok.sym] ?? 0) < va || (bals[NATIVE] ?? 0) < vb + reserveKeep) throw new Error("Amount is above your balance (keep a little native coin for fees and reserve).");
    set(0, "ok"); set(1, "run");
    const st = await request("server_state").catch(() => null);
    const resDrops = String(st?.state?.validated_ledger?.reserve_inc ?? 2000000);
    const h = await subm({ TransactionType: "AMMCreate", Amount: tokW(va), Amount2: String(Math.floor(vb * 1e6)), TradingFee: Math.round((pf(pfee) ?? 0.5) * 1000), Fee: resDrops });
    set(1, "ok"); set(2, "ok"); set(3, "run"); await conf(h); return h;
  });
  const doDeposit = () => runPm(`Deposit to ${tok.sym}/${NATIVE}`, STEPS, async (set) => {
    const va = pf(pa), vb = pf(pb);
    if (dep === "both" ? !(va && vb) : dep === "A" ? !va : !vb) throw new Error("Enter an amount.");
    if (((dep !== "B" ? va : 0) ?? 0) > (bals[tok.sym] ?? 0) || ((dep !== "A" ? vb : 0) ?? 0) > (bals[NATIVE] ?? 0)) throw new Error("Amount is above your balance.");
    set(0, "ok"); set(1, "run");
    const tx: any = { TransactionType: "AMMDeposit", Asset: tokS, Asset2: natSpec };
    if (dep === "both") { tx.Amount = tokW(va!); tx.Amount2 = String(Math.floor(vb! * 1e6)); tx.Flags = 0x00100000; }
    else if (dep === "A") { tx.Amount = tokW(va!); tx.Flags = 0x00080000; }
    else { tx.Amount = String(Math.floor(vb! * 1e6)); tx.Flags = 0x00080000; }
    const h = await subm(tx); set(1, "ok"); set(2, "ok"); set(3, "run"); await conf(h); return h;
  });
  const doWithdraw = () => runPm(`Withdraw from ${tok.sym}/${NATIVE}`, STEPS, async (set) => {
    if (!pool.lp || !pool.lpCur) throw new Error("You have no LP tokens in this pool.");
    const lpTok = (v: number) => ({ currency: pool.lpCur.currency, issuer: pool.lpCur.issuer, value: sigFig(v, 12) });
    const tx: any = { TransactionType: "AMMWithdraw", Asset: tokS, Asset2: natSpec };
    const v = pf(wv);
    if (wm === "pct") { const p = Math.min(100, Math.max(0.0001, pf(pct) ?? 100)); if (p >= 100) tx.Flags = 0x00020000; else { tx.Flags = 0x00010000; tx.LPTokenIn = lpTok(pool.lp * (p / 100)); } }
    else if (wm === "lp") { if (!v || v > pool.lp) throw new Error("Enter an LP amount up to your balance."); tx.Flags = 0x00010000; tx.LPTokenIn = lpTok(v); }
    else {
      const mine = (wm === "A" ? pool.a : pool.b)! * ((share ?? 0) / 100);
      if (!v) throw new Error("Enter an amount to receive."); if (v > mine) throw new Error(`That is more than your share of the pool (${fmt(mine, 6)}).`);
      tx.Flags = 0x00080000; tx.Amount = wm === "A" ? tokW(v) : String(Math.floor(v * 1e6));
    }
    set(0, "ok"); set(1, "ok"); set(2, "run");
    const h = await subm(tx); set(2, "ok"); set(3, "run"); await conf(h); return h;
  });
  const field = (label: string, sym: string, val: string, on: (v: string) => void, balText: string, max?: () => void) => (
    <div><label className={`${labelCls} flex justify-between`}><span>{label} · {sym}</span><span className="normal-case tracking-normal" style={MONO}>Balance: {balText}{max && <button type="button" onClick={max} className="text-primary ml-2 cursor-pointer">Max</button>}</span></label>
      <input value={val} onChange={(e) => on(e.target.value)} inputMode="decimal" placeholder="0.0" className={inputCls} style={MONO} /></div>
  );
  const bt = (s: string) => (wallet && balState !== "none" ? fmt(bals[s] ?? 0, 4) : "—");

  /* ---- render ---- */
  const poolState = online === "offline" ? "offline" : pool.exists ? "ok" : "none";
  const goWallet = () => onNavigate?.(AppView.WALLET);
  const bidsRows = (rows: any[], tone: "rose" | "emerald") => Array.from({ length: 6 }, (_, i) => rows[i]).map((r, i) => (
    <div key={i} className={`flex-1 flex items-center justify-between text-xs rounded-md px-2.5 py-1.5 ${tone === "rose" ? "bg-rose-500/[0.10]" : "bg-emerald-500/[0.10]"}`} style={MONO}>
      <span className={tone === "rose" ? "text-rose-400" : "text-emerald-400"}>{r ? fmt(r.price) : "—"}</span><span className="text-zinc-300">{r ? fmt(r.size, 0) : "—"}</span></div>));
  const asks = book.asks.slice(0, 6), bids = book.bids.slice(0, 6);
  const bestAsk = book.asks[0]?.price ?? null, bestBid = book.bids[0]?.price ?? null;
  const spread = bestAsk != null && bestBid != null ? bestAsk - bestBid : null, mid = bestAsk != null && bestBid != null ? (bestAsk + bestBid) / 2 : null;
  const ecoTotal = tokens.reduce((s, t) => s + (bals[t.sym] || 0) * (eco[t.sym]?.price || 0), 0);

  return (
    <div className="space-y-4 pb-10">
      {/* hero */}
      <header className="glass-panel rounded-3xl p-5 md:p-7 flex items-center justify-between gap-5">
        <div className="min-w-0">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full border border-primary/25 text-primary text-[10px] font-extrabold uppercase tracking-[0.22em]" style={tint(0.1)}><ArrowLeftRight className="w-3 h-3" /> {CHAIN.isLuma ? "LUMA Network" : "XRP Ledger"} DEX</div>
          <h2 className="text-4xl md:text-6xl font-black tracking-tight text-white mt-3">Trade &amp; <span className="red-gradient-text">Swap</span></h2>
          <p className="text-zinc-400 text-sm md:text-base mt-2 max-w-2xl">Swap {tok.sym} against {NATIVE} using live {SHORT} pool and order-book data. Swaps are signed with the wallet you connected on the Wallet page.</p>
          <button onClick={goWallet} className="btn-primary mt-4"><WalletIcon className="w-4 h-4" /> {wallet ? "Manage wallet" : "Connect wallet"}</button>
        </div>
        <div className="hidden md:grid w-20 h-20 shrink-0 rounded-3xl place-items-center text-white" style={{ background: "var(--primary-gradient)" }}><ArrowLeftRight className="w-9 h-9" /></div>
      </header>

      {/* stat strip */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        {[["Pair", `${tok.sym}/${NATIVE}`], ["Price", price != null ? `${fmt(price)} ${NATIVE}` : "—"], ["Pool fee", pool.fee != null ? `${pool.fee}%` : "—"], ["Pool", poolState === "ok" ? `${fmt(pool.a, 0)} / ${fmt(pool.b, 2)}` : poolState === "offline" ? "Node offline" : online === "checking" ? "Checking…" : "No pool"]].map(([k, v]) => (
          <div key={k} className="glass-panel rounded-2xl px-4 py-3 min-w-0"><div className="text-[10px] tracking-[0.14em] uppercase font-bold text-zinc-500">{k}</div><div className="text-sm font-semibold text-white mt-1 truncate" style={MONO}>{v}</div></div>
        ))}
      </div>

      <div className="grid gap-4 lg:grid-cols-12 items-stretch">
        {/* order book */}
        <div className="lg:col-span-3 order-2 lg:order-1 flex flex-col gap-3">
          <Panel title="Sells" className="flex-1" icon={<BookOpen className="w-4 h-4 text-rose-400" />} meta={`${tok.sym}/${NATIVE}`}>
            <div className="text-[10px] tracking-[0.14em] uppercase font-bold text-zinc-500 mb-1.5 flex justify-between"><span>Price ({NATIVE})</span><span>Size ({tok.sym})</span></div>
            <div className="flex flex-col gap-1 flex-1">{bidsRows([...Array(6 - asks.length).fill(undefined), ...[...asks].reverse()], "rose")}</div>
          </Panel>
          <div className="glass-panel rounded-2xl px-4 py-3 shrink-0">
            <div className="text-[10px] tracking-[0.14em] uppercase font-bold text-zinc-500 mb-1.5">Spread</div>
            <div className="grid grid-cols-2 gap-x-3 gap-y-1 text-xs" style={MONO}>
              <span className="text-zinc-500">Best sell</span><span className="text-rose-400 text-right">{bestAsk != null ? fmt(bestAsk) : "—"}</span>
              <span className="text-zinc-500">Best buy</span><span className="text-emerald-400 text-right">{bestBid != null ? fmt(bestBid) : "—"}</span>
              <span className="text-zinc-500">Spread</span><span className="text-white text-right">{spread != null ? `${fmt(spread)} (${mid ? ((spread / mid) * 100).toFixed(2) : "0"}%)` : "—"}</span>
              <span className="text-zinc-500">Pool / mid</span><span className="text-white text-right">{price != null ? fmt(price) : "—"}</span>
            </div>
          </div>
          <Panel title="Buys" className="flex-1" icon={<BookOpen className="w-4 h-4 text-emerald-400" />} meta={`${tok.sym}/${NATIVE}`}>
            <div className="flex flex-col gap-1 flex-1">{bidsRows(bids, "emerald")}</div>
            {!bids.length && <p className="text-[11px] text-zinc-500 mt-2">No open buy offers yet. Swaps still fill from the AMM pool.</p>}
          </Panel>
        </div>

        {/* swap */}
        <div className="lg:col-span-6 order-1 lg:order-2 flex flex-col">
          <Panel title="Swap" className="flex-1" icon={<ArrowDownUp className="w-4 h-4 text-primary" />} meta={SHORT}>
            <div className="space-y-3">
              <div className="flex gap-1.5 flex-nowrap overflow-x-auto">{tokens.map((t, i) => ({ t, i })).filter(({ t, i }) => !t.extra || i === ti).map(({ t, i }) => (
                <button key={t.sym + t.issuer} onClick={() => setTi(i)} style={i === ti ? tint(0.16) : undefined} title={`${t.sym}/${NATIVE}`} className={`flex-1 min-w-0 truncate px-2 py-1.5 rounded-lg text-[11px] font-extrabold border cursor-pointer ${i === ti ? "text-white border-primary" : "text-zinc-400 border-white/10 hover:text-white"}`}>{t.sym}</button>))}</div>
              <div className="rounded-xl border border-white/[0.07] bg-white/[0.03] p-3 flex items-center justify-between gap-2 text-xs">
                {wallet ? (<><div className="min-w-0"><div className="text-[10px] tracking-[0.14em] uppercase font-bold text-zinc-500">Connected wallet{balState === "cached" ? " · last known balances" : ""}</div><div className="text-white truncate" style={MONO}>{shownAddr.slice(0, 7)}…{shownAddr.slice(-5)}</div></div>
                  {wallets.length > 1 && <select value={seed || ""} onChange={(e) => pickWallet(e.target.value)} className="bg-transparent text-zinc-300 text-xs border border-white/10 rounded-lg px-2 py-1">{wallets.map((w2) => <option key={w2.address} value={w2.seed} className="bg-black">{w2.address.slice(0, 6)}…{w2.address.slice(-4)}</option>)}</select>}</>)
                  : (<><span className="text-zinc-400">No wallet connected</span><button onClick={goWallet} className="btn-primary !py-1.5 !px-3 !text-xs">Open Wallet</button></>)}
              </div>
              <div>
                <label className={`${labelCls} flex justify-between`}><span>You pay · {from}</span><span className="normal-case tracking-normal">Balance: <button onClick={maxIn} className="text-primary font-bold cursor-pointer" style={MONO}>{bt(from)}</button></span></label>
                <div className="relative"><input value={amount} onChange={(e) => setAmount(e.target.value)} inputMode="decimal" className={`${inputCls} pr-16`} style={MONO} /><button onClick={maxIn} className="absolute right-2 top-1/2 -translate-y-1/2 text-[10px] font-extrabold tracking-widest text-primary px-2 py-1 rounded-md border border-primary/30 cursor-pointer">MAX</button></div>
                {overBal && <p className="text-[11px] text-rose-400 mt-1">Amount is above your balance.</p>}
              </div>
              <div className="flex justify-center"><button onClick={() => setFlip(!flip)} className="w-10 h-10 rounded-xl grid place-items-center border border-white/20 bg-white/10 hover:bg-white/15 cursor-pointer" title="Flip"><ArrowDownUp size={16} color="#ffffff" /></button></div>
              <div>
                <label className={`${labelCls} flex justify-between`}><span>You receive (est.) · {to}</span><span className="normal-case tracking-normal" style={MONO}>Balance: {bt(to)}</span></label>
                <div className={`${inputCls} font-semibold`} style={MONO}>{est ? fmt(est.out) : "—"}</div>
              </div>
              <div className="text-xs text-zinc-500 space-y-1.5 rounded-xl border border-white/[0.06] bg-white/[0.02] p-3">
                <div className="flex justify-between items-center"><span>Slippage</span><div className="w-52"><Seg options={[{ id: "0.5", label: "0.5%" }, { id: "1", label: "1%" }, { id: "3", label: "3%" }]} value={slip} onChange={setSlip} /></div></div>
                {([
                  ["Expected received", est ? `${fmt(est.out)} ${to}` : "—"],
                  ["Min received", est ? `${fmt(est.out * (1 - Number(slip) / 100))} ${to}` : "—"],
                  ["Spot price", est?.spot != null ? `1 ${from} = ${fmt(est.spot)} ${to}` : "—"],
                  ["Execution price", est ? `1 ${from} = ${fmt(est.exec)} ${to}` : "—"],
                  ["Price impact", est?.impact != null ? `${est.impact.toFixed(3)}%` : "—"],
                  ["Pool fee paid", est && pool.fee != null ? `${fmt(est.feePaid, 6)} ${from} (${pool.fee}%)` : "—"],
                  ["Share of pool", est?.depth != null ? `${est.depth.toFixed(3)}%` : "—"],
                  ["Network fee", `~0.00001 ${NATIVE}`],
                  ["Route", est?.route ?? "—"],
                ] as [string, string][]).map(([k, v]) => (
                  <div key={k} className="flex justify-between gap-3"><span>{k}</span><span className={`text-right ${k === "Price impact" && est?.impact != null && est.impact > 3 ? "text-rose-400" : "text-zinc-300"}`} style={MONO}>{v}</span></div>))}
                {!pool.exists && online === "online" && !book.asks.length && !book.bids.length && <div className="text-amber-400 pt-1">No {tok.sym}/{NATIVE} pool or order-book offers on {SHORT} yet, so there is no price. Create the pool below.</div>}
                {est?.impact != null && est.impact > 3 && <div className="text-rose-400">High price impact — the pool is thin for this size. Consider a smaller amount.</div>}
                {est && nIn > 0 && Number(slip) + 0.05 < (est.impact ?? 0) && <div className="text-amber-400">Your slippage is below the price impact, so this swap would likely be refused.</div>}
              </div>
              <button onClick={() => setReview(true)} disabled={!canSwap} className="btn-primary w-full disabled:opacity-40"><ArrowLeftRight className="w-4 h-4" /> {!wallet ? "Connect a wallet" : online === "offline" ? `${SHORT} node offline` : !codes ? "No liquidity route" : "Review swap"}</button>
              <p className="text-[11px] text-zinc-500">Signed locally with your Wallet-page key and submitted straight to {SHORT}. Estimates move with the pool.</p>
            </div>
          </Panel>
        </div>

        {/* right: two tabs */}
        <div className="lg:col-span-3 order-3 flex flex-col lg:relative lg:min-h-[36rem]">
          <Panel title={tab === "pool" ? "Liquidity pool" : tab === "portfolio" ? "Ecosystem portfolio" : "My tokens"} className="flex-1 lg:absolute lg:inset-0 lg:overflow-hidden" icon={tab === "pool" ? <Droplets className="w-4 h-4 text-primary" /> : <PieChart className="w-4 h-4 text-primary" />}
            meta={tab === "pool" ? (busy ? "Loading" : pool.exists ? "AMM live" : online === "offline" ? "Offline" : "No AMM") : tab === "mine" ? `${tokens.filter((t) => t.extra).length} held` : ecoBusy ? "Loading" : SHORT}>
            <div className="mb-3"><Seg options={[{ id: "pool", label: "Pool" }, { id: "portfolio", label: "Ecosystem" }, { id: "mine", label: "Wallet" }]} value={tab} onChange={(v) => setTab(v as any)} /></div>
            {tab === "pool" ? (<>
              <div className="grid grid-cols-2 lg:grid-cols-1 gap-2.5 flex-1 min-h-0 overflow-y-auto pr-1 content-start">
                {(() => { const tiles: [string, string, boolean][] = [
                  [`Pool ${tok.sym}`, fmt(pool.a, 2), false], [`Pool ${NATIVE}`, fmt(pool.b, 2), true],
                  ["Your LP tokens", wallet ? fmt(pool.lp ?? 0, 6) : "Connect wallet", false], ["Your pool share", share != null ? `${share.toFixed(share < 0.01 ? 4 : 2)}%` : wallet ? "0%" : "—", false],
                  ["Your position", share != null && pool.a != null && pool.b != null ? `${fmt(pool.a * share / 100, 2)} ${tok.sym} + ${fmt(pool.b * share / 100, 2)} ${NATIVE}` : "—", false],
                  ["Total LP tokens", fmt(pool.total ?? null, 2), false], ["Trading fee", pool.fee != null ? `${pool.fee}%` : "—", false]];
                  return tiles.map(([k, v, g], i) => (<div key={k} className={`rounded-xl bg-white/[0.03] border border-white/[0.06] px-3 py-2.5 min-w-0 ${i === 4 ? "col-span-2 lg:col-span-1" : ""}`}><div className="text-[10px] tracking-[0.12em] uppercase font-bold text-zinc-500 truncate">{k}</div><div className={`text-sm font-extrabold mt-0.5 break-words ${g ? "red-gradient-text" : "text-white"}`} style={MONO}>{v}</div></div>)); })()}
              </div>
              {!pool.exists && <p className="text-xs text-zinc-500 mt-3 text-center shrink-0">{online === "offline" ? "The node is offline, so live pool data can’t load." : `No ${tok.sym}/${NATIVE} AMM pool found on ${SHORT} yet.`}</p>}
            </>) : tab === "mine" ? (
              <div className="flex flex-col gap-2 flex-1 min-h-0">
                <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search your tokens…" className={`${inputCls} !py-2 !text-xs`} />
                <div className="flex flex-col gap-2 flex-1 min-h-0 max-h-[32rem] lg:max-h-none overflow-y-auto pr-1">
                  {(() => { const rows = tokens.map((t, i) => ({ t, i })).filter(({ t }) => t.extra && t.sym.toLowerCase().includes(q.trim().toLowerCase())).sort((a, b) => (bals[b.t.sym] || 0) - (bals[a.t.sym] || 0));
                    if (!wallet) return <p className="text-xs text-zinc-500 text-center py-6">Connect a wallet to see the tokens you hold.</p>;
                    if (!rows.length) return <p className="text-xs text-zinc-500 text-center py-6">{CHAIN.isLuma ? "Other LUMA tokens appear in the Ecosystem tab." : q ? "No tokens match." : "No other tokens with a balance in this wallet."}</p>;
                    return rows.map(({ t, i }) => (
                      <button key={t.sym + t.issuer} onClick={() => { setTi(i); setTab("pool"); window.scrollTo({ top: 0, behavior: "smooth" }); }} className={`text-left rounded-xl border px-3 py-2.5 flex items-center justify-between gap-2 cursor-pointer hover:border-primary/50 ${i === ti ? "border-primary" : "border-white/[0.06]"}`} style={i === ti ? tint(0.12) : { background: "rgba(255,255,255,0.03)" }}>
                        <div className="flex items-center gap-2.5 min-w-0"><div className="w-8 h-8 rounded-full grid place-items-center text-[11px] font-black text-white shrink-0" style={{ background: "var(--primary-gradient)" }}>{t.sym.slice(0, 2).toUpperCase()}</div>
                          <div className="min-w-0"><div className="text-xs font-extrabold text-white truncate">{t.sym}</div><div className="text-[10px] text-zinc-500 truncate" style={MONO}>{t.issuer.slice(0, 6)}…{t.issuer.slice(-4)}</div></div></div>
                        <div className="text-right shrink-0"><div className="text-sm font-bold text-white" style={MONO}>{fmt(bals[t.sym] ?? 0, 4)}</div><div className="text-[10px] text-primary font-bold">Trade →</div></div>
                      </button>)); })()}
                </div>
              </div>
            ) : (
              <div className="flex flex-col gap-2 flex-1 min-h-0 max-h-[32rem] lg:max-h-none overflow-y-auto pr-1">
                <div className="rounded-xl border border-white/[0.06] px-3 py-2.5" style={tint(0.08)}>
                  <div className="text-[10px] tracking-[0.12em] uppercase font-bold text-zinc-500">Total value{wallet ? "" : " · connect a wallet"}</div>
                  <div className="text-base font-extrabold text-white mt-0.5" style={MONO}>{wallet && balState !== "none" && Object.keys(eco).length ? `${fmt(ecoTotal + (bals[NATIVE] || 0), 4)} ${NATIVE}` : "—"}</div>
                  <div className="text-[10px] text-zinc-500 mt-0.5">{NATIVE} balance + tokens priced from their {NATIVE} pools</div>
                </div>
                <div className="rounded-xl bg-white/[0.03] border border-white/[0.06] px-3 py-2.5 flex items-center justify-between gap-2">
                  <div><div className="text-xs font-extrabold text-white">{NATIVE}</div><div className="text-[10px] text-zinc-500">native coin</div></div>
                  <div className="text-sm font-bold text-white" style={MONO}>{bt(NATIVE)}</div>
                </div>
                {tokens.map((t, i) => ({ t, i })).filter(({ t }) => !t.extra).map(({ t, i }) => {
                  const e = eco[t.sym]; const b = bals[t.sym] ?? 0; const has = haveLine[t.sym];
                  return (
                    <div key={t.sym + t.issuer} className="rounded-xl bg-white/[0.03] border border-white/[0.06] px-3 py-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <div className="min-w-0"><div className="text-xs font-extrabold text-white truncate">{t.sym}</div>
                          <div className="text-[10px] text-zinc-500" style={MONO}>{e?.price != null ? `${fmt(e.price, 6)} ${NATIVE}` : e ? "No pool" : "—"}</div></div>
                        <div className="text-right"><div className="text-sm font-bold text-white" style={MONO}>{wallet && balState !== "none" ? fmt(b, 4) : "—"}</div>
                          <div className="text-[10px] text-zinc-500" style={MONO}>{wallet && e?.price != null ? `≈ ${fmt(b * e.price, 4)} ${NATIVE}` : "—"}</div></div>
                      </div>
                      <div className="flex items-center justify-between gap-2 mt-2">
                        <span className={`text-[10px] font-bold ${wallet && balState === "live" ? (has ? "text-emerald-400" : "text-zinc-500") : "text-zinc-600"}`}>{wallet && balState === "live" ? (has ? "Trustline set" : "No trustline") : ""}</span>
                        <button onClick={() => { setTi(i); setTab("pool"); window.scrollTo({ top: 0, behavior: "smooth" }); }} className="btn-ghost !py-1 !px-3 !text-[11px]">Trade</button>
                      </div>
                    </div>);
                })}
              </div>
            )}
            <button onClick={() => { loadPool(); loadBals(); if (tab === "portfolio") loadEco(); }} className="btn-ghost mt-4 shrink-0"><RefreshCw className={`w-4 h-4 ${busy || ecoBusy ? "animate-spin" : ""}`} /> Refresh</button>
          </Panel>
        </div>
      </div>

      {/* full order book */}
      <div className="grid gap-4 md:grid-cols-2">
        {([["Sells · asks selling " + tok.sym, book.asks, "text-rose-400"], ["Buys · bids buying " + tok.sym, book.bids, "text-emerald-400"]] as const).map(([t, rows, c]) => (
          <Panel key={t} title={t} icon={<BookOpen className="w-4 h-4 text-primary" />} meta={`${tok.sym}/${NATIVE}`}>
            {rows.length === 0 ? <p className="text-xs text-zinc-600 py-4">No open offers.</p> : (
              <div className="space-y-1">{rows.map((r: any, i: number) => (
                <div key={i} className="flex justify-between text-xs rounded-lg bg-white/[0.03] px-3 py-1.5" style={MONO}><span className={c}>{fmt(r.price)}</span><span className="text-zinc-300">{fmt(r.size, 2)}</span></div>))}</div>
            )}
          </Panel>))}
      </div>

      {/* liquidity pools manager */}
      <Panel title="Liquidity pools" icon={<Droplets className="w-4 h-4 text-primary" />} meta={busy ? "Loading" : pool.exists ? "AMM live" : online === "online" ? "No pool yet" : "Node offline"}>
        <div className="flex gap-1.5 flex-nowrap overflow-x-auto mb-4">{tokens.map((t, i) => ({ t, i })).filter(({ t, i }) => !t.extra || i === ti).map(({ t, i }) => (
          <button key={t.sym + t.issuer} onClick={() => setTi(i)} style={i === ti ? tint(0.16) : undefined} title={`${t.sym}/${NATIVE}`} className={`flex-1 min-w-0 truncate px-2 py-1.5 rounded-lg text-[11px] font-extrabold border cursor-pointer ${i === ti ? "text-white border-primary" : "text-zinc-400 border-white/10 hover:text-white"}`}>{t.sym}</button>))}</div>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-4">
          {[[`Pool ${tok.sym}`, pool.exists ? fmt(pool.a, 2) : "—"], [`Pool ${NATIVE}`, pool.exists ? fmt(pool.b, 2) : "—"], ["Trading fee", pool.fee != null ? `${pool.fee}%` : "—"], ["Pool price", ratio ? `1 ${tok.sym} = ${fmt(ratio, 6)} ${NATIVE}` : "—"],
            ["Your LP tokens", wallet && pool.exists ? fmt(pool.lp ?? 0, 6) : "—"], ["Total LP tokens", pool.exists ? fmt(pool.total, 4) : "—"], ["Your share", share != null ? `${share.toFixed(share < 0.01 ? 4 : 2)}%` : pool.exists && wallet ? "0%" : "—"],
            ["Your position", share != null && pool.a != null && pool.b != null ? `${fmt(pool.a * share / 100, 3)} ${tok.sym} + ${fmt(pool.b * share / 100, 3)} ${NATIVE}` : "—"]].map(([k, v]) => (
            <div key={k} className="rounded-xl bg-white/[0.03] border border-white/[0.06] p-3 min-w-0"><div className="text-[10px] tracking-[0.14em] uppercase font-bold text-zinc-500">{k}</div><div className="text-sm font-extrabold text-white mt-1 break-words" style={MONO}>{v}</div></div>))}
        </div>
        <Seg options={pool.exists ? [{ id: "deposit", label: "Deposit" }, { id: "withdraw", label: "Withdraw" }] : [{ id: "create", label: "Create pool" }]} value={pool.exists ? (pm === "create" ? "deposit" : pm) : "create"} onChange={(v) => setPm(v as any)} />
        <div className="mt-4 space-y-3">
          {!pool.exists && wallet && online === "online" && (<>
            <p className="text-xs text-zinc-400">No {tok.sym}/{NATIVE} pool exists on {SHORT}. Create it by depositing both assets; the ratio you enter sets the starting price. A creation fee (one owner reserve) is burned.</p>
            {field("Amount", tok.sym, pa, onA, bt(tok.sym))}
            {field("Amount", NATIVE, pb, onB, bt(NATIVE))}
            <div><label className={labelCls}>Trading fee %</label><input value={pfee} onChange={(e) => setPfee(e.target.value)} className={inputCls} style={MONO} /></div>
            {pf(pa) && pf(pb) && <p className="text-xs text-zinc-500" style={MONO}>Starting price: 1 {tok.sym} = {fmt(pf(pb)! / pf(pa)!)} {NATIVE}</p>}
            <button onClick={doCreate} className="btn-primary w-full"><Layers className="w-4 h-4" /> Create pool</button>
          </>)}
          {pool.exists && wallet && (pm === "withdraw" ? (<>
            <p className="text-xs text-zinc-400">Your LP tokens: <span className="text-white" style={MONO}>{fmt(pool.lp ?? 0, 6)}</span></p>
            <Seg options={[{ id: "pct", label: "% of LP" }, { id: "lp", label: "LP amount" }, { id: "A", label: `Get ${tok.sym}` }, { id: "B", label: `Get ${NATIVE}` }]} value={wm} onChange={(v) => setWm(v as any)} />
            {wm === "pct" ? (<div className="space-y-2"><Seg options={[{ id: "25", label: "25%" }, { id: "50", label: "50%" }, { id: "75", label: "75%" }, { id: "100", label: "All" }]} value={["25", "50", "75", "100"].includes(pct) ? pct : ""} onChange={setPct} />
              <div><label className={labelCls}>Custom percent</label><input value={pct} onChange={(e) => setPct(e.target.value)} inputMode="decimal" className={inputCls} style={MONO} /></div>
              {pool.lp && share != null ? <p className="text-xs text-zinc-500" style={MONO}>≈ {fmt(pool.a! * (share / 100) * (Math.min(100, pf(pct) ?? 0) / 100), 6)} {tok.sym} + {fmt(pool.b! * (share / 100) * (Math.min(100, pf(pct) ?? 0) / 100), 6)} {NATIVE}</p> : null}</div>)
              : wm === "lp" ? (<div><label className={`${labelCls} flex justify-between`}><span>LP tokens to burn</span><button type="button" className="text-primary normal-case tracking-normal cursor-pointer" onClick={() => setWv(sigFig(pool.lp ?? 0, 12))}>Max</button></label><input value={wv} onChange={(e) => setWv(e.target.value)} inputMode="decimal" placeholder="0.0" className={inputCls} style={MONO} /></div>)
              : (() => { const sym = wm === "A" ? tok.sym : NATIVE; const mine = share != null ? (wm === "A" ? pool.a! : pool.b!) * (share / 100) : 0; return (<div><label className={`${labelCls} flex justify-between`}><span>Receive only {sym}</span><button type="button" className="text-primary normal-case tracking-normal cursor-pointer" onClick={() => setWv(sigFig(mine * 0.98, 8))}>Max</button></label><input value={wv} onChange={(e) => setWv(e.target.value)} inputMode="decimal" placeholder="0.0" className={inputCls} style={MONO} /><p className="text-xs text-zinc-500 mt-1">Your share is worth up to ~{fmt(mine, 6)} {sym}. Single-asset exits pay the pool fee.</p></div>); })()}
            <button onClick={doWithdraw} disabled={!pool.lp} className="btn-primary w-full disabled:opacity-40"><Minus className="w-4 h-4" /> Withdraw</button>
          </>) : (<>
            <Seg options={[{ id: "both", label: "Both assets" }, { id: "A", label: `${tok.sym} only` }, { id: "B", label: `${NATIVE} only` }]} value={dep} onChange={(v) => setDep(v as any)} />
            <p className="text-xs text-zinc-400">{dep === "both" ? `Type any amount; the other side fills at the pool ratio${ratio ? ` (1 ${tok.sym} = ${fmt(ratio)} ${NATIVE})` : ""} and you can edit it.` : "A single-asset deposit pays the pool fee on the part that is swapped internally."}</p>
            {dep !== "B" && field("Amount", tok.sym, pa, onA, bt(tok.sym), () => onA(sigFig(bals[tok.sym] ?? 0, 8)))}
            {dep !== "A" && field("Amount", NATIVE, pb, onB, bt(NATIVE), () => onB(sigFig(Math.max(0, (bals[NATIVE] ?? 0) - reserveKeep), 8)))}
            <button onClick={doDeposit} className="btn-primary w-full"><Plus className="w-4 h-4" /> Deposit</button>
          </>))}
          {!wallet && <p className="text-sm text-zinc-400 text-center py-3">Connect a wallet on the Wallet page to create, deposit or withdraw.</p>}
          {online === "offline" && <p className="text-sm text-zinc-500 text-center py-2">Can’t reach a {SHORT} node right now, so pools can’t be managed.</p>}
        </div>
      </Panel>

      {/* review pop-up with estimates */}
      {review && est && createPortal(
        <div className="fixed inset-0 z-[300] flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm" onClick={() => setReview(false)}>
          <div className="glass-panel rounded-3xl p-6 w-full max-w-md max-h-[90dvh] overflow-y-auto" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-start justify-between"><div><h3 className="text-xl font-black text-white">Review swap</h3><p className="text-xs text-zinc-500 mt-0.5">on {CHAIN.isLuma ? "LUMA Network" : "XRP Ledger"}</p></div><button onClick={() => setReview(false)} className="text-zinc-500 hover:text-white cursor-pointer"><X size={18} /></button></div>
            <div className="mt-4 rounded-2xl bg-white/[0.04] border border-white/[0.07] p-4 space-y-3">
              <div className="flex justify-between items-baseline"><span className="text-xs text-zinc-500">You pay</span><span className="text-lg font-black text-white" style={MONO}>{fmt(nIn, 6)} {from}</span></div>
              <div className="flex justify-between items-baseline"><span className="text-xs text-zinc-500">You receive (est.)</span><span className="text-lg font-black text-emerald-400" style={MONO}>~{fmt(est.out)} {to}</span></div>
            </div>
            <div className="mt-3 text-xs text-zinc-500 space-y-1.5">
              {([["Minimum received", `${fmt(est.out * (1 - Number(slip) / 100))} ${to}`], ["Execution price", `1 ${from} = ${fmt(est.exec)} ${to}`], ["Price impact", est.impact != null ? `${est.impact.toFixed(3)}%` : "—"], ["Pool fee", pool.fee != null ? `${pool.fee}% (${fmt(est.feePaid, 6)} ${from})` : "—"], ["Slippage limit", `${slip}%`], ["Network fee", `~0.00001 ${NATIVE}`], ["Route", est.route]] as [string, string][]).map(([k, v]) => (
                <div key={k} className="flex justify-between gap-3"><span>{k}</span><span className="text-zinc-300 text-right" style={MONO}>{v}</span></div>))}
            </div>
            {impactHigh && <div className="mt-3 rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-300">This swap moves the pool price by {est.impact!.toFixed(1)}%. You will get a much worse price than the quote shows.{impactSevere && <label className="flex items-center gap-2 mt-2 cursor-pointer"><input type="checkbox" checked={ack} onChange={(e) => setAck(e.target.checked)} /> I understand and want to swap anyway</label>}</div>}
            <div className="grid grid-cols-2 gap-3 mt-5">
              <button onClick={() => setReview(false)} className="btn-ghost">Cancel</button>
              <button onClick={doSwap} disabled={impactSevere && !ack} className="btn-primary disabled:opacity-40">Confirm swap</button>
            </div>
          </div>
        </div>, document.body)}
      {proc && <ProcModal proc={proc} sub={proc.title} onClose={() => setProc(null)} />}
    </div>
  );
};

export default TradeSwap;
