import React, { useMemo, useState } from 'react';
import { CheckCircle2, ChevronDown, ChevronUp, Cpu, ExternalLink, FileSearch, Sparkles } from 'lucide-react';

/**
 * Renders an AI-grounded memo and converts every [CG-1], [CG-2], [JUP-1]
 * (or combined [CG-1, CG-2]) tag into interactive clickable citation pills.
 */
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
    // Split on bracketed citation blocks like [CG-1], [JUP-1], [CG-1, CG-2]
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
    <div className="panel-card rounded-xl p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800/80 pb-3">
        <div className="flex items-center gap-2">
          <Sparkles className="h-4 w-4 text-sky-400" />
          <h3 className="font-display text-sm font-semibold tracking-wide text-slate-100 uppercase">
            {title}
          </h3>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono">
          <span className="inline-flex items-center gap-1 rounded-md border border-slate-700/70 bg-slate-900/90 px-2 py-0.5 text-slate-300">
            <Cpu className="h-3 w-3 text-sky-400" />
            {model || 'gemini-3.5-flash'}
          </span>
          <span
            className={`rounded-md px-2 py-0.5 ${
              mode === 'llm_grounded'
                ? 'border border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
                : 'border border-amber-500/30 bg-amber-500/10 text-amber-300'
            }`}
          >
            {mode === 'llm_grounded' ? 'LIVE GROUNDED' : 'DETERMINISTIC FALLBACK'}
          </span>
          <button
            type="button"
            onClick={() => setShowAllTrace((v) => !v)}
            className="inline-flex items-center gap-1 rounded-md border border-sky-500/30 bg-sky-500/10 px-2 py-0.5 text-sky-300 transition hover:bg-sky-500/20"
          >
            <FileSearch className="h-3 w-3" />
            <span>{citations.length} API citations</span>
            {showAllTrace ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
          </button>
        </div>
      </div>

      <p className="mt-3.5 text-sm leading-7 text-slate-200">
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
                        ? 'bg-sky-400 text-slate-950 ring-2 ring-sky-300/60'
                        : isJup
                          ? 'border border-violet-400/40 bg-violet-500/15 text-violet-300 hover:bg-violet-500/30'
                          : 'border border-sky-400/40 bg-sky-500/15 text-sky-300 hover:bg-sky-500/30'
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

      <div className="mt-2 text-[11px] text-slate-500">
        Click any <span className="font-mono text-sky-400">[CG-x]</span> or{' '}
        <span className="font-mono text-violet-400">[JUP-x]</span> pill above to inspect the exact live API endpoint, latency, and CoinGecko docs reference.
      </div>

      {activeCitation && (
        <div className="mt-3 rounded-lg border border-sky-500/35 bg-[#0A1326] p-3.5 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 font-mono">
              <span className="rounded bg-sky-500/20 px-2 py-0.5 font-semibold text-sky-300">
                {activeCitation.callId}
              </span>
              <span className="uppercase text-slate-400">{activeCitation.provider}</span>
              <span className="text-slate-200 break-all">{activeCitation.endpoint}</span>
            </div>
            <button
              type="button"
              onClick={() => setSelectedId(null)}
              className="text-slate-400 hover:text-slate-200"
            >
              Close
            </button>
          </div>

          <div className="mt-2.5 grid grid-cols-2 gap-2 sm:grid-cols-4 font-mono text-[11px]">
            <div className="rounded bg-slate-900/90 px-2.5 py-1.5">
              <div className="text-slate-500">STATUS</div>
              <div className="text-emerald-400 font-semibold">{activeCitation.status} OK</div>
            </div>
            <div className="rounded bg-slate-900/90 px-2.5 py-1.5">
              <div className="text-slate-500">LATENCY</div>
              <div className="text-slate-200">{activeCitation.latencyMs} ms</div>
            </div>
            <div className="rounded bg-slate-900/90 px-2.5 py-1.5">
              <div className="text-slate-500">CACHE</div>
              <div className="text-slate-200">{activeCitation.cacheHit ? 'TTL HIT' : 'LIVE FETCH'}</div>
            </div>
            <div className="rounded bg-slate-900/90 px-2.5 py-1.5">
              <div className="text-slate-500">DOCS</div>
              {activeCitation.docsUrl ? (
                <a
                  href={activeCitation.docsUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 text-sky-400 hover:underline"
                >
                  Reference <ExternalLink className="h-3 w-3" />
                </a>
              ) : (
                <span className="text-slate-400">Live Oracle</span>
              )}
            </div>
          </div>

          {activeCitation.params && Object.keys(activeCitation.params).length > 0 && (
            <div className="mt-2 rounded bg-slate-950/70 px-2.5 py-1.5 font-mono text-[11px] text-slate-400 break-all">
              params: {JSON.stringify(activeCitation.params)}
            </div>
          )}
        </div>
      )}

      {showAllTrace && citations.length > 0 && (
        <div className="mt-3 space-y-1.5 border-t border-slate-800/80 pt-3">
          {citations.map((c) => (
            <button
              key={c.callId}
              type="button"
              onClick={() => setSelectedId(c.callId)}
              className="flex w-full items-center justify-between gap-2 rounded-lg border border-slate-800/90 bg-slate-950/60 px-3 py-2 text-left text-xs transition hover:border-sky-500/40"
            >
              <div className="flex min-w-0 items-center gap-2 font-mono">
                <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
                <span className="font-semibold text-sky-300">{c.callId}</span>
                <span className="truncate text-slate-300">{c.endpoint}</span>
              </div>
              <div className="flex shrink-0 items-center gap-2 font-mono text-[11px] text-slate-400">
                <span>{c.latencyMs}ms</span>
                <span className={c.cacheHit ? 'text-amber-300' : 'text-emerald-400'}>
                  {c.cacheHit ? 'HIT' : 'LIVE'}
                </span>
              </div>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
