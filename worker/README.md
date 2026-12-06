# LoveCoin payout Worker

Pays the LOVE faucet and Coin Rewards claims. Keys exist only as Worker secrets.

```
cd worker && npm install
npx wrangler kv namespace create CLAIMS        # paste the id into wrangler.toml
npx wrangler secret put XRPL_PAYOUT_SEED       # seed of rphatRpwXcPAo7CVm46dC78JAQ6kLMqb2M
npx wrangler secret put LUMA_PAYOUT_SEED       # seed of the LUMA genesis wallet
npx wrangler deploy
```

Then build the site with `VITE_FAUCET_URL=https://lovecoin-payout.<your-subdomain>.workers.dev`.

Fund the wallets: LOVE for the faucet, plus each reward token (UnionCoin, DRIPPED, JOY, ROBIN, GOLDPEPE on XRPL; AIX, UNION, BONSAI on LUMA) and a little XRP/LUMA for fees.

Endpoints: `POST /claim {chain,address}`, `POST /rewards/claim {chain,address,token[,start]}`, `GET /health`.
