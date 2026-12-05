# Nchedo — Policy-Leashed Solana AI Trade Firewall & Autonomous Squads Treasury Guardian

**Nchedo** (Igbo: *Protection / Safeguard*) is a standalone Track 3 (AI Agents) application for the CoinGecko x Superteam "Long Tail" Hackathon on Solana.

It stops autonomous trading agents, developers, and Solana DAO multisigs from signing toxic quotes, thin new pools, or unverified rugs by enforcing deterministic policy guardrails grounded in live CoinGecko Pro API market truth and Jupiter execution quotes — with clickable `[CG-x]` / `[JUP-x]` citation pills, Solana Devnet SPL Memo attestations, and a real installable MCP Server.

---

## Core Capabilities

- **Natural-Language & Voice Policy Leash (Zero-LLM Compiler):** Type or speak safety rules (for example, "Block quotes diverging more than 1.5%, require $50,000 liquidity, ask human approval above $200, keep 40% in stablecoins") to deterministically compile enforceable limits with zero LLM hallucination risk.
- **5-Step Solana Trade Firewall Agent:**
  1. Audits target token security via CoinGecko on-chain data (GT Score, mint/freeze authority, LP-stripped Top-10 non-LP concentration, developer holding %) with RWA issuer awareness (e.g., xStocks NVDAx is recognized as issuer-managed rather than false-flagged).
  2. Compares live Jupiter Lite execution quotes against CoinGecko live fair market price to detect MEV, stale routes, or poisoned quotes.
  3. Scans live CoinGecko AI Coin Insights for active exploit, depeg, or catalyst headlines.
  4. Enforces hard deterministic policy rules to return `APPROVED_AUTONOMOUS`, `HUMAN_APPROVAL_REQUIRED`, or `FIREWALL_BLOCKED`.
  5. Synthesizes a strictly grounded 2-3 sentence verdict memo via Gemini 3.5 Flash (or optional session-only BYOK OpenAI / Anthropic / OpenRouter, or deterministic fallback) with interactive clickable `[CG-x]` / `[JUP-x]` citation pills.
- **Autonomous Squads v4 DAO Treasury Guardian:** Audits any live Solana wallet or Squads multisig vault via CoinGecko Wallet Balances & PnL, safely filters unpriced spam tokens (`null value_usd`), checks stablecoin runway and single-asset concentration breaches, and drafts liquidity-capped (`<= 5%` pool reserve) Squads v4 rebalance proposal JSON.
- **Autonomous "Why Did It Move?" Catalyst Watch:** Combines live 24h Top Gainers/Losers, Solana Trending Pools (with 1-click Firewall audit), and CoinGecko AI Coin Insights.
- **Installable MCP Server (`mcp-server/index.js`):** Real `@modelcontextprotocol/sdk` stdio server exposing 4 live tools for Claude Code, Cursor, Antigravity, or Solana Agent Kit:
  - `nchedo_check_swap_guardrail`
  - `nchedo_audit_token`
  - `nchedo_audit_treasury`
  - `nchedo_compile_policy`

---

## How CoinGecko API is Used

All CoinGecko Pro API calls execute strictly server-side inside `server/qelvo/` (never exposing `COINGECKO_API_KEY` to client bundles) and are recorded by `ProvenanceCollector` so every `[CG-x]` citation pill links directly to the live endpoint, query params, latency, and official CoinGecko API reference docs:

- `GET /simple/price` — Canonical spot price oracle for SOL and USDC to prevent on-chain pool lag false flags during volatility.
- `GET /onchain/simple/networks/solana/token_price/{addresses}` — Live long-tail Solana token USD pricing across 52M+ SPL mints.
- `GET /onchain/networks/solana/tokens/{address}/info` — GT Score, mint authority, freeze authority, developer holding %, and token metadata.
- `GET /onchain/networks/solana/tokens/{address}/top_holders` — LP-stripped Top-10 non-LP holder concentration.
- `GET /onchain/networks/solana/tokens/{address}/pools` & `/trades` — Live pool USD reserves, 24h volume, pool age, and recent buy/sell pressure.
- `GET /onchain/networks/solana/new_pools` — Live fresh Solana pool feed for real-time Firewall blocking stress tests.
- `GET /onchain/networks/solana/trending_pools` — Trending Solana liquidity pools for the Catalyst Watch scanner.
- `GET /rwas/issuers/list` & `/rwas/issuers/{id}` — Live RWA issuer mint index (1,300+ Solana RWA mints) to avoid false-flagging legitimate regulated tokenized stocks and treasuries.
- `GET /onchain/wallets/{address}/balances` & `/pnl` — Live Solana DAO treasury holdings, pool depths, spam filtering, and realized/unrealized PnL.
- `GET /coins/top_gainers_losers`, `GET /insights` (with `/news` fallback) — 24h market catalysts and AI Coin Insights.

