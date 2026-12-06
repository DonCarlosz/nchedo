import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  USDC_MINT,
  WRAPPED_SOL_MINT,
  ProvenanceCollector,
  analyzeTokenSafety,
  assertValidSolanaAddress,
  auditSolanaTreasury,
  buildSiblingLinks,
  generateGrounded,
  getComputedFieldDisclaimer,
  verifySwapQuote,
} from './qelvo/index.js';
import { DEFAULT_NCHEDO_POLICY, sanitizePolicy } from './policyParser.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = path.resolve(__dirname, '../data');
const AUDIT_STORE_PATH = path.join(DATA_DIR, 'audit-log.json');

const auditLog = [];
const MAX_AUDIT_LOG = 100;

function saveAuditLogToDisk() {
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    fs.writeFileSync(AUDIT_STORE_PATH, JSON.stringify(auditLog.slice(0, MAX_AUDIT_LOG), null, 2), 'utf8');
  } catch {
    // Non-fatal in ephemeral containers
  }
}

function loadAuditLogFromDisk() {
  try {
    if (!fs.existsSync(AUDIT_STORE_PATH)) return;
    const raw = JSON.parse(fs.readFileSync(AUDIT_STORE_PATH, 'utf8'));
    if (!Array.isArray(raw)) return;
    for (const item of raw.slice(0, MAX_AUDIT_LOG)) {
      if (item && typeof item === 'object' && typeof item.runId === 'string') {
        auditLog.push(item);
      }
    }
  } catch {
    // Ignore corrupt local file
  }
}

loadAuditLogFromDisk();

function pushAuditEntry(entry) {
  auditLog.unshift(entry);
  if (auditLog.length > MAX_AUDIT_LOG) {
    auditLog.length = MAX_AUDIT_LOG;
  }
  saveAuditLogToDisk();
}

export function getAuditLog() {
  return auditLog.slice(0, 30);
}

export function attachOnchainReceiptToRun(runId, receipt) {
  const item = auditLog.find((r) => r.runId === runId);
  if (!item) return null;
  item.onchainReceipt = { ...receipt, anchoredAt: new Date().toISOString() };
  saveAuditLogToDisk();
  return item;
}

/**
 * Mode A: Autonomous 5-Step Solana Trade Firewall Agent.
 * Inspects any proposed agent swap against live CoinGecko security, LP-stripped whale share,
 * RWA issuer awareness, live Jupiter vs. CoinGecko quote truth, breaking AI Coin Insights,
 * and active policy guardrails, returning a strictly cited verdict with clickable [CG-x] pills.
 */
