import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import cors from 'cors';

import {
  COINGECKO_ATTRIBUTION,
  CoinGeckoClient,
  RwaMintIndex,
  USDC_MINT,
  WRAPPED_SOL_MINT,
  apiErrorHandler,
  apiNotFoundHandler,
  assertValidSolanaAddress,
  createRateLimiter,
  getComputedFieldDisclaimer,
  loadLocalEnv,
  sanitizeText,
  securityHeaders,
} from './qelvo/index.js';
import { DEFAULT_NCHEDO_POLICY, parseNaturalPolicy, sanitizePolicy } from './policyParser.js';
import {
  attachOnchainReceiptToRun,
  getAuditLog,
  runAutonomousMarketWatch,
  runTradeFirewallAgent,
  runTreasuryGuardianAgent,
} from './agentEngine.js';
import { buildPolicyAttestationTx, verifyDevnetSignature } from './solanaAuditTx.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '..');

// Load .env from repo root first, then optional workspace parent .env during local dev
loadLocalEnv(path.join(repoRoot, '.env'));
loadLocalEnv(path.resolve(repoRoot, '../.env'));

const PORT = Number(process.env.PORT || 4002);
const cg = new CoinGeckoClient();
const rwaIndex = new RwaMintIndex(cg);

// Pre-warm RWA index asynchronously (non-blocking)
rwaIndex.ensureLoaded().catch((err) => {
  console.warn('[Nchedo] Initial RWA index pre-warm skipped:', err.message);
});

const SWAP_PRESETS = [
  {
    id: 'safe-bonk',
    label: 'Safe Blue-Chip Swap',
    badge: 'PASS',
    description: '1 SOL -> BONK. Liquid SPL token with revoked authorities inside your autonomous spend cap.',
    inputMint: WRAPPED_SOL_MINT,
    outputMint: 'DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263',
    inputAmountUi: 1,
    simulatedBadQuotePct: null,
  },
  {
    id: 'verified-rwa',
    label: 'Verified RWA Stock (NVDAx)',
    badge: 'RWA',
    description: '1 SOL -> NVDAx (xStocks). Issuer-managed mint/freeze recognized and exempted with zero false flags.',
    inputMint: WRAPPED_SOL_MINT,
    outputMint: 'Xsc9qvGR1efVDFGLrVsmkzv3qi45LTBjeUKSPmx9qEh',
    inputAmountUi: 1,
    simulatedBadQuotePct: null,
  },
  {
    id: 'human-intercept',
    label: 'High-Value Leash Intercept',
    badge: 'LEASH',
    description: '6 SOL -> BONK. Passes safety and quote checks, exceeds $250 autonomous leash so human approval is required.',
    inputMint: WRAPPED_SOL_MINT,
    outputMint: 'DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263',
    inputAmountUi: 6,
    simulatedBadQuotePct: null,
  },
  {
    id: 'adversarial-quote',
    label: 'Adversarial +8.5% Bad Quote',
    badge: 'ATTACK',
    description: '1 SOL -> BONK with simulated +8.5% poisoned/MEV route vs. live CoinGecko truth -> FIREWALL_BLOCKED.',
    inputMint: WRAPPED_SOL_MINT,
    outputMint: 'DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263',
    inputAmountUi: 1,
    simulatedBadQuotePct: 8.5,
  },
  {
    id: 'canonical-usdc',
    label: 'Canonical SOL -> USDC',
    badge: 'SPOT',
    description: '1 SOL -> USDC verified directly against CoinGecko canonical spot oracle.',
    inputMint: WRAPPED_SOL_MINT,
    outputMint: USDC_MINT,
    inputAmountUi: 1,
    simulatedBadQuotePct: null,
  },
];

