import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  Landmark,
  Lock,
  Radio,
  RefreshCw,
  Scale,
  ShieldAlert,
  Wallet,
} from 'lucide-react';
import { api } from '../lib/api.js';
import { useLivePolling } from '../lib/useLivePolling.js';
import { LivePulseBar } from './LivePulseBar.jsx';
import { CitedMemo } from './CitedMemo.jsx';

function statusBadge(status) {
  if (status === 'COMPLIANT') {
    return 'border-emerald-200 bg-emerald-50 text-emerald-700';
  }
  if (status === 'WATCH') {
    return 'border-amber-200 bg-amber-50 text-amber-700';
  }
  return 'border-rose-200 bg-rose-50 text-rose-700';
}

export function TreasuryView({
  treasuryPresets = [],
  policy,
  byok,
  wallet,
  onConnectWallet,
  onRunCompleted,
  initialWallet = '',
  onWalletSynced,
}) {
  const isWalletConnected = Boolean(wallet?.address);
  const [walletAddress, setWalletAddress] = useState(
    initialWallet || treasuryPresets[0]?.address || '9WzDXwBbmkg8ZTbNMqUxvQRAyrZzDsGYdLVL9zYtAWWM'
  );
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState(null);
  const [copied, setCopied] = useState(false);
  const [showAllBreaches, setShowAllBreaches] = useState(false);
  const reqIdRef = useRef(0);
  const activeWalletRef = useRef('');
  const resultRef = useRef(null);
  const policyKey = JSON.stringify(policy);
  const prevPolicyKeyRef = useRef(policyKey);
  resultRef.current = result;

  const runAudit = async (addrOverride, { silent = false } = {}) => {
    const target = (addrOverride ?? walletAddress).trim();
    if (!target) return false;
    const reqId = ++reqIdRef.current;

    if (!silent) {
      setLoading(true);
      setError('');
      setCopied(false);
      setShowAllBreaches(false);
      activeWalletRef.current = target;
      onWalletSynced?.(target);
    }

    try {
      const data = await api.runTreasury({
        walletAddress: target,
        policy,
        byok,
        skipLlm: silent,
      });
      if (reqId !== reqIdRef.current) return false;

      if (silent && resultRef.current) {
        if (data.status !== resultRef.current.status) {
          runAudit(target, { silent: false });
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
      if (!silent) setError(err.message || 'Treasury audit failed.');
      return false;
    } finally {
      if (!silent && reqId === reqIdRef.current) {
        setLoading(false);
      }
    }
  };

  const livePoll = useLivePolling(
    () => (activeWalletRef.current ? runAudit(activeWalletRef.current, { silent: true }) : false),
    {
      intervalMs: 30_000,
      enabled: Boolean(result && activeWalletRef.current && !loading),
    }
  );

  // Immediately re-audit displayed treasury when Policy Leash rules change
  useEffect(() => {
    if (prevPolicyKeyRef.current !== policyKey) {
      prevPolicyKeyRef.current = policyKey;
      if (resultRef.current && activeWalletRef.current && !loading) {
        runAudit(activeWalletRef.current, { silent: true });
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [policyKey]);

  useEffect(() => {
    if (initialWallet) {
      setWalletAddress(initialWallet);
      runAudit(initialWallet);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialWallet]);

  const handleCopyProposal = async () => {
    if (!result?.squadsProposal) return;
    await navigator.clipboard.writeText(JSON.stringify(result.squadsProposal, null, 2));
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleDownloadProposal = () => {
    if (!result?.squadsProposal) return;
    const blob = new Blob([JSON.stringify(result.squadsProposal, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `nchedo-squads-v4-proposal-${result.runId}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const runwayPct = result?.summary?.stablecoinRunwayPct ?? 0;
  const targetRunway = result?.policy?.minStablecoinRunwayPct ?? policy.minStablecoinRunwayPct;

  return (
    <div className="space-y-6">
      <section className="sentinel-module overflow-hidden rounded-lg">
        <div className="console-bar flex flex-wrap items-center justify-between gap-2 px-5 py-2.5">
          <div className="flex items-center gap-2 font-mono text-[11px] font-bold uppercase tracking-wider text-[#0B1221]">
            <Landmark className="h-3.5 w-3.5 text-[#2563EB]" />
            <span>MODULE 02 // SQUADS V4 DAO TREASURY GUARDIAN</span>
          </div>
          <LivePulseBar
            label="Live Treasury Watch"
            intervalSec={30}
            isSyncing={livePoll.isSyncing}
            paused={livePoll.paused}
            secondsAgo={livePoll.secondsAgo}
            onTogglePause={livePoll.togglePaused}
            onRefreshNow={livePoll.triggerSync}
          />
        </div>

        <div className="p-5 sm:p-6">
          <div className="border-b border-[#E2E8F0] pb-4">
            <h1 className="font-display text-2xl font-bold tracking-[-0.025em] text-[#0B1221] sm:text-3xl">
              Audit Squads DAO Treasuries &amp; Draft Safe Rebalances
            </h1>
            <p className="mt-1 max-w-3xl text-xs leading-relaxed text-[#475569]">
              Inspects real Solana vault balances and PnL via CoinGecko, filters unpriced spam tokens, flags runway and
              concentration breaches against your Policy Leash, and generates liquidity-capped Squads v4 proposal JSON.
            </p>
          </div>

          <div className="mt-4">
            <div className="mb-2.5 font-mono text-[10px] font-bold uppercase tracking-wider text-[#64748B]">
              1-Click Live Solana Treasury Presets
            </div>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
              {treasuryPresets.map((p, idx) => {
                const active = walletAddress === p.address && Boolean(result);
                return (
                  <button
                    key={p.id}
                    type="button"
                    disabled={loading}
                    onClick={() => {
                      setWalletAddress(p.address);
                      runAudit(p.address);
                    }}
                    className={`rounded border p-3.5 text-left transition cursor-pointer ${
                      active
                        ? 'border-[#0B1221] bg-[#0B1221] text-white'
                        : 'border-[#CBD5E1] bg-[#F4F7FB] text-[#0B1221] hover:border-[#0B1221] hover:bg-white'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className={`font-display text-xs font-bold ${active ? 'text-white' : 'text-[#0B1221]'}`}>
                        {p.label}
                      </span>
                      <span className={`font-mono text-[10px] font-bold ${active ? 'text-white/75' : 'text-[#94A3B8]'}`}>
                        0{idx + 1}
                      </span>
                    </div>
                    <div className={`mt-0.5 truncate font-mono text-[11px] font-medium ${active ? 'text-[#93C5FD]' : 'text-[#2563EB]'}`}>
                      {p.address}
                    </div>
                    <div className={`mt-1 line-clamp-2 text-[11px] ${active ? 'text-[#CBD5E1]' : 'text-[#475569]'}`}>
                      {p.note}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!isWalletConnected) {
                setError('Connect your Solana wallet to audit a custom DAO vault or treasury address.');
                return;
              }
              runAudit();
            }}
            className="mt-4 flex flex-col gap-2.5 border-t border-[#E2E8F0] pt-4 sm:flex-row"
          >
            <input
              type="text"
              disabled={!isWalletConnected}
              value={walletAddress}
              onChange={(e) => setWalletAddress(e.target.value)}
              placeholder={
                isWalletConnected
                  ? 'Enter any Solana DAO Treasury or Squads Vault address...'
                  : 'Connect your Solana wallet to audit custom treasury addresses (presets above work read-only)...'
              }
              className="flex-1 rounded border border-[#CBD5E1] bg-[#F4F7FB] px-3.5 py-2.5 font-mono text-xs text-[#0B1221] placeholder:text-[#94A3B8] disabled:cursor-not-allowed disabled:opacity-65 focus:border-[#0B1221] focus:bg-white focus:outline-none"
            />
            {isWalletConnected ? (
              <button
                type="submit"
                disabled={loading || !walletAddress.trim()}
                className="inline-flex items-center justify-center gap-2 rounded bg-[#0B1221] px-5 py-2.5 font-mono text-xs font-bold uppercase tracking-wide text-white transition hover:bg-[#1E293B] disabled:opacity-50 cursor-pointer"
              >
                <RefreshCw className={`h-3.5 w-3.5 text-white/85 ${loading ? 'animate-spin' : ''}`} />
                {loading ? 'Auditing Treasury...' : 'Audit Custom Treasury'}
              </button>
            ) : (
              <button
                type="button"
                onClick={onConnectWallet}
                className="inline-flex items-center justify-center gap-2 rounded border border-[#CBD5E1] bg-[#F4F7FB] px-4 py-2.5 font-mono text-xs font-bold text-[#0B1221] transition hover:border-[#0B1221] hover:bg-white cursor-pointer"
              >
                <Lock className="h-3.5 w-3.5 text-[#2563EB]" />
                Connect Wallet for Custom Audit
              </button>
            )}
          </form>
        </div>
      </section>

      {error && (
        <div className="rounded border border-rose-300 bg-rose-50 p-4 text-sm font-medium text-rose-800">
          {error}
        </div>
      )}

      {result && (
        <div className="space-y-5">
          {/* Unified Full-Width 4-Column Hairline Telemetry Strip */}
          <div className="panel-card grid grid-cols-2 divide-x divide-y divide-[#CBD5E1] overflow-hidden rounded-lg lg:grid-cols-4 lg:divide-y-0">
            <div className="p-4">
              <div className="font-mono text-[10px] font-bold uppercase tracking-wider text-[#64748B]">Verified Treasury Value</div>
              <div className="mt-1 font-display text-2xl font-bold text-[#0B1221] tabular-nums">
                ${Number(result.summary.totalVerifiedValueUsd || 0).toLocaleString()}
              </div>
              <div className="mt-1 font-mono text-[11px] text-[#475569]">
                {result.summary.holdingsCount} verified · {result.summary.unpricedSpamIgnored} spam filtered
              </div>
            </div>

            <div className="p-4">
              <div className="flex items-center justify-between font-mono text-[10px] font-bold uppercase tracking-wider text-[#64748B]">
                <span>Stablecoin Runway</span>
                <span>Min {targetRunway}%</span>
              </div>
              <div
                className={`mt-1 font-display text-2xl font-bold tabular-nums ${
                  runwayPct < targetRunway ? 'text-rose-600' : 'text-emerald-600'
                }`}
              >
                {runwayPct}%
              </div>
              <div className="mt-2 h-2 w-full overflow-hidden rounded bg-[#E2E8F0]">
                <div
                  className={`h-full rounded transition-all duration-500 ${runwayPct < targetRunway ? 'bg-rose-600' : 'bg-emerald-600'}`}
                  style={{ width: `${Math.min(100, Math.max(2, runwayPct))}%` }}
                />
              </div>
            </div>

            <div className="p-4">
              <div className="font-mono text-[10px] font-bold uppercase tracking-wider text-[#64748B]">Policy Status</div>
              <div className="mt-2">
                <span className={`inline-flex rounded border px-2.5 py-0.5 font-mono text-xs font-bold ${statusBadge(result.status)}`}>
                  {result.status}
                </span>
              </div>
              <div className="mt-1.5 font-mono text-[11px] text-[#475569]">
                {result.breaches.length} active breach(es)
              </div>
            </div>

            <div className="p-4">
              <div className="font-mono text-[10px] font-bold uppercase tracking-wider text-[#64748B]">Wallet PnL (CoinGecko)</div>
              <div className="mt-1.5 space-y-1 font-mono text-xs text-[#334155]">
                <div>
                  Realized:{' '}
                  <span className="font-bold text-[#2563EB] tabular-nums">
                    {result.summary.totalRealizedPnlUsd != null
                      ? `$${Number(result.summary.totalRealizedPnlUsd).toLocaleString()}`
                      : 'N/A'}
                  </span>
                </div>
                <div>
                  Unrealized:{' '}
                  <span className="font-bold text-emerald-600 tabular-nums">
                    {result.summary.totalUnrealizedPnlUsd != null
                      ? `$${Number(result.summary.totalUnrealizedPnlUsd).toLocaleString()}`
                      : 'N/A'}
                  </span>
                </div>
              </div>
            </div>
          </div>

          <CitedMemo
            text={result.groundedMemo?.text}
            model={result.groundedMemo?.model}
            mode={result.groundedMemo?.mode}
            provenance={result.provenance}
            title="PROVENANCE // DAO SIGNER EXECUTIVE BRIEFING"
          />

          <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
            {/* Breaches + Squads Proposal */}
            <div className="space-y-5 xl:col-span-5">
              {result.breaches?.length > 0 && (
                <div className="panel-card overflow-hidden rounded-lg">
                  <div className="console-bar flex items-center justify-between gap-2 px-5 py-2.5">
                    <h4 className="flex items-center gap-1.5 font-mono text-[11px] font-bold uppercase tracking-wider text-rose-700">
                      <ShieldAlert className="h-3.5 w-3.5" />
                      ACTIVE POLICY BREACHES ({result.breaches.length})
                    </h4>
                    {result.breaches.length > 6 && (
                      <button
                        type="button"
                        onClick={() => setShowAllBreaches((v) => !v)}
                        className="font-mono text-[11px] font-semibold text-[#2563EB] hover:underline cursor-pointer"
                      >
                        {showAllBreaches ? 'Show Top 6' : `Show all ${result.breaches.length}`}
                      </button>
                    )}
                  </div>
                  <div className="space-y-2 p-4">
                    {(showAllBreaches ? result.breaches : result.breaches.slice(0, 6)).map((b, i) => (
                      <div
                        key={i}
                        className="flex items-start gap-2.5 rounded border border-rose-200 bg-rose-50/70 px-3.5 py-2.5 text-xs text-rose-900"
                      >
                        <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-rose-600" />
                        <div>
                          <span className="mr-2 font-mono font-bold text-rose-700">
                            [{b.severity} · {b.code}]
                          </span>
                          <span>{b.message}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {result.squadsProposal && (
                <div className="panel-card overflow-hidden rounded-lg">
                  <div className="console-bar flex flex-wrap items-center justify-between gap-2 px-5 py-2.5">
                    <div className="flex items-center gap-2">
                      <Landmark className="h-3.5 w-3.5 text-[#2563EB]" />
                      <h4 className="font-mono text-[11px] font-bold uppercase tracking-wider text-[#0B1221]">
                        SQUADS V4 PROPOSAL (&lt;=5% POOL CAP)
                      </h4>
                    </div>
                    <div className="flex items-center gap-2">
                      {isWalletConnected ? (
                        <>
                          <button
                            type="button"
                            onClick={handleCopyProposal}
                            className="inline-flex items-center gap-1 rounded border border-[#CBD5E1] bg-white px-2.5 py-1 font-mono text-[11px] font-semibold text-[#0B1221] transition hover:border-[#0B1221] cursor-pointer"
                          >
                            {copied ? <CheckCircle2 className="h-3 w-3 text-emerald-600" /> : <Copy className="h-3 w-3" />}
                            {copied ? 'Copied' : 'Copy'}
                          </button>
                          <button
                            type="button"
                            onClick={handleDownloadProposal}
                            className="inline-flex items-center gap-1 rounded bg-[#0B1221] px-2.5 py-1 font-mono text-[11px] font-semibold text-white transition hover:bg-[#1E293B] cursor-pointer"
                          >
                            <Download className="h-3 w-3 text-white/85" />
                            Export JSON
                          </button>
                        </>
                      ) : (
                        <button
                          type="button"
                          onClick={onConnectWallet}
                          className="inline-flex items-center gap-1 rounded border border-[#CBD5E1] bg-white px-2.5 py-1 font-mono text-[11px] font-bold text-[#0B1221] transition hover:border-[#0B1221] cursor-pointer"
                        >
                          <Wallet className="h-3 w-3 text-[#2563EB]" />
                          Connect to Export
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="p-4">
                    <pre className="max-h-72 overflow-auto rounded border border-[#CBD5E1] bg-[#F4F7FB] p-3.5 font-mono text-[11px] leading-relaxed text-[#0B1221]">
                      {JSON.stringify(result.squadsProposal, null, 2)}
                    </pre>
                  </div>
                </div>
              )}
            </div>

            {/* Verified Holdings Table */}
            <div className="panel-card overflow-hidden rounded-lg xl:col-span-7">
              <div className="console-bar flex flex-wrap items-center justify-between gap-2 px-5 py-2.5">
                <h4 className="font-mono text-[11px] font-bold uppercase tracking-wider text-[#0B1221]">
                  VERIFIED TREASURY POSITIONS (TOP {Math.min(12, result.holdings.length)})
                </h4>
                <div className="flex flex-wrap items-center gap-3">
                  {result.siblingLinks?.ojaSlippage && (
                    <a
                      href={result.siblingLinks.ojaSlippage}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 font-mono text-[11px] font-semibold text-[#B45309] hover:underline"
                    >
                      <Scale className="h-3 w-3" />
                      Audit Slippage in Oja
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  )}
                  {result.siblingLinks?.efuaBroadcast && (
                    <a
                      href={result.siblingLinks.efuaBroadcast}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 font-mono text-[11px] font-semibold text-[#2563EB] hover:underline"
                    >
                      <Radio className="h-3 w-3" />
                      Broadcast in Efua
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  )}
                </div>
              </div>

              <div className="overflow-x-auto p-5">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-[#E2E8F0] font-mono text-[10px] uppercase text-[#64748B]">
                      <th className="pb-2.5 pr-3">Asset</th>
                      <th className="pb-2.5 pr-3 text-right">Value USD</th>
                      <th className="pb-2.5 pr-3 text-right">Allocation</th>
                      <th className="pb-2.5 pr-3 text-right">24h</th>
                      <th className="pb-2.5 pr-3 text-right">Pool Depth</th>
                      <th className="pb-2.5 text-right">Exit % of Pool</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F1F5F9] font-mono">
                    {result.holdings.slice(0, 12).map((h) => (
                      <tr key={h.address} className="hover:bg-[#F8FAFC]">
                        <td className="py-2.5 pr-3">
                          <div className="flex items-center gap-2">
                            <span className="font-bold text-[#0F172A]">{h.symbol}</span>
                            {h.isStablecoin && (
                              <span className="rounded bg-emerald-50 px-1.5 py-0.5 text-[9px] font-bold text-emerald-700">
                                STABLE
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="py-2.5 pr-3 text-right font-semibold text-[#0F172A]">
                          ${Number(h.valueUsd || 0).toLocaleString()}
                        </td>
                        <td className="py-2.5 pr-3 text-right text-[#334155]">{h.allocationPct}%</td>
                        <td
                          className={`py-2.5 pr-3 text-right font-semibold ${
                            h.change24hPct >= 0 ? 'text-emerald-600' : 'text-rose-600'
                          }`}
                        >
                          {h.change24hPct >= 0 ? '+' : ''}
                          {h.change24hPct}%
                        </td>
                        <td className="py-2.5 pr-3 text-right text-[#475569]">
                          {h.poolReserveUsd > 0 ? `$${h.poolReserveUsd.toLocaleString()}` : 'Canonical'}
                        </td>
                        <td className="py-2.5 text-right text-[#475569]">
                          {h.exitShareOfPoolPct != null ? `${h.exitShareOfPoolPct}%` : 'N/A'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
