import { Connection, Transaction } from '@solana/web3.js';

const DEVNET_RPC = 'https://api.devnet.solana.com';
const AUTOCONNECT_KEY = 'nchedo_wallet_autoconnect';

export function detectSolanaProvider() {
  if (typeof window === 'undefined') return null;
  if (window.phantom?.solana?.isPhantom) return { name: 'Phantom', provider: window.phantom.solana };
  if (window.solana?.isPhantom) return { name: 'Phantom', provider: window.solana };
  if (window.solflare?.isSolflare) return { name: 'Solflare', provider: window.solflare };
  if (window.backpack?.solana) return { name: 'Backpack', provider: window.backpack.solana };
  if (window.solana) return { name: 'Solana Wallet', provider: window.solana };
  return null;
}

export async function connectSolanaWallet() {
  const detected = detectSolanaProvider();
  if (!detected) {
    throw new Error('No Solana wallet detected. Install Phantom, Solflare, or Backpack and switch to Devnet to unlock protected actions.');
  }
  const resp = await detected.provider.connect();
  const address = resp?.publicKey?.toString?.() || detected.provider.publicKey?.toString?.();
  if (!address) throw new Error('Wallet connected without returning a public key.');
  try {
    window.localStorage.setItem(AUTOCONNECT_KEY, '1');
  } catch {
    // ignore storage errors
  }
  return { name: detected.name, address, provider: detected.provider };
}

export async function eagerReconnectSolanaWallet() {
  if (typeof window === 'undefined') return null;
  try {
    if (window.localStorage.getItem(AUTOCONNECT_KEY) !== '1') return null;
  } catch {
    return null;
  }
  const detected = detectSolanaProvider();
  if (!detected?.provider?.connect) return null;

  try {
    const resp = await detected.provider.connect({ onlyIfTrusted: true });
    const address = resp?.publicKey?.toString?.() || detected.provider.publicKey?.toString?.();
    if (!address) return null;
    return { name: detected.name, address, provider: detected.provider };
  } catch {
    return null;
  }
}

export async function disconnectSolanaWallet(provider) {
  try {
    window.localStorage.removeItem(AUTOCONNECT_KEY);
  } catch {
    // ignore storage errors
  }
  const target = provider || detectSolanaProvider()?.provider;
  if (target?.disconnect) {
    try {
      await target.disconnect();
    } catch {
      // ignore disconnect noise
    }
  }
}

export function subscribeSolanaWalletEvents(provider, { onAccountChanged, onDisconnect }) {
  if (!provider || typeof provider.on !== 'function') return () => {};

  const handleAccountChange = (nextPubkey) => {
    const addr = nextPubkey?.toString?.() || '';
    if (addr) onAccountChanged?.(addr);
    else onDisconnect?.();
  };
  const handleDisconnect = () => onDisconnect?.();

  provider.on('accountChanged', handleAccountChange);
  provider.on('disconnect', handleDisconnect);

  return () => {
    provider.off?.('accountChanged', handleAccountChange);
    provider.off?.('disconnect', handleDisconnect);
    provider.removeListener?.('accountChanged', handleAccountChange);
    provider.removeListener?.('disconnect', handleDisconnect);
  };
}

export async function signAndSendBase64DevnetTx(transactionBase64, providerOverride = null) {
  const provider = providerOverride || detectSolanaProvider()?.provider;
  if (!provider) throw new Error('Connect Phantom, Solflare, or Backpack (Devnet) to sign.');

  const bytes = Uint8Array.from(atob(transactionBase64), (c) => c.charCodeAt(0));
  const tx = Transaction.from(bytes);

  if (typeof provider.signAndSendTransaction === 'function') {
    const res = await provider.signAndSendTransaction(tx);
    return typeof res === 'string' ? res : res?.signature;
  }

  if (typeof provider.signTransaction === 'function') {
    const signed = await provider.signTransaction(tx);
    const conn = new Connection(DEVNET_RPC, 'confirmed');
    const sig = await conn.sendRawTransaction(signed.serialize());
    await conn.confirmTransaction(sig, 'confirmed');
    return sig;
  }

  throw new Error('Connected wallet does not support transaction signing.');
}
