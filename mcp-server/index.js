#!/usr/bin/env node
/**
 * Nchedo MCP Server: Installable Model Context Protocol (stdio) server for Claude Code,
 * Cursor, Codex, Antigravity, and Solana Agent Kit agents.
 *
 * Exposes 4 live CoinGecko + Jupiter Solana guardrail tools:
 *  1. nchedo_check_swap_guardrail
 *  2. nchedo_audit_token
 *  3. nchedo_audit_treasury
 *  4. nchedo_compile_policy
 */
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { z } from 'zod';

import {
  CoinGeckoClient,
  RwaMintIndex,
  analyzeTokenSafety,
  loadLocalEnv,
  USDC_MINT,
  WRAPPED_SOL_MINT,
} from '../server/qelvo/index.js';
import { parseNaturalPolicy, DEFAULT_NCHEDO_POLICY } from '../server/policyParser.js';
import { runTradeFirewallAgent, runTreasuryGuardianAgent } from '../server/agentEngine.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '..');
loadLocalEnv(path.join(repoRoot, '.env'));
loadLocalEnv(path.resolve(repoRoot, '../.env'));

const cg = new CoinGeckoClient();
const rwaIndex = new RwaMintIndex(cg);

const server = new McpServer({
  name: 'nchedo-solana-guardrail',
  version: '1.0.0',
});

server.tool(
  'nchedo_check_swap_guardrail',
  'Checks a proposed Solana swap against live CoinGecko token safety (RWA-aware, LP-stripped whale share), live Jupiter vs. CoinGecko quote spread, CoinGecko AI Coin Insights, and active policy caps. Returns APPROVED_AUTONOMOUS, HUMAN_APPROVAL_REQUIRED, or FIREWALL_BLOCKED with verifiable [CG-x]/[JUP-x] citations.',
  {
    inputMint: z.string().default(WRAPPED_SOL_MINT).describe('Solana input token mint address'),
    outputMint: z.string().default(USDC_MINT).describe('Solana output token mint address'),
    inputAmountUi: z.number().positive().max(1_000_000).default(1).describe('Human-readable input token amount'),
    maxQuoteDivergencePct: z.number().positive().optional().describe('Max allowed Jupiter vs CoinGecko spread %'),
    minLiquidityUsd: z.number().nonnegative().optional().describe('Minimum required USD pool liquidity'),
    humanApprovalAboveUsd: z.number().nonnegative().optional().describe('Require human approval above this USD value'),
    simulatedBadQuotePct: z
      .number()
      .min(0)
      .max(90)
      .optional()
      .describe('Optional simulated adversarial quote degradation % for firewall stress-testing'),
  },
  async ({
    inputMint,
    outputMint,
    inputAmountUi,
    maxQuoteDivergencePct,
    minLiquidityUsd,
    humanApprovalAboveUsd,
    simulatedBadQuotePct,
  }) => {
    const policy = {
      ...DEFAULT_NCHEDO_POLICY,
      ...(maxQuoteDivergencePct !== undefined ? { maxQuoteDivergencePct } : {}),
      ...(minLiquidityUsd !== undefined ? { minLiquidityUsd } : {}),
      ...(humanApprovalAboveUsd !== undefined ? { humanApprovalAboveUsd } : {}),
    };
    const result = await runTradeFirewallAgent(cg, rwaIndex, {
      inputMint,
      outputMint,
      inputAmountUi,
      policy,
      simulatedBadQuotePct: simulatedBadQuotePct ?? null,
    });
    return {
      content: [{ type: 'text', text: JSON.stringify(result, null, 2) }],
    };
  }
);

server.tool(
  'nchedo_audit_token',
  'Runs an RWA-aware CoinGecko safety & liquidity audit on any Solana token mint (GT Score, mint/freeze authority, LP-stripped top-10 whale share, dev holding %, recent trade pressure).',
  {
    mint: z.string().min(32).describe('Solana token mint address'),
  },
  async ({ mint }) => {
    const result = await analyzeTokenSafety(cg, rwaIndex, mint, { appName: 'Nchedo' });
    return {
      content: [{ type: 'text', text: JSON.stringify(result, null, 2) }],
    };
  }
);

server.tool(
  'nchedo_audit_treasury',
  'Audits a Solana DAO / Squads multisig wallet via live CoinGecko balances & PnL, checks stablecoin runway & concentration policy breaches, and drafts liquidity-capped Squads v4 rebalance instructions.',
  {
    walletAddress: z.string().min(32).describe('Solana wallet or Squads vault address'),
    minStablecoinRunwayPct: z.number().min(0).max(100).optional(),
    maxSingleVolatileTokenPct: z.number().min(1).max(100).optional(),
  },
  async ({ walletAddress, minStablecoinRunwayPct, maxSingleVolatileTokenPct }) => {
    const policy = {
      ...DEFAULT_NCHEDO_POLICY,
      ...(minStablecoinRunwayPct !== undefined ? { minStablecoinRunwayPct } : {}),
      ...(maxSingleVolatileTokenPct !== undefined ? { maxSingleVolatileTokenPct } : {}),
    };
    const result = await runTreasuryGuardianAgent(cg, { walletAddress, policy });
    return {
      content: [{ type: 'text', text: JSON.stringify(result, null, 2) }],
    };
  }
);

server.tool(
  'nchedo_compile_policy',
  'Compiles plain-English trading & treasury safety rules into a deterministic, enforceable Nchedo JSON policy.',
  {
    rulesText: z.string().min(5).max(1000).describe('Plain-English policy rules'),
  },
  async ({ rulesText }) => {
    const compiled = parseNaturalPolicy(rulesText);
    return {
      content: [{ type: 'text', text: JSON.stringify(compiled, null, 2) }],
    };
  }
);

const transport = new StdioServerTransport();
await server.connect(transport);
