import React, { useMemo, useState } from 'react';
import { CheckCircle2, ChevronDown, ChevronUp, Cpu, ExternalLink, FileSearch, Sparkles } from 'lucide-react';

export function CitedMemo({ text, model, mode, provenance, title = 'Grounded Agent Verdict' }) {
  const citations = provenance?.citations || [];
  const citationMap = useMemo(() => {
    const map = new Map();
    for (const c of citations) {
      map.set(c.callId, c);
    }
    return map;
  }, [citations]);

  const [selectedId, setSelectedId] = useState(null);
  const [showAllTrace, setShowAllTrace] = useState(false);

  const tokens = useMemo(() => {
    const raw = String(text || '');
    const regex = /(\[(?:(?:CG|JUP)-\d+(?:\s*,\s*(?:CG|JUP)-\d+)*)\])/g;
    const parts = raw.split(regex);
    return parts.map((part, idx) => {
      if (part.startsWith('[') && part.endsWith(']') && /(?:CG|JUP)-\d+/.test(part)) {
        const ids = part
          .slice(1, -1)
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean);
        return { type: 'citations', ids, key: idx };
      }
      return { type: 'text', value: part, key: idx };
    });
  }, [text]);

  const activeCitation = selectedId ? citationMap.get(selectedId) || null : null;

  return (
    <div className="panel-card overflow-hidden rounded-lg">
      <div className="console-bar flex flex-wrap items-center justify-between gap-2 px-5 py-2.5">
        <div className="flex items-center gap-2">
          <Sparkles className="h-3.5 w-3.5 text-[#2563EB]" />
          <h3 className="font-mono text-[11px] font-bold tracking-wider text-[#0B1221] uppercase">
            {title}
          </h3>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono">
          <span className="inline-flex items-center gap-1 rounded border border-[#CBD5E1] bg-white px-2 py-0.5 text-[#334155]">
            <Cpu className="h-3 w-3 text-[#2563EB]" />
            {model || 'gemini-3.5-flash'}
          </span>
          <span
            className={`rounded px-2 py-0.5 font-bold ${
              mode === 'llm_grounded'
                ? 'border border-emerald-300 bg-emerald-50 text-emerald-800'
                : 'border border-amber-300 bg-amber-50 text-amber-800'
            }`}
          >
            {mode === 'llm_grounded' ? 'LIVE GROUNDED' : 'DETERMINISTIC FALLBACK'}
          </span>
          <button
            type="button"
            onClick={() => setShowAllTrace((v) => !v)}
            className="inline-flex items-center gap-1 rounded border border-[#0B1221] bg-[#0B1221] px-2.5 py-0.5 font-semibold text-white transition hover:bg-[#1E293B] cursor-pointer"
          >
            <FileSearch className="h-3 w-3 text-white/85" />
            <span>{citations.length} API citations</span>
            {showAllTrace ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
          </button>
        </div>
      </div>

      <div className="p-5">
      <p className="text-sm leading-7 text-[#1E293B]">
        {tokens.map((tok) => {
          if (tok.type === 'text') {
            return <React.Fragment key={tok.key}>{tok.value}</React.Fragment>;
          }
          return (
            <span key={tok.key} className="inline-flex flex-wrap items-center gap-1 align-baseline mx-0.5">
              {tok.ids.map((id) => {
                const isSelected = selectedId === id;
                const isJup = id.startsWith('JUP');
                const exists = citationMap.has(id);
                return (
                  <button
                    key={`${tok.key}-${id}`}
                    type="button"
                    onClick={() => setSelectedId(isSelected ? null : id)}
                    title={exists ? `Inspect live ${id} API call` : id}
                    className={`inline-flex items-center rounded px-1.5 py-0.5 font-mono text-[11px] font-semibold transition cursor-pointer ${
                      isSelected
                        ? 'bg-[#2563EB] text-white ring-2 ring-[#2563EB]/30'
                        : isJup
                          ? 'border border-indigo-200 bg-indigo-50 text-indigo-700 hover:bg-indigo-100'
                          : 'border border-[#0EA5E9]/40 bg-[#EFF6FF] text-[#0369A1] hover:bg-[#DBEAFE]'
                    }`}
                  >
                    [{id}]
                  </button>
                );
              })}
            </span>
          );
        })}
      </p>

      <div className="mt-2 text-xs text-[#64748B]">
        Click any <span className="font-mono font-semibold text-[#0369A1]">[CG-x]</span> or{' '}
        <span className="font-mono font-semibold text-indigo-700">[JUP-x]</span> pill above to inspect the exact live API endpoint, latency, and CoinGecko docs reference.
      </div>

      {activeCitation && (
        <div className="mt-3.5 rounded border border-[#0EA5E9]/40 bg-[#F0F9FF] p-4 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 font-mono">
              <span className="rounded bg-[#2563EB] px-2 py-0.5 font-semibold text-white">
                {activeCitation.callId}
              </span>
              <span className="uppercase text-[#475569]">{activeCitation.provider}</span>
              <span className="text-[#0F172A] font-semibold break-all">{activeCitation.endpoint}</span>
            </div>
            <button
              type="button"
              onClick={() => setSelectedId(null)}
              className="text-[#475569] font-semibold hover:text-[#0F172A] cursor-pointer"
            >
              Close
            </button>
          </div>

          <div className="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-4 font-mono text-[11px]">
            <div className="rounded border border-[#E2E8F0] bg-white px-3 py-2">
              <div className="text-[#64748B]">STATUS</div>
              <div className="text-emerald-600 font-bold">{activeCitation.status} OK</div>
            </div>
            <div className="rounded border border-[#E2E8F0] bg-white px-3 py-2">
              <div className="text-[#64748B]">LATENCY</div>
              <div className="text-[#0F172A] font-semibold">{activeCitation.latencyMs} ms</div>
            </div>
            <div className="rounded border border-[#E2E8F0] bg-white px-3 py-2">
              <div className="text-[#64748B]">CACHE</div>
              <div className="text-[#0F172A] font-semibold">{activeCitation.cacheHit ? 'TTL HIT' : 'LIVE FETCH'}</div>
            </div>
            <div className="rounded border border-[#E2E8F0] bg-white px-3 py-2">
              <div className="text-[#64748B]">DOCS</div>
              {activeCitation.docsUrl ? (
                <a
                  href={activeCitation.docsUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 font-semibold text-[#2563EB] hover:underline"
                >
                  Reference <ExternalLink className="h-3 w-3" />
                </a>
              ) : (
                <span className="text-[#475569]">Live Oracle</span>
              )}
            </div>
          </div>

          {activeCitation.params && Object.keys(activeCitation.params).length > 0 && (
            <div className="mt-2.5 rounded border border-[#E2E8F0] bg-white px-3 py-2 font-mono text-[11px] text-[#475569] break-all">
              params: {JSON.stringify(activeCitation.params)}
            </div>
          )}
        </div>
      )}

      {showAllTrace && citations.length > 0 && (
        <div className="mt-3.5 grid grid-cols-1 gap-2 border-t border-[#E2E8F0] pt-3.5 md:grid-cols-2">
          {citations.map((c) => (
            <button
              key={c.callId}
              type="button"
              onClick={() => setSelectedId(c.callId)}
              className="flex w-full items-center justify-between gap-2 rounded border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-left text-xs transition hover:border-[#2563EB] cursor-pointer"
            >
              <div className="flex min-w-0 items-center gap-2 font-mono">
                <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
                <span className="font-semibold text-[#2563EB]">{c.callId}</span>
                <span className="truncate text-[#0F172A]">{c.endpoint}</span>
              </div>
              <div className="flex shrink-0 items-center gap-2 font-mono text-[11px] text-[#475569]">
                <span>{c.latencyMs}ms</span>
                <span className={c.cacheHit ? 'text-amber-600 font-semibold' : 'text-emerald-600 font-semibold'}>
                  {c.cacheHit ? 'HIT' : 'LIVE'}
                </span>
              </div>
            </button>
          ))}
        </div>
      )}
      </div>
    </div>
  );
}
