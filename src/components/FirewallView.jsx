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
      border: 'border-emerald-200',
      bg: 'bg-emerald-50/75',
      badge: 'bg-emerald-600 text-white',
      text: 'text-emerald-700',
      icon: ShieldCheck,
      label: 'APPROVED AUTONOMOUS',
    };
  }
  if (decision === 'HUMAN_APPROVAL_REQUIRED') {
    return {
      border: 'border-amber-200',
      bg: 'bg-amber-50/75',
      badge: 'bg-amber-500 text-white',
      text: 'text-amber-700',
      icon: ShieldAlert,
      label: 'HUMAN APPROVAL REQUIRED',
    };
  }
  return {
    border: 'border-rose-200',
    bg: 'bg-rose-50/80',
    badge: 'bg-rose-600 text-white',
    text: 'text-rose-700',
    icon: ShieldX,
    label: 'FIREWALL BLOCKED',
  };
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
        <div className="flex items-center justify-between gap-2 rounded-xl border border-[#0EA5E9]/40 bg-[#EFF6FF] px-4 py-2.5 text-xs text-[#1E3A8A]">
          <span>
            Imported token mint <code className="font-mono font-semibold text-[#2563EB]">{initialParams.outputMint}</code> via cross-app handoff from{' '}
            <strong className="capitalize">{incomingFrom}</strong>.
          </span>
        </div>
      )}

      {/* Stress-Test Presets & Swap Proposal Form */}
      <div className="panel-card rounded-2xl p-5 sm:p-6">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="font-display text-sm font-bold tracking-wide text-[#0F172A] uppercase">
              1-Click Firewall Stress Scenarios
            </h3>
            <p className="text-xs text-[#475569]">
              Test safe blue-chips, verified RWA stocks, spend-leash interception, poisoned quotes, or a live thin new pool.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            {result && (
              <LivePulseBar
                label="Live Firewall Truth"
                intervalSec={20}
                isSyncing={livePoll.isSyncing}
                paused={livePoll.paused}
                secondsAgo={livePoll.secondsAgo}
                onTogglePause={livePoll.togglePaused}
                onRefreshNow={livePoll.triggerSync}
              />
            )}
            <button
              type="button"
              disabled={loading || loadingFresh}
              onClick={handleLiveRiskyPool}
              className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-2 text-xs font-bold text-rose-700 transition hover:bg-rose-100 disabled:opacity-50 cursor-pointer"
            >
              <Flame className="h-3.5 w-3.5 text-rose-600" />
              {loadingFresh ? 'Scanning Solana New Pools...' : 'Test Live Risky New Pool'}
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
          {presets.map((p) => (
            <button
              key={p.id}
              type="button"
              disabled={loading}
              onClick={() => handlePresetClick(p)}
              className="group rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3.5 text-left transition hover:border-[#2563EB] hover:bg-[#EFF6FF] disabled:opacity-50 cursor-pointer"
            >
              <div className="flex items-center justify-between gap-1">
                <span className="rounded bg-[#DBEAFE] px-1.5 py-0.5 font-mono text-[10px] font-bold uppercase tracking-wider text-[#1D4ED8]">
                  {p.badge}
                </span>
                <ArrowRight className="h-3.5 w-3.5 text-[#94A3B8] transition group-hover:translate-x-0.5 group-hover:text-[#2563EB]" />
              </div>
              <div className="mt-2 font-display text-xs font-bold text-[#0F172A]">{p.label}</div>
              <div className="mt-1 text-[11px] leading-snug text-[#475569] line-clamp-2">{p.description}</div>
            </button>
          ))}
        </div>

        {freshLabel && (
          <div className="mt-3 rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2 font-mono text-xs font-medium text-rose-700">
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
            executeFirewall();
          }}
          className="mt-5 grid grid-cols-1 gap-3 border-t border-[#E2E8F0] pt-5 md:grid-cols-12"
        >
          <div className="md:col-span-4">
            <label className="mb-1 block font-mono text-[11px] font-semibold uppercase text-[#475569]">
              Input Token Mint
            </label>
            <input
              type="text"
              disabled={!isWalletConnected}
              value={inputMint}
              onChange={(e) => setInputMint(e.target.value)}
              className="w-full rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] px-3.5 py-2.5 font-mono text-xs text-[#0F172A] disabled:cursor-not-allowed disabled:opacity-65 focus:border-[#2563EB] focus:bg-white focus:outline-none"
            />
          </div>

          <div className="md:col-span-4">
            <label className="mb-1 block font-mono text-[11px] font-semibold uppercase text-[#475569]">
              Output Token Mint (Audited Target)
            </label>
            <input
              type="text"
              disabled={!isWalletConnected}
              value={outputMint}
              onChange={(e) => setOutputMint(e.target.value)}
              className="w-full rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] px-3.5 py-2.5 font-mono text-xs text-[#0F172A] disabled:cursor-not-allowed disabled:opacity-65 focus:border-[#2563EB] focus:bg-white focus:outline-none"
            />
          </div>

          <div className="md:col-span-2">
            <label className="mb-1 block font-mono text-[11px] font-semibold uppercase text-[#475569]">
              Amount (UI)
            </label>
            <input
              type="number"
              step="any"
              min="0.0001"
              disabled={!isWalletConnected}
              value={inputAmountUi}
              onChange={(e) => setInputAmountUi(e.target.value)}
              className="w-full rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] px-3.5 py-2.5 font-mono text-xs text-[#0F172A] disabled:cursor-not-allowed disabled:opacity-65 focus:border-[#2563EB] focus:bg-white focus:outline-none"
            />
          </div>

          <div className="md:col-span-2">
            <label className="mb-1 block font-mono text-[11px] font-semibold uppercase text-[#475569]">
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
              className="w-full rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] px-3.5 py-2.5 font-mono text-xs text-[#0F172A] placeholder:text-[#94A3B8] disabled:cursor-not-allowed disabled:opacity-65 focus:border-rose-500 focus:bg-white focus:outline-none"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1 md:col-span-12">
            <span className="text-xs text-[#64748B]">
              {isWalletConnected
                ? 'Executes 5 live checks: CoinGecko RWA & holder audit, Jupiter Lite vs. CoinGecko truth, AI Coin Insights, Policy Leash, and Cited Memo.'
                : 'Preset scenarios above work in read-only mode. Connect your Solana wallet to run custom swap parameters or anchor verdicts on Devnet.'}
            </span>
            {isWalletConnected ? (
              <button
                type="submit"
                disabled={loading}
                className="inline-flex items-center gap-2 rounded-xl bg-[#2563EB] px-6 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-[#1D4ED8] disabled:opacity-50 cursor-pointer"
              >
                <Activity className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
                {loading ? 'Running 5-Step Firewall Agent...' : 'Run Trade Firewall Agent'}
              </button>
            ) : (
              <button
                type="button"
                onClick={onConnectWallet}
                className="inline-flex items-center gap-2 rounded-xl border border-[#BFDBFE] bg-[#EFF6FF] px-5 py-2.5 text-xs font-bold text-[#1D4ED8] transition hover:bg-[#DBEAFE] cursor-pointer"
              >
                <Lock className="h-3.5 w-3.5" />
                Connect Wallet to Run Custom Swap
              </button>
            )}
          </div>
        </form>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm font-medium text-rose-700">
          {error}
        </div>
      )}

      {/* Agent Output */}
      {result && vStyle && (
        <div className="space-y-5">
          {/* Primary Verdict Banner */}
          <div className={`rounded-2xl border p-5 sm:p-6 ${vStyle.border} ${vStyle.bg}`}>
            <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
              <div className="flex items-start gap-3.5">
                <div className="rounded-xl bg-white p-2.5 shadow-2xs border border-black/5">
                  <VerdictIcon className={`h-7 w-7 ${vStyle.text}`} />
                </div>
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className={`rounded-md px-2.5 py-0.5 font-mono text-xs font-bold ${vStyle.badge}`}>
                      {vStyle.label}
                    </span>
                    <span className="font-mono text-xs text-[#475569]">Run {result.runId}</span>
                    {result.targetSafety.token.isRwa && (
                      <span className="inline-flex items-center gap-1 rounded-md border border-[#0EA5E9]/40 bg-[#EFF6FF] px-2.5 py-0.5 font-mono text-[11px] font-semibold text-[#0369A1]">
                        <BadgeCheck className="h-3.5 w-3.5" />
                        VERIFIED RWA · {result.targetSafety.token.rwaIssuer?.name || 'Issuer'}
                      </span>
                    )}
                    {result.swap.isSimulatedAdversarialQuote && (
                      <span className="rounded-md border border-rose-300 bg-rose-100 px-2 py-0.5 font-mono text-[11px] font-semibold text-rose-700">
                        SIMULATED ADVERSARIAL QUOTE
                      </span>
                    )}
                  </div>
                  <h3 className="mt-1.5 font-display text-xl font-bold text-[#0F172A]">
                    {result.swap.inputAmountUi} {result.swap.inputSymbol} -&gt; {result.swap.outputSymbol}{' '}
                    <span className="text-sm font-medium text-[#475569]">
                      (${Number(result.swap.inputValueUsd || 0).toLocaleString(undefined, { maximumFractionDigits: 2 })})
                    </span>
                  </h3>
                  <p className="mt-1 text-sm text-[#1E293B]">{result.decisionReason}</p>
                </div>
              </div>

              <div className="shrink-0">
                {isWalletConnected ? (
                  <button
                    type="button"
                    disabled={attesting}
                    onClick={handleAnchorOnDevnet}
                    className="inline-flex items-center gap-2 rounded-xl border border-[#CBD5E1] bg-white px-4 py-2.5 text-xs font-bold text-[#0F172A] shadow-2xs transition hover:border-[#2563EB] hover:text-[#2563EB] disabled:opacity-50 cursor-pointer"
                  >
                    <Lock className="h-3.5 w-3.5 text-[#2563EB]" />
                    {attesting ? 'Signing Devnet Memo...' : 'Anchor Verdict on Solana Devnet'}
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={onConnectWallet}
                    className="inline-flex items-center gap-2 rounded-xl border border-[#BFDBFE] bg-white px-4 py-2.5 text-xs font-bold text-[#1D4ED8] shadow-2xs transition hover:bg-[#EFF6FF] cursor-pointer"
                  >
                    <Lock className="h-3.5 w-3.5 text-[#2563EB]" />
                    Connect Wallet to Anchor on Devnet
                  </button>
                )}
              </div>
            </div>

            {result.violatedRules?.length > 0 && (
              <div className="mt-4 space-y-1.5 border-t border-rose-200 pt-3">
                {result.violatedRules.map((vr, idx) => (
                  <div key={idx} className="flex items-start gap-2 text-xs text-rose-800">
                    <AlertOctagon className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
                    <div>
                      <span className="mr-1.5 font-mono font-bold text-rose-700">[{vr.rule}]</span>
                      <span>{vr.detail}</span>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {attestError && (
              <div className="mt-3 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
                {attestError}
              </div>
            )}

            {attestReceipt && (
              <div className="mt-4 rounded-2xl border border-emerald-200 bg-white p-4 text-xs space-y-3 shadow-2xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-emerald-700">
                    <CheckCircle2 className="h-4 w-4 shrink-0" />
                    <span className="font-display text-sm font-bold text-[#0F172A]">
                      What Just Happened On-Chain (Solana Devnet Proof)
                    </span>
                  </div>
                  <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 font-mono text-[10px] font-bold text-emerald-800">
                    0 SOL MOVED · {attestReceipt.confirmationStatus || 'CONFIRMED'}
                    {attestReceipt.slot ? ` · SLOT #${attestReceipt.slot.toLocaleString()}` : ''}
                  </span>
                </div>

                <p className="leading-relaxed text-[#475569]">
                  <strong>Zero funds left your wallet</strong> (only ~0.000005 SOL Devnet gas). Your wallet signed a
                  permanent <strong>Solana SPL Memo</strong> stamping this AI Firewall verdict (Run{' '}
                  <code className="font-mono font-semibold text-[#0F172A]">{result.runId}</code>, Decision:{' '}
                  <strong className="text-[#0F172A]">{result.decision}</strong>) onto Solana Devnet so any auditor or
                  DAO can independently verify the agent obeyed your Policy Leash.
                </p>

                <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3">
                  <div className="mb-1 flex flex-wrap items-center justify-between gap-2 font-mono text-[10px] font-bold uppercase text-[#64748B]">
                    <span>Permanent On-Chain Memo Payload</span>
                    {attestReceipt.signerAddress && (
                      <span>
                        Signer: {attestReceipt.signerAddress.slice(0, 4)}...{attestReceipt.signerAddress.slice(-4)}
                      </span>
                    )}
                  </div>
                  <code className="block break-all font-mono text-[11px] text-[#0F172A]">
                    {attestReceipt.memoText}
                  </code>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <a
                    href={attestReceipt.explorerUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#2563EB] px-3.5 py-2 font-mono text-[11px] font-semibold text-white transition hover:bg-[#1D4ED8]"
                  >
                    View on Solscan Devnet <ExternalLink className="h-3 w-3" />
                  </a>
                  <a
                    href={
                      attestReceipt.solanaExplorerUrl ||
                      `https://explorer.solana.com/tx/${attestReceipt.signature}?cluster=devnet`
                    }
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-xl border border-[#CBD5E1] bg-white px-3.5 py-2 font-mono text-[11px] font-semibold text-[#0F172A] transition hover:border-[#2563EB]"
                  >
                    Solana Explorer <ExternalLink className="h-3 w-3" />
                  </a>
                </div>
              </div>
            )}
          </div>

          {/* Grounded AI Memo */}
          <CitedMemo
            text={result.groundedMemo?.text}
            model={result.groundedMemo?.model}
            mode={result.groundedMemo?.mode}
            provenance={result.provenance}
            title="Grounded Firewall Verdict (Clickable Provenance)"
          />

          {/* Telemetry Grid: Quote Truth + Token Safety */}
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
            <div className="panel-card rounded-2xl p-5">
              <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-3">
                <h4 className="font-display text-xs font-bold uppercase tracking-wider text-[#0F172A]">
                  Jupiter Lite vs. CoinGecko Market Truth
                </h4>
                <span className="font-mono text-[11px] text-[#475569]">
                  Cap: &lt;={result.policyApplied?.maxQuoteDivergencePct}%
                </span>
              </div>

              <div className="mt-3.5 grid grid-cols-2 gap-3 font-mono text-xs">
                <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3">
                  <div className="text-[10px] text-[#64748B]">JUPITER QUOTED OUTPUT</div>
                  <div className="mt-1 text-sm font-bold text-[#0F172A]">
                    {result.swap.quotedOutputUi != null
                      ? `${Number(result.swap.quotedOutputUi).toLocaleString(undefined, { maximumFractionDigits: 4 })} ${result.swap.outputSymbol}`
                      : 'No Route'}
                  </div>
                </div>
                <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3">
                  <div className="text-[10px] text-[#64748B]">COINGECKO FAIR ESTIMATE</div>
                  <div className="mt-1 text-sm font-bold text-[#2563EB]">
                    {result.swap.expectedOutputUi != null
                      ? `${Number(result.swap.expectedOutputUi).toLocaleString(undefined, { maximumFractionDigits: 4 })} ${result.swap.outputSymbol}`
                      : 'Unavailable'}
                  </div>
                </div>
                <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3">
                  <div className="text-[10px] text-[#64748B]">EXECUTION SPREAD VS FAIR</div>
                  <div
                    className={`mt-1 text-sm font-bold ${
                      (result.swap.divergencePct ?? 0) > (result.policyApplied?.maxQuoteDivergencePct ?? 2)
                        ? 'text-rose-600'
                        : 'text-emerald-600'
                    }`}
                  >
                    {result.swap.divergencePct != null ? `${result.swap.divergencePct}%` : 'N/A'}
                  </div>
                </div>
                <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3">
                  <div className="text-[10px] text-[#64748B]">ROUTE DEXS / IMPACT</div>
                  <div className="mt-1 truncate text-xs font-semibold text-[#0F172A]" title={(result.swap.routeDexes || []).join(', ')}>
                    {(result.swap.routeDexes || []).slice(0, 2).join(', ') || 'Direct'} ·{' '}
                    {result.swap.priceImpactPct != null ? `${result.swap.priceImpactPct}%` : '0%'}
                  </div>
                </div>
              </div>
            </div>

            <div className="panel-card rounded-2xl p-5">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E2E8F0] pb-3">
                <h4 className="font-display text-xs font-bold uppercase tracking-wider text-[#0F172A]">
                  Target Token Security ({result.targetSafety.token.symbol})
                </h4>
                <div className="flex items-center gap-2 font-mono text-[11px]">
                  {result.targetSafety.market.priceUsd > 0 && (
                    <span
                      className={`rounded-md px-1.5 py-0.5 font-bold tabular-nums transition-colors duration-500 ${
                        pricePulse === 'up'
                          ? 'bg-emerald-100 text-emerald-700'
                          : pricePulse === 'down'
                            ? 'bg-rose-100 text-rose-700'
                            : 'bg-[#F8FAFC] text-[#0F172A]'
                      }`}
                    >
                      $
                      {result.targetSafety.market.priceUsd < 0.01
                        ? result.targetSafety.market.priceUsd.toFixed(7)
                        : result.targetSafety.market.priceUsd.toFixed(4)}
                    </span>
                  )}
                  <span className="font-semibold text-[#2563EB]">
                    GT Score: {result.targetSafety.security.gtScore ?? 'N/A'}
                  </span>
                </div>
              </div>

              <div className="mt-3.5 grid grid-cols-2 gap-3 font-mono text-xs">
                <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3">
                  <div className="text-[10px] text-[#64748B]">POOL LIQUIDITY</div>
                  <div
                    className={`mt-1 text-sm font-bold ${
                      result.targetSafety.market.totalReserveUsd < (result.policyApplied?.minLiquidityUsd ?? 25000)
                        ? 'text-rose-600'
                        : 'text-emerald-600'
                    }`}
                  >
                    ${Number(result.targetSafety.market.totalReserveUsd || 0).toLocaleString()}
                  </div>
                </div>
                <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3">
                  <div className="text-[10px] text-[#64748B]">TOP-10 NON-LP HOLDERS</div>
                  <div className="mt-1 text-sm font-bold text-[#0F172A]">
                    {result.targetSafety.security.top10ExclLpPct}%
                  </div>
                </div>
                <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3">
                  <div className="text-[10px] text-[#64748B]">MINT / FREEZE AUTH</div>
                  <div className="mt-1 text-xs font-bold text-[#0F172A]">
                    {result.targetSafety.security.issuerAuthorityByDesign
                      ? 'Issuer Managed (RWA Exempt)'
                      : `Mint: ${result.targetSafety.security.mintAuthorityEnabled ? 'ENABLED' : 'Revoked'} · Freeze: ${
                          result.targetSafety.security.freezeAuthorityEnabled ? 'ENABLED' : 'Revoked'
                        }`}
                  </div>
                </div>
                <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3">
                  <div className="text-[10px] text-[#64748B]">DEV HOLDING / 24H VOL</div>
                  <div className="mt-1 text-xs font-semibold text-[#0F172A]">
                    Dev: {result.targetSafety.security.devHoldingPct ?? 'N/A'}% · Vol $
                    {Number(result.targetSafety.market.h24VolumeUsd || 0).toLocaleString()}
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* 5-Step Trace Timeline */}
          <div className="panel-card rounded-2xl p-5">
            <h4 className="mb-3 font-display text-xs font-bold uppercase tracking-wider text-[#0F172A]">
              5-Step Autonomous Tool Execution Trace
            </h4>
            <div className="space-y-2">
              {(result.steps || []).map((st) => (
                <div
                  key={st.step}
                  className="flex flex-col gap-1 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-4 py-3 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="flex items-start gap-3">
                    <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#DBEAFE] font-mono text-[10px] font-bold text-[#1D4ED8]">
                      {st.step}
                    </span>
                    <div>
                      <div className="font-mono text-xs font-bold text-[#0F172A]">{st.tool}</div>
                      <div className="text-xs text-[#475569]">{st.summary}</div>
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-2.5 pl-8 font-mono text-[11px] sm:pl-0">
                    <span className="text-[#64748B]">{st.latencyMs}ms</span>
                    <span
                      className={`rounded-md px-2 py-0.5 font-bold ${
                        st.status === 'BLOCKED' || st.status === 'FLAGGED'
                          ? 'bg-rose-100 text-rose-700'
                          : st.status === 'INTERCEPTED'
                            ? 'bg-amber-100 text-amber-700'
                            : 'bg-emerald-100 text-emerald-700'
                      }`}
                    >
                      {st.status}
                    </span>
                  </div>
                </div>
              ))}
            </div>

            {result.siblingLinks && (
              <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-[#E2E8F0] pt-3.5 text-xs">
                <span className="text-[#64748B]">Optional Qelvo Ecosystem Handoff:</span>
                <div className="flex flex-wrap items-center gap-2">
                  {result.siblingLinks.efuaBroadcast && (
                    <a
                      href={result.siblingLinks.efuaBroadcast}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 rounded-lg border border-[#BFDBFE] bg-[#EFF6FF] px-3 py-1.5 font-semibold text-[#1D4ED8] transition hover:bg-[#DBEAFE]"
                    >
                      <Radio className="h-3.5 w-3.5" />
                      Broadcast in Efua Studio
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  )}
                  {result.siblingLinks.talvoPayCheck && (
                    <a
                      href={result.siblingLinks.talvoPayCheck}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-1.5 font-semibold text-emerald-700 transition hover:bg-emerald-100"
                    >
                      <Wallet className="h-3.5 w-3.5" />
                      Check in Talvo Consumer Pay
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  )}
                  {result.siblingLinks.ojaBacktest && (
                    <a
                      href={result.siblingLinks.ojaBacktest}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 rounded-lg border border-amber-200 bg-amber-50 px-3 py-1.5 font-semibold text-amber-800 transition hover:bg-amber-100"
                    >
                      <BarChart2 className="h-3.5 w-3.5" />
                      Backtest Pool in Oja
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {!result && !loading && !error && (
        <div className="panel-card rounded-2xl p-10 text-center">
          <Sparkles className="mx-auto h-8 w-8 text-[#2563EB]" />
          <h3 className="mt-3 font-display text-lg font-bold text-[#0F172A]">
            Ready to inspect any Solana agent swap
          </h3>
          <p className="mx-auto mt-1 max-w-xl text-xs leading-relaxed text-[#475569]">
            Click any stress-test scenario above or click <strong className="text-rose-600">Test Live Risky New Pool</strong> to
            watch Nchedo verify live CoinGecko security, LP-stripped whale concentration, RWA issuer status, and Jupiter quote spread.
          </p>
        </div>
      )}
    </div>
  );
}
