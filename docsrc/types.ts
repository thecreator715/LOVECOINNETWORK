export type Block =
  | { t: 'lead'; x: string }
  | { t: 'p'; x: string }
  | { t: 'h3'; x: string }
  | { t: 'ul'; x: string[] }
  | { t: 'ol'; x: string[] }
  | { t: 'kv'; x: [string, string][] }
  | { t: 'cards'; x: [string, string][]; cols?: 2 | 3 }
  | { t: 'stats'; x: [string, string][] }
  | { t: 'steps'; x: [string, string][] }
  | { t: 'table'; h: string[]; r: string[][] }
  | { t: 'callout'; x: string; tone?: 'info' | 'warn'; title?: string }
  | { t: 'code'; x: string }
  | { t: 'toc' };

export interface DocPage { kind?: 'cover' | 'page'; kicker?: string; title: string; toc?: boolean; blocks: Block[] }
export interface DocDef {
  id: 'guide' | 'whitepaper';
  title: string; subtitle: string; label: string; version: string; theme: 'dark' | 'light'; file: string;
  pages: DocPage[];
}
