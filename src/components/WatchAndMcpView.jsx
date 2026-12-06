import React, { useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  Copy,
  ExternalLink,
  History,
  Radar,
  RefreshCw,
  Shield,
  Terminal,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import { api } from '../lib/api.js';
import { useLivePolling } from '../lib/useLivePolling.js';
import { LivePulseBar } from './LivePulseBar.jsx';
import { CitedMemo } from './CitedMemo.jsx';

const MCP_CONFIG_SNIPPET = JSON.stringify(
  {
    mcpServers: {
      'nchedo-solana-guardrail': {
        command: 'node',
        args: ['<PATH_TO_NCHEDO_REPO>/mcp-server/index.js'],
        env: {
          COINGECKO_API_KEY: 'CG-YOUR-PRO-KEY',
          GEMINI_API_KEY: 'OPTIONAL-GEMINI-KEY',
        },
      },
    },
  },
  null,
  2
);

export function WatchAndMcpView({ byok, auditRuns = [], onRefreshAuditLog, onInspectMintInFirewall }) {
  const [watchData, setWatchData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [copiedMcp, setCopiedMcp] = useState(false);
  const reqIdRef = useRef(0);

  const loadWatch = async ({ silent = false } = {}) => {
    const reqId = ++reqIdRef.current;
    if (!silent) {
      setLoading(true);
      setError('');
    }
    try {
      const data = await api.runWatch(byok, { skipLlm: silent });
      if (reqId !== reqIdRef.current) return false;
      if (silent) {
        setWatchData((prev) =>
          prev ? { ...data, groundedBrief: prev.groundedBrief } : data
        );
        onRefreshAuditLog?.();
      } else {
        setWatchData(data);
        livePoll.markUpdated();
      }
      return true;
    } catch (err) {
      if (reqId !== reqIdRef.current) return false;
      if (!silent) setError(err.message || 'Failed to load live catalyst watch.');
      return false;
    } finally {
      if (!silent && reqId === reqIdRef.current) {
        setLoading(false);
      }
    }
  };

  const livePoll = useLivePolling(() => loadWatch({ silent: true }), {
    intervalMs: 30_000,
    enabled: !loading,
  });

  useEffect(() => {
    loadWatch({ silent: false });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const copyMcp = async () => {
    await navigator.clipboard.writeText(MCP_CONFIG_SNIPPET);
    setCopiedMcp(true);
    setTimeout(() => setCopiedMcp(false), 2000);
  };

  return (
    <div className="space-y-6">
      {/* Autonomous Catalyst Watch */}
      <div className="panel-card rounded-2xl p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Radar className="h-4 w-4 text-[#0EA5E9]" />
            <div>
              <h3 className="font-display text-sm font-bold uppercase tracking-wide text-[#0F172A]">
                Autonomous &ldquo;Why Did It Move?&rdquo; Solana Catalyst Watch
              </h3>
              <p className="text-xs text-[#475569]">
                Combines CoinGecko 24h Top Gainers/Losers, Solana Trending Pools, and CoinGecko AI Coin Insights.
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <LivePulseBar
              label="Live Catalyst Feed"
              intervalSec={30}
              isSyncing={livePoll.isSyncing}
              paused={livePoll.paused}
              secondsAgo={livePoll.secondsAgo}
              onTogglePause={livePoll.togglePaused}
              onRefreshNow={livePoll.triggerSync}
            />
            <button
              type="button"
              disabled={loading}
              onClick={() => loadWatch({ silent: false })}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] px-4 py-2 text-xs font-semibold text-[#0F172A] transition hover:border-[#2563EB] disabled:opacity-50 cursor-pointer"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
              {loading ? 'Scanning...' : 'Refresh Live Watch'}
            </button>
          </div>
        </div>

        {error && (
          <div className="mt-3 rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700">
            {error}
          </div>
        )}

        {watchData && (
          <div className="mt-4 space-y-5">
            <CitedMemo
              text={watchData.groundedBrief?.text}
              model={watchData.groundedBrief?.model}
              mode={watchData.groundedBrief?.mode}
              provenance={watchData.provenance}
              title="Live Catalyst Synthesis"
            />

            <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
              <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-4 lg:col-span-6">
                <h4 className="mb-3 font-display text-xs font-bold uppercase tracking-wider text-[#0F172A]">
                  Trending Solana Pools (Click to Audit in Firewall)
                </h4>
                <div className="space-y-2">
                  {(watchData.trendingPools || []).map((pool) => (
                    <div
                      key={`${pool.mint}-${pool.name}`}
                      className="flex items-center justify-between gap-2 rounded-xl border border-[#E2E8F0] bg-white px-3.5 py-2.5 text-xs"
                    >
                      <div className="min-w-0">
                        <div className="truncate font-bold text-[#0F172A]">{pool.name}</div>
                        <div className="font-mono text-[11px] text-[#475569]">
                          Liq ${pool.reserveUsd.toLocaleString()} · 24h Vol ${pool.volume24hUsd.toLocaleString()}
                        </div>
                      </div>
                      <div className="flex shrink-0 items-center gap-2.5">
                        <span
                          className={`font-mono font-bold ${
                            pool.change24hPct >= 0 ? 'text-emerald-600' : 'text-rose-600'
                          }`}
                        >
                          {pool.change24hPct >= 0 ? '+' : ''}
                          {pool.change24hPct}%
                        </span>
                        <button
                          type="button"
                          onClick={() => onInspectMintInFirewall?.(pool.mint)}
                          className="inline-flex items-center gap-1 rounded-lg bg-[#2563EB] px-2.5 py-1.5 font-mono text-[11px] font-semibold text-white hover:bg-[#1D4ED8] cursor-pointer"
                        >
                          <Shield className="h-3 w-3" />
                          Audit
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="space-y-4 lg:col-span-6">
                <div className="grid grid-cols-2 gap-3">
                  <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-4">
                    <div className="mb-2 flex items-center gap-1 font-mono text-[10px] font-bold uppercase text-emerald-700">
                      <TrendingUp className="h-3.5 w-3.5" />
                      Top 24h Gainers
                    </div>
                    <div className="space-y-1.5 text-xs">
                      {(watchData.gainers || []).slice(0, 4).map((g) => (
                        <div key={g.id} className="flex items-center justify-between font-mono">
                          <span className="truncate font-semibold text-[#0F172A]">{String(g.symbol || '').toUpperCase()}</span>
                          <span className="font-bold text-emerald-600">+{Number(g.usd_24h_change || 0).toFixed(1)}%</span>
                        </div>
                      ))}
                    </div>
                  </div>
                  <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-4">
                    <div className="mb-2 flex items-center gap-1 font-mono text-[10px] font-bold uppercase text-rose-700">
                      <TrendingDown className="h-3.5 w-3.5" />
                      Top 24h Losers
                    </div>
                    <div className="space-y-1.5 text-xs">
                      {(watchData.losers || []).slice(0, 4).map((l) => (
                        <div key={l.id} className="flex items-center justify-between font-mono">
                          <span className="truncate font-semibold text-[#0F172A]">{String(l.symbol || '').toUpperCase()}</span>
                          <span className="font-bold text-rose-600">{Number(l.usd_24h_change || 0).toFixed(1)}%</span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-4">
                  <div className="mb-2 font-mono text-[10px] font-bold uppercase text-[#2563EB]">
                    CoinGecko AI Coin Insights Feed
                  </div>
                  <div className="space-y-2.5 text-xs">
                    {(watchData.insights || []).slice(0, 4).map((ins, idx) => (
                      <div key={idx} className="border-b border-[#E2E8F0] pb-2 last:border-0 last:pb-0">
                        <div className="line-clamp-2 font-medium text-[#0F172A]">{ins.title}</div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Installable MCP Server + Live Session Audit Log */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="panel-card rounded-2xl p-5 sm:p-6">
          <div className="flex items-center justify-between gap-2 border-b border-[#E2E8F0] pb-3">
            <div className="flex items-center gap-2">
              <Terminal className="h-4 w-4 text-[#2563EB]" />
              <h3 className="font-display text-sm font-bold uppercase tracking-wide text-[#0F172A]">
                Installable Nchedo MCP Server
              </h3>
            </div>
            <button
              type="button"
              onClick={copyMcp}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] px-3 py-1.5 text-xs font-semibold text-[#0F172A] hover:border-[#2563EB] cursor-pointer"
            >
              {copiedMcp ? <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
              {copiedMcp ? 'Copied Config' : 'Copy MCP JSON'}
            </button>
          </div>

          <p className="mt-3 text-xs leading-relaxed text-[#475569]">
            Attach Nchedo directly to <strong className="text-[#0F172A]">Claude Code, Cursor, Antigravity, or Solana Agent Kit</strong> via{' '}
            <code className="font-mono font-semibold text-[#2563EB]">mcp-server/index.js</code> so any autonomous agent calls our CoinGecko and Jupiter guardrail before signing.
          </p>

          <div className="mt-3 flex flex-wrap gap-1.5 font-mono text-[11px]">
            {[
              'nchedo_check_swap_guardrail',
              'nchedo_audit_token',
              'nchedo_audit_treasury',
              'nchedo_compile_policy',
            ].map((tool) => (
              <span
                key={tool}
                className="rounded-md border border-[#BFDBFE] bg-[#EFF6FF] px-2.5 py-0.5 font-semibold text-[#1D4ED8]"
              >
                {tool}
              </span>
            ))}
          </div>

          <pre className="mt-3.5 overflow-x-auto rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-4 font-mono text-[11px] leading-relaxed text-[#0F172A]">
            {MCP_CONFIG_SNIPPET}
          </pre>
        </div>

        <div className="panel-card rounded-2xl p-5 sm:p-6">
          <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-3">
            <div className="flex items-center gap-2">
              <History className="h-4 w-4 text-[#0EA5E9]" />
              <h3 className="font-display text-sm font-bold uppercase tracking-wide text-[#0F172A]">
                Session Audit Trail ({auditRuns.length})
              </h3>
            </div>
            <span className="font-mono text-[10px] font-semibold text-[#2563EB]">PERSISTENT AUDIT LEDGER</span>
          </div>

          {auditRuns.length === 0 ? (
            <p className="mt-8 text-center text-xs text-[#64748B]">
              Run a Trade Firewall check or Squads Treasury audit to populate the verifiable execution ledger.
            </p>
          ) : (
            <div className="mt-3.5 max-h-80 space-y-2 overflow-y-auto pr-1">
              {auditRuns.map((run) => (
                <div
                  key={run.runId}
                  className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-2.5 text-xs"
                >
                  <div className="flex items-center justify-between gap-2 font-mono">
                    <span className="font-bold text-[#0F172A]">{run.pair}</span>
                    <span
                      className={`rounded-md px-2 py-0.5 text-[10px] font-bold ${
                        run.decision === 'APPROVED_AUTONOMOUS' || run.decision === 'COMPLIANT'
                          ? 'bg-emerald-100 text-emerald-700'
                          : run.decision === 'HUMAN_APPROVAL_REQUIRED' || run.decision === 'WATCH'
                            ? 'bg-amber-100 text-amber-700'
                            : 'bg-rose-100 text-rose-700'
                      }`}
                    >
                      {run.decision}
                    </span>
                  </div>
                  <div className="mt-1 flex flex-wrap items-center justify-between gap-2 font-mono text-[10px] text-[#64748B]">
                    <span>
                      {run.runId} · {run.callsCount} live API calls
                    </span>
                    {run.onchainReceipt?.explorerUrl ? (
                      <div className="flex items-center gap-2">
                        <a
                          href={run.onchainReceipt.explorerUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 font-semibold text-[#2563EB] hover:underline"
                        >
                          Solscan <ExternalLink className="h-2.5 w-2.5" />
                        </a>
                        {run.onchainReceipt.solanaExplorerUrl && (
                          <a
                            href={run.onchainReceipt.solanaExplorerUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 font-semibold text-[#475569] hover:text-[#0F172A] hover:underline"
                          >
                            Explorer <ExternalLink className="h-2.5 w-2.5" />
                          </a>
                        )}
                      </div>
                    ) : (
                      <span>Off-chain log</span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
