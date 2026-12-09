import React, { useEffect, useRef, useState } from 'react';
import {
  Activity,
  AlertOctagon,
  ArrowRight,
  BadgeCheck,
  BarChart2,
  CheckCircle2,
  ExternalLink,
  Flame,
  Lock,
  Radio,
  ShieldAlert,
  ShieldCheck,
  ShieldX,
  Sparkles,
  Wallet,
} from 'lucide-react';
import { api } from '../lib/api.js';
import { signAndSendBase64DevnetTx } from '../lib/wallet.js';
import { useLivePolling } from '../lib/useLivePolling.js';
import { LivePulseBar } from './LivePulseBar.jsx';
import { CitedMemo } from './CitedMemo.jsx';

const SOL_MINT = 'So11111111111111111111111111111111111111112';
const BONK_MINT = 'DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263';

function verdictStyle(decision) {
  if (decision === 'APPROVED_AUTONOMOUS') {
    return {
      rail: 'border-l-4 border-l-emerald-600',
      barBg: 'bg-emerald-50/75 border-b border-emerald-200',
      badge: 'bg-emerald-700 text-white',
      text: 'text-emerald-700',
      icon: ShieldCheck,
      label: 'APPROVED AUTONOMOUS',
    };
  }
  if (decision === 'HUMAN_APPROVAL_REQUIRED') {
    return {
      rail: 'border-l-4 border-l-amber-500',
      barBg: 'bg-amber-50/75 border-b border-amber-200',
      badge: 'bg-amber-600 text-white',
      text: 'text-amber-700',
      icon: ShieldAlert,
      label: 'HUMAN APPROVAL REQUIRED',
    };
  }
  return {
    rail: 'border-l-4 border-l-rose-600',
    barBg: 'bg-rose-50/75 border-b border-rose-200',
    badge: 'bg-rose-700 text-white',
    text: 'text-rose-700',
    icon: ShieldX,
    label: 'FIREWALL BLOCKED',
  };
}

function scenarioTagTone(badge, active) {
  if (active) return 'border-white/25 bg-white/10 text-white';
  const b = String(badge || '').toUpperCase();
  if (b === 'PASS' || b === 'SPOT') return 'border-emerald-200 bg-emerald-50 text-emerald-800';
  if (b === 'RWA') return 'border-sky-200 bg-sky-50 text-sky-800';
  if (b === 'LEASH') return 'border-amber-200 bg-amber-50 text-amber-800';
  if (b === 'ATTACK') return 'border-rose-200 bg-rose-50 text-rose-800';
  return 'border-[#CBD5E1] bg-white text-[#334155]';
}