export async function runTradeFirewallAgent(
  cg,
  rwaIndex,
  {
    inputMint = WRAPPED_SOL_MINT,
    outputMint = 'DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263',
    inputAmountUi = 1,
    policy = DEFAULT_NCHEDO_POLICY,
    simulatedBadQuotePct = null,
    byok = null,
    skipLlm = false,
  }
) {
  const cleanInputMint = assertValidSolanaAddress(inputMint, 'inputMint');
  const cleanOutputMint = assertValidSolanaAddress(outputMint, 'outputMint');
  const runId = `nch-${crypto.randomBytes(3).toString('hex')}`;
  const provenance = new ProvenanceCollector('Nchedo');
  const activePolicy = sanitizePolicy(policy);
  const steps = [];

  // Identify which leg is the target long-tail token to audit deeply (prefer non-SOL/non-USDC leg)
  const targetMint =
    cleanOutputMint !== USDC_MINT && cleanOutputMint !== WRAPPED_SOL_MINT ? cleanOutputMint : cleanInputMint;
  inputMint = cleanInputMint;
  outputMint = cleanOutputMint;

  // STEP 1: Deep Token Security & RWA Issuer Audit
  const t1 = Date.now();
  const [targetSafety, inputInfoRes, outputInfoRes] = await Promise.all([
    analyzeTokenSafety(cg, rwaIndex, targetMint, {
      appName: 'Nchedo',
      provenance,
      thresholds: {
        minSafeLiquidityUsd: activePolicy.minLiquidityUsd,
        minCautionLiquidityUsd: Math.min(10_000, activePolicy.minLiquidityUsd),
        maxSafeTop10ExclLpPct: activePolicy.maxTop10ExclLpPct,
        maxCautionTop10ExclLpPct: activePolicy.maxTop10ExclLpPct + 15,
        maxSafeDevHoldPct: activePolicy.maxDevHoldPct,
        maxCautionDevHoldPct: activePolicy.maxDevHoldPct + 5,
        minSafeGtScore: 55,
        minCautionGtScore: 40,
        minPoolAgeHoursSafe: 72,
        maxSafeQuoteDivergencePct: activePolicy.maxQuoteDivergencePct,
        maxCautionQuoteDivergencePct: activePolicy.maxQuoteDivergencePct * 2,
      },
    }),
    inputMint === targetMint ? Promise.resolve(null) : cg.getTokenInfo(inputMint, { provenance }).catch(() => null),
    outputMint === targetMint ? Promise.resolve(null) : cg.getTokenInfo(outputMint, { provenance }).catch(() => null),
  ]);

  const inputDecimals =
    inputMint === WRAPPED_SOL_MINT
      ? 9
      : inputMint === USDC_MINT
        ? 6
        : inputMint === targetMint
          ? targetSafety.token.decimals
          : inputInfoRes?.data?.data?.attributes?.decimals ?? 6;

  const outputDecimals =
    outputMint === WRAPPED_SOL_MINT
      ? 9
      : outputMint === USDC_MINT
        ? 6
        : outputMint === targetMint
          ? targetSafety.token.decimals
          : outputInfoRes?.data?.data?.attributes?.decimals ?? 6;

  const inputSymbol =
    inputMint === WRAPPED_SOL_MINT
      ? 'SOL'
      : inputMint === USDC_MINT
        ? 'USDC'
        : inputMint === targetMint
          ? targetSafety.token.symbol
          : inputInfoRes?.data?.data?.attributes?.symbol || 'TOKEN';

  const outputSymbol =
    outputMint === WRAPPED_SOL_MINT
      ? 'SOL'
      : outputMint === USDC_MINT
        ? 'USDC'
        : outputMint === targetMint
          ? targetSafety.token.symbol
          : outputInfoRes?.data?.data?.attributes?.symbol || 'TOKEN';

  steps.push({
    step: 1,
    tool: 'token_safety_and_rwa_audit',
    status: targetSafety.assessment.verdict === 'BLOCKED' ? 'FLAGGED' : 'OK',
    latencyMs: Date.now() - t1,
    summary: `Audited ${targetSafety.token.symbol} (${targetSafety.token.isRwa ? `Verified RWA: ${targetSafety.token.rwaIssuer?.name}` : 'SPL Token'}): Liquidity $${targetSafety.market.totalReserveUsd.toLocaleString()}, Top-10 non-LP ${targetSafety.security.top10ExclLpPct}%, GT Score ${targetSafety.security.gtScore ?? 'N/A'}.`,
  });

  // STEP 2: CoinGecko Fair Market Truth vs. Live Jupiter Lite Execution Quote
  const t2 = Date.now();
  const quoteCheck = await verifySwapQuote(cg, {
    inputMint,
    outputMint,
    inputAmountUi: Number(inputAmountUi),
    inputDecimals,
    outputDecimals,
    maxSafeDivergencePct: activePolicy.maxQuoteDivergencePct,
    maxCautionDivergencePct: activePolicy.maxQuoteDivergencePct,
    simulatedBadQuotePct,
    appName: 'Nchedo',
    provenance,
  });

  steps.push({
    step: 2,
    tool: 'compare_jupiter_quote_vs_coingecko',
    status: quoteCheck.verdict === 'BLOCKED' ? 'FLAGGED' : 'OK',
    latencyMs: Date.now() - t2,
    summary:
      quoteCheck.quotedOutputUi != null
        ? `${inputAmountUi} ${inputSymbol} ($${quoteCheck.inputValueUsd}) -> Jupiter quote ${quoteCheck.quotedOutputUi} ${outputSymbol} vs CoinGecko fair ${quoteCheck.expectedOutputUi} (${quoteCheck.divergencePct}% spread).`
        : quoteCheck.reason,
  });

  // STEP 3: Breaking Catalyst / Exploit Scan via CoinGecko AI Coin Insights
  const t3 = Date.now();
  const insightsRes = await cg.getInsightsWithFallback({ perPage: 15, provenance });
  const rawCatalysts = Array.isArray(insightsRes.data) ? insightsRes.data : [];
  const targetCoinId = targetSafety.token.coingeckoCoinId;
  const matchedCatalysts = rawCatalysts.filter((item) => {
    const ids = item.related_coin_ids || [];
    return (targetCoinId && ids.includes(targetCoinId)) || ids.includes('solana');
  });

  steps.push({
    step: 3,
    tool: 'scan_coingecko_ai_insights',
    status: 'OK',
    latencyMs: Date.now() - t3,
    summary:
      matchedCatalysts.length > 0
        ? `Matched ${matchedCatalysts.length} live catalyst(s) from CoinGecko ${insightsRes.source} (latest: "${matchedCatalysts[0].title.slice(0, 80)}").`
        : `Scanned ${rawCatalysts.length} live CoinGecko ${insightsRes.source} items: no active exploit or depeg headline matching ${targetSafety.token.symbol}.`,
  });

  // STEP 4: Hard Policy Leash Enforcement (Deterministic, Never Delegated to LLM!)
  const t4 = Date.now();
  const violatedRules = [];

  const authorityBlocked =
    (targetSafety.security.mintAuthorityEnabled || targetSafety.security.freezeAuthorityEnabled) &&
    !(targetSafety.security.issuerAuthorityByDesign && activePolicy.allowVerifiedRwaAuthorities);

  if (authorityBlocked) {
    violatedRules.push({
      rule: 'AUTHORITY_LOCK',
      detail: `Active mint (${targetSafety.security.mintAuthorityEnabled}) or freeze (${targetSafety.security.freezeAuthorityEnabled}) authority detected on non-exempt token.`,
    });
  }

  if (targetSafety.market.totalReserveUsd < activePolicy.minLiquidityUsd) {
    violatedRules.push({
      rule: 'MIN_LIQUIDITY_USD',
      detail: `Pool liquidity ($${targetSafety.market.totalReserveUsd.toLocaleString()}) is below policy floor ($${activePolicy.minLiquidityUsd.toLocaleString()}).`,
    });
  }

  if (!targetSafety.security.issuerAuthorityByDesign && targetSafety.security.top10ExclLpPct > activePolicy.maxTop10ExclLpPct) {
    violatedRules.push({
      rule: 'MAX_TOP10_NON_LP_PCT',
      detail: `Top 10 non-LP holders own ${targetSafety.security.top10ExclLpPct}% (exceeds ${activePolicy.maxTop10ExclLpPct}% cap).`,
    });
  }

  if (
    !targetSafety.security.issuerAuthorityByDesign &&
    targetSafety.security.devHoldingPct != null &&
    targetSafety.security.devHoldingPct > activePolicy.maxDevHoldPct
  ) {
    violatedRules.push({
      rule: 'MAX_DEV_HOLDING_PCT',
      detail: `Deployer holds ${targetSafety.security.devHoldingPct}% (exceeds ${activePolicy.maxDevHoldPct}% cap).`,
    });
  }

  if (quoteCheck.quotedOutputUi === null) {
    violatedRules.push({
      rule: 'EXECUTABLE_ROUTE_REQUIRED',
      detail: quoteCheck.reason,
    });
  } else if (quoteCheck.divergencePct > activePolicy.maxQuoteDivergencePct) {
    violatedRules.push({
      rule: 'MAX_QUOTE_DIVERGENCE_PCT',
      detail: `Jupiter quote is ${quoteCheck.divergencePct}% worse than CoinGecko live market truth (exceeds ${activePolicy.maxQuoteDivergencePct}% firewall cap).`,
    });
  }

  let decision = 'APPROVED_AUTONOMOUS';
  let decisionReason = `Passed all ${steps.length} verification layers and sits within your $${activePolicy.humanApprovalAboveUsd} autonomous spend leash.`;

  if (violatedRules.length > 0) {
    decision = 'FIREWALL_BLOCKED';
    decisionReason = `Blocked by Nchedo Policy Leash (${violatedRules.length} rule violation${violatedRules.length > 1 ? 's' : ''}): ${violatedRules[0].detail}`;
  } else if (quoteCheck.inputValueUsd > activePolicy.humanApprovalAboveUsd) {
    decision = 'HUMAN_APPROVAL_REQUIRED';
    decisionReason = `Passed all safety & quote checks, but trade size ($${quoteCheck.inputValueUsd.toFixed(2)}) exceeds your $${activePolicy.humanApprovalAboveUsd} autonomous leash. Awaiting explicit human wallet signature.`;
  }

  steps.push({
    step: 4,
    tool: 'enforce_policy_leash',
    status: decision === 'FIREWALL_BLOCKED' ? 'BLOCKED' : decision === 'HUMAN_APPROVAL_REQUIRED' ? 'INTERCEPTED' : 'APPROVED',
    latencyMs: Date.now() - t4,
    summary: decisionReason,
  });

  // STEP 5: Strictly Grounded Cited Memo via Gemini 3.5 Flash (skipped on silent background live ticks to save quota)
  const t5 = Date.now();
  const provEnvelope = provenance.toEnvelope();
  const cgCallId = provEnvelope.citations.find((c) => c.provider === 'coingecko')?.callId || 'CG-1';
  const jupCallId = provEnvelope.citations.find((c) => c.provider === 'jupiter')?.callId || cgCallId;

  let memoResult = null;
  if (skipLlm) {
    steps.push({
      step: 5,
      tool: 'synthesize_cited_memo',
      status: 'OK',
      latencyMs: Date.now() - t5,
      summary: `Live background sync verified ${provEnvelope.totalCalls} live API calls (preserved cited memo).`,
    });
  } else {
    memoResult = await generateGrounded({
      taskPrompt: `You are Nchedo, a strictly grounded Solana trade firewall agent.
Write a crisp 2-3 sentence verdict explaining why this proposed swap (${inputAmountUi} ${inputSymbol} -> ${outputSymbol}) received decision "${decision}".
MANDATORY: Attach exact inline citation tags like [CG-1], [CG-2], [${jupCallId}] from provenance.citations after every numeric figure (price, liquidity, top-10 %, GT score, divergence %). Do NOT invent any number.`,
      verifiedContext: {
        swap: { inputAmountUi, inputSymbol, outputSymbol, inputValueUsd: quoteCheck.inputValueUsd },
        decision,
        violatedRules,
        token: targetSafety.token,
        market: targetSafety.market,
        security: targetSafety.security,
        quote: {
          expectedOutputUi: quoteCheck.expectedOutputUi,
          quotedOutputUi: quoteCheck.quotedOutputUi,
          divergencePct: quoteCheck.divergencePct,
          priceImpactPct: quoteCheck.priceImpactPct,
        },
        matchedCatalysts: matchedCatalysts.slice(0, 2),
        provenance: provEnvelope,
      },
      byok,
      fast: true,
      maxOutputTokens: 350,
      timeoutMs: 12_000,
      fallbackFn: () =>
        `Nchedo verdict: ${decision}. ${targetSafety.token.symbol} trades at $${targetSafety.market.priceUsd} with $${targetSafety.market.totalReserveUsd.toLocaleString()} pool liquidity [${cgCallId}] and ${targetSafety.security.top10ExclLpPct}% top-10 non-LP concentration [${cgCallId}]. Live quote spread vs. CoinGecko fair price is ${quoteCheck.divergencePct ?? 'N/A'}% [${jupCallId}].`,
    });

    steps.push({
      step: 5,
      tool: 'synthesize_cited_memo',
      status: 'OK',
      latencyMs: Date.now() - t5,
      summary: `Generated grounded verdict via ${memoResult.model} (${memoResult.mode}) citing ${provEnvelope.totalCalls} live API calls.`,
    });
  }

  const siblingLinks = buildSiblingLinks({
    mint: targetMint,
    source: 'nchedo',
    brief: {
      title: `Nchedo Firewall: ${decision} (${inputSymbol} -> ${outputSymbol})`,
      verdict: decision,
      mint: targetMint,
      symbol: targetSafety.token.symbol,
      headline: (memoResult?.output || decisionReason).slice(0, 220),
      stats: [
        { label: 'Decision', value: decision.replace(/_/g, ' ') },
        { label: 'Liquidity', value: `$${targetSafety.market.totalReserveUsd.toLocaleString()}` },
        { label: 'Quote Spread', value: `${quoteCheck.divergencePct ?? 'N/A'}%` },
        { label: 'Top 10 Non-LP', value: `${targetSafety.security.top10ExclLpPct}%` },
      ],
    },
  });

  const result = {
    runId,
    timestamp: new Date().toISOString(),
    liveRefresh: Boolean(skipLlm),
    swap: {
      inputMint,
      outputMint,
      inputSymbol,
      outputSymbol,
      inputAmountUi: Number(inputAmountUi),
      inputValueUsd: quoteCheck.inputValueUsd,
      quotedOutputUi: quoteCheck.quotedOutputUi,
      expectedOutputUi: quoteCheck.expectedOutputUi,
      divergencePct: quoteCheck.divergencePct,
      priceImpactPct: quoteCheck.priceImpactPct,
      routeDexes: quoteCheck.routeDexes,
      isSimulatedAdversarialQuote: Boolean(quoteCheck.isSimulatedAdversarialQuote),
    },
    decision, // APPROVED_AUTONOMOUS | HUMAN_APPROVAL_REQUIRED | FIREWALL_BLOCKED
    decisionReason,
    violatedRules,
    policyApplied: activePolicy,
    targetSafety: {
      token: targetSafety.token,
      market: targetSafety.market,
      security: targetSafety.security,
      assessment: targetSafety.assessment,
    },
    catalysts: matchedCatalysts.slice(0, 3),
    groundedMemo: memoResult
      ? {
          text: memoResult.output,
          model: memoResult.model,
          provider: memoResult.provider,
          mode: memoResult.mode,
        }
      : null,
    steps,
    siblingLinks,
    computedDisclaimer: getComputedFieldDisclaimer('Nchedo'),
    provenance: provEnvelope,
  };

  if (!skipLlm) {
    pushAuditEntry({
      runId,
      timestamp: result.timestamp,
      type: 'TRADE_FIREWALL',
      pair: `${inputAmountUi} ${inputSymbol} -> ${outputSymbol}`,
      valueUsd: quoteCheck.inputValueUsd,
      decision,
      divergencePct: quoteCheck.divergencePct,
      callsCount: provEnvelope.totalCalls,
      onchainReceipt: null,
    });
  }

  return result;
}

