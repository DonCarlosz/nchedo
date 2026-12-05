import React from 'react';
import { ExternalLink, ShieldCheck } from 'lucide-react';

export function CoinGeckoBadge({ compact = false }) {
  return (
    <a
      href="https://www.coingecko.com/en/api"
      target="_blank"
      rel="noreferrer"
      className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 text-xs font-medium text-emerald-300 transition hover:border-emerald-400/60 hover:bg-emerald-500/20"
    >
      <span className="h-2 w-2 rounded-full bg-emerald-400 shadow-[0_0_8px_#34d399]" />
      <span>{compact ? 'CoinGecko API' : 'Data by CoinGecko API'}</span>
      <ExternalLink className="h-3 w-3 opacity-80" />
    </a>
  );
}

export function AttributionFooter({ disclaimer }) {
  return (
    <footer className="mt-10 border-t border-slate-800/80 pt-6 pb-10 text-xs text-slate-400">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-3">
          <CoinGeckoBadge />
          <a
            href="https://www.geckoterminal.com"
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 text-slate-400 transition hover:text-slate-200"
          >
            <span>On-chain data by CoinGecko API / GeckoTerminal</span>
            <ExternalLink className="h-3 w-3" />
          </a>
        </div>
        <div className="flex items-center gap-2 text-slate-400">
          <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" />
          <span>Nchedo (Igbo: Safeguard) · Powered by open-source Qelvo verification engine</span>
        </div>
      </div>
      <p className="mt-3 max-w-4xl leading-relaxed text-slate-500">
        {disclaimer ||
          'Safety verdicts, risk scores, survival grades, and policy decisions are computed by Nchedo from live CoinGecko API market data and are not official CoinGecko fields or financial advice.'}
      </p>
    </footer>
  );
}
