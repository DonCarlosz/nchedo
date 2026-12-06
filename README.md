# Nchedo: Policy-Leashed Solana AI Trade Firewall & Autonomous Squads Treasury Guardian

**Nchedo** (Igbo: *Protection / Safeguard*) is a standalone Track 3 (**AI Agents**) application built for the **CoinGecko x Superteam "Long Tail" Hackathon** on Solana.

It prevents autonomous AI trading agents, developers, and Solana DAO multisigs from signing toxic swap quotes, thin newly launched pools, or rug-pull tokens by enforcing deterministic policy guardrails grounded in live **CoinGecko Pro API** truth and **Jupiter** execution quotes, complete with clickable `[CG-x]` / `[JUP-x]` citation pills, Solana Devnet SPL Memo attestations, and an installable `@modelcontextprotocol/sdk` stdio MCP Server.

- **Live Production App:** https://nchedo-solana-agent.onrender.com
- **Live Health Check:** https://nchedo-solana-agent.onrender.com/api/health
- **Repository:** https://github.com/DonCarlosz/nchedo

*(Hosted on Render Free tier: if idle for 15+ minutes, the initial load takes ~30 seconds to wake up, then responds quickly.)*

---

## Core Capabilities

- **Natural-Language & Voice Policy Leash (Zero-LLM Deterministic Compiler):** Type or speak safety rules (for example, *"Never approve swaps where quote diverges more than 1.5%, require at least $50000 liquidity, ask human approval above $200, keep at least 40% in stablecoins"*) to compile enforceable JSON thresholds deterministically with zero LLM hallucination risk. Active Firewall and Treasury screens re-evaluate immediately when policy rules change.
- **5-Step Solana Trade Firewall Agent:**
  1. Audits target token security via CoinGecko on-chain data (GT Score, mint/freeze authority, LP-stripped Top-10 non-LP concentration, developer holding %) with RWA issuer awareness (regulated tokenized stocks like xStocks `NVDAx` are exempted from false-positive authority blocks).
  2. Compares live Jupiter Lite execution quotes against CoinGecko fair market truth to catch MEV, stale routes, or poisoned quotes.
  3. Scans live CoinGecko AI Coin Insights for breaking exploit, depeg, or catalyst headlines.
  4. Enforces hard deterministic policy rules returning `APPROVED_AUTONOMOUS`, `HUMAN_APPROVAL_REQUIRED`, or `FIREWALL_BLOCKED`.
  5. Synthesizes a strictly cited 2 to 3 sentence verdict memo via Gemini 3.5 Flash (or optional browser-session-only BYOK OpenAI / Anthropic / OpenRouter, or deterministic fallback) with interactive clickable `[CG-x]` / `[JUP-x]` provenance pills.
- **Autonomous Squads v4 DAO Treasury Guardian:** Audits any live Solana wallet or Squads multisig vault via CoinGecko Wallet Balances & PnL, safely filters unpriced spam tokens (`null value_usd`), evaluates stablecoin runway and single-asset concentration breaches, and drafts exportable liquidity-capped (`<= 5%` pool reserve) Squads v4 rebalance proposal JSON.
- **Autonomous "Why Did It Move?" Catalyst Watch:** Combines live 24h Top Gainers/Losers, Solana Trending Pools (with 1-click Firewall audit), CoinGecko AI Coin Insights, and a live Session Audit Trail.
- **Zero-Quota-Waste Live Background Streaming:** Active Firewall (`20s`), Treasury (`30s`), and Catalyst Watch (`30s`) screens refresh live prices, Jupiter spreads, reserves, and holdings silently in the background (`skipLlm: true`) without burning Gemini quota, automatically re-synthesizing a fresh grounded memo if a live market shift changes the verdict.
- **Installable MCP Server (`mcp-server/index.js`):** Real `@modelcontextprotocol/sdk` stdio server exposing 4 live tools for Claude Code, Cursor, Antigravity, or Solana Agent Kit:
  - `nchedo_check_swap_guardrail`
  - `nchedo_audit_token`
  - `nchedo_audit_treasury`
  - `nchedo_compile_policy`

---

## Screenshots

*(Screenshots will be added here prior to final submission.)*

