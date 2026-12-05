import React, { useEffect, useState } from 'react';
import { KeyRound, Landmark, Radar, Shield, Wallet } from 'lucide-react';
import { api } from './lib/api.js';
import { connectSolanaWallet, disconnectSolanaWallet } from './lib/wallet.js';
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

export default function App() {
  const [activeTab, setActiveTab] = useState('firewall');
  const [config, setConfig] = useState(null);
  const [policy, setPolicy] = useState(FALLBACK_POLICY);
  const [compilingPolicy, setCompilingPolicy] = useState(false);
  const [auditRuns, setAuditRuns] = useState([]);

  const [wallet, setWallet] = useState(null);
  const [walletNotice, setWalletNotice] = useState('');

  const [byok, setByok] = useState(null);
  const [byokOpen, setByokOpen] = useState(false);

  // Incoming deep-link query params (?mint=...&from=talvo|efua or ?wallet=...)
  const [incomingMint, setIncomingMint] = useState('');
  const [incomingWallet, setIncomingWallet] = useState('');
  const [incomingFrom, setIncomingFrom] = useState('');

  const refreshAuditLog = async () => {
    try {
      const data = await api.getAuditLog();
      setAuditRuns(data.runs || []);
    } catch {
      // non-fatal
    }
  };

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const mintParam = params.get('mint') || '';
    const walletParam = params.get('wallet') || '';
    const fromParam = params.get('from') || '';

    if (mintParam) {
      setIncomingMint(mintParam);
      setIncomingFrom(fromParam);
      setActiveTab('firewall');
    } else if (walletParam) {
      setIncomingWallet(walletParam);
      setIncomingFrom(fromParam);
      setActiveTab('treasury');
    }

    api
      .getConfig()
      .then((cfg) => {
        setConfig(cfg);
        if (cfg.defaultPolicy) setPolicy(cfg.defaultPolicy);
      })
      .catch(() => {});

    refreshAuditLog();
  }, []);

  const handleCompilePolicy = async (text) => {
    setCompilingPolicy(true);
    try {
      const compiled = await api.parsePolicy(text, policy);
      if (compiled?.policy) setPolicy(compiled.policy);
      return compiled;
    } finally {
      setCompilingPolicy(false);
    }
  };

  const handleResetPolicy = () => {
    setPolicy(config?.defaultPolicy || FALLBACK_POLICY);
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
    await disconnectSolanaWallet();
    setWallet(null);
  };

  const handleInspectMintFromWatch = (mint) => {
    setIncomingMint(mint);
    setIncomingFrom('catalyst-watch');
    setActiveTab('firewall');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const tabs = [
    { id: 'firewall', label: 'Trade Firewall Agent', icon: Shield },
    { id: 'treasury', label: 'Squads DAO Treasury', icon: Landmark },
    { id: 'watch', label: 'Catalyst Watch & MCP', icon: Radar },
  ];

  return (
    <div className="min-h-screen grid-bg text-slate-100">
      {/* Top Mission-Control Bar */}
      <header className="sticky top-0 z-30 border-b border-slate-800/80 bg-[#070B14]/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3.5 sm:px-6">
          <div className="flex items-center gap-3">
            <img src="/nchedo-icon.svg" alt="Nchedo Shield" className="h-9 w-9 rounded-xl shadow-lg shadow-emerald-500/15" />
            <div>
              <div className="flex items-center gap-2">
                <h1 className="font-display text-lg font-bold tracking-tight text-white">Nchedo</h1>
                <span className="rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 font-mono text-[10px] font-semibold text-emerald-300">
                  IGBO: SAFEGUARD
                </span>
              </div>
              <p className="text-[11px] text-slate-400">
                Policy-Leashed Solana AI Trade Firewall &amp; Autonomous Squads Treasury Guardian
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <CoinGeckoBadge compact />

            <button
              type="button"
              onClick={() => setByokOpen(true)}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition ${
                byok?.apiKey
                  ? 'border-sky-400/50 bg-sky-500/15 text-sky-200'
                  : 'border-slate-700 bg-slate-900/90 text-slate-300 hover:border-slate-500'
              }`}
            >
              <KeyRound className="h-3.5 w-3.5 text-sky-400" />
              {byok?.apiKey ? `BYOK: ${byok.provider}` : 'AI Model (BYOK)'}
            </button>

            {wallet ? (
              <button
                type="button"
                onClick={handleDisconnectWallet}
                className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-3 py-1.5 font-mono text-xs text-emerald-200 hover:bg-emerald-500/20"
                title="Click to disconnect Devnet wallet"
              >
                <Wallet className="h-3.5 w-3.5 text-emerald-400" />
                {wallet.address.slice(0, 4)}...{wallet.address.slice(-4)} (Devnet)
              </button>
            ) : (
              <button
                type="button"
                onClick={handleConnectWallet}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900/90 px-3 py-1.5 text-xs font-medium text-slate-200 transition hover:border-emerald-400"
              >
                <Wallet className="h-3.5 w-3.5 text-emerald-400" />
                Connect Devnet Wallet
              </button>
            )}
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 pt-6 sm:px-6 space-y-5">
        {walletNotice && (
          <div className="rounded-xl border border-amber-500/35 bg-amber-500/10 px-4 py-2.5 text-xs text-amber-200">
            {walletNotice}
          </div>
        )}

        {/* Persistent Natural-Language & Voice Policy Leash */}
        <PolicyLeashBar
          policy={policy}
          defaultPolicy={config?.defaultPolicy || FALLBACK_POLICY}
          policyExamples={config?.presets?.policyExamples || []}
          onCompilePolicy={handleCompilePolicy}
          onResetPolicy={handleResetPolicy}
          compiling={compilingPolicy}
        />

        {/* Workspace Navigation Tabs */}
        <nav className="flex flex-wrap items-center gap-2 border-b border-slate-800/80 pb-3">
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-semibold transition ${
                  active
                    ? 'bg-emerald-500 text-slate-950 shadow-lg shadow-emerald-500/20'
                    : 'border border-slate-800 bg-slate-900/70 text-slate-300 hover:border-slate-700 hover:text-white'
                }`}
              >
                <Icon className="h-4 w-4" />
                {tab.label}
              </button>
            );
          })}
        </nav>

        {/* Active View */}
        {activeTab === 'firewall' && (
          <FirewallView
            presets={config?.presets?.swaps || []}
            policy={policy}
            byok={byok}
            wallet={wallet}
            onConnectWallet={handleConnectWallet}
            onRunCompleted={refreshAuditLog}
            initialMint={incomingMint}
            incomingFrom={incomingFrom}
          />
        )}

        {activeTab === 'treasury' && (
          <TreasuryView
            treasuryPresets={config?.presets?.treasuries || []}
            policy={policy}
            byok={byok}
            onRunCompleted={refreshAuditLog}
            initialWallet={incomingWallet}
          />
        )}

        {activeTab === 'watch' && (
          <WatchAndMcpView
            byok={byok}
            auditRuns={auditRuns}
            onInspectMintInFirewall={handleInspectMintFromWatch}
          />
        )}

        <AttributionFooter disclaimer={config?.computedDisclaimer} />
      </main>

      <ByokModal open={byokOpen} onClose={() => setByokOpen(false)} byok={byok} onSave={setByok} />
    </div>
  );
}
