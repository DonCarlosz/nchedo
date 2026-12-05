import React, { useEffect, useState } from 'react';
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

export function WatchAndMcpView({ byok, auditRuns = [], onInspectMintInFirewall }) {
  const [watchData, setWatchData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [copiedMcp, setCopiedMcp] = useState(false);

  const loadWatch = async () => {
    setLoading(true);
    setError('');
    try {
      const data = await api.runWatch(byok);
      setWatchData(data);
    } catch (err) {
      setError(err.message || 'Failed to load live catalyst watch.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadWatch();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const copyMcp = async () => {
    await navigator.clipboard.writeText(MCP_CONFIG_SNIPPET);
    setCopiedMcp(true);
    setTimeout(() => setCopiedMcp(false), 2000);
  };

  return (
    <div className="space-y-5">
      {/* Autonomous Catalyst Watch */}
      <div className="panel-card rounded-2xl p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Radar className="h-4 w-4 text-sky-400" />
            <div>
              <h3 className="font-display text-sm font-semibold uppercase tracking-wide text-slate-100">
                Autonomous &ldquo;Why Did It Move?&rdquo; Solana Catalyst Watch
              </h3>
              <p className="text-xs text-slate-400">
                Combines CoinGecko 24h Top Gainers/Losers, Solana Trending Pools, and CoinGecko AI Coin Insights.
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={loading}
            onClick={loadWatch}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900 px-3.5 py-2 text-xs font-semibold text-slate-200 transition hover:border-sky-400 disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            {loading ? 'Scanning...' : 'Refresh Live Watch'}
          </button>
        </div>

        {error && (
          <div className="mt-3 rounded-lg border border-rose-500/40 bg-rose-500/10 p-3 text-xs text-rose-200">
            {error}
          </div>
        )}

        {watchData && (
          <div className="mt-4 space-y-4">
            <CitedMemo
              text={watchData.groundedBrief?.text}
              model={watchData.groundedBrief?.model}
              mode={watchData.groundedBrief?.mode}
              provenance={watchData.provenance}
              title="Live Catalyst Synthesis"
            />

            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              {/* Trending Solana Pools with 1-click Firewall Inspect */}
              <div className="rounded-xl border border-slate-800/80 bg-slate-950/60 p-4">
                <h4 className="font-display text-xs font-semibold uppercase tracking-wider text-slate-300 mb-3">
                  Trending Solana Pools (Click to Audit in Firewall)
                </h4>
                <div className="space-y-2">
                  {(watchData.trendingPools || []).map((pool) => (
                    <div
                      key={`${pool.mint}-${pool.name}`}
                      className="flex items-center justify-between gap-2 rounded-lg border border-slate-800 bg-[#0A1020] px-3 py-2.5 text-xs"
                    >
                      <div className="min-w-0">
                        <div className="font-semibold text-slate-100 truncate">{pool.name}</div>
                        <div className="font-mono text-[11px] text-slate-400">
                          Liq ${pool.reserveUsd.toLocaleString()} · 24h Vol ${pool.volume24hUsd.toLocaleString()}
                        </div>
                      </div>
                      <div className="flex shrink-0 items-center gap-2">
                        <span
                          className={`font-mono font-semibold ${
                            pool.change24hPct >= 0 ? 'text-emerald-400' : 'text-rose-400'
                          }`}
                        >
                          {pool.change24hPct >= 0 ? '+' : ''}
                          {pool.change24hPct}%
                        </span>
                        <button
                          type="button"
                          onClick={() => onInspectMintInFirewall?.(pool.mint)}
                          className="inline-flex items-center gap-1 rounded-md border border-emerald-500/35 bg-emerald-500/15 px-2.5 py-1 font-mono text-[11px] font-semibold text-emerald-300 hover:bg-emerald-500/25"
                        >
                          <Shield className="h-3 w-3" />
                          Audit
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Movers + Live CoinGecko AI Insights */}
              <div className="space-y-3">
                <div className="grid grid-cols-2 gap-2">
                  <div className="rounded-xl border border-slate-800/80 bg-slate-950/60 p-3">
                    <div className="flex items-center gap-1 font-mono text-[10px] uppercase text-emerald-400 mb-2">
                      <TrendingUp className="h-3.5 w-3.5" />
                      Top 24h Gainers
                    </div>
                    <div className="space-y-1.5 text-xs">
                      {(watchData.gainers || []).slice(0, 3).map((g) => (
                        <div key={g.id} className="flex items-center justify-between font-mono">
                          <span className="truncate text-slate-200">{String(g.symbol || '').toUpperCase()}</span>
                          <span className="text-emerald-400">+{Number(g.usd_24h_change || 0).toFixed(1)}%</span>
                        </div>
                      ))}
                    </div>
                  </div>
                  <div className="rounded-xl border border-slate-800/80 bg-slate-950/60 p-3">
                    <div className="flex items-center gap-1 font-mono text-[10px] uppercase text-rose-400 mb-2">
                      <TrendingDown className="h-3.5 w-3.5" />
                      Top 24h Losers
                    </div>
                    <div className="space-y-1.5 text-xs">
                      {(watchData.losers || []).slice(0, 3).map((l) => (
                        <div key={l.id} className="flex items-center justify-between font-mono">
                          <span className="truncate text-slate-200">{String(l.symbol || '').toUpperCase()}</span>
                          <span className="text-rose-400">{Number(l.usd_24h_change || 0).toFixed(1)}%</span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="rounded-xl border border-slate-800/80 bg-slate-950/60 p-3.5">
                  <div className="font-mono text-[10px] uppercase text-sky-400 mb-2">
                    CoinGecko AI Coin Insights Feed
                  </div>
                  <div className="space-y-2 text-xs">
                    {(watchData.insights || []).slice(0, 3).map((ins, idx) => (
                      <div key={idx} className="border-b border-slate-800/60 pb-2 last:border-0 last:pb-0">
                        <div className="font-medium text-slate-200 line-clamp-2">{ins.title}</div>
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
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        {/* Installable MCP Server */}
        <div className="panel-card rounded-2xl p-4 sm:p-5">
          <div className="flex items-center justify-between gap-2 border-b border-slate-800/80 pb-3">
            <div className="flex items-center gap-2">
              <Terminal className="h-4 w-4 text-emerald-400" />
              <h3 className="font-display text-sm font-semibold uppercase tracking-wide text-slate-100">
                Installable Nchedo MCP Server
              </h3>
            </div>
            <button
              type="button"
              onClick={copyMcp}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1 text-xs text-slate-200 hover:border-emerald-400"
            >
              {copiedMcp ? <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
              {copiedMcp ? 'Copied Config' : 'Copy MCP JSON'}
            </button>
          </div>

          <p className="mt-3 text-xs leading-relaxed text-slate-400">
            Attach Nchedo directly to <strong className="text-slate-200">Claude Code, Cursor, Antigravity, or Solana Agent Kit</strong> via{' '}
            <code className="font-mono text-sky-300">mcp-server/index.js</code> so any autonomous agent calls our CoinGecko + Jupiter guardrail before signing.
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
                className="rounded-md border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 text-emerald-300"
              >
                {tool}
              </span>
            ))}
          </div>

          <pre className="mt-3 overflow-x-auto rounded-xl bg-slate-950 p-3.5 font-mono text-[11px] leading-relaxed text-sky-200">
            {MCP_CONFIG_SNIPPET}
          </pre>
        </div>

        {/* Live Audit Log */}
        <div className="panel-card rounded-2xl p-4 sm:p-5">
          <div className="flex items-center justify-between border-b border-slate-800/80 pb-3">
            <div className="flex items-center gap-2">
              <History className="h-4 w-4 text-sky-400" />
              <h3 className="font-display text-sm font-semibold uppercase tracking-wide text-slate-100">
                Session Audit Trail ({auditRuns.length})
              </h3>
            </div>
            <span className="font-mono text-[10px] text-slate-500">LIVE IN-MEMORY LEDGER</span>
          </div>

          {auditRuns.length === 0 ? (
            <p className="mt-6 text-center text-xs text-slate-500">
              Run a Trade Firewall check or Squads Treasury audit to populate the verifiable execution ledger.
            </p>
          ) : (
            <div className="mt-3 space-y-2 max-h-72 overflow-y-auto pr-1">
              {auditRuns.map((run) => (
                <div
                  key={run.runId}
                  className="rounded-lg border border-slate-800 bg-slate-950/70 px-3 py-2.5 text-xs"
                >
                  <div className="flex items-center justify-between gap-2 font-mono">
                    <span className="text-slate-300 font-semibold">{run.pair}</span>
                    <span
                      className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${
                        run.decision === 'APPROVED_AUTONOMOUS' || run.decision === 'COMPLIANT'
                          ? 'bg-emerald-500/15 text-emerald-300'
                          : run.decision === 'HUMAN_APPROVAL_REQUIRED' || run.decision === 'WATCH'
                            ? 'bg-amber-500/15 text-amber-300'
                            : 'bg-rose-500/15 text-rose-300'
                      }`}
                    >
                      {run.decision}
                    </span>
                  </div>
                  <div className="mt-1 flex flex-wrap items-center justify-between gap-2 font-mono text-[10px] text-slate-500">
                    <span>
                      {run.runId} · {run.callsCount} live API calls
                    </span>
                    {run.onchainReceipt?.explorerUrl ? (
                      <a
                        href={run.onchainReceipt.explorerUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 text-sky-400 hover:underline"
                      >
                        Devnet Solscan Receipt <ExternalLink className="h-2.5 w-2.5" />
                      </a>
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
