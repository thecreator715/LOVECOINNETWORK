export enum AppView {
  DASHBOARD = 'dashboard',
  PORTFOLIO = 'portfolio',
  LUMA_NETWORK = 'luma_network',
  NETWORK = 'network',
  JOY_AI = 'joy_ai',
  STAKING = 'staking',
  COLLECTIBLES = 'collectibles',
  MEDITATION = 'meditation',
  TREASURY = 'treasury',
  SETTINGS = 'settings',
  PETPALS = 'petpals',
  WHITEPAPER = 'whitepaper',
  DOCS = 'docs',
  ABOUT = 'about',
  TRADE_SWAP = 'trade_swap',
  LOVEBOT = 'lovebot',
  WALLET = 'wallet',
  LOVE_FAUCET = 'love_faucet',
  LOVE_ORACLE = 'love_oracle',
  LOVEDOLLARS = 'lovedollars',
  LOVEPRIZE = 'loveprize',
  LOVE_GAMES = 'love_games',
  BLACKJACK_LOVE = 'blackjack_love',
  PLINKO_LOVE = 'plinko_love',
  ASTROID_LOVE = 'astroid_love'
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  timestamp: Date;
}

export interface PetStats {
  hunger: number;
  happiness: number;
  energy: number;
  health: number;
  mood: number;
  experience: number;
  level: number;
}

export interface MarketItem {
  id: string;
  name: string;
  price: number;
  emoji: string;
  effect: string;
  category: 'food' | 'toy' | 'luxury' | 'utility' | 'evolution';
}

export interface PetData {
  name: string;
  type: string;
  image: string;
  loveBalance: number;
  stats: PetStats;
  inventory: string[]; // item IDs
  created: string;
  evolutionStage: number;
  isDead?: boolean;
}

export interface GlobalMiningState {
  isMining: boolean;
  minedBalance: number;
  hashrate: number;
}