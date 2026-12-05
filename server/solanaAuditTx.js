import { Connection, PublicKey, Transaction, TransactionInstruction } from '@solana/web3.js';

const MEMO_PROGRAM_ID = new PublicKey('MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr');
const DEFAULT_DEVNET_RPC = process.env.SOLANA_RPC_URL || 'https://api.devnet.solana.com';

export async function buildPolicyAttestationTx({
  signerAddress,
  runId,
  decision,
  pair,
  divergencePct,
  callsCount,
}) {
  const payer = new PublicKey(signerAddress);
  const connection = new Connection(DEFAULT_DEVNET_RPC, 'confirmed');
  const { blockhash, lastValidBlockHeight } = await connection.getLatestBlockhash('confirmed');

  const memoText = `NCHEDO|run:${runId}|decision:${decision}|pair:${String(pair).slice(0, 28)}|div:${divergencePct ?? 0}%|cg:${callsCount}`;
  const memoIx = new TransactionInstruction({
    keys: [{ pubkey: payer, isSigner: true, isWritable: false }],
    programId: MEMO_PROGRAM_ID,
    data: Buffer.from(memoText, 'utf8'),
  });

  const tx = new Transaction({ feePayer: payer, recentBlockhash: blockhash }).add(memoIx);
  const transactionBase64 = tx.serialize({ requireAllSignatures: false, verifySignatures: false }).toString('base64');

  return {
    transactionBase64,
    blockhash,
    lastValidBlockHeight,
    memoText,
    network: 'devnet',
  };
}

export async function verifyDevnetSignature(signature) {
  try {
    const connection = new Connection(DEFAULT_DEVNET_RPC, 'confirmed');
    const status = await connection.getSignatureStatus(signature, { searchTransactionHistory: true });
    return {
      verified: Boolean(status?.value && !status.value.err),
      confirmationStatus: status?.value?.confirmationStatus || 'unknown',
      explorerUrl: `https://solscan.io/tx/${signature}?cluster=devnet`,
    };
  } catch (err) {
    return {
      verified: false,
      error: err.message,
      explorerUrl: `https://solscan.io/tx/${signature}?cluster=devnet`,
    };
  }
}
