import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Lock,
  Mic,
  MicOff,
  RotateCcw,
  ShieldCheck,
  Sliders,
  Sparkles,
  Wallet,
} from 'lucide-react';

const RISK_PROFILES = [
  {
    id: 'conservative',
    label: 'Conservative Shield',
    summary: 'Strict 1% spread, $100K liquidity, approve above $100',
    policy: {
      maxQuoteDivergencePct: 1.0,
      minLiquidityUsd: 100_000,
      maxTop10ExclLpPct: 35,
      maxDevHoldPct: 10,
      humanApprovalAboveUsd: 100,
      minStablecoinRunwayPct: 50,
      maxSingleVolatileTokenPct: 30,
      allowVerifiedRwaAuthorities: true,
    },
  },
  {
    id: 'balanced',
    label: 'Balanced Default',
    summary: '2% spread, $25K liquidity, approve above $250',
    policy: {
      maxQuoteDivergencePct: 2.0,
      minLiquidityUsd: 25_000,
      maxTop10ExclLpPct: 50,
      maxDevHoldPct: 15,
      humanApprovalAboveUsd: 250,
      minStablecoinRunwayPct: 35,
      maxSingleVolatileTokenPct: 40,
      allowVerifiedRwaAuthorities: true,
    },
  },
  {
    id: 'active',
    label: 'Active Trader',
    summary: '3% spread, $15K liquidity, approve above $1,000',
    policy: {
      maxQuoteDivergencePct: 3.0,
      minLiquidityUsd: 15_000,
      maxTop10ExclLpPct: 60,
      maxDevHoldPct: 20,
      humanApprovalAboveUsd: 1_000,
      minStablecoinRunwayPct: 25,
      maxSingleVolatileTokenPct: 50,
      allowVerifiedRwaAuthorities: true,
    },
  },
];

const GUIDED_RULES = [
  {
    key: 'humanApprovalAboveUsd',
    title: 'Human Approval Spend Cap',
    direction: 'Require manual wallet confirmation if swap is greater than',
    unit: '$',
    unitPos: 'prefix',
    step: 50,
    min: 1,
    max: 10_000_000,
    presets: [
      { label: '$100', value: 100 },
      { label: '$250', value: 250 },
      { label: '$1,000', value: 1000 },
      { label: '$5,000', value: 5000 },
      { label: '$10,000', value: 10000 },
    ],
  },
  {
    key: 'minLiquidityUsd',
    title: 'Minimum Pool Liquidity',
    direction: 'Block token if DEX pool reserve is less than',
    unit: '$',
    unitPos: 'prefix',
    step: 5000,
    min: 0,
    max: 10_000_000,
    presets: [
      { label: '$10K', value: 10000 },
      { label: '$25K', value: 25000 },
      { label: '$50K', value: 50000 },
      { label: '$100K', value: 100000 },
      { label: '$250K', value: 250000 },
    ],
  },
  {
    key: 'maxQuoteDivergencePct',
    title: 'Max Price Spread Cap',
    direction: 'Block swap if Jupiter quote is worse than CoinGecko by more than',
    unit: '%',
    unitPos: 'suffix',
    step: 0.5,
    min: 0.1,
    max: 50,
    presets: [
      { label: '0.5%', value: 0.5 },
      { label: '1%', value: 1 },
      { label: '2%', value: 2 },
      { label: '3%', value: 3 },
      { label: '5%', value: 5 },
    ],
  },
  {
    key: 'maxTop10ExclLpPct',
    title: 'Max Top-10 Whale Share',
    direction: 'Block token if top 10 non-LP wallets hold more than',
    unit: '%',
    unitPos: 'suffix',
    step: 5,
    min: 5,
    max: 100,
    presets: [
      { label: '25%', value: 25 },
      { label: '35%', value: 35 },
      { label: '50%', value: 50 },
      { label: '65%', value: 65 },
    ],
  },
  {
    key: 'maxDevHoldPct',
    title: 'Max Creator / Dev Share',
    direction: 'Block token if deployer wallet holds more than',
    unit: '%',
    unitPos: 'suffix',
    step: 1,
    min: 0,
    max: 100,
    presets: [
      { label: '5%', value: 5 },
      { label: '10%', value: 10 },
      { label: '15%', value: 15 },
      { label: '25%', value: 25 },
    ],
  },
  {
    key: 'minStablecoinRunwayPct',
    title: 'DAO Stablecoin Runway',
    direction: 'Alert treasury if stablecoins (USDC/USDT) drop below',
    unit: '%',
    unitPos: 'suffix',
    step: 5,
    min: 0,
    max: 100,
    presets: [
      { label: '20%', value: 20 },
      { label: '35%', value: 35 },
      { label: '50%', value: 50 },
      { label: '70%', value: 70 },
    ],
  },
  {
    key: 'maxSingleVolatileTokenPct',
    title: 'Max Single Volatile Asset',
    direction: 'Draft rebalance trim if any single volatile token exceeds',
    unit: '%',
    unitPos: 'suffix',
    step: 5,
    min: 5,
    max: 100,
    presets: [
      { label: '20%', value: 20 },
      { label: '30%', value: 30 },
      { label: '40%', value: 40 },
      { label: '50%', value: 50 },
    ],
  },
];

