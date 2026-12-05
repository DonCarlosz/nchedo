import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  Landmark,
  Radio,
  RefreshCw,
  ShieldAlert,
} from 'lucide-react';
import { api } from '../lib/api.js';
import { CitedMemo } from './CitedMemo.jsx';

function statusBadge(status) {
  if (status === 'COMPLIANT') {
    return 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300';
  }
  if (status === 'WATCH') {
    return 'border-amber-500/40 bg-amber-500/15 text-amber-300';
  }
  return 'border-rose-500/45 bg-rose-500/15 text-rose-300';
}

export function TreasuryView({
  treasuryPresets = [],
  policy,
  byok,
  onRunCompleted,
  initialWallet = '',
}) {
  const [walletAddress, setWalletAddress] = useState(
    initialWallet || treasuryPresets[0]?.address || '9WzDXwBbmkg8ZTbNMqUxvQRAyrZzDsGYdLVL9zYtAWWM'
  );
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState(null);
  const [copied, setCopied] = useState(false);
  const [showAllBreaches, setShowAllBreaches] = useState(false);

  const runAudit = async (addrOverride) => {
    const target = (addrOverride ?? walletAddress).trim();
    if (!target) return;
    setLoading(true);
    setError('');
    setCopied(false);
    try {
      const data = await api.runTreasury({
        walletAddress: target,
        policy,
        byok,
      });
      setResult(data);
      onRunCompleted?.();
    } catch (err) {
      setError(err.message || 'Treasury audit failed.');
    } finally {
      setLoading(false);
    }
  };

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
    <div className="space-y-5">
      <div className="panel-card rounded-2xl p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="font-display text-sm font-semibold uppercase tracking-wide text-slate-100">
              Autonomous Squads v4 DAO Treasury Guardian
            </h3>
            <p className="text-xs text-slate-400">
              Audits real Solana wallet balances &amp; PnL via CoinGecko, filters unpriced spam tokens, checks runway &amp; concentration breaches, and drafts liquidity-capped Squads v4 rebalance proposals.
            </p>
          </div>
        </div>

        {/* Preset Wallets */}
        <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-3">
          {treasuryPresets.map((p) => (
            <button
              key={p.id}
              type="button"
              disabled={loading}
              onClick={() => {
                setWalletAddress(p.address);
                runAudit(p.address);
              }}
              className="rounded-xl border border-slate-800 bg-[#080E1B] p-3 text-left transition hover:border-emerald-500/45 hover:bg-[#0D1629]"
            >
              <div className="font-display text-xs font-semibold text-slate-100">{p.label}</div>
              <div className="mt-0.5 font-mono text-[10px] text-sky-400 truncate">{p.address}</div>
              <div className="mt-1 text-[11px] text-slate-400 line-clamp-2">{p.note}</div>
            </button>
          ))}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            runAudit();
          }}
          className="mt-4 flex flex-col gap-2 sm:flex-row"
        >
          <input
            type="text"
            value={walletAddress}
            onChange={(e) => setWalletAddress(e.target.value)}
            placeholder="Enter any Solana DAO Treasury / Squads Vault address..."
            className="flex-1 rounded-xl border border-slate-700/80 bg-[#080E1B] px-3.5 py-2.5 font-mono text-xs text-slate-100 placeholder:text-slate-500 focus:border-emerald-400 focus:outline-none"
          />
          <button
            type="submit"
            disabled={loading || !walletAddress.trim()}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-500 px-5 py-2.5 text-sm font-semibold text-slate-950 transition hover:bg-emerald-400 disabled:opacity-50"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
            {loading ? 'Auditing Treasury...' : 'Audit Squads Treasury'}
          </button>
        </form>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-4 text-sm text-rose-200">
          {error}
        </div>
      )}

      {result && (
        <div className="space-y-4">
          {/* Summary KPI Row */}
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <div className="panel-card rounded-xl p-4">
              <div className="font-mono text-[10px] uppercase text-slate-400">Verified Treasury Value</div>
              <div className="mt-1 font-display text-xl font-bold text-white">
                ${Number(result.summary.totalVerifiedValueUsd || 0).toLocaleString()}
              </div>
              <div className="mt-1 font-mono text-[11px] text-slate-400">
                {result.summary.holdingsCount} verified · {result.summary.unpricedSpamIgnored} spam filtered
              </div>
            </div>

            <div className="panel-card rounded-xl p-4">
              <div className="flex items-center justify-between font-mono text-[10px] uppercase text-slate-400">
                <span>Stablecoin Runway</span>
                <span>Min {targetRunway}%</span>
              </div>
              <div
                className={`mt-1 font-display text-xl font-bold ${
                  runwayPct < targetRunway ? 'text-rose-400' : 'text-emerald-400'
                }`}
              >
                {runwayPct}%
              </div>
              <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
                <div
                  className={`h-full rounded-full ${runwayPct < targetRunway ? 'bg-rose-500' : 'bg-emerald-400'}`}
                  style={{ width: `${Math.min(100, Math.max(2, runwayPct))}%` }}
                />
              </div>
            </div>

            <div className="panel-card rounded-xl p-4">
              <div className="font-mono text-[10px] uppercase text-slate-400">Policy Status</div>
              <div className="mt-1.5">
                <span className={`inline-flex rounded-md border px-2.5 py-1 font-mono text-xs font-bold ${statusBadge(result.status)}`}>
                  {result.status}
                </span>
              </div>
              <div className="mt-1.5 font-mono text-[11px] text-slate-400">
                {result.breaches.length} active breach(es)
              </div>
            </div>

            <div className="panel-card rounded-xl p-4">
              <div className="font-mono text-[10px] uppercase text-slate-400">Wallet PnL (CoinGecko)</div>
              <div className="mt-1 font-mono text-xs text-slate-200 space-y-1">
                <div>
                  Realized:{' '}
                  <span className="font-semibold text-sky-300">
                    {result.summary.totalRealizedPnlUsd != null
                      ? `$${Number(result.summary.totalRealizedPnlUsd).toLocaleString()}`
                      : 'N/A'}
                  </span>
                </div>
                <div>
                  Unrealized:{' '}
                  <span className="font-semibold text-emerald-300">
                    {result.summary.totalUnrealizedPnlUsd != null
                      ? `$${Number(result.summary.totalUnrealizedPnlUsd).toLocaleString()}`
                      : 'N/A'}
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Grounded Executive Briefing */}
          <CitedMemo
            text={result.groundedMemo?.text}
            model={result.groundedMemo?.model}
            mode={result.groundedMemo?.mode}
            provenance={result.provenance}
            title="DAO Signer Executive Briefing"
          />

          {/* Policy Breaches */}
          {result.breaches?.length > 0 && (
            <div className="panel-card rounded-xl p-4 sm:p-5">
              <div className="flex items-center justify-between gap-2 mb-3">
                <h4 className="font-display text-xs font-semibold uppercase tracking-wider text-rose-300 flex items-center gap-1.5">
                  <ShieldAlert className="h-4 w-4" />
                  Active Treasury Policy Breaches ({result.breaches.length})
                </h4>
                {result.breaches.length > 6 && (
                  <button
                    type="button"
                    onClick={() => setShowAllBreaches((v) => !v)}
                    className="font-mono text-[11px] text-sky-400 hover:underline"
                  >
                    {showAllBreaches ? 'Show Top 6' : `Show all ${result.breaches.length}`}
                  </button>
                )}
              </div>
              <div className="space-y-2">
                {(showAllBreaches ? result.breaches : result.breaches.slice(0, 6)).map((b, i) => (
                  <div
                    key={i}
                    className="flex items-start gap-2.5 rounded-lg border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-100"
                  >
                    <AlertTriangle className="h-4 w-4 shrink-0 text-rose-400 mt-0.5" />
                    <div>
                      <span className="font-mono font-semibold text-rose-300 mr-2">
                        [{b.severity} · {b.code}]
                      </span>
                      <span>{b.message}</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Exportable Squads v4 Multisig Proposal JSON */}
          {result.squadsProposal && (
            <div className="panel-card rounded-xl p-4 sm:p-5">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800/80 pb-3">
                <div className="flex items-center gap-2">
                  <Landmark className="h-4 w-4 text-emerald-400" />
                  <h4 className="font-display text-sm font-semibold text-white">
                    Drafted Squads v4 Multisig Rebalance Proposal (Liquidity-Capped &lt;=5% Pool)
                  </h4>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleCopyProposal}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs text-slate-200 transition hover:border-sky-400"
                  >
                    {copied ? <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
                    {copied ? 'Copied JSON' : 'Copy JSON'}
                  </button>
                  <button
                    type="button"
                    onClick={handleDownloadProposal}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-sky-500 px-3 py-1.5 text-xs font-semibold text-slate-950 transition hover:bg-sky-400"
                  >
                    <Download className="h-3.5 w-3.5" />
                    Export Squads JSON
                  </button>
                </div>
              </div>

              <pre className="mt-3 max-h-72 overflow-auto rounded-lg bg-slate-950 p-3.5 font-mono text-[11px] leading-relaxed text-emerald-200">
                {JSON.stringify(result.squadsProposal, null, 2)}
              </pre>
            </div>
          )}

          {/* Verified Holdings Table */}
          <div className="panel-card rounded-xl p-4 sm:p-5 overflow-hidden">
            <div className="flex items-center justify-between mb-3">
              <h4 className="font-display text-xs font-semibold uppercase tracking-wider text-slate-300">
                Verified Treasury Positions (Top {Math.min(12, result.holdings.length)})
              </h4>
              {result.siblingLinks?.efuaBroadcast && (
                <a
                  href={result.siblingLinks.efuaBroadcast}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 text-xs text-sky-400 hover:underline"
                >
                  <Radio className="h-3.5 w-3.5" />
                  Broadcast Treasury Brief in Efua
                  <ExternalLink className="h-3 w-3" />
                </a>
              )}
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-800 font-mono text-[10px] uppercase text-slate-400">
                    <th className="pb-2 pr-3">Asset</th>
                    <th className="pb-2 pr-3 text-right">Value USD</th>
                    <th className="pb-2 pr-3 text-right">Allocation</th>
                    <th className="pb-2 pr-3 text-right">24h</th>
                    <th className="pb-2 pr-3 text-right">Pool Depth</th>
                    <th className="pb-2 text-right">Exit % of Pool</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/60 font-mono">
                  {result.holdings.slice(0, 12).map((h) => (
                    <tr key={h.address} className="hover:bg-slate-900/40">
                      <td className="py-2.5 pr-3">
                        <div className="flex items-center gap-2">
                          <span className="font-semibold text-slate-100">{h.symbol}</span>
                          {h.isStablecoin && (
                            <span className="rounded bg-emerald-500/15 px-1.5 py-0.5 text-[9px] text-emerald-300">
                              STABLE
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="py-2.5 pr-3 text-right text-slate-200">
                        ${Number(h.valueUsd || 0).toLocaleString()}
                      </td>
                      <td className="py-2.5 pr-3 text-right text-slate-300">{h.allocationPct}%</td>
                      <td
                        className={`py-2.5 pr-3 text-right ${
                          h.change24hPct >= 0 ? 'text-emerald-400' : 'text-rose-400'
                        }`}
                      >
                        {h.change24hPct >= 0 ? '+' : ''}
                        {h.change24hPct}%
                      </td>
                      <td className="py-2.5 pr-3 text-right text-slate-400">
                        {h.poolReserveUsd > 0 ? `$${h.poolReserveUsd.toLocaleString()}` : 'Canonical'}
                      </td>
                      <td className="py-2.5 text-right text-slate-400">
                        {h.exitShareOfPoolPct != null ? `${h.exitShareOfPoolPct}%` : '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
