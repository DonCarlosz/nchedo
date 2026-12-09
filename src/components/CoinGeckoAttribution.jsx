import React from 'react';
import { ExternalLink, ShieldCheck } from 'lucide-react';

export function CoinGeckoBadge({ compact = false }) {
  return (
    <a
      href="https://www.coingecko.com/en/api"
      target="_blank"
      rel="noreferrer"
      className="inline-flex items-center gap-1.5 rounded border border-[#CBD5E1] bg-[#F4F7FB] px-2.5 py-1 font-mono text-[11px] font-semibold text-[#0B1221] transition hover:border-[#2563EB] hover:text-[#1D4ED8]"
    >
      <span className="h-1.5 w-1.5 rounded-full bg-[#2563EB]" />
      <span>{compact ? 'CoinGecko API' : 'Data by CoinGecko API'}</span>
      <ExternalLink className="h-3 w-3 opacity-70" />
    </a>
  );
}

export function AttributionFooter({ disclaimer }) {
  return (
    <footer className="mt-12 border-t border-[#CBD5E1] bg-white py-6 text-xs text-[#475569]">
      <div className="mx-auto w-full max-w-[1440px] px-4 sm:px-6 lg:px-10">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap items-center gap-3">
            <CoinGeckoBadge />
            <a
              href="https://www.geckoterminal.com"
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 font-mono text-[11px] text-[#475569] transition hover:text-[#0B1221]"
            >
              <span>On-chain data by CoinGecko API / GeckoTerminal</span>
              <ExternalLink className="h-3 w-3" />
            </a>
          </div>
          <div className="flex items-center gap-2 font-mono text-[11px] text-[#475569]">
            <ShieldCheck className="h-3.5 w-3.5 text-[#2563EB]" />
            <span>Nchedo (Igbo: Safeguard) · Qelvo Solana Suite</span>
          </div>
        </div>
        <p className="mt-3 max-w-5xl leading-relaxed text-[#64748B]">
          {disclaimer ||
            'Safety verdicts, risk scores, survival grades, and policy decisions are computed by Nchedo from live CoinGecko API market data and are not official CoinGecko fields or financial advice.'}
        </p>
      </div>
    </footer>
  );
}
