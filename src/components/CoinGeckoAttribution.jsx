import React from 'react';
import { ExternalLink, ShieldCheck } from 'lucide-react';

export function CoinGeckoBadge({ compact = false }) {
  return (
    <a
      href="https://www.coingecko.com/en/api"
      target="_blank"
      rel="noreferrer"
      className="inline-flex items-center gap-1.5 rounded-full border border-[#0EA5E9]/30 bg-[#EFF6FF] px-3 py-1 text-xs font-semibold text-[#1D4ED8] transition hover:border-[#2563EB] hover:bg-[#DBEAFE]"
    >
      <span className="h-2 w-2 rounded-full bg-[#0EA5E9]" />
      <span>{compact ? 'CoinGecko API' : 'Data by CoinGecko API'}</span>
      <ExternalLink className="h-3 w-3 opacity-80" />
    </a>
  );
}

export function AttributionFooter({ disclaimer }) {
  return (
    <footer className="mt-10 border-t border-[#E2E8F0] bg-white py-6 text-xs text-[#475569]">
      <div className="mx-auto w-full max-w-[1440px] px-4 sm:px-6 lg:px-10">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap items-center gap-3">
            <CoinGeckoBadge />
            <a
              href="https://www.geckoterminal.com"
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 text-[#475569] transition hover:text-[#0F172A]"
            >
              <span>On-chain data by CoinGecko API / GeckoTerminal</span>
              <ExternalLink className="h-3 w-3" />
            </a>
          </div>
          <div className="flex items-center gap-2 text-[#475569]">
            <ShieldCheck className="h-3.5 w-3.5 text-[#2563EB]" />
            <span>Nchedo (Igbo: Safeguard) · Powered by open-source Qelvo verification engine</span>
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
