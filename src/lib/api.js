const API_BASE = import.meta.env.VITE_API_BASE_URL || '';

async function request(path, options = {}) {
  const res = await fetch(`${API_BASE}${path}`, {
    headers: {
      'Content-Type': 'application/json',
      ...(options.headers || {}),
    },
    ...options,
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data;
}

export const api = {
  getConfig: () => request('/api/config'),
  getHealth: () => request('/api/health'),
  parsePolicy: (text, basePolicy, walletAddress = null) =>
    request('/api/policy/parse', {
      method: 'POST',
      body: JSON.stringify({ text, basePolicy, walletAddress }),
    }),
  runFirewall: (payload) =>
    request('/api/agent/firewall', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  runTreasury: (payload) =>
    request('/api/agent/treasury', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  runWatch: (byok = null, { skipLlm = false } = {}) =>
    byok?.apiKey || skipLlm
      ? request('/api/agent/watch', {
          method: 'POST',
          body: JSON.stringify({ byok, skipLlm }),
        })
      : request('/api/agent/watch'),
  getFreshRiskyMint: () => request('/api/agent/fresh-risky-mint'),
  getAuditLog: () => request('/api/agent/audit-log'),
  prepareAttestation: (payload) =>
    request('/api/solana/attest/prepare', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  confirmAttestation: (payload) =>
    request('/api/solana/attest/confirm', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
};