function buildRuleSentence(p) {
  return [
    `Require human approval for swaps greater than $${Number(p.humanApprovalAboveUsd || 250).toLocaleString()}`,
    `require at least $${Number(p.minLiquidityUsd || 25000).toLocaleString()} pool liquidity`,
    `block quote spread greater than ${p.maxQuoteDivergencePct}%`,
    `block top 10 whales over ${p.maxTop10ExclLpPct}%`,
    `block dev holding over ${p.maxDevHoldPct}%`,
    `keep at least ${p.minStablecoinRunwayPct}% in stablecoins`,
    `cap single volatile asset at ${p.maxSingleVolatileTokenPct}%`,
    p.allowVerifiedRwaAuthorities ? 'allow verified RWA tokenized stocks' : 'block all RWA issuer authorities',
  ].join(', ') + '.';
}

export function PolicyLeashBar({
  policy,
  defaultPolicy,
  wallet,
  onConnectWallet,
  onApplyPolicyDirect,
  onCompilePolicy,
  onResetPolicy,
  compiling,
}) {
  const isLocked = !wallet?.address;
  const [builderOpen, setBuilderOpen] = useState(Boolean(wallet?.address));
  const [draftPolicy, setDraftPolicy] = useState(policy);
  const [inputText, setInputText] = useState(() => buildRuleSentence(policy));
  const [matchedClauses, setMatchedClauses] = useState([]);
  const [feedback, setFeedback] = useState(null); // { type: 'success' | 'warning' | 'error', text }
  const [listening, setListening] = useState(false);
  const [voiceError, setVoiceError] = useState('');
  const recognitionRef = useRef(null);

  // Open guided builder automatically right when the user connects their wallet
  useEffect(() => {
    if (wallet?.address) {
      setBuilderOpen(true);
    }
  }, [wallet?.address]);

  // Keep guided rule inputs & auto-saturated rule box synced with active policy
  useEffect(() => {
    setDraftPolicy(policy);
    setInputText(buildRuleSentence(policy));
  }, [policy]);

  const updateGuidedField = (key, rawVal, min, max) => {
    if (isLocked) return;
    const nextVal = rawVal === '' ? '' : Number(rawVal);
    const updatedDraft = { ...draftPolicy, [key]: nextVal };
    setDraftPolicy(updatedDraft);

    if (nextVal !== '' && Number.isFinite(nextVal)) {
      const clamped = Math.min(max, Math.max(min, nextVal));
      const cleanPolicy = { ...draftPolicy, [key]: clamped };
      setInputText(buildRuleSentence(cleanPolicy));
      setFeedback({ type: 'info', text: 'Rule preview updated. Click Compile & Apply Leash to lock in changes.' });
    }
  };

  const handleQuickPresetClick = (key, value) => {
    if (isLocked) return;
    const nextPolicy = { ...policy, [key]: value };
    setDraftPolicy(nextPolicy);
    const sentence = buildRuleSentence(nextPolicy);
    setInputText(sentence);
    onApplyPolicyDirect?.(nextPolicy);
    setMatchedClauses([`Updated ${GUIDED_RULES.find((r) => r.key === key)?.title || key}`]);
    setFeedback({ type: 'success', text: 'Rule applied immediately and synced to your active Policy Leash.' });
  };

  const handleRwaToggle = (allow) => {
    if (isLocked) return;
    const nextPolicy = { ...policy, allowVerifiedRwaAuthorities: allow };
    setDraftPolicy(nextPolicy);
    setInputText(buildRuleSentence(nextPolicy));
    onApplyPolicyDirect?.(nextPolicy);
    setMatchedClauses([allow ? 'RWA Issuer Authorities: Allowed' : 'RWA Issuer Authorities: Blocked']);
    setFeedback({ type: 'success', text: 'RWA policy rule applied immediately.' });
  };

  const handleProfileClick = (profile) => {
    if (isLocked) return;
    setDraftPolicy(profile.policy);
    setInputText(buildRuleSentence(profile.policy));
    onApplyPolicyDirect?.(profile.policy);
    setMatchedClauses([`Profile: ${profile.label}`]);
    setFeedback({ type: 'success', text: `Applied "${profile.label}" preset across Firewall and Treasury.` });
  };

  const handleCompile = async (textOverride) => {
    if (isLocked) {
      setFeedback({ type: 'warning', text: 'Connect your Solana wallet first to compile or modify your Policy Leash.' });
      return;
    }
    const query = (textOverride ?? inputText).trim();
    if (!query) {
      setFeedback({ type: 'warning', text: 'Enter a rule or pick filter options above before compiling.' });
      return;
    }
    setVoiceError('');
    setFeedback(null);
    try {
      const result = await onCompilePolicy(query);
      if (result?.matchedClauses?.length > 0) {
        setMatchedClauses(result.matchedClauses);
        if (result.formattedRule) setInputText(result.formattedRule);
        setFeedback({
          type: 'success',
          text: `Compiled and applied ${result.matchedClauses.length} active rule${result.matchedClauses.length > 1 ? 's' : ''} to your wallet leash.`,
        });
      } else {
        setMatchedClauses([]);
        setFeedback({
          type: 'warning',
          text: 'No numeric rule phrases were recognized in that text. Try the guided buttons above or phrasing like "greater than $10,000", "require at least $50,000 liquidity", or "spread over 1.5%".',
        });
      }
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err.message || 'Could not compile Policy Leash. Please check your connection and try again.',
      });
    }
  };

  const toggleVoice = () => {
    if (isLocked) return;
    setVoiceError('');
    if (listening && recognitionRef.current) {
      recognitionRef.current.stop();
      setListening(false);
      return;
    }

    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) {
      setVoiceError('Browser speech recognition is unavailable here. Use the guided controls or type rules directly.');
      return;
    }

    const rec = new SpeechRecognition();
    rec.lang = 'en-US';
    rec.interimResults = false;
    rec.maxAlternatives = 1;
    recognitionRef.current = rec;

    rec.onstart = () => setListening(true);
    rec.onend = () => setListening(false);
    rec.onerror = (e) => {
      setListening(false);
      setVoiceError(`Voice capture stopped (${e.error}). You can edit rules using the guided buttons above.`);
    };
    rec.onresult = async (event) => {
      const transcript = event.results?.[0]?.[0]?.transcript || '';
      if (transcript) {
        setInputText(transcript);
        await handleCompile(transcript);
      }
    };
    rec.start();
  };

  const handleReset = () => {
    if (isLocked) return;
    setMatchedClauses([]);
    setVoiceError('');
    onResetPolicy();
    setFeedback({ type: 'success', text: 'Restored default Balanced Policy Leash limits.' });
  };

  const badges = [
    { label: 'HUMAN LEASH', value: `>$${Number(policy.humanApprovalAboveUsd).toLocaleString()}`, tone: 'text-amber-700 border-amber-200 bg-amber-50' },
    { label: 'MIN LIQ', value: `$${Number(policy.minLiquidityUsd).toLocaleString()}`, tone: 'text-emerald-700 border-emerald-200 bg-emerald-50' },
    { label: 'MAX SPREAD', value: `${policy.maxQuoteDivergencePct}%`, tone: 'text-[#1D4ED8] border-[#BFDBFE] bg-[#EFF6FF]' },
    { label: 'TOP-10 NON-LP', value: `<=${policy.maxTop10ExclLpPct}%`, tone: 'text-[#334155] border-[#E2E8F0] bg-[#F8FAFC]' },
    { label: 'MAX DEV', value: `<=${policy.maxDevHoldPct}%`, tone: 'text-[#334155] border-[#E2E8F0] bg-[#F8FAFC]' },
    { label: 'STABLE RUNWAY', value: `>=${policy.minStablecoinRunwayPct}%`, tone: 'text-emerald-700 border-emerald-200 bg-emerald-50' },
    { label: 'SINGLE CAP', value: `<=${policy.maxSingleVolatileTokenPct}%`, tone: 'text-[#334155] border-[#E2E8F0] bg-[#F8FAFC]' },
    {
      label: 'RWA ISSUER',
      value: policy.allowVerifiedRwaAuthorities ? 'EXEMPT' : 'BLOCKED',
      tone: policy.allowVerifiedRwaAuthorities
        ? 'text-[#0369A1] border-sky-200 bg-sky-50'
        : 'text-rose-700 border-rose-200 bg-rose-50',
    },
  ];

  const isModified = JSON.stringify(policy) !== JSON.stringify(defaultPolicy);

  return (
    <section className="panel-card rounded-2xl p-5">
      {/* Header Row */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <Sliders className="h-4 w-4 text-[#2563EB]" />
          <h2 className="font-display text-sm font-bold tracking-wide text-[#0F172A] uppercase">
            Guided Policy Leash Rules
          </h2>
          {isLocked ? (
            <span className="inline-flex items-center gap-1 rounded-md border border-amber-200 bg-amber-50 px-2 py-0.5 font-mono text-[10px] font-bold text-amber-800">
              <Lock className="h-3 w-3" />
              WALLET REQUIRED TO EDIT
            </span>
          ) : (
            <span className="inline-flex items-center gap-1 rounded-md border border-emerald-200 bg-emerald-50 px-2 py-0.5 font-mono text-[10px] font-bold text-emerald-700">
              <ShieldCheck className="h-3 w-3" />
              WALLET UNLOCKED
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {!isLocked && isModified && (
            <button
              type="button"
              onClick={handleReset}
              className="inline-flex items-center gap-1 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-1.5 text-xs font-semibold text-[#475569] transition hover:border-[#2563EB] hover:text-[#0F172A] cursor-pointer"
            >
              <RotateCcw className="h-3 w-3" />
              Reset Defaults
            </button>
          )}
          <button
            type="button"
            onClick={() => setBuilderOpen((v) => !v)}
            className="inline-flex items-center gap-1 rounded-lg border border-[#CBD5E1] bg-white px-3 py-1.5 text-xs font-semibold text-[#0F172A] transition hover:border-[#2563EB] cursor-pointer"
          >
            {builderOpen ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
            {builderOpen ? 'Hide Rule Controls' : 'Customize Rules'}
          </button>
        </div>
      </div>

      {/* Always-Visible Active Rule Summary Chips */}
      <div className="mt-3 flex flex-wrap gap-2">
        {badges.map((b) => (
          <div
            key={b.label}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 font-mono text-[11px] ${b.tone}`}
          >
            <span className="opacity-75">{b.label}</span>
            <span className="font-bold">{b.value}</span>
          </div>
        ))}
      </div>

      {/* Wallet Gate Callout When Disconnected */}
      {isLocked && (
        <div className="mt-3.5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#BFDBFE] bg-[#EFF6FF] px-4 py-3 text-xs text-[#1E3A8A]">
          <div className="flex items-center gap-2">
            <Lock className="h-4 w-4 shrink-0 text-[#2563EB]" />
            <span>
              <strong>Read-only default leash active.</strong> Connect your Solana wallet to edit rule thresholds, choose presets, speak voice rules, or compile a custom Policy Leash.
            </span>
          </div>
          <button
            type="button"
            onClick={onConnectWallet}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-[#2563EB] px-3.5 py-1.5 text-xs font-bold text-white transition hover:bg-[#1D4ED8] cursor-pointer"
          >
            <Wallet className="h-3.5 w-3.5" />
            Connect Wallet to Unlock
          </button>
        </div>
      )}

      {/* Expandable Layman-Friendly Guided Rule Builder */}
      {builderOpen && (
        <div className="mt-4 space-y-4 border-t border-[#E2E8F0] pt-4">
          {/* Step 1: 1-Click Risk Profile Presets */}
          <div>
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-bold text-[#0F172A]">
                Step 1: Pick a starting profile (or adjust any rule individually below)
              </span>
              <span className="font-mono text-[10px] text-[#64748B]">ZERO-LLM DETERMINISTIC ENGINE</span>
            </div>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
              {RISK_PROFILES.map((prof) => {
                const active = JSON.stringify(policy) === JSON.stringify(prof.policy);
                return (
                  <button
                    key={prof.id}
                    type="button"
                    disabled={isLocked}
                    onClick={() => handleProfileClick(prof)}
                    className={`rounded-xl border p-3 text-left transition ${
                      isLocked
                        ? 'cursor-not-allowed border-[#E2E8F0] bg-[#F8FAFC] opacity-60'
                        : active
                          ? 'border-[#2563EB] bg-[#EFF6FF] ring-1 ring-[#2563EB]/20 cursor-pointer'
                          : 'border-[#E2E8F0] bg-[#F8FAFC] hover:border-[#2563EB] hover:bg-white cursor-pointer'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-display text-xs font-bold text-[#0F172A]">{prof.label}</span>
                      {active && (
                        <span className="rounded bg-[#2563EB] px-1.5 py-0.5 font-mono text-[9px] font-bold text-white">
                          ACTIVE
                        </span>
                      )}
                    </div>
                    <p className="mt-1 text-[11px] text-[#475569]">{prof.summary}</p>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Step 2: Visual Guided Rule Cards */}
          <div>
            <div className="mb-2 text-xs font-bold text-[#0F172A]">
              Step 2: Fine-tune any rule with quick buttons or your own exact number
            </div>
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-4">
              {GUIDED_RULES.map((rule) => {
                const currentVal = draftPolicy[rule.key] ?? policy[rule.key];
                return (
                  <div
                    key={rule.key}
                    className={`rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3.5 transition ${
                      isLocked ? 'opacity-65' : 'hover:border-[#CBD5E1]'
                    }`}
                  >
                    <div className="font-display text-xs font-bold text-[#0F172A]">{rule.title}</div>
                    <p className="mt-1 text-[11px] leading-snug text-[#475569]">{rule.direction}:</p>

                    <div className="mt-2.5 flex items-center gap-1.5">
                      {rule.unitPos === 'prefix' && (
                        <span className="rounded-lg border border-[#CBD5E1] bg-white px-2.5 py-1.5 font-mono text-xs font-bold text-[#475569]">
                          {rule.unit}
                        </span>
                      )}
                      <input
                        type="number"
                        step={rule.step}
                        min={rule.min}
                        max={rule.max}
                        disabled={isLocked}
                        value={currentVal}
                        onChange={(e) => updateGuidedField(rule.key, e.target.value, rule.min, rule.max)}
                        className="w-full rounded-lg border border-[#CBD5E1] bg-white px-2.5 py-1.5 font-mono text-xs font-bold text-[#0F172A] disabled:cursor-not-allowed focus:border-[#2563EB] focus:outline-none"
                      />
                      {rule.unitPos === 'suffix' && (
                        <span className="rounded-lg border border-[#CBD5E1] bg-white px-2.5 py-1.5 font-mono text-xs font-bold text-[#475569]">
                          {rule.unit}
                        </span>
                      )}
                    </div>

                    <div className="mt-2 flex flex-wrap gap-1">
                      {rule.presets.map((chip) => {
                        const isSelected = Number(policy[rule.key]) === chip.value;
                        return (
                          <button
                            key={chip.label}
                            type="button"
                            disabled={isLocked}
                            onClick={() => handleQuickPresetClick(rule.key, chip.value)}
                            className={`rounded-md px-2 py-0.5 font-mono text-[10px] font-semibold transition ${
                              isLocked
                                ? 'cursor-not-allowed border border-[#E2E8F0] bg-white text-[#94A3B8]'
                                : isSelected
                                  ? 'bg-[#2563EB] text-white cursor-pointer'
                                  : 'border border-[#CBD5E1] bg-white text-[#475569] hover:border-[#2563EB] hover:text-[#2563EB] cursor-pointer'
                            }`}
                          >
                            {chip.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}

              {/* Rule 8: Verified RWA Tokenized Stocks Toggle */}
              <div
                className={`rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3.5 ${
                  isLocked ? 'opacity-65' : ''
                }`}
              >
                <div className="font-display text-xs font-bold text-[#0F172A]">Verified RWA Stocks</div>
                <p className="mt-1 text-[11px] leading-snug text-[#475569]">
                  How to handle regulated tokenized stocks (such as xStocks NVDAx) with issuer mint/freeze controls:
                </p>
                <div className="mt-3 flex flex-col gap-1.5">
                  <button
                    type="button"
                    disabled={isLocked}
                    onClick={() => handleRwaToggle(true)}
                    className={`rounded-lg px-2.5 py-1.5 text-left text-[11px] font-semibold transition ${
                      isLocked
                        ? 'cursor-not-allowed border border-[#E2E8F0] bg-white text-[#94A3B8]'
                        : policy.allowVerifiedRwaAuthorities
                          ? 'bg-[#2563EB] text-white cursor-pointer'
                          : 'border border-[#CBD5E1] bg-white text-[#475569] hover:border-[#2563EB] cursor-pointer'
                    }`}
                  >
                    Allow Verified RWA Issuers (Recommended)
                  </button>
                  <button
                    type="button"
                    disabled={isLocked}
                    onClick={() => handleRwaToggle(false)}
                    className={`rounded-lg px-2.5 py-1.5 text-left text-[11px] font-semibold transition ${
                      isLocked
                        ? 'cursor-not-allowed border border-[#E2E8F0] bg-white text-[#94A3B8]'
                        : !policy.allowVerifiedRwaAuthorities
                          ? 'bg-rose-600 text-white cursor-pointer'
                          : 'border border-[#CBD5E1] bg-white text-[#475569] hover:border-rose-400 cursor-pointer'
                    }`}
                  >
                    Strict: Block All Mint/Freeze Authorities
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* Step 3: Live Auto-Saturated Natural Rule Box + Compile Button + Voice */}
          <div>
            <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
              <label className="text-xs font-bold text-[#0F172A]">
                Step 3: Live Rule Sentence (auto-filled from your selections, or type / speak custom rules)
              </label>
              <span className="text-[11px] text-[#64748B]">
                Example: &ldquo;Require human approval greater than $10,000, min liquidity $50,000&rdquo;
              </span>
            </div>

            <div className="flex flex-col gap-2.5 sm:flex-row sm:items-stretch">
              <div className="relative flex-1">
                <textarea
                  rows={2}
                  disabled={isLocked}
                  value={inputText}
                  onChange={(e) => setInputText(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault();
                      handleCompile();
                    }
                  }}
                  placeholder='Select filters above or type rules: "Require human approval greater than $10,000, require at least $50,000 liquidity, block spread over 1.5%"'
                  className="w-full resize-none rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] px-4 py-2.5 pr-11 text-xs leading-relaxed text-[#0F172A] placeholder:text-[#64748B] disabled:cursor-not-allowed disabled:opacity-65 focus:border-[#2563EB] focus:bg-white focus:outline-none"
                />
                <button
                  type="button"
                  disabled={isLocked}
                  onClick={toggleVoice}
                  title={isLocked ? 'Connect wallet to dictate voice rules' : listening ? 'Stop voice dictation' : 'Dictate policy via microphone'}
                  className={`absolute right-2.5 top-2.5 rounded-lg p-1.5 transition ${
                    isLocked
                      ? 'cursor-not-allowed text-[#94A3B8]'
                      : listening
                        ? 'bg-rose-100 text-rose-600 animate-pulse cursor-pointer'
                        : 'text-[#64748B] hover:bg-[#EFF6FF] hover:text-[#2563EB] cursor-pointer'
                  }`}
                >
                  {listening ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
                </button>
              </div>

              <button
                type="button"
                disabled={isLocked || compiling || !inputText.trim()}
                onClick={() => handleCompile()}
                className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl bg-[#2563EB] px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-[#1D4ED8] disabled:cursor-not-allowed disabled:bg-[#CBD5E1] disabled:text-[#64748B] cursor-pointer"
              >
                {isLocked ? <Lock className="h-4 w-4" /> : <Sparkles className="h-4 w-4" />}
                {compiling ? 'Compiling...' : isLocked ? 'Wallet Locked' : 'Compile & Apply Leash'}
              </button>
            </div>

            {voiceError && <p className="mt-2 text-xs text-amber-700">{voiceError}</p>}

            {feedback && (
              <div
                className={`mt-2.5 flex items-start gap-2 rounded-xl border px-3.5 py-2.5 text-xs font-medium ${
                  feedback.type === 'success'
                    ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                    : feedback.type === 'error'
                      ? 'border-rose-200 bg-rose-50 text-rose-800'
                      : feedback.type === 'info'
                        ? 'border-[#BFDBFE] bg-[#EFF6FF] text-[#1E3A8A]'
                        : 'border-amber-200 bg-amber-50 text-amber-900'
                }`}
              >
                {feedback.type === 'success' ? (
                  <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" />
                ) : (
                  <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                )}
                <span>{feedback.text}</span>
              </div>
            )}

            {matchedClauses.length > 0 && (
              <div className="mt-2.5 flex flex-wrap items-center gap-1.5 text-[11px] text-emerald-700">
                <span className="font-mono font-bold uppercase text-emerald-700">Applied:</span>
                {matchedClauses.map((clause) => (
                  <span key={clause} className="rounded-md border border-emerald-200 bg-emerald-50 px-2 py-0.5 font-mono font-semibold">
                    {clause}
                  </span>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
