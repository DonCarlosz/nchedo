export const DEFAULT_NCHEDO_POLICY = {
  maxQuoteDivergencePct: 2.0,
  minLiquidityUsd: 25_000,
  maxTop10ExclLpPct: 50,
  maxDevHoldPct: 15,
  humanApprovalAboveUsd: 250,
  minStablecoinRunwayPct: 35,
  maxSingleVolatileTokenPct: 40,
  allowVerifiedRwaAuthorities: true,
};

function clampNum(val, min, max, fallback) {
  const n = Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}

export function sanitizePolicy(raw = {}) {
  const src = raw && typeof raw === 'object' ? raw : {};
  return {
    maxQuoteDivergencePct: Number(clampNum(src.maxQuoteDivergencePct, 0.1, 50, DEFAULT_NCHEDO_POLICY.maxQuoteDivergencePct).toFixed(2)),
    minLiquidityUsd: Math.round(clampNum(src.minLiquidityUsd, 0, 10_000_000, DEFAULT_NCHEDO_POLICY.minLiquidityUsd)),
    maxTop10ExclLpPct: Number(clampNum(src.maxTop10ExclLpPct, 5, 100, DEFAULT_NCHEDO_POLICY.maxTop10ExclLpPct).toFixed(1)),
    maxDevHoldPct: Number(clampNum(src.maxDevHoldPct, 0, 100, DEFAULT_NCHEDO_POLICY.maxDevHoldPct).toFixed(1)),
    humanApprovalAboveUsd: Math.round(clampNum(src.humanApprovalAboveUsd, 1, 10_000_000, DEFAULT_NCHEDO_POLICY.humanApprovalAboveUsd)),
    minStablecoinRunwayPct: Number(clampNum(src.minStablecoinRunwayPct, 0, 100, DEFAULT_NCHEDO_POLICY.minStablecoinRunwayPct).toFixed(1)),
    maxSingleVolatileTokenPct: Number(clampNum(src.maxSingleVolatileTokenPct, 5, 100, DEFAULT_NCHEDO_POLICY.maxSingleVolatileTokenPct).toFixed(1)),
    allowVerifiedRwaAuthorities:
      src.allowVerifiedRwaAuthorities === undefined
        ? DEFAULT_NCHEDO_POLICY.allowVerifiedRwaAuthorities
        : Boolean(src.allowVerifiedRwaAuthorities),
  };
}

const WORD_NUMBERS = {
  zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5,
  six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
  fifteen: 15, twenty: 20, twentyfive: 25, thirty: 30,
  thirtyfive: 35, forty: 40, fortyfive: 45, fifty: 50,
  sixty: 60, seventy: 70, eighty: 80, hundred: 100,
};

function normalizeSpokenNumbers(input) {
  let text = String(input || '').toLowerCase();
  text = text.replace(/\b(twenty|thirty|forty|fifty)\s+(five)\b/g, (_, a, b) => `${a}${b}`);
  text = text.replace(/\b(\d+(?:\.\d+)?)\s*k\b/g, (_, n) => String(Number(n) * 1000));
  text = text.replace(/\b(\d+(?:\.\d+)?)\s*thousand\b/g, (_, n) => String(Number(n) * 1000));
  text = text.replace(/\b(\d+(?:\.\d+)?)\s*m(?:illion)?\b/g, (_, n) => String(Number(n) * 1_000_000));
  for (const [word, num] of Object.entries(WORD_NUMBERS)) {
    text = text.replace(new RegExp(`\\b${word}\\b`, 'g'), String(num));
  }
  // Combine spoken multipliers like "2 100" -> "200" and "5 1000" -> "5000"
  text = text.replace(/\b(\d+)\s+100\b/g, (_, n) => String(Number(n) * 100));
  text = text.replace(/\b(\d+)\s+1000\b/g, (_, n) => String(Number(n) * 1000));
  return text;
}

/**
 * Deterministic plain-English & voice policy compiler (zero LLM hallucination risk).
 * Converts natural speech/text guardrails into enforceable Nchedo Firewall & Treasury limits.
 */