- `docs/01-firewall-blocked-adversarial.png` (Trade Firewall blocking an adversarial +8.5% poisoned quote with clickable `[CG-x]` / `[JUP-x]` citation inspector)
- `docs/02-firewall-rwa-nvdax.png` (Verified RWA NVIDIA xStock approved without false-flagging issuer authority)
- `docs/03-squads-treasury-guardian.png` (Autonomous Squads v4 DAO Treasury Guardian with liquidity-capped rebalance JSON)
- `docs/04-catalyst-watch-mcp.png` (Catalyst Watch, Session Audit Trail, and MCP Server config)

---

## How CoinGecko API Is Used

All CoinGecko Pro API calls run strictly **server-side** inside `server/qelvo/` (never exposing `COINGECKO_API_KEY` to client bundles) and are logged by `ProvenanceCollector` so every `[CG-x]` citation pill links directly to the live endpoint, parameters, latency, cache status, and official CoinGecko API documentation:

- `GET /simple/price`: Canonical spot price oracle for SOL and USDC to prevent on-chain pool lag false flags during sharp volatility.
- `GET /onchain/simple/networks/solana/token_price/{addresses}`: Live long-tail Solana token USD pricing across 51M+ SPL mints.
- `GET /onchain/networks/solana/tokens/{address}/info`: GT Score, mint authority, freeze authority, developer holding %, and token metadata.
- `GET /onchain/networks/solana/tokens/{address}/top_holders`: LP-stripped Top-10 non-LP holder concentration.
- `GET /onchain/networks/solana/tokens/{address}/pools` & `/trades`: Live pool USD reserves, 24h volume, pool age, and recent buy/sell pressure.
- `GET /onchain/networks/solana/new_pools`: Live fresh Solana pool feed for real-time Firewall blocking stress tests.
- `GET /onchain/networks/solana/trending_pools`: Trending Solana liquidity pools for the Catalyst Watch scanner.
- `GET /rwas/issuers/list` & `/rwas/issuers/{id}`: Cached 24h RWA issuer mint index (1,300+ Solana RWA mints).
- `GET /onchain/wallets/{address}/balances` & `/pnl`: Live Solana DAO treasury holdings, pool depths, spam filtering, and realized/unrealized PnL.
- `GET /coins/top_gainers_losers`, `GET /insights` (with `/news` fallback): 24h market movers and AI Coin Insights.

