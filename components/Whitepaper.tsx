
import React from 'react';
import { FileText, Shield, Zap, Heart, Globe, PieChart, ChevronRight, Database, Coins, Terminal } from 'lucide-react';

import { useNetwork } from '../services/network';
import { PageHeader, SectionTitle } from './ui';

const Whitepaper: React.FC = () => {
  const { isLuma } = useNetwork();
  const lumaSpecs = [
    { label: 'Native Token', value: 'LUMA' },
    { label: 'Genesis Supply', value: '10,000,000,000' },
    { label: 'Ledger Close', value: '3 to 5 seconds' },
    { label: 'Account Reserve', value: '1 LUMA' },
    { label: 'Mainnet Port', value: '4242' },
    { label: 'Testnet Port', value: '4243' },
    { label: 'Address Prefix', value: 'L' },
    { label: 'Protocol Base', value: 'XRPL (rippled fork)' },
    { label: 'Public Nodes', value: 'Supporting, non-validating' },
    { label: 'XRPL Bridge Fee', value: '1% flat' },
    { label: 'USD Backing', value: 'LUMA burned at market' },
    { label: 'Wallet Activation', value: '1 LUMA from genesis' },
  ];
  const techSpecs = [
    { label: 'Total Supply Cap', value: '1,000,000,000 $LOVE' },
    { label: 'Treasury Escrow Unlock', value: '10% Per Annum' },
    { label: 'XLS-20 Compliance', value: 'Native NFT Standard' },
    { label: 'Trustline Requirement', value: 'Active XRPL Trustline' },
    { label: 'AMM Pool Protection', value: 'Volatility Smoothing v2' },
    { label: 'Proof of Connection', value: 'Mining Algorithm v3.4' },
    { label: 'JSON-LD Metadata', value: 'Enforced Provenance' },
    { label: 'Tx Finality', value: '3.2 Seconds Average' },
    { label: 'Foundation Address', value: 'Transparent Multi-sig' },
    { label: 'Oracle Price Feeds', value: 'USDM / RLUSD Real-time' },
    { label: 'Governance Threshold', value: '2.5% Voting Power' },
    { label: 'Utility Scope', value: 'Staking/Pets/Charity' },
    { label: 'Deflationary Burn', value: '1% On AMM Swaps' },
    { label: 'Sidechain Roadmap', value: 'Federated EVM Bridge' },
    { label: 'Hook Integration', value: 'XLS-40 Reward Logic' },
    { label: 'Liquidity Lock', value: '24 Month Minimum' },
    { label: 'API Rate Limit', value: '1000 Req/Min Partner' },
    { label: 'Node Verification', value: 'PoC Validation Protocol' },
    { label: 'Hardware Key Auth', value: '3-of-5 Ledger HSM' },
    { label: 'Security Audit', value: 'Triple-Tier Verified' },
  ];

  const specs = isLuma ? lumaSpecs : techSpecs;
  return (
    <div className="max-w-6xl mx-auto space-y-16 pb-24">
      <PageHeader
        align="center"
        eyebrow={isLuma ? 'LUMA technical overview' : 'Official documentation v3.1'}
        title={<>White<span className="red-gradient-text">paper</span></>}
        subtitle={isLuma ? 'The architecture of the LUMA Network: an XRPL-protocol chain bridged to the XRP Ledger.' : 'The architecture of appreciation on the XRPL.'}
      />

      <section className="surface hairline p-8 md:p-10 space-y-4 rise rise-1">
        <div className="flex items-center gap-3 text-primary"><Zap size={22} /><h3 className="text-xl md:text-2xl font-extrabold tracking-tight text-white">Technical foundation</h3></div>
        <p className="text-zinc-400 leading-relaxed font-light text-lg">
          {isLuma
            ? 'LUMA runs the XRP Ledger protocol on its own chain with its own native token, three-to-five second ledgers and minimal fees. It is a hybrid by design: a centralized core operated by BONSAI, with decentralization growing through public supporting nodes, independent validators and open documentation.'
            : 'LoveCoin ($LOVE) utilizes a custom-built infrastructure atop the XRP Ledger. By implementing advanced XLS standards and federated sidechain roadmaps, we bridge the gap between emotional value and institutional-grade DeFi.'}
        </p>
      </section>

      <section className="rise rise-2">
        <SectionTitle kicker="Reference" icon={<Database size={18} />} title="Network specifications" />
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {specs.map((spec, idx) => (
            <div key={idx} className="surface surface-hover p-5 group">
              <div className="text-[10px] text-zinc-500 font-extrabold uppercase tracking-[0.16em] mb-1.5 group-hover:text-primary transition-colors">{spec.label}</div>
              <div className="text-sm font-bold text-white tracking-tight">{spec.value}</div>
            </div>
          ))}
        </div>
      </section>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6 rise rise-3">
        <div className="surface p-8 space-y-4 relative overflow-hidden">
          <div className="absolute top-4 right-4 opacity-[0.07]"><Terminal size={72} /></div>
          <Shield className="text-primary" size={30} />
          <h4 className="text-xl font-extrabold tracking-tight text-white">{isLuma ? 'Backed by burn' : 'Proof of appreciation'}</h4>
          <p className="text-zinc-400 text-sm leading-relaxed">
            {isLuma
              ? 'Stable assets on LUMA are backed by LUMA burned at the dollar equivalent, priced at LUMA\'s market price. Minting a token burns LUMA automatically, so supply is always accounted for.'
              : 'Our unique consensus model focuses on social utility. Tokens are earned through participation, staking in appreciation pools, and contributing to charity initiatives like PetPals.'}
          </p>
        </div>
        <div className="surface p-8 space-y-4 relative overflow-hidden">
          <div className="absolute top-4 right-4 opacity-[0.07]"><Coins size={72} /></div>
          <Globe className="text-primary" size={30} />
          <h4 className="text-xl font-extrabold tracking-tight text-white">{isLuma ? 'Bridged to XRPL' : 'Global connectivity'}</h4>
          <p className="text-zinc-400 text-sm leading-relaxed">
            {isLuma
              ? 'Assets move 1:1 between LUMA and the XRP Ledger through bridge vaults, with a flat 1% fee. Nothing is minted on the LUMA side — liquidity is pre-filled from the genesis wallet.'
              : 'Integrated with Union-Coin, Dripped.Art, and RobinGPT, the Love network bridges trading, digital art, and AI-driven sentiment into a singular elegant platform.'}
          </p>
        </div>
      </div>

      <section className="surface hairline p-10 text-center rise rise-4">
        <PieChart className="mx-auto text-primary mb-5" size={44} />
        <h3 className="text-2xl font-extrabold tracking-tight text-white mb-3">Tokenomics roadmap</h3>
        <p className="text-zinc-400 text-sm max-w-lg mx-auto">Detailed breakdown of circulating supply, staking rewards, and development allocations is available in the Treasury section.</p>
      </section>
    </div>
  );
};

export default Whitepaper;
