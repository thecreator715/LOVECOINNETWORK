import React from 'react';
import { ExternalLink, Globe2, Wallet, ShieldCheck, Coins, Link2, Server } from 'lucide-react';
import { useNetwork, LUMA_TOKENS, NETWORKS } from '../services/network';
import { useLoveMarket, fmtNum, fmtPrice, LOVE_HEX } from '../services/market';
import { CopyField, LiveDot, PageHeader, SectionTitle } from './ui';

const Row: React.FC<{ k: string; v: React.ReactNode }> = ({ k, v }) => (
  <div className="flex items-start justify-between gap-6 py-3 border-b border-white/[0.06] last:border-0">
    <span className="text-[11px] font-extrabold uppercase tracking-[0.18em] text-zinc-500 shrink-0">{k}</span>
    <span className="text-sm text-zinc-200 text-right break-all num">{v}</span>
  </div>
);

const NetworkPage: React.FC = () => {
  const { network, cfg, stats, setNetwork } = useNetwork();
  const m = useLoveMarket();
  const isLuma = network === 'LUMA';
  const luma = LUMA_TOKENS.find(t => t.symbol === 'LOVE');
  const native = cfg.native;
  const steps = isLuma
    ? [
        `Open ${cfg.walletLabel} and create or import a LUMA wallet (addresses start with “L”).`,
        `Fund it with a little ${native} — the account reserve and fees are paid in ${native}.`,
        'Add a trust line to LOVE using the issuer address below.',
        'Receive or bridge LOVE, then send, hold or trade it in Starsky.',
      ]
    : [
        `Open ${cfg.walletLabel} (or any XRPL wallet) — addresses start with “r”.`,
        `Hold the account reserve in ${native}; fees are tiny fractions of ${native}.`,
        'Add a trust line to LOVE using the issuer address below.',
        'Receive, hold or trade LOVE on the XRPL DEX and AMM.',
      ];

  return (
    <div data-keep-chain className="space-y-12 pb-24 max-w-6xl mx-auto w-full">
      <PageHeader
        eyebrow={<><Globe2 size={12} /> Network</>}
        title={<>LOVE on <span className="red-gradient-text">{cfg.name}</span></>}
        subtitle={isLuma
          ? 'LOVE is issued on the LUMA Network, an XRPL-protocol chain by BONSAI with its own native token and fast, low-fee ledgers.'
          : 'LOVE began on the XRP Ledger. It is a standard issued currency held through a trust line, tradable on the XRPL DEX and AMM.'}
        actions={
          <>
            <a href={cfg.walletUrl} target="_blank" rel="noreferrer" className="btn-primary"><Wallet size={15} /> Open {cfg.walletLabel}</a>
            <a href={cfg.explorer} target="_blank" rel="noreferrer" className="btn-ghost">{cfg.explorerLabel} <ExternalLink size={13} /></a>
          </>
        }
      />

      <div className="inline-flex p-1 rounded-full bg-white/[0.04] border border-white/[0.08]">
        {(['XRPL', 'LUMA'] as const).map(id => (
          <button key={id} onClick={() => setNetwork(id)} className={`px-5 h-9 rounded-full text-xs font-extrabold tracking-wider cursor-pointer ${network === id ? 'bg-primary text-white' : 'text-zinc-400 hover:text-white'}`}>{id}</button>
        ))}
      </div>

      <section className="grid lg:grid-cols-2 gap-6">
        <div className="surface hairline p-6">
          <SectionTitle kicker="About LOVE" title={`The token on ${cfg.short}`} />
          <div className="mt-4">
            <Row k="Name" v="LoveCoin" />
            <Row k="Ticker" v="LOVE" />
            <Row k="Currency code (hex)" v={LOVE_HEX} />
            <Row k="Issued on" v={cfg.name} />
            <Row k="Max supply" v={isLuma ? (luma?.supply ?? '—') : '—'} />
            <Row k="Circulating (live)" v={m.status === 'ok' && m.circulating != null ? fmtNum(m.circulating) : '—'} />
            <Row k={`Price (${native}, live)`} v={m.priceNative != null ? fmtPrice(m.priceNative) : '—'} />
            <Row k="Pool fee" v={m.feePct != null ? `${m.feePct}%` : '—'} />
          </div>
          <div className="mt-4"><CopyField label={`$LOVE issuer on ${cfg.short}`} value={cfg.loveIssuer} /></div>
          <p className="mt-3 text-xs text-zinc-500">Live figures come straight from the {cfg.short} node; a dash means the node has no data or is unreachable.</p>
        </div>

        <div className="surface hairline p-6">
          <SectionTitle kicker="The network" title={cfg.name} />
          <div className="mt-4">
            <Row k="Native token" v={native} />
            <Row k="Address prefix" v={`“${cfg.addressPrefix}…”`} />
            <Row k="Status" v={<span className="inline-flex items-center gap-2"><LiveDot state={stats.status} />{stats.status}</span>} />
            <Row k="Ledger" v={stats.ledgerIndex != null ? `#${stats.ledgerIndex.toLocaleString()}` : '—'} />
            <Row k="Avg close" v={stats.avgCloseSeconds != null ? `${stats.avgCloseSeconds.toFixed(1)}s` : '—'} />
            <Row k="Base fee" v={stats.baseFee != null ? `${stats.baseFee} ${native}` : '—'} />
            <Row k="Reserve" v={stats.reserveBase != null ? `${stats.reserveBase} ${native}` : '—'} />
            <Row k="Endpoint" v={stats.endpoint ?? cfg.wss[0]} />
          </div>
        </div>
      </section>

      <section>
        <SectionTitle kicker="Get started" title={`Hold LOVE on ${cfg.short}`} />
        <ol className="mt-5 grid md:grid-cols-2 gap-4">
          {steps.map((t, i) => (
            <li key={i} className="surface hairline p-5 flex gap-4">
              <span className="w-8 h-8 rounded-full bg-primary/15 text-primary font-extrabold text-sm flex items-center justify-center shrink-0">{i + 1}</span>
              <span className="text-sm text-zinc-300 leading-relaxed">{t}</span>
            </li>
          ))}
        </ol>
      </section>

      {isLuma && (
        <section>
          <SectionTitle kicker="Bridge" title="Move LOVE between XRPL and LUMA" />
          <div className="mt-5 grid md:grid-cols-2 gap-4 text-sm text-zinc-300">
            <div className="surface hairline p-5"><b className="text-white">XRPL → LUMA</b><p className="mt-2 text-zinc-400">Pay the XRPL bridge wallet with memo type <code className="text-primary">luma-bridge</code> and memo data <code className="text-primary break-all">luma:&lt;your L address&gt;</code>.</p></div>
            <div className="surface hairline p-5"><b className="text-white">LUMA → XRPL</b><p className="mt-2 text-zinc-400">Pay the LUMA vault with memo type <code className="text-primary">luma-bridge</code> and memo data <code className="text-primary break-all">xrpl:&lt;your r address&gt;[:tag]</code>.</p></div>
          </div>
          <div className="mt-4"><CopyField label="LUMA bridge vault" value="Ld7JeXL2eu3u41BjmPgJaovX2oUkgggxxT" /></div>
          <p className="mt-3 text-xs text-zinc-500">The fee is 1% by default, set by the operator. You need a LOVE trust line on the destination side first. Status feed: node.starsky-luma.org/panel/main/api/public/bridge</p>
        </section>
      )}

      <section>
        <SectionTitle kicker="Compare" title="XRPL vs LUMA" />
        <div className="mt-5 surface hairline overflow-x-auto">
          <table className="w-full text-sm min-w-[560px]">
            <thead><tr className="text-left text-[11px] font-extrabold uppercase tracking-[0.18em] text-zinc-500"><th className="p-4"> </th><th className="p-4">XRPL</th><th className="p-4">LUMA</th></tr></thead>
            <tbody className="text-zinc-300">
              {[
                ['Native token', NETWORKS.XRPL.native, NETWORKS.LUMA.native],
                ['Addresses', 'r…', 'L…'],
                ['LOVE issuer', NETWORKS.XRPL.loveIssuer, NETWORKS.LUMA.loveIssuer],
                ['Wallet', NETWORKS.XRPL.walletLabel, NETWORKS.LUMA.walletLabel],
                ['Explorer', NETWORKS.XRPL.explorerLabel, NETWORKS.LUMA.explorerLabel],
                ['In-app modules', 'Full (wallet, trade, games, PetPals)', 'Live data here; signing in Starsky'],
              ].map(r => (
                <tr key={r[0]} className="border-t border-white/[0.06]">
                  <td className="p-4 font-bold text-zinc-400">{r[0]}</td>
                  <td className="p-4 break-all">{r[1]}</td>
                  <td className="p-4 break-all">{r[2]}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <div className="grid sm:grid-cols-3 gap-4 text-xs text-zinc-400">
        <div className="surface hairline p-4 flex gap-3"><ShieldCheck size={16} className="text-primary shrink-0" />Always verify the issuer address before adding a trust line.</div>
        <div className="surface hairline p-4 flex gap-3"><Coins size={16} className="text-primary shrink-0" />LOVE on XRPL and LOVE on LUMA are separate issuances.</div>
        <div className="surface hairline p-4 flex gap-3"><Link2 size={16} className="text-primary shrink-0" /><Server size={16} className="text-primary shrink-0" />Switch networks with the toggle above or in the top bar.</div>
      </div>
    </div>
  );
};
export default NetworkPage;
