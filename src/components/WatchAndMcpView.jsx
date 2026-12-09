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
      {/* Autonomous Catalyst Watch Console */}
      <section className="sentinel-module overflow-hidden rounded-lg">
        <div className="console-bar flex flex-wrap items-center justify-between gap-2 px-5 py-2.5">
          <div className="flex items-center gap-2 font-mono text-[11px] font-bold uppercase tracking-wider text-[#0B1221]">
            <Radar className="h-3.5 w-3.5 text-[#2563EB]" />
            <span>MODULE 03 // CATALYST WATCH &amp; AGENT MCP</span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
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
              className="inline-flex items-center gap-1.5 rounded border border-[#CBD5E1] bg-white px-3 py-1 font-mono text-[11px] font-semibold text-[#0B1221] transition hover:border-[#0B1221] disabled:opacity-50 cursor-pointer"
            >
              <RefreshCw className={`h-3 w-3 ${loading ? 'animate-spin' : ''}`} />
              {loading ? 'Scanning...' : 'Refresh Feed'}
            </button>
          </div>
        </div>

        <div className="p-5 sm:p-6">
          <div className="border-b border-[#E2E8F0] pb-4">
            <h1 className="font-display text-2xl font-bold tracking-[-0.025em] text-[#0B1221] sm:text-3xl">
              Live Solana Catalyst Watch &amp; Installable Agent MCP
            </h1>
            <p className="mt-1 max-w-3xl text-xs leading-relaxed text-[#475569]">
              Correlates live CoinGecko 24h gainers and losers, trending Solana pools, and AI Coin Insights so agents
              explain sharp moves with clickable provenance and jump straight into Trade Firewall audits.
            </p>
          </div>

          {error && (
            <div className="mt-4 rounded border border-rose-300 bg-rose-50 p-3 text-xs text-rose-800">
              {error}
            </div>
          )}

          {watchData && (
            <div className="mt-5 space-y-5">
              <CitedMemo
                text={watchData.groundedBrief?.text}
                model={watchData.groundedBrief?.model}
                mode={watchData.groundedBrief?.mode}
                provenance={watchData.provenance}
                title="PROVENANCE // LIVE CATALYST SYNTHESIS"
              />

              <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
                <div className="overflow-hidden rounded border border-[#CBD5E1] bg-white lg:col-span-6">
                  <div className="console-bar px-4 py-2 font-mono text-[10px] font-bold uppercase tracking-wider text-[#0B1221]">
                    TRENDING SOLANA POOLS // 1-CLICK FIREWALL AUDIT
                  </div>
                  <div className="divide-y divide-[#E2E8F0]">
                    {(watchData.trendingPools || []).map((pool) => (
                      <div
                        key={`${pool.mint}-${pool.name}`}
                        className="flex items-center justify-between gap-2 px-4 py-2.5 text-xs hover:bg-[#F8FAFC]"
                      >
                        <div className="min-w-0">
                          <div className="truncate font-bold text-[#0B1221]">{pool.name}</div>
                          <div className="font-mono text-[11px] text-[#475569] tabular-nums">
                            Liq ${pool.reserveUsd.toLocaleString()} · 24h Vol ${pool.volume24hUsd.toLocaleString()}
                          </div>
                        </div>
                        <div className="flex shrink-0 items-center gap-2.5">
                          <span
                            className={`font-mono font-bold tabular-nums ${
                              pool.change24hPct >= 0 ? 'text-emerald-600' : 'text-rose-600'
                            }`}
                          >
                            {pool.change24hPct >= 0 ? '+' : ''}
                            {pool.change24hPct}%
                          </span>
                          <button
                            type="button"
                            onClick={() => onInspectMintInFirewall?.(pool.mint)}
                            className="inline-flex items-center gap-1 rounded bg-[#0B1221] px-2.5 py-1 font-mono text-[11px] font-semibold text-white transition hover:bg-[#1E293B] cursor-pointer"
                          >
                            <Shield className="h-3 w-3 text-white/85" />
                            Audit
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="space-y-4 lg:col-span-6">
                  <div className="grid grid-cols-2 divide-x divide-[#CBD5E1] overflow-hidden rounded border border-[#CBD5E1] bg-white">
                    <div className="p-4">
                      <div className="mb-2.5 flex items-center gap-1 font-mono text-[10px] font-bold uppercase text-emerald-700">
                        <TrendingUp className="h-3.5 w-3.5" />
                        Top 24h Gainers
                      </div>
                      <div className="space-y-1.5 text-xs">
                        {(watchData.gainers || []).slice(0, 4).map((g) => (
                          <div key={g.id} className="flex items-center justify-between font-mono">
                            <span className="truncate font-semibold text-[#0B1221]">{String(g.symbol || '').toUpperCase()}</span>
                            <span className="font-bold text-emerald-600 tabular-nums">+{Number(g.usd_24h_change || 0).toFixed(1)}%</span>
                          </div>
                        ))}
                      </div>
                    </div>
                    <div className="p-4">
                      <div className="mb-2.5 flex items-center gap-1 font-mono text-[10px] font-bold uppercase text-rose-700">
                        <TrendingDown className="h-3.5 w-3.5" />
                        Top 24h Losers
                      </div>
                      <div className="space-y-1.5 text-xs">
                        {(watchData.losers || []).slice(0, 4).map((l) => (
                          <div key={l.id} className="flex items-center justify-between font-mono">
                            <span className="truncate font-semibold text-[#0B1221]">{String(l.symbol || '').toUpperCase()}</span>
                            <span className="font-bold text-rose-600 tabular-nums">{Number(l.usd_24h_change || 0).toFixed(1)}%</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>

                  <div className="overflow-hidden rounded border border-[#CBD5E1] bg-white">
                    <div className="console-bar px-4 py-2 font-mono text-[10px] font-bold uppercase tracking-wider text-[#2563EB]">
                      COINGECKO AI COIN INSIGHTS FEED
                    </div>
                    <div className="divide-y divide-[#E2E8F0] px-4 py-2 text-xs">
                      {(watchData.insights || []).slice(0, 4).map((ins, idx) => (
                        <div key={idx} className="py-2">
                          <div className="line-clamp-2 font-medium text-[#0B1221]">{ins.title}</div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </section>

      {/* Installable MCP Server + Live Session Audit Log */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="panel-card overflow-hidden rounded-lg">
          <div className="console-bar flex items-center justify-between gap-2 px-5 py-2.5">
            <div className="flex items-center gap-2">
              <Terminal className="h-3.5 w-3.5 text-[#2563EB]" />
              <h3 className="font-mono text-[11px] font-bold uppercase tracking-wider text-[#0B1221]">
                INSTALLABLE NCHEDO MCP SERVER
              </h3>
            </div>
            <button
              type="button"
              onClick={copyMcp}
              className="inline-flex items-center gap-1.5 rounded bg-[#0B1221] px-3 py-1 font-mono text-[11px] font-semibold text-white transition hover:bg-[#1E293B] cursor-pointer"
            >
              {copiedMcp ? <CheckCircle2 className="h-3 w-3 text-[#34D399]" /> : <Copy className="h-3 w-3 text-white/85" />}
              {copiedMcp ? 'Copied JSON' : 'Copy MCP JSON'}
            </button>
          </div>

          <div className="p-5">
            <p className="text-xs leading-relaxed text-[#475569]">
              Attach Nchedo directly to <strong className="text-[#0B1221]">Claude Code, Cursor, Antigravity, or Solana Agent Kit</strong> via{' '}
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
                  className="rounded border border-[#CBD5E1] bg-[#F4F7FB] px-2 py-0.5 font-semibold text-[#0B1221]"
                >
                  {tool}
                </span>
              ))}
            </div>

            <pre className="mt-3.5 overflow-x-auto rounded border border-[#CBD5E1] bg-[#F4F7FB] p-4 font-mono text-[11px] leading-relaxed text-[#0B1221]">
              {MCP_CONFIG_SNIPPET}
            </pre>
          </div>
        </div>

        <div className="panel-card overflow-hidden rounded-lg">
          <div className="console-bar flex items-center justify-between px-5 py-2.5">
            <div className="flex items-center gap-2">
              <History className="h-3.5 w-3.5 text-[#2563EB]" />
              <h3 className="font-mono text-[11px] font-bold uppercase tracking-wider text-[#0B1221]">
                SESSION AUDIT TRAIL ({auditRuns.length})
              </h3>
            </div>
            <span className="font-mono text-[10px] font-bold text-[#64748B]">PERSISTENT LEDGER</span>
          </div>

          <div className="p-5">
            {auditRuns.length === 0 ? (
              <p className="py-8 text-center text-xs text-[#64748B]">
                Run a Trade Firewall check or Squads Treasury audit to populate the verifiable execution ledger.
              </p>
            ) : (
              <div className="max-h-80 space-y-2 overflow-y-auto pr-1">
                {auditRuns.map((run) => (
                  <div
                    key={run.runId}
                    className="rounded border border-[#CBD5E1] bg-[#F4F7FB] px-3.5 py-2.5 text-xs"
                  >
                    <div className="flex items-center justify-between gap-2 font-mono">
                      <span className="font-bold text-[#0B1221]">{run.pair}</span>
                      <span
                        className={`rounded border px-2 py-0.5 text-[10px] font-bold ${
                          run.decision === 'APPROVED_AUTONOMOUS' || run.decision === 'COMPLIANT'
                            ? 'border-emerald-300 bg-emerald-50 text-emerald-800'
                            : run.decision === 'HUMAN_APPROVAL_REQUIRED' || run.decision === 'WATCH'
                              ? 'border-amber-300 bg-amber-50 text-amber-800'
                              : 'border-rose-300 bg-rose-50 text-rose-700'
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
                              className="inline-flex items-center gap-1 font-semibold text-[#475569] hover:text-[#0B1221] hover:underline"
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
    </div>
  );
}
