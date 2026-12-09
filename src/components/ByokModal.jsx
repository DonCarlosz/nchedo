import React, { useEffect, useState } from 'react';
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

  useEffect(() => {
    if (!open) return;
    setProvider(byok?.provider || 'gemini');
    setApiKey(byok?.apiKey || '');
    setModel(byok?.model || 'gemini-3.5-flash');
  }, [open, byok]);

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
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B1221]/45 p-4">
      <div className="sentinel-module w-full max-w-md overflow-hidden rounded-lg">
        <div className="console-bar flex items-center justify-between px-5 py-3">
          <div className="flex items-center gap-2">
            <KeyRound className="h-3.5 w-3.5 text-[#2563EB]" />
            <h3 className="font-mono text-[11px] font-bold uppercase tracking-wider text-[#0B1221]">
              SESSION BYOK // AI SYNTHESIZER
            </h3>
          </div>
          <button type="button" onClick={onClose} className="text-[#64748B] hover:text-[#0B1221] cursor-pointer">
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="p-5">
        <p className="text-xs leading-relaxed text-[#475569]">
          Nchedo already works out of the box using server-side Gemini 3.5 Flash or deterministic grounding.
          Optionally supply your own LLM key for this browser session only. It stays strictly in memory,
          is never written to localStorage or disk, and CoinGecko Pro market data always runs server-side.
        </p>

        <form onSubmit={handleSave} className="mt-4 space-y-3.5">
          <div>
            <label className="mb-1 block text-xs font-semibold text-[#0F172A]">Provider</label>
            <select
              value={provider}
              onChange={(e) => handleProviderChange(e.target.value)}
              className="w-full rounded border border-[#CBD5E1] bg-[#F8FAFC] px-3 py-2 text-sm text-[#0F172A] focus:border-[#2563EB] focus:bg-white focus:outline-none"
            >
              {PROVIDERS.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-[#0F172A]">Model ID</label>
            <input
              type="text"
              value={model}
              onChange={(e) => setModel(e.target.value)}
              className="w-full rounded border border-[#CBD5E1] bg-[#F8FAFC] px-3 py-2 font-mono text-xs text-[#0F172A] focus:border-[#2563EB] focus:bg-white focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-[#0F172A]">API Key (RAM Only)</label>
            <input
              type="password"
              value={apiKey}
              onChange={(e) => setApiKey(e.target.value)}
              placeholder="Leave blank to use Nchedo server default"
              className="w-full rounded border border-[#CBD5E1] bg-[#F8FAFC] px-3 py-2 font-mono text-xs text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#2563EB] focus:bg-white focus:outline-none"
            />
          </div>

          <div className="flex items-start gap-2 rounded border border-amber-200 bg-amber-50 p-3 text-[11px] text-amber-800">
            <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
            <span>Hard policy decisions (BLOCKED, INTERCEPTED, APPROVED) are always enforced deterministically and never delegated to any LLM.</span>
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
                className="rounded border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-100 cursor-pointer"
              >
                Clear Key
              </button>
            )}
            <button
              type="submit"
              className="rounded bg-[#0B1221] px-4 py-2 font-mono text-xs font-bold uppercase text-white hover:bg-[#1E293B] cursor-pointer"
            >
              Save for Session
            </button>
          </div>
        </form>
        </div>
      </div>
    </div>
  );
}