export function FirewallView({
  presets = [],
  policy,
  byok,
  wallet,
  onConnectWallet,
  onRunCompleted,
  initialParams = {},
  onParamsChange,
  incomingFrom = '',
}) {
  const [inputMint, setInputMint] = useState(initialParams.inputMint || SOL_MINT);
  const [outputMint, setOutputMint] = useState(initialParams.outputMint || BONK_MINT);
  const [inputAmountUi, setInputAmountUi] = useState(initialParams.amount || '1');
  const [simulatedBadQuotePct, setSimulatedBadQuotePct] = useState(initialParams.sim || '');
  const [loading, setLoading] = useState(false);
  const [loadingFresh, setLoadingFresh] = useState(false);
  const [activePresetId, setActivePresetId] = useState('');
  const [freshLabel, setFreshLabel] = useState('');
  const [error, setError] = useState('');
  const [result, setResult] = useState(null);
  const isWalletConnected = Boolean(wallet?.address);

  const [attesting, setAttesting] = useState(false);
  const [attestError, setAttestError] = useState('');
  const [attestReceipt, setAttestReceipt] = useState(null);
  const [pricePulse, setPricePulse] = useState('');

  const reqIdRef = useRef(0);
  const lastParamsRef = useRef(null);
  const resultRef = useRef(null);
  const prevPriceRef = useRef(null);
  const policyKey = JSON.stringify(policy);
  const prevPolicyKeyRef = useRef(policyKey);
  resultRef.current = result;

  const executeFirewall = async (override = null, { silent = false } = {}) => {
    const reqId = ++reqIdRef.current;
    const baseParams = {
      inputMint: override?.inputMint ?? inputMint,
      outputMint: override?.outputMint ?? outputMint,
      inputAmountUi: Number(override?.inputAmountUi ?? inputAmountUi),
      simulatedBadQuotePct:
        override !== null
          ? override.simulatedBadQuotePct
          : simulatedBadQuotePct !== ''
            ? Number(simulatedBadQuotePct)
            : null,
    };

    if (!silent) {
      setLoading(true);
      setError('');
      setAttestError('');
      setAttestReceipt(null);
      lastParamsRef.current = baseParams;
      prevPriceRef.current = null;
      onParamsChange?.({
        inputMint: baseParams.inputMint,
        outputMint: baseParams.outputMint,
        amount: String(baseParams.inputAmountUi),
        sim: baseParams.simulatedBadQuotePct != null ? String(baseParams.simulatedBadQuotePct) : '',
      });
    }

    try {
      const data = await api.runFirewall({
        ...baseParams,
        policy,
        byok,
        skipLlm: silent,
      });
      if (reqId !== reqIdRef.current) return false;

      const nextPrice = data?.targetSafety?.market?.priceUsd;
      if (silent && prevPriceRef.current != null && nextPrice != null && nextPrice !== prevPriceRef.current) {
        setPricePulse(nextPrice > prevPriceRef.current ? 'up' : 'down');
        setTimeout(() => setPricePulse(''), 1400);
      }
      if (nextPrice != null) prevPriceRef.current = nextPrice;

      if (silent && resultRef.current) {
        // If live market shift flipped the verdict, trigger a full grounded memo re-synthesis
        if (data.decision !== resultRef.current.decision) {
          executeFirewall(baseParams, { silent: false });
          return true;
        }
        setResult((prev) =>
          prev
            ? {
                ...data,
                runId: prev.runId,
                groundedMemo: prev.groundedMemo,
              }
            : data
        );
      } else {
        setResult(data);
        livePoll.markUpdated();
        onRunCompleted?.();
      }
      return true;
    } catch (err) {
      if (reqId !== reqIdRef.current) return false;
      if (!silent) setError(err.message || 'Firewall agent failed.');
      return false;
    } finally {
      if (!silent && reqId === reqIdRef.current) {
        setLoading(false);
      }
    }
  };

  const livePoll = useLivePolling(
    () => (lastParamsRef.current ? executeFirewall(lastParamsRef.current, { silent: true }) : false),
    {
      intervalMs: 20_000,
      enabled: Boolean(result && lastParamsRef.current && !loading && !attesting),
    }
  );

  // Immediately re-evaluate active swap whenever the user compiles or resets Policy Leash rules
  useEffect(() => {
    if (prevPolicyKeyRef.current !== policyKey) {
      prevPolicyKeyRef.current = policyKey;
      if (resultRef.current && lastParamsRef.current && !loading) {
        executeFirewall(lastParamsRef.current, { silent: true });
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [policyKey]);

  useEffect(() => {
    if (initialParams.outputMint) {
      const nextIn = initialParams.inputMint || SOL_MINT;
      const nextAmt = initialParams.amount || '1';
      const nextSim = initialParams.sim || '';
      setInputMint(nextIn);
      setOutputMint(initialParams.outputMint);
      setInputAmountUi(nextAmt);
      setSimulatedBadQuotePct(nextSim);
      executeFirewall({
        inputMint: nextIn,
        outputMint: initialParams.outputMint,
        inputAmountUi: Number(nextAmt) || 1,
        simulatedBadQuotePct: nextSim !== '' ? Number(nextSim) : null,
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialParams.outputMint]);

  const handlePresetClick = (preset) => {
    setActivePresetId(preset.id);
    setFreshLabel('');
    setInputMint(preset.inputMint);
    setOutputMint(preset.outputMint);
    setInputAmountUi(String(preset.inputAmountUi));
    setSimulatedBadQuotePct(preset.simulatedBadQuotePct != null ? String(preset.simulatedBadQuotePct) : '');
    executeFirewall({
      inputMint: preset.inputMint,
      outputMint: preset.outputMint,
      inputAmountUi: preset.inputAmountUi,
      simulatedBadQuotePct: preset.simulatedBadQuotePct,
    });
  };

  const handleLiveRiskyPool = async () => {
    setActivePresetId('live_risky');
    setLoadingFresh(true);
    setError('');
    try {
      const fresh = await api.getFreshRiskyMint();
      setFreshLabel(`Live new pool: ${fresh.poolName} ($${fresh.reserveUsd.toLocaleString()} liq on ${fresh.dexId})`);
      setInputMint(SOL_MINT);
      setOutputMint(fresh.mint);
      setInputAmountUi('1');
      setSimulatedBadQuotePct('');
      await executeFirewall({
        inputMint: SOL_MINT,
        outputMint: fresh.mint,
        inputAmountUi: 1,
        simulatedBadQuotePct: null,
      });
    } catch (err) {
      setError(err.message || 'Could not load a live new Solana pool right now.');
    } finally {
      setLoadingFresh(false);
    }
  };

  const handleAnchorOnDevnet = async () => {
    if (!result) return;
    setAttestError('');
    setAttesting(true);
    try {
      let activeWallet = wallet;
      if (!activeWallet?.address) {
        activeWallet = await onConnectWallet();
      }
      if (!activeWallet?.address) throw new Error('Connect Phantom or Solflare (Devnet) first.');

      const prepared = await api.prepareAttestation({
        signerAddress: activeWallet.address,
        runId: result.runId,
        decision: result.decision,
        pair: `${result.swap.inputAmountUi} ${result.swap.inputSymbol}->${result.swap.outputSymbol}`,
        divergencePct: result.swap.divergencePct ?? 0,
        callsCount: result.provenance?.totalCalls || 0,
      });

      const signature = await signAndSendBase64DevnetTx(prepared.transactionBase64, activeWallet.provider);
      const confirmed = await api.confirmAttestation({
        runId: result.runId,
        signature,
        memoText: prepared.memoText,
        signerAddress: activeWallet.address,
      });
      setAttestReceipt({
        ...confirmed,
        memoText: prepared.memoText,
        signerAddress: activeWallet.address,
      });
      onRunCompleted?.();
    } catch (err) {
      setAttestError(err.message || 'Failed to anchor verdict on Solana Devnet.');
    } finally {
      setAttesting(false);
    }
  };

  const vStyle = result ? verdictStyle(result.decision) : null;
  const VerdictIcon = vStyle?.icon || ShieldCheck;

  return (
    <div className="space-y-6">
      {incomingFrom && initialParams.outputMint && (
        <div className="flex items-center justify-between gap-2 rounded border border-[#0EA5E9]/40 bg-[#EFF6FF] px-4 py-2.5 text-xs text-[#1E3A8A]">
          <span>
            Imported token mint <code className="font-mono font-semibold text-[#2563EB]">{initialParams.outputMint}</code> via cross-app handoff from{' '}
            <strong className="capitalize">{incomingFrom}</strong>.
          </span>
        </div>
      )}

      {/* Stress-Test Presets & Swap Proposal Console */}
      <section className="sentinel-module overflow-hidden rounded-lg">
        <div className="console-bar flex flex-wrap items-center justify-between gap-2.5 px-5 py-2.5">
          <div className="flex items-center gap-2 font-mono text-[11px] font-bold uppercase tracking-wider text-[#0B1221]">
            <ShieldCheck className="h-3.5 w-3.5 text-[#2563EB]" />
            <span>MODULE 01 // AUTONOMOUS TRADE FIREWALL</span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <LivePulseBar
              label="Live Firewall Truth"
              intervalSec={20}
              isSyncing={livePoll.isSyncing}
              paused={livePoll.paused}
              secondsAgo={livePoll.secondsAgo}
              onTogglePause={livePoll.togglePaused}
              onRefreshNow={livePoll.triggerSync}
            />
            <button
              type="button"
              disabled={loading || loadingFresh}
              onClick={handleLiveRiskyPool}
              className={`inline-flex items-center gap-1.5 rounded border px-3 py-1 font-mono text-[11px] font-bold transition disabled:opacity-50 cursor-pointer ${
                activePresetId === 'live_risky'
                  ? 'border-rose-700 bg-rose-700 text-white'
                  : 'border-rose-300 bg-rose-50 text-rose-800 hover:border-rose-600 hover:bg-rose-600 hover:text-white'
              }`}
            >
              <Flame className="h-3.5 w-3.5" />
              {loadingFresh ? 'Scanning New Pools...' : 'Test Live Risky Pool'}
            </button>
          </div>
        </div>

        <div className="p-5 sm:p-6">
          <div className="border-b border-[#E2E8F0] pb-4">
            <h1 className="font-display text-2xl font-bold tracking-[-0.025em] text-[#0B1221] sm:text-3xl">
              Intercept Toxic Solana Swaps Before Any Agent Signs
            </h1>
            <p className="mt-1 max-w-3xl text-xs leading-relaxed text-[#475569]">
              Every swap runs through 5 live deterministic checks: CoinGecko RWA &amp; LP-stripped holder security,
              Jupiter Lite vs. CoinGecko fair market spread, AI Coin Insights, your active Policy Leash, and a clickable
              provenance memo.
            </p>
          </div>

          <div className="mt-4">
            <div className="mb-2.5 flex items-center justify-between font-mono text-[10px] font-bold uppercase tracking-wider text-[#64748B]">
              <span>1-Click Stress Scenarios (Read-Only Ready)</span>
              <span>Select a Scenario to Execute</span>
            </div>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-5">
              {presets.map((p, idx) => {
                const isSelected = activePresetId === p.id;
                return (
                  <button
                    key={p.id}
                    type="button"
                    disabled={loading}
                    onClick={() => handlePresetClick(p)}
                    className={`group rounded border p-3.5 text-left transition disabled:opacity-50 cursor-pointer ${
                      isSelected
                        ? 'border-[#0B1221] bg-[#0B1221] text-white'
                        : 'border-[#CBD5E1] bg-[#F4F7FB] text-[#0B1221] hover:border-[#0B1221] hover:bg-white'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <div className="flex items-center gap-1.5">
                        <span
                          className={`font-mono text-[10px] font-bold ${
                            isSelected ? 'text-[#64748B]' : 'text-[#94A3B8]'
                          }`}
                        >
                          0{idx + 1}
                        </span>
                        <span
                          className={`rounded border px-1.5 py-0.5 font-mono text-[9px] font-bold uppercase tracking-wider ${scenarioTagTone(
                            p.badge,
                            isSelected
                          )}`}
                        >
                          {p.badge}
                        </span>
                      </div>
                      <ArrowRight
                        className={`h-3.5 w-3.5 transition group-hover:translate-x-0.5 ${
                          isSelected ? 'text-white' : 'text-[#94A3B8] group-hover:text-[#0B1221]'
                        }`}
                      />
                    </div>
                    <div
                      className={`mt-2.5 font-display text-xs font-bold ${
                        isSelected ? 'text-white' : 'text-[#0B1221]'
                      }`}
                    >
                      {p.label}
                    </div>
                    <div
                      className={`mt-1 text-[11px] leading-snug line-clamp-2 ${
                        isSelected ? 'text-[#CBD5E1]' : 'text-[#475569]'
                      }`}
                    >
                      {p.description}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {freshLabel && (
            <div className="mt-3 rounded border border-rose-300 bg-rose-50 px-3.5 py-2 font-mono text-xs font-medium text-rose-800">
              {freshLabel}
            </div>
          )}

          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!isWalletConnected) {
                setError('Connect your Solana wallet to execute custom swap inspections.');
                return;
              }
              setActivePresetId('');
              executeFirewall();
            }}
            className="mt-5 grid grid-cols-1 gap-3 border-t border-[#E2E8F0] pt-5 md:grid-cols-12"
          >
            <div className="md:col-span-4">
              <label className="mb-1 block font-mono text-[10px] font-bold uppercase tracking-wider text-[#475569]">
                Input Token Mint
              </label>
              <input
                type="text"
                disabled={!isWalletConnected}
                value={inputMint}
                onChange={(e) => setInputMint(e.target.value)}
                className="w-full rounded border border-[#CBD5E1] bg-[#F4F7FB] px-3 py-2 font-mono text-xs text-[#0B1221] disabled:cursor-not-allowed disabled:opacity-65 focus:border-[#0B1221] focus:bg-white focus:outline-none"
              />
            </div>

            <div className="md:col-span-4">
              <label className="mb-1 block font-mono text-[10px] font-bold uppercase tracking-wider text-[#475569]">
                Output Token Mint (Audited Target)
              </label>
              <input
                type="text"
                disabled={!isWalletConnected}
                value={outputMint}
                onChange={(e) => setOutputMint(e.target.value)}
                className="w-full rounded border border-[#CBD5E1] bg-[#F4F7FB] px-3 py-2 font-mono text-xs text-[#0B1221] disabled:cursor-not-allowed disabled:opacity-65 focus:border-[#0B1221] focus:bg-white focus:outline-none"
              />
            </div>

            <div className="md:col-span-2">
              <label className="mb-1 block font-mono text-[10px] font-bold uppercase tracking-wider text-[#475569]">
                Amount (UI)
              </label>
              <input
                type="number"
                step="any"
                min="0.0001"
                disabled={!isWalletConnected}
                value={inputAmountUi}
                onChange={(e) => setInputAmountUi(e.target.value)}
                className="w-full rounded border border-[#CBD5E1] bg-[#F4F7FB] px-3 py-2 font-mono text-xs font-bold text-[#0B1221] disabled:cursor-not-allowed disabled:opacity-65 focus:border-[#0B1221] focus:bg-white focus:outline-none"
              />
            </div>

            <div className="md:col-span-2">
              <label className="mb-1 block font-mono text-[10px] font-bold uppercase tracking-wider text-[#475569]">
                Sim Bad Quote %
              </label>
              <input
                type="number"
                step="0.1"
                min="0"
                disabled={!isWalletConnected}
                placeholder="Live (0)"
                value={simulatedBadQuotePct}
                onChange={(e) => setSimulatedBadQuotePct(e.target.value)}
                className="w-full rounded border border-[#CBD5E1] bg-[#F4F7FB] px-3 py-2 font-mono text-xs text-[#0B1221] placeholder:text-[#94A3B8] disabled:cursor-not-allowed disabled:opacity-65 focus:border-rose-600 focus:bg-white focus:outline-none"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1 md:col-span-12">
              <span className="text-xs text-[#64748B]">
                {isWalletConnected
                  ? 'Custom inspection active: executes 5 live checks and unlocks 0-SOL Devnet SPL Memo proof anchoring.'
                  : 'All 5 stress scenarios above run live in read-only mode. Connect wallet to inspect custom mints or anchor proofs on Devnet.'}
              </span>
              {isWalletConnected ? (
                <button
                  type="submit"
                  disabled={loading}
                  className="inline-flex items-center gap-2 rounded bg-[#0B1221] px-5 py-2.5 font-mono text-xs font-bold uppercase tracking-wide text-white transition hover:bg-[#1E293B] disabled:opacity-50 cursor-pointer"
                >
                  <Activity className={`h-3.5 w-3.5 text-white/85 ${loading ? 'animate-spin' : ''}`} />
                  {loading ? 'Running 5-Step Audit...' : 'Run Firewall Agent'}
                </button>
              ) : (
                <button
                  type="button"
                  onClick={onConnectWallet}
                  className="inline-flex items-center gap-2 rounded border border-[#CBD5E1] bg-[#F4F7FB] px-4 py-2 font-mono text-xs font-bold text-[#0B1221] transition hover:border-[#0B1221] hover:bg-white cursor-pointer"
                >
                  <Lock className="h-3.5 w-3.5 text-[#2563EB]" />
                  Connect Wallet for Custom Swap
                </button>
              )}
            </div>
          </form>
        </div>
      </section>

      {error && (
        <div className="rounded border border-rose-200 bg-rose-50 p-4 text-sm font-medium text-rose-700">
          {error}
        </div>
      )}

      {/* Agent Output */}
      {result && vStyle && (
        <div className="space-y-5">
          {/* Primary Verdict Dossier */}
          <div className={`panel-card overflow-hidden rounded-lg ${vStyle.rail}`}>
            <div className={`flex flex-wrap items-center justify-between gap-2 px-5 py-2.5 ${vStyle.barBg}`}>
              <div className="flex flex-wrap items-center gap-2">
                <span className={`rounded px-2.5 py-0.5 font-mono text-[11px] font-bold tracking-wide ${vStyle.badge}`}>
                  {vStyle.label}
                </span>
                <span className="font-mono text-[11px] font-semibold text-[#475569]">RUN // {result.runId}</span>
                {result.targetSafety.token.isRwa && (
                  <span className="inline-flex items-center gap-1 rounded border border-sky-300 bg-white px-2 py-0.5 font-mono text-[10px] font-bold text-[#0369A1]">
                    <BadgeCheck className="h-3.5 w-3.5" />
                    VERIFIED RWA · {result.targetSafety.token.rwaIssuer?.name || 'Issuer'}
                  </span>
                )}
                {result.swap.isSimulatedAdversarialQuote && (
                  <span className="rounded border border-rose-300 bg-white px-2 py-0.5 font-mono text-[10px] font-bold text-rose-700">
                    SIMULATED ADVERSARIAL QUOTE
                  </span>
                )}
              </div>

              <div className="shrink-0">
                {isWalletConnected ? (
                  <button
                    type="button"
                    disabled={attesting}
                    onClick={handleAnchorOnDevnet}
                    className="inline-flex items-center gap-1.5 rounded bg-[#0B1221] px-3.5 py-1.5 font-mono text-[11px] font-bold text-white transition hover:bg-[#1E293B] disabled:opacity-50 cursor-pointer"
                  >
                    <Lock className="h-3 w-3 text-white/85" />
                    {attesting ? 'Signing Devnet Memo...' : 'Anchor Proof (Devnet)'}
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={onConnectWallet}
                    className="inline-flex items-center gap-1.5 rounded border border-[#CBD5E1] bg-white px-3.5 py-1.5 font-mono text-[11px] font-bold text-[#0B1221] transition hover:border-[#0B1221] cursor-pointer"
                  >
                    <Lock className="h-3 w-3 text-[#2563EB]" />
                    Connect Wallet to Anchor Proof
                  </button>
                )}
              </div>
            </div>

            <div className="p-5 sm:p-6">
              <div className="flex items-start gap-3.5">
                <div className="rounded border border-[#CBD5E1] bg-[#F4F7FB] p-2.5">
                  <VerdictIcon className={`h-6 w-6 ${vStyle.text}`} />
                </div>
                <div>
                  <h3 className="font-display text-xl font-bold tracking-tight text-[#0B1221]">
                    {result.swap.inputAmountUi} {result.swap.inputSymbol} -&gt; {result.swap.outputSymbol}{' '}
                    <span className="font-mono text-sm font-semibold text-[#475569]">
                      (${Number(result.swap.inputValueUsd || 0).toLocaleString(undefined, { maximumFractionDigits: 2 })})
                    </span>
                  </h3>
                  <p className="mt-1 text-sm text-[#1E293B]">{result.decisionReason}</p>
                </div>
              </div>

              {result.violatedRules?.length > 0 && (
                <div className="mt-4 space-y-1.5 border-t border-[#E2E8F0] pt-3.5">
                  {result.violatedRules.map((vr, idx) => (
                    <div key={idx} className="flex items-start gap-2 rounded border border-rose-200 bg-rose-50/70 px-3 py-2 text-xs text-rose-900">
                      <AlertOctagon className="mt-0.5 h-3.5 w-3.5 shrink-0 text-rose-600" />
                      <div>
                        <span className="mr-1.5 font-mono font-bold text-rose-700">[{vr.rule}]</span>
                        <span>{vr.detail}</span>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {attestError && (
                <div className="mt-3 rounded border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-900">
                  {attestError}
                </div>
              )}

              {attestReceipt && (
                <div className="mt-4 rounded-lg border border-emerald-300 bg-[#F4F7FB] p-4 text-xs space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-emerald-700">
                      <CheckCircle2 className="h-4 w-4 shrink-0" />
                      <span className="font-display text-sm font-bold text-[#0B1221]">
                        What Just Happened On-Chain (Solana Devnet Proof)
                      </span>
                    </div>
                    <span className="rounded border border-emerald-300 bg-emerald-50 px-2.5 py-0.5 font-mono text-[10px] font-bold text-emerald-800">
                      0 SOL MOVED · {attestReceipt.confirmationStatus || 'CONFIRMED'}
                      {attestReceipt.slot ? ` · SLOT #${attestReceipt.slot.toLocaleString()}` : ''}
                    </span>
                  </div>

                  <p className="leading-relaxed text-[#475569]">
                    <strong>Zero funds left your wallet</strong> (only ~0.000005 SOL Devnet gas). Your wallet signed a
                    permanent <strong>Solana SPL Memo</strong> stamping this AI Firewall verdict (Run{' '}
                    <code className="font-mono font-semibold text-[#0B1221]">{result.runId}</code>, Decision:{' '}
                    <strong className="text-[#0B1221]">{result.decision}</strong>) onto Solana Devnet so any auditor or
                    DAO can independently verify the agent obeyed your Policy Leash.
                  </p>

                  <div className="rounded border border-[#CBD5E1] bg-white p-3">
                    <div className="mb-1 flex flex-wrap items-center justify-between gap-2 font-mono text-[10px] font-bold uppercase text-[#64748B]">
                      <span>Permanent On-Chain Memo Payload</span>
                      {attestReceipt.signerAddress && (
                        <span>
                          Signer: {attestReceipt.signerAddress.slice(0, 4)}...{attestReceipt.signerAddress.slice(-4)}
                        </span>
                      )}
                    </div>
                    <code className="block break-all font-mono text-[11px] text-[#0B1221]">
                      {attestReceipt.memoText}
                    </code>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <a
                      href={attestReceipt.explorerUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1.5 rounded bg-[#0B1221] px-3.5 py-2 font-mono text-[11px] font-semibold text-white transition hover:bg-[#1E293B]"
                    >
                      View on Solscan Devnet <ExternalLink className="h-3 w-3 text-white/85" />
                    </a>
                    <a
                      href={
                        attestReceipt.solanaExplorerUrl ||
                        `https://explorer.solana.com/tx/${attestReceipt.signature}?cluster=devnet`
                      }
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1.5 rounded border border-[#CBD5E1] bg-white px-3.5 py-2 font-mono text-[11px] font-semibold text-[#0B1221] transition hover:border-[#0B1221]"
                    >
                      Solana Explorer <ExternalLink className="h-3 w-3" />
                    </a>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Grounded AI Memo */}
          <CitedMemo
            text={result.groundedMemo?.text}
            model={result.groundedMemo?.model}
            mode={result.groundedMemo?.mode}
            provenance={result.provenance}
            title="PROVENANCE // GROUNDED FIREWALL VERDICT"
          />

          {/* Telemetry Grid: Hairline-Divided Quote Truth + Token Safety */}
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
            <div className="panel-card overflow-hidden rounded-lg">
              <div className="console-bar flex items-center justify-between px-5 py-2.5">
                <h4 className="font-mono text-[11px] font-bold uppercase tracking-wider text-[#0B1221]">
                  JUPITER LITE VS. COINGECKO TRUTH
                </h4>
                <span className="font-mono text-[11px] font-semibold text-[#475569]">
                  CAP &lt;={result.policyApplied?.maxQuoteDivergencePct}%
                </span>
              </div>

              <div className="grid grid-cols-2 divide-x divide-y divide-[#E2E8F0] font-mono text-xs">
                <div className="p-4">
                  <div className="text-[10px] font-semibold text-[#64748B]">JUPITER QUOTED OUTPUT</div>
                  <div className="mt-1 text-sm font-bold text-[#0B1221] tabular-nums">
                    {result.swap.quotedOutputUi != null
                      ? `${Number(result.swap.quotedOutputUi).toLocaleString(undefined, { maximumFractionDigits: 4 })} ${result.swap.outputSymbol}`
                      : 'No Route'}
                  </div>
                </div>
                <div className="p-4">
                  <div className="text-[10px] font-semibold text-[#64748B]">COINGECKO FAIR ESTIMATE</div>
                  <div className="mt-1 text-sm font-bold text-[#2563EB] tabular-nums">
                    {result.swap.expectedOutputUi != null
                      ? `${Number(result.swap.expectedOutputUi).toLocaleString(undefined, { maximumFractionDigits: 4 })} ${result.swap.outputSymbol}`
                      : 'Unavailable'}
                  </div>
                </div>
                <div className="p-4">
                  <div className="text-[10px] font-semibold text-[#64748B]">EXECUTION SPREAD VS FAIR</div>
                  <div
                    className={`mt-1 text-sm font-bold tabular-nums ${
                      (result.swap.divergencePct ?? 0) > (result.policyApplied?.maxQuoteDivergencePct ?? 2)
                        ? 'text-rose-600'
                        : 'text-emerald-600'
                    }`}
                  >
                    {result.swap.divergencePct != null ? `${result.swap.divergencePct}%` : 'N/A'}
                  </div>
                </div>
                <div className="p-4">
                  <div className="text-[10px] font-semibold text-[#64748B]">ROUTE DEXS / IMPACT</div>
                  <div className="mt-1 truncate text-xs font-semibold text-[#0B1221]" title={(result.swap.routeDexes || []).join(', ')}>
                    {(result.swap.routeDexes || []).slice(0, 2).join(', ') || 'Direct'} ·{' '}
                    {result.swap.priceImpactPct != null ? `${result.swap.priceImpactPct}%` : '0%'}
                  </div>
                </div>
              </div>
            </div>

            <div className="panel-card overflow-hidden rounded-lg">
              <div className="console-bar flex flex-wrap items-center justify-between gap-2 px-5 py-2.5">
                <h4 className="font-mono text-[11px] font-bold uppercase tracking-wider text-[#0B1221]">
                  TARGET SECURITY // {result.targetSafety.token.symbol}
                </h4>
                <div className="flex items-center gap-2 font-mono text-[11px]">
                  {result.targetSafety.market.priceUsd > 0 && (
                    <span
                      className={`rounded border border-[#CBD5E1] px-1.5 py-0.5 font-bold tabular-nums transition-colors duration-500 ${
                        pricePulse === 'up'
                          ? 'bg-emerald-100 text-emerald-700'
                          : pricePulse === 'down'
                            ? 'bg-rose-100 text-rose-700'
                            : 'bg-white text-[#0B1221]'
                      }`}
                    >
                      $
                      {result.targetSafety.market.priceUsd < 0.01
                        ? result.targetSafety.market.priceUsd.toFixed(7)
                        : result.targetSafety.market.priceUsd.toFixed(4)}
                    </span>
                  )}
                  <span className="font-bold text-[#2563EB]">
                    GT: {result.targetSafety.security.gtScore ?? 'N/A'}
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-2 divide-x divide-y divide-[#E2E8F0] font-mono text-xs">
                <div className="p-4">
                  <div className="text-[10px] font-semibold text-[#64748B]">POOL LIQUIDITY</div>
                  <div
                    className={`mt-1 text-sm font-bold tabular-nums ${
                      result.targetSafety.market.totalReserveUsd < (result.policyApplied?.minLiquidityUsd ?? 25000)
                        ? 'text-rose-600'
                        : 'text-emerald-600'
                    }`}
                  >
                    ${Number(result.targetSafety.market.totalReserveUsd || 0).toLocaleString()}
                  </div>
                </div>
                <div className="p-4">
                  <div className="text-[10px] font-semibold text-[#64748B]">TOP-10 NON-LP HOLDERS</div>
                  <div className="mt-1 text-sm font-bold text-[#0B1221] tabular-nums">
                    {result.targetSafety.security.top10ExclLpPct}%
                  </div>
                </div>
                <div className="p-4">
                  <div className="text-[10px] font-semibold text-[#64748B]">MINT / FREEZE AUTH</div>
                  <div className="mt-1 text-xs font-bold text-[#0B1221]">
                    {result.targetSafety.security.issuerAuthorityByDesign
                      ? 'Issuer Managed (RWA Exempt)'
                      : `Mint: ${result.targetSafety.security.mintAuthorityEnabled ? 'ENABLED' : 'Revoked'} · Freeze: ${
                          result.targetSafety.security.freezeAuthorityEnabled ? 'ENABLED' : 'Revoked'
                        }`}
                  </div>
                </div>
                <div className="p-4">
                  <div className="text-[10px] font-semibold text-[#64748B]">DEV HOLDING / 24H VOL</div>
                  <div className="mt-1 text-xs font-semibold text-[#0B1221] tabular-nums">
                    Dev: {result.targetSafety.security.devHoldingPct ?? 'N/A'}% · Vol $
                    {Number(result.targetSafety.market.h24VolumeUsd || 0).toLocaleString()}
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* 5-Step Trace Timeline */}
          <div className="panel-card overflow-hidden rounded-lg">
            <div className="console-bar flex items-center justify-between px-5 py-2.5">
              <h4 className="font-mono text-[11px] font-bold uppercase tracking-wider text-[#0B1221]">
                EXECUTION PIPELINE // 5-STEP AUTONOMOUS TOOL TRACE
              </h4>
              <span className="font-mono text-[10px] font-semibold text-[#64748B]">
                {(result.steps || []).length} CHECKS COMPLETED
              </span>
            </div>
            <div className="divide-y divide-[#E2E8F0]">
              {(result.steps || []).map((st) => (
                <div
                  key={st.step}
                  className="flex flex-col gap-1 px-5 py-3 sm:flex-row sm:items-center sm:justify-between hover:bg-[#F8FAFC]"
                >
                  <div className="flex items-start gap-3">
                    <span className="mt-0.5 flex h-5 w-6 shrink-0 items-center justify-center rounded bg-[#0B1221] font-mono text-[10px] font-bold text-white">
                      0{st.step}
                    </span>
                    <div>
                      <div className="font-mono text-xs font-bold text-[#0B1221]">{st.tool}</div>
                      <div className="text-xs text-[#475569]">{st.summary}</div>
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-2.5 pl-9 font-mono text-[11px] sm:pl-0">
                    <span className="text-[#64748B] tabular-nums">{st.latencyMs}ms</span>
                    <span
                      className={`rounded border px-2 py-0.5 text-[10px] font-bold ${
                        st.status === 'BLOCKED' || st.status === 'FLAGGED'
                          ? 'border-rose-300 bg-rose-50 text-rose-700'
                          : st.status === 'INTERCEPTED'
                            ? 'border-amber-300 bg-amber-50 text-amber-800'
                            : 'border-emerald-300 bg-emerald-50 text-emerald-800'
                      }`}
                    >
                      {st.status}
                    </span>
                  </div>
                </div>
              ))}
            </div>

            {result.siblingLinks && (
              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#CBD5E1] bg-[#F4F7FB] px-5 py-3 text-xs">
                <span className="font-mono text-[11px] font-semibold text-[#64748B]">ECOSYSTEM HANDOFF:</span>
                <div className="flex flex-wrap items-center gap-2">
                  {result.siblingLinks.efuaBroadcast && (
                    <a
                      href={result.siblingLinks.efuaBroadcast}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 rounded border border-[#CBD5E1] bg-white px-3 py-1.5 font-mono text-[11px] font-semibold text-[#0B1221] transition hover:border-[#2563EB] hover:text-[#1D4ED8]"
                    >
                      <Radio className="h-3.5 w-3.5 text-[#2563EB]" />
                      Broadcast in Efua
                      <ExternalLink className="h-3 w-3 opacity-70" />
                    </a>
                  )}
                  {result.siblingLinks.talvoPayCheck && (
                    <a
                      href={result.siblingLinks.talvoPayCheck}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 rounded border border-[#CBD5E1] bg-white px-3 py-1.5 font-mono text-[11px] font-semibold text-[#0B1221] transition hover:border-emerald-600 hover:text-emerald-700"
                    >
                      <Wallet className="h-3.5 w-3.5 text-emerald-600" />
                      Check in Talvo
                      <ExternalLink className="h-3 w-3 opacity-70" />
                    </a>
                  )}
                  {result.siblingLinks.ojaBacktest && (
                    <a
                      href={result.siblingLinks.ojaBacktest}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 rounded border border-[#CBD5E1] bg-white px-3 py-1.5 font-mono text-[11px] font-semibold text-[#0B1221] transition hover:border-amber-600 hover:text-amber-800"
                    >
                      <BarChart2 className="h-3.5 w-3.5 text-amber-600" />
                      Backtest in Oja
                      <ExternalLink className="h-3 w-3 opacity-70" />
                    </a>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {!result && !loading && !error && (
        <div className="panel-card overflow-hidden rounded-lg">
          <div className="console-bar flex items-center justify-between px-5 py-2 font-mono text-[10px] font-bold uppercase tracking-wider text-[#64748B]">
            <span>TELEMETRY STANDBY // AWAITING SWAP PROPOSAL</span>
            <span>5 LIVE CHECKS READY</span>
          </div>
          <div className="flex flex-col items-center justify-center px-6 py-9 text-center">
            <div className="flex h-10 w-10 items-center justify-center rounded border border-[#CBD5E1] bg-[#F4F7FB]">
              <Sparkles className="h-5 w-5 text-[#2563EB]" />
            </div>
            <h3 className="mt-3 font-display text-base font-bold text-[#0B1221]">
              Ready to inspect any Solana agent swap
            </h3>
            <p className="mx-auto mt-1 max-w-xl text-xs leading-relaxed text-[#475569]">
              Select any numbered scenario above or click <strong className="text-rose-700">Test Live Risky Pool</strong> to
              run live CoinGecko security, LP-stripped whale concentration, RWA issuer checks, and Jupiter spread truth.
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
