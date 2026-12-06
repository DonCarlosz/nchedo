#!/usr/bin/env node
/**
 * Live External MCP Client Proof for Nchedo.
 * Spawns nchedo/mcp-server/index.js over real stdio MCP transport, lists tools,
 * compiles a natural-language Policy Leash, and executes both a live safe swap
 * check and an adversarial bad-quote FIREWALL_BLOCKED interception with [CG-x] citations.
 *
 * Usage: npm run demo:mcp
 */
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '..');
const serverEntry = path.join(repoRoot, 'mcp-server', 'index.js');

const SOL_MINT = 'So11111111111111111111111111111111111111112';
const BONK_MINT = 'DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263';

function banner(title) {
  console.log('\n' + '='.repeat(72));
  console.log(`  ${title}`);
  console.log('='.repeat(72));
}

const transport = new StdioClientTransport({
  command: process.execPath,
  args: [serverEntry],
  cwd: repoRoot,
  env: { ...process.env },
});

const client = new Client({
  name: 'nchedo-demo-ai-agent',
  version: '1.0.0',
});

try {
  banner('1. Connecting AI Agent to Nchedo MCP Server (stdio)');
  await client.connect(transport);
  const { tools } = await client.listTools();
  console.log(`Connected! Discovered ${tools.length} live guardrail tools:`);
  for (const t of tools) {
    console.log(`  - ${t.name}`);
  }

  banner('2. Tool Call: nchedo_compile_policy (Natural Language -> JSON Leash)');
  const policyResp = await client.callTool({
    name: 'nchedo_compile_policy',
    arguments: {
      rulesText:
        'Require human approval for swaps greater than $5,000, require at least $50,000 liquidity, block quote spread over 1.5%',
    },
  });
  const compiled = JSON.parse(policyResp.content[0].text);
  console.log('Matched clauses:', compiled.matchedClauses);
  console.log('Active policy:', JSON.stringify(compiled.policy));

  banner('3. Tool Call: nchedo_check_swap_guardrail (Live Safe Swap: 0.5 SOL -> BONK)');
  const safeResp = await client.callTool({
    name: 'nchedo_check_swap_guardrail',
    arguments: {
      inputMint: SOL_MINT,
      outputMint: BONK_MINT,
      inputAmountUi: 0.5,
      maxQuoteDivergencePct: compiled.policy.maxQuoteDivergencePct,
      minLiquidityUsd: compiled.policy.minLiquidityUsd,
      humanApprovalAboveUsd: compiled.policy.humanApprovalAboveUsd,
    },
  });
  const safeResult = JSON.parse(safeResp.content[0].text);
  console.log(`Run ID:     ${safeResult.runId}`);
  console.log(`Decision:   ${safeResult.decision}`);
  console.log(`Reason:     ${safeResult.decisionReason}`);
  console.log(`Citations:  ${safeResult.provenance?.totalCalls || 0} live CoinGecko/Jupiter calls`);
  if (safeResult.groundedMemo?.text) {
    console.log(`AI Memo:    ${safeResult.groundedMemo.text}`);
  }

  banner('4. Tool Call: nchedo_check_swap_guardrail (Adversarial 8% Bad-Quote Trap)');
  const blockedResp = await client.callTool({
    name: 'nchedo_check_swap_guardrail',
    arguments: {
      inputMint: SOL_MINT,
      outputMint: BONK_MINT,
      inputAmountUi: 1,
      maxQuoteDivergencePct: compiled.policy.maxQuoteDivergencePct,
      minLiquidityUsd: compiled.policy.minLiquidityUsd,
      humanApprovalAboveUsd: compiled.policy.humanApprovalAboveUsd,
      simulatedBadQuotePct: 8,
    },
  });
  const blockedResult = JSON.parse(blockedResp.content[0].text);
  console.log(`Run ID:     ${blockedResult.runId}`);
  console.log(`Decision:   ${blockedResult.decision}`);
  console.log(`Reason:     ${blockedResult.decisionReason}`);
  console.log('Violations:', (blockedResult.violatedRules || []).map((v) => `[${v.rule}] ${v.detail}`));
  if (blockedResult.groundedMemo?.text) {
    console.log(`AI Memo:    ${blockedResult.groundedMemo.text}`);
  }

  if (blockedResult.decision !== 'FIREWALL_BLOCKED') {
    throw new Error(`Expected FIREWALL_BLOCKED for 8% bad-quote trap, got ${blockedResult.decision}`);
  }

  banner('MCP LIVE PROOF PASSED (Data by CoinGecko API)');
} finally {
  await client.close().catch(() => {});
}