/**
 * Mode B: Autonomous Squads v4 DAO Treasury Guardian Agent.
 * Audits real Solana wallet holdings/PnL against policy and drafts liquidity-capped
 * Squads multisig rebalance proposals with grounded CoinGecko citations.
 */
export async function runTreasuryGuardianAgent(
  cg,
  { walletAddress, policy = DEFAULT_NCHEDO_POLICY, byok = null, skipLlm = false }
) {
  const cleanWallet = assertValidSolanaAddress(walletAddress, 'wallet / Squads vault address');
  const runId = `trs-${crypto.randomBytes(3).toString('hex')}`;
  const provenance = new ProvenanceCollector('Nchedo');
  const cleanPolicy = sanitizePolicy(policy);
  const activePolicy = {
    minStablecoinRunwayPct: cleanPolicy.minStablecoinRunwayPct,
    maxSingleVolatileTokenPct: cleanPolicy.maxSingleVolatileTokenPct,
    minPoolLiquidityUsd: cleanPolicy.minLiquidityUsd,
    maxPoolExitSharePct: 5,
  };

  const [treasury, insightsRes] = await Promise.all([
    auditSolanaTreasury(cg, cleanWallet, { policy: activePolicy, appName: 'Nchedo', provenance }),
    cg.getInsightsWithFallback({ perPage: 12, provenance }),
  ]);

  const holdingCoinIds = new Set(treasury.holdings.map((h) => h.coingeckoCoinId).filter(Boolean));
  const relevantInsights = (Array.isArray(insightsRes.data) ? insightsRes.data : [])
    .filter((i) => (i.related_coin_ids || []).some((id) => holdingCoinIds.has(id) || id === 'solana'))
    .slice(0, 3);

  // Synthesize exportable Squads v4 Multisig Proposal JSON ready for DAO signers
  const squadsProposal =
    treasury.proposedActions.length > 0
      ? {
          protocol: 'Squads v4 Multisig',
          vaultAddress: treasury.walletAddress,
          proposalTitle: `Nchedo Automated Risk Rebalance (${treasury.status})`,
          createdAt: new Date().toISOString(),
          policyBreaches: treasury.breaches.map((b) => b.code),
          instructions: treasury.proposedActions.map((act, idx) => ({
            step: idx + 1,
            program: 'Jupiter Swap Aggregator v6 via Squads Vault CPI',
            inputMint: act.sellMint,
            inputSymbol: act.sellSymbol,
            inputAmountUi: act.sellAmount,
            outputMint: act.buyMint,
            outputSymbol: act.buySymbol,
            maxSlippageBps: 100,
            liquidityCapApplied: act.liquidityCapApplied,
            estimatedPoolSharePct: act.estimatedPoolImpactSharePct,
            rationale: act.rationale,
          })),
        }
      : null;

  const provEnvelope = provenance.toEnvelope();
  const cgCallId = provEnvelope.citations[0]?.callId || 'CG-1';

  const memoResult = skipLlm
    ? null
    : await generateGrounded({
        taskPrompt: `You are Nchedo, an autonomous Solana Squads DAO Treasury Risk Agent.
Write a crisp 2-3 sentence executive briefing for DAO signers summarizing wallet value, stablecoin runway %, policy breaches, and recommended liquidity-capped Squads rebalance action (if any).
MANDATORY: Attach exact inline citation tags [CG-1], [CG-2] from provenance.citations after every figure. Never invent numbers.`,
        verifiedContext: {
          summary: treasury.summary,
          status: treasury.status,
          policy: activePolicy,
          breaches: treasury.breaches,
          proposedActions: treasury.proposedActions,
          topHoldings: treasury.holdings.slice(0, 5),
          relevantInsights,
          provenance: provEnvelope,
        },
        byok,
        fast: true,
        maxOutputTokens: 350,
        timeoutMs: 12_000,
        fallbackFn: () =>
          `Treasury holds $${treasury.summary.totalVerifiedValueUsd.toLocaleString()} across ${treasury.summary.holdingsCount} verified Solana positions with ${treasury.summary.stablecoinRunwayPct}% stablecoin runway [${cgCallId}]. Status: ${treasury.status} (${treasury.breaches.length} policy breach(es)).`,
      });

  const siblingLinks = buildSiblingLinks({
    wallet: cleanWallet,
    source: 'nchedo',
    brief: {
      title: `Squads Treasury Audit: ${treasury.status}`,
      verdict: treasury.status,
      headline: (memoResult?.output || `Status: ${treasury.status} (${treasury.breaches.length} breaches).`).slice(0, 220),
      stats: [
        { label: 'Treasury Value', value: `$${treasury.summary.totalVerifiedValueUsd.toLocaleString()}` },
        { label: 'Stable Runway', value: `${treasury.summary.stablecoinRunwayPct}%` },
        { label: 'Breaches', value: String(treasury.breaches.length) },
      ],
    },
  });

  if (!skipLlm) {
    pushAuditEntry({
      runId,
      timestamp: new Date().toISOString(),
      type: 'SQUADS_TREASURY',
      pair: `${cleanWallet.slice(0, 4)}...${cleanWallet.slice(-4)} (${treasury.holdings.length} tokens)`,
      valueUsd: treasury.summary.totalVerifiedValueUsd,
      decision: treasury.status,
      divergencePct: null,
      callsCount: provEnvelope.totalCalls,
      onchainReceipt: null,
    });
  }

  return {
    runId,
    timestamp: new Date().toISOString(),
    liveRefresh: Boolean(skipLlm),
    ...treasury,
    relevantInsights,
    squadsProposal,
    groundedMemo: memoResult
      ? {
          text: memoResult.output,
          model: memoResult.model,
          provider: memoResult.provider,
          mode: memoResult.mode,
        }
      : null,
    siblingLinks,
    provenance: provEnvelope,
  };
}

