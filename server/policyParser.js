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

export function formatPolicyAsRuleSentence(rawPolicy = DEFAULT_NCHEDO_POLICY) {
  const p = sanitizePolicy(rawPolicy);
  return [
    `Require human approval for swaps greater than $${p.humanApprovalAboveUsd.toLocaleString()}`,
    `require at least $${p.minLiquidityUsd.toLocaleString()} pool liquidity`,
    `block quote spread greater than ${p.maxQuoteDivergencePct}%`,
    `block top 10 whales over ${p.maxTop10ExclLpPct}%`,
    `block dev holding over ${p.maxDevHoldPct}%`,
    `keep at least ${p.minStablecoinRunwayPct}% in stablecoins`,
    `cap single volatile asset at ${p.maxSingleVolatileTokenPct}%`,
    p.allowVerifiedRwaAuthorities ? 'allow verified RWA tokenized stocks' : 'block all RWA issuer authorities',
  ].join(', ') + '.';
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
  text = text.replace(/\b(\d+(?:,\d{3})*(?:\.\d+)?)\s*k\b/g, (_, n) => String(Number(n.replace(/,/g, '')) * 1000));
  text = text.replace(/\b(\d+(?:,\d{3})*(?:\.\d+)?)\s*thousand\b/g, (_, n) => String(Number(n.replace(/,/g, '')) * 1000));
  text = text.replace(/\b(\d+(?:,\d{3})*(?:\.\d+)?)\s*m(?:illion)?\b/g, (_, n) => String(Number(n.replace(/,/g, '')) * 1_000_000));
  for (const [word, num] of Object.entries(WORD_NUMBERS)) {
    text = text.replace(new RegExp(`\\b${word}\\b`, 'g'), String(num));
  }
  text = text.replace(/\b(\d+)\s+100\b/g, (_, n) => String(Number(n) * 100));
  text = text.replace(/\b(\d+)\s+1000\b/g, (_, n) => String(Number(n) * 1000));
  return text;
}

function parseCleanNumber(str) {
  return Number(String(str || '').replace(/,/g, ''));
}

/**
 * Deterministic plain-English & voice policy compiler (zero LLM hallucination risk).
 * Converts natural speech, typed rules, or guided builder sentences into enforceable Nchedo limits.
 */
