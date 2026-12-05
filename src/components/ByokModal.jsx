import React, { useState } from 'react';
import { KeyRound, ShieldAlert, X } from 'lucide-react';

const PROVIDERS = [
  { id: 'gemini', label: 'Google Gemini', defaultModel: 'gemini-3.5-flash' },
  { id: 'openai', label: 'OpenAI', defaultModel: 'gpt-4o-mini' },
  { id: 'anthropic', label: 'Anthropic Claude', defaultModel: 'claude-3-5-haiku-latest' },
  { id: 'openrouter', label: 'OpenRouter', defaultModel: 'google/gemini-2.5-flash' },
];

export function ByokModal({ open, onClose, byok, onSave }) {
  const [provider, setProvider] = useState(byok?.provider || 'gemini');
  const [apiKey, setApiKey] = useState(byok?.apiKey || '');
  const [model, setModel] = useState(byok?.model || 'gemini-3.5-flash');

  if (!open) return null;

  const handleProviderChange = (next) => {
    setProvider(next);
    const found = PROVIDERS.find((p) => p.id === next);
    if (found) setModel(found.defaultModel);
  };

  const handleSave = (e) => {
    e.preventDefault();
    if (!apiKey.trim()) {
      onSave(null);
    } else {
      onSave({ provider, apiKey: apiKey.trim(), model: model.trim() || undefined });
    }
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-sm">
      <div className="panel-card w-full max-w-md rounded-2xl p-5">
        <div className="flex items-center justify-between border-b border-slate-800 pb-3">
          <div className="flex items-center gap-2">
            <KeyRound className="h-4 w-4 text-sky-400" />
            <h3 className="font-display text-base font-semibold text-white">
              Optional BYOK AI Synthesizer
            </h3>
          </div>
          <button type="button" onClick={onClose} className="text-slate-400 hover:text-white">
            <X className="h-4 w-4" />
          </button>
        </div>

        <p className="mt-3 text-xs leading-relaxed text-slate-400">
          Nchedo already works out of the box using server-side Gemini 3.5 Flash (or deterministic grounding).
          Optionally supply your own LLM key for this browser session only — it is kept strictly in memory,
          never written to localStorage or disk, and CoinGecko Pro market data always runs server-side.
        </p>

        <form onSubmit={handleSave} className="mt-4 space-y-3.5">
          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1">Provider</label>
            <select
              value={provider}
              onChange={(e) => handleProviderChange(e.target.value)}
              className="w-full rounded-lg border border-slate-700 bg-[#080E1B] px-3 py-2 text-sm text-slate-100 focus:border-sky-400 focus:outline-none"
            >
              {PROVIDERS.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1">Model ID</label>
            <input
              type="text"
              value={model}
              onChange={(e) => setModel(e.target.value)}
              className="w-full rounded-lg border border-slate-700 bg-[#080E1B] px-3 py-2 font-mono text-xs text-slate-100 focus:border-sky-400 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1">API Key (RAM Only)</label>
            <input
              type="password"
              value={apiKey}
              onChange={(e) => setApiKey(e.target.value)}
              placeholder="Leave blank to use Nchedo server default"
              className="w-full rounded-lg border border-slate-700 bg-[#080E1B] px-3 py-2 font-mono text-xs text-slate-100 placeholder:text-slate-500 focus:border-sky-400 focus:outline-none"
            />
          </div>

          <div className="flex items-start gap-2 rounded-lg border border-amber-500/25 bg-amber-500/10 p-2.5 text-[11px] text-amber-200">
            <ShieldAlert className="h-4 w-4 shrink-0 text-amber-400 mt-0.5" />
            <span>Hard policy decisions (BLOCKED / INTERCEPTED / APPROVED) are always enforced deterministically — never delegated to any LLM.</span>
          </div>

          <div className="flex items-center justify-end gap-2 pt-2">
            {byok?.apiKey && (
              <button
                type="button"
                onClick={() => {
                  setApiKey('');
                  onSave(null);
                  onClose();
                }}
                className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs font-medium text-rose-300 hover:bg-rose-500/20"
              >
                Clear Key
              </button>
            )}
            <button
              type="submit"
              className="rounded-lg bg-sky-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-sky-400"
            >
              Save for Session
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