/**
 * Mode C: Autonomous "Why Did It Move?" & Solana Pool Anomaly Watch Scanner.
 */
export async function runAutonomousMarketWatch(cg, { byok = null, skipLlm = false } = {}) {
  const provenance = new ProvenanceCollector('Nchedo');
  const [moversRes, trendingRes, insightsRes] = await Promise.all([
    cg.getTopGainersLosers({ duration: '24h', provenance }),
    cg.getTrendingPools({ provenance }),
    cg.getInsightsWithFallback({ perPage: 10, provenance }),
  ]);

  const gainers = (moversRes.data?.top_gainers || []).slice(0, 4);
  const losers = (moversRes.data?.top_losers || []).slice(0, 4);
  const trendingPools = (trendingRes.data?.data || []).slice(0, 5).map((p) => {
    const baseId = p?.relationships?.base_token?.data?.id || '';
    const mint = baseId.startsWith('solana_') ? baseId.slice('solana_'.length) : baseId;
    return {
      name: p.attributes?.name,
      mint,
      priceUsd: Number(p.attributes?.base_token_price_usd || 0),
      change24hPct: Number(Number(p.attributes?.price_change_percentage?.h24 || 0).toFixed(2)),
      reserveUsd: Math.round(Number(p.attributes?.reserve_in_usd || 0)),
      volume24hUsd: Math.round(Number(p.attributes?.volume_usd?.h24 || 0)),
    };
  });
  const insights = (Array.isArray(insightsRes.data) ? insightsRes.data : []).slice(0, 5);
  const provEnvelope = provenance.toEnvelope();

  const memoResult = skipLlm
    ? null
    : await generateGrounded({
        taskPrompt: `You are Nchedo's 24/7 autonomous "Why Did It Move?" Solana market catalyst watcher.
Summarize today's biggest market move and top Solana trending pool shift in 2 crisp sentences, citing [CG-1], [CG-2], [CG-3] inline for every figure.`,
        verifiedContext: {
          topGainer: gainers[0] || null,
          topLoser: losers[0] || null,
          topSolanaPool: trendingPools[0] || null,
          latestInsights: insights.slice(0, 3),
          provenance: provEnvelope,
        },
        byok,
        fast: true,
        maxOutputTokens: 350,
        timeoutMs: 12_000,
        fallbackFn: () =>
          `Top mover: ${gainers[0]?.name || 'N/A'} (${Number(gainers[0]?.usd_24h_change || 0).toFixed(1)}%) [CG-1]. Top trending Solana pool: ${trendingPools[0]?.name || 'N/A'} ($${(trendingPools[0]?.volume24hUsd || 0).toLocaleString()} 24h vol) [CG-2].`,
      });

  const siblingLinks = buildSiblingLinks({
    mint: trendingPools[0]?.mint || null,
    source: 'nchedo',
    brief: {
      title: 'Nchedo Live Catalyst Watch',
      verdict: 'MARKET_ALERT',
      headline: (memoResult?.output || `Top trending pool: ${trendingPools[0]?.name || 'Solana'}`).slice(0, 220),
      stats: [
        { label: 'Top Gainer', value: `${gainers[0]?.symbol?.toUpperCase() || 'N/A'} +${Number(gainers[0]?.usd_24h_change || 0).toFixed(1)}%` },
        { label: 'Top Pool', value: trendingPools[0]?.name || 'Solana' },
      ],
    },
  });

  return {
    timestamp: new Date().toISOString(),
    liveRefresh: Boolean(skipLlm),
    gainers,
    losers,
    trendingPools,
    insights,
    groundedBrief: memoResult
      ? {
          text: memoResult.output,
          model: memoResult.model,
          mode: memoResult.mode,
        }
      : null,
    siblingLinks,
    computedDisclaimer: getComputedFieldDisclaimer('Nchedo'),
    provenance: provEnvelope,
  };
}