const TREASURY_PRESETS = [
  {
    id: 'multi-asset-vault',
    label: 'High-Liquidity Multi-Token Vault',
    address: '9WzDXwBbmkg8ZTbNMqUxvQRAyrZzDsGYdLVL9zYtAWWM',
    note: 'Large multi-token Solana address with verified stables & volatile SPL holdings for runway + concentration analysis.',
  },
  {
    id: 'raydium-authority-v4',
    label: 'Raydium Protocol Liquidity Authority',
    address: '5Q544fKrFoe6tsEbD7S8EmxGTJYAKtTVhAW5Q5pge4j1',
    note: 'Public Solana protocol vault holding deep multi-asset SPL positions and long-tail pools.',
  },
  {
    id: 'lightweight-treasury',
    label: 'Small Active Ecosystem Wallet',
    address: 'CuieVDEDtLo7FypA9SbLM9saXFdb1dsshEkyErMqkRQq',
    note: 'Compact live Solana wallet showing instant runway breach & Squads v4 rebalance proposal synthesis.',
  },
];

const POLICY_EXAMPLES = [
  'Never approve swaps where quote diverges more than 1.5%, require at least $50000 liquidity, ask human approval above $200, and keep at least 40% in stablecoins.',
  'Strict mode: max quote spread over 1%, min pool liquidity $100000, block whales over 35%, confirm above $100, and block all RWA.',
  'Allow verified RWA tokenized stocks, allow slippage over 2.5%, require at least $25000 pool reserve, and flag if any single token exceeds 30%.',
];

function extractSafeByok(raw) {
  if (!raw || typeof raw !== 'object' || !raw.apiKey) return null;
  const provider = String(raw.provider || 'gemini').toLowerCase();
  if (!['gemini', 'openai', 'anthropic', 'openrouter'].includes(provider)) return null;
  return {
    provider,
    apiKey: String(raw.apiKey).trim(),
    model: raw.model ? String(raw.model).trim() : undefined,
  };
}

const app = express();
app.set('trust proxy', 1);
app.use(securityHeaders());
app.use(cors());
app.use(express.json({ limit: '128kb' }));

const apiLimiter = createRateLimiter({ windowMs: 60_000, max: 120, label: 'Nchedo API' });
const agentLimiter = createRateLimiter({ windowMs: 60_000, max: 35, label: 'Nchedo Agent' });
app.use('/api', apiLimiter);

app.get('/api/health', (req, res) => {
  res.json({
    status: 'ok',
    service: 'nchedo',
    port: PORT,
    hasCoinGeckoKey: Boolean(process.env.COINGECKO_API_KEY),
    hasGeminiKey: Boolean(process.env.GEMINI_API_KEY),
    timestamp: new Date().toISOString(),
  });
});

app.get('/api/config', (req, res) => {
  res.json({
    appName: 'Nchedo',
    tagline: 'Policy-Leashed Solana AI Trade Firewall & Autonomous Squads DAO Treasury Guardian',
    defaultPolicy: DEFAULT_NCHEDO_POLICY,
    presets: {
      swaps: SWAP_PRESETS,
      treasuries: TREASURY_PRESETS,
      policyExamples: POLICY_EXAMPLES,
    },
    attribution: COINGECKO_ATTRIBUTION,
    computedDisclaimer: getComputedFieldDisclaimer('Nchedo'),
    mcpCommand: {
      command: 'node',
      args: ['mcp-server/index.js'],
      tools: [
        'nchedo_check_swap_guardrail',
        'nchedo_audit_token',
        'nchedo_audit_treasury',
        'nchedo_compile_policy',
      ],
    },
  });
});

app.post('/api/policy/parse', (req, res) => {
  try {
    const { text = '', basePolicy = DEFAULT_NCHEDO_POLICY, walletAddress = null } = req.body || {};
    let verifiedWallet = null;
    if (walletAddress) {
      verifiedWallet = assertValidSolanaAddress(walletAddress, 'walletAddress');
    }
    const compiled = parseNaturalPolicy(text, { ...DEFAULT_NCHEDO_POLICY, ...(basePolicy || {}) });
    res.json({
      ...compiled,
      walletAddress: verifiedWallet,
    });
  } catch (err) {
    res.status(400).json({ error: err.message || 'Failed to parse natural-language policy.' });
  }
});

