import { DocDef } from './types';

export const GUIDE: DocDef = {
  id: 'guide', theme: 'dark', file: 'LoveCoin-Product-Guide.pdf', label: 'Product Guide', version: 'Edition 1.0 · December 2026',
  title: 'LoveCoin Product Guide', subtitle: 'Every page of The Heart of XRPL, explained.',
  pages: [
    { kind: 'cover', title: 'LoveCoin Product Guide', kicker: 'The Heart of XRPL · XRPL + LUMA', blocks: [
      { t: 'lead', x: 'A tour of every page in the LoveCoin Network app: the wallet, trading, rewards, bonds, the faucet, the games and the payout service behind them.' },
      { t: 'stats', x: [['Supply', '1B LOVE'], ['Networks', 'XRPL + LUMA'], ['Custody', 'Non-custodial'], ['Ledger close', '3-5 s']] },
    ] },
    { title: 'Contents', blocks: [{ t: 'lead', x: 'From the token itself to how a Heartbeat round is paid.' }, { t: 'toc' }] },
    { kicker: 'Part 1 · Foundations', title: 'What is LoveCoin?', toc: true, blocks: [
      { t: 'lead', x: 'LoveCoin ($LOVE) began in September 2021 as a free-to-hold appreciation token on the XRP Ledger. It is now an ecosystem on two ledgers: a wallet, a trading venue, a rewards engine, collectible bonds, a faucet and an arcade, all driven by one account.' },
      { t: 'cards', x: [['On XRPL', 'LOVE is issued on the XRP Ledger. You hold it through a trustline to the issuer.'], ['On LUMA', 'LOVE also exists on LUMA, an XRPL-protocol chain run by BONSAI. The same account works there as an L... address.'], ['One account', 'An r... address and its L... form share the same 20 account bytes, so one key controls both.'], ['Not a price promise', 'Nothing in this guide promises a price, a yield or a return.']] },
      { t: 'callout', tone: 'info', title: 'XRPL / LUMA toggle', x: 'A toggle in the app switches every page between the two networks. Issuer, explorer, node list, reward rates and balances all follow it.' },
    ] },
    { kicker: 'Part 1 · Foundations', title: 'Two ledgers', toc: true, blocks: [
      { t: 'table', h: ['Property', 'XRP Ledger', 'LUMA'], r: [['Native coin', 'XRP', 'LUMA'], ['Address', 'r...', 'L...'], ['Ledger close', '3 to 5 s', '3 to 5 s'], ['Account reserve', 'Set by the network', '1 LUMA'], ['LOVE issuer', 'rDpdyF9LtYpwRdHZs8sghaPscE8rH9sgfs', 'rf4D8RCwu3GsMtguZdM4xEE87Kwg2mFNV'], ['Coin Rewards (LOVE)', '25% APY', '5% APY']] },
      { t: 'p', x: 'LUMA runs the XRP Ledger protocol on its own chain (network ID 4242), so transaction types, tooling and signing carry over. Always check the issuer address on the explorer before creating a trustline.' },
    ] },
    { kicker: 'Part 2 · Money', title: 'Wallet and Portfolio', toc: true, blocks: [
      { t: 'lead', x: 'The wallet reads both ledgers. Keys stay on your device; the app signs transactions locally and submits them through a pool of public nodes with automatic failover.' },
      { t: 'steps', x: [['Connect', 'Create a wallet or import a seed. The seed never leaves the browser.'], ['Trustline', 'Add the LOVE trustline once per network. The app detects a missing one and offers to set it.'], ['Send and receive', 'Send LOVE or any held token, or share a QR code for your address.'], ['Portfolio', 'See every holding with price, 24h change and total value, priced from on-chain AMM pools.']] },
    ] },
    { kicker: 'Part 2 · Money', title: 'Trade and Swap', toc: true, blocks: [
      { t: 'cards', x: [['Order book', 'Place limit offers on the ledger DEX and cancel them from the same screen.'], ['AMM swaps', 'Swap through automated market maker pools with a price-impact warning before you sign.'], ['Pool manager', 'Create a pool, deposit to it, or withdraw your share.'], ['Live pricing', 'Prices come from pool reserves on the active network, never from a third-party quote feed.']] },
      { t: 'callout', tone: 'warn', title: 'Check the impact', x: 'Thin pools move a lot on a single swap. If the impact warning is red, reduce the size or split the swap.' },
    ] },
    { kicker: 'Part 2 · Money', title: 'Coin Rewards', toc: true, blocks: [
      { t: 'lead', x: 'Hold supported tokens and claim proportional rewards. Each vault shows your balance, the rate, your last claim and an auto-claim switch.' },
      { t: 'table', h: ['Network', 'Vault', 'Rate'], r: [['XRPL', 'LOVE', '25%'], ['XRPL', 'UNIONCOIN, JOY, ROBIN, GOLDPEPE', '100%'], ['XRPL', 'DRIPPED', '10%'], ['LUMA', 'LOVE', '5%'], ['LUMA', 'AIX, UNION, BONSAI', '5%']] },
      { t: 'ul', x: ['Auto-claim: turn it on per vault, or use Auto-claim all. The payout service checks every 10 minutes.', 'Reserves panel: shows the balances the payout wallet holds for each reward token, so you can see what is available to pay.', 'Activity feed: recent claims across the network, with transaction links.'] },
      { t: 'callout', tone: 'info', title: 'Rates', x: 'Rates are set by the project and can change. They are not a guarantee.' },
    ] },
    { kicker: 'Part 2 · Money', title: 'LoveBonds', toc: true, blocks: [
      { t: 'lead', x: 'A LoveBond locks LOVE and gives you a bearer NFT. Whoever holds the NFT can redeem the locked LOVE. It works on XRPL and on LUMA.' },
      { t: 'steps', x: [['Issue', 'Choose an amount. Your LOVE moves to the reserve wallet with a memo naming the bond serial, and the NFT is minted to you.'], ['Hold or transfer', 'The NFT is a normal XRPL NFT (taxon 777). Send it, gift it, or share a QR deep link.'], ['Redeem', 'Burn the NFT. The service verifies the burn on-ledger, then pays the locked LOVE to the burner.'], ['Refund', 'If a payment arrived but the NFT was never minted, the issue can be refunded.']] },
      { t: 'callout', tone: 'info', title: 'Why it is safe', x: 'The face value is kept only in the service registry, never in the NFT text. A forged NFT or QR code carries no value because redemption requires a verified burn of a bond the registry knows.' },
      { t: 'p', x: 'The page has six tabs: Overview, Issue, My bonds, Redeem, Estimates (a calculator) and Ledger (the public record of issues and redemptions).' },
    ] },
    { kicker: 'Part 3 · Earn and Play', title: 'LOVE Faucet', toc: true, blocks: [
      { t: 'lead', x: 'A 24-hour claim cycle that puts LOVE into new wallets.' },
      { t: 'kv', x: [['Standard claim', '5 LOVE every 24 hours.'], ['Premium claim', 'Up to 1,000 LOVE for holders who qualify through the premium route.'], ['Requirement', 'A funded account with the LOVE trustline.'], ['Payout', 'Sent by the payout service from the project wallet; the transaction hash is shown after the claim.']] },
    ] },
    { kicker: 'Part 3 · Earn and Play', title: 'LOVE Games: Heartbeat', toc: true, blocks: [
      { t: 'lead', x: 'Heartbeat is the first game in the arcade. Tap the 3D heart as fast as you can for 15 seconds. Every tap earns 0.01 LOVE.' },
      { t: 'cards', x: [['Heat', 'Each tap fills a heat bar. The heart beats faster and glows brighter as it fills.'], ['Bonus rounds', 'A full bar ignites a 3 second bonus round: Frenzy x10, Wildfire x50 or Dragonfire x100 per tap.'], ['Feel', 'Haptic buzz on supported phones, a war-drum thump per tap, horns on ignition and a fanfare at the end.'], ['Practice mode', 'Without a wallet or live service the game still plays, but pays nothing.']] },
      { t: 'table', h: ['Limit', 'Value'], r: [['Round length', '15 seconds'], ['Per tap', '0.01 LOVE'], ['Per round cap', '60 LOVE'], ['Prize cap per wallet per day', '600 LOVE'], ['Free rounds', '35 every 24 hours'], ['Round after the free ones', '5 LOVE, paid to the game wallet'], ['Rest between rounds', '8 seconds']] },
      { t: 'p', x: 'Rounds are started and checked by the game service, not the browser. The service times the round, bounds the tap count and bonus taps, and pays on-chain from the prize pool. Pick a name on the leaderboard and your best rounds appear in the All time and Today boards.' },
    ] },
    { kicker: 'Part 3 · Earn and Play', title: 'LOVE Games: the arcade', toc: true, blocks: [
      { t: 'table', h: ['Game', 'What it is'], r: [['Blackjack', 'Classic table against the dealer.'], ['Plinko', 'Drop a ball through pegs into multiplier slots.'], ['Astroid', 'A heart-themed arcade bet game.'], ['Scratchers', 'Instant scratch cards.'], ['Slots', 'The jackpot machine.']] },
      { t: 'callout', tone: 'warn', title: 'Free play by default', x: 'Real-money bets and payouts switch on only when the games payout service is connected. Until then no real LOVE is staked, and play-balance wins are not paid on-chain.' },
      { t: 'p', x: 'A donation ledger in the header records LOVE donated through the arcade to support UnionCoin.' },
    ] },
    { kicker: 'Part 4 · Community', title: 'Treasury, PetPals, JOY and more', toc: true, blocks: [
      { t: 'cards', x: [['Treasury', 'A public view of the locked reserve, its usage rights and the unlock schedule.'], ['PetPals Hub', 'Digital companions tied to animal-welfare giving.'], ['JOY AI', 'An emotional-intelligence sanctuary assistant.'], ['Joy Meditation', 'A meditation room with binaural audio.'], ['LOVEBot and Oracle', 'Strategy-driven automated trading and a price oracle.'], ['Luma Network', 'Network status, tokens and the genesis wallet on LUMA.']] },
    ] },
    { kicker: 'Part 5 · Under the hood', title: 'The payout service', toc: true, blocks: [
      { t: 'lead', x: 'Faucet claims, reward payouts, bond redemptions and Heartbeat prizes are all paid by one small service running on Cloudflare Workers.' },
      { t: 'ul', x: ['It signs payments with Ed25519 and submits them to public nodes, failing over if one is slow.', 'It keeps a registry in key-value storage so a claim or bond can only be paid once.', 'A scheduled job runs every 10 minutes to process auto-claims.', 'Payout keys are stored as encrypted secrets in the service, not in the app.'] },
      { t: 'callout', tone: 'info', title: 'Your keys', x: 'The service never sees your seed. It only pays out; every transaction you sign is signed in your browser.' },
    ] },
    { kicker: 'Part 5 · Under the hood', title: 'Safety and good habits', toc: true, blocks: [
      { t: 'ul', x: ['Back up your seed offline. Anyone with it controls the account.', 'Verify issuer addresses on the explorer before adding a trustline.', 'Treat QR codes and deep links as untrusted until you have read the amount and the sender.', 'Digital assets are volatile. Reward rates and market figures are not guarantees.'] },
      { t: 'p', x: 'This guide describes the app as built. It is information only, not investment, legal or tax advice.' },
    ] },
  ],
};
