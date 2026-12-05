import { Connection, Transaction } from '@solana/web3.js';

const DEVNET_RPC = 'https://api.devnet.solana.com';

export function detectSolanaProvider() {
  if (typeof window === 'undefined') return null;
  if (window.phantom?.solana?.isPhantom) return { name: 'Phantom', provider: window.phantom.solana };
  if (window.solflare?.isSolflare) return { name: 'Solflare', provider: window.solflare };
  if (window.solana) return { name: window.solana.isPhantom ? 'Phantom' : 'Solana Wallet', provider: window.solana };
  return null;
}

export async function connectSolanaWallet() {
  const detected = detectSolanaProvider();
  if (!detected) {
    throw new Error('No Solana wallet detected. Install Phantom or Solflare and switch it to Devnet to anchor attestations on-chain.');
  }
  const resp = await detected.provider.connect();
  const address = resp?.publicKey?.toString?.() || detected.provider.publicKey?.toString?.();
  if (!address) throw new Error('Wallet connected without returning a public key.');
  return { name: detected.name, address, provider: detected.provider };
}

export async function disconnectSolanaWallet() {
  const detected = detectSolanaProvider();
  if (detected?.provider?.disconnect) {
    try {
      await detected.provider.disconnect();
    } catch {
      // ignore disconnect noise
    }
  }
}

export async function signAndSendBase64DevnetTx(transactionBase64) {
  const detected = detectSolanaProvider();
  if (!detected) throw new Error('Connect Phantom or Solflare (Devnet) to sign.');

  const bytes = Uint8Array.from(atob(transactionBase64), (c) => c.charCodeAt(0));
  const tx = Transaction.from(bytes);

  if (typeof detected.provider.signAndSendTransaction === 'function') {
    const res = await detected.provider.signAndSendTransaction(tx);
    return typeof res === 'string' ? res : res?.signature;
  }

  if (typeof detected.provider.signTransaction === 'function') {
    const signed = await detected.provider.signTransaction(tx);
    const conn = new Connection(DEVNET_RPC, 'confirmed');
    const sig = await conn.sendRawTransaction(signed.serialize());
    await conn.confirmTransaction(sig, 'confirmed');
    return sig;
  }

  throw new Error('Connected wallet does not support transaction signing.');
}
