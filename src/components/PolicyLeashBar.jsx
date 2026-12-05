import React, { useRef, useState } from 'react';
import { Mic, MicOff, RotateCcw, Sliders, Sparkles } from 'lucide-react';

export function PolicyLeashBar({
  policy,
  defaultPolicy,
  policyExamples = [],
  onCompilePolicy,
  onResetPolicy,
  compiling,
}) {
  const [inputText, setInputText] = useState('');
  const [matchedClauses, setMatchedClauses] = useState([]);
  const [listening, setListening] = useState(false);
  const [voiceError, setVoiceError] = useState('');
  const recognitionRef = useRef(null);

  const handleCompile = async (textOverride) => {
    const query = (textOverride ?? inputText).trim();
    if (!query) return;
    setVoiceError('');
    const result = await onCompilePolicy(query);
    if (result?.matchedClauses) {
      setMatchedClauses(result.matchedClauses);
    }
  };

  const toggleVoice = () => {
    setVoiceError('');
    if (listening && recognitionRef.current) {
      recognitionRef.current.stop();
      setListening(false);
      return;
    }

    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) {
      setVoiceError('Browser speech recognition is unavailable here. Type or click an example rule below.');
      return;
    }

    const rec = new SpeechRecognition();
    rec.lang = 'en-US';
    rec.interimResults = false;
    rec.maxAlternatives = 1;
    recognitionRef.current = rec;

    rec.onstart = () => setListening(true);
    rec.onend = () => setListening(false);
    rec.onerror = (e) => {
      setListening(false);
      setVoiceError(`Voice capture stopped (${e.error}). You can edit or type rules directly.`);
    };
    rec.onresult = async (event) => {
      const transcript = event.results?.[0]?.[0]?.transcript || '';
      if (transcript) {
        setInputText(transcript);
        await handleCompile(transcript);
      }
    };
    rec.start();
  };

  const handleReset = () => {
    setInputText('');
    setMatchedClauses([]);
    setVoiceError('');
    onResetPolicy();
  };

  const badges = [
    { label: 'MAX SPREAD', value: `${policy.maxQuoteDivergencePct}%`, tone: 'text-sky-300 border-sky-500/30 bg-sky-500/10' },
    { label: 'MIN LIQ', value: `$${Number(policy.minLiquidityUsd).toLocaleString()}`, tone: 'text-emerald-300 border-emerald-500/30 bg-emerald-500/10' },
    { label: 'TOP-10 NON-LP', value: `<=${policy.maxTop10ExclLpPct}%`, tone: 'text-slate-200 border-slate-700 bg-slate-900/90' },
    { label: 'HUMAN LEASH', value: `>$${Number(policy.humanApprovalAboveUsd).toLocaleString()}`, tone: 'text-amber-300 border-amber-500/30 bg-amber-500/10' },
    { label: 'STABLE RUNWAY', value: `>=${policy.minStablecoinRunwayPct}%`, tone: 'text-emerald-300 border-emerald-500/30 bg-emerald-500/10' },
    { label: 'SINGLE CAP', value: `<=${policy.maxSingleVolatileTokenPct}%`, tone: 'text-slate-200 border-slate-700 bg-slate-900/90' },
    {
      label: 'RWA ISSUER',
      value: policy.allowVerifiedRwaAuthorities ? 'EXEMPT' : 'BLOCKED',
      tone: policy.allowVerifiedRwaAuthorities
        ? 'text-teal-300 border-teal-500/30 bg-teal-500/10'
        : 'text-rose-300 border-rose-500/30 bg-rose-500/10',
    },
  ];

  const isModified = JSON.stringify(policy) !== JSON.stringify(defaultPolicy);

  return (
    <section className="panel-card rounded-2xl p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Sliders className="h-4 w-4 text-emerald-400" />
          <h2 className="font-display text-sm font-semibold tracking-wide text-slate-100 uppercase">
            Deterministic Policy Leash (Text or Voice)
          </h2>
          <span className="rounded bg-slate-800 px-2 py-0.5 font-mono text-[10px] text-slate-400">
            ZERO-LLM COMPILER
          </span>
        </div>
        {isModified && (
          <button
            type="button"
            onClick={handleReset}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1 text-xs text-slate-300 transition hover:border-slate-500 hover:text-white"
          >
            <RotateCcw className="h-3 w-3" />
            Reset Defaults
          </button>
        )}
      </div>

      <div className="mt-3 flex flex-col gap-2 sm:flex-row">
        <div className="relative flex-1">
          <input
            type="text"
            value={inputText}
            onChange={(e) => setInputText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') handleCompile();
            }}
            placeholder='Speak or type rules: "Block quotes over 1.5%, require $50k liquidity, ask human approval above $200, keep 40% in stablecoins"'
            className="w-full rounded-xl border border-slate-700/80 bg-[#080E1B] px-3.5 py-2.5 pr-11 text-sm text-slate-100 placeholder:text-slate-500 focus:border-emerald-400/70 focus:outline-none"
          />
          <button
            type="button"
            onClick={toggleVoice}
            title={listening ? 'Stop voice dictation' : 'Dictate policy via microphone'}
            className={`absolute right-2 top-1/2 -translate-y-1/2 rounded-lg p-1.5 transition ${
              listening
                ? 'bg-rose-500/20 text-rose-400 animate-pulse'
                : 'text-slate-400 hover:bg-slate-800 hover:text-emerald-300'
            }`}
          >
            {listening ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
          </button>
        </div>

        <button
          type="button"
          disabled={compiling || !inputText.trim()}
          onClick={() => handleCompile()}
          className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-500 px-4 py-2.5 text-sm font-semibold text-slate-950 transition hover:bg-emerald-400 disabled:cursor-not-allowed disabled:opacity-50"
        >
          <Sparkles className="h-4 w-4" />
          {compiling ? 'Compiling...' : 'Compile Leash'}
        </button>
      </div>

      {policyExamples.length > 0 && (
        <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
          <span className="text-[11px] text-slate-500 mr-1">Quick rules:</span>
          {policyExamples.map((ex, i) => (
            <button
              key={i}
              type="button"
              onClick={() => {
                setInputText(ex);
                handleCompile(ex);
              }}
              className="rounded-md border border-slate-800 bg-slate-900/70 px-2 py-1 text-[11px] text-slate-400 transition hover:border-emerald-500/40 hover:text-slate-200 text-left truncate max-w-[260px]"
              title={ex}
            >
              Preset {i + 1}: {ex.slice(0, 44)}...
            </button>
          ))}
        </div>
      )}

      {voiceError && <p className="mt-2 text-xs text-amber-300">{voiceError}</p>}

      {matchedClauses.length > 0 && (
        <div className="mt-2.5 flex flex-wrap items-center gap-1.5 text-[11px] text-emerald-300">
          <span className="font-mono uppercase text-emerald-400">Updated:</span>
          {matchedClauses.map((clause) => (
            <span key={clause} className="rounded bg-emerald-500/15 px-2 py-0.5 font-mono">
              {clause}
            </span>
          ))}
        </div>
      )}

      <div className="mt-3.5 flex flex-wrap gap-2">
        {badges.map((b) => (
          <div
            key={b.label}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 font-mono text-[11px] ${b.tone}`}
          >
            <span className="opacity-70">{b.label}</span>
            <span className="font-semibold">{b.value}</span>
          </div>
        ))}
      </div>
    </section>
  );
}
