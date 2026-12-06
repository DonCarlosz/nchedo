import React, { useEffect, useState } from 'react';
import { KeyRound, Landmark, Lock, Menu, Radar, Shield, Wallet, X } from 'lucide-react';
import { api } from './lib/api.js';
import { useLivePolling } from './lib/useLivePolling.js';
import { parseNchedoRoute, syncNchedoUrl } from './lib/router.js';
import {
  connectSolanaWallet,
  disconnectSolanaWallet,
  eagerReconnectSolanaWallet,
  subscribeSolanaWalletEvents,
} from './lib/wallet.js';
import { AttributionFooter, CoinGeckoBadge } from './components/CoinGeckoAttribution.jsx';
import { PolicyLeashBar } from './components/PolicyLeashBar.jsx';
import { FirewallView } from './components/FirewallView.jsx';
import { TreasuryView } from './components/TreasuryView.jsx';
import { WatchAndMcpView } from './components/WatchAndMcpView.jsx';
import { ByokModal } from './components/ByokModal.jsx';

const FALLBACK_POLICY = {
  maxQuoteDivergencePct: 2.0,
  minLiquidityUsd: 25000,
  maxTop10ExclLpPct: 50,
  maxDevHoldPct: 15,
  humanApprovalAboveUsd: 250,
  minStablecoinRunwayPct: 35,
  maxSingleVolatileTokenPct: 40,
  allowVerifiedRwaAuthorities: true,
};

function policyStorageKey(address) {
  return `nchedo_policy_${address}`;
}

function loadSavedWalletPolicy(address, defaultPol) {
  if (!address || typeof window === 'undefined') return defaultPol;
  try {
    const raw = window.localStorage.getItem(policyStorageKey(address));
    if (!raw) return defaultPol;
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === 'object') {
      return { ...defaultPol, ...parsed };
    }
  } catch {
    // ignore storage errors
  }
  return defaultPol;
}

function saveWalletPolicy(address, nextPolicy) {
  if (!address || typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(policyStorageKey(address), JSON.stringify(nextPolicy));
  } catch {
    // ignore storage errors
  }
}

function auditStorageKey(address) {
  return address ? `nchedo_audit_runs_${address}` : 'nchedo_audit_runs_guest';
}

function loadSavedAuditRuns(address) {
  if (typeof window === 'undefined') return [];
  try {
    const raw = JSON.parse(window.localStorage.getItem(auditStorageKey(address)) || '[]');
    return Array.isArray(raw) ? raw : [];
  } catch {
    return [];
  }
}

function saveAuditRuns(address, runs) {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(auditStorageKey(address), JSON.stringify((runs || []).slice(0, 30)));
  } catch {
    // ignore quota errors
  }
}

function mergeAuditRuns(serverRuns, localRuns) {
  const byId = new Map();
  for (const r of localRuns || []) {
    if (r?.runId) byId.set(r.runId, r);
  }
  for (const r of serverRuns || []) {
    if (!r?.runId) continue;
    const prev = byId.get(r.runId);
    if (prev?.onchainReceipt && !r.onchainReceipt) {
      byId.set(r.runId, { ...r, onchainReceipt: prev.onchainReceipt });
    } else {
      byId.set(r.runId, r);
    }
  }
  return [...byId.values()]
    .sort((a, b) => Date.parse(b.timestamp || 0) - Date.parse(a.timestamp || 0))
    .slice(0, 30);
}

