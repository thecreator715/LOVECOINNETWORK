import React, { useEffect, useState } from 'react';
import {
  Activity, ArrowRightLeft, Blocks, Boxes, Clock, Cpu, ExternalLink, Fuel, Globe2, Layers,
  Network, Plug, RefreshCw, ServerCog, ShieldCheck, Sparkles, Terminal, Wallet, Zap,
} from 'lucide-react';
import { AppView } from '../types';
import {
  LUMA_GENESIS_WALLET, LUMA_TOKENS, LUMA_DEFAULT_WSS, NETWORKS, formatUptime, useNetwork,
} from '../services/network';
import HeroScene from './HeroScene';
import { BrandMark, CopyField, LiveDot, PageHeader, SectionTitle, Stat } from './ui';

const BRIDGE_LANES = [
  { luma: 'USD', xrpl: 'RLUSD', note: '1:1' },
  { luma: 'XRPZ', xrpl: 'XRP', note: '1:1' },
  { luma: 'MAGIC', xrpl: 'MAGIC', note: '1:1' },
  { luma: 'MINT', xrpl: 'MINT', note: '1:1' },
  { luma: 'BONSAI', xrpl: 'BONSAI', note: 'Issuer r3TWS5…wjUyu' },
  { luma: 'LOVE', xrpl: 'LOVE', note: `XRPL issuer ${NETWORKS.XRPL.loveIssuer.slice(0, 7)}…${NETWORKS.XRPL.loveIssuer.slice(-5)}` },
];

