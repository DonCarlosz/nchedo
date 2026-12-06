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
      <div className="panel-card rounded-2xl p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="font-display text-sm font-bold uppercase tracking-wide text-[#0F172A]">
              Autonomous Squads v4 DAO Treasury Guardian
            </h3>
            <p className="text-xs text-[#475569]">
              Audits real Solana wallet balances and PnL via CoinGecko, filters unpriced spam tokens, checks runway and concentration breaches, and drafts liquidity-capped Squads v4 rebalance proposals.
            </p>
          </div>
          {result && (
            <LivePulseBar
              label="Live Treasury Watch"
              intervalSec={30}
              isSyncing={livePoll.isSyncing}
              paused={livePoll.paused}
              secondsAgo={livePoll.secondsAgo}
              onTogglePause={livePoll.togglePaused}
              onRefreshNow={livePoll.triggerSync}
            />
          )}
        </div>

        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
          {treasuryPresets.map((p) => (
            <button
              key={p.id}
              type="button"
              disabled={loading}
              onClick={() => {
                setWalletAddress(p.address);
                runAudit(p.address);
              }}
              className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3.5 text-left transition hover:border-[#2563EB] hover:bg-[#EFF6FF] cursor-pointer"
            >
              <div className="font-display text-xs font-bold text-[#0F172A]">{p.label}</div>
              <div className="mt-0.5 truncate font-mono text-[11px] font-medium text-[#2563EB]">{p.address}</div>
              <div className="mt-1 line-clamp-2 text-[11px] text-[#475569]">{p.note}</div>
            </button>
          ))}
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
          className="mt-4 flex flex-col gap-2.5 sm:flex-row"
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
            className="flex-1 rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] px-4 py-2.5 font-mono text-xs text-[#0F172A] placeholder:text-[#94A3B8] disabled:cursor-not-allowed disabled:opacity-65 focus:border-[#2563EB] focus:bg-white focus:outline-none"
          />
          {isWalletConnected ? (
            <button
              type="submit"
              disabled={loading || !walletAddress.trim()}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#2563EB] px-6 py-2.5 text-sm font-semibold text-white transition hover:bg-[#1D4ED8] disabled:opacity-50 cursor-pointer"
            >
              <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
              {loading ? 'Auditing Treasury...' : 'Audit Custom Treasury'}
            </button>
          ) : (
            <button
              type="button"
              onClick={onConnectWallet}
              className="inline-flex items-center justify-center gap-2 rounded-xl border border-[#BFDBFE] bg-[#EFF6FF] px-5 py-2.5 text-xs font-bold text-[#1D4ED8] transition hover:bg-[#DBEAFE] cursor-pointer"
            >
              <Lock className="h-3.5 w-3.5" />
              Connect Wallet for Custom Audit
            </button>
          )}
        </form>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm font-medium text-rose-700">
          {error}
        </div>
      )}

      {result && (
        <div className="space-y-5">
          {/* Summary KPI Row */}
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            <div className="panel-card rounded-2xl p-4">
              <div className="font-mono text-[10px] font-semibold uppercase text-[#64748B]">Verified Treasury Value</div>
              <div className="mt-1 font-display text-2xl font-bold text-[#0F172A]">
                ${Number(result.summary.totalVerifiedValueUsd || 0).toLocaleString()}
              </div>
              <div className="mt-1 font-mono text-[11px] text-[#475569]">
                {result.summary.holdingsCount} verified · {result.summary.unpricedSpamIgnored} spam filtered
              </div>
            </div>

            <div className="panel-card rounded-2xl p-4">
              <div className="flex items-center justify-between font-mono text-[10px] font-semibold uppercase text-[#64748B]">
                <span>Stablecoin Runway</span>
                <span>Min {targetRunway}%</span>
              </div>
              <div
                className={`mt-1 font-display text-2xl font-bold ${
                  runwayPct < targetRunway ? 'text-rose-600' : 'text-emerald-600'
                }`}
              >
                {runwayPct}%
              </div>
              <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-[#E2E8F0]">
                <div
                  className={`h-full rounded-full transition-all duration-500 ${runwayPct < targetRunway ? 'bg-rose-500' : 'bg-emerald-500'}`}
                  style={{ width: `${Math.min(100, Math.max(2, runwayPct))}%` }}
                />
              </div>
            </div>

            <div className="panel-card rounded-2xl p-4">
              <div className="font-mono text-[10px] font-semibold uppercase text-[#64748B]">Policy Status</div>
              <div className="mt-2">
                <span className={`inline-flex rounded-lg border px-2.5 py-1 font-mono text-xs font-bold ${statusBadge(result.status)}`}>
                  {result.status}
                </span>
              </div>
              <div className="mt-1.5 font-mono text-[11px] text-[#475569]">
                {result.breaches.length} active breach(es)
              </div>
            </div>

            <div className="panel-card rounded-2xl p-4">
              <div className="font-mono text-[10px] font-semibold uppercase text-[#64748B]">Wallet PnL (CoinGecko)</div>
              <div className="mt-1.5 space-y-1 font-mono text-xs text-[#334155]">
                <div>
                  Realized:{' '}
                  <span className="font-bold text-[#2563EB]">
                    {result.summary.totalRealizedPnlUsd != null
                      ? `$${Number(result.summary.totalRealizedPnlUsd).toLocaleString()}`
                      : 'N/A'}
                  </span>
                </div>
                <div>
                  Unrealized:{' '}
                  <span className="font-bold text-emerald-600">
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
            title="DAO Signer Executive Briefing"
          />

          <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
            {/* Breaches + Squads Proposal */}
            <div className="space-y-5 xl:col-span-5">
              {result.breaches?.length > 0 && (
                <div className="panel-card rounded-2xl p-5">
                  <div className="mb-3 flex items-center justify-between gap-2">
                    <h4 className="flex items-center gap-1.5 font-display text-xs font-bold uppercase tracking-wider text-rose-700">
                      <ShieldAlert className="h-4 w-4" />
                      Active Policy Breaches ({result.breaches.length})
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
                  <div className="space-y-2">
                    {(showAllBreaches ? result.breaches : result.breaches.slice(0, 6)).map((b, i) => (
                      <div
                        key={i}
                        className="flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-900"
                      >
                        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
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
                <div className="panel-card rounded-2xl p-5">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E2E8F0] pb-3">
                    <div className="flex items-center gap-2">
                      <Landmark className="h-4 w-4 text-[#2563EB]" />
                      <h4 className="font-display text-sm font-bold text-[#0F172A]">
                        Squads v4 Rebalance Proposal (&lt;=5% Pool Cap)
                      </h4>
                    </div>
                    <div className="flex items-center gap-2">
                      {isWalletConnected ? (
                        <>
                          <button
                            type="button"
                            onClick={handleCopyProposal}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] px-3 py-1.5 text-xs font-semibold text-[#0F172A] transition hover:border-[#2563EB] cursor-pointer"
                          >
                            {copied ? <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
                            {copied ? 'Copied JSON' : 'Copy JSON'}
                          </button>
                          <button
                            type="button"
                            onClick={handleDownloadProposal}
                            className="inline-flex items-center gap-1.5 rounded-lg bg-[#2563EB] px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-[#1D4ED8] cursor-pointer"
                          >
                            <Download className="h-3.5 w-3.5" />
                            Export JSON
                          </button>
                        </>
                      ) : (
                        <button
                          type="button"
                          onClick={onConnectWallet}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-[#BFDBFE] bg-[#EFF6FF] px-3 py-1.5 text-xs font-bold text-[#1D4ED8] transition hover:bg-[#DBEAFE] cursor-pointer"
                        >
                          <Wallet className="h-3.5 w-3.5" />
                          Connect Wallet to Export Proposal
                        </button>
                      )}
                    </div>
                  </div>

                  <pre className="mt-3 max-h-72 overflow-auto rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3.5 font-mono text-[11px] leading-relaxed text-[#0F172A]">
                    {JSON.stringify(result.squadsProposal, null, 2)}
                  </pre>
                </div>
              )}
            </div>

            {/* Verified Holdings Table */}
            <div className="panel-card overflow-hidden rounded-2xl p-5 xl:col-span-7">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <h4 className="font-display text-xs font-bold uppercase tracking-wider text-[#0F172A]">
                  Verified Treasury Positions (Top {Math.min(12, result.holdings.length)})
                </h4>
                <div className="flex flex-wrap items-center gap-3">
                  {result.siblingLinks?.ojaSlippage && (
                    <a
                      href={result.siblingLinks.ojaSlippage}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-xs font-semibold text-[#B45309] hover:underline"
                    >
                      <Scale className="h-3.5 w-3.5" />
                      Audit Wallet Slippage in Oja
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  )}
                  {result.siblingLinks?.efuaBroadcast && (
                    <a
                      href={result.siblingLinks.efuaBroadcast}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-xs font-semibold text-[#2563EB] hover:underline"
                    >
                      <Radio className="h-3.5 w-3.5" />
                      Broadcast Treasury Brief in Efua
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  )}
                </div>
              </div>

              <div className="overflow-x-auto">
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