export function parseNaturalPolicy(text, basePolicy = DEFAULT_NCHEDO_POLICY) {
  const safeInput = String(text || '').slice(0, 1000);
  const policy = sanitizePolicy(basePolicy);
  const normalized = normalizeSpokenNumbers(safeInput);
  const matchedClauses = [];

  // 1. Quote divergence / slippage cap (e.g. "differs more than 2%", "slippage over 3%")
  const divMatch = normalized.match(/(?:quote|price|diverge\w*|spread|slippage)[^.\n,;]{0,40}?(?:more than|over|above|exceed\w*|max|>)\s*(\d+(?:\.\d+)?)\s*%/);
  if (divMatch) {
    policy.maxQuoteDivergencePct = Number(divMatch[1]);
    matchedClauses.push(`Max Quote Divergence: ${policy.maxQuoteDivergencePct}%`);
  }

  // 2. Minimum pool liquidity (e.g. "liquidity under $50000", "require $75000 liquidity", "at least $100000 liquidity")
  const liqMatch =
    normalized.match(/(?:liquidity|pool|reserve)[^.\n,;]{0,30}?(?:under|below|less than|min\w*|at least|require\w*|<)\s*\$?\s*(\d+(?:,\d{3})*(?:\.\d+)?)/) ||
    normalized.match(/(?:under|below|less than|at least|require\w*|need\w*|min(?:imum)?)\s*\$?\s*(\d+(?:,\d{3})*(?:\.\d+)?)\s*(?:usd|dollars?)?\s*(?:in\s+)?(?:pool\s+)?(?:liquidity|pool|reserve)/);
  if (liqMatch) {
    policy.minLiquidityUsd = Number(liqMatch[1].replace(/,/g, ''));
    matchedClauses.push(`Min Pool Liquidity: $${policy.minLiquidityUsd.toLocaleString()}`);
  }

  // 3. Top-10 non-LP whale concentration (e.g. "top 10 hold over 45%", "whales over 40%")
  const whaleMatch = normalized.match(/(?:top\s*10|holders?|whales?|concentration)[^.\n,;]{0,35}?(?:over|above|more than|exceed\w*|max|>)\s*(\d+(?:\.\d+)?)\s*%/);
  if (whaleMatch) {
    policy.maxTop10ExclLpPct = Number(whaleMatch[1]);
    matchedClauses.push(`Max Top-10 Non-LP Share: ${policy.maxTop10ExclLpPct}%`);
  }

  // 4. Human approval threshold (e.g. "confirm above $200", "human approval over $500")
  // Excludes percentage numbers via (?!\s*%) and avoids matching "never approve swaps where quote diverges..."
  const humanMatch = normalized.match(
    /(?:human\s+approval|human\s+confirm\w*|ask\s+(?:me|human|for\s+approval)|require\s+human|confirm|approval|intercept|leash)[^.\n,;]{0,35}?(?:above|over|more than|exceed\w*|>)\s*\$?\s*(\d+(?:,\d{3})*(?:\.\d+)?)(?!\s*%)/
  );
  if (humanMatch) {
    policy.humanApprovalAboveUsd = Number(humanMatch[1].replace(/,/g, ''));
    matchedClauses.push(`Human Approval Above: $${policy.humanApprovalAboveUsd.toLocaleString()}`);
  }

  // 5. Treasury stablecoin runway floor (e.g. "stablecoin runway below 35%", "keep at least 40% in usdc")
  const runwayMatch =
    normalized.match(/(?:stablecoin|usdc|runway)[^.\n,;]{0,35}?(?:below|under|less than|min\w*|at least|<)\s*(\d+(?:\.\d+)?)\s*%/) ||
    normalized.match(/(?:at least|keep|minimum)\s*(\d+(?:\.\d+)?)\s*%\s*(?:in\s+)?(?:stablecoins?|usdc|runway)/);
  if (runwayMatch) {
    policy.minStablecoinRunwayPct = Number(runwayMatch[1]);
    matchedClauses.push(`Min Stablecoin Runway: ${policy.minStablecoinRunwayPct}%`);
  }

  // 6. Single-token treasury concentration cap (e.g. "any single token exceeds 30%")
  const singleMatch = normalized.match(/(?:single\s*token|any\s*token|one\s*asset|exposure)[^.\n,;]{0,35}?(?:exceed\w*|over|above|more than|max|>)\s*(\d+(?:\.\d+)?)\s*%/);
  if (singleMatch) {
    policy.maxSingleVolatileTokenPct = Number(singleMatch[1]);
    matchedClauses.push(`Max Single-Asset Cap: ${policy.maxSingleVolatileTokenPct}%`);
  }

  // 7. RWA issuer authority toggle
  if (/block\s+(?:all\s+)?rwa|strict\s+no\s+rwa/i.test(normalized)) {
    policy.allowVerifiedRwaAuthorities = false;
    matchedClauses.push('RWA Issuer Authorities: Blocked');
  } else if (/allow\s+(?:verified\s+)?rwa|tokenized\s+stock/i.test(normalized)) {
    policy.allowVerifiedRwaAuthorities = true;
    matchedClauses.push('RWA Issuer Authorities: Allowed');
  }

  return {
    rawInput: safeInput,
    policy: sanitizePolicy(policy),
    matchedClauses,
  };
}
