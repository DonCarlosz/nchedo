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
    { label: 'MAX SPREAD', value: `${policy.maxQuoteDivergencePct}%`, tone: 'text-[#1D4ED8] border-[#BFDBFE] bg-[#EFF6FF]' },
    { label: 'MIN LIQ', value: `$${Number(policy.minLiquidityUsd).toLocaleString()}`, tone: 'text-emerald-700 border-emerald-200 bg-emerald-50' },
    { label: 'TOP-10 NON-LP', value: `<=${policy.maxTop10ExclLpPct}%`, tone: 'text-[#334155] border-[#E2E8F0] bg-[#F8FAFC]' },
    { label: 'HUMAN LEASH', value: `>$${Number(policy.humanApprovalAboveUsd).toLocaleString()}`, tone: 'text-amber-700 border-amber-200 bg-amber-50' },
    { label: 'STABLE RUNWAY', value: `>=${policy.minStablecoinRunwayPct}%`, tone: 'text-emerald-700 border-emerald-200 bg-emerald-50' },
    { label: 'SINGLE CAP', value: `<=${policy.maxSingleVolatileTokenPct}%`, tone: 'text-[#334155] border-[#E2E8F0] bg-[#F8FAFC]' },
    {
      label: 'RWA ISSUER',
      value: policy.allowVerifiedRwaAuthorities ? 'EXEMPT' : 'BLOCKED',
      tone: policy.allowVerifiedRwaAuthorities
        ? 'text-[#0369A1] border-sky-200 bg-sky-50'
        : 'text-rose-700 border-rose-200 bg-rose-50',
    },
  ];

  const isModified = JSON.stringify(policy) !== JSON.stringify(defaultPolicy);

  return (
    <section className="panel-card rounded-2xl p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Sliders className="h-4 w-4 text-[#2563EB]" />
          <h2 className="font-display text-sm font-bold tracking-wide text-[#0F172A] uppercase">
            Deterministic Policy Leash (Text or Voice)
          </h2>
          <span className="rounded-md bg-[#EFF6FF] px-2 py-0.5 font-mono text-[10px] font-semibold text-[#2563EB]">
            ZERO-LLM COMPILER
          </span>
        </div>
        {isModified && (
          <button
            type="button"
            onClick={handleReset}
            className="inline-flex items-center gap-1 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-1 text-xs font-semibold text-[#475569] transition hover:border-[#2563EB] hover:text-[#0F172A] cursor-pointer"
          >
            <RotateCcw className="h-3 w-3" />
            Reset Defaults
          </button>
        )}
      </div>

      <div className="mt-3 flex flex-col gap-2.5 sm:flex-row">
        <div className="relative flex-1">
          <input
            type="text"
            value={inputText}
            onChange={(e) => setInputText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') handleCompile();
            }}
            placeholder='Speak or type rules: "Block quotes over 1.5%, require $50k liquidity, ask human approval above $200, keep 40% in stablecoins"'
            className="w-full rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] px-4 py-2.5 pr-11 text-sm text-[#0F172A] placeholder:text-[#64748B] focus:border-[#2563EB] focus:bg-white focus:outline-none"
          />
          <button
            type="button"
            onClick={toggleVoice}
            title={listening ? 'Stop voice dictation' : 'Dictate policy via microphone'}
            className={`absolute right-2 top-1/2 -translate-y-1/2 rounded-lg p-1.5 transition cursor-pointer ${
              listening
                ? 'bg-rose-100 text-rose-600 animate-pulse'
                : 'text-[#64748B] hover:bg-[#EFF6FF] hover:text-[#2563EB]'
            }`}
          >
            {listening ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
          </button>
        </div>

        <button
          type="button"
          disabled={compiling || !inputText.trim()}
          onClick={() => handleCompile()}
          className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#2563EB] px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-[#1D4ED8] disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer"
        >
          <Sparkles className="h-4 w-4" />
          {compiling ? 'Compiling...' : 'Compile Leash'}
        </button>
      </div>

      {policyExamples.length > 0 && (
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <span className="text-xs font-medium text-[#64748B]">Quick rules:</span>
          {policyExamples.map((ex, i) => (
            <button
              key={i}
              type="button"
              onClick={() => {
                setInputText(ex);
                handleCompile(ex);
              }}
              className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 py-1 text-[11px] font-medium text-[#475569] transition hover:border-[#2563EB] hover:bg-[#EFF6FF] hover:text-[#0F172A] text-left truncate max-w-[300px] cursor-pointer"
              title={ex}
            >
              Preset {i + 1}: {ex.slice(0, 48)}...
            </button>
          ))}
        </div>
      )}

      {voiceError && <p className="mt-2 text-xs text-amber-700">{voiceError}</p>}

      {matchedClauses.length > 0 && (
        <div className="mt-2.5 flex flex-wrap items-center gap-1.5 text-[11px] text-emerald-700">
          <span className="font-mono font-bold uppercase text-emerald-700">Updated:</span>
          {matchedClauses.map((clause) => (
            <span key={clause} className="rounded-md border border-emerald-200 bg-emerald-50 px-2 py-0.5 font-mono font-semibold">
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
            <span className="opacity-75">{b.label}</span>
            <span className="font-bold">{b.value}</span>
          </div>
        ))}
      </div>
    </section>
  );
}