Data by [CoinGecko API](https://www.coingecko.com/en/api). On-chain data by [CoinGecko API / GeckoTerminal](https://www.geckoterminal.com). Safety verdicts, risk scores, and policy decisions are computed by Nchedo from live CoinGecko API market data and are not official CoinGecko fields or financial advice.

---

## How Solana Is Used

- **Live Jupiter Lite Execution Verification:** Queries `https://lite-api.jup.ag/swap/v1/quote` for real Solana swap routing and compares executable output against CoinGecko market truth.
- **On-Chain Solana Devnet SPL Memo Attestation (`server/solanaAuditTx.js`):** Connects Phantom, Solflare, or Backpack (Devnet) to sign and anchor any Nchedo Firewall verdict on-chain via the Solana SPL Memo Program (`MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr`), strictly verified on Solana Devnet RPC with a direct Solscan Devnet receipt link.
- **Squads v4 Multisig Proposal Generation:** Exports structured, liquidity-capped (`<= 5%` pool depth) Squads v4 rebalance instruction JSON ready for DAO signers.

---

## Security & Production Hardening

- **Base58 Validation & SSRF Protection:** All token mints, wallet addresses, and signer addresses are strictly validated before reaching CoinGecko, Jupiter, or Solana RPC.
- **Policy Clamping & Numeric Bounds:** All policy thresholds are clamped to safe ranges via `sanitizePolicy()`, swap amounts are bounded (`<= 1,000,000`), and simulated adversarial spreads are bounded (`0%` to `99%`).
- **On-Chain Attestation Verification:** `POST /api/solana/attest/confirm` verifies Base58 signatures directly against Solana Devnet RPC before attaching receipts to the audit log.
- **Rate Limiting & Headers:** Per-IP sliding-window rate limits (`120/min` general API, `35/min` heavy agent endpoints, `trust proxy` enabled for Render), `X-Content-Type-Options: nosniff`, `X-Frame-Options: SAMEORIGIN`, `128kb` body cap, bounded `auditLog` (`100` entries), and clean JSON error handlers with zero stack traces.

---

## Local Setup (Zero-Friction Run)

### Prerequisites
- **Node.js 20+**
- **CoinGecko Pro / Analyst API Key** (`COINGECKO_API_KEY`)
- Optional: **Gemini API Key** (`GEMINI_API_KEY`) for grounded AI memos (deterministic fallback runs automatically if omitted)

### 1. Clone & Install
```bash
git clone https://github.com/DonCarlosz/nchedo.git
cd nchedo
npm install
```

### 2. Configure Environment
```bash
cp .env.example .env
```
Edit `.env` (never commit `.env`):
```env
PORT=4002
COINGECKO_API_KEY=CG-YOUR-PRO-KEY
GEMINI_API_KEY=YOUR-GEMINI-KEY
GEMINI_MODEL=gemini-3.5-flash
GEMINI_FALLBACK_MODEL=gemini-3.5-flash-lite
SOLANA_RPC_URL=https://api.devnet.solana.com
```

### 3. Run in Development or Production Mode
Development (Express API on `http://localhost:4002`, Vite UI on `http://localhost:5172`):
```bash
npm run dev
```

Production (single server serving both built React UI and API on `http://localhost:4002`):
```bash
npm run build
npm run audit:secrets
npm start
```

---

## Installing the Nchedo MCP Server

Attach Nchedo directly to Claude Code, Cursor, Antigravity, or Solana Agent Kit:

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

Run the live end-to-end stdio MCP agent proof (spawns `mcp-server/index.js`, discovers all 4 tools, compiles a natural-language leash, approves a live safe swap, and blocks an adversarial 8% bad-quote trap with `[CG-x]` / `[JUP-x]` citations):
```bash
npm run demo:mcp
```

---

## Deploying Your Own Copy on Render

Nchedo runs as a **single-service full-stack Node app** on Render (serving both `/api/*` and the compiled React `dist/` bundle on one HTTPS origin).

1. Fork or connect `DonCarlosz/nchedo` in the [Render Dashboard](https://dashboard.render.com) via **New + -> Web Service** (or **Blueprint** using [render.yaml](./render.yaml)).
2. Configure:
   - **Runtime:** `Node` (Node 20+ via `package.json` `engines`)
   - **Build Command:** `npm install --include=dev && npm run build`
   - **Start Command:** `npm start`
   - **Health Check Path:** `/api/health`
   - **Instance Type:** `Free`
3. Set Environment Variables in Render:
   - `NODE_ENV` = `production`
   - `PORT` = `10000`
   - `COINGECKO_API_KEY` = your CoinGecko Pro key
   - `GEMINI_API_KEY` = your Gemini API key
   - `GEMINI_MODEL` = `gemini-3.5-flash`
   - `GEMINI_FALLBACK_MODEL` = `gemini-3.5-flash-lite`
   - `SOLANA_RPC_URL` = `https://api.devnet.solana.com`
   - Optional ecosystem links: `TALVO_PUBLIC_URL`, `EFUA_PUBLIC_URL`
4. Keep **Auto-Deploy** enabled on `main`.

---

## Troubleshooting & Deployment Gotchas (Already Fixed in This Repo)

- **`sh: 1: vite: not found` on Render:** Setting `NODE_ENV=production` causes plain `npm install` to skip `devDependencies`. All Vite/Tailwind/Rollup build dependencies live inside `dependencies` (and `render.yaml` uses `npm install --include=dev && npm run build`) so builds succeed on the first try.
- **Windows Smart App Control blocking Rollup native binary:** `package.json` overrides `rollup` to `@rollup/wasm-node` for clean cross-platform builds. On Windows PowerShell, use `npm.cmd` if `npm` is blocked by ExecutionPolicy.
- **Testing Devnet SPL Memo attestations:** Switch your wallet to **Solana Devnet** and grab free test SOL at `https://faucet.solana.com` (less than `0.001 Devnet SOL` per attestation).
- **MCP Server note:** The stdio MCP Server (`mcp-server/index.js`) runs locally inside your AI client (Claude Code / Cursor / Antigravity); Render hosts the full web dashboard and REST API.

---

## Open Ecosystem Interoperability (Optional)

Nchedo is 100% standalone. Powered by [qelvo-core](https://github.com/DonCarlosz/qelvo-core) (vendored in `server/qelvo/`), and optionally hands off tokens and Evidence Briefs to [Talvo](https://github.com/DonCarlosz/talvo) and [Efua](https://github.com/DonCarlosz/efua).

## License

MIT
