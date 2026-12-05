import React, { useEffect, useState } from 'react';
import {
  Activity,
  AlertOctagon,
  ArrowRight,
  BadgeCheck,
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
import { CitedMemo } from './CitedMemo.jsx';

const SOL_MINT = 'So11111111111111111111111111111111111111112';
const BONK_MINT = 'DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263';

function verdictStyle(decision) {
  if (decision === 'APPROVED_AUTONOMOUS') {
    return {
      border: 'border-emerald-500/45',
      bg: 'bg-emerald-500/10',
      badge: 'bg-emerald-500 text-slate-950',
      text: 'text-emerald-300',
      icon: ShieldCheck,
      label: 'APPROVED AUTONOMOUS',
    };
  }
  if (decision === 'HUMAN_APPROVAL_REQUIRED') {
    return {
      border: 'border-amber-500/45',
      bg: 'bg-amber-500/10',
      badge: 'bg-amber-400 text-slate-950',
      text: 'text-amber-300',
      icon: ShieldAlert,
      label: 'HUMAN APPROVAL REQUIRED',
    };
  }
  return {
    border: 'border-rose-500/50',
    bg: 'bg-rose-500/10',
    badge: 'bg-rose-500 text-white',
    text: 'text-rose-300',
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
  initialMint = '',
  incomingFrom = '',
}) {
  const [inputMint, setInputMint] = useState(SOL_MINT);
  const [outputMint, setOutputMint] = useState(initialMint || BONK_MINT);
  const [inputAmountUi, setInputAmountUi] = useState('1');
  const [simulatedBadQuotePct, setSimulatedBadQuotePct] = useState('');
  const [loading, setLoading] = useState(false);
  const [loadingFresh, setLoadingFresh] = useState(false);
  const [freshLabel, setFreshLabel] = useState('');
  const [error, setError] = useState('');
  const [result, setResult] = useState(null);

  const [attesting, setAttesting] = useState(false);
  const [attestError, setAttestError] = useState('');
  const [attestReceipt, setAttestReceipt] = useState(null);

  const executeFirewall = async (override = null) => {
    setLoading(true);
    setError('');
    setAttestError('');
    setAttestReceipt(null);
    try {
      const payload = {
        inputMint: override?.inputMint ?? inputMint,
        outputMint: override?.outputMint ?? outputMint,
        inputAmountUi: Number(override?.inputAmountUi ?? inputAmountUi),
        simulatedBadQuotePct:
          override !== null
            ? override.simulatedBadQuotePct
            : simulatedBadQuotePct !== ''
              ? Number(simulatedBadQuotePct)
              : null,
        policy,
        byok,
      };
      const data = await api.runFirewall(payload);
      setResult(data);
      onRunCompleted?.();
    } catch (err) {
      setError(err.message || 'Firewall agent failed.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (initialMint) {
      setInputMint(SOL_MINT);
      setOutputMint(initialMint);
      setInputAmountUi('1');
      setSimulatedBadQuotePct('');
      executeFirewall({
        inputMint: SOL_MINT,
        outputMint: initialMint,
        inputAmountUi: 1,
        simulatedBadQuotePct: null,
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialMint]);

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

      const signature = await signAndSendBase64DevnetTx(prepared.transactionBase64);
      const confirmed = await api.confirmAttestation({ runId: result.runId, signature });
      setAttestReceipt({ ...confirmed, memoText: prepared.memoText });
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
    <div className="space-y-5">
      {incomingFrom && initialMint && (
        <div className="flex items-center justify-between gap-2 rounded-xl border border-sky-500/35 bg-sky-500/10 px-4 py-2.5 text-xs text-sky-200">
          <span>
            Imported token mint <code className="font-mono text-sky-300">{initialMint}</code> via cross-app handoff from{' '}
            <strong className="capitalize">{incomingFrom}</strong>.
          </span>
        </div>
      )}

      {/* Stress-Test Presets + Live Risky New Pool */}
      <div className="panel-card rounded-2xl p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <div>
            <h3 className="font-display text-sm font-semibold tracking-wide text-slate-100 uppercase">
              1-Click Firewall Stress Scenarios
            </h3>
            <p className="text-xs text-slate-400">
              Test safe blue-chips, verified RWA stocks, spend-leash interception, poisoned quotes, or a live thin new pool.
            </p>
          </div>
          <button
            type="button"
            disabled={loading || loadingFresh}
            onClick={handleLiveRiskyPool}
            className="inline-flex items-center gap-1.5 rounded-xl border border-rose-500/50 bg-rose-500/15 px-3.5 py-2 text-xs font-semibold text-rose-200 transition hover:bg-rose-500/25 disabled:opacity-50"
          >
            <Flame className="h-3.5 w-3.5 text-rose-400" />
            {loadingFresh ? 'Scanning Solana New Pools...' : 'Test Live Risky New Pool'}
          </button>
        </div>

        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-5">
          {presets.map((p) => (
            <button
              key={p.id}
              type="button"
              disabled={loading}
              onClick={() => handlePresetClick(p)}
              className="group rounded-xl border border-slate-800 bg-[#080E1B] p-3 text-left transition hover:border-emerald-500/45 hover:bg-[#0D1629] disabled:opacity-50"
            >
              <div className="flex items-center justify-between gap-1">
                <span className="font-mono text-[10px] font-semibold uppercase tracking-wider text-sky-400">
                  {p.badge}
                </span>
                <ArrowRight className="h-3 w-3 text-slate-600 transition group-hover:translate-x-0.5 group-hover:text-emerald-400" />
              </div>
              <div className="mt-1 font-display text-xs font-semibold text-slate-100">{p.label}</div>
              <div className="mt-1 text-[11px] leading-snug text-slate-400 line-clamp-2">{p.description}</div>
            </button>
          ))}
        </div>

        {freshLabel && (
          <div className="mt-3 rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-1.5 font-mono text-xs text-rose-200">
            {freshLabel}
          </div>
        )}

        {/* Custom Swap Proposal Form */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            executeFirewall();
          }}
          className="mt-4 grid grid-cols-1 gap-3 border-t border-slate-800/80 pt-4 md:grid-cols-12"
        >
          <div className="md:col-span-4">
            <label className="block text-[11px] font-mono uppercase text-slate-400 mb-1">
              Input Token Mint
            </label>
            <input
              type="text"
              value={inputMint}
              onChange={(e) => setInputMint(e.target.value)}
              className="w-full rounded-lg border border-slate-700/80 bg-[#080E1B] px-3 py-2 font-mono text-xs text-slate-100 focus:border-emerald-400 focus:outline-none"
            />
          </div>

          <div className="md:col-span-4">
            <label className="block text-[11px] font-mono uppercase text-slate-400 mb-1">
              Output Token Mint (Audited Target)
            </label>
            <input
              type="text"
              value={outputMint}
              onChange={(e) => setOutputMint(e.target.value)}
              className="w-full rounded-lg border border-slate-700/80 bg-[#080E1B] px-3 py-2 font-mono text-xs text-slate-100 focus:border-emerald-400 focus:outline-none"
            />
          </div>

          <div className="md:col-span-2">
            <label className="block text-[11px] font-mono uppercase text-slate-400 mb-1">
              Amount (UI)
            </label>
            <input
              type="number"
              step="any"
              min="0.0001"
              value={inputAmountUi}
              onChange={(e) => setInputAmountUi(e.target.value)}
              className="w-full rounded-lg border border-slate-700/80 bg-[#080E1B] px-3 py-2 font-mono text-xs text-slate-100 focus:border-emerald-400 focus:outline-none"
            />
          </div>

          <div className="md:col-span-2">
            <label className="block text-[11px] font-mono uppercase text-slate-400 mb-1">
              Sim Bad Quote %
            </label>
            <input
              type="number"
              step="0.1"
              min="0"
              placeholder="Live (0)"
              value={simulatedBadQuotePct}
              onChange={(e) => setSimulatedBadQuotePct(e.target.value)}
              className="w-full rounded-lg border border-slate-700/80 bg-[#080E1B] px-3 py-2 font-mono text-xs text-slate-100 placeholder:text-slate-600 focus:border-rose-400 focus:outline-none"
            />
          </div>

          <div className="md:col-span-12 flex flex-wrap items-center justify-between gap-2 pt-1">
            <span className="text-[11px] text-slate-500">
              Executes 5 live steps: CoinGecko RWA & holder audit -&gt; Jupiter Lite vs CoinGecko truth -&gt; CoinGecko AI Insights -&gt; Policy Leash -&gt; Cited Memo.
            </span>
            <button
              type="submit"
              disabled={loading}
              className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 px-5 py-2.5 text-sm font-semibold text-slate-950 shadow-lg shadow-emerald-500/20 transition hover:bg-emerald-400 disabled:opacity-50"
            >
              <Activity className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
              {loading ? 'Running 5-Step Firewall Agent...' : 'Run Trade Firewall Agent'}
            </button>
          </div>
        </form>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-4 text-sm text-rose-200">
          {error}
        </div>
      )}

      {/* Agent Output */}
      {result && vStyle && (
        <div className="space-y-4">
          {/* Primary Verdict Banner */}
          <div className={`rounded-2xl border p-5 ${vStyle.border} ${vStyle.bg}`}>
            <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
              <div className="flex items-start gap-3.5">
                <div className="rounded-xl bg-slate-950/60 p-2.5">
                  <VerdictIcon className={`h-7 w-7 ${vStyle.text}`} />
                </div>
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className={`rounded-md px-2.5 py-0.5 font-mono text-xs font-bold ${vStyle.badge}`}>
                      {vStyle.label}
                    </span>
                    <span className="font-mono text-xs text-slate-400">Run {result.runId}</span>
                    {result.targetSafety.token.isRwa && (
                      <span className="inline-flex items-center gap-1 rounded-md border border-teal-400/40 bg-teal-500/15 px-2 py-0.5 font-mono text-[11px] font-semibold text-teal-200">
                        <BadgeCheck className="h-3.5 w-3.5" />
                        VERIFIED RWA · {result.targetSafety.token.rwaIssuer?.name || 'Issuer'}
                      </span>
                    )}
                    {result.swap.isSimulatedAdversarialQuote && (
                      <span className="rounded-md border border-rose-400/40 bg-rose-500/20 px-2 py-0.5 font-mono text-[11px] text-rose-200">
                        SIMULATED ADVERSARIAL QUOTE
                      </span>
                    )}
                  </div>
                  <h3 className="mt-1.5 font-display text-lg font-semibold text-white">
                    {result.swap.inputAmountUi} {result.swap.inputSymbol} -&gt; {result.swap.outputSymbol}{' '}
                    <span className="text-sm font-normal text-slate-300">
                      (${Number(result.swap.inputValueUsd || 0).toLocaleString(undefined, { maximumFractionDigits: 2 })})
                    </span>
                  </h3>
                  <p className="mt-1 text-sm text-slate-200">{result.decisionReason}</p>
                </div>
              </div>

              {/* On-Chain Solana Devnet SPL Memo Attestation */}
              <div className="shrink-0">
                <button
                  type="button"
                  disabled={attesting}
                  onClick={handleAnchorOnDevnet}
                  className="inline-flex items-center gap-2 rounded-xl border border-slate-600/80 bg-slate-950/80 px-4 py-2.5 text-xs font-semibold text-slate-100 transition hover:border-sky-400 hover:text-sky-200 disabled:opacity-50"
                >
                  <Lock className="h-3.5 w-3.5 text-sky-400" />
                  {attesting ? 'Signing Devnet Memo...' : 'Anchor Verdict on Solana Devnet'}
                </button>
              </div>
            </div>

            {result.violatedRules?.length > 0 && (
              <div className="mt-4 space-y-1.5 border-t border-rose-500/25 pt-3">
                {result.violatedRules.map((vr, idx) => (
                  <div key={idx} className="flex items-start gap-2 text-xs text-rose-200">
                    <AlertOctagon className="h-4 w-4 shrink-0 text-rose-400 mt-0.5" />
                    <div>
                      <span className="font-mono font-semibold text-rose-300 mr-1.5">[{vr.rule}]</span>
                      <span>{vr.detail}</span>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {attestError && (
              <div className="mt-3 rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-xs text-amber-200">
                {attestError}
              </div>
            )}

            {attestReceipt && (
              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-emerald-500/40 bg-slate-950/80 px-3.5 py-2.5 text-xs">
                <div className="flex items-center gap-2 text-emerald-300">
                  <CheckCircle2 className="h-4 w-4 shrink-0" />
                  <span className="font-semibold">Anchored on Solana Devnet via SPL Memo:</span>
                  <code className="font-mono text-[11px] text-slate-300 truncate max-w-[260px]">
                    {attestReceipt.memoText}
                  </code>
                </div>
                <a
                  href={attestReceipt.explorerUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 font-mono text-sky-400 hover:underline"
                >
                  View on Solscan Devnet <ExternalLink className="h-3 w-3" />
                </a>
              </div>
            )}
          </div>

          {/* Grounded AI Memo with Clickable [CG-x] / [JUP-x] Citation Pills */}
          <CitedMemo
            text={result.groundedMemo?.text}
            model={result.groundedMemo?.model}
            mode={result.groundedMemo?.mode}
            provenance={result.provenance}
            title="Grounded Firewall Verdict (Clickable Provenance)"
          />

          {/* Telemetry Grid: Quote Truth + Token Safety */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            {/* Quote Truth Verification */}
            <div className="panel-card rounded-xl p-4 sm:p-5">
              <div className="flex items-center justify-between border-b border-slate-800/80 pb-2.5">
                <h4 className="font-display text-xs font-semibold uppercase tracking-wider text-slate-300">
                  Jupiter Lite vs. CoinGecko Market Truth
                </h4>
                <span className="font-mono text-[11px] text-slate-400">
                  Cap: &lt;={result.policyApplied?.maxQuoteDivergencePct}%
                </span>
              </div>

              <div className="mt-3 grid grid-cols-2 gap-3 font-mono text-xs">
                <div className="rounded-lg bg-slate-950/70 p-3">
                  <div className="text-[10px] text-slate-500">JUPITER QUOTED OUTPUT</div>
                  <div className="mt-1 text-sm font-semibold text-white">
                    {result.swap.quotedOutputUi != null
                      ? `${Number(result.swap.quotedOutputUi).toLocaleString(undefined, { maximumFractionDigits: 4 })} ${result.swap.outputSymbol}`
                      : 'No Route'}
                  </div>
                </div>
                <div className="rounded-lg bg-slate-950/70 p-3">
                  <div className="text-[10px] text-slate-500">COINGECKO FAIR ESTIMATE</div>
                  <div className="mt-1 text-sm font-semibold text-sky-300">
                    {result.swap.expectedOutputUi != null
                      ? `${Number(result.swap.expectedOutputUi).toLocaleString(undefined, { maximumFractionDigits: 4 })} ${result.swap.outputSymbol}`
                      : 'Unavailable'}
                  </div>
                </div>
                <div className="rounded-lg bg-slate-950/70 p-3">
                  <div className="text-[10px] text-slate-500">EXECUTION SPREAD VS FAIR</div>
                  <div
                    className={`mt-1 text-sm font-bold ${
                      (result.swap.divergencePct ?? 0) > (result.policyApplied?.maxQuoteDivergencePct ?? 2)
                        ? 'text-rose-400'
                        : 'text-emerald-400'
                    }`}
                  >
                    {result.swap.divergencePct != null ? `${result.swap.divergencePct}%` : 'N/A'}
                  </div>
                </div>
                <div className="rounded-lg bg-slate-950/70 p-3">
                  <div className="text-[10px] text-slate-500">ROUTE DEXS / IMPACT</div>
                  <div className="mt-1 text-xs text-slate-200 truncate" title={(result.swap.routeDexes || []).join(', ')}>
                    {(result.swap.routeDexes || []).slice(0, 2).join(', ') || 'Direct'} ·{' '}
                    {result.swap.priceImpactPct != null ? `${result.swap.priceImpactPct}%` : '0%'}
                  </div>
                </div>
              </div>
            </div>

            {/* Token Security & Holder Distribution */}
            <div className="panel-card rounded-xl p-4 sm:p-5">
              <div className="flex items-center justify-between border-b border-slate-800/80 pb-2.5">
                <h4 className="font-display text-xs font-semibold uppercase tracking-wider text-slate-300">
                  Target Token Security ({result.targetSafety.token.symbol})
                </h4>
                <span className="font-mono text-[11px] text-slate-400">
                  GT Score: {result.targetSafety.security.gtScore ?? 'N/A'}
                </span>
              </div>

              <div className="mt-3 grid grid-cols-2 gap-3 font-mono text-xs">
                <div className="rounded-lg bg-slate-950/70 p-3">
                  <div className="text-[10px] text-slate-500">POOL LIQUIDITY</div>
                  <div
                    className={`mt-1 text-sm font-semibold ${
                      result.targetSafety.market.totalReserveUsd < (result.policyApplied?.minLiquidityUsd ?? 25000)
                        ? 'text-rose-400'
                        : 'text-emerald-400'
                    }`}
                  >
                    ${Number(result.targetSafety.market.totalReserveUsd || 0).toLocaleString()}
                  </div>
                </div>
                <div className="rounded-lg bg-slate-950/70 p-3">
                  <div className="text-[10px] text-slate-500">TOP-10 NON-LP HOLDERS</div>
                  <div className="mt-1 text-sm font-semibold text-white">
                    {result.targetSafety.security.top10ExclLpPct}%
                  </div>
                </div>
                <div className="rounded-lg bg-slate-950/70 p-3">
                  <div className="text-[10px] text-slate-500">MINT / FREEZE AUTH</div>
                  <div className="mt-1 text-xs font-semibold text-slate-200">
                    {result.targetSafety.security.issuerAuthorityByDesign
                      ? 'Issuer Managed (RWA Exempt)'
                      : `Mint: ${result.targetSafety.security.mintAuthorityEnabled ? 'ENABLED' : 'Revoked'} · Freeze: ${
                          result.targetSafety.security.freezeAuthorityEnabled ? 'ENABLED' : 'Revoked'
                        }`}
                  </div>
                </div>
                <div className="rounded-lg bg-slate-950/70 p-3">
                  <div className="text-[10px] text-slate-500">DEV HOLDING / 24H VOL</div>
                  <div className="mt-1 text-xs text-slate-200">
                    Dev: {result.targetSafety.security.devHoldingPct ?? 'N/A'}% · Vol $
                    {Number(result.targetSafety.market.h24VolumeUsd || 0).toLocaleString()}
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* 5-Step Trace Timeline */}
          <div className="panel-card rounded-xl p-4 sm:p-5">
            <h4 className="font-display text-xs font-semibold uppercase tracking-wider text-slate-300 mb-3">
              5-Step Autonomous Tool Execution Trace
            </h4>
            <div className="space-y-2">
              {(result.steps || []).map((st) => (
                <div
                  key={st.step}
                  className="flex flex-col gap-1 rounded-lg border border-slate-800/80 bg-slate-950/60 px-3.5 py-2.5 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="flex items-start gap-2.5">
                    <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-slate-800 font-mono text-[10px] font-bold text-sky-300">
                      {st.step}
                    </span>
                    <div>
                      <div className="font-mono text-xs font-semibold text-slate-200">{st.tool}</div>
                      <div className="text-xs text-slate-400">{st.summary}</div>
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-2 font-mono text-[11px] pl-7 sm:pl-0">
                    <span className="text-slate-500">{st.latencyMs}ms</span>
                    <span
                      className={`rounded px-2 py-0.5 font-semibold ${
                        st.status === 'BLOCKED' || st.status === 'FLAGGED'
                          ? 'bg-rose-500/15 text-rose-300'
                          : st.status === 'INTERCEPTED'
                            ? 'bg-amber-500/15 text-amber-300'
                            : 'bg-emerald-500/15 text-emerald-300'
                      }`}
                    >
                      {st.status}
                    </span>
                  </div>
                </div>
              ))}
            </div>

            {/* Optional Ecosystem Handoff Links */}
            {result.siblingLinks && (
              <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-800/80 pt-3 text-xs">
                <span className="text-slate-500">Optional Qelvo Ecosystem Handoff:</span>
                <div className="flex flex-wrap items-center gap-2">
                  {result.siblingLinks.efuaBroadcast && (
                    <a
                      href={result.siblingLinks.efuaBroadcast}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 rounded-lg border border-sky-500/30 bg-sky-500/10 px-3 py-1.5 text-sky-300 transition hover:bg-sky-500/20"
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
                      className="inline-flex items-center gap-1 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-1.5 text-emerald-300 transition hover:bg-emerald-500/20"
                    >
                      <Wallet className="h-3.5 w-3.5" />
                      Check in Talvo Consumer Pay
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
        <div className="panel-card rounded-2xl p-8 text-center">
          <Sparkles className="mx-auto h-7 w-7 text-emerald-400 opacity-80" />
          <h3 className="mt-3 font-display text-base font-semibold text-white">
            Ready to inspect any Solana agent swap
          </h3>
          <p className="mx-auto mt-1 max-w-lg text-xs text-slate-400">
            Click any stress-test scenario above — or click <strong className="text-rose-300">Test Live Risky New Pool</strong> —
            to watch Nchedo verify live CoinGecko security, LP-stripped whale concentration, RWA issuer status, and Jupiter quote spread.
          </p>
        </div>
      )}
    </div>
  );
}
