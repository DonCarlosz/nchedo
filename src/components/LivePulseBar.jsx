import React from 'react';
import { Pause, Play, RefreshCw } from 'lucide-react';

function formatAgo(secondsAgo) {
  if (secondsAgo === null || secondsAgo === undefined) return 'Standby';
  if (secondsAgo < 2) return 'Synced just now';
  if (secondsAgo < 60) return `Synced ${secondsAgo}s ago`;
  return `Synced ${Math.floor(secondsAgo / 60)}m ${secondsAgo % 60}s ago`;
}

export function LivePulseBar({
  label = 'Live Telemetry Stream',
  intervalSec = 30,
  isSyncing = false,
  paused = false,
  secondsAgo = null,
  onTogglePause,
  onRefreshNow,
}) {
  return (
    <div className="inline-flex flex-wrap items-center gap-2 rounded-full border border-[#CBD5E1] bg-white px-3 py-1 text-[11px] text-[#475569] shadow-2xs">
      <span className="inline-flex items-center gap-1.5 font-semibold text-[#0F172A]">
        <span className="relative flex h-2 w-2">
          {!paused && (
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[#2563EB] opacity-60" />
          )}
          <span
            className={`relative inline-flex h-2 w-2 rounded-full ${
              paused ? 'bg-amber-400' : 'bg-[#2563EB]'
            }`}
          />
        </span>
        <span>{paused ? 'Live Stream Paused' : label}</span>
      </span>
      <span className="text-[#CBD5E1]">|</span>
      <span className="font-mono text-[10px] text-[#475569] tabular-nums">
        {isSyncing ? 'Syncing live truth...' : `${formatAgo(secondsAgo)} · ${intervalSec}s`}
      </span>
      <div className="flex items-center gap-1 pl-0.5">
        <button
          type="button"
          onClick={onRefreshNow}
          disabled={isSyncing}
          title="Sync fresh CoinGecko and Jupiter telemetry now"
          className="inline-flex h-5 w-5 items-center justify-center rounded-full border border-[#CBD5E1] bg-[#F8FAFC] text-[#2563EB] transition hover:border-[#2563EB] disabled:opacity-50 cursor-pointer"
        >
          <RefreshCw className={`h-2.5 w-2.5 ${isSyncing ? 'animate-spin' : ''}`} />
        </button>
        <button
          type="button"
          onClick={onTogglePause}
          title={paused ? 'Resume live background updates' : 'Pause live background updates'}
          className="inline-flex h-5 w-5 items-center justify-center rounded-full border border-[#CBD5E1] bg-[#F8FAFC] text-[#475569] transition hover:border-[#2563EB] hover:text-[#0F172A] cursor-pointer"
        >
          {paused ? <Play className="h-2.5 w-2.5" /> : <Pause className="h-2.5 w-2.5" />}
        </button>
      </div>
    </div>
  );
}
