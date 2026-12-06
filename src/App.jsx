import React, { useEffect, useState } from 'react';
import { KeyRound, Landmark, Lock, Radar, Shield, Wallet } from 'lucide-react';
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

export default function App() {
  const initialRoute = parseNchedoRoute(window.location.pathname, window.location.search);

  const [activeTab, setActiveTab] = useState(initialRoute.tab);
  const [config, setConfig] = useState(null);
  const [policy, setPolicy] = useState(FALLBACK_POLICY);
  const [compilingPolicy, setCompilingPolicy] = useState(false);
  const [auditRuns, setAuditRuns] = useState([]);

  const [wallet, setWallet] = useState(null);
  const [walletNotice, setWalletNotice] = useState('');

  const [byok, setByok] = useState(null);
  const [byokOpen, setByokOpen] = useState(false);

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

  // Hydrate wallet-scoped custom policy on connect, or revert to read-only default on disconnect
  useEffect(() => {
    if (wallet?.address) {
      setPolicy(loadSavedWalletPolicy(wallet.address, defaultPolicy));
    } else {
      setPolicy(defaultPolicy);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wallet?.address, config?.defaultPolicy]);

  const refreshAuditLog = async () => {
    try {
      const data = await api.getAuditLog();
      setAuditRuns(data.runs || []);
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
    { id: 'firewall', label: 'Trade Firewall Agent', icon: Shield },
    { id: 'treasury', label: 'Squads DAO Treasury', icon: Landmark },
    { id: 'watch', label: 'Catalyst Watch & MCP', icon: Radar },
  ];

  return (
    <div className="min-h-screen flex flex-col bg-[#F8FAFC] text-[#0F172A]">
      {/* Ocean Blue Light Mission-Control Header */}
      <header className="sticky top-0 z-30 border-b border-[#E2E8F0] bg-white/95 backdrop-blur-md">
        <div className="mx-auto flex w-full max-w-[1440px] flex-wrap items-center justify-between gap-3 px-4 py-3.5 sm:px-6 lg:px-10">
          <div className="flex items-center gap-3">
            <img src="/nchedo-icon.svg" alt="Nchedo Shield" className="h-9 w-9 rounded-xl shadow-xs" />
            <div>
              <div className="flex items-center gap-2">
                <h1 className="font-display text-lg font-bold tracking-tight text-[#0F172A]">Nchedo</h1>
                <span className="rounded-full border border-[#BFDBFE] bg-[#EFF6FF] px-2.5 py-0.5 font-mono text-[10px] font-bold text-[#1D4ED8]">
                  IGBO: SAFEGUARD
                </span>
              </div>
              <p className="text-[11px] text-[#475569]">
                Policy-Leashed Solana AI Trade Firewall &amp; Autonomous Squads Treasury Guardian
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <CoinGeckoBadge compact />

            <button
              type="button"
              onClick={() => {
                if (!wallet?.address) {
                  setWalletNotice('Connect your Solana wallet to configure a session BYOK AI model.');
                  return;
                }
                setByokOpen(true);
              }}
              title={wallet?.address ? 'Configure optional session AI provider' : 'Connect wallet to unlock BYOK AI settings'}
              className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition cursor-pointer ${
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
              {byok?.apiKey ? `BYOK: ${byok.provider}` : 'AI Model (BYOK)'}
            </button>

            {wallet ? (
              <button
                type="button"
                onClick={handleDisconnectWallet}
                className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-1.5 font-mono text-xs font-semibold text-emerald-800 hover:bg-emerald-100 cursor-pointer"
                title="Click to disconnect Devnet wallet"
              >
                <Wallet className="h-3.5 w-3.5 text-emerald-600" />
                {wallet.address.slice(0, 4)}...{wallet.address.slice(-4)} (Devnet)
              </button>
            ) : (
              <button
                type="button"
                onClick={handleConnectWallet}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#CBD5E1] bg-white px-3.5 py-1.5 text-xs font-semibold text-[#0F172A] transition hover:border-[#2563EB] hover:bg-[#EFF6FF] cursor-pointer"
              >
                <Wallet className="h-3.5 w-3.5 text-[#2563EB]" />
                Connect Devnet Wallet
              </button>
            )}
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-[1440px] flex-1 space-y-6 px-4 pt-6 sm:px-6 lg:px-10">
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

        <nav className="flex flex-wrap items-center gap-2 border-b border-[#E2E8F0] pb-3">
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => navigateToTab(tab.id)}
                className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-semibold transition cursor-pointer ${
                  active
                    ? 'bg-[#2563EB] text-white shadow-xs'
                    : 'border border-[#E2E8F0] bg-white text-[#475569] hover:border-[#2563EB] hover:text-[#0F172A]'
                }`}
              >
                <Icon className="h-4 w-4" />
                {tab.label}
              </button>
            );
          })}
        </nav>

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
