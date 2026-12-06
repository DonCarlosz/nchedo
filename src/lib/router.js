export function parseNchedoRoute(pathname = '/', search = '') {
  const cleanPath = String(pathname || '/').replace(/\/+$/, '') || '/';
  const params = new URLSearchParams(search || '');
  const from = params.get('from') || '';

  if (cleanPath === '/treasury') {
    return {
      tab: 'treasury',
      wallet: params.get('wallet') || '',
      inputMint: '',
      outputMint: '',
      amount: '',
      sim: '',
      from,
      needsNormalize: false,
    };
  }

  if (cleanPath === '/watch' || cleanPath === '/catalysts') {
    return {
      tab: 'watch',
      wallet: '',
      inputMint: '',
      outputMint: '',
      amount: '',
      sim: '',
      from,
      needsNormalize: cleanPath !== '/watch',
    };
  }

  if (cleanPath === '/firewall') {
    return {
      tab: 'firewall',
      wallet: '',
      inputMint: params.get('in') || '',
      outputMint: params.get('out') || params.get('mint') || '',
      amount: params.get('amt') || '',
      sim: params.get('sim') || '',
      from,
      needsNormalize: false,
    };
  }

  // Legacy root query handoffs: /?wallet=... or /?mint=...
  if (params.get('wallet')) {
    return {
      tab: 'treasury',
      wallet: params.get('wallet') || '',
      inputMint: '',
      outputMint: '',
      amount: '',
      sim: '',
      from,
      needsNormalize: true,
    };
  }

  if (params.get('mint') || params.get('out')) {
    return {
      tab: 'firewall',
      wallet: '',
      inputMint: params.get('in') || '',
      outputMint: params.get('out') || params.get('mint') || '',
      amount: params.get('amt') || '',
      sim: params.get('sim') || '',
      from,
      needsNormalize: true,
    };
  }

  return {
    tab: 'firewall',
    wallet: '',
    inputMint: '',
    outputMint: '',
    amount: '',
    sim: '',
    from,
    needsNormalize: false,
  };
}

export function buildNchedoUrl({ tab = 'firewall', wallet = '', inputMint = '', outputMint = '', amount = '', sim = '' }) {
  if (tab === 'treasury') {
    const sp = new URLSearchParams();
    if (wallet) sp.set('wallet', wallet);
    const qs = sp.toString();
    return qs ? `/treasury?${qs}` : '/treasury';
  }
  if (tab === 'watch') {
    return '/watch';
  }
  const sp = new URLSearchParams();
  if (inputMint) sp.set('in', inputMint);
  if (outputMint) sp.set('out', outputMint);
  if (amount) sp.set('amt', String(amount));
  if (sim !== '' && sim != null) sp.set('sim', String(sim));
  const qs = sp.toString();
  return qs ? `/firewall?${qs}` : '/firewall';
}

export function syncNchedoUrl(route, { replace = false } = {}) {
  if (typeof window === 'undefined') return;
  const target = buildNchedoUrl(route);
  const current = `${window.location.pathname}${window.location.search}`;
  if (current === target) return;
  if (replace) {
    window.history.replaceState(null, '', target);
  } else {
    window.history.pushState(null, '', target);
  }
}
