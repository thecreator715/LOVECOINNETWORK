// Real-money play (on-chain bets + payouts) is only enabled when a payout service is configured.
// Without it, connected wallets play free-play so nobody stakes real LOVE that can't be paid back.
export const GAMES_PAYOUT_URL: string = (import.meta as any).env?.VITE_GAMES_PAYOUT_URL || '';
export const GAMES_LIVE: boolean = !!GAMES_PAYOUT_URL;