export function parseNaturalPolicy(text, basePolicy = DEFAULT_NCHEDO_POLICY) {
  const safeInput = String(text || '').slice(0, 1200);
  const policy = sanitizePolicy(basePolicy);
  const normalized = normalizeSpokenNumbers(safeInput);
  const matchedClauses = [];

  // 1. Quote divergence / slippage cap (supports "greater than 2%", "over 1.5%", "set spread to 1%", "cap slippage at 2%")
  const divMatch = normalized.match(
    /(?:quote|price|diverge\w*|spread|slippage)[^.\n,;]{0,48}?(?:greater than|more than|over|above|exceed\w*|max(?:imum)?|at most|cap(?:ped)?\s*(?:at|to)|set\s*(?:at|to)|to|at|<=|>=|>|=)\s*(\d+(?:\.\d+)?)\s*%/
  );
  if (divMatch) {
    policy.maxQuoteDivergencePct = parseCleanNumber(divMatch[1]);
    matchedClauses.push(`Max Quote Spread: ${policy.maxQuoteDivergencePct}%`);
  }

  // 2. Minimum pool liquidity (supports "less than $10,000", "at least $50,000 liquidity", "set liquidity to $25,000")
  const liqMatch =
    normalized.match(
      /(?:liquidity|pool\s*reserve|pool\s*depth|reserve)[^.\n,;]{0,40}?(?:less than|under|below|min(?:imum)?|at least|require\w*|need\w*|set\s*(?:at|to)|to|at|>=|<=|<|=)\s*\$?\s*(\d+(?:,\d{3})*(?:\.\d+)?)(?!\s*%)/
    ) ||
    normalized.match(
      /(?:less than|under|below|at least|require\w*|need\w*|min(?:imum)?)\s*\$?\s*(\d+(?:,\d{3})*(?:\.\d+)?)(?!\s*%)\s*(?:usd|dollars?)?\s*(?:in\s+)?(?:dex\s+)?(?:pool\s+)?(?:liquidity|pool|reserve)/
    );
  if (liqMatch) {
    policy.minLiquidityUsd = parseCleanNumber(liqMatch[1]);
    matchedClauses.push(`Min Pool Liquidity: $${policy.minLiquidityUsd.toLocaleString()}`);
  }

  // 3. Top-10 non-LP whale concentration
  const whaleMatch = normalized.match(
    /(?:top\s*-?\s*10|holders?|whales?|concentration)[^.\n,;]{0,42}?(?:greater than|more than|over|above|exceed\w*|max(?:imum)?|at most|cap(?:ped)?\s*(?:at|to)|set\s*(?:at|to)|to|at|<=|>|=)\s*(\d+(?:\.\d+)?)\s*%/
  );
  if (whaleMatch) {
    policy.maxTop10ExclLpPct = parseCleanNumber(whaleMatch[1]);
    matchedClauses.push(`Max Top-10 Non-LP Share: ${policy.maxTop10ExclLpPct}%`);
  }

  // 4. Creator / Developer wallet holding cap
  const devMatch = normalized.match(
    /(?:dev(?:eloper)?|creator|deployer)[^.\n,;]{0,42}?(?:greater than|more than|over|above|exceed\w*|max(?:imum)?|at most|limit(?:ed)?\s*(?:at|to)|cap(?:ped)?\s*(?:at|to)|set\s*(?:at|to)|to|at|<=|>|=)\s*(\d+(?:\.\d+)?)\s*%/
  );
  if (devMatch) {
    policy.maxDevHoldPct = parseCleanNumber(devMatch[1]);
    matchedClauses.push(`Max Dev Holding: ${policy.maxDevHoldPct}%`);
  }

  // 5. Human approval spend cap (supports "greater than $10,000", "above $5000", "swaps over $1,000", excludes %)
  const humanMatch = normalized.match(
    /(?:human\s+approval|manual\s+approval|human\s+confirm\w*|ask\s+(?:me|human|for\s+approval)|require\s+(?:human|manual)|confirm|approval|intercept|leash|spend\s*cap|swap\s*(?:value|size|amount)|swaps?)[^.\n,;]{0,48}?(?:greater than|more than|above|over|exceed\w*|at|to|>=|>|=)\s*\$?\s*(\d+(?:,\d{3})*(?:\.\d+)?)(?!\s*%)/
  );
  if (humanMatch) {
    policy.humanApprovalAboveUsd = parseCleanNumber(humanMatch[1]);
    matchedClauses.push(`Human Approval Greater Than: $${policy.humanApprovalAboveUsd.toLocaleString()}`);
  }

  // 6. Treasury stablecoin runway floor
  const runwayMatch =
    normalized.match(
      /(?:stablecoins?|stables|usdc|runway)[^.\n,;]{0,42}?(?:drop\s+below|less than|below|under|min(?:imum)?|at least|keep|set\s*(?:at|to)|to|at|>=|<|=)\s*(\d+(?:\.\d+)?)\s*%/
    ) ||
    normalized.match(
      /(?:at least|keep|minimum|min)\s*(\d+(?:\.\d+)?)\s*%\s*(?:in\s+)?(?:stablecoins?|stables|usdc|runway)/
    );
  if (runwayMatch) {
    policy.minStablecoinRunwayPct = parseCleanNumber(runwayMatch[1]);
    matchedClauses.push(`Min Stablecoin Runway: ${policy.minStablecoinRunwayPct}%`);
  }

  // 7. Single-token volatile treasury concentration cap
  const singleMatch = normalized.match(
    /(?:single\s*(?:volatile\s*)?(?:token|asset)|any\s*(?:volatile\s*)?(?:token|asset)|one\s*asset|exposure)[^.\n,;]{0,42}?(?:greater than|more than|exceed\w*|over|above|max(?:imum)?|at most|cap(?:ped)?\s*(?:at|to)|set\s*(?:at|to)|to|at|<=|>|=)\s*(\d+(?:\.\d+)?)\s*%/
  );
  if (singleMatch) {
    policy.maxSingleVolatileTokenPct = parseCleanNumber(singleMatch[1]);
    matchedClauses.push(`Max Single-Asset Cap: ${policy.maxSingleVolatileTokenPct}%`);
  }

  // 8. RWA issuer authority toggle
  if (/block\s+(?:all\s+)?(?:rwa|issuer|mint\/freeze)|strict\s+no\s+rwa|disallow\s+rwa/i.test(normalized)) {
    policy.allowVerifiedRwaAuthorities = false;
    matchedClauses.push('RWA Issuer Authorities: Blocked');
  } else if (/allow\s+(?:verified\s+|regulated\s+)?rwa|exempt\s+rwa|tokenized\s+stock/i.test(normalized)) {
    policy.allowVerifiedRwaAuthorities = true;
    matchedClauses.push('RWA Issuer Authorities: Allowed');
  }

  const finalPolicy = sanitizePolicy(policy);
  return {
    rawInput: safeInput,
    policy: finalPolicy,
    matchedClauses,
    formattedRule: formatPolicyAsRuleSentence(finalPolicy),
  };
}