const LumaNetwork: React.FC<{ onNavigate: (v: AppView) => void }> = ({ onNavigate }) => {
  const { stats, network, setNetwork, lumaEndpoint, setLumaEndpoint, reconnect } = useNetwork();
  const [draft, setDraft] = useState(lumaEndpoint);
  const [, force] = useState(0);
  useEffect(() => setDraft(lumaEndpoint), [lumaEndpoint]);
  // re-render each second so "closed Ns ago" stays truthful without refetching anything
  useEffect(() => { const t = setInterval(() => force(n => n + 1), 1000); return () => clearInterval(t); }, []);

  // Stats on this page always describe LUMA: if the app is in XRPL mode the shared connection is XRPL,
  // so only use them when LUMA is the active network.
  const live = network === 'LUMA' ? stats : null;
  const ago = live?.lastCloseAt ? Math.max(0, Math.round((Date.now() - live.lastCloseAt) / 1000)) : null;
  const fmt = (n: number | null | undefined, d = 0) => (n == null ? '—' : n.toLocaleString(undefined, { maximumFractionDigits: d }));
  const dotState = live ? live.status : 'connecting';

  const apply = () => {
    const v = draft.trim();
    if (/^wss?:\/\/.+/.test(v)) setLumaEndpoint(v);
  };

  const snippet = `// JSON-RPC over WebSocket — same commands as rippled
const ws = new WebSocket("${lumaEndpoint}");
ws.onopen = () => ws.send(JSON.stringify({ id: 1, command: "server_info" }));
ws.onmessage = (e) => console.log(JSON.parse(e.data).result.info);`;

  return (
    <div data-keep-chain className="space-y-14 pb-24">
      {/* HERO */}
      <section className="relative">
        <div className="grid lg:grid-cols-[1.25fr_1fr] gap-10 items-center">
          <div>
            <PageHeader
              eyebrow={<><Sparkles size={12} /> A product by BONSAI</>}
              title={<>The <span className="red-gradient-text">LUMA</span> Network</>}
              subtitle="An XRPL-protocol chain with its own native token, three-to-five second ledgers and minimal fees. Run it, bridge to it and build on it — alongside the XRP Ledger."
              actions={
                <>
                  {network !== 'LUMA' ? (
                    <button onClick={() => setNetwork('LUMA')} className="btn-primary cursor-pointer"><Zap size={15} /> Switch app to LUMA</button>
                  ) : (
                    <a href={NETWORKS.LUMA.walletUrl} target="_blank" rel="noreferrer" className="btn-primary"><Wallet size={15} /> Open Starsky wallet</a>
                  )}
                  <a href={NETWORKS.LUMA.explorer} target="_blank" rel="noreferrer" className="btn-ghost"><Globe2 size={15} /> LUMA Scan <ExternalLink size={13} /></a>
                </>
              }
            />
          </div>

          <div className="relative h-[320px] sm:h-[400px] rise rise-2"><HeroScene className="absolute inset-0" /></div>
        </div>
      </section>

      {/* LIVE LEDGER */}
      <section className="rise rise-2 space-y-4">
        <SectionTitle
          kicker="Live from the node"
          icon={<Activity size={18} />}
          title="Ledger status"
          right={
            <div className="flex items-center gap-3">
              <div className="flex items-center gap-2 text-xs font-bold text-zinc-300">
                <LiveDot state={dotState as any} />
                {network !== 'LUMA' ? 'Switch to LUMA to connect' : live?.status === 'online' ? 'Connected' : live?.status === 'offline' ? 'Node unreachable' : 'Connecting…'}
              </div>
              <button onClick={reconnect} className="w-9 h-9 rounded-xl bg-white/5 border border-white/10 flex items-center justify-center text-zinc-300 hover:text-white cursor-pointer" aria-label="Reconnect"><RefreshCw size={14} /></button>
            </div>
          }
        />

        {network !== 'LUMA' ? (
          <div className="surface p-8 text-center">
            <p className="text-zinc-400 text-sm mb-5">Live LUMA ledger data streams in when the app is on the LUMA network. No placeholder numbers are shown.</p>
            <button onClick={() => setNetwork('LUMA')} className="btn-primary cursor-pointer"><Zap size={15} /> Connect to LUMA</button>
          </div>
        ) : (
          <>
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              <Stat label="Validated ledger" value={live?.ledgerIndex != null ? `#${fmt(live.ledgerIndex)}` : '—'} hint={ago != null ? `closed ${ago}s ago` : 'waiting for the next close'} icon={<Layers size={16} />} />
              <Stat label="Avg close time" value={live?.avgCloseSeconds != null ? `${live.avgCloseSeconds.toFixed(1)}s` : '—'} hint="measured from the live stream" icon={<Clock size={16} />} />
              <Stat label="Base fee" value={live?.baseFee != null ? `${live.baseFee} LUMA` : '—'} hint="per transaction" icon={<Fuel size={16} />} />
              <Stat label="Account reserve" value={live?.reserveBase != null ? `${live.reserveBase} LUMA` : '—'} hint={live?.reserveInc != null ? `+${live.reserveInc} per object` : undefined} icon={<ShieldCheck size={16} />} />
            </div>
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mt-4">
              <Stat label="Server state" value={live?.serverState ?? '—'} icon={<Cpu size={16} />} />
              <Stat label="Peers" value={live?.peers != null ? fmt(live.peers) : '—'} icon={<Network size={16} />} />
              <Stat label="Uptime" value={formatUptime(live?.uptime ?? null)} icon={<Activity size={16} />} />
              <Stat label="Latency" value={live?.latencyMs != null ? `${live.latencyMs} ms` : '—'} hint={live?.build ? `build ${live.build}` : undefined} icon={<Zap size={16} />} />
            </div>
            {live?.status === 'offline' && (
              <div className="mt-4 rounded-2xl border border-amber-500/30 bg-amber-500/10 text-amber-200 text-[13px] px-5 py-4 leading-relaxed">
                Couldn't reach <span className="mono">{live.endpoint}</span>. The node may be asleep or the tunnel is down — the app keeps retrying automatically. You can point it at another node below.
              </div>
            )}
          </>
        )}
      </section>

      {/* NETWORK FACTS */}
      <section className="rise rise-3">
        <SectionTitle kicker="Protocol" icon={<Blocks size={18} />} title="Network at a glance" />
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[
            { k: 'Native token', v: 'LUMA', s: 'Genesis supply 10,000,000,000', i: <Sparkles size={16} /> },
            { k: 'Ledger close', v: '3–5 seconds', s: 'Minimal fees', i: <Clock size={16} /> },
            { k: 'Networks', v: 'Mainnet + Testnet', s: 'Ports 4242 · 4243', i: <Layers size={16} /> },
            { k: 'Addresses', v: 'L-prefixed', s: 'Own address format', i: <Wallet size={16} /> },
          ].map(f => (
            <div key={f.k} className="surface surface-hover p-5">
              <div className="flex items-center justify-between text-primary/80 mb-4">{f.i}<span className="text-[10px] font-extrabold uppercase tracking-[0.2em] text-zinc-500">{f.k}</span></div>
              <div className="text-xl font-extrabold text-white tracking-tight">{f.v}</div>
              <div className="text-[12px] text-zinc-500 mt-1">{f.s}</div>
            </div>
          ))}
        </div>
      </section>

      {/* TOKENS */}
      <section className="rise rise-3">
        <SectionTitle kicker="Mainnet issuers" icon={<Boxes size={18} />} title="Tokens on LUMA" />
        <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-4">
          {LUMA_TOKENS.map(t => (
            <div key={t.symbol} className="surface surface-hover p-5 space-y-4">
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-2xl flex items-center justify-center text-white font-black text-xs tracking-wider" style={{ background: 'var(--primary-gradient)' }}>{t.symbol.slice(0, 4)}</div>
                <div className="min-w-0">
                  <div className="font-extrabold text-white leading-tight">{t.name}</div>
                  <div className="text-[11px] text-zinc-500 font-semibold">{t.supply ? `Supply ${t.supply}` : t.note}</div>
                </div>
              </div>
              {t.issuer && <CopyField label="Issuer" value={t.issuer} />}
            </div>
          ))}
          <div className="surface p-5 space-y-3 md:col-span-2 xl:col-span-1">
            <div className="text-[10px] font-extrabold uppercase tracking-[0.2em] text-zinc-500">Genesis wallet</div>
            <p className="text-[13px] text-zinc-400 leading-relaxed">Receives the full supply of every token minted on LUMA, and funds the 1 LUMA activation for new wallets.</p>
            <CopyField value={LUMA_GENESIS_WALLET} />
          </div>
        </div>
      </section>

      {/* BRIDGE */}
      <section className="rise rise-4">
        <SectionTitle kicker="LUMA ⇄ XRPL" icon={<ArrowRightLeft size={18} />} title="Bridge lanes" right={<span className="text-[11px] text-zinc-500 font-semibold">Flat 1% fee · estimate shown before every transfer</span>} />
        <div className="surface overflow-hidden">
          <div className="grid grid-cols-[1fr_auto_1fr_auto] gap-x-4 px-6 py-3 text-[10px] font-extrabold uppercase tracking-[0.2em] text-zinc-500 border-b border-white/5">
            <span>LUMA</span><span /><span>XRPL</span><span className="text-right">Detail</span>
          </div>
          {BRIDGE_LANES.map(l => (
            <div key={l.luma} className="grid grid-cols-[1fr_auto_1fr_auto] gap-x-4 items-center px-6 py-4 border-b border-white/5 last:border-0 hover:bg-white/[0.025] transition-colors">
              <span className="font-extrabold text-white">{l.luma}</span>
              <ArrowRightLeft size={14} className="text-primary" />
              <span className="font-extrabold text-zinc-200">{l.xrpl}</span>
              <span className="text-[11px] text-zinc-500 font-semibold mono text-right">{l.note}</span>
            </div>
          ))}
        </div>
        <p className="text-[12px] text-zinc-500 mt-3">Bridging is performed in Starsky and the LUMA control panel — nothing is minted on the LUMA side; moves fill from the bridge vault.</p>
      </section>

      {/* DEVELOPERS */}
      <section className="rise rise-4">
        <SectionTitle kicker="Build" icon={<Terminal size={18} />} title="Connect a developer tool" />
        <div className="grid lg:grid-cols-2 gap-6">
          <div className="surface p-6 space-y-4">
            <div className="text-[10px] font-extrabold uppercase tracking-[0.2em] text-zinc-500">Node endpoint</div>
            <div className="flex gap-2">
              <input value={draft} onChange={e => setDraft(e.target.value)} spellCheck={false} className="flex-1 min-w-0 mono text-[13px] bg-black/50 border border-white/10 rounded-xl px-4 py-3 text-white outline-none" placeholder={LUMA_DEFAULT_WSS} />
              <button onClick={apply} className="btn-primary cursor-pointer">Use</button>
            </div>
            <p className="text-[12px] text-zinc-500 leading-relaxed">Stored in this browser only. The default is the public Mainnet node ({LUMA_DEFAULT_WSS}).</p>
            <CopyField label="Active WSS" value={lumaEndpoint} />
          </div>
          <div className="surface p-0 overflow-hidden">
            <div className="flex items-center justify-between px-5 py-3 border-b border-white/5">
              <div className="flex gap-1.5"><span className="w-2.5 h-2.5 rounded-full bg-red-400/70" /><span className="w-2.5 h-2.5 rounded-full bg-amber-400/70" /><span className="w-2.5 h-2.5 rounded-full bg-emerald-400/70" /></div>
              <span className="text-[10px] mono text-zinc-500">server_info.js</span>
            </div>
            <pre className="mono text-[12px] leading-relaxed text-zinc-300 p-5 overflow-x-auto">{snippet}</pre>
          </div>
        </div>
      </section>

      {/* NODES + CHAIN BUILDER */}
      <section className="grid md:grid-cols-2 gap-6 rise rise-4">
        <div className="surface surface-hover p-7 space-y-3">
          <ServerCog className="text-primary" size={26} />
          <h3 className="text-xl font-extrabold text-white">Run a public node</h3>
          <p className="text-[13px] text-zinc-400 leading-relaxed">Public nodes join as supporting, non-validating nodes with recent history. Requests are approved in the control panel. Joining costs $10,000, paid to the genesis wallet in LUMA or USD.</p>
        </div>
        <div className="surface surface-hover p-7 space-y-3">
          <Plug className="text-primary" size={26} />
          <h3 className="text-xl font-extrabold text-white">Chain Builder <span className="ml-2 align-middle text-[10px] px-2 py-0.5 rounded-full border border-primary/40 text-primary font-extrabold tracking-widest">BETA</span></h3>
          <p className="text-[13px] text-zinc-400 leading-relaxed">Launch your own private XRPL-protocol network — your own token name, symbol and supply, testnet and mainnet — as a branch of LUMA with cross-chain swaps back to LUMA.</p>
        </div>
      </section>
    </div>
  );
};

export default LumaNetwork;