Data by CoinGecko API (https://www.coingecko.com/en/api). On-chain data by CoinGecko API / GeckoTerminal (https://www.geckoterminal.com). Safety verdicts, risk scores, and policy decisions are computed by Nchedo from live CoinGecko API market data and are not official CoinGecko fields or financial advice.

---

## How Solana is Used

- **Live Jupiter Lite Execution Verification:** Queries `https://lite-api.jup.ag/swap/v1/quote` for real Solana swap routing and compares executable output against CoinGecko market truth.
- **On-Chain Solana Devnet SPL Memo Attestation (`server/solanaAuditTx.js`):** Users can connect Phantom or Solflare (Devnet) to sign and anchor any Nchedo Firewall verdict on-chain via the Solana SPL Memo Program (`MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr`), verified on Devnet RPC with a direct Solscan Devnet receipt link.
- **Squads v4 Multisig Proposal Generation:** Exports structured, liquidity-capped Squads v4 rebalance instruction JSON ready for DAO signers.

---

## Quick Start (Standalone Local Run)

Nchedo is 100% standalone. Powered by our open-source [qelvo-core](https://github.com/DonCarlosz/qelvo-core) verification engine, vendored cleanly in `server/qelvo/` for zero-friction local runs. Optionally interoperates with sibling tools [Talvo](https://github.com/DonCarlosz/talvo) and [Efua](https://github.com/DonCarlosz/efua).

1. Clone this repository and install dependencies:
   ```bash
   git clone https://github.com/DonCarlosz/nchedo.git
   cd nchedo
   npm install
   ```
2. Copy `.env.example` to `.env` and add your keys:
   ```bash
   cp .env.example .env
   ```
   - `COINGECKO_API_KEY` (required — CoinGecko Pro / Analyst API key)
   - `GEMINI_API_KEY` (optional — enables live Gemini 3.5 Flash grounded memos; deterministic fallback works automatically if omitted)
3. Start both the Express API (`http://localhost:4002`) and Vite UI (`http://localhost:5172`):
   ```bash
   npm run dev
   ```
4. Build and run as a single production service:
   ```bash
   npm run build
   npm start
   ```
5. Run the secret hygiene audit before committing:
   ```bash
   npm run audit:secrets
   ```

---

## Installing the Nchedo MCP Server

Add Nchedo to Claude Code, Cursor, or Antigravity MCP config:

```json
{
  "mcpServers": {
    "nchedo-solana-guardrail": {
      "command": "node",
      "args": ["/absolute/path/to/nchedo/mcp-server/index.js"],
      "env": {
        "COINGECKO_API_KEY": "CG-YOUR-PRO-KEY",
        "GEMINI_API_KEY": "OPTIONAL-GEMINI-KEY"
      }
    }
  }
}
```

Or launch directly over stdio:
```bash
npm run mcp
```

---

## Deployment (Render + Vercel)

- **Render (Single Web Service — API + Built Frontend):** Connect this repo using `render.yaml` and set `COINGECKO_API_KEY` and `GEMINI_API_KEY` in the Render environment dashboard.
- **Vercel (Frontend pointing to Render API):** Deploy with `vercel.json` and set `VITE_API_BASE_URL` to your live Render URL.

---

## Screenshots

- `[Placeholder: Nchedo Trade Firewall blocking an adversarial +8.5% poisoned quote with clickable [CG-x]/[JUP-x] citation inspector]`
- `[Placeholder: Nchedo verifying xStocks NVDAx RWA without false-flagging issuer mint/freeze authority]`
- `[Placeholder: Nchedo Autonomous Squads v4 DAO Treasury Guardian with liquidity-capped rebalance JSON]`
- `[Placeholder: Nchedo MCP Server responding live inside Claude Code / Cursor]`
