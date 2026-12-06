# LoveCoin Network — XRPL + LUMA

React/Vite app with an Express server (`server.ts`).

## Run
1. `npm install`
2. Set `GEMINI_API_KEY` in `.env.local`
3. `npm run dev`

## Network switch (XRPL / LUMA)
- Toggle in the top bar (desktop) or header (mobile); also under Settings.
- Active network is stored in `love_network_v1`. The whole palette, branding, live ledger readout and
  Dashboard / About / Whitepaper / Treasury / Collectibles content follow the switch.
- `services/network.tsx` holds both network configs and one shared live WebSocket (`server_info` + ledger stream).
- LUMA node default: `wss://node.starsky-luma.org` — change it on the **Luma Network** page (stored in `luma_wss_override_v1`).
- Modules that sign XRPL transactions (wallet, swaps, faucet, games…) still run on the XRP Ledger; in LUMA mode they show a notice pointing to Starsky.

## Design system
`index.css` (tokens, glass surfaces, buttons, motion) + `components/ui.tsx` (PageHeader, Stat, CopyField, NetworkToggle, BrandMark…).

## Live site

Published from `docs/index.html` via GitHub Pages: https://thecreator715.github.io/LOVECOINNETWORK/

## Notes

- The network toggle (XRPL / LUMA) reloads the app so every module runs against one chain: node list, LOVE issuer, balances and native coin all follow it (`services/chain.ts`).
- LUMA nodes: `wss://luma-node.aixalpha.workers.dev` (main), `wss://node.starsky-luma.org`, `wss://node.lumanetwork.org`. LUMA `L…` addresses are converted to classic `r…` for node calls (`services/lumaAddr.ts`).
- The fee-wallet seed is **not** in this repo. Client-side fee-wallet features need `VITE_FEE_WALLET_SEED` at build time (not recommended for a public site); the server uses `FEE_WALLET_SEED`.