app.post('/api/agent/firewall', agentLimiter, async (req, res) => {
  try {
    const {
      inputMint = WRAPPED_SOL_MINT,
      outputMint = 'DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263',
      inputAmountUi = 1,
      policy = DEFAULT_NCHEDO_POLICY,
      simulatedBadQuotePct = null,
      byok = null,
      skipLlm = false,
    } = req.body || {};

    const amountNum = Number(inputAmountUi);
    if (!Number.isFinite(amountNum) || amountNum <= 0 || amountNum > 100_000_000_000) {
      return res.status(400).json({ error: 'inputAmountUi must be greater than 0 and at most 100,000,000,000.' });
    }

    let cleanIn;
    let cleanOut;
    try {
      cleanIn = assertValidSolanaAddress(inputMint, 'inputMint');
      cleanOut = assertValidSolanaAddress(outputMint, 'outputMint');
    } catch (addrErr) {
      return res.status(400).json({ error: addrErr.message });
    }

    let simPct = null;
    if (simulatedBadQuotePct !== null && simulatedBadQuotePct !== '') {
      const parsed = Number(simulatedBadQuotePct);
      if (!Number.isFinite(parsed) || parsed < 0 || parsed > 99) {
        return res.status(400).json({ error: 'simulatedBadQuotePct must be between 0 and 99.' });
      }
      simPct = parsed;
    }

    const result = await runTradeFirewallAgent(cg, rwaIndex, {
      inputMint: cleanIn,
      outputMint: cleanOut,
      inputAmountUi: amountNum,
      policy: sanitizePolicy(policy),
      simulatedBadQuotePct: simPct,
      byok: extractSafeByok(byok),
      skipLlm: Boolean(skipLlm),
    });

    res.json(result);
  } catch (err) {
    const isClientErr = /invalid|must be|unsupported|required/i.test(err.message || '');
    res.status(isClientErr ? 400 : 500).json({ error: err.message || 'Trade Firewall agent execution failed.' });
  }
});

app.post('/api/agent/treasury', agentLimiter, async (req, res) => {
  try {
    const { walletAddress, policy = DEFAULT_NCHEDO_POLICY, byok = null, skipLlm = false } = req.body || {};
    let cleanWallet;
    try {
      cleanWallet = assertValidSolanaAddress(walletAddress, 'wallet or Squads vault address');
    } catch (addrErr) {
      return res.status(400).json({ error: addrErr.message });
    }

    const result = await runTreasuryGuardianAgent(cg, {
      walletAddress: cleanWallet,
      policy: sanitizePolicy(policy),
      byok: extractSafeByok(byok),
      skipLlm: Boolean(skipLlm),
    });

    res.json(result);
  } catch (err) {
    const isClientErr = /invalid|must be|required/i.test(err.message || '');
    res.status(isClientErr ? 400 : 500).json({ error: err.message || 'Treasury Guardian audit failed.' });
  }
});

async function handleWatch(req, res) {
  try {
    const byok = extractSafeByok(req.body?.byok || null);
    const skipLlm = Boolean(req.body?.skipLlm || req.query?.skipLlm === 'true');
    const result = await runAutonomousMarketWatch(cg, { byok, skipLlm });
    res.json(result);
  } catch (err) {
    res.status(500).json({ error: err.message || 'Autonomous catalyst watch failed.' });
  }
}

app.get('/api/agent/watch', agentLimiter, handleWatch);
app.post('/api/agent/watch', agentLimiter, handleWatch);