export default function App() {
  const initialRoute = parseNchedoRoute(window.location.pathname, window.location.search);

  const [activeTab, setActiveTab] = useState(initialRoute.tab);
  const [config, setConfig] = useState(null);
  const [policy, setPolicy] = useState(FALLBACK_POLICY);
  const [compilingPolicy, setCompilingPolicy] = useState(false);
  const [auditRuns, setAuditRuns] = useState(() => loadSavedAuditRuns(''));

  const [wallet, setWallet] = useState(null);
  const [walletNotice, setWalletNotice] = useState('');

  const [byok, setByok] = useState(null);
  const [byokOpen, setByokOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [firewallRouteParams, setFirewallRouteParams] = useState({
    inputMint: initialRoute.inputMint,
    outputMint: initialRoute.outputMint,
    amount: initialRoute.amount,
    sim: initialRoute.sim,
  });
  const [treasuryRouteWallet, setTreasuryRouteWallet] = useState(initialRoute.wallet);
  const [incomingFrom, setIncomingFrom] = useState(initialRoute.from);

  const defaultPolicy = config?.defaultPolicy || FALLBACK_POLICY;

  // Normalize legacy deep links (/?mint=... or /?wallet=...) to canonical paths without dropping params
  useEffect(() => {
    if (initialRoute.needsNormalize) {
      syncNchedoUrl(initialRoute, { replace: true });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Support browser Back/Forward & hard refresh seamlessly
  useEffect(() => {
    const handlePopState = () => {
      const next = parseNchedoRoute(window.location.pathname, window.location.search);
      setActiveTab(next.tab);
      if (next.tab === 'firewall') {
        setFirewallRouteParams({
          inputMint: next.inputMint,
          outputMint: next.outputMint,
          amount: next.amount,
          sim: next.sim,
        });
      } else if (next.tab === 'treasury') {
        setTreasuryRouteWallet(next.wallet);
      }
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  // Silently reconnect trusted wallet on full page refresh
  useEffect(() => {
    let active = true;
    eagerReconnectSolanaWallet().then((reconnected) => {
      if (active && reconnected) setWallet(reconnected);
    });
    return () => {
      active = false;
    };
  }, []);

  // Subscribe to wallet account changes and disconnect events
  useEffect(() => {
    if (!wallet?.provider) return undefined;
    return subscribeSolanaWalletEvents(wallet.provider, {
      onAccountChanged: (nextAddress) => {
        setWallet((prev) => (prev ? { ...prev, address: nextAddress } : prev));
      },
      onDisconnect: () => {
        setWallet(null);
        setByok(null);
      },
    });
  }, [wallet?.provider]);

  // Hydrate wallet-scoped custom policy & saved audit runs on connect, or revert to read-only default on disconnect
  useEffect(() => {
    if (wallet?.address) {
      setPolicy(loadSavedWalletPolicy(wallet.address, defaultPolicy));
      setAuditRuns((prev) => mergeAuditRuns(prev, loadSavedAuditRuns(wallet.address)));
    } else {
      setPolicy(defaultPolicy);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wallet?.address, config?.defaultPolicy]);

  const refreshAuditLog = async () => {
    try {
      const data = await api.getAuditLog();
      const serverRuns = data.runs || [];
      setAuditRuns((prev) => {
        const merged = mergeAuditRuns(serverRuns, prev);
        saveAuditRuns(wallet?.address || '', merged);
        return merged;
      });
    } catch {
      // non-fatal
    }
  };

  useEffect(() => {
    api
      .getConfig()
      .then((cfg) => {
        setConfig(cfg);
      })
      .catch(() => {});

    refreshAuditLog();
  }, []);

  useLivePolling(refreshAuditLog, { intervalMs: 30_000, enabled: true });

  const navigateToTab = (nextTab) => {
    setMobileMenuOpen(false);
    setActiveTab(nextTab);
    syncNchedoUrl({
      tab: nextTab,
      wallet: treasuryRouteWallet,
      inputMint: firewallRouteParams.inputMint,
      outputMint: firewallRouteParams.outputMint,
      amount: firewallRouteParams.amount,
      sim: firewallRouteParams.sim,
    });
  };

  const handleLogoHome = (e) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
    e.preventDefault();
    const resetParams = { inputMint: '', outputMint: '', amount: '', sim: '' };
    setMobileMenuOpen(false);
    setActiveTab('firewall');
    setIncomingFrom('');
    setFirewallRouteParams(resetParams);
    syncNchedoUrl({ tab: 'firewall', ...resetParams });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleApplyPolicyDirect = (nextPolicy) => {
    if (!wallet?.address) return;
    setPolicy(nextPolicy);
    saveWalletPolicy(wallet.address, nextPolicy);
  };

  const handleCompilePolicy = async (text) => {
    if (!wallet?.address) {
      throw new Error('Connect your Solana wallet to compile and apply Policy Leash rules.');
    }
    setCompilingPolicy(true);
    try {
      const compiled = await api.parsePolicy(text, policy, wallet.address);
      if (compiled?.policy && compiled?.matchedClauses?.length > 0) {
        setPolicy(compiled.policy);
        saveWalletPolicy(wallet.address, compiled.policy);
      }
      return compiled;
    } finally {
      setCompilingPolicy(false);
    }
  };

  const handleResetPolicy = () => {
    if (!wallet?.address) return;
    setPolicy(defaultPolicy);
    saveWalletPolicy(wallet.address, defaultPolicy);
  };

  const handleConnectWallet = async () => {
    setWalletNotice('');
    try {
      const connected = await connectSolanaWallet();
      setWallet(connected);
      return connected;
    } catch (err) {
      setWalletNotice(err.message);
      return null;
    }
  };

  const handleDisconnectWallet = async () => {
    await disconnectSolanaWallet(wallet?.provider);
    setWallet(null);
    setByok(null);
  };

  const handleInspectMintFromWatch = (mint) => {
    const nextParams = { inputMint: '', outputMint: mint, amount: '1', sim: '' };
    setFirewallRouteParams(nextParams);
    setIncomingFrom('catalyst-watch');
    setActiveTab('firewall');
    syncNchedoUrl({ tab: 'firewall', ...nextParams });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleFirewallParamsSync = (params) => {
    setFirewallRouteParams(params);
    syncNchedoUrl({ tab: 'firewall', ...params }, { replace: true });
  };

  const handleTreasuryWalletSync = (nextWallet) => {
    setTreasuryRouteWallet(nextWallet);
    syncNchedoUrl({ tab: 'treasury', wallet: nextWallet }, { replace: true });
  };

  const tabs = [
    { id: 'firewall', label: 'Trade Firewall', fullLabel: 'Trade Firewall Agent', icon: Shield },
    { id: 'treasury', label: 'DAO Treasury', fullLabel: 'Squads DAO Treasury', icon: Landmark },
    { id: 'watch', label: 'Watch & MCP', fullLabel: 'Catalyst Watch & MCP', icon: Radar },
  ];

  const handleOpenByok = () => {
    setMobileMenuOpen(false);
    if (!wallet?.address) {
      setWalletNotice('Connect your Solana wallet to configure a session BYOK AI model.');
      return;
    }
    setByokOpen(true);
  };

  return (
    <div className="min-h-screen flex flex-col overflow-x-clip bg-[#F8FAFC] text-[#0F172A]">
      {/* Compact Ocean Blue Light Header */}
      <header className="sticky top-0 z-30 border-b border-[#E2E8F0] bg-white/95 backdrop-blur-md">
        <div className="mx-auto flex h-14 w-full max-w-[1440px] items-center justify-between gap-2 px-3.5 sm:h-16 sm:px-6 lg:px-10">
          <a
            href="/firewall"
            onClick={handleLogoHome}
            className="group flex shrink-0 items-center gap-2.5 rounded-xl focus:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]"
            title="Return to Nchedo Trade Firewall"
          >
            <img
              src="/nchedo-icon.svg"
              alt="Nchedo"
              className="h-8 w-8 rounded-lg shadow-2xs transition-transform group-hover:scale-[1.03] sm:h-9 sm:w-9"
            />
            <span className="font-display text-lg font-bold tracking-tight text-[#0F172A]">Nchedo</span>
          </a>

          <nav className="hidden items-center rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] p-1 lg:flex">
            {tabs.map((tab) => {
              const Icon = tab.icon;
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => navigateToTab(tab.id)}
                  className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-xs font-semibold transition cursor-pointer ${
                    active
                      ? 'bg-[#2563EB] text-white shadow-xs'
                      : 'text-[#475569] hover:bg-white hover:text-[#0F172A]'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  {tab.label}
                </button>
              );
            })}
          </nav>

          <div className="flex shrink-0 items-center gap-2">
            <div className="hidden xl:block">
              <CoinGeckoBadge compact />
            </div>

            <button
              type="button"
              onClick={handleOpenByok}
              title={wallet?.address ? 'Configure optional session AI provider' : 'Connect wallet to unlock BYOK AI settings'}
              className={`hidden items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition lg:inline-flex cursor-pointer ${
                !wallet?.address
                  ? 'border-[#E2E8F0] bg-[#F8FAFC] text-[#64748B] hover:border-[#CBD5E1]'
                  : byok?.apiKey
                    ? 'border-[#2563EB] bg-[#EFF6FF] text-[#1D4ED8]'
                    : 'border-[#CBD5E1] bg-white text-[#334155] hover:border-[#2563EB]'
              }`}
            >
              {wallet?.address ? (
                <KeyRound className="h-3.5 w-3.5 text-[#0EA5E9]" />
              ) : (
                <Lock className="h-3.5 w-3.5 text-[#94A3B8]" />
              )}
              {byok?.apiKey ? `BYOK: ${byok.provider}` : 'BYOK'}
            </button>

            {wallet ? (
              <button
                type="button"
                onClick={handleDisconnectWallet}
                className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 font-mono text-xs font-semibold text-emerald-800 hover:bg-emerald-100 sm:px-3 cursor-pointer"
                title="Click to disconnect Devnet wallet"
              >
                <Wallet className="h-3.5 w-3.5 text-emerald-600" />
                <span>
                  {wallet.address.slice(0, 4)}...{wallet.address.slice(-4)}
                </span>
              </button>
            ) : (
              <button
                type="button"
                onClick={handleConnectWallet}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#CBD5E1] bg-white px-3 py-1.5 text-xs font-semibold text-[#0F172A] transition hover:border-[#2563EB] hover:bg-[#EFF6FF] sm:px-3.5 cursor-pointer"
              >
                <Wallet className="h-3.5 w-3.5 text-[#2563EB]" />
                <span className="sm:hidden">Connect</span>
                <span className="hidden sm:inline">Connect Wallet</span>
              </button>
            )}

            <button
              type="button"
              aria-label="Toggle navigation menu"
              aria-expanded={mobileMenuOpen}
              onClick={() => setMobileMenuOpen((v) => !v)}
              className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-[#CBD5E1] bg-white text-[#0F172A] transition hover:border-[#2563EB] lg:hidden cursor-pointer"
            >
              {mobileMenuOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
            </button>
          </div>
        </div>

        {/* Clean Collapsible Mobile Navigation Drawer */}
        {mobileMenuOpen && (
          <div className="border-t border-[#E2E8F0] bg-white px-3.5 py-3 shadow-sm lg:hidden">
            <nav className="grid grid-cols-1 gap-1.5">
              {tabs.map((tab) => {
                const Icon = tab.icon;
                const active = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => navigateToTab(tab.id)}
                    className={`flex w-full items-center gap-2.5 rounded-xl px-3.5 py-2.5 text-left text-xs font-semibold transition cursor-pointer ${
                      active
                        ? 'bg-[#2563EB] text-white'
                        : 'bg-[#F8FAFC] text-[#334155] hover:bg-[#EFF6FF]'
                    }`}
                  >
                    <Icon className="h-4 w-4" />
                    {tab.fullLabel}
                  </button>
                );
              })}
            </nav>

            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[#E2E8F0] pt-3">
              <button
                type="button"
                onClick={handleOpenByok}
                className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition cursor-pointer ${
                  !wallet?.address
                    ? 'border-[#E2E8F0] bg-[#F8FAFC] text-[#64748B]'
                    : byok?.apiKey
                      ? 'border-[#2563EB] bg-[#EFF6FF] text-[#1D4ED8]'
                      : 'border-[#CBD5E1] bg-white text-[#334155]'
                }`}
              >
                {wallet?.address ? (
                  <KeyRound className="h-3.5 w-3.5 text-[#0EA5E9]" />
                ) : (
                  <Lock className="h-3.5 w-3.5 text-[#94A3B8]" />
                )}
                {byok?.apiKey ? `BYOK: ${byok.provider}` : 'AI Model (BYOK)'}
              </button>
              <CoinGeckoBadge compact />
            </div>
          </div>
        )}
      </header>

      <main className="mx-auto w-full max-w-[1440px] flex-1 space-y-5 px-3.5 pt-4 sm:space-y-6 sm:px-6 sm:pt-6 lg:px-10">
        {walletNotice && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs font-medium text-amber-800">
            <span>{walletNotice}</span>
            <button
              type="button"
              onClick={() => setWalletNotice('')}
              className="font-bold text-amber-900 hover:underline cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        )}

        <PolicyLeashBar
          policy={policy}
          defaultPolicy={defaultPolicy}
          wallet={wallet}
          onConnectWallet={handleConnectWallet}
          onApplyPolicyDirect={handleApplyPolicyDirect}
          onCompilePolicy={handleCompilePolicy}
          onResetPolicy={handleResetPolicy}
          compiling={compilingPolicy}
        />

        {activeTab === 'firewall' && (
          <FirewallView
            presets={config?.presets?.swaps || []}
            policy={policy}
            byok={byok}
            wallet={wallet}
            onConnectWallet={handleConnectWallet}
            onRunCompleted={refreshAuditLog}
            initialParams={firewallRouteParams}
            onParamsChange={handleFirewallParamsSync}
            incomingFrom={incomingFrom}
          />
        )}

        {activeTab === 'treasury' && (
          <TreasuryView
            treasuryPresets={config?.presets?.treasuries || []}
            policy={policy}
            byok={byok}
            wallet={wallet}
            onConnectWallet={handleConnectWallet}
            onRunCompleted={refreshAuditLog}
            initialWallet={treasuryRouteWallet}
            onWalletSynced={handleTreasuryWalletSync}
          />
        )}

        {activeTab === 'watch' && (
          <WatchAndMcpView
            byok={byok}
            auditRuns={auditRuns}
            onRefreshAuditLog={refreshAuditLog}
            onInspectMintInFirewall={handleInspectMintFromWatch}
          />
        )}
      </main>

      <AttributionFooter disclaimer={config?.computedDisclaimer} />

      <ByokModal open={byokOpen} onClose={() => setByokOpen(false)} byok={byok} onSave={setByok} />
    </div>
  );
}
