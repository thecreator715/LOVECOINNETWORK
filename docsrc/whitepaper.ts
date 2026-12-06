import { DocDef } from './types';

export const WHITEPAPER: DocDef = {
  id: 'whitepaper', theme: 'dark', file: 'LoveCoin-Whitepaper.pdf', label: 'White Paper', version: 'v4.0 · December 2026',
  title: 'LoveCoin White Paper', subtitle: 'A free-to-hold appreciation token on two ledgers.',
  pages: [
    { kind: 'cover', title: 'LoveCoin White Paper', kicker: 'The Heart of XRPL · v4.0', blocks: [
      { t: 'lead', x: 'LoveCoin is a free-to-hold appreciation token on the XRP Ledger and LUMA, wrapped in a wallet, a DEX, rewards, bonds, games and charity giving.' },
      { t: 'stats', x: [['Total supply', '1B'], ['Circulating', '600M'], ['Treasury lock', '250M'], ['Charity', '150M']] },
    ] },
    { title: 'Contents', blocks: [{ t: 'lead', x: 'Twelve short sections.' }, { t: 'toc' }] },
    { kicker: '01', title: 'Abstract', toc: true, blocks: [
      { t: 'lead', x: 'LoveCoin ($LOVE) began as a way to say thank you on-chain. Today it is a multichain ecosystem: a token, a trading venue, a rewards engine, a games arcade and a charity pipeline, all driven by one wallet.' },
      { t: 'cards', cols: 3, x: [['Appreciation first', 'LOVE is designed to be tipped, earned and gifted.'], ['Two ledgers, one wallet', 'The same account works on XRPL and LUMA.'], ['Transparent by default', 'Balances, issuers, locks and pool data are readable on-chain.']] },
    ] },
    { kicker: '02', title: 'Origin and vision', toc: true, blocks: [
      { t: 'steps', x: [['Born from kindness', 'LoveCoin launched on the XRP Ledger in September 2021 as a free token of value, a way to tip and thank people.'], ['A living ecosystem', 'PetPals, JOY AI, LOVE Games, Coin Rewards and partner tokens grew around the coin.'], ['One love, two ledgers', 'LOVE now also lives on LUMA, a faster XRPL-protocol network built by BONSAI.']] },
    ] },
    { kicker: '03', title: 'Two ledgers', toc: true, blocks: [
      { t: 'table', h: ['Property', 'XRP Ledger', 'LUMA'], r: [['Native coin', 'XRP', 'LUMA'], ['Address prefix', 'r...', 'L...'], ['Ledger close', '3 to 5 s', '3 to 5 s'], ['Account reserve', 'Network set', '1 LUMA'], ['LOVE issuer', 'rDpdyF9LtYpwRdHZs8sghaPscE8rH9sgfs', 'rf4D8RCwu3GsMtguZdM4xEE87Kwg2mFNV'], ['Rewards on LOVE', '25% APY', '5% APY']] },
    ] },
    { kicker: '04', title: 'The LOVE token', toc: true, blocks: [
      { t: 'stats', x: [['Circulating', '600M'], ['Treasury lock', '250M'], ['Charity reserve', '150M']] },
      { t: 'ul', x: ['Fixed supply of 1,000,000,000 LOVE. No inflation function.', 'A trustline to the issuer is required to hold LOVE.', 'LOVE trades against XRP on XRPL and against LUMA on LUMA through AMM pools priced by constant product.'] },
    ] },
    { kicker: '05', title: 'Treasury and vault', toc: true, blocks: [
      { t: 'p', x: 'A quarter of the supply is locked in a ten-year vault created September 12, 2021, with a maturity of 3,652 days and multi-signature control by the Foundation and the Community Council. Governance is by quadratic voting.' },
      { t: 'table', h: ['Usage right', 'Share'], r: [['Charity matching', '30%'], ['Development', '25%'], ['Ecosystem grants', '25%'], ['Liquidity pools', '20%']] },
      { t: 'table', h: ['Strategic allocation', 'Share'], r: [['Charity pool', '50%'], ['Marketing and PR', '25%'], ['Community rewards', '15%'], ['Dev operations', '10%']] },
    ] },
    { kicker: '06', title: 'Coin Rewards', toc: true, blocks: [
      { t: 'p', x: 'LOVE holdings earn 25% on XRPL and 5% on LUMA, with no minimum balance. Partner vaults extend the same mechanism to other tokens. Claims are paid by the payout service, and auto-claim runs every 10 minutes.' },
      { t: 'table', h: ['Network', 'Vault', 'Rate'], r: [['XRPL', 'UNIONCOIN, JOY, ROBIN, GOLDPEPE', '100%'], ['XRPL', 'DRIPPED', '10%'], ['LUMA', 'AIX, UNION, BONSAI', '5%']] },
      { t: 'callout', tone: 'warn', title: 'Not a guarantee', x: 'Rates are set by the project, are paid from funded reserves and can change.' },
    ] },
    { kicker: '07', title: 'Ecosystem tokens', toc: true, blocks: [
      { t: 'p', x: 'UNIONCOIN, DRIPPED, JOY, ROBIN and GOLDPEPE trade against XRP on XRPL. LUMA mainnet carries LOVE alongside partner tokens such as UNION, AIX and BONSAI.' },
    ] },
    { kicker: '08', title: 'Products', toc: true, blocks: [
      { t: 'cards', x: [['Wallet and Portfolio', 'One wallet reading both ledgers.'], ['Trade and Swap', 'Order book, AMM swaps and a pool manager.'], ['Coin Rewards', 'Proportional rewards with auto-claim.'], ['LoveBonds', 'Bearer NFTs backed by LOVE locked in a reserve.'], ['LOVE Faucet', '5 LOVE every 24 hours, up to 1,000 on premium claims.'], ['LOVE Games', 'Heartbeat, Blackjack, Plinko, Astroid, Scratchers and Slots.'], ['Treasury', 'Public view of the locked reserve.'], ['PetPals, JOY, Meditation', 'Companions, an assistant and a meditation room.']] },
    ] },
    { kicker: '08b', title: 'Heartbeat and the prize pool', blocks: [
      { t: 'p', x: 'Heartbeat pays 0.01 LOVE per tap over a 15 second round, with bonus rounds of x10, x50 and x100. Payouts come from a funded prize pool and are bounded to protect it.' },
      { t: 'table', h: ['Control', 'Value'], r: [['Per round cap', '60 LOVE'], ['Prize cap per wallet per day', '600 LOVE'], ['Free rounds', '35 every 24 hours, then 5 LOVE per round'], ['Cooldown', '8 seconds'], ['Round timing', 'Checked by the game service']] },
    ] },
    { kicker: '09', title: 'LUMA and the bridge', toc: true, blocks: [
      { t: 'kv', x: [['Native token', 'LUMA, genesis supply 10,000,000,000'], ['Protocol', 'XRPL (rippled fork), network ID 4242'], ['Account reserve', '1 LUMA'], ['Bridge fee', 'Flat 1%'], ['Genesis wallet', 'LKGEx5eoXpEEofnHpbgyXaMY6oZGBx2wbz']] },
      { t: 'callout', tone: 'warn', title: 'Centralized core', x: 'LUMA is operated by BONSAI with a centralized core. Treat it accordingly.' },
    ] },
    { kicker: '10', title: 'Security and transparency', toc: true, blocks: [
      { t: 'ul', x: ['Non-custodial keys: transactions are signed in the browser.', 'Node failover on both networks.', 'Multi-signature treasury.', 'Server-verified bond redemption and server-timed game rounds.', 'Open on-chain data and public explorers.'] },
    ] },
    { kicker: '11', title: 'Roadmap', toc: true, blocks: [
      { t: 'table', h: ['Year', 'Milestone', 'Status'], r: [['2021', 'Initial XRPL issuance and 250M treasury lock-up', 'Completed'], ['2022', 'PetPals alpha integration', 'Completed'], ['2023', 'Global shelter grant program', 'Completed'], ['2024', 'JOY AI therapy engine launch', 'Completed'], ['2025', 'Meditation room binaural protocol V5', 'Completed'], ['2026', 'LUMA multichain support, LoveBonds, Heartbeat, decentralized charity oracle', 'In progress'], ['2031', 'Final treasury maturity unlock', 'Targeted']] },
    ] },
    { kicker: '12', title: 'Disclosures', toc: true, blocks: [
      { t: 'p', x: 'This document is information only and is not financial, legal or tax advice. Digital assets are volatile. Reward rates and market figures are not guarantees. LUMA is operated by BONSAI with a centralized core. Games are free-play unless a payout service is connected. Verify issuer addresses on the explorer before creating a trustline.' },
    ] },
  ],
};
