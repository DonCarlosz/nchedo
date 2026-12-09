import React from 'react';

export function LivePulseBar() {
  return (
    <span className="inline-flex items-center gap-1.5 rounded border border-[#CBD5E1] bg-white px-2.5 py-1 font-mono text-[10px] font-bold uppercase tracking-wider text-[#0B1221]">
      <span className="relative flex h-2 w-2">
        <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[#3B82F6] opacity-65" />
        <span className="relative inline-flex h-2 w-2 rounded-full bg-[#2563EB]" />
      </span>
      Live
    </span>
  );
}