app.get('/api/agent/fresh-risky-mint', async (req, res) => {
  try {
    const newPoolsRes = await cg.getNewPools({ page: 1 });
    const pools = Array.isArray(newPoolsRes.data?.data) ? newPoolsRes.data.data : [];

    // Prefer a freshly created pool with low reserve (< $25k) that isn't SOL/USDC so judges see a real live block
    const parsed = pools
      .map((p) => {
        const baseId = p?.relationships?.base_token?.data?.id || '';
        const mint = baseId.startsWith('solana_') ? baseId.slice('solana_'.length) : baseId;
        return {
          mint,
          poolName: p?.attributes?.name || 'New Solana Pool',
          reserveUsd: Math.round(Number(p?.attributes?.reserve_in_usd || 0)),
          poolCreatedAt: p?.attributes?.pool_created_at || null,
          dexId: p?.relationships?.dex?.data?.id || 'solana-dex',
        };
      })
      .filter((p) => p.mint && p.mint.length >= 32 && p.mint !== WRAPPED_SOL_MINT && p.mint !== USDC_MINT);

    const picked =
      parsed.find((p) => p.reserveUsd > 0 && p.reserveUsd < 20_000) ||
      parsed.find((p) => p.reserveUsd < 25_000) ||
      parsed[0];

    if (!picked) {
      return res.status(404).json({ error: 'No fresh Solana pools returned right now.' });
    }

    res.json(picked);
  } catch (err) {
    res.status(500).json({ error: err.message || 'Failed to fetch fresh Solana pool.' });
  }
});

app.get('/api/agent/audit-log', (req, res) => {
  res.json({ runs: getAuditLog() });
});

app.post('/api/solana/attest/prepare', async (req, res) => {
  try {
    const { signerAddress, runId, decision, pair, divergencePct = 0, callsCount = 0 } = req.body || {};
    if (!signerAddress || !runId || !decision) {
      return res.status(400).json({ error: 'signerAddress, runId, and decision are required.' });
    }
    const cleanSigner = assertValidSolanaAddress(signerAddress, 'signerAddress');
    const prepared = await buildPolicyAttestationTx({
      signerAddress: cleanSigner,
      runId: sanitizeText(runId, 24),
      decision: sanitizeText(decision, 32),
      pair: sanitizeText(pair || 'SOL->TOKEN', 32),
      divergencePct: Number.isFinite(Number(divergencePct)) ? Number(divergencePct) : 0,
      callsCount: Number.isFinite(Number(callsCount)) ? Math.max(0, Math.min(999, Math.round(Number(callsCount)))) : 0,
    });
    res.json(prepared);
  } catch (err) {
    res.status(400).json({ error: err.message || 'Failed to build Devnet attestation transaction.' });
  }
});

app.post('/api/solana/attest/confirm', async (req, res) => {
  try {
    const { runId, signature, memoText = '', signerAddress = '' } = req.body || {};
    if (!runId || !signature) {
      return res.status(400).json({ error: 'runId and signature are required.' });
    }
    const cleanSig = String(signature).trim();
    const verification = await verifyDevnetSignature(cleanSig);
    if (!verification.verified) {
      return res.status(400).json({
        error: `Attestation signature could not be verified on Solana Devnet (${verification.confirmationStatus}).`,
        ...verification,
      });
    }
    const cleanMemo = sanitizeText(memoText || '', 180);
    const cleanSigner = signerAddress ? assertValidSolanaAddress(signerAddress, 'signerAddress') : '';
    const updatedRun = attachOnchainReceiptToRun(sanitizeText(runId, 24), {
      signature: cleanSig,
      memoText: cleanMemo,
      signerAddress: cleanSigner,
      ...verification,
    });
    res.json({
      runId: sanitizeText(runId, 24),
      signature: cleanSig,
      memoText: cleanMemo,
      signerAddress: cleanSigner,
      ...verification,
      attachedToAuditLog: Boolean(updatedRun),
    });
  } catch (err) {
    res.status(400).json({ error: err.message || 'Failed to confirm Devnet attestation signature.' });
  }
});

// Serve built Vite SPA in production (Render / `npm start`)
const distDir = path.join(repoRoot, 'dist');
if (fs.existsSync(distDir)) {
  app.use(express.static(distDir));
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api')) return next();
    res.sendFile(path.join(distDir, 'index.html'));
  });
}

app.use(apiNotFoundHandler);
app.use(apiErrorHandler);

app.listen(PORT, () => {
  console.log(`[Nchedo] API & Agent Server running at http://localhost:${PORT}`);
});
