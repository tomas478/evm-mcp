import { spawn } from "node:child_process";
import { existsSync } from "node:fs";

import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import {
  FetchRequest,
  Interface,
  JsonRpcProvider,
  formatUnits,
  getAddress,
  id,
  isAddress,
} from "ethers";
import { z } from "zod";

import { chainlistRpcUrls, lookupChainId, nativeCurrencyDecimals } from "./chainlist.js";
import {
  analyzeSignatureBinding,
  analyzeAssetShareQuotes,
  annotateBalanceDeltas,
  classifyArchiveRead,
  checkRewardFunding,
  rewardInvariantReport,
  snapshotState,
  classifyDependencies,
  classifyTokenLogs,
  listTokenTransfers,
  tokenFlows,
  roundTripPayouts,
  collectActions,
  allowanceExposure,
  collectApprovals,
  collectApprovers,
  collectCreate2,
  collectCreates,
  creationForAddress,
  collectTraceBalanceChanges,
  delegatedExecution,
  decodeKnownArgs,
  decodeTransactionFlow,
  compareSettlement,
  filterInvolvedTransfers,
  formatCallTrace,
  formatRpcBlock,
  formatRpcCode,
  formatRpcReceipt,
  affectedContracts,
  formatTransientOps,
  TRANSIENT_STORAGE_TRACER,
  crossChainMessages,
  matchCrossChainMessages,
  crossChainMessageProof,
  messageProofVerdict,
  formatRpcTransaction,
  formatAuthorizationList,
  delegationChangeSearch,
  formatStorageLayout,
  formatSimulation,
  formatStateDiff,
  formatVerifiedSource,
  sourceImports,
  mmrVerifyProof,
  v4PoolId,
  v4PoolStateSlot,
  decodeV4Slot0,
  decodeV4Liquidity,
  v4WithinTickPayout,
  averageTick,
  formatChainlinkRound,
  freshIdentityResult,
  historicalProbeBlock,
  isUnsupportedRpcMethod,
  poolIdentity,
  poolTokenState,
  recognizeShareCalls,
  reconcileAssetFlows,
  replayPosition,
  sequenceBalanceDeltas,
  summarizeFundDefund,
  summarizeSelectors,
  traceValueMovements,
  bundleProfitability,
  classifyCodeTargets,
  runtimeCodeContext,
  resolveProxyCandidates,
  minimalProxyTarget,
  classifyDelegateTargets,
  delegatecallEdges,
  tokenAccounting,
  storageSupplyConservation,
  accountingStores,
  pageTransactionLogs,
  decodeTraceCalls,
  tokenBalanceDeltas,
  actionOrder,
  assetDeltas,
  auditNumericCasts,
  coverageReport,
  deployedContract,
  matchesPoolDependency,
  participantBalances,
  poolConsumerCandidates,
  economicInvariants,
  valueCallGraph,
  txAssetFlows,
  phasedAssetSequence,
  sqrtRatioAtTick,
  amountsForLiquidity,
  v3PoolPrice,
  sharedOracleCode,
  diamondFacetIndex,
  lendingMarketStorageSlot,
  orderBookBaseSlot,
  orderTreeBaseSlot,
  orderNodeBaseSlot,
  orderItemBaseSlot,
  decodeNodeMeta,
  decodeOrderItem,
  checkOrderBookInvariants,
  entitlementConservation,
  orderBookEventPrices,
  allowanceChanges,
  runForkAssertions,
  narrowArchiveBracket,
  simulationInvariants,
  traceActivity,
  debtOmittedFromValuation,
  solvencyJudgment,
  valueFlowGraph,
  vaultPositionDelta,
  traceExecution,
} from "./evm-inspect.js";

export {
  analyzeSignatureBinding,
  analyzeAssetShareQuotes,
  annotateBalanceDeltas,
  classifyArchiveRead,
  checkRewardFunding,
  rewardInvariantReport,
  snapshotState,
  classifyDependencies,
  classifyTokenLogs,
  listTokenTransfers,
  tokenFlows,
  roundTripPayouts,
  collectActions,
  allowanceExposure,
  collectApprovals,
  collectApprovers,
  collectCreate2,
  collectCreates,
  creationForAddress,
  collectTraceBalanceChanges,
  delegatedExecution,
  decodeKnownArgs,
  decodeTransactionFlow,
  compareSettlement,
  filterInvolvedTransfers,
  formatCallTrace,
  formatRpcBlock,
  formatRpcCode,
  formatRpcReceipt,
  affectedContracts,
  formatTransientOps,
  TRANSIENT_STORAGE_TRACER,
  crossChainMessages,
  matchCrossChainMessages,
  crossChainMessageProof,
  messageProofVerdict,
  formatRpcTransaction,
  formatAuthorizationList,
  delegationChangeSearch,
  formatStorageLayout,
  formatSimulation,
  formatStateDiff,
  formatVerifiedSource,
  sourceImports,
  mmrVerifyProof,
  v4PoolId,
  v4PoolStateSlot,
  decodeV4Slot0,
  decodeV4Liquidity,
  v4WithinTickPayout,
  averageTick,
  formatChainlinkRound,
  freshIdentityResult,
  historicalProbeBlock,
  isUnsupportedRpcMethod,
  poolIdentity,
  poolTokenState,
  recognizeShareCalls,
  reconcileAssetFlows,
  replayPosition,
  sequenceBalanceDeltas,
  summarizeFundDefund,
  summarizeSelectors,
  traceValueMovements,
  bundleProfitability,
  classifyCodeTargets,
  runtimeCodeContext,
  resolveProxyCandidates,
  minimalProxyTarget,
  classifyDelegateTargets,
  delegatecallEdges,
  tokenAccounting,
  storageSupplyConservation,
  accountingStores,
  pageTransactionLogs,
  decodeTraceCalls,
  tokenBalanceDeltas,
  actionOrder,
  assetDeltas,
  auditNumericCasts,
  coverageReport,
  deployedContract,
  matchesPoolDependency,
  participantBalances,
  poolConsumerCandidates,
  economicInvariants,
  valueCallGraph,
  txAssetFlows,
  phasedAssetSequence,
  sqrtRatioAtTick,
  amountsForLiquidity,
  v3PoolPrice,
  sharedOracleCode,
  diamondFacetIndex,
  lendingMarketStorageSlot,
  orderBookBaseSlot,
  orderTreeBaseSlot,
  orderNodeBaseSlot,
  orderItemBaseSlot,
  decodeNodeMeta,
  decodeOrderItem,
  checkOrderBookInvariants,
  entitlementConservation,
  orderBookEventPrices,
  allowanceChanges,
  runForkAssertions,
  narrowArchiveBracket,
  simulationInvariants,
  traceActivity,
  debtOmittedFromValuation,
  solvencyJudgment,
  valueFlowGraph,
  vaultPositionDelta,
  traceExecution,
};

import {
  CallToolRequestSchema,
  ListToolsRequestSchema,
  ErrorCode,
  McpError,
} from "@modelcontextprotocol/sdk/types.js";

const MULTICALL3_ABI = [
  "function aggregate3(tuple(address target,bool allowFailure,bytes callData)[] calls) payable returns (tuple(bool success,bytes returnData)[] returnData)",
];

const ERC20_METADATA_ABI = [
  "function name() view returns (string)",
  "function symbol() view returns (string)",
  "function decimals() view returns (uint8)",
  "function totalSupply() view returns (uint256)",
];

const UNISWAP_V2_PAIR_ABI = [
  "function getReserves() view returns (uint112 reserve0,uint112 reserve1,uint32 blockTimestampLast)",
  "function token0() view returns (address)",
  "function token1() view returns (address)",
  "function totalSupply() view returns (uint256)",
];

const ERC4626_VAULT_ABI = [
  "function asset() view returns (address)",
  "function totalAssets() view returns (uint256)",
  "function totalSupply() view returns (uint256)",
  "function decimals() view returns (uint8)",
  "function convertToAssets(uint256 shares) view returns (uint256)",
  "function convertToShares(uint256 assets) view returns (uint256)",
  "function previewRedeem(uint256 shares) view returns (uint256)",
  "function previewDeposit(uint256 assets) view returns (uint256)",
  "function previewMint(uint256 shares) view returns (uint256)",
  "function previewWithdraw(uint256 assets) view returns (uint256)",
  "function maxWithdraw(address owner) view returns (uint256)",
  "function maxRedeem(address owner) view returns (uint256)",
  "function balanceOf(address owner) view returns (uint256)",
  "function name() view returns (string)",
  "function symbol() view returns (string)",
];

const MULTICALL3_ADDRESS = "0xcA11bde05977b3631167028862bE2a173976CA11";

/** What this server accepts. Shown in the MCP handshake and on every chain argument. */
export const ADDED_CHAIN_SUPPORT =
  "Supports every live mainnet in data/rpcs.json: Chainlist entries that are not testnets, are not marked incubating, and publish a free https RPC. " +
  "Pass a chain id, chain slug, short name, or chain name. " +
  "Built-in aliases are bsc (56), uni (130), bera (80094), and hyper (999). " +
  "Set RPC_<chainId> to override the public RPCs.";

const CHAIN_PARAM_DESCRIPTION =
  `Chain slug, short name, chain name, or numeric chain id. ${ADDED_CHAIN_SUPPORT}`;

const BLOCKSCOUT_API_BY_CHAIN_ID: Record<number, string> = {
  57073: "https://explorer.inkonchain.com/api",
};

/** Aliases the chainlist snapshot does not already resolve. */
const CHAIN_ID_MAP: Record<string, number> = {
  bsc: 56,
  uni: 130,
  bera: 80094,
  hyper: 999,
};

const DEFAULT_MAX_FUTURE_BLOCK_TIME_SECONDS = 30;
export const DEFAULT_RPC_FAILOVER_BUDGET_MS = 20_000;
export const MAX_LOG_BLOCK_SPAN = 2_000;

const EIP1967_IMPLEMENTATION_SLOT =
  "0x360894a13ba1a3210667c828492db98dca3e2076cc3735a920a3ca505d382bbc";
const EIP1967_ADMIN_SLOT =
  "0xb53127684a568b3173ae13b9f8a6016e243e63b6e8ee1178d6a717850b5d6103";
const EIP1967_BEACON_SLOT =
  "0xa3f0ad74e5423aebfd80d3ef4346578335a9a72aeaee59ff6cb3582b35133d50";
const EIP1822_PROXIABLE_SLOT = id("PROXIABLE");

type BlockTagInput = string | number;

const BlockTagSchema = z.union([z.string(), z.number().int().nonnegative()]);

const BlockArgsShape = {
  blockTag: BlockTagSchema.optional(),
  blockNumber: z.number().int().nonnegative().optional(),
};

const blockInputSchema = {
  blockTag: BlockTagSchema.optional().describe(
    "Block tag: latest, pending, a hex block hash, or numeric block height",
  ),
  blockNumber: z
    .number()
    .int()
    .nonnegative()
    .optional()
    .describe("Block number (alternative to blockTag)"),
};

const MulticallInput = z.object({
  chain: z.string().min(1),
  ...BlockArgsShape,
  calls: z
    .array(
      z.object({
        label: z.string().optional(),
        target: z.string().min(1),
        abi: z.array(z.string().min(1)).min(1),
        function: z.string().min(1),
        args: z.array(z.unknown()).optional(),
        allowFailure: z.boolean().optional(),
      }),
    )
    .min(1),
});

const LatestBlockInput = z.object({
  chain: z.string().min(1),
});

const NativeBalanceInput = z.object({
  chain: z.string().min(1),
  address: z.string().min(1),
  ...BlockArgsShape,
});

const EvmCallInput = z.object({
  chain: z.string().min(1),
  target: z.string().min(1),
  abi: z.array(z.string().min(1)).min(1),
  function: z.string().min(1),
  args: z.array(z.unknown()).optional(),
  from: z.string().optional(),
  stateOverrides: z.array(z.object({
    address: z.string(),
    balance: z.string().optional(),
    nonce: z.number().int().nonnegative().optional(),
    code: z.string().optional(),
    stateDiff: z.array(z.object({ slot: z.string(), value: z.string() })).max(8).optional(),
  })).max(4).optional(),
  ...BlockArgsShape,
});

const ProxySlotsInput = z.object({
  chain: z.string().min(1),
  address: z.string().min(1),
  ...BlockArgsShape,
});

const StorageAtInput = z.object({
  chain: z.string().min(1),
  address: z.string().min(1),
  slot: z.string().min(1),
  ...BlockArgsShape,
});

const LogsInput = z.object({
  chain: z.string().min(1),
  ...BlockArgsShape,
  address: z.union([z.string().min(1), z.array(z.string().min(1)).min(1)]).optional(),
  topics: z
    .array(z.union([z.string().min(1), z.array(z.string().min(1)).min(1), z.null()]))
    .optional(),
  fromBlock: z.union([z.string(), z.number()]).optional(),
  toBlock: z.union([z.string(), z.number()]).optional(),
  limit: z.number().int().positive().max(5000).optional(),
});

const Erc20MetadataInput = z.object({
  chain: z.string().min(1),
  token: z.string().min(1),
  ...BlockArgsShape,
});

const PairReservesInput = z.object({
  chain: z.string().min(1),
  pair: z.string().min(1),
  token0Decimals: z.number().int().min(0).max(255).optional(),
  token1Decimals: z.number().int().min(0).max(255).optional(),
  ...BlockArgsShape,
});

const VaultStateInput = z.object({
  chain: z.string().min(1),
  vault: z.string().min(1),
  owner: z.string().optional(),
  sampleAssets: z.string().optional(),
  sampleShares: z.string().optional(),
  ...BlockArgsShape,
});

const AddressTxsInput = z.object({
  chain: z.string().min(1),
  address: z.string().min(1),
  startBlock: z.number().int().nonnegative().optional(),
  endBlock: z.number().int().nonnegative().optional(),
  page: z.number().int().positive().optional(),
  offset: z.number().int().positive().max(1000).optional(),
  sort: z.enum(["asc", "desc"]).optional(),
});

const TokenHoldersInput = z.object({
  chain: z.string().min(1),
  token: z.string().min(1),
  page: z.number().int().positive().optional(),
  offset: z.number().int().positive().max(1000).optional(),
});

const Eip7702Input = z.object({
  chain: z.string().min(1),
  address: z.string().min(1),
  blockNumber: z.number().int().nonnegative().optional(),
});

const TxHashInput = z.object({
  chain: z.string().min(1),
  hash: z.string().regex(/^0x[0-9a-fA-F]{64}$/, "transaction hash must be 0x plus 64 hex characters"),
});

const BlockByNumberInput = z.object({
  chain: z.string().min(1),
  blockNumber: z.number().int().nonnegative(),
});

const CodeAtBlockInput = z.object({
  chain: z.string().min(1),
  address: z.string().min(1),
  checkSource: z.boolean().optional(),
  ...BlockArgsShape,
});

const VerifiedSourceInput = z.object({
  chain: z.string().min(1),
  address: z.string().min(1),
  blockNumber: z.number().int().nonnegative().optional(),
});

const ArchiveProbeInput = z.object({
  chain: z.string().min(1),
  blockNumber: z.number().int().nonnegative().optional(),
  address: z.string().optional(),
});

const SimulateCall = z.object({
  from: z.string().optional(),
  to: z.string().optional(),
  data: z.string().optional(),
  input: z.string().optional(),
  value: z.string().optional(),
});

const AuditCall = z.object({
  label: z.string().optional(),
  from: z.string().optional(),
  to: z.string().optional(),
  data: z.string().optional(),
  abi: z.array(z.string().min(1)).optional(),
  function: z.string().optional(),
  args: z.array(z.unknown()).optional(),
  value: z.string().optional(),
});

const SimulateInput = z.object({
  chain: z.string().min(1),
  blockNumber: z.number().int().nonnegative().optional(),
  calls: z.array(SimulateCall).min(1).max(8),
  stateOverrides: z
    .array(
      z.object({
        address: z.string(),
        balance: z.string().optional(),
        nonce: z.number().int().nonnegative().optional(),
        code: z.string().optional(),
        stateDiff: z.array(z.object({ slot: z.string(), value: z.string() })).max(32).optional(),
      }),
    )
    .max(16)
    .optional(),
  warpSeconds: z.number().int().nonnegative().max(315360000).optional(),
});

const TopicOp = z.enum(["and", "or"]);

const EventLogsInput = z
  .object({
    chain: z.string().min(1),
    address: z.string().min(1).optional(),
    fromBlock: z.union([z.string(), z.number().int().nonnegative()]),
    toBlock: z.union([z.string(), z.number().int().nonnegative()]),
    topic0: z.string().min(1).optional(),
    topic1: z.string().min(1).optional(),
    topic2: z.string().min(1).optional(),
    topic3: z.string().min(1).optional(),
    topic0_1_opr: TopicOp.optional(),
    topic1_2_opr: TopicOp.optional(),
    topic2_3_opr: TopicOp.optional(),
    topic0_2_opr: TopicOp.optional(),
    topic0_3_opr: TopicOp.optional(),
    topic1_3_opr: TopicOp.optional(),
    page: z.number().int().positive().optional(),
    offset: z.number().int().positive().max(1000).optional(),
  })
  .superRefine((v, ctx) => {
    if (!v.address && !v.topic0 && !v.topic1 && !v.topic2 && !v.topic3) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Provide address and/or at least one topic0–topic3",
      });
    }
  });

class ToolError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ToolError";
  }
}

function requireAddress(value: string, label: string): string {
  if (!isAddress(value)) {
    throw new ToolError(`${label} is not a valid address`);
  }
  return getAddress(value);
}

function getEtherscanApiKey(): string {
  const key = process.env.ETHERSCAN_API_KEY?.trim();
  if (!key) {
    throw new ToolError("Missing ETHERSCAN_API_KEY");
  }
  return key;
}

function etherscanChainId(chain: string): number {
  return resolveEvmChain(chain).chainId;
}

async function proxyViaRpc(chainId: number, params: Record<string, string>): Promise<unknown> {
  if (params.action !== "eth_getCode" || !params.address) {
    throw new ToolError(`Unsupported explorer proxy action: ${params.action ?? "(missing)"}`);
  }
  return withChainRpcRetry(String(chainId), (provider) =>
    provider.send("eth_getCode", [params.address, params.tag ?? "latest"]),
  );
}

async function etherscanGet(params: Record<string, string>): Promise<unknown> {
  const chainId = Number(params.chainid);
  const blockscout = BLOCKSCOUT_API_BY_CHAIN_ID[chainId];
  if (blockscout && params.module === "proxy") {
    return proxyViaRpc(chainId, params);
  }
  const url = new URL(blockscout ?? "https://api.etherscan.io/v2/api");
  for (const [k, v] of Object.entries(params)) {
    if (blockscout && k === "chainid") continue;
    url.searchParams.set(k, v);
  }
  if (!blockscout) {
    url.searchParams.set("apikey", getEtherscanApiKey());
  }

  const res = await fetch(url.toString());
  if (!res.ok) {
    throw new ToolError(`Etherscan HTTP ${res.status}`);
  }
  const body = (await res.json()) as {
    status?: string;
    message?: string;
    result?: unknown;
  };

  const emptyOk =
    body.status === "0" &&
    typeof body.message === "string" &&
    /no (transactions|records|token holders|logs).*found/i.test(body.message);

  if (body.status === "0" && !emptyOk) {
    const detail =
      typeof body.result === "string"
        ? body.result
        : (body.message ?? "Etherscan error");
    throw new ToolError(detail);
  }
  return body.result ?? [];
}

function pickStringFields(
  row: Record<string, unknown>,
  keys: readonly string[],
): Record<string, string> {
  const out: Record<string, string> = {};
  for (const key of keys) {
    const val = row[key];
    out[key] = val === undefined || val === null ? "" : String(val);
  }
  return out;
}

const ADDRESS_TX_FIELDS = [
  "blockNumber",
  "timeStamp",
  "hash",
  "nonce",
  "from",
  "to",
  "value",
  "isError",
  "txreceipt_status",
  "contractAddress",
  "methodId",
  "functionName",
] as const;

const ADDRESS_INTERNAL_TX_FIELDS = [
  "blockNumber",
  "timeStamp",
  "hash",
  "from",
  "to",
  "value",
  "contractAddress",
  "type",
  "traceId",
  "isError",
  "errCode",
] as const;

const EVENT_LOG_FIELDS = [
  "address",
  "topics",
  "data",
  "blockNumber",
  "timeStamp",
  "logIndex",
  "transactionHash",
  "transactionIndex",
] as const;

function mapAddressTxs(rows: unknown[]): Record<string, string>[] {
  return rows.map((row) =>
    pickStringFields((row ?? {}) as Record<string, unknown>, ADDRESS_TX_FIELDS),
  );
}

function mapAddressInternalTxs(rows: unknown[]): Record<string, string>[] {
  return rows.map((row) =>
    pickStringFields(
      (row ?? {}) as Record<string, unknown>,
      ADDRESS_INTERNAL_TX_FIELDS,
    ),
  );
}

const EIP7702_PREFIX = "0xef0100";

function parseEip7702Delegation(code: string): string | null {
  const normalized = code.trim().toLowerCase();
  if (!normalized.startsWith(EIP7702_PREFIX)) return null;
  const body = normalized.slice(EIP7702_PREFIX.length);
  if (!/^([0-9a-f]{40})0*$/.test(body)) return null;
  const delegated = `0x${body.slice(0, 40)}`;
  if (!isAddress(delegated)) return null;
  return getAddress(delegated);
}

export function classifyEip7702Code(code: string): {
  isWallet: boolean;
  isEip7702: boolean;
  eip7702Address: string | null;
} {
  const eip7702Address = parseEip7702Delegation(code);
  const isEip7702 = eip7702Address !== null;
  return { isWallet: isEip7702, isEip7702, eip7702Address };
}

export function withinFailoverBudget(startedAt: number, now: number, budgetMs: number): boolean {
  return now - startedAt < budgetMs;
}

function rpcFailoverBudgetMs(): number {
  const raw = process.env.EVM_RPC_FAILOVER_BUDGET_MS;
  if (raw === undefined || raw.trim() === "") return DEFAULT_RPC_FAILOVER_BUDGET_MS;
  const parsed = Number(raw);
  if (!Number.isInteger(parsed) || parsed <= 0) {
    throw new McpError(
      ErrorCode.InvalidParams,
      `EVM_RPC_FAILOVER_BUDGET_MS must be a positive integer, got: ${raw}`,
    );
  }
  return parsed;
}

export function authorizeMcpRequest(
  authorization: string | undefined,
  configuredToken: string | undefined,
): boolean {
  const token = configuredToken?.trim();
  if (!token) return true;
  return authorization === `Bearer ${token}`;
}

function parseLogBlock(value: string | number | undefined): number | null {
  if (value === undefined) return null;
  if (typeof value === "number") {
    return Number.isSafeInteger(value) && value >= 0 ? value : null;
  }
  if (/^\d+$/.test(value)) {
    const n = Number(value);
    return Number.isSafeInteger(n) ? n : null;
  }
  if (/^0x[0-9a-f]+$/i.test(value)) {
    const n = Number(BigInt(value));
    return Number.isSafeInteger(n) ? n : null;
  }
  return null;
}

export function assertBoundedLogQuery(input: {
  fromBlock?: string | number;
  toBlock?: string | number;
  blockTag?: string | number;
  blockNumber?: number;
}): void {
  const single =
    (input.blockTag !== undefined || input.blockNumber !== undefined) &&
    input.fromBlock === undefined &&
    input.toBlock === undefined;
  if (single) return;
  const from = parseLogBlock(input.fromBlock);
  const to = parseLogBlock(input.toBlock);
  if (from === null || to === null) {
    throw new ToolError(
      `evm_logs requires fromBlock and toBlock, or a single blockTag/blockNumber. Numeric span must be at most ${MAX_LOG_BLOCK_SPAN} blocks.`,
    );
  }
  if (from > to) {
    throw new ToolError(`fromBlock ${from} is after toBlock ${to}`);
  }
  if (to - from > MAX_LOG_BLOCK_SPAN) {
    throw new ToolError(`log span ${to - from} exceeds ${MAX_LOG_BLOCK_SPAN} blocks`);
  }
}

export function formatVaultAmounts(input: {
  totalAssets: bigint | null;
  assetDecimals: number | null;
  totalSupply: bigint | null;
  shareDecimals: number | null;
}): { totalAssetsFormatted: string | null; totalSupplyFormatted: string | null } {
  return {
    totalAssetsFormatted:
      input.totalAssets === null ? null : safeFormatUnits(input.totalAssets, input.assetDecimals),
    totalSupplyFormatted:
      input.totalSupply === null ? null : safeFormatUnits(input.totalSupply, input.shareDecimals),
  };
}

export function settleMulticallReturn(
  success: boolean,
  returnData: string,
  decode: () => unknown,
): { success: boolean; result: unknown; error: string | null; rawReturnData?: string } {
  if (!success) {
    return { success: false, result: null, error: "call failed" };
  }
  try {
    return { success: true, result: decode(), error: null };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return {
      success: false,
      result: null,
      error: `decode failed: ${message}`,
      rawReturnData: returnData,
    };
  }
}

function mapEventLogs(rows: unknown[]): Record<string, unknown>[] {
  return rows.map((row) => {
    const src = (row ?? {}) as Record<string, unknown>;
    const out: Record<string, unknown> = {};
    for (const key of EVENT_LOG_FIELDS) {
      if (key === "topics") {
        out.topics = Array.isArray(src.topics) ? src.topics : [];
      } else {
        const val = src[key];
        out[key] = val === undefined || val === null ? "" : String(val);
      }
    }
    return out;
  });
}

const RPC_REQUEST_TIMEOUT_MS = 8_000;

function isNonContractRpcError(err: unknown): boolean {
  if (err && typeof err === "object") {
    const e = err as { code?: string | number };
    if (e.code === "CALL_EXCEPTION" || e.code === "INVALID_ARGUMENT" || e.code === "BAD_DATA") {
      return false;
    }
  }
  return true;
}

function providerForUrl(url: string, chainId: number): JsonRpcProvider {
  const request = new FetchRequest(url);
  request.timeout = RPC_REQUEST_TIMEOUT_MS;
  return new JsonRpcProvider(request, chainId, { staticNetwork: true });
}

async function assertUrlChain(url: string, expected: number): Promise<void> {
  const res = await fetch(url, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "eth_chainId", params: [] }),
    signal: AbortSignal.timeout(RPC_REQUEST_TIMEOUT_MS),
  });
  if (!res.ok) throw new Error(`RPC HTTP ${res.status}`);
  const body = (await res.json()) as { result?: string; error?: { message?: string } };
  if (body.error) throw new Error(body.error.message || "RPC error");
  if (typeof body.result !== "string" && typeof body.result !== "number") {
    throw new Error("RPC eth_chainId returned no result");
  }
  const actual = typeof body.result === "number" ? body.result : Number(BigInt(body.result));
  if (actual !== expected) {
    throw new Error(`Wrong chainId: expected ${expected}, got ${actual}`);
  }
}

async function withChainRpcRetry<T>(
  chain: string,
  fn: (provider: JsonRpcProvider, url: string) => Promise<T>,
): Promise<T> {
  const { chainId, urls } = resolveEvmChain(chain);
  const errors: string[] = [];
  const started = Date.now();
  const budget = rpcFailoverBudgetMs();
  for (const url of urls) {
    if (!withinFailoverBudget(started, Date.now(), budget)) {
      errors.push(`failover budget ${budget}ms exceeded`);
      break;
    }
    try {
      await assertUrlChain(url, chainId);
      return await fn(providerForUrl(url, chainId), url);
    } catch (err) {
      if (!isNonContractRpcError(err)) throw err;
      errors.push(err instanceof Error ? err.message : String(err));
    }
  }
  throw new McpError(
    ErrorCode.InternalError,
    `RPC failed for ${chain} after ${errors.length} attempts: ${errors.join(" | ")}`,
  );
}


function getProvider(chain: string): JsonRpcProvider {
  const { chainId, urls } = resolveEvmChain(chain);
  return providerForUrl(urls[0], chainId);
}

function normalizeValue(value: unknown): unknown {
  if (typeof value === "bigint") return value.toString();
  if (Array.isArray(value)) return value.map(normalizeValue);
  if (value && typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value)) {
      if (!Number.isNaN(Number(k))) continue;
      out[k] = normalizeValue(v);
    }
    if (Object.keys(out).length > 0) return out;
    return String(value);
  }
  return value;
}

function hex32ToAddress(slotValue: string): string | null {
  if (!slotValue || slotValue === "0x") return null;
  const clean = slotValue.toLowerCase().replace(/^0x/, "");
  if (clean.length !== 64) return null;
  const addrHex = `0x${clean.slice(24)}`;
  if (/^0x0{40}$/.test(addrHex)) return null;
  return getAddress(addrHex);
}

function jsonResult(data: unknown) {
  return {
    content: [{ type: "text" as const, text: JSON.stringify(data, null, 2) }],
    structuredContent: data as Record<string, unknown>,
  };
}

function toolErrorResult(err: unknown) {
  const msg = err instanceof Error ? err.message : String(err);
  return { content: [{ type: "text" as const, text: msg }], isError: true as const };
}

export function formatNativeBalance(wei: bigint, decimals: number): string {
  return formatUnits(wei, decimals);
}

function safeFormatUnits(raw: string | bigint, decimals?: number | null): string | null {
  if (decimals === null || decimals === undefined) return null;
  try {
    return formatUnits(raw, decimals);
  } catch {
    return null;
  }
}

async function bestEffortRead<T>(fn: () => Promise<T>): Promise<T | null> {
  try {
    return await fn();
  } catch {
    return null;
  }
}

async function readVaultPosition(
  chain: string,
  receipt: ReturnType<typeof formatRpcReceipt>,
  account: string,
  vault: string,
  asset: string | null,
) {
  const exactBefore = receipt.transactionIndex === 0 && receipt.blockNumber != null && receipt.blockNumber > 0;
  const beforeTag = exactBefore ? `0x${(receipt.blockNumber as number - 1).toString(16)}` : null;
  const provider = getProvider(chain);
  const readUint = async (target: string, signature: string, name: string, args: unknown[]) => {
    if (!beforeTag) return null;
    return optionalUint(await bestEffortRead(() =>
      readContractFunction(chain, provider, target, [signature], name, args, beforeTag),
    ));
  };
  const sharesBefore = await readUint(vault, "function balanceOf(address) view returns (uint256)", "balanceOf", [account]);
  const assetBefore = asset
    ? await readUint(asset, "function balanceOf(address) view returns (uint256)", "balanceOf", [account])
    : null;
  const allowanceBefore = asset
    ? await readUint(asset, "function allowance(address,address) view returns (uint256)", "allowance", [account, vault])
    : null;
  let liabilityBefore: bigint | null = null;
  if (beforeTag) {
    const probes: [string, string, unknown[]][] = [
      ["function debtOf(address) view returns (uint256)", "debtOf", [account]],
      ["function borrowBalanceOf(address) view returns (uint256)", "borrowBalanceOf", [account]],
      ["function totalDebt() view returns (uint256)", "totalDebt", []],
    ];
    for (const [signature, name, args] of probes) {
      liabilityBefore = await readUint(vault, signature, name, args);
      if (liabilityBefore != null) break;
    }
  }
  const accounting = tokenAccounting(receipt.logs);
  const net = (token: string) => {
    const row = accounting.tokenBalanceChanges.find((change) =>
      change.token === token.toLowerCase() && change.address === account.toLowerCase(),
    );
    return row ? BigInt(row.net) : 0n;
  };
  const approval = collectApprovals(receipt.logs).findLast((row) => {
    if (row.owner !== account.toLowerCase()) return false;
    if (asset) return row.token === asset.toLowerCase() && row.spender === vault.toLowerCase();
    return row.token === vault.toLowerCase() || row.spender === vault.toLowerCase();
  });
  return vaultPositionDelta({
    exactBefore,
    sharesBefore,
    shareDelta: net(vault),
    assetBefore,
    assetDelta: asset ? net(asset) : null,
    allowanceBefore,
    allowanceAfter: approval ? BigInt(approval.value) : null,
    liabilityBefore,
  });
}

async function readSolvency(chain: string, address: string, blockTag: BlockTagInput, assetInput: string | null) {
  const provider = getProvider(chain);
  const readUint = (target: string, signature: string, name: string, args: unknown[]) =>
    bestEffortRead(() => readContractFunction(chain, provider, target, [signature], name, args, blockTag)).then(optionalUint);
  const assetView = assetInput ?? await bestEffortRead(() =>
    readContractFunction(chain, provider, address, ["function asset() view returns (address)"], "asset", [], blockTag),
  );
  const asset = typeof assetView === "string" && isAddress(assetView) ? getAddress(assetView) : null;
  const [cash, totalAssets, totalDebt, totalBorrows, outstandingDebt] = await Promise.all([
    asset ? readUint(asset, "function balanceOf(address) view returns (uint256)", "balanceOf", [address]) : Promise.resolve(null),
    readUint(address, "function totalAssets() view returns (uint256)", "totalAssets", []),
    readUint(address, "function totalDebt() view returns (uint256)", "totalDebt", []),
    readUint(address, "function totalBorrows() view returns (uint256)", "totalBorrows", []),
    readUint(address, "function outstandingDebt() view returns (uint256)", "outstandingDebt", []),
  ]);
  const debt = totalDebt ?? totalBorrows ?? outstandingDebt;
  const source = await verifiedSource(chain, address);
  const files = source.files.filter((file) => file.content.length > 0);
  const judgment = solvencyJudgment({
    cash,
    totalAssets,
    debt,
    sourceScanned: files.length > 0,
    omissions: files.length > 0 ? debtOmittedFromValuation(files) : [],
  });
  return {
    asset,
    cash: cash?.toString() ?? null,
    totalAssets: totalAssets?.toString() ?? null,
    debt: debt?.toString() ?? null,
    debtSource: totalDebt != null ? "totalDebt" : totalBorrows != null ? "totalBorrows" : outstandingDebt != null ? "outstandingDebt" : null,
    ...judgment,
    perTransactionDebt: "unresolved" as const,
    perTransactionReason: "Storage diffs do not name debt slots, so a debt cleared without repayment is not visible from the trace.",
  };
}

function optionalUint(value: unknown): bigint | null {
  if (value == null) return null;
  try {
    const parsed = BigInt(value.toString());
    return parsed >= 0n ? parsed : null;
  } catch {
    return null;
  }
}

function requireDecimal(value: string, label: string): bigint {
  if (!/^\d+$/.test(value)) throw new ToolError(`${label} must be a decimal integer`);
  return BigInt(value);
}

function requestedBlockTag(input: { blockTag?: BlockTagInput; blockNumber?: number }): BlockTagInput | undefined {
  if (input.blockTag !== undefined && input.blockNumber !== undefined) {
    throw new ToolError("Use either blockTag or blockNumber, not both");
  }
  return input.blockNumber ?? input.blockTag;
}

function parseBlockNumberTag(blockTag: BlockTagInput): number | null {
  if (typeof blockTag === "number") return blockTag;
  if (/^\d+$/.test(blockTag)) return Number(blockTag);
  if (/^0x[0-9a-f]+$/i.test(blockTag)) return Number(BigInt(blockTag));
  return null;
}

export type ResolvedLatestBlock = {
  blockNumber: number;
  blockHash: string | null;
  timestamp: number | null;
};


function expectedChainId(chain: string): number {
  return resolveEvmChain(chain).chainId;
}

function maxFutureBlockTimeSeconds(): number {
  const raw = process.env.EVM_MAX_FUTURE_BLOCK_TIME_SECONDS;
  if (raw === undefined || raw.trim() === "") return DEFAULT_MAX_FUTURE_BLOCK_TIME_SECONDS;
  const parsed = Number(raw);
  if (!Number.isInteger(parsed) || parsed < 0) {
    throw new McpError(
      ErrorCode.InvalidParams,
      `EVM_MAX_FUTURE_BLOCK_TIME_SECONDS must be a nonnegative integer, got: ${raw}`,
    );
  }
  return parsed;
}

async function assertProviderChain(provider: JsonRpcProvider, chain: string): Promise<void> {
  const actual = Number((await provider.getNetwork()).chainId);
  const expected = expectedChainId(chain);
  if (actual !== expected) {
    throw new Error(`Wrong chainId for ${chain}: expected ${expected}, got ${actual}`);
  }
}

function parseRpcBlockNumber(value: unknown): number {
  if (typeof value === "number") {
    if (!Number.isSafeInteger(value) || value < 0) throw new Error(`Invalid numeric block number: ${value}`);
    return value;
  }
  if (typeof value !== "string") throw new Error(`Invalid eth_blockNumber response type: ${typeof value}`);
  const n = value.startsWith("0x") ? BigInt(value) : BigInt(value);
  if (n > BigInt(Number.MAX_SAFE_INTEGER)) {
    throw new Error(`Block number exceeds Number.MAX_SAFE_INTEGER: ${n.toString()}`);
  }
  return Number(n);
}

async function getValidatedLatestBlockFromProvider(
  provider: JsonRpcProvider,
  chain: string,
): Promise<ResolvedLatestBlock> {
  await assertProviderChain(provider, chain);

  // Use eth_blockNumber for the numeric head, then fetch that exact block.
  // Do not trust provider.getBlock("latest") directly as the audit-block source.
  const head = parseRpcBlockNumber(await provider.send("eth_blockNumber", []));
  const block = await provider.getBlock(head);
  if (!block) throw new Error(`RPC reported latest block ${head}, but that block is not fetchable`);
  if (block.number !== head) {
    throw new Error(`RPC reported latest block ${head}, but fetched block.number=${block.number}`);
  }

  const now = Math.floor(Date.now() / 1000);
  if (block.timestamp > now + maxFutureBlockTimeSeconds()) {
    throw new Error(
      `RPC reported future-dated block ${head}: timestamp=${block.timestamp}, now=${now}`,
    );
  }

  return {
    blockNumber: head,
    blockHash: block.hash ?? null,
    timestamp: block.timestamp ?? null,
  };
}


function readRpcList(raw: string | undefined): string[] {
  if (!raw) return [];
  return raw
    .split(",")
    .map((url) => url.trim())
    .filter(Boolean);
}

/**
 * Resolve a slug, chainlist alias, numeric chain id, or built-in alias.
 * RPC priority: RPC_<chainId>, then every free chainlist https URL.
 * Reads try each URL in order and move to the next when that URL fails.
 */
export function resolveEvmChain(chain: string): { key: string; chainId: number; urls: string[] } {
  const normalized = chain.trim().toLowerCase();
  if (!normalized) {
    throw new McpError(ErrorCode.InvalidParams, "chain is required");
  }

  let chainId = CHAIN_ID_MAP[normalized];
  if (chainId === undefined && /^\d+$/.test(normalized)) {
    const parsed = Number(normalized);
    if (!Number.isSafeInteger(parsed) || parsed < 0) {
      throw new McpError(ErrorCode.InvalidParams, `Unsupported chain: ${chain}`);
    }
    chainId = parsed;
  }
  if (chainId === undefined) {
    chainId = lookupChainId(normalized);
  }
  if (chainId === undefined) {
    throw new McpError(ErrorCode.InvalidParams, `Unsupported chain: ${chain}`);
  }

  let urls = readRpcList(process.env[`RPC_${chainId}`]);
  if (urls.length === 0) urls = chainlistRpcUrls(chainId);
  if (urls.length === 0) {
    throw new McpError(
      ErrorCode.InternalError,
      `No RPC URL for chain ${chain} (${chainId}). Set RPC_${chainId}.`,
    );
  }
  return { key: String(chainId), chainId, urls };
}

function getProviderUrls(chain: string): string[] {
  return resolveEvmChain(chain).urls;
}

/**
 * Resolve the latest validated block for a supported EVM chain.
 *
 * Public https URLs are tried in tracking order. The first endpoint that
 * returns the expected chain id and a fetchable head is used.
 */
export async function getLatestBlock(chain: string): Promise<ResolvedLatestBlock> {
  const normalized = chain.trim().toLowerCase();
  if (!normalized) {
    throw new McpError(ErrorCode.InvalidParams, "chain is required");
  }
  return withChainRpcRetry(normalized, (provider) =>
    getValidatedLatestBlockFromProvider(provider, normalized),
  );
}

async function prepareReadBlock(
  chain: string,
  provider: JsonRpcProvider,
  input: { blockTag?: BlockTagInput; blockNumber?: number },
): Promise<{ blockTag: BlockTagInput; requestedBlockTag: BlockTagInput; blockNumber: number | null }> {
  const requested = requestedBlockTag(input) ?? "latest";
  const parsed = parseBlockNumberTag(requested);
  if (parsed !== null) {
    return { blockTag: parsed, requestedBlockTag: requested, blockNumber: parsed };
  }

  if (typeof requested === "string" && requested.toLowerCase() === "latest") {
    const latest = await getLatestBlock(chain);
    return { blockTag: latest.blockNumber, requestedBlockTag: requested, blockNumber: latest.blockNumber };
  }

  const block = await withChainRpcRetry(chain, (nextProvider) => nextProvider.getBlock(requested));
  if (typeof requested === "string" && requested.toLowerCase() === "pending") {
    return { blockTag: requested, requestedBlockTag: requested, blockNumber: block?.number ?? null };
  }
  if (block) {
    return { blockTag: block.number, requestedBlockTag: requested, blockNumber: block.number };
  }

  return { blockTag: requested, requestedBlockTag: requested, blockNumber: null };
}

async function readContractFunction(
  chain: string,
  provider: JsonRpcProvider,
  target: string,
  abi: string[],
  functionName: string,
  args: unknown[] | undefined,
  blockTag: BlockTagInput,
  from?: string,
): Promise<unknown> {
  const iface = new Interface(abi);
  const callData = iface.encodeFunctionData(functionName, args ?? []);
  const rawReturnData = await withChainRpcRetry(chain, (provider) =>
    provider.call({ to: target, data: callData, blockTag, from }),
  );
  const decoded = iface.decodeFunctionResult(functionName, rawReturnData);
  return decoded.length === 1 ? decoded[0] : decoded;
}

function requireTxHash(value: string): string {
  const hash = value.trim().toLowerCase();
  if (!/^0x[0-9a-f]{64}$/.test(hash)) {
    throw new ToolError("transaction hash must be 0x plus 64 hex characters");
  }
  return hash;
}

function toBlockTag(input: { blockTag?: BlockTagInput; blockNumber?: number }): string {
  const requested = requestedBlockTag(input) ?? "latest";
  if (typeof requested === "number") return `0x${requested.toString(16)}`;
  if (/^\d+$/.test(requested)) return `0x${BigInt(requested).toString(16)}`;
  return requested;
}

function toQuantity(value: string | number): string {
  return value.toString().startsWith("0x") ? value.toString() : `0x${BigInt(value).toString(16)}`;
}

function endpointHost(url: string): string {
  try {
    return new URL(url).host;
  } catch {
    return "unknown";
  }
}

function castBinary(): string {
  const fromEnv = process.env.CAST_BIN?.trim();
  if (fromEnv) return fromEnv;
  const foundry = "/root/.foundry/bin/cast";
  return existsSync(foundry) ? foundry : "cast";
}

function castRunTrace(rpcUrl: string, hash: string): Promise<unknown> {
  return new Promise((resolve, reject) => {
    const child = spawn(castBinary(), [
      "run",
      hash,
      "--rpc-url",
      rpcUrl,
      "--quick",
      "--json",
      "--color",
      "never",
    ], { stdio: ["ignore", "pipe", "pipe"] });
    const chunks: Buffer[] = [];
    let size = 0;
    let stderr = "";
    let settled = false;
    const finish = (err: Error | null, value?: unknown) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      if (err) reject(err);
      else resolve(value);
    };
    const timer = setTimeout(() => {
      child.kill("SIGKILL");
      finish(new Error("cast run timed out"));
    }, 20_000);
    child.stdout.on("data", (buf: Buffer) => {
      size += buf.length;
      if (size > 8_000_000) {
        child.kill("SIGKILL");
        finish(new Error("cast run output exceeded 8MB"));
        return;
      }
      chunks.push(buf);
    });
    child.stderr.on("data", (buf: Buffer) => {
      stderr = (stderr + buf.toString()).slice(0, 500);
    });
    child.on("error", (err) => finish(err));
    child.on("close", (code) => {
      if (code !== 0) {
        finish(new Error(`cast run exited ${code}: ${stderr}`));
        return;
      }
      try {
        finish(null, JSON.parse(Buffer.concat(chunks).toString("utf8")));
      } catch {
        finish(new Error("cast run did not return JSON"));
      }
    });
  });
}

async function sendOrNull(provider: JsonRpcProvider, method: string, params: unknown[]): Promise<unknown> {
  const result = await provider.send(method, params);
  if (result == null) throw new Error(`${method} returned no result`);
  return result;
}

function unsupportedHint(err: unknown, hint: string): Error {
  if (!isUnsupportedRpcMethod(err)) return err instanceof Error ? err : new Error(String(err));
  const message = err instanceof Error ? err.message : String(err);
  return new ToolError(`${hint} ${message}`);
}

const STATE_DIFF_HINT =
  "Public RPCs in this snapshot do not expose debug_traceTransaction or archive trace_replayTransaction. Set RPC_<chainId> to an archive endpoint that allows one of those methods.";

const SIMULATE_HINT =
  "eth_simulateV1 is not enabled on this RPC. This server does not start a local anvil fork; sequential calls run on the chain RPC and are not broadcast.";

export async function traceTransaction(chain: string, hash: string) {
  return withChainRpcRetry(chain, async (provider, url) => {
    try {
      const raw = await provider.send("debug_traceTransaction", [
        hash,
        { tracer: "callTracer", tracerConfig: { withLog: true } },
      ]);
      const formatted = formatCallTrace(raw);
      return { source: "debug_traceTransaction", logsScope: "frame" as const, logs: null, ...formatted };
    } catch (err) {
      if (!isUnsupportedRpcMethod(err)) throw err;
    }
    try {
      const raw = await provider.send("trace_replayTransaction", [hash, ["trace"]]);
      const formatted = formatCallTrace(raw);
      return { source: "trace_replayTransaction", logsScope: "frame" as const, logs: null, ...formatted };
    } catch (err) {
      if (!isUnsupportedRpcMethod(err)) throw err;
    }
    const raw = await castRunTrace(url, hash);
    const receipt = await provider.send("eth_getTransactionReceipt", [hash]);
    const formatted = formatCallTrace(raw);
    return {
      source: "cast_run",
      logsScope: "transaction" as const,
      logs: formatRpcReceipt(receipt ?? {}).logs,
      ...formatted,
    };
  });
}

export async function transactionStateDiff(chain: string, hash: string) {
  try {
    return await withChainRpcRetry(chain, async (provider) => {
      try {
        const raw = await provider.send("debug_traceTransaction", [
          hash,
          { tracer: "prestateTracer", tracerConfig: { diffMode: true } },
        ]);
        return { source: "prestateTracer", ...formatStateDiff(raw) };
      } catch (err) {
        if (!isUnsupportedRpcMethod(err)) throw err;
      }
      const raw = await provider.send("trace_replayTransaction", [hash, ["stateDiff"]]);
      return { source: "trace_replayTransaction", ...formatStateDiff(raw) };
    });
  } catch (err) {
    throw unsupportedHint(err, STATE_DIFF_HINT);
  }
}

type SourcifyBody = {
  match?: string | null;
  creationMatch?: string | null;
  runtimeMatch?: string | null;
  verifiedAt?: string | null;
  compilation?: {
    compilerVersion?: string;
    name?: string;
    compilerSettings?: { optimizer?: { enabled?: boolean; runs?: number }; evmVersion?: string };
  };
  proxyResolution?: { isProxy?: boolean; implementations?: { address?: string; name?: string }[] };
  stdJsonInput?: { sources?: Record<string, { content?: string }> };
};

async function fetchSourcify(chainId: number, address: string, includeSource: boolean): Promise<SourcifyBody | null> {
  const fields = includeSource ? "compilation,proxyResolution,stdJsonInput" : "compilation,proxyResolution";
  const url = `https://sourcify.dev/server/v2/contract/${chainId}/${address}?fields=${fields}`;
  const res = await fetch(url, { signal: AbortSignal.timeout(15_000) });
  if (res.status === 404) return null;
  if (!res.ok) throw new ToolError(`Sourcify HTTP ${res.status}`);
  return (await res.json()) as SourcifyBody;
}

export async function verifiedSource(chain: string, address: string) {
  const chainId = resolveEvmChain(chain).chainId;
  let row: Record<string, string> | null = null;
  let etherscanError: string | null = null;
  try {
    const result = await etherscanGet({
      chainid: String(chainId),
      module: "contract",
      action: "getsourcecode",
      address,
    });
    const first = Array.isArray(result) ? result[0] : null;
    if (first && typeof first === "object") row = first as Record<string, string>;
  } catch (err) {
    etherscanError = err instanceof Error ? err.message : String(err);
  }
  const sourcify = await fetchSourcify(chainId, address, !row?.SourceCode);
  return verifiedSourceResult(chainId, row, sourcify, etherscanError);
}

export function verifiedSourceResult(
  chainId: number,
  row: Record<string, string> | null,
  sourcify: SourcifyBody | null,
  etherscanError: string | null,
) {
  return { chainId, etherscanError, ...formatVerifiedSource(row, sourcify) };
}

async function probeOne(fn: () => Promise<unknown>): Promise<{ available: boolean; detail: string | null; kind: ReturnType<typeof classifyArchiveRead> }> {
  try {
    await fn();
    return { available: true, detail: null, kind: classifyArchiveRead(true, null) };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    const detail = message.slice(0, 240);
    return { available: false, detail, kind: classifyArchiveRead(false, detail) };
  }
}

export async function archiveProbe(chain: string) {
  return withChainRpcRetry(chain, async (provider, url) => {
    const head = parseRpcBlockNumber(await provider.send("eth_blockNumber", []));
    const historicalBlock = historicalProbeBlock(head);
    const tag = `0x${historicalBlock.toString(16)}`;
    const state = await probeOne(() => provider.send("eth_getBalance", ["0x0000000000000000000000000000000000000001", tag]));
    const code = await probeOne(() => provider.send("eth_getCode", ["0x0000000000000000000000000000000000000001", tag]));
    const receipts = await probeOne(async () => {
      let txHash: string | undefined;
      for (let offset = 0; offset < 20; offset++) {
        const blockTag = `0x${(historicalBlock + offset).toString(16)}`;
        const block = await provider.send("eth_getBlockByNumber", [blockTag, false]) as { transactions?: string[] } | null;
        txHash = block?.transactions?.find((tx) => typeof tx === "string");
        if (txHash) break;
      }
      if (!txHash) throw new Error("no transaction found within 20 blocks of the historical probe block");
      await sendOrNull(provider, "eth_getTransactionReceipt", [txHash]);
    });
    const tracing = await probeOne(async () => {
      const latest = await provider.send("eth_getBlockByNumber", ["latest", false]) as { transactions?: string[] } | null;
      const txHash = latest?.transactions?.find((tx) => typeof tx === "string");
      if (!txHash) throw new Error("latest block has no transaction to trace");
      try {
        await provider.send("debug_traceTransaction", [txHash, { tracer: "callTracer" }]);
      } catch (err) {
        if (!isUnsupportedRpcMethod(err)) throw err;
        await provider.send("trace_transaction", [txHash]);
      }
    });
    return {
      endpointHost: endpointHost(url),
      head,
      historicalBlock,
      state,
      code,
      receipts,
      tracing,
    };
  });
}

export async function archiveProbeAtBlock(chain: string, blockNumber: number, address: string) {
  const tag = `0x${blockNumber.toString(16)}`;
  return withChainRpcRetry(chain, async (provider, url) => {
    const code = await probeOne(() => provider.send("eth_getCode", [address, tag]));
    const storage = await probeOne(() => provider.send("eth_getStorageAt", [address, "0x0", tag]));
    let call = await probeOne(() => provider.send("eth_call", [{ to: address, data: "0x" }, tag]));
    if (!call.available && /execution reverted|CALL_EXCEPTION|require\(false\)/i.test(call.detail ?? "")) {
      call = { available: true, detail: "The node executed the call at this block and the contract reverted.", kind: "available" };
    }
    let trace = await probeOne(() => provider.send("debug_traceCall", [{ to: address, data: "0x" }, tag, { tracer: "callTracer" }]));
    if (!trace.available && trace.kind === "unsupported") {
      trace = await probeOne(() => provider.send("trace_call", [{ to: address, data: "0x" }, ["trace"], tag]));
    } else if (!trace.available && /execution reverted|CALL_EXCEPTION|require\(false\)/i.test(trace.detail ?? "")) {
      trace = { available: true, detail: "The node traced the call at this block and the contract reverted.", kind: "available" };
    }
    let head: number | null = null;
    try {
      head = parseRpcBlockNumber(await provider.send("eth_blockNumber", []));
    } catch {
      head = null;
    }
    let range = { low: 0, high: head ?? blockNumber, oldestAvailable: null as number | null, youngestMissing: null as number | null };
    let probesUsed = 0;
    if (head != null) {
      while (range.low <= range.high && probesUsed < 6) {
        const mid = Math.floor((range.low + range.high) / 2);
        probesUsed += 1;
        const sample = await probeOne(() => provider.send("eth_getCode", [address, `0x${mid.toString(16)}`]));
        if (sample.kind !== "available" && sample.kind !== "pruned" && sample.kind !== "absent") break;
        range = narrowArchiveBracket(range, mid, sample.kind === "available");
      }
    }
    return {
      endpointHost: endpointHost(url),
      blockNumber,
      address,
      code,
      storage,
      call,
      trace,
      blockRange: {
        head,
        oldestKnownAvailable: range.oldestAvailable,
        youngestKnownMissing: range.youngestMissing,
        probesUsed,
        rangeExact: head != null && range.low > range.high,
      },
    };
  });
}

function buildSimulationParams(input: z.infer<typeof SimulateInput>, blockTag: string): unknown[] {
  const calls = input.calls.map((call) => {
    const data = call.data ?? call.input ?? "0x";
    if (data.length > 100_000) throw new ToolError("call data exceeds 100000 characters");
    const row: Record<string, string> = { input: data };
    if (call.from) row.from = requireAddress(call.from, "from");
    if (call.to) row.to = requireAddress(call.to, "to");
    if (call.value != null) row.value = toQuantity(call.value);
    return row;
  });
  const stateOverrides: Record<string, Record<string, unknown>> = {};
  for (const override of input.stateOverrides ?? []) {
    const address = requireAddress(override.address, "state override address");
    const entry: Record<string, unknown> = {};
    if (override.balance != null) entry.balance = toQuantity(override.balance);
    if (override.nonce != null) entry.nonce = toQuantity(override.nonce);
    if (override.code != null) entry.code = override.code;
    if (override.stateDiff?.length) {
      const diff: Record<string, string> = {};
      for (const slot of override.stateDiff) {
        diff[slot.slot] = slot.value.startsWith("0x") ? slot.value : toQuantity(slot.value);
      }
      entry.stateDiff = diff;
    }
    stateOverrides[address] = entry;
  }
  return [{
    blockStateCalls: [{
      calls,
      ...(Object.keys(stateOverrides).length > 0 ? { stateOverrides } : {}),
    }],
    validation: false,
    traceTransfers: true,
    returnFullTransactions: false,
  }, blockTag];
}

function toSelector(signatureOrSelector: string): { name: string; selector: string } {
  const trimmed = signatureOrSelector.trim();
  if (/^0x[0-9a-fA-F]{8}$/.test(trimmed)) {
    return { name: trimmed.toLowerCase(), selector: trimmed.toLowerCase() };
  }
  return { name: trimmed, selector: id(trimmed).slice(0, 10) };
}

function encodeAuditCall(call: z.infer<typeof AuditCall>): { from?: string; to?: string; input: string; value?: string } {
  let input = call.data ?? "0x";
  if (call.abi && call.function) {
    input = new Interface(call.abi).encodeFunctionData(call.function, call.args ?? []);
  }
  if (input.length > 100_000) throw new ToolError("call data exceeds 100000 characters");
  const row: { from?: string; to?: string; input: string; value?: string } = { input };
  if (call.from) row.from = requireAddress(call.from, "from");
  if (call.to) row.to = requireAddress(call.to, "to");
  if (call.value != null) row.value = toQuantity(call.value);
  return row;
}

function balanceOfCall(token: string, account: string): { to: string; input: string } {
  return {
    to: requireAddress(token, "token"),
    input: `0x70a08231${requireAddress(account, "account").slice(2).toLowerCase().padStart(64, "0")}`,
  };
}

function uint256Return(data: string | null | undefined): string | null {
  if (!data || !/^0x[0-9a-fA-F]{64}$/.test(data)) return null;
  return BigInt(data).toString();
}

async function simulateCalls(chain: string, blockTag: string, calls: { from?: string; to?: string; input: string; value?: string }[], stateOverrides?: Record<string, Record<string, unknown>>) {
  const params = [{
    blockStateCalls: [{
      calls,
      ...(stateOverrides && Object.keys(stateOverrides).length > 0 ? { stateOverrides } : {}),
    }],
    validation: false,
    traceTransfers: true,
    returnFullTransactions: false,
  }, blockTag];
  try {
    const raw = await withChainRpcRetry(chain, (provider) => provider.send("eth_simulateV1", params));
    return formatSimulation(raw);
  } catch (err) {
    throw unsupportedHint(err, SIMULATE_HINT);
  }
}

const readOnly = { 
  readOnlyHint: true as const};

export function registerEvmTools(server: McpServer) {
  server.registerTool(
    "evm_latest_block",
    {
      description: "Get the latest validated block for a supported EVM chain.",
      inputSchema: {
        chain: z.string().describe(CHAIN_PARAM_DESCRIPTION),
      },
      annotations: readOnly,
    },
    async (args) => {
      try {
        const input = LatestBlockInput.parse(args);
        const chain = input.chain.trim().toLowerCase();
        const latest = await getLatestBlock(chain);
        return jsonResult({
          ok: true,
          chain,
          ...latest,
        });
      } catch (err) {
        return toolErrorResult(err);
      }
    },
  );

  server.registerTool(
    "evm_multicall",
    {
      description: "Batch read-only smart contract calls on an EVM chain using Multicall3.",
      inputSchema: {
        chain: z.string().describe(CHAIN_PARAM_DESCRIPTION),
        ...blockInputSchema,
        calls: z
          .array(
            z.object({
              label: z.string().optional(),
              target: z.string(),
              abi: z.array(z.string()),
              function: z.string(),
              args: z.array(z.unknown()).optional(),
              allowFailure: z.boolean().optional(),
            }),
          )
          .min(1),
      },
      annotations: readOnly,
    },
    async (args) => {
      try {
        const input = MulticallInput.parse(args);
        const chain = input.chain.toLowerCase();
        const provider = getProvider(chain);
        const readBlock = await prepareReadBlock(chain, provider, input);
        const multicallAddress = MULTICALL3_ADDRESS;

        const calls = input.calls.map((c) => {
          const target = requireAddress(c.target, "target");
          const iface = new Interface(c.abi);
          return {
            label: c.label ?? null,
            target,
            function: c.function,
            abi: c.abi,
            args: c.args ?? [],
            allowFailure: c.allowFailure ?? false,
            callData: iface.encodeFunctionData(c.function, c.args ?? []),
          };
        });

        const multicallIface = new Interface(MULTICALL3_ABI);
        const multicallData = multicallIface.encodeFunctionData("aggregate3", [
          calls.map((c) => ({
            target: c.target,
            allowFailure: c.allowFailure,
            callData: c.callData,
          })),
        ]);
        const multicallReturnData = await withChainRpcRetry(chain, (provider) =>
          provider.call({
            to: multicallAddress,
            data: multicallData,
            blockTag: readBlock.blockTag,
          }),
        );
        const [rawResults] = multicallIface.decodeFunctionResult("aggregate3", multicallReturnData);

        const results = rawResults.map(
          (r: { success: boolean; returnData: string }, i: number) => {
            const spec = calls[i];
            const iface = new Interface(spec.abi);
            const settled = settleMulticallReturn(r.success, r.returnData, () => {
              const decoded = iface.decodeFunctionResult(spec.function, r.returnData);
              return decoded.length === 1
                ? normalizeValue(decoded[0])
                : Array.from(decoded).map(normalizeValue);
            });
            return {
              index: i,
              label: spec.label,
              target: spec.target,
              function: spec.function,
              ...settled,
            };
          },
        );

        return jsonResult({
          ok: true,
          chain,
          blockNumber: readBlock.blockNumber,
          blockTag: readBlock.requestedBlockTag,
          multicall: multicallAddress,
          results,
        });
      } catch (err) {
        return toolErrorResult(err);
      }
    },
  );

  server.registerTool(
    "evm_native_balance",
    {
      description: "Read the native coin balance of an address. wei is the raw amount. The formatted amount uses that chain's native decimals.",
      inputSchema: {
        chain: z.string().describe(CHAIN_PARAM_DESCRIPTION),
        address: z.string().describe("Wallet address (0x…)"),
        ...blockInputSchema,
      },
      annotations: readOnly,
    },
    async (args) => {
      try {
        const input = NativeBalanceInput.parse(args);
        const chain = input.chain.toLowerCase();
        const provider = getProvider(chain);
        const readBlock = await prepareReadBlock(chain, provider, input);
        const address = requireAddress(input.address, "address");
        const balance = await withChainRpcRetry(chain, (provider) =>
          provider.getBalance(address, readBlock.blockTag),
        );
        const nativeDecimals = nativeCurrencyDecimals(resolveEvmChain(chain).chainId);
        const nativeFormatted = formatNativeBalance(balance, nativeDecimals);
        return jsonResult({
          ok: true,
          chain,
          blockNumber: readBlock.blockNumber,
          blockTag: readBlock.requestedBlockTag,
          address,
          wei: balance.toString(),
          nativeDecimals,
          nativeFormatted,
          etherFormatted: nativeFormatted,
        });
      } catch (err) {
        return toolErrorResult(err);
      }
    },
  );

  function ethCallStateOverrides(overrides: { address: string; balance?: string; nonce?: number; code?: string; stateDiff?: { slot: string; value: string }[] }[] | undefined) {
    if (!overrides?.length) return null;
    const state: Record<string, Record<string, unknown>> = {};
    for (const override of overrides) {
      const address = requireAddress(override.address, "state override address");
      const entry: Record<string, unknown> = {};
      if (override.balance != null) entry.balance = toQuantity(override.balance);
      if (override.nonce != null) entry.nonce = toQuantity(override.nonce);
      if (override.code != null) entry.code = override.code;
      if (override.stateDiff?.length) {
        const diff: Record<string, string> = {};
        for (const slot of override.stateDiff) diff[slot.slot] = slot.value.startsWith("0x") ? slot.value : toQuantity(slot.value);
        entry.stateDiff = diff;
      }
      state[address] = entry;
    }
    return state;
  }

  async function overriddenContractCall(
    chain: string,
    target: string,
    abi: string[],
    functionName: string,
    args: unknown[] | undefined,
    blockTag: string,
    from: string | undefined,
    overrides: Record<string, Record<string, unknown>>,
  ) {
    const iface = new Interface(abi);
    const data = iface.encodeFunctionData(functionName, args ?? []);
    const raw = await withChainRpcRetry(chain, (provider) => provider.send("eth_call", [
      { to: target, data, ...(from ? { from } : {}) },
      blockTag,
      overrides,
    ]));
    if (typeof raw !== "string") throw new ToolError("eth_call did not return data");
    const decoded = iface.decodeFunctionResult(functionName, raw);
    return decoded.length === 1 ? decoded[0] : decoded;
  }

  const readEvmCall = async (args: {
    chain: string;
    target: string;
    abi: string[];
    function: string;
    args?: unknown[];
    from?: string;
    blockTag?: string | number;
    blockNumber?: number;
  }) => {
    try {
      const input = EvmCallInput.parse(args);
      const chain = input.chain.toLowerCase();
      const provider = getProvider(chain);
      const readBlock = await prepareReadBlock(chain, provider, input);
      const target = requireAddress(input.target, "target");
      const from = input.from ? requireAddress(input.from, "from") : undefined;
      const overrides = ethCallStateOverrides(input.stateOverrides);
      const result = overrides
        ? await overriddenContractCall(chain, target, input.abi, input.function, input.args, toBlockTag(input), from, overrides)
        : await readContractFunction(
          chain,
          provider,
          target,
          input.abi,
          input.function,
          input.args,
          readBlock.blockTag,
          from,
        );
      return jsonResult({
        ok: true,
        chain,
        blockNumber: readBlock.blockNumber,
        blockTag: readBlock.requestedBlockTag,
        target,
        from: from ?? null,
        stateOverridden: overrides != null,
        function: input.function,
        args: input.args ?? [],
        result: normalizeValue(result),
      });
    } catch (err) {
      return toolErrorResult(err);
    }
  };
  const readEvmCallAs = async (args: { from?: string }) => {
    if (!args.from) return toolErrorResult(new ToolError("from is required"));
    return readEvmCall(args as Parameters<typeof readEvmCall>[0]);
  };

  server.registerTool(
    "evm_call",
    {
      description: "Execute one read-only contract call. Pass from to set the caller. Pass stateOverrides to set balance, nonce, code, or storage for that call. The override is the eth_call state-override parameter and is not applied when omitted. Nothing is broadcast.",
      inputSchema: {
        chain: z.string().describe(CHAIN_PARAM_DESCRIPTION),
        target: z.string(),
        abi: z.array(z.string()),
        function: z.string(),
        args: z.array(z.unknown()).optional(),
        from: z.string().optional().describe("Simulated caller. eth_call does not require this account to sign."),
        stateOverrides: z.array(z.object({
          address: z.string(),
          balance: z.string().optional(),
          nonce: z.number().int().nonnegative().optional(),
          code: z.string().optional(),
          stateDiff: z.array(z.object({ slot: z.string(), value: z.string() })).max(8).optional(),
        })).max(4).optional().describe("eth_call state override. At most 4 accounts and 8 slots each."),
        ...blockInputSchema,
      },
      annotations: readOnly,
    },
    readEvmCall,
  );

  server.registerTool(
    "evm_call_as",
    {
      description: "Read-only eth_call at a block with an explicit from address. The from address is simulated and does not sign. Nothing is broadcast.",
      inputSchema: {
        chain: z.string().describe(CHAIN_PARAM_DESCRIPTION),
        target: z.string(),
        abi: z.array(z.string()),
        function: z.string(),
        args: z.array(z.unknown()).optional(),
        from: z.string().describe("Simulated caller"),
        ...blockInputSchema,
      },
      annotations: readOnly,
    },
    readEvmCallAs,
  );

  server.registerTool(
    "evm_proxy_slots",
    {
      description: "Read EIP-1967 implementation/admin/beacon slots for a proxy-like contract.",
      inputSchema: {
        chain: z.string().describe(CHAIN_PARAM_DESCRIPTION),
        address: z.string(),
        ...blockInputSchema,
      },
      annotations: readOnly,
    },
    async (args) => {
      try {
        const input = ProxySlotsInput.parse(args);
        const chain = input.chain.toLowerCase();
        const provider = getProvider(chain);
        const readBlock = await prepareReadBlock(chain, provider, input);
        const address = requireAddress(input.address, "address");
        const [implSlot, adminSlot, beaconSlot, code] = await Promise.all([
          withChainRpcRetry(chain, (provider) =>
            provider.getStorage(address, EIP1967_IMPLEMENTATION_SLOT, readBlock.blockTag),
          ),
          withChainRpcRetry(chain, (provider) =>
            provider.getStorage(address, EIP1967_ADMIN_SLOT, readBlock.blockTag),
          ),
          withChainRpcRetry(chain, (provider) =>
            provider.getStorage(address, EIP1967_BEACON_SLOT, readBlock.blockTag),
          ),
          withChainRpcRetry(chain, (provider) => provider.getCode(address, readBlock.blockTag)),
        ]);
        return jsonResult({
          ok: true,
          chain,
          blockNumber: readBlock.blockNumber,
          blockTag: readBlock.requestedBlockTag,
          address,
          hasCode: code !== "0x",
          implementationSlot: EIP1967_IMPLEMENTATION_SLOT,
          adminSlot: EIP1967_ADMIN_SLOT,
          beaconSlot: EIP1967_BEACON_SLOT,
          implementationRaw: implSlot,
          adminRaw: adminSlot,
          beaconRaw: beaconSlot,
          implementation: hex32ToAddress(implSlot),
          admin: hex32ToAddress(adminSlot),
          beacon: hex32ToAddress(beaconSlot),
        });
      } catch (err) {
        return toolErrorResult(err);
      }
    },
  );

  server.registerTool(
    "evm_resolve_proxy",
    {
      description:
        "Resolve EIP-1967, EIP-1822, EIP-1167, and beacon implementation targets at a block. Pass customSlots to read extra 32-byte implementation slots. Slots you do not pass are not scanned. Nothing is broadcast.",
      inputSchema: {
        chain: z.string().describe(CHAIN_PARAM_DESCRIPTION),
        address: z.string().describe("Proxy address"),
        customSlots: z.array(z.string()).max(4).optional().describe("Extra 32-byte storage slots to read as addresses"),
        ...blockInputSchema,
      },
      annotations: readOnly,
    },
    async (args) => {
      try {
        const input = z.object({
          chain: z.string(),
          address: z.string(),
          customSlots: z.array(z.string()).max(4).optional(),
          blockTag: z.union([z.string(), z.number()]).optional(),
          blockNumber: z.number().int().nonnegative().optional(),
        }).parse(args);
        const chain = input.chain.toLowerCase();
        const address = requireAddress(input.address, "address");
        const customSlots = (input.customSlots ?? []).map((slot) => {
          if (!/^0x[0-9a-fA-F]{64}$/.test(slot)) throw new ToolError("custom slot must be a 32-byte hex value");
          return slot.toLowerCase();
        });
        const provider = getProvider(chain);
        const readBlock = await prepareReadBlock(chain, provider, input);
        const [implSlot, beaconSlot, eip1822Slot, bytecode, ...customRaw] = await Promise.all([
          withChainRpcRetry(chain, (rpc) => rpc.getStorage(address, EIP1967_IMPLEMENTATION_SLOT, readBlock.blockTag)),
          withChainRpcRetry(chain, (rpc) => rpc.getStorage(address, EIP1967_BEACON_SLOT, readBlock.blockTag)),
          withChainRpcRetry(chain, (rpc) => rpc.getStorage(address, EIP1822_PROXIABLE_SLOT, readBlock.blockTag)),
          withChainRpcRetry(chain, (rpc) => rpc.getCode(address, readBlock.blockTag)),
          ...customSlots.map((slot) => withChainRpcRetry(chain, (rpc) => rpc.getStorage(address, slot, readBlock.blockTag))),
        ]);
        const beacon = hex32ToAddress(beaconSlot);
        const beaconImplementation = beacon
          ? await bestEffortRead(() => readContractFunction(
            chain,
            provider,
            beacon,
            ["function implementation() view returns (address)"],
            "implementation",
            [],
            readBlock.blockTag,
          ))
          : null;
        const code = typeof bytecode === "string" ? bytecode : "0x";
        const resolved = resolveProxyCandidates({
          eip1967: hex32ToAddress(implSlot),
          eip1822: hex32ToAddress(eip1822Slot),
          eip1167: minimalProxyTarget(code),
          beaconImplementation: typeof beaconImplementation === "string" ? beaconImplementation : null,
          custom: customSlots.map((slot, index) => ({ slot, address: hex32ToAddress(String(customRaw[index] ?? "0x")) })),
        });
        return jsonResult({
          ok: true,
          chain,
          address,
          blockNumber: readBlock.blockNumber,
          beacon,
          ...runtimeCodeContext(code, resolved.implementation),
          ...resolved,
        });
      } catch (err) {
        return toolErrorResult(err);
      }
    },
  );

  server.registerTool(
    "evm_resolve_execution_targets",
    {
      description:
        "Find DELEGATECALL targets that are not the EIP-1967 implementation. Pass address to read EIP-1967, an EIP-1167 clone, and a PUSH20 address left on the stack for DELEGATECALL. Pass hash to classify each DELEGATECALL in that transaction. Beacon implementation() is treated as EIP-1967. Arbitrary computed targets are visible only in a trace. Nothing is broadcast.",
      inputSchema: {
        chain: z.string().describe(CHAIN_PARAM_DESCRIPTION),
        address: z.string().optional().describe("Contract whose bytecode and proxy slots are read"),
        hash: z.string().optional().describe("Transaction whose DELEGATECALL edges are classified"),
        ...blockInputSchema,
      },
      annotations: readOnly,
    },
    async (args) => {
      try {
        const input = z.object({
          chain: z.string(),
          address: z.string().optional(),
          hash: z.string().optional(),
          blockTag: z.union([z.string(), z.number()]).optional(),
          blockNumber: z.number().int().nonnegative().optional(),
        }).parse(args);
        if ((input.address == null) === (input.hash == null)) {
          throw new ToolError("Pass either address or hash");
        }
        const chain = input.chain.toLowerCase();
        if (input.hash) {
          const hash = requireTxHash(input.hash);
          const [traced, receiptRaw] = await Promise.all([
            traceTransaction(chain, hash),
            withChainRpcRetry(chain, (provider) => sendOrNull(provider, "eth_getTransactionReceipt", [hash])),
          ]);
          const receipt = formatRpcReceipt(receiptRaw);
          const edges = delegatecallEdges(traced.root);
          const blockTag = receipt.blockNumber == null ? "latest" : `0x${receipt.blockNumber.toString(16)}`;
          const proxies = [...new Set(edges.map((edge) => edge.from?.toLowerCase()).filter((proxy): proxy is string => Boolean(proxy)))].slice(0, 16);
          const implementations = await Promise.all(proxies.map(async (proxy) => {
            const slot = await withChainRpcRetry(chain, (provider) => provider.getStorage(proxy, EIP1967_IMPLEMENTATION_SLOT, blockTag));
            return { proxy, implementation: hex32ToAddress(slot) };
          }));
          const classified = classifyDelegateTargets(edges, implementations);
          return jsonResult({
            ok: true,
            chain,
            mode: "trace",
            hash,
            blockNumber: receipt.blockNumber,
            source: traced.source,
            edges: classified,
            custom: classified.filter((edge) => edge.relationship === "custom"),
          });
        }
        const provider = getProvider(chain);
        const readBlock = await prepareReadBlock(chain, provider, input);
        const address = requireAddress(input.address ?? "", "address");
        const [implSlot, beaconSlot, bytecode] = await Promise.all([
          withChainRpcRetry(chain, (rpc) => rpc.getStorage(address, EIP1967_IMPLEMENTATION_SLOT, readBlock.blockTag)),
          withChainRpcRetry(chain, (rpc) => rpc.getStorage(address, EIP1967_BEACON_SLOT, readBlock.blockTag)),
          withChainRpcRetry(chain, (rpc) => rpc.send("eth_getCode", [address, readBlock.blockTag])),
        ]);
        const implementation = hex32ToAddress(implSlot);
        const beacon = hex32ToAddress(beaconSlot);
        const beaconImplementation = beacon
          ? await bestEffortRead(() => readContractFunction(chain, provider, beacon, ["function implementation() view returns (address)"], "implementation", [], readBlock.blockTag))
          : null;
        const declared = implementation ?? (typeof beaconImplementation === "string" ? beaconImplementation : null);
        const code = typeof bytecode === "string" ? bytecode : "0x";
        const targets = classifyCodeTargets(code, declared);
        return jsonResult({
          ok: true,
          chain,
          mode: "bytecode",
          address,
          blockNumber: readBlock.blockNumber,
          blockTag: readBlock.requestedBlockTag,
          eip1967: {
            implementation,
            beacon,
            beaconImplementation: typeof beaconImplementation === "string" ? beaconImplementation : null,
          },
          targets,
          custom: targets.filter((target) => target.relationship === "custom"),
        });
      } catch (err) {
        return toolErrorResult(err);
      }
    },
  );

  server.registerTool(
    "evm_storage_at",
    {
      title: "Read EVM storage",
      description: "Read a raw storage slot from an address on an EVM chain.",
      inputSchema: {
        chain: z.string().describe(CHAIN_PARAM_DESCRIPTION),
        address: z.string(),
        slot: z.string(),
        ...blockInputSchema,
      },
      annotations: readOnly,
    },
    async (args) => {
      try {
        const input = StorageAtInput.parse(args);
        const chain = input.chain.toLowerCase();
        const provider = getProvider(chain);
        const readBlock = await prepareReadBlock(chain, provider, input);
        const address = requireAddress(input.address, "address");
        const value = await withChainRpcRetry(chain, (provider) =>
          provider.getStorage(address, input.slot, readBlock.blockTag),
        );
        return jsonResult({
          ok: true,
          chain,
          blockNumber: readBlock.blockNumber,
          address,
          slot: input.slot,
          blockTag: readBlock.requestedBlockTag,
          value,
        });
      } catch (err) {
        return toolErrorResult(err);
      }
    },
  );

  server.registerTool(
    "evm_logs",
    {
      description:
        "Read logs with address/topics filters on an EVM chain. Requires fromBlock and toBlock within 2000 blocks, or a single blockTag/blockNumber.",
      inputSchema: {
        chain: z.string().describe(CHAIN_PARAM_DESCRIPTION),
        ...blockInputSchema,
        address: z.union([z.string(), z.array(z.string())]).optional(),
        topics: z
          .array(z.union([z.string(), z.array(z.string()), z.null()]))
          .optional(),
        fromBlock: z.union([z.string(), z.number()]).optional(),
        toBlock: z.union([z.string(), z.number()]).optional(),
        limit: z.number().int().positive().max(5000).optional(),
      },
      annotations: readOnly,
    },
    async (args) => {
      try {
        const input = LogsInput.parse(args);
        assertBoundedLogQuery(input);
        const chain = input.chain.toLowerCase();
        const provider = getProvider(chain);
        const readBlock = await prepareReadBlock(chain, provider, input);
        const hasSingleBlockFilter =
          requestedBlockTag(input) !== undefined &&
          input.fromBlock === undefined &&
          input.toBlock === undefined;

        const filter: Record<string, unknown> = {};
        if (input.address) {
          filter.address = Array.isArray(input.address)
            ? input.address.map((a) => requireAddress(a, "address"))
            : requireAddress(input.address, "address");
        }
        if (input.topics) filter.topics = input.topics;
        if (input.fromBlock !== undefined) filter.fromBlock = input.fromBlock;
        else if (hasSingleBlockFilter) filter.fromBlock = readBlock.blockTag;
        if (input.toBlock !== undefined) filter.toBlock = input.toBlock;
        else if (hasSingleBlockFilter) filter.toBlock = readBlock.blockTag;

        const logs = await withChainRpcRetry(chain, (provider) => provider.getLogs(filter));
        const limit = input.limit ?? 1000;
        const trimmed = logs.slice(0, limit).map((log) => ({
          address: log.address,
          blockNumber: log.blockNumber,
          transactionHash: log.transactionHash,
          transactionIndex: log.transactionIndex,
          index: log.index,
          removed: log.removed,
          data: log.data,
          topics: log.topics,
        }));

        return jsonResult({
          ok: true,
          chain,
          blockNumber: readBlock.blockNumber,
          blockTag: readBlock.requestedBlockTag,
          returned: trimmed.length,
          totalMatched: logs.length,
          truncated: logs.length > limit,
          logs: trimmed,
        });
      } catch (err) {
        return toolErrorResult(err);
      }
    },
  );

  server.registerTool(
    "erc20_metadata",
    {
      description: "Read common ERC-20 metadata and total supply.",
      inputSchema: {
        chain: z.string().describe(CHAIN_PARAM_DESCRIPTION),
        token: z.string(),
        ...blockInputSchema,
      },
      annotations: readOnly,
    },
    async (args) => {
      try {
        const input = Erc20MetadataInput.parse(args);
        const chain = input.chain.toLowerCase();
        const provider = getProvider(chain);
        const readBlock = await prepareReadBlock(chain, provider, input);
        const token = requireAddress(input.token, "token");
        const [nameOut, symbolOut, decimalsOut, totalSupplyOut] = await Promise.all([
          bestEffortRead(() =>
            readContractFunction(chain, provider, token, ERC20_METADATA_ABI, "name", [], readBlock.blockTag),
          ),
          bestEffortRead(() =>
            readContractFunction(chain, provider, token, ERC20_METADATA_ABI, "symbol", [], readBlock.blockTag),
          ),
          bestEffortRead(() =>
            readContractFunction(chain, provider, token, ERC20_METADATA_ABI, "decimals", [], readBlock.blockTag),
          ),
          bestEffortRead(() =>
            readContractFunction(chain, provider, token, ERC20_METADATA_ABI, "totalSupply", [], readBlock.blockTag),
          ),
        ]);
        const decimals = decimalsOut === null ? null : Number(decimalsOut);
        return jsonResult({
          ok: true,
          chain,
          blockNumber: readBlock.blockNumber,
          blockTag: readBlock.requestedBlockTag,
          token,
          name: nameOut,
          symbol: symbolOut,
          decimals,
          totalSupplyRaw: totalSupplyOut?.toString?.() ?? null,
          totalSupplyFormatted:
            totalSupplyOut !== null ? safeFormatUnits(totalSupplyOut as string | bigint, decimals) : null,
        });
      } catch (err) {
        return toolErrorResult(err);
      }
    },
  );

  server.registerTool(
    "pair_reserves",
    {
      description: "Read Uniswap V2 style reserves, token addresses, and LP supply.",
      inputSchema: {
        chain: z.string().describe(CHAIN_PARAM_DESCRIPTION),
        pair: z.string(),
        token0Decimals: z.number().int().min(0).max(255).optional(),
        token1Decimals: z.number().int().min(0).max(255).optional(),
        ...blockInputSchema,
      },
      annotations: readOnly,
    },
    async (args) => {
      try {
        const input = PairReservesInput.parse(args);
        const chain = input.chain.toLowerCase();
        const provider = getProvider(chain);
        const readBlock = await prepareReadBlock(chain, provider, input);
        const pair = requireAddress(input.pair, "pair");

        const [reservesRaw, token0, token1, totalSupply] = await Promise.all([
          readContractFunction(chain, provider, pair, UNISWAP_V2_PAIR_ABI, "getReserves", [], readBlock.blockTag),
          readContractFunction(chain, provider, pair, UNISWAP_V2_PAIR_ABI, "token0", [], readBlock.blockTag),
          readContractFunction(chain, provider, pair, UNISWAP_V2_PAIR_ABI, "token1", [], readBlock.blockTag),
          bestEffortRead(() =>
            readContractFunction(chain, provider, pair, UNISWAP_V2_PAIR_ABI, "totalSupply", [], readBlock.blockTag),
          ),
        ]);
        const reserves = reservesRaw as {
          reserve0: bigint;
          reserve1: bigint;
          blockTimestampLast: bigint;
        };

        return jsonResult({
          ok: true,
          chain,
          blockNumber: readBlock.blockNumber,
          blockTag: readBlock.requestedBlockTag,
          pair,
          token0,
          token1,
          reserve0Raw: reserves.reserve0.toString(),
          reserve1Raw: reserves.reserve1.toString(),
          reserve0Formatted:
            input.token0Decimals !== undefined
              ? safeFormatUnits(reserves.reserve0, input.token0Decimals)
              : null,
          reserve1Formatted:
            input.token1Decimals !== undefined
              ? safeFormatUnits(reserves.reserve1, input.token1Decimals)
              : null,
          blockTimestampLast: Number(reserves.blockTimestampLast),
          totalSupplyRaw: totalSupply?.toString?.() ?? null,
        });
      } catch (err) {
        return toolErrorResult(err);
      }
    },
  );

  server.registerTool(
    "evm_get_pool_state",
    {
      description:
        "At one block, read a Uniswap V2 pair's reserves and token balances, or a Uniswap V4 pool's price, liquidity, and the amounts the active liquidity can pay before the price leaves the current tick. Pass pair for V2. Pass manager with poolId, or with currency0, currency1, fee, tickSpacing, and hooks, for V4. The V4 payout does not cross a tick and does not include fees. Nothing is broadcast.",
      inputSchema: {
        chain: z.string().describe(CHAIN_PARAM_DESCRIPTION),
        pair: z.string().optional().describe("Uniswap V2 pair address"),
        manager: z.string().optional().describe("Uniswap V4 PoolManager"),
        poolId: z.string().optional().describe("V4 pool id, 0x plus 64 hex characters"),
        currency0: z.string().optional().describe("V4 currency0. Must sort below currency1 for the canonical pool"),
        currency1: z.string().optional(),
        fee: z.number().int().nonnegative().max(1_000_000).optional(),
        tickSpacing: z.number().int().min(-32768).max(32767).optional(),
        hooks: z.string().optional(),
        token0Decimals: z.number().int().nonnegative().max(36).optional(),
        token1Decimals: z.number().int().nonnegative().max(36).optional(),
        ...blockInputSchema,
      },
      annotations: readOnly,
    },
    async (args) => {
      try {
        const input = z.object({
          chain: z.string(),
          pair: z.string().optional(),
          manager: z.string().optional(),
          poolId: z.string().optional(),
          currency0: z.string().optional(),
          currency1: z.string().optional(),
          fee: z.number().int().nonnegative().max(1_000_000).optional(),
          tickSpacing: z.number().int().min(-32768).max(32767).optional(),
          hooks: z.string().optional(),
          token0Decimals: z.number().int().nonnegative().max(36).optional(),
          token1Decimals: z.number().int().nonnegative().max(36).optional(),
          blockTag: z.union([z.string(), z.number()]).optional(),
          blockNumber: z.number().int().nonnegative().optional(),
        }).parse(args);
        const chain = input.chain.toLowerCase();
        const provider = getProvider(chain);
        const readBlock = await prepareReadBlock(chain, provider, input);
        if (input.manager) {
          const manager = requireAddress(input.manager, "manager");
          let poolId = input.poolId?.toLowerCase() ?? null;
          if (poolId && !/^0x[0-9a-f]{64}$/.test(poolId)) throw new ToolError("poolId must be 0x plus 64 hex characters");
          const keyReady = input.currency0 && input.currency1 && input.fee != null && input.tickSpacing != null && input.hooks;
          let key = null;
          if (keyReady) {
            const currency0 = requireAddress(input.currency0 ?? "", "currency0");
            const currency1 = requireAddress(input.currency1 ?? "", "currency1");
            const hooks = requireAddress(input.hooks ?? "", "hooks");
            const computed = v4PoolId({ currency0, currency1, fee: input.fee ?? 0, tickSpacing: input.tickSpacing ?? 0, hooks }).toLowerCase();
            if (poolId && poolId !== computed) throw new ToolError("poolId does not match the pool key");
            poolId = computed;
            key = { currency0, currency1, fee: input.fee, tickSpacing: input.tickSpacing, hooks, ordered: BigInt(currency0) < BigInt(currency1) };
          }
          if (!poolId) throw new ToolError("A V4 read needs poolId or currency0, currency1, fee, tickSpacing, and hooks");
          const stateSlot = v4PoolStateSlot(poolId);
          const liquiditySlot = `0x${(BigInt(stateSlot) + 3n).toString(16).padStart(64, "0")}`;
          const extsload = ["function extsload(bytes32 slot) view returns (bytes32)"];
          const [slot0Raw, liquidityRaw] = await Promise.all([
            readContractFunction(chain, provider, manager, extsload, "extsload", [stateSlot], readBlock.blockTag),
            readContractFunction(chain, provider, manager, extsload, "extsload", [liquiditySlot], readBlock.blockTag),
          ]);
          const slot0 = decodeV4Slot0(String(slot0Raw));
          const liquidity = decodeV4Liquidity(String(liquidityRaw));
          let priceToken1PerToken0: string | null = null;
          if (input.token0Decimals != null && input.token1Decimals != null && slot0.initialized) {
            const scaled = slot0.sqrtPriceX96 * slot0.sqrtPriceX96 * 10n ** BigInt(input.token0Decimals + 18) / ((1n << 192n) * 10n ** BigInt(input.token1Decimals));
            const whole = scaled / 10n ** 18n;
            const fraction = (scaled % 10n ** 18n).toString().padStart(18, "0").replace(/0+$/, "");
            priceToken1PerToken0 = fraction.length === 0 ? whole.toString() : `${whole}.${fraction}`;
          }
          return jsonResult({
            ok: true,
            chain,
            blockNumber: readBlock.blockNumber,
            kind: "uniswap-v4",
            manager,
            poolId,
            key,
            sqrtPriceX96: slot0.sqrtPriceX96.toString(),
            tick: slot0.tick,
            protocolFee: slot0.protocolFee,
            lpFee: slot0.lpFee,
            liquidity: liquidity.toString(),
            initialized: slot0.initialized,
            priceToken1PerToken0,
            payout: v4WithinTickPayout(slot0.sqrtPriceX96, slot0.tick, liquidity),
          });
        }
        if (!input.pair) throw new ToolError("pair is required for a V2 pool, or pass manager for a V4 pool");
        const pair = requireAddress(input.pair, "pair");
        const [reservesRaw, token0, token1] = await Promise.all([
          readContractFunction(chain, provider, pair, UNISWAP_V2_PAIR_ABI, "getReserves", [], readBlock.blockTag),
          readContractFunction(chain, provider, pair, UNISWAP_V2_PAIR_ABI, "token0", [], readBlock.blockTag),
          readContractFunction(chain, provider, pair, UNISWAP_V2_PAIR_ABI, "token1", [], readBlock.blockTag),
        ]);
        const reserves = reservesRaw as { reserve0: bigint; reserve1: bigint };
        const balanceAbi = ["function balanceOf(address) view returns (uint256)"];
        const [balance0, balance1] = await Promise.all([
          bestEffortRead(() => readContractFunction(chain, provider, String(token0), balanceAbi, "balanceOf", [pair], readBlock.blockTag)),
          bestEffortRead(() => readContractFunction(chain, provider, String(token1), balanceAbi, "balanceOf", [pair], readBlock.blockTag)),
        ]);
        return jsonResult({
          ok: true,
          chain,
          blockNumber: readBlock.blockNumber,
          blockTag: readBlock.requestedBlockTag,
          pair,
          ...poolTokenState({
            token0: String(token0),
            token1: String(token1),
            reserve0: reserves.reserve0,
            reserve1: reserves.reserve1,
            balance0: typeof balance0 === "bigint" ? balance0 : null,
            balance1: typeof balance1 === "bigint" ? balance1 : null,
          }),
        });
      } catch (err) {
        return toolErrorResult(err);
      }
    },
  );

  server.registerTool(
    "mmr_verify_proof",
    {
      description:
        "Verify a Polytope Labs Merkle Mountain Range proof with keccak256. Every leaf index must be below leafCount, every supplied leaf is hashed into the calculated root, and the accepted root depends on those leaves only when that root matches. A sibling list that never includes the leaf does not pass. This is not a Verus checkBranch proof. Nothing is broadcast.",
      inputSchema: {
        root: z.string().describe("Accepted MMR root, 0x plus 64 hex characters"),
        proof: z.array(z.string()).max(64).describe("Sibling and peak hashes consumed while the root is rebuilt"),
        leaves: z.array(z.object({
          index: z.number().int().nonnegative(),
          hash: z.string(),
        })).min(1).max(32),
        leafCount: z.number().int().positive().describe("Total number of leaves in the mountain range"),
      },
      annotations: readOnly,
    },
    async (args) => {
      try {
        const input = z.object({
          root: z.string(),
          proof: z.array(z.string()).max(64),
          leaves: z.array(z.object({
            index: z.number().int().nonnegative(),
            hash: z.string(),
          })).min(1).max(32),
          leafCount: z.number().int().positive(),
        }).parse(args);
        return jsonResult({ ok: true, ...mmrVerifyProof(input) });
      } catch (err) {
        return toolErrorResult(err);
      }
    },
  );

  server.registerTool(
    "vault_state",
    {
      description: "Read common ERC-4626 style vault state and optional owner-specific limits.",
      inputSchema: {
        chain: z.string().describe(CHAIN_PARAM_DESCRIPTION),
        vault: z.string(),
        owner: z.string().optional(),
        sampleAssets: z.string().optional(),
        sampleShares: z.string().optional(),
        ...blockInputSchema,
      },
      annotations: readOnly,
    },
    async (args) => {
      try {
        const input = VaultStateInput.parse(args);
        const chain = input.chain.toLowerCase();
        const provider = getProvider(chain);
        const readBlock = await prepareReadBlock(chain, provider, input);
        const vault = requireAddress(input.vault, "vault");
        const owner = input.owner ? requireAddress(input.owner, "owner") : null;

        const sampleAssets = input.sampleAssets ?? "1000000000000000000";
        const sampleShares = input.sampleShares ?? "1000000000000000000";

        const [
          asset,
          totalAssets,
          totalSupply,
          decimals,
          nameOut,
          symbolOut,
          convertToAssets,
          convertToShares,
          previewRedeem,
          previewDeposit,
          maxWithdraw,
          maxRedeem,
          ownerShares,
        ] = await Promise.all([
          bestEffortRead(() =>
            readContractFunction(chain, provider, vault, ERC4626_VAULT_ABI, "asset", [], readBlock.blockTag),
          ),
          bestEffortRead(() =>
            readContractFunction(chain, provider, vault, ERC4626_VAULT_ABI, "totalAssets", [], readBlock.blockTag),
          ),
          bestEffortRead(() =>
            readContractFunction(chain, provider, vault, ERC4626_VAULT_ABI, "totalSupply", [], readBlock.blockTag),
          ),
          bestEffortRead(() =>
            readContractFunction(chain, provider, vault, ERC4626_VAULT_ABI, "decimals", [], readBlock.blockTag),
          ),
          bestEffortRead(() =>
            readContractFunction(chain, provider, vault, ERC4626_VAULT_ABI, "name", [], readBlock.blockTag),
          ),
          bestEffortRead(() =>
            readContractFunction(chain, provider, vault, ERC4626_VAULT_ABI, "symbol", [], readBlock.blockTag),
          ),
          bestEffortRead(() =>
            readContractFunction(
              chain,
              provider,
              vault,
              ERC4626_VAULT_ABI,
              "convertToAssets",
              [sampleShares],
              readBlock.blockTag,
            ),
          ),
          bestEffortRead(() =>
            readContractFunction(
              chain,
              provider,
              vault,
              ERC4626_VAULT_ABI,
              "convertToShares",
              [sampleAssets],
              readBlock.blockTag,
            ),
          ),
          bestEffortRead(() =>
            readContractFunction(
              chain,
              provider,
              vault,
              ERC4626_VAULT_ABI,
              "previewRedeem",
              [sampleShares],
              readBlock.blockTag,
            ),
          ),
          bestEffortRead(() =>
            readContractFunction(
              chain,
              provider,
              vault,
              ERC4626_VAULT_ABI,
              "previewDeposit",
              [sampleAssets],
              readBlock.blockTag,
            ),
          ),
          owner
            ? bestEffortRead(() =>
                readContractFunction(chain, provider, vault, ERC4626_VAULT_ABI, "maxWithdraw", [owner], readBlock.blockTag),
              )
            : Promise.resolve(null),
          owner
            ? bestEffortRead(() =>
                readContractFunction(chain, provider, vault, ERC4626_VAULT_ABI, "maxRedeem", [owner], readBlock.blockTag),
              )
            : Promise.resolve(null),
          owner
            ? bestEffortRead(() =>
                readContractFunction(chain, provider, vault, ERC4626_VAULT_ABI, "balanceOf", [owner], readBlock.blockTag),
              )
            : Promise.resolve(null),
        ]);

        const decimalsNum = decimals === null ? null : Number(decimals);
        let assetDecimals: number | null = null;
        if (typeof asset === "string" && isAddress(asset)) {
          const rawDecimals = await bestEffortRead(() =>
            readContractFunction(
              chain,
              provider,
              getAddress(asset),
              ERC20_METADATA_ABI,
              "decimals",
              [],
              readBlock.blockTag,
            ),
          );
          if (rawDecimals !== null && rawDecimals !== undefined) {
            const parsed = Number(rawDecimals);
            assetDecimals = Number.isInteger(parsed) && parsed >= 0 ? parsed : null;
          }
        }
        const amounts = formatVaultAmounts({
          totalAssets: totalAssets === null || totalAssets === undefined ? null : BigInt(totalAssets.toString()),
          assetDecimals,
          totalSupply: totalSupply === null || totalSupply === undefined ? null : BigInt(totalSupply.toString()),
          shareDecimals: decimalsNum,
        });
        return jsonResult({
          ok: true,
          chain,
          blockNumber: readBlock.blockNumber,
          blockTag: readBlock.requestedBlockTag,
          vault,
          owner,
          name: nameOut,
          symbol: symbolOut,
          asset,
          decimals: decimalsNum,
          assetDecimals,
          totalAssetsRaw: totalAssets?.toString?.() ?? null,
          totalAssetsFormatted: amounts.totalAssetsFormatted,
          totalSupplyRaw: totalSupply?.toString?.() ?? null,
          totalSupplyFormatted: amounts.totalSupplyFormatted,
          sampleAssets,
          sampleShares,
          convertToAssetsRaw: convertToAssets?.toString?.() ?? null,
          convertToSharesRaw: convertToShares?.toString?.() ?? null,
          previewRedeemRaw: previewRedeem?.toString?.() ?? null,
          previewDepositRaw: previewDeposit?.toString?.() ?? null,
          maxWithdrawRaw: maxWithdraw?.toString?.() ?? null,
          maxRedeemRaw: maxRedeem?.toString?.() ?? null,
          ownerSharesRaw: ownerShares?.toString?.() ?? null,
        });
      } catch (err) {
        return toolErrorResult(err);
      }
    },
  );

  server.registerTool(
    "evm_address_txs",
    {
      description:
        "Historical normal transactions for an address via Etherscan (account.txlist).",
      inputSchema: {
        chain: z
          .string()
          .describe(CHAIN_PARAM_DESCRIPTION),
        address: z.string().describe("Wallet or contract address (0x…)"),
        startBlock: z.number().int().nonnegative().optional(),
        endBlock: z.number().int().nonnegative().optional(),
        page: z.number().int().positive().optional(),
        offset: z.number().int().positive().max(1000).optional(),
        sort: z.enum(["asc", "desc"]).optional(),
      },
      annotations: readOnly,
    },
    async (args) => {
      try {
        const input = AddressTxsInput.parse(args);
        const chain = input.chain.toLowerCase();
        const address = requireAddress(input.address, "address");
        const page = input.page ?? 1;
        const offset = input.offset ?? 25;
        const result = await etherscanGet({
          chainid: String(etherscanChainId(chain)),
          module: "account",
          action: "txlist",
          address,
          startblock: String(input.startBlock ?? 0),
          endblock: String(input.endBlock ?? 99999999),
          page: String(page),
          offset: String(offset),
          sort: input.sort ?? "desc",
        });
        const txs = mapAddressTxs(Array.isArray(result) ? result : []);
        return jsonResult({
          ok: true,
          source: "etherscan",
          chain,
          address,
          page,
          offset,
          returned: txs.length,
          transactions: txs,
        });
      } catch (err) {
        return toolErrorResult(err);
      }
    },
  );

  server.registerTool(
    "evm_address_internal_txs",
    {
      description:
        "Historical internal transactions for an address via Etherscan (account.txlistinternal).",
      inputSchema: {
        chain: z.string().describe(CHAIN_PARAM_DESCRIPTION),
        address: z.string(),
        startBlock: z.number().int().nonnegative().optional(),
        endBlock: z.number().int().nonnegative().optional(),
        page: z.number().int().positive().optional(),
        offset: z.number().int().positive().max(1000).optional(),
        sort: z.enum(["asc", "desc"]).optional(),
      },
      annotations: readOnly,
    },
    async (args) => {
      try {
        const input = AddressTxsInput.parse(args);
        const chain = input.chain.toLowerCase();
        const address = requireAddress(input.address, "address");
        const page = input.page ?? 1;
        const offset = input.offset ?? 25;
        const result = await etherscanGet({
          chainid: String(etherscanChainId(chain)),
          module: "account",
          action: "txlistinternal",
          address,
          startblock: String(input.startBlock ?? 0),
          endblock: String(input.endBlock ?? 99999999),
          page: String(page),
          offset: String(offset),
          sort: input.sort ?? "desc",
        });
        const txs = mapAddressInternalTxs(Array.isArray(result) ? result : []);
        return jsonResult({
          ok: true,
          source: "etherscan",
          chain,
          address,
          page,
          offset,
          returned: txs.length,
          transactions: txs,
        });
      } catch (err) {
        return toolErrorResult(err);
      }
    },
  );

  server.registerTool(
    "evm_token_holders",
    {
      description:
        "ERC-20 token holder list via Etherscan (token.tokenholderlist). Requires Etherscan PRO/Standard plan.",
      inputSchema: {
        chain: z.string().describe(CHAIN_PARAM_DESCRIPTION),
        token: z.string().describe("ERC-20 contract address"),
        page: z.number().int().positive().optional(),
        offset: z.number().int().positive().max(1000).optional(),
      },
      annotations: readOnly,
    },
    async (args) => {
      try {
        const input = TokenHoldersInput.parse(args);
        const chain = input.chain.toLowerCase();
        const token = requireAddress(input.token, "token");
        const page = input.page ?? 1;
        const offset = input.offset ?? 25;
        const result = await etherscanGet({
          chainid: String(etherscanChainId(chain)),
          module: "token",
          action: "tokenholderlist",
          contractaddress: token,
          page: String(page),
          offset: String(offset),
        });
        const holders = Array.isArray(result) ? result : [];
        return jsonResult({
          ok: true,
          source: "etherscan",
          chain,
          token,
          page,
          offset,
          returned: holders.length,
          holders,
        });
      } catch (err) {
        return toolErrorResult(err);
      }
    },
  );

  server.registerTool(
    "evm_event_logs",
    {
      description:
        "Search event logs via Etherscan (logs.getLogs) by address and/or topics over a block range.",
      inputSchema: {
        chain: z.string().describe(CHAIN_PARAM_DESCRIPTION),
        address: z.string().optional().describe("Contract address to filter"),
        fromBlock: z
          .union([z.string(), z.number()])
          .describe("Start block (required)"),
        toBlock: z
          .union([z.string(), z.number()])
          .describe("End block (required)"),
        topic0: z.string().optional().describe("Event signature hash (topic0)"),
        topic1: z.string().optional(),
        topic2: z.string().optional(),
        topic3: z.string().optional(),
        topic0_1_opr: z.enum(["and", "or"]).optional(),
        topic1_2_opr: z.enum(["and", "or"]).optional(),
        topic2_3_opr: z.enum(["and", "or"]).optional(),
        topic0_2_opr: z.enum(["and", "or"]).optional(),
        topic0_3_opr: z.enum(["and", "or"]).optional(),
        topic1_3_opr: z.enum(["and", "or"]).optional(),
        page: z.number().int().positive().optional(),
        offset: z.number().int().positive().max(1000).optional(),
      },
      annotations: readOnly,
    },
    async (args) => {
      try {
        const input = EventLogsInput.parse(args);
        const chain = input.chain.toLowerCase();
        const page = input.page ?? 1;
        const offset = input.offset ?? 25;

        const params: Record<string, string> = {
          chainid: String(etherscanChainId(chain)),
          module: "logs",
          action: "getLogs",
          fromBlock: String(input.fromBlock),
          toBlock: String(input.toBlock),
          page: String(page),
          offset: String(offset),
        };

        if (input.address) {
          params.address = requireAddress(input.address, "address");
        }
        for (const key of [
          "topic0",
          "topic1",
          "topic2",
          "topic3",
          "topic0_1_opr",
          "topic1_2_opr",
          "topic2_3_opr",
          "topic0_2_opr",
          "topic0_3_opr",
          "topic1_3_opr",
        ] as const) {
          const val = input[key];
          if (val !== undefined) params[key] = val;
        }

        const result = await etherscanGet(params);
        const logs = mapEventLogs(Array.isArray(result) ? result : []);
        return jsonResult({
          ok: true,
          source: "etherscan",
          chain,
          address: params.address ?? null,
          fromBlock: String(input.fromBlock),
          toBlock: String(input.toBlock),
          page,
          offset,
          returned: logs.length,
          logs,
        });
      } catch (err) {
        return toolErrorResult(err);
      }
    },
  );

  server.registerTool(
    "evm_eip7702",
    {
      description:
        "If an address is an EOA wallet with EIP-7702 delegation, return the delegated contract address via Etherscan eth_getCode.",
      inputSchema: {
        chain: z
          .string()
          .describe(CHAIN_PARAM_DESCRIPTION),
        address: z.string().describe("Wallet address (0x…)"),
        blockNumber: z
          .number()
          .int()
          .nonnegative()
          .optional()
          .describe("Block number to read at (default: latest)"),
      },
      annotations: readOnly,
    },
    async (args) => {
      try {
        const input = Eip7702Input.parse(args);
        const chain = input.chain.toLowerCase();
        const address = requireAddress(input.address, "address");
        const tag =
          input.blockNumber !== undefined
            ? `0x${input.blockNumber.toString(16)}`
            : "latest";
        const result = await etherscanGet({
          chainid: String(etherscanChainId(chain)),
          module: "proxy",
          action: "eth_getCode",
          address,
          tag,
        });
        if (typeof result !== "string" || !result.startsWith("0x")) {
          throw new ToolError("Etherscan eth_getCode did not return bytecode");
        }
        const classified = classifyEip7702Code(result);
        return jsonResult({
          ok: true,
          chain,
          address,
          blockNumber: input.blockNumber ?? null,
          isWallet: classified.isWallet,
          isEip7702: classified.isEip7702,
          eip7702Address: classified.eip7702Address,
        });
      } catch (err) {
        return toolErrorResult(err);
      }
    },
  );

  const transactionByHash = {
    description: "Full input calldata, transaction type, sender, target, value, block, receipt status, and the EIP-7702 authorization list. Each authorization recovers the authority from the secp256k1 signature over keccak256(0x05 || rlp([chainId, delegate, nonce])). The list is capped at 16. A pending transaction has a null status. Nothing is broadcast.",
    inputSchema: {
      chain: z.string().describe(CHAIN_PARAM_DESCRIPTION),
      hash: z.string().describe("Transaction hash (0x plus 64 hex characters)"),
    },
    annotations: readOnly,
  };
  const readTransactionByHash = async (args: { chain: string; hash: string }) => {
    try {
      const input = TxHashInput.parse(args);
      const chain = input.chain.toLowerCase();
      const hash = requireTxHash(input.hash);
      const raw = await withChainRpcRetry(chain, (provider) =>
        sendOrNull(provider, "eth_getTransactionByHash", [hash]),
      );
      const transaction = formatRpcTransaction(raw);
      let status: number | null = null;
      let success: boolean | null = null;
      if (transaction.hash) {
        const receiptRaw = await withChainRpcRetry(chain, (provider) =>
          sendOrNull(provider, "eth_getTransactionReceipt", [hash]),
        );
        const receipt = formatRpcReceipt(receiptRaw);
        if (receipt.transactionHash) {
          status = receipt.status;
          success = receipt.success;
        }
      }
      return jsonResult({
        ok: true,
        chain,
        ...transaction,
        status,
        success,
        provenance: {
          transaction: "eth_getTransactionByHash",
          status: status == null && success == null ? null : "eth_getTransactionReceipt",
          blockHash: transaction.blockHash,
          chain,
        },
      });
    } catch (err) {
      return toolErrorResult(err);
    }
  };
  server.registerTool("evm_get_transaction", transactionByHash, readTransactionByHash);
  server.registerTool("evm_get_transaction_by_hash", transactionByHash, readTransactionByHash);

  server.registerTool(
    "evm_get_authorization_details",
    {
      description:
        "EIP-7702 authorization tuples from one transaction. The delegate is the address in the tuple. The authority is the recovered signer of keccak256(0x05 || rlp([chainId, delegate, nonce])), per EIP-7702. yParity, r, and s are the signature. At most 16 tuples are returned. Nothing is broadcast.",
      inputSchema: {
        chain: z.string().describe(CHAIN_PARAM_DESCRIPTION),
        hash: z.string().describe("Transaction hash (0x plus 64 hex characters)"),
      },
      annotations: readOnly,
    },
    async (args) => {
      try {
        const input = TxHashInput.parse(args);
        const chain = input.chain.toLowerCase();
        const hash = requireTxHash(input.hash);
        const raw = await withChainRpcRetry(chain, (provider) => sendOrNull(provider, "eth_getTransactionByHash", [hash]));
        const transaction = formatRpcTransaction(raw);
        if (transaction.hash == null) throw new ToolError("Transaction was not found");
        return jsonResult({
          ok: true,
          chain,
          hash,
          type: transaction.type,
          from: transaction.from,
          to: transaction.to,
          authorizationList: transaction.authorizationList,
          authorizationListTruncated: transaction.authorizationListTruncated,
        });
      } catch (err) {
        return toolErrorResult(err);
      }
    },
  );

  server.registerTool(
    "evm_get_transaction_receipt",
    {
      description: "Transaction status, gas, block hash, every log, the contracts those logs name, and the deployed contract's code hash when this transaction created one.",
      inputSchema: {
        chain: z.string().describe(CHAIN_PARAM_DESCRIPTION),
        hash: z.string().describe("Transaction hash (0x plus 64 hex characters)"),
      },
      annotations: readOnly,
    },
    async (args) => {
      try {
        const input = TxHashInput.parse(args);
        const chain = input.chain.toLowerCase();
        const hash = requireTxHash(input.hash);
        const raw = await withChainRpcRetry(chain, (provider) =>
          sendOrNull(provider, "eth_getTransactionReceipt", [hash]),
        );
        const receipt = formatRpcReceipt(raw);
        let deployed = null;
        if (receipt.contractAddress && receipt.blockNumber != null) {
          const createdTag = `0x${receipt.blockNumber.toString(16)}`;
          const bytecode = await withChainRpcRetry(chain, (provider) => provider.send("eth_getCode", [receipt.contractAddress, createdTag]));
          deployed = deployedContract(receipt.contractAddress, typeof bytecode === "string" ? bytecode : null);
        }
        return jsonResult({
          ok: true,
          chain,
          ...receipt,
          affectedContracts: affectedContracts(receipt),
          deployed,
          ...classifyTokenLogs(receipt.logs),
        });
      } catch (err) {
        return toolErrorResult(err);
      }
    },
  );

  server.registerTool(
    "evm_get_transaction_token_transfers",
    {
      description:
        "ERC-20 mints, burns, and transfers in one transaction, including the token and the recipient of each movement, plus the top-level native value. Nothing is broadcast.",
      inputSchema: {
        chain: z.string().describe(CHAIN_PARAM_DESCRIPTION),
        hash: z.string().describe("Transaction hash (0x plus 64 hex characters)"),
      },
      annotations: readOnly,
    },
    async (args) => {
      try {
        const input = TxHashInput.parse(args);
        const chain = input.chain.toLowerCase();
        const hash = requireTxHash(input.hash);
        const [txRaw, receiptRaw] = await Promise.all([
          withChainRpcRetry(chain, (provider) => sendOrNull(provider, "eth_getTransactionByHash", [hash])),
          withChainRpcRetry(chain, (provider) => sendOrNull(provider, "eth_getTransactionReceipt", [hash])),
        ]);
        const tx = formatRpcTransaction(txRaw);
        const receipt = formatRpcReceipt(receiptRaw);
        return jsonResult({
          ok: true,
          chain,
          hash,
          success: receipt.success,
          nativeValue: tx.value,
          ...listTokenTransfers(receipt.logs),
        });
      } catch (err) {
        return toolErrorResult(err);
      }
    },
  );

  server.registerTool(
    "evm_get_token_transfers",
    {
      description:
        "ERC-20 movements in one transaction. Pass address to keep only transfers whose sender or recipient is that account. Receipt logs include transfers made by internal calls. Nothing is broadcast.",
      inputSchema: {
        chain: z.string().describe(CHAIN_PARAM_DESCRIPTION),
        hash: z.string().describe("Transaction hash (0x plus 64 hex characters)"),
        address: z.string().optional().describe("Target or victim. Omit to return every transfer in the transaction."),
      },
      annotations: readOnly,
    },
    async (args) => {
      try {
        const input = z.object({
          chain: z.string(),
          hash: z.string(),
          address: z.string().optional(),
        }).parse(args);
        const chain = input.chain.toLowerCase();
        const hash = requireTxHash(input.hash);
        const involved = input.address ? requireAddress(input.address, "address") : null;
        const [txRaw, receiptRaw] = await Promise.all([
          withChainRpcRetry(chain, (provider) => sendOrNull(provider, "eth_getTransactionByHash", [hash])),
          withChainRpcRetry(chain, (provider) => sendOrNull(provider, "eth_getTransactionReceipt", [hash])),
        ]);
        const tx = formatRpcTransaction(txRaw);
        const receipt = formatRpcReceipt(receiptRaw);
        return jsonResult({
          ok: true,
          chain,
          hash,
          success: receipt.success,
          nativeValue: tx.value,
          ...filterInvolvedTransfers(listTokenTransfers(receipt.logs), involved),
        });
      } catch (err) {
        return toolErrorResult(err);
      }
    },
  );

  server.registerTool(
    "evm_get_transaction_token_flows",
    {
      description:
        "Aggregate one transaction's ERC-20 Transfer logs into per-asset holder nets and receipt-ordered cycles that return to the starting account. The receipt does not identify which internal call emitted each log, so call depth is not known. Nothing is broadcast.",
      inputSchema: {
        chain: z.string().describe(CHAIN_PARAM_DESCRIPTION),
        hash: z.string().describe("Transaction hash (0x plus 64 hex characters)"),
      },
      annotations: readOnly,
    },
    async (args) => {
      try {
        const input = TxHashInput.parse(args);
        const chain = input.chain.toLowerCase();
        const hash = requireTxHash(input.hash);
        const receiptRaw = await withChainRpcRetry(chain, (provider) => sendOrNull(provider, "eth_getTransactionReceipt", [hash]));
        const receipt = formatRpcReceipt(receiptRaw);
        if (receipt.transactionHash == null) throw new ToolError("Transaction receipt was not found");
        return jsonResult({ ok: true, chain, hash, ...tokenFlows(receipt.logs) });
      } catch (err) {
        return toolErrorResult(err);
      }
    },
  );
  server.registerTool("evm_get_token_flows", {
    description:
      "Ordered ERC-20 deltas from one transaction, per-asset positive nets, and receipt-ordered cycles. Call depth is not known. Nothing is broadcast.",
    inputSchema: {
      chain: z.string().describe(CHAIN_PARAM_DESCRIPTION),
      hash: z.string().describe("Transaction hash (0x plus 64 hex characters)"),
    },
    annotations: readOnly,
  }, async (args) => {
    try {
      const input = TxHashInput.parse(args);
      const chain = input.chain.toLowerCase();
      const hash = requireTxHash(input.hash);
      const receiptRaw = await withChainRpcRetry(chain, (provider) => sendOrNull(provider, "eth_getTransactionReceipt", [hash]));
      const receipt = formatRpcReceipt(receiptRaw);
      if (receipt.transactionHash == null) throw new ToolError("Transaction receipt was not found");
      return jsonResult({ ok: true, chain, hash, ...tokenFlows(receipt.logs) });
    } catch (err) {
      return toolErrorResult(err);
    }
  });

  server.registerTool(
    "evm_check_round_trip_invariant",
    {
      description:
        "Detect a same-token receipt cycle whose last transfer back to the origin is larger than the amount the origin sent. This is not a priced cross-asset profit and the receipt does not identify the internal call. Nothing is broadcast.",
      inputSchema: {
        chain: z.string().describe(CHAIN_PARAM_DESCRIPTION),
        hash: z.string().describe("Transaction hash (0x plus 64 hex characters)"),
      },
      annotations: readOnly,
    },
    async (args) => {
      try {
        const input = TxHashInput.parse(args);
        const chain = input.chain.toLowerCase();
        const hash = requireTxHash(input.hash);
        const receiptRaw = await withChainRpcRetry(chain, (provider) => sendOrNull(provider, "eth_getTransactionReceipt", [hash]));
        const receipt = formatRpcReceipt(receiptRaw);
        if (receipt.transactionHash == null) throw new ToolError("Transaction receipt was not found");
        return jsonResult({ ok: true, chain, hash, ...roundTripPayouts(receipt.logs) });
      } catch (err) {
        return toolErrorResult(err);
      }
    },
  );

  const transactionTraceTool = {
      description:
        "Ordered nested CALL and CREATE frames with selector, calldata, returndata, caller, callee, and the effective msg.sender. A DELEGATECALL or CALLCODE keeps the caller's msg.sender and is marked as a privileged wrapper. collectReward, createLock, claim, and swapAll are named when those selectors appear. Returndata on each step is capped. Uses debug_traceTransaction when the RPC allows it, otherwise replays the transaction locally.",
      inputSchema: {
        chain: z.string().describe(CHAIN_PARAM_DESCRIPTION),
        hash: z.string().describe("Transaction hash (0x plus 64 hex characters)"),
      },
      annotations: readOnly,
  };
  const readTransactionTrace = async (args: { chain: string; hash: string }) => {
      try {
        const input = TxHashInput.parse(args);
        const chain = input.chain.toLowerCase();
        const hash = requireTxHash(input.hash);
        const traced = await traceTransaction(chain, hash);
        const execution = traceExecution(traced.root, traced.logsScope === "frame" ? null : traced.logs);
        const callbackNames = /^(uniswapV2Call|uniswapV3SwapCallback|pancakeCall|algebraSwapCallback|receiveFlashLoan)/;
        let stateChanges: { source: string | null; truncated: boolean; accounts: number; storageWrites: number; balanceChanges: number; error: string | null };
        try {
          const diff = await transactionStateDiff(chain, hash);
          const changes = annotateBalanceDeltas(diff.changes);
          stateChanges = {
            source: diff.source,
            truncated: diff.truncated,
            accounts: changes.length,
            storageWrites: changes.reduce((count, change) => count + change.storage.length, 0),
            balanceChanges: changes.filter((change) => change.balance != null).length,
            error: null,
          };
        } catch (err) {
          stateChanges = {
            source: null,
            truncated: false,
            accounts: 0,
            storageWrites: 0,
            balanceChanges: 0,
            error: err instanceof Error ? err.message : String(err),
          };
        }
        return jsonResult({
          ok: true,
          chain,
          hash,
          recognizedCalls: recognizeShareCalls(traced.root),
          delegates: execution.steps.filter((step) => step.type.toUpperCase() === "DELEGATECALL"),
          callbacks: execution.steps.filter((step) => step.action != null && callbackNames.test(step.action)),
          execution,
          selectorIndex: summarizeSelectors(execution.steps),
          activity: traceActivity(execution.steps),
          namedSequence: actionOrder(execution.steps, ["collectReward", "createLock", "claim", "swapAll"]),
          fundDefund: summarizeFundDefund(traced.root),
          valueMovements: traceValueMovements(traced.root, traced.logs),
          ...traced,
          stateChanges,
        });
      } catch (err) {
        return toolErrorResult(err);
      }
  };
  server.registerTool("evm_trace_transaction", transactionTraceTool, readTransactionTrace);
  server.registerTool("evm_get_transaction_trace", transactionTraceTool, readTransactionTrace);

  function javascriptTracerRejected(err: unknown): boolean {
    const message = err instanceof Error ? err.message : String(err);
    return /custom javascript|javascript tracer|invalid tracer|failed to parse tracer|tracer is not allowed|only built-in|server-side tracer function/i.test(message);
  }

  server.registerTool(
    "evm_trace_transient_storage",
    {
      description:
        "EIP-1153 TSTORE and TLOAD operations in one transaction. Uses a Geth JavaScript tracer that records only those opcodes, at most 128 of them. A TLOAD value is read from the following step because the opcode has not written the stack yet. Transient storage is discarded at the end of the transaction. A node that disables custom JavaScript tracers returns supported false. Nothing is broadcast.",
      inputSchema: {
        chain: z.string().describe(CHAIN_PARAM_DESCRIPTION),
        hash: z.string().describe("Transaction hash (0x plus 64 hex characters)"),
      },
      annotations: readOnly,
    },
    async (args) => {
      try {
        const input = TxHashInput.parse(args);
        const chain = input.chain.toLowerCase();
        const hash = requireTxHash(input.hash);
        try {
          const raw = await withChainRpcRetry(chain, async (provider) => {
            try {
              return await provider.send("debug_traceTransaction", [hash, { tracer: TRANSIENT_STORAGE_TRACER }]);
            } catch (err) {
              const message = err instanceof Error ? err.message : String(err);
              if (javascriptTracerRejected(err)) {
                const rejected = new Error(message);
                (rejected as { code?: string }).code = "INVALID_ARGUMENT";
                throw rejected;
              }
              const code = err && typeof err === "object" && "code" in err ? (err as { code?: string }).code : undefined;
              // Some public RPCs return a non-JSON-RPC body. ethers labels that BAD_DATA and would stop failover.
              if (code === "BAD_DATA" || /not allowed|not available|method not found|not supported|does not exist|unregistered/i.test(message)) {
                throw new Error(message);
              }
              throw err;
            }
          });
          return jsonResult({
            ok: true,
            chain,
            hash,
            supported: true,
            source: "debug_traceTransaction",
            ...formatTransientOps(raw),
          });
        } catch (err) {
          const message = err instanceof Error ? err.message : String(err);
          const reasons = message.split(" | ").flatMap((part) => {
            const fault = part.match(/(?:TypeError|SyntaxError|ReferenceError):[^|]{0,180}/);
            if (fault) return [fault[0].replace(/\s+/g, " ").trim()];
            const labeled = part.match(/Method[\s\S]{0,140}/);
            if (labeled) return [labeled[0].replace(/\\"/g, "\"").replace(/\s+/g, " ").slice(0, 140)];
            const rpc = part.match(/"message": "([^"]+)"/);
            return rpc ? [rpc[1]] : [];
          });
          const brief = [...new Set(reasons)].slice(0, 4).join(" | ")
            || "No public RPC accepted a JavaScript tracer for debug_traceTransaction";
          return jsonResult({
            ok: true,
            chain,
            hash,
            supported: false,
            source: null,
            ops: [],
            truncated: false,
            transientStoragePersists: false,
            error: brief,
          });
        }
      } catch (err) {
        return toolErrorResult(err);
      }
    },
  );

  server.registerTool(
    "evm_trace_cross_chain_message",
    {
      description:
        "Read CCTP, Optimism withdrawal, Optimism messenger, and Wormhole publish events from one transaction. Pass a destination chain and hash to match a CCTP nonce or an Optimism withdrawal hash and, on a match, include that destination transaction's storage writes. A match does not prove those writes were caused by the message. Wormhole and Optimism messenger nonces are not matched to a destination. This server does not scan every chain. Nothing is broadcast.",
      inputSchema: {
        chain: z.string().describe(CHAIN_PARAM_DESCRIPTION),
        hash: z.string().describe("Source transaction hash (0x plus 64 hex characters)"),
        destinationChain: z.string().optional().describe("Chain of the destination transaction. Required with destinationHash."),
        destinationHash: z.string().optional().describe("Destination transaction hash. Omit to report only the source message."),
      },
      annotations: readOnly,
    },
    async (args) => {
      try {
        const input = z.object({
          chain: z.string(),
          hash: z.string(),
          destinationChain: z.string().optional(),
          destinationHash: z.string().optional(),
        }).parse(args);
        const chain = input.chain.toLowerCase();
        const hash = requireTxHash(input.hash);
        if ((input.destinationChain == null) !== (input.destinationHash == null)) {
          throw new ToolError("destinationChain and destinationHash must be supplied together");
        }
        const receiptRaw = await withChainRpcRetry(chain, (provider) => sendOrNull(provider, "eth_getTransactionReceipt", [hash]));
        const receipt = formatRpcReceipt(receiptRaw);
        if (receipt.transactionHash == null) throw new ToolError("Transaction receipt was not found");
        const source = crossChainMessages(receipt.logs);
        if (!input.destinationChain || !input.destinationHash) {
          return jsonResult({
            ok: true,
            chain,
            hash,
            ...source,
            matched: false,
            causedByMessage: "not-proven",
            destination: null,
            destinationReason: "No destination transaction was supplied. This server does not scan other chains for a message id.",
          });
        }
        const destinationChain = input.destinationChain.toLowerCase();
        const destinationHash = requireTxHash(input.destinationHash);
        const destinationRaw = await withChainRpcRetry(destinationChain, (provider) =>
          sendOrNull(provider, "eth_getTransactionReceipt", [destinationHash]),
        );
        const destinationReceipt = formatRpcReceipt(destinationRaw);
        if (destinationReceipt.transactionHash == null) throw new ToolError("Destination transaction receipt was not found");
        const matched = matchCrossChainMessages(receipt.logs, destinationReceipt.logs);
        let storageWrites: { account: string; slot: string; before: string | null; after: string | null }[] | null = null;
        let stateDiffError: string | null = null;
        if (matched.matched) {
          try {
            const diff = await transactionStateDiff(destinationChain, destinationHash);
            storageWrites = [];
            for (const change of diff.changes) {
              for (const slot of change.storage) {
                if (storageWrites.length >= 32) break;
                storageWrites.push({
                  account: change.address,
                  slot: slot.slot,
                  before: slot.before,
                  after: slot.after,
                });
              }
            }
          } catch (err) {
            stateDiffError = err instanceof Error ? err.message : String(err);
          }
        }
        return jsonResult({
          ok: true,
          chain,
          hash,
          protocols: matched.protocols,
          messages: matched.messages,
          matched: matched.matched,
          causedByMessage: matched.causedByMessage,
          destination: {
            chain: destinationChain,
            hash: destinationHash,
            storageWrites,
            stateDiffError,
          },
        });
      } catch (err) {
        return toolErrorResult(err);
      }
    },
  );

  server.registerTool(
    "evm_cross_chain_message_proof",
    {
      description:
        "Bind a source-chain send to a destination unlock. CCTP v1 matches when MessageReceived repeats the MessageSent source domain, nonce, and message body. An Optimism withdrawal matches when WithdrawalFinalized carries the same withdrawal hash and success is true. The source receipt's block must equal eth_getBlockByNumber at that height and be at or behind the source chain's finalized head. A WithdrawalProven log is not an unlock. Wormhole guardian signatures, the Optimism RelayedMessage hash, the Optimism output root, and a Circle attestation are not checked. Nothing is broadcast.",
      inputSchema: {
        chain: z.string().describe("Source chain. The transaction must contain MessageSent or MessagePassed."),
        hash: z.string().describe("Source transaction hash (0x plus 64 hex characters)"),
        destinationChain: z.string().describe("Chain of the unlock transaction"),
        destinationHash: z.string().describe("Unlock transaction hash (0x plus 64 hex characters)"),
      },
      annotations: readOnly,
    },
    async (args) => {
      try {
        const input = z.object({
          chain: z.string(),
          hash: z.string(),
          destinationChain: z.string(),
          destinationHash: z.string(),
        }).parse(args);
        const chain = input.chain.toLowerCase();
        const destinationChain = input.destinationChain.toLowerCase();
        const hash = requireTxHash(input.hash);
        const destinationHash = requireTxHash(input.destinationHash);
        const readReceipt = (target: string, txHash: string) =>
          withChainRpcRetry(target, (provider) => sendOrNull(provider, "eth_getTransactionReceipt", [txHash]));
        const [sourceRaw, destinationRaw] = await Promise.all([
          readReceipt(chain, hash),
          readReceipt(destinationChain, destinationHash),
        ]);
        const sourceReceipt = formatRpcReceipt(sourceRaw);
        const destinationReceipt = formatRpcReceipt(destinationRaw);
        if (sourceReceipt.transactionHash == null) throw new ToolError("Source transaction receipt was not found");
        if (destinationReceipt.transactionHash == null) throw new ToolError("Destination transaction receipt was not found");
        const proof = crossChainMessageProof(sourceReceipt.logs, destinationReceipt.logs);
        const readBlock = async (target: string, tag: string) => {
          try {
            const raw = await withChainRpcRetry(target, (provider) => provider.send("eth_getBlockByNumber", [tag, false]));
            const block = formatRpcBlock(raw);
            return block.blockNumber == null || block.blockHash == null ? null : block;
          } catch {
            return null;
          }
        };
        const canonical = async (target: string, blockNumber: number | null, blockHash: string | null) => {
          if (blockNumber == null || blockHash == null) return { available: false, match: false };
          const block = await readBlock(target, `0x${blockNumber.toString(16)}`);
          if (block == null) return { available: false, match: false };
          return { available: true, match: block.blockHash?.toLowerCase() === blockHash.toLowerCase() };
        };
        const [sourceCanonical, destinationCanonical, finalized, destinationFinalized] = await Promise.all([
          canonical(chain, sourceReceipt.blockNumber, sourceReceipt.blockHash),
          canonical(destinationChain, destinationReceipt.blockNumber, destinationReceipt.blockHash),
          readBlock(chain, "finalized"),
          readBlock(destinationChain, "finalized"),
        ]);
        const verdict = messageProofVerdict({
          bound: proof.bound,
          sourceSuccess: sourceReceipt.success,
          destinationSuccess: destinationReceipt.success,
          sourceBlockAvailable: sourceCanonical.available,
          sourceCanonical: sourceCanonical.match,
          destinationBlockAvailable: destinationCanonical.available,
          destinationCanonical: destinationCanonical.match,
          sourceBlockNumber: sourceReceipt.blockNumber,
          finalizedBlockNumber: finalized?.blockNumber ?? null,
          logsTruncated: sourceReceipt.logsTruncated || destinationReceipt.logsTruncated,
        });
        const reason = verdict.proven ? null : !proof.bound && proof.reason ? proof.reason : verdict.reason;
        return jsonResult({
          ok: true,
          chain,
          hash,
          destinationChain,
          destinationHash,
          binds: proof.binds,
          bound: proof.bound,
          proven: verdict.proven,
          reason,
          sourceBlockNumber: sourceReceipt.blockNumber,
          sourceBlockHash: sourceReceipt.blockHash,
          sourceCanonical: sourceCanonical.match,
          finalizedBlockNumber: finalized?.blockNumber ?? null,
          destinationBlockNumber: destinationReceipt.blockNumber,
          destinationCanonical: destinationCanonical.match,
          destinationFinalized: destinationFinalized?.blockNumber != null && destinationReceipt.blockNumber != null
            ? destinationReceipt.blockNumber <= destinationFinalized.blockNumber
            : null,
          outputRootVerified: false,
          circleAttestationVerified: false,
          wormholeVaaVerified: false,
        });
      } catch (err) {
        return toolErrorResult(err);
      }
    },
  );

  server.registerTool(
    "evm_decode_transaction_trace",
    {
      description:
        "Decode a transaction's call frames. Known selectors are named and their arguments are decoded. Unknown selectors stay unnamed and are split into 32-byte words, because a public selector database can attach the wrong name. Callback chains link a parent call to uniswap, pancake, algebra, and Balancer flash-loan callbacks. Nothing is broadcast.",
      inputSchema: {
        chain: z.string().describe(CHAIN_PARAM_DESCRIPTION),
        hash: z.string().describe("Transaction hash (0x plus 64 hex characters)"),
      },
      annotations: readOnly,
    },
    async (args) => {
      try {
        const input = TxHashInput.parse(args);
        const chain = input.chain.toLowerCase();
        const hash = requireTxHash(input.hash);
        const traced = await traceTransaction(chain, hash);
        return jsonResult({ ok: true, chain, hash, source: traced.source, ...decodeTraceCalls(traced.root) });
      } catch (err) {
        return toolErrorResult(err);
      }
    },
  );

  server.registerTool(
    "evm_get_token_balance_deltas",
    {
      description:
        "Token nets from Transfer logs, plus ETH and wrapped-ETH conversions from Deposit(address,uint256) and Withdrawal(address,uint256). The native side is linked when the transaction value or a traced native net matches the wrapped amount. The wrapper is whichever contract emitted the event, not a hardcoded mainnet address. Nothing is broadcast.",
      inputSchema: {
        chain: z.string().describe(CHAIN_PARAM_DESCRIPTION),
        hash: z.string().describe("Transaction hash (0x plus 64 hex characters)"),
      },
      annotations: readOnly,
    },
    async (args) => {
      try {
        const input = TxHashInput.parse(args);
        const chain = input.chain.toLowerCase();
        const hash = requireTxHash(input.hash);
        const [txRaw, receiptRaw] = await Promise.all([
          withChainRpcRetry(chain, (provider) => sendOrNull(provider, "eth_getTransactionByHash", [hash])),
          withChainRpcRetry(chain, (provider) => sendOrNull(provider, "eth_getTransactionReceipt", [hash])),
        ]);
        const tx = formatRpcTransaction(txRaw);
        const receipt = formatRpcReceipt(receiptRaw);
        if (receipt.transactionHash == null) throw new ToolError("Transaction receipt was not found");
        let nativeNets: { address: string; net: string }[] = [];
        let traceError: string | null = null;
        try {
          const traced = await traceTransaction(chain, hash);
          nativeNets = collectTraceBalanceChanges(traced.root, receipt.logs).nativeNets;
        } catch (err) {
          traceError = err instanceof Error ? err.message : String(err);
        }
        return jsonResult({
          ok: true,
          chain,
          hash,
          traceError,
          ...tokenBalanceDeltas({ logs: receipt.logs, txTo: tx.to, txValue: tx.value, nativeNets }),
        });
      } catch (err) {
        return toolErrorResult(err);
      }
    },
  );

  server.registerTool(
    "evm_trace_storage_diff",
    {
      description:
        "Compare each token's logged mint and burn total with the uint256 storage words that changed on that token. A match is one word whose delta equals the logged supply change. Balance mapping slots are not decoded. A missing supply write is a candidate violation, not a decoded storage layout. Nothing is broadcast.",
      inputSchema: {
        chain: z.string().describe(CHAIN_PARAM_DESCRIPTION),
        hash: z.string().describe("Transaction hash (0x plus 64 hex characters)"),
      },
      annotations: readOnly,
    },
    async (args) => {
      try {
        const input = TxHashInput.parse(args);
        const chain = input.chain.toLowerCase();
        const hash = requireTxHash(input.hash);
        const receiptRaw = await withChainRpcRetry(chain, (provider) => sendOrNull(provider, "eth_getTransactionReceipt", [hash]));
        const receipt = formatRpcReceipt(receiptRaw);
        if (receipt.transactionHash == null) throw new ToolError("Transaction receipt was not found");
        let diffError: string | null = null;
        let source: string | null = null;
        let changes: { address: string; storage: { slot: string; before: string | null; after: string | null }[] }[] = [];
        try {
          const diff = await transactionStateDiff(chain, hash);
          source = diff.source;
          changes = diff.changes;
        } catch (err) {
          diffError = err instanceof Error ? err.message : String(err);
        }
        return jsonResult({
          ok: true,
          chain,
          hash,
          source,
          diffError,
          ...storageSupplyConservation(changes, receipt.logs),
        });
      } catch (err) {
        return toolErrorResult(err);
      }
    },
  );

  server.registerTool(
    "evm_get_logs_by_tx_hash",
    {
      description:
        "Page one transaction's receipt logs and decode Transfer, Approval, and Uniswap Swap events. Other events stay raw. The receipt is fetched once; offset and limit slice that result. Nothing is broadcast.",
      inputSchema: {
        chain: z.string().describe(CHAIN_PARAM_DESCRIPTION),
        hash: z.string().describe("Transaction hash (0x plus 64 hex characters)"),
        offset: z.number().int().nonnegative().optional().describe("Log index to start from. Defaults to 0."),
        limit: z.number().int().positive().max(200).optional().describe("Page size. Defaults to 50."),
      },
      annotations: readOnly,
    },
    async (args) => {
      try {
        const input = z.object({
          chain: z.string(),
          hash: z.string(),
          offset: z.number().int().nonnegative().optional(),
          limit: z.number().int().positive().max(200).optional(),
        }).parse(args);
        const chain = input.chain.toLowerCase();
        const hash = requireTxHash(input.hash);
        const receiptRaw = await withChainRpcRetry(chain, (provider) => sendOrNull(provider, "eth_getTransactionReceipt", [hash]));
        const receipt = formatRpcReceipt(receiptRaw);
        if (receipt.transactionHash == null) throw new ToolError("Transaction receipt was not found");
        return jsonResult({
          ok: true,
          chain,
          hash,
          logsTruncated: receipt.logsTruncated,
          ...pageTransactionLogs(receipt.logs, input.offset ?? 0, input.limit ?? 50),
        });
      } catch (err) {
        return toolErrorResult(err);
      }
    },
  );

  server.registerTool(
    "evm_get_code",
    {
      description: "Runtime bytecode and its keccak at a block, plus the EIP-1967 implementation and that implementation's code hash at the same block. A code value that begins with 0xef0100 is decoded as an EIP-7702 delegation designator. Set checkSource to compare the pinned implementation with the verified implementation address. eth_getCode returns deployed runtime code, not constructor initcode. Compiler metadata is the current verification, not a historical recompile.",
      inputSchema: {
        chain: z.string().describe(CHAIN_PARAM_DESCRIPTION),
        address: z.string().describe("Account address (0x…)"),
        checkSource: z.boolean().optional().describe("Also fetch Etherscan and Sourcify provenance for this address"),
        ...blockInputSchema,
      },
      annotations: readOnly,
    },
    async (args) => {
      try {
        const input = CodeAtBlockInput.parse(args);
        const chain = input.chain.toLowerCase();
        const address = requireAddress(input.address, "address");
        const blockTag = toBlockTag(input);
        const bytecode = await withChainRpcRetry(chain, (provider) =>
          provider.send("eth_getCode", [address, blockTag]),
        );
        if (typeof bytecode !== "string" || !bytecode.startsWith("0x")) {
          throw new ToolError("eth_getCode did not return bytecode");
        }
        const source = input.checkSource ? await verifiedSource(chain, address) : null;
        let implementation: string | null = null;
        let admin: string | null = null;
        let beacon: string | null = null;
        let proxyError: string | null = null;
        try {
          const [implSlot, adminSlot, beaconSlot] = await Promise.all([
            withChainRpcRetry(chain, (provider) => provider.getStorage(address, EIP1967_IMPLEMENTATION_SLOT, blockTag)),
            withChainRpcRetry(chain, (provider) => provider.getStorage(address, EIP1967_ADMIN_SLOT, blockTag)),
            withChainRpcRetry(chain, (provider) => provider.getStorage(address, EIP1967_BEACON_SLOT, blockTag)),
          ]);
          implementation = hex32ToAddress(implSlot);
          admin = hex32ToAddress(adminSlot);
          beacon = hex32ToAddress(beaconSlot);
        } catch (err) {
          proxyError = err instanceof Error ? err.message : String(err);
        }
        let implementationCodeHash: string | null = null;
        if (implementation) {
          try {
            const implementationCode = await withChainRpcRetry(chain, (provider) => provider.send("eth_getCode", [implementation, blockTag]));
            implementationCodeHash = typeof implementationCode === "string" ? formatRpcCode(implementationCode, blockTag).codeHash : null;
          } catch (err) {
            proxyError = proxyError ?? (err instanceof Error ? err.message : String(err));
          }
        }
        const verifiedImplementation = source?.implementation && source.implementation.startsWith("0x") ? source.implementation : null;
        return jsonResult({
          ok: true,
          chain,
          address,
          ...formatRpcCode(bytecode, blockTag),
          ...classifyEip7702Code(bytecode),
          ...runtimeCodeContext(bytecode, implementation),
          eip1967: { implementation, admin, beacon, implementationCodeHash, error: proxyError },
          implementationMatchesVerified: source == null || implementation == null || verifiedImplementation == null
            ? null
            : implementation.toLowerCase() === verifiedImplementation.toLowerCase(),
          source: source ? {
            sourceKind: source.sourceKind,
            compilerVersion: source.compilerVersion,
            optimizer: source.optimizer,
            evmVersion: source.evmVersion,
            corresponds: source.deployment.corresponds,
            verified: source.verified,
          } : null,
        });
      } catch (err) {
        return toolErrorResult(err);
      }
    },
  );

  server.registerTool(
    "evm_get_block_by_number",
    {
      description: "Canonical block hash, parent hash, state root, timestamp, beneficiary, ordered transaction hashes, and chain id.",
      inputSchema: {
        chain: z.string().describe(CHAIN_PARAM_DESCRIPTION),
        blockNumber: z.number().int().nonnegative().describe("Block height"),
      },
      annotations: readOnly,
    },
    async (args) => {
      try {
        const input = BlockByNumberInput.parse(args);
        const chain = input.chain.toLowerCase();
        const blockTag = `0x${input.blockNumber.toString(16)}`;
        const raw = await withChainRpcRetry(chain, (provider) =>
          sendOrNull(provider, "eth_getBlockByNumber", [blockTag, false]),
        );
        return jsonResult({ ok: true, chain, chainId: resolveEvmChain(chain).chainId, ...formatRpcBlock(raw) });
      } catch (err) {
        return toolErrorResult(err);
      }
    },
  );

  server.registerTool(
    "evm_get_transaction_state_diff",
    {
      description:
        "SSTORE before and after values from a state diff. A changed word is labeled supply-candidate only when its delta equals that token's logged mint minus burn. Balance and allowance mapping slots are not decoded. Allowance after is the Approval log. Allowance before is read at the parent block only when this transaction is index 0. A public RPC that rejects tracing still returns the log rows.",
      inputSchema: {
        chain: z.string().describe(CHAIN_PARAM_DESCRIPTION),
        hash: z.string().describe("Transaction hash (0x plus 64 hex characters)"),
      },
      annotations: readOnly,
    },
    async (args) => {
      try {
        const input = TxHashInput.parse(args);
        const chain = input.chain.toLowerCase();
        const hash = requireTxHash(input.hash);
        const receiptRaw = await withChainRpcRetry(chain, (provider) => sendOrNull(provider, "eth_getTransactionReceipt", [hash])).catch(() => null);
        const receipt = formatRpcReceipt(receiptRaw);
        if (receipt.transactionHash == null) throw new ToolError("Transaction receipt was not found");
        let diff: Awaited<ReturnType<typeof transactionStateDiff>> | null = null;
        let diffError: string | null = null;
        try {
          diff = await transactionStateDiff(chain, hash);
        } catch (err) {
          diffError = err instanceof Error ? err.message : String(err);
        }
        const approvals = collectApprovals(receipt.logs).slice(0, 8);
        const exactBefore = receipt.transactionIndex === 0 && receipt.blockNumber != null && receipt.blockNumber > 0;
        const provider = getProvider(chain);
        const parentTag = exactBefore ? `0x${(receipt.blockNumber! - 1).toString(16)}` : null;
        const before = parentTag == null ? [] : await Promise.all(approvals.map(async (row) => {
          if (!row.owner || !row.spender) return { token: row.token, owner: row.owner, spender: row.spender, before: null };
          const value = await bestEffortRead(() => readContractFunction(
            chain,
            provider,
            row.token,
            ["function allowance(address,address) view returns (uint256)"],
            "allowance",
            [row.owner, row.spender],
            parentTag,
          ));
          return { token: row.token, owner: row.owner, spender: row.spender, before: typeof value === "bigint" ? value.toString() : null };
        }));
        return jsonResult({
          ok: true,
          chain,
          hash,
          scope: "transaction",
          source: diff?.source ?? null,
          truncated: diff?.truncated ?? false,
          changes: diff?.changes ?? [],
          diffError,
          ...accountingStores(diff?.changes ?? [], tokenAccounting(receipt.logs).supplyChanges),
          ...tokenAccounting(receipt.logs),
          allowances: allowanceChanges(approvals, before, exactBefore),
        });
      } catch (err) {
        return toolErrorResult(err);
      }
    },
  );

  server.registerTool(
    "evm_get_verified_source",
    {
      description:
        "Verified Solidity, compiler metadata, and the source files Etherscan or Sourcify returned, including an import report. A relative import is complete only when that file is in the returned tree. Pass blockNumber to attach the implementation bytecode hash at that block and the implementation's current verified tree. The tree is capped, unverified bytecode is not decompiled, and the compiler metadata is the current verification, not a historical recompile.",
      inputSchema: {
        chain: z.string().describe(CHAIN_PARAM_DESCRIPTION),
        address: z.string().describe("Contract address (0x…)"),
        blockNumber: z.number().int().nonnegative().optional().describe("Block at which the proxy implementation and code hash are read"),
      },
      annotations: readOnly,
    },
    async (args) => {
      try {
        const input = VerifiedSourceInput.parse(args);
        const chain = input.chain.toLowerCase();
        const address = requireAddress(input.address, "address");
        const source = await verifiedSource(chain, address);
        let historical = null;
        if (input.blockNumber != null) {
          const tag = `0x${input.blockNumber.toString(16)}`;
          const [bytecode, slot] = await Promise.all([
            withChainRpcRetry(chain, (provider) => provider.send("eth_getCode", [address, tag])),
            withChainRpcRetry(chain, (provider) => provider.getStorage(address, EIP1967_IMPLEMENTATION_SLOT, tag)),
          ]);
          const implementation = hex32ToAddress(slot);
          const implementationBytecode = implementation
            ? await withChainRpcRetry(chain, (provider) => provider.send("eth_getCode", [implementation, tag]))
            : null;
          const implementationSource = implementation ? await verifiedSource(chain, implementation) : null;
          const verifiedImplementation = source.implementation?.toLowerCase() ?? null;
          historical = {
            blockNumber: input.blockNumber,
            codeHash: typeof bytecode === "string" ? formatRpcCode(bytecode, tag).codeHash : null,
            implementation,
            implementationCodeHash: typeof implementationBytecode === "string" ? formatRpcCode(implementationBytecode, tag).codeHash : null,
            verifiedImplementation: source.implementation,
            implementationMatchesVerified: implementation == null || verifiedImplementation == null ? null : implementation.toLowerCase() === verifiedImplementation,
            implementationSourceKind: implementationSource?.sourceKind ?? null,
            implementationCorresponds: implementationSource?.deployment.corresponds ?? null,
            implementationCompiler: implementationSource?.compilerVersion ?? null,
            bytecodeHashCompared: false,
            files: implementationSource?.files ?? null,
            imports: implementationSource?.imports ?? null,
            sourceTruncated: implementationSource?.sourceTruncated ?? null,
          };
        }
        return jsonResult({ ok: true, chain, address, ...source, historical });
      } catch (err) {
        return toolErrorResult(err);
      }
    },
  );

  server.registerTool(
    "archive_rpc_probe",
    {
      description:
        "Without a block, checks historical state, code, receipts, and tracing about 1000000 blocks behind head. With blockNumber, checks code, storage, a call, and a trace at that block, and samples up to 6 older blocks for the served range. The sample is not an exact archive boundary unless rangeExact is true.",
      inputSchema: {
        chain: z.string().describe(CHAIN_PARAM_DESCRIPTION),
        blockNumber: z.number().int().nonnegative().optional().describe("Block at which code, storage, and a call are checked"),
        address: z.string().optional().describe("Account to read at blockNumber. Defaults to 0x0000000000000000000000000000000000000001"),
      },
      annotations: readOnly,
    },
    async (args) => {
      try {
        const input = ArchiveProbeInput.parse(args);
        const chain = input.chain.toLowerCase();
        if (input.blockNumber != null) {
          const address = input.address ? requireAddress(input.address, "address") : "0x0000000000000000000000000000000000000001";
          const probe = await archiveProbeAtBlock(chain, input.blockNumber, address);
          return jsonResult({ ok: true, chain, chainId: resolveEvmChain(chain).chainId, mode: "block", ...probe });
        }
        const probe = await archiveProbe(chain);
        return jsonResult({ ok: true, chain, chainId: resolveEvmChain(chain).chainId, mode: "head-window", ...probe });
      } catch (err) {
        return toolErrorResult(err);
      }
    },
  );

  const simulationSchema = {
    chain: z.string().describe(CHAIN_PARAM_DESCRIPTION),
    blockNumber: z.number().int().nonnegative().optional().describe("Block to simulate against. Defaults to latest."),
    calls: z.array(z.object({
      from: z.string().optional().describe("Caller override"),
      to: z.string().optional(),
      data: z.string().optional(),
      input: z.string().optional(),
      value: z.string().optional().describe("Decimal or hex wei"),
    })).min(1).max(8),
    stateOverrides: z.array(z.object({
      address: z.string(),
      balance: z.string().optional(),
      nonce: z.number().int().nonnegative().optional(),
      code: z.string().optional(),
      stateDiff: z.array(z.object({ slot: z.string(), value: z.string() })).max(32).optional(),
    })).max(16).optional(),
    warpSeconds: z.number().int().nonnegative().max(315360000).optional().describe("Move the simulated block timestamp forward by this many seconds. The calls stay in one block."),
  };
  const executeSimulation = async (args: { chain: string; blockNumber?: number; warpSeconds?: number; calls: { from?: string; to?: string; data?: string; input?: string; value?: string }[]; stateOverrides?: { address: string; balance?: string; nonce?: number; code?: string; stateDiff?: { slot: string; value: string }[] }[] }) => {
    const input = SimulateInput.parse(args);
    const chain = input.chain.toLowerCase();
    const blockTag = input.blockNumber != null ? `0x${input.blockNumber.toString(16)}` : "latest";
    const params = buildSimulationParams(input, blockTag);
    let warpedTimestamp: number | null = null;
    if (input.warpSeconds != null && input.warpSeconds > 0) {
      const block = await withChainRpcRetry(chain, (provider) => provider.send("eth_getBlockByNumber", [blockTag, false])) as { timestamp?: unknown } | null;
      const timestamp = parseRpcBlockNumber(block?.timestamp);
      warpedTimestamp = timestamp + input.warpSeconds;
      const body = params[0] as { blockStateCalls: { blockOverrides?: { time: string } }[] };
      body.blockStateCalls[0].blockOverrides = { time: `0x${warpedTimestamp.toString(16)}` };
    }
    try {
      const raw = await withChainRpcRetry(chain, (provider) => provider.send("eth_simulateV1", params));
      return { input, chain, blockTag, warpedTimestamp, simulation: formatSimulation(raw) };
    } catch (err) {
      throw unsupportedHint(err, SIMULATE_HINT);
    }
  };
  const readSimulation = async (args: { chain: string; blockNumber?: number; calls: { from?: string; to?: string; data?: string; input?: string; value?: string }[]; stateOverrides?: { address: string; balance?: string; nonce?: number; code?: string; stateDiff?: { slot: string; value: string }[] }[] }) => {
    try {
      const ran = await executeSimulation(args);
      const logs = ran.simulation.calls.flatMap((call) => call.logs);
      return jsonResult({
        ok: true,
        chain: ran.chain,
        pinnedBlock: ran.blockTag,
        warpedTimestamp: ran.warpedTimestamp,
        localFork: false,
        ...ran.simulation,
        assetDeltas: tokenAccounting(logs),
      });
    } catch (err) {
      return toolErrorResult(err);
    }
  };
  const readBundle = async (args: { chain: string; blockNumber?: number; calls: { from?: string; to?: string; data?: string; input?: string; value?: string }[]; stateOverrides?: { address: string; balance?: string; nonce?: number; code?: string; stateDiff?: { slot: string; value: string }[] }[] }) => {
    try {
      const ran = await executeSimulation(args);
      const logs = ran.simulation.calls.flatMap((call) => call.logs);
      return jsonResult({
        ok: true,
        chain: ran.chain,
        pinnedBlock: ran.blockTag,
        warpedTimestamp: ran.warpedTimestamp,
        ...ran.simulation,
        profitability: bundleProfitability(ran.input.calls, logs),
      });
    } catch (err) {
      return toolErrorResult(err);
    }
  };
  server.registerTool("evm_simulate_sequence", {
    description:
      "Sequential eth_simulateV1 calls against one pinned block, including a historical block. Later calls see earlier state changes, and assetDeltas sums the simulated Transfer logs. warpSeconds moves that block's timestamp forward. Nothing is broadcast. This is not a local Anvil fork, does not advance time between calls, and does not return raw storage diffs.",
    inputSchema: simulationSchema,
    annotations: readOnly,
  }, readSimulation);
  server.registerTool("evm_trace_call_sequence", {
    description:
      "Run up to 8 dependent calls against one pinned block with eth_simulateV1. Later calls see earlier state changes, and the sequence is isolated from canonical chain state. This does not start a local Anvil fork and does not return raw storage diffs.",
    inputSchema: simulationSchema,
    annotations: readOnly,
  }, readSimulation);
  server.registerTool("evm_simulate_transaction", {
    description:
      "Run a deposit, redemption, or other dependent call sequence against one pinned block with eth_simulateV1. Later calls see earlier state changes. This does not start a local Anvil fork and does not return raw storage diffs.",
    inputSchema: simulationSchema,
    annotations: readOnly,
  }, readSimulation);
  const bundleTool = {
    description:
      "Run up to 8 calls on one pinned historical block with eth_simulateV1 and report whether each from address gains an ERC-20 from the simulated Transfer logs. Later calls see earlier state changes. Nothing is broadcast. This is not a local Anvil fork, does not price tokens, and does not return raw storage diffs. Set from on each call to attribute profit.",
    inputSchema: simulationSchema,
    annotations: readOnly,
  };
  server.registerTool("evm_simulate_bundle", bundleTool, readBundle);
  server.registerTool("evm_simulate_transaction_bundle", bundleTool, readBundle);
  const readForkSimulation = async (args: { chain: string; blockNumber?: number; warpSeconds?: number; calls: { from?: string; to?: string; data?: string; input?: string; value?: string }[]; stateOverrides?: { address: string; balance?: string; nonce?: number; code?: string; stateDiff?: { slot: string; value: string }[] }[] }) => {
    try {
      const ran = await executeSimulation(args);
      const logs = ran.simulation.calls.flatMap((call) => call.logs);
      return jsonResult({
        ok: true,
        chain: ran.chain,
        pinnedBlock: ran.blockTag,
        historicalPin: ran.input.blockNumber != null,
        warpedTimestamp: ran.warpedTimestamp,
        ...ran.simulation,
        invariants: simulationInvariants(ran.input.calls, logs),
      });
    } catch (err) {
      return toolErrorResult(err);
    }
  };
  const forkSimulationTool = {
    description:
      "Run up to 8 calls with eth_simulateV1 at one historical block and check that simulated Transfer logs conserve each token. Pass blockNumber to pin the block. warpSeconds moves that one block's timestamp. Nothing is broadcast. This does not start a local Anvil fork, does not advance time between calls, and does not prove storage invariants.",
    inputSchema: simulationSchema,
    annotations: readOnly,
  };
  server.registerTool("evm_fork_simulate_sequence", forkSimulationTool, readForkSimulation);
  server.registerTool("fork_simulate_sequence", forkSimulationTool, readForkSimulation);
  server.registerTool("evm_fork_simulate", forkSimulationTool, readForkSimulation);
  server.registerTool("evm_run_fork_sequence", {
    description:
      "Run up to 8 calls with eth_simulateV1 on one pinned block. Later calls see earlier state changes. Optional assertions compare a call's success and return data, and token Transfer logs must conserve supply. Nothing is broadcast. This does not start a local Anvil fork, does not check who is authorized to send a transaction, and does not advance time between calls.",
    inputSchema: {
      ...simulationSchema,
      assertions: z.array(z.object({
        index: z.number().int().nonnegative().describe("Call index in the sequence"),
        success: z.boolean().optional().describe("Required success or revert"),
        returnData: z.string().optional().describe("Exact return data, 0x-prefixed"),
      })).max(8).optional(),
    },
    annotations: readOnly,
  }, async (args) => {
    try {
      const input = z.object({
        chain: z.string().min(1),
        blockNumber: z.number().int().nonnegative().optional(),
        calls: z.array(SimulateCall).min(1).max(8),
        stateOverrides: SimulateInput.shape.stateOverrides,
        warpSeconds: z.number().int().nonnegative().max(315360000).optional(),
        assertions: z.array(z.object({
          index: z.number().int().nonnegative(),
          success: z.boolean().optional(),
          returnData: z.string().optional(),
        })).max(8).optional(),
      }).parse(args);
      const ran = await executeSimulation(input);
      const logs = ran.simulation.calls.flatMap((call) => call.logs);
      const invariants = simulationInvariants(input.calls, logs);
      return jsonResult({
        ok: true,
        chain: ran.chain,
        pinnedBlock: ran.blockTag,
        historicalPin: ran.input.blockNumber != null,
        warpedTimestamp: ran.warpedTimestamp,
        ...ran.simulation,
        invariants,
        ...runForkAssertions(ran.simulation.calls, input.assertions ?? [], invariants.conserved),
      });
    } catch (err) {
      return toolErrorResult(err);
    }
  });

  server.registerTool(
    "evm_trace_actions",
    {
      description:
        "Find named calls inside one transaction trace. Reports whether every requested action, such as deposit and claim, executed in that same transaction.",
      inputSchema: {
        chain: z.string().describe(CHAIN_PARAM_DESCRIPTION),
        hash: z.string().describe("Transaction hash"),
        signatures: z.array(z.string()).min(1).max(8).describe("Function signatures or 4-byte selectors"),
      },
      annotations: readOnly,
    },
    async (args) => {
      try {
        const input = z.object({
          chain: z.string().min(1),
          hash: z.string().regex(/^0x[0-9a-fA-F]{64}$/),
          signatures: z.array(z.string().min(1)).min(1).max(8),
        }).parse(args);
        const chain = input.chain.toLowerCase();
        const traced = await traceTransaction(chain, requireTxHash(input.hash));
        const actions = collectActions(traced.root, input.signatures.map(toSelector));
        return jsonResult({ ok: true, chain, hash: input.hash, source: traced.source, ...actions });
      } catch (err) {
        return toolErrorResult(err);
      }
    },
  );

  server.registerTool(
    "evm_trace_creates",
    {
      description:
        "List CREATE and CREATE2 contracts from a transaction, including the new address and a CREATE2 address check when the salt is present.",
      inputSchema: {
        chain: z.string().describe(CHAIN_PARAM_DESCRIPTION),
        hash: z.string().describe("Transaction hash"),
      },
      annotations: readOnly,
    },
    async (args) => {
      try {
        const input = TxHashInput.parse(args);
        const chain = input.chain.toLowerCase();
        const hash = requireTxHash(input.hash);
        const traced = await traceTransaction(chain, hash);
        return jsonResult({ ok: true, chain, hash, source: traced.source, ...collectCreates(traced.root) });
      } catch (err) {
        return toolErrorResult(err);
      }
    },
  );

  server.registerTool(
    "evm_get_contract_creation",
    {
      description:
        "Creator, deployment transaction, and constructor initcode for one address. The explorer index supplies the transaction. A top-level creation uses that transaction's input. An internal creation uses the matching CREATE or CREATE2 frame. Chains without that index cannot be searched by address. Initcode is capped. Nothing is broadcast.",
      inputSchema: {
        chain: z.string().describe(CHAIN_PARAM_DESCRIPTION),
        address: z.string().describe("Deployed contract address"),
      },
      annotations: readOnly,
    },
    async (args) => {
      try {
        const input = z.object({ chain: z.string(), address: z.string() }).parse(args);
        const chain = input.chain.toLowerCase();
        const address = requireAddress(input.address, "address");
        let explorerError: string | null = null;
        let row: Record<string, unknown> | null = null;
        try {
          const result = await etherscanGet({
            chainid: String(etherscanChainId(chain)),
            module: "contract",
            action: "getcontractcreation",
            contractaddresses: address,
          });
          const first = Array.isArray(result) ? result[0] : null;
          if (first && typeof first === "object") row = first as Record<string, unknown>;
        } catch (err) {
          explorerError = err instanceof Error ? err.message : String(err);
        }
        const txHash = typeof row?.txHash === "string" ? row.txHash : null;
        if (!txHash) {
          return jsonResult({
            ok: true,
            chain,
            address,
            found: false,
            explorerError,
            reason: "No deployment transaction was indexed for this address.",
          });
        }
        const hash = requireTxHash(txHash);
        const tx = formatRpcTransaction(await withChainRpcRetry(chain, (provider) => sendOrNull(provider, "eth_getTransactionByHash", [hash])));
        const creator = typeof row?.contractCreator === "string" && row.contractCreator ? row.contractCreator : tx.from;
        const factory = typeof row?.contractFactory === "string" && row.contractFactory ? row.contractFactory : null;
        let creation: Record<string, unknown> | null = null;
        if (tx.contractCreation) {
          const initCode = tx.initCode ?? "0x";
          creation = {
            kind: "transaction",
            deployer: tx.from,
            initCode: initCode.length <= 8000 ? initCode : initCode.slice(0, 8000),
            initCodeBytes: initCode === "0x" ? 0 : (initCode.length - 2) / 2,
            initCodeTruncated: initCode.length > 8000,
            constructorCalls: null,
          };
        } else {
          try {
            const traced = await traceTransaction(chain, hash);
            const matched = creationForAddress(traced.root, address);
            creation = matched
              ? { kind: matched.type, deployer: matched.deployer, initCode: matched.initCode, initCodeBytes: matched.initCodeBytes, initCodeTruncated: matched.initCodeTruncated, constructorCalls: matched.constructorCalls }
              : { kind: "internal", deployer: null, initCode: null, initCodeBytes: null, initCodeTruncated: false, constructorCalls: null, reason: "The trace did not include a CREATE for this address." };
          } catch (err) {
            creation = {
              kind: "internal",
              deployer: null,
              initCode: null,
              initCodeBytes: null,
              initCodeTruncated: false,
              constructorCalls: null,
              traceError: err instanceof Error ? err.message : String(err),
            };
          }
        }
        return jsonResult({
          ok: true,
          chain,
          address,
          found: true,
          creator,
          factory,
          hash,
          blockNumber: tx.blockNumber,
          creation,
        });
      } catch (err) {
        return toolErrorResult(err);
      }
    },
  );

  server.registerTool(
    "evm_trace_create2",
    {
      description:
        "CREATE2 deployments in one transaction: deployer, salt, initialization code, and calls made while the constructor ran. Nothing is broadcast.",
      inputSchema: {
        chain: z.string().describe(CHAIN_PARAM_DESCRIPTION),
        hash: z.string().describe("Transaction hash (0x plus 64 hex characters)"),
      },
      annotations: readOnly,
    },
    async (args) => {
      try {
        const input = TxHashInput.parse(args);
        const chain = input.chain.toLowerCase();
        const hash = requireTxHash(input.hash);
        const traced = await traceTransaction(chain, hash);
        return jsonResult({ ok: true, chain, hash, source: traced.source, ...collectCreate2(traced.root) });
      } catch (err) {
        return toolErrorResult(err);
      }
    },
  );

  const assetFlowTool = {
    description:
      "Normalize one transaction's ERC-20 transfers and native balance changes. Gas is separated from the sender's native delta. Pass account and vault to include share, asset, allowance, and a debtOf, borrowBalanceOf, or totalDebt reading. Liability after the transaction is not decoded from storage. Nothing is broadcast.",
    inputSchema: {
      chain: z.string().describe(CHAIN_PARAM_DESCRIPTION),
      hash: z.string().describe("Transaction hash"),
      attackers: z.array(z.string()).max(8).optional().describe("Addresses whose net gain is summed. Defaults to the transaction sender."),
      reserves: z.array(z.string()).max(8).optional().describe("Reserve addresses whose net change is summed."),
      account: z.string().optional().describe("Account whose vault position is compared. Requires vault."),
      vault: z.string().optional().describe("Vault whose shares and debt views are read. Requires account."),
      asset: z.string().optional().describe("Asset token for the vault position. Discovered from asset() when omitted."),
    },
    annotations: readOnly,
  };
  const readAssetFlows = async (args: { chain: string; hash: string; attackers?: string[]; reserves?: string[]; account?: string; vault?: string; asset?: string }) => {
    try {
      const input = z.object({
        chain: z.string().min(1),
        hash: z.string().regex(/^0x[0-9a-fA-F]{64}$/),
        attackers: z.array(z.string()).max(8).optional(),
        reserves: z.array(z.string()).max(8).optional(),
        account: z.string().optional(),
        vault: z.string().optional(),
        asset: z.string().optional(),
      }).parse(args);
      if ((input.account == null) !== (input.vault == null)) throw new ToolError("Pass account and vault together");
      const chain = input.chain.toLowerCase();
      const hash = requireTxHash(input.hash);
      const tx = await withChainRpcRetry(chain, (provider) => sendOrNull(provider, "eth_getTransactionByHash", [hash])) as Record<string, unknown>;
      const receipt = await withChainRpcRetry(chain, (provider) => sendOrNull(provider, "eth_getTransactionReceipt", [hash])) as Record<string, unknown>;
      let changes: { address: string; balance: { before: string | null; after: string | null } | null }[] = [];
      let stateDiffError: string | null = null;
      try {
        const diff = await transactionStateDiff(chain, hash);
        changes = diff.changes;
      } catch (err) {
        stateDiffError = err instanceof Error ? err.message : String(err);
      }
      const formatted = formatRpcReceipt(receipt);
      const flows = reconcileAssetFlows({
        from: String(tx.from),
        logs: formatted.logs,
        changes,
        gasUsed: typeof receipt.gasUsed === "string" ? receipt.gasUsed : null,
        effectiveGasPrice: typeof receipt.effectiveGasPrice === "string"
          ? receipt.effectiveGasPrice
          : typeof tx.gasPrice === "string" ? tx.gasPrice : null,
        attackers: input.attackers?.map((address) => requireAddress(address, "attacker")),
        reserves: input.reserves?.map((address) => requireAddress(address, "reserve")),
      });
      const position = input.account && input.vault
        ? await readVaultPosition(
          chain,
          formatted,
          requireAddress(input.account, "account"),
          requireAddress(input.vault, "vault"),
          input.asset ? requireAddress(input.asset, "asset") : null,
        )
        : null;
      return jsonResult({ ok: true, chain, hash, stateDiffError, ...flows, position });
    } catch (err) {
      return toolErrorResult(err);
    }
  };
  server.registerTool("evm_asset_flows", assetFlowTool, readAssetFlows);
  server.registerTool("evm_asset_flow", assetFlowTool, readAssetFlows);

  const transactionAssetDeltaTool = {
    description:
      "Reconcile one transaction's ETH and ERC-20 balance changes, ETH and wrapped-ETH conversions, flash-loan repayments, pool losses, and beneficiary proceeds. Flash loans cover Uniswap v3 Flash, Aave v2 and v3, Balancer, and ERC-3156. Beneficiary proceeds stay empty until beneficiaries are passed. Nothing is broadcast.",
    inputSchema: {
      chain: z.string().describe(CHAIN_PARAM_DESCRIPTION),
      hash: z.string().describe("Transaction hash"),
      pools: z.array(z.string()).max(8).optional().describe("Pool addresses whose negative token nets are losses."),
      beneficiaries: z.array(z.string()).max(8).optional().describe("Addresses whose positive token and native deltas are proceeds."),
    },
    annotations: readOnly,
  };
  const readTransactionAssetDeltas = async (args: { chain: string; hash: string; pools?: string[]; beneficiaries?: string[] }) => {
      try {
        const input = z.object({
          chain: z.string(),
          hash: z.string(),
          pools: z.array(z.string()).max(8).optional(),
          beneficiaries: z.array(z.string()).max(8).optional(),
        }).parse(args);
        const chain = input.chain.toLowerCase();
        const hash = requireTxHash(input.hash);
        const [txRaw, receiptRaw] = await Promise.all([
          withChainRpcRetry(chain, (provider) => sendOrNull(provider, "eth_getTransactionByHash", [hash])),
          withChainRpcRetry(chain, (provider) => sendOrNull(provider, "eth_getTransactionReceipt", [hash])),
        ]);
        const tx = formatRpcTransaction(txRaw);
        const receipt = formatRpcReceipt(receiptRaw);
        if (receipt.transactionHash == null) throw new ToolError("Transaction receipt was not found");
        let native: { address: string; delta: string }[] = [];
        let stateDiffError: string | null = null;
        try {
          const diff = await transactionStateDiff(chain, hash);
          native = annotateBalanceDeltas(diff.changes).flatMap((change) => {
            if (!change.balance?.before || !change.balance.after) return [];
            return [{ address: change.address, delta: (BigInt(change.balance.after) - BigInt(change.balance.before)).toString() }];
          });
        } catch (err) {
          stateDiffError = err instanceof Error ? err.message : String(err);
        }
        return jsonResult({
          ok: true,
          chain,
          hash,
          from: tx.from,
          stateDiffError,
          ...assetDeltas({
            logs: receipt.logs,
            native,
            pools: input.pools?.map((address) => requireAddress(address, "pool")),
            beneficiaries: input.beneficiaries?.map((address) => requireAddress(address, "beneficiary")),
          }),
          conversions: tokenBalanceDeltas({
            logs: receipt.logs,
            txTo: tx.to,
            txValue: tx.value,
            nativeNets: native.map((row) => ({ address: row.address, net: row.delta })),
          }).conversions,
        });
      } catch (err) {
        return toolErrorResult(err);
      }
  };
  server.registerTool("evm_get_asset_deltas", transactionAssetDeltaTool, readTransactionAssetDeltas);
  server.registerTool("evm_get_transaction_asset_deltas", transactionAssetDeltaTool, readTransactionAssetDeltas);

  server.registerTool(
    "evm_execution_sequence",
    {
      description:
        "Run a labeled cross-contract sequence with eth_simulateV1 and report each step's result plus token-balance deltas for watched accounts. Nothing is broadcast.",
      inputSchema: {
        chain: z.string().describe(CHAIN_PARAM_DESCRIPTION),
        blockNumber: z.number().int().nonnegative().optional(),
        steps: z.array(z.object({
          label: z.string().optional(),
          from: z.string().optional(),
          to: z.string().optional(),
          data: z.string().optional(),
          abi: z.array(z.string()).optional(),
          function: z.string().optional(),
          args: z.array(z.unknown()).optional(),
          value: z.string().optional(),
        })).min(1).max(6),
        watchers: z.array(z.object({
          address: z.string(),
          token: z.string(),
        })).max(4).optional(),
      },
      annotations: readOnly,
    },
    async (args) => {
      try {
        const input = z.object({
          chain: z.string().min(1),
          blockNumber: z.number().int().nonnegative().optional(),
          steps: z.array(AuditCall).min(1).max(6),
          watchers: z.array(z.object({ address: z.string(), token: z.string() })).max(4).optional(),
        }).parse(args);
        const chain = input.chain.toLowerCase();
        const blockTag = input.blockNumber != null ? `0x${input.blockNumber.toString(16)}` : "latest";
        const watchers = input.watchers ?? [];
        const steps = input.steps.map(encodeAuditCall);
        const reads = watchers.map((watcher) => balanceOfCall(watcher.token, watcher.address));
        const calls = [...reads];
        for (const step of steps) {
          calls.push(step);
          calls.push(...reads);
        }
        const simulated = await simulateCalls(chain, blockTag, calls);
        const readingRows: string[][] = [];
        for (let reading = 0; reading <= steps.length; reading++) {
          const start = reading * (reads.length + 1);
          readingRows.push(reads.map((_, index) => uint256Return(simulated.calls[start + index]?.returnData) ?? "0"));
        }
        const deltas = sequenceBalanceDeltas(readingRows, steps.length);
        return jsonResult({
          ok: true,
          chain,
          mode: simulated.mode,
          localFork: false,
          steps: steps.map((step, index) => {
            const callIndex = reads.length + index * (reads.length + 1);
            const call = simulated.calls[callIndex];
            return {
              label: input.steps[index].label ?? `step ${index}`,
              to: step.to ?? null,
              success: call?.success ?? false,
              returnData: call?.returnData ?? "0x",
              gasUsed: call?.gasUsed ?? null,
              logs: call?.logs ?? [],
              watcherDeltas: watchers.map((watcher, watcherIndex) => ({
                address: requireAddress(watcher.address, "address"),
                token: requireAddress(watcher.token, "token"),
                before: readingRows[index]?.[watcherIndex] ?? "0",
                after: readingRows[index + 1]?.[watcherIndex] ?? "0",
                delta: deltas[index]?.deltas[watcherIndex] ?? "0",
              })),
            };
          }),
        });
      } catch (err) {
        return toolErrorResult(err);
      }
    },
  );

  server.registerTool(
    "evm_fresh_identity_check",
    {
      description:
        "Run one call, then the same call from a fresh address or a freshly coded contract, in one eth_simulateV1. Reports whether the action is repeatable with that new identity. Nothing is broadcast.",
      inputSchema: {
        chain: z.string().describe(CHAIN_PARAM_DESCRIPTION),
        from: z.string().describe("Original caller"),
        to: z.string(),
        data: z.string().optional(),
        abi: z.array(z.string()).optional(),
        function: z.string().optional(),
        args: z.array(z.unknown()).optional(),
        value: z.string().optional(),
        freshAddress: z.string().optional(),
        runtimeCode: z.string().optional().describe("Runtime bytecode planted on the fresh address before the second call."),
      },
      annotations: readOnly,
    },
    async (args) => {
      try {
        const input = z.object({
          chain: z.string().min(1),
          from: z.string(),
          to: z.string().optional(),
          data: z.string().optional(),
          abi: z.array(z.string()).optional(),
          function: z.string().optional(),
          args: z.array(z.unknown()).optional(),
          value: z.string().optional(),
          freshAddress: z.string().optional(),
          runtimeCode: z.string().optional(),
        }).parse(args);
        const chain = input.chain.toLowerCase();
        const from = requireAddress(input.from, "from");
        const freshAddress = requireAddress(input.freshAddress ?? "0x00000000000000000000000000000000000000f1", "freshAddress");
        const encoded = encodeAuditCall(input);
        const original = { ...encoded, from };
        const fresh = { ...encoded, from: freshAddress };
        const stateOverrides = input.runtimeCode
          ? { [freshAddress]: { code: input.runtimeCode } }
          : undefined;
        const simulated = await simulateCalls(chain, "latest", [original, fresh], stateOverrides);
        const verdict = freshIdentityResult(simulated.calls[0]?.success ?? false, simulated.calls[1]?.success ?? false);
        return jsonResult({
          ok: true,
          chain,
          freshAddress,
          localFork: false,
          ...verdict,
          original: simulated.calls[0] ?? null,
          fresh: simulated.calls[1] ?? null,
        });
      } catch (err) {
        return toolErrorResult(err);
      }
    },
  );

  server.registerTool(
    "evm_compare_view_mutator",
    {
      description:
        "Compare a view call with a simulated state-changing call. Without a watch token, return data is compared. With a watch token and account, the view's uint256 is compared with that account's balance change.",
      inputSchema: {
        chain: z.string().describe(CHAIN_PARAM_DESCRIPTION),
        view: z.object({
          to: z.string(),
          data: z.string().optional(),
          abi: z.array(z.string()).optional(),
          function: z.string().optional(),
          args: z.array(z.unknown()).optional(),
        }),
        mutator: z.object({
          from: z.string().optional(),
          to: z.string(),
          data: z.string().optional(),
          abi: z.array(z.string()).optional(),
          function: z.string().optional(),
          args: z.array(z.unknown()).optional(),
          value: z.string().optional(),
        }),
        watch: z.object({
          token: z.string(),
          account: z.string(),
        }).optional(),
      },
      annotations: readOnly,
    },
    async (args) => {
      try {
        const input = z.object({
          chain: z.string().min(1),
          view: AuditCall,
          mutator: AuditCall,
          watch: z.object({ token: z.string(), account: z.string() }).optional(),
        }).parse(args);
        const chain = input.chain.toLowerCase();
        const block = await getLatestBlock(chain);
        const blockTag = `0x${block.blockNumber.toString(16)}`;
        const viewCall = encodeAuditCall(input.view);
        let viewSuccess = true;
        let viewReturn = "0x";
        try {
          const returned = await withChainRpcRetry(chain, (provider) =>
            provider.call({ to: viewCall.to, data: viewCall.input, blockTag: block.blockNumber }),
          );
          viewReturn = typeof returned === "string" ? returned : "0x";
        } catch (err) {
          if (isNonContractRpcError(err)) throw err;
          viewSuccess = false;
        }
        const mutator = encodeAuditCall(input.mutator);
        let balanceDelta: string | null = null;
        let mutatorResult: { success: boolean; returnData: string } | null = null;
        if (input.watch) {
          const read = balanceOfCall(input.watch.token, input.watch.account);
          const simulated = await simulateCalls(chain, blockTag, [read, mutator, read]);
          const before = uint256Return(simulated.calls[0]?.returnData);
          const after = uint256Return(simulated.calls[2]?.returnData);
          balanceDelta = before != null && after != null ? (BigInt(after) - BigInt(before)).toString() : null;
          mutatorResult = { success: simulated.calls[1]?.success ?? false, returnData: simulated.calls[1]?.returnData ?? "0x" };
        } else {
          const simulated = await simulateCalls(chain, blockTag, [mutator]);
          mutatorResult = { success: simulated.calls[0]?.success ?? false, returnData: simulated.calls[0]?.returnData ?? "0x" };
        }
        const comparison = compareSettlement(
          viewSuccess ? viewReturn : null,
          mutatorResult.success ? mutatorResult.returnData : null,
          balanceDelta,
        );
        return jsonResult({
          ok: true,
          chain,
          blockNumber: block.blockNumber,
          localFork: false,
          view: { success: viewSuccess, returnData: viewReturn },
          mutator: mutatorResult,
          balanceDelta,
          ...comparison,
        });
      } catch (err) {
        return toolErrorResult(err);
      }
    },
  );

  const rawCallTool = {
      description:
        "eth_call with raw calldata, for a selector that has no ABI. Returns the hex result, or the revert data when the call reverts. Nothing is broadcast.",
      inputSchema: {
        chain: z.string().describe(CHAIN_PARAM_DESCRIPTION),
        to: z.string().describe("Contract address"),
        data: z.string().describe("Raw calldata, 0x plus an even number of hex characters"),
        from: z.string().optional().describe("Caller override"),
        ...blockInputSchema,
      },
      annotations: readOnly,
  };
  const readRawCall = async (args: {
    chain: string;
    to: string;
    data: string;
    from?: string;
    blockTag?: string | number;
    blockNumber?: number;
  }) => {
      try {
        const input = z.object({
          chain: z.string().min(1),
          to: z.string().min(1),
          data: z.string().min(1),
          from: z.string().optional(),
          ...BlockArgsShape,
        }).parse(args);
        const chain = input.chain.toLowerCase();
        const to = requireAddress(input.to, "to");
        const from = input.from ? requireAddress(input.from, "from") : undefined;
        const data = input.data.trim().toLowerCase();
        if (!/^0x[0-9a-f]*$/.test(data) || data.length % 2 !== 0 || data.length > 100_000) {
          throw new ToolError("data must be 0x plus an even number of hex characters, at most 100000 characters");
        }
        const provider = getProvider(chain);
        const readBlock = await prepareReadBlock(chain, provider, input);
        try {
          const returnData = await withChainRpcRetry(chain, (rpc) =>
            rpc.call({ to, data, from, blockTag: readBlock.blockTag }),
          );
          return jsonResult({
            ok: true,
            chain,
            blockNumber: readBlock.blockNumber,
            to,
            success: true,
            returnData: typeof returnData === "string" ? returnData : "0x",
          });
        } catch (err) {
          if (isNonContractRpcError(err)) throw err;
          const revert = err && typeof err === "object" && "data" in err && typeof err.data === "string" ? err.data : null;
          return jsonResult({
            ok: true,
            chain,
            blockNumber: readBlock.blockNumber,
            to,
            success: false,
            returnData: revert,
            error: err instanceof Error ? err.message : String(err),
          });
        }
      } catch (err) {
        return toolErrorResult(err);
      }
  };
  server.registerTool("evm_call_raw", rawCallTool, readRawCall);
  server.registerTool("evm_raw_call", {
    ...rawCallTool,
    description: "Alias of evm_call_raw. eth_call with raw calldata at a block, for a selector that has no ABI.",
  }, readRawCall);

  server.registerTool(
    "evm_analyze_asset_share_invariants",
    {
      description:
        "Compare ERC-4626 convert and preview quotes for one asset amount and one share amount. Reports a round trip that returns more than it started with, a redeem or withdraw that beats convertToAssets or convertToShares, and an empty vault that already holds assets. It checks the supplied amounts only and does not broadcast a transaction.",
      inputSchema: {
        chain: z.string().describe(CHAIN_PARAM_DESCRIPTION),
        vault: z.string().describe("ERC-4626 vault address"),
        assets: z.string().optional().describe("Asset amount in raw units. Defaults to 1e18."),
        shares: z.string().optional().describe("Share amount in raw units. Defaults to 1e18."),
        ...blockInputSchema,
      },
      annotations: readOnly,
    },
    async (args) => {
      try {
        const input = z.object({
          chain: z.string().min(1),
          vault: z.string().min(1),
          assets: z.string().optional(),
          shares: z.string().optional(),
          ...BlockArgsShape,
        }).parse(args);
        const chain = input.chain.toLowerCase();
        const provider = getProvider(chain);
        const readBlock = await prepareReadBlock(chain, provider, input);
        const vault = requireAddress(input.vault, "vault");
        const assets = requireDecimal(input.assets ?? "1000000000000000000", "assets");
        const shares = requireDecimal(input.shares ?? "1000000000000000000", "shares");
        const readUint = async (name: string, callArgs: unknown[]) => optionalUint(await bestEffortRead(() =>
          readContractFunction(chain, provider, vault, ERC4626_VAULT_ABI, name, callArgs, readBlock.blockTag),
        ));
        const [
          totalAssets,
          totalSupply,
          convertToShares,
          convertToAssets,
          previewDeposit,
          previewRedeem,
          previewMint,
          previewWithdraw,
          sharesForOneAssetUnit,
        ] = await Promise.all([
          readUint("totalAssets", []),
          readUint("totalSupply", []),
          readUint("convertToShares", [assets]),
          readUint("convertToAssets", [shares]),
          readUint("previewDeposit", [assets]),
          readUint("previewRedeem", [shares]),
          readUint("previewMint", [shares]),
          readUint("previewWithdraw", [assets]),
          readUint("convertToShares", [1n]),
        ]);
        const [assetsFromConvertedShares, sharesFromConvertedAssets, assetsFromDepositPreview] = await Promise.all([
          convertToShares == null ? Promise.resolve(null) : readUint("convertToAssets", [convertToShares]),
          convertToAssets == null ? Promise.resolve(null) : readUint("convertToShares", [convertToAssets]),
          previewDeposit == null ? Promise.resolve(null) : readUint("convertToAssets", [previewDeposit]),
        ]);
        const verdict = analyzeAssetShareQuotes({
          assets,
          shares,
          totalAssets,
          totalSupply,
          convertToShares,
          convertToAssets,
          assetsFromConvertedShares,
          sharesFromConvertedAssets,
          previewDeposit,
          assetsFromDepositPreview,
          previewRedeem,
          previewMint,
          previewWithdraw,
          sharesForOneAssetUnit,
        });
        return jsonResult({
          ok: true,
          chain,
          blockNumber: readBlock.blockNumber,
          vault,
          assets: assets.toString(),
          shares: shares.toString(),
          quotes: {
            totalAssets: totalAssets?.toString() ?? null,
            totalSupply: totalSupply?.toString() ?? null,
            convertToShares: convertToShares?.toString() ?? null,
            convertToAssets: convertToAssets?.toString() ?? null,
            assetsFromConvertedShares: assetsFromConvertedShares?.toString() ?? null,
            sharesFromConvertedAssets: sharesFromConvertedAssets?.toString() ?? null,
            previewDeposit: previewDeposit?.toString() ?? null,
            assetsFromDepositPreview: assetsFromDepositPreview?.toString() ?? null,
            previewRedeem: previewRedeem?.toString() ?? null,
            previewMint: previewMint?.toString() ?? null,
            previewWithdraw: previewWithdraw?.toString() ?? null,
          },
          ...verdict,
        });
      } catch (err) {
        return toolErrorResult(err);
      }
    },
  );

  const balanceChangesTool = {
      description:
        "Token and native deltas caused by one transaction. Token nets come from that transaction's Transfer logs, and native value comes from its successful CALL, CREATE, and CREATE2 frames. This is not a difference between two block-end balances. Gas is charged to the sender and is not part of the native zero-sum. Nothing is broadcast.",
      inputSchema: {
        chain: z.string().describe(CHAIN_PARAM_DESCRIPTION),
        hash: z.string().describe("Transaction hash (0x plus 64 hex characters)"),
      },
      annotations: readOnly,
  };
  const readBalanceChanges = async (args: { chain: string; hash: string }) => {
      try {
        const input = TxHashInput.parse(args);
        const chain = input.chain.toLowerCase();
        const hash = requireTxHash(input.hash);
        const [txRaw, receiptRaw] = await Promise.all([
          withChainRpcRetry(chain, (provider) => sendOrNull(provider, "eth_getTransactionByHash", [hash])),
          withChainRpcRetry(chain, (provider) => sendOrNull(provider, "eth_getTransactionReceipt", [hash])),
        ]);
        const tx = formatRpcTransaction(txRaw);
        const receipt = formatRpcReceipt(receiptRaw);
        let source: string | null = null;
        let traceError: string | null = null;
        let root = {
          type: "CALL",
          from: null,
          to: null,
          value: null,
          input: "0x",
          output: null,
          error: null,
          gasUsed: null,
          salt: null,
          logs: [],
          calls: [],
        };
        try {
          const traced = await traceTransaction(chain, hash);
          source = traced.source;
          root = traced.root;
        } catch (err) {
          traceError = err instanceof Error ? err.message : String(err);
        }
        const changes = collectTraceBalanceChanges(root, receipt.logs);
        const accounting = tokenAccounting(receipt.logs);
        return jsonResult({
          ok: true,
          chain,
          hash,
          source,
          traceError,
          ...changes,
          ...participantBalances({
            sender: tx.from,
            gasUsed: receipt.gasUsed,
            effectiveGasPrice: receipt.effectiveGasPrice,
            nativeNets: changes.nativeNets,
            tokenBalanceChanges: accounting.tokenBalanceChanges,
            supplyChanges: accounting.supplyChanges,
          }),
        });
      } catch (err) {
        return toolErrorResult(err);
      }
  };
  server.registerTool("evm_transaction_balance_changes", balanceChangesTool, readBalanceChanges);
  server.registerTool("evm_get_balance_changes", balanceChangesTool, readBalanceChanges);
  server.registerTool("evm_transaction_balance_diff", balanceChangesTool, readBalanceChanges);

  const stateDiffInput = {
    chain: z.string().describe(CHAIN_PARAM_DESCRIPTION),
    hash: z.string().describe("Transaction hash (0x plus 64 hex characters)"),
    account: z.string().optional().describe("Account whose share balance, asset balance, and allowance are compared"),
    vault: z.string().optional().describe("ERC-20 share token or ERC-4626 vault"),
    asset: z.string().optional().describe("Underlying asset. Used for the asset balance and its allowance to the vault."),
  };
  const readTransactionStateDiff = async (args: { chain: string; hash: string; account?: string; vault?: string; asset?: string }) => {
    try {
      const input = TxHashInput.extend({
        account: z.string().optional(),
        vault: z.string().optional(),
        asset: z.string().optional(),
      }).parse(args);
      const chain = input.chain.toLowerCase();
      const hash = requireTxHash(input.hash);
      if ((input.account == null) !== (input.vault == null)) {
        throw new ToolError("account and vault must be supplied together");
      }
      const receiptRaw = await withChainRpcRetry(chain, (provider) =>
        sendOrNull(provider, "eth_getTransactionReceipt", [hash]),
      );
      const receipt = formatRpcReceipt(receiptRaw);
      const account = input.account ? requireAddress(input.account, "account") : null;
      const vault = input.vault ? requireAddress(input.vault, "vault") : null;
      const asset = input.asset ? requireAddress(input.asset, "asset") : null;
      const position = account && vault ? await readVaultPosition(chain, receipt, account, vault, asset) : null;
      let source: string | null = null;
      let truncated = false;
      let stateDiffError: string | null = null;
      let changes: ReturnType<typeof annotateBalanceDeltas> = [];
      try {
        const diff = await transactionStateDiff(chain, hash);
        source = diff.source;
        truncated = diff.truncated;
        changes = annotateBalanceDeltas(diff.changes);
      } catch (err) {
        stateDiffError = err instanceof Error ? err.message : String(err);
      }
      return jsonResult({
        ok: true,
        chain,
        hash,
        scope: "transaction",
        source,
        truncated,
        stateDiffError,
        storageWrites: changes.reduce((count, change) => count + change.storage.length, 0),
        changes,
        ...accountingStores(changes, tokenAccounting(receipt.logs).supplyChanges),
        allowances: collectApprovals(receipt.logs),
        claimsDecoded: false,
        ...tokenAccounting(receipt.logs),
        position,
      });
    } catch (err) {
      return toolErrorResult(err);
    }
  };
  server.registerTool("evm_transaction_state_diff", {
    description:
      "Pre/post balance and storage writes for one transaction, with balance deltas. Allowances come from Approval logs because allowance storage slots are token-specific. Nothing is broadcast.",
    inputSchema: stateDiffInput,
    annotations: readOnly,
  }, readTransactionStateDiff);
  server.registerTool("evm_trace_state_diff", {
    description:
      "Changed native balances and storage for one transaction, plus ERC-20 nets from Transfer logs and Approval allowances. Pass account and vault to compare share and asset balances. Absolute before-balances are exact only when the transaction is index 0. Named liability storage is not decoded; debtOf, borrowBalanceOf, or totalDebt is tried at the parent block. Nothing is broadcast.",
    inputSchema: stateDiffInput,
    annotations: readOnly,
  }, readTransactionStateDiff);
  server.registerTool("evm_get_state_diff", {
    description:
      "Native balances, Transfer-log supply changes, Approval allowances, and SSTORE before and after values. A word is a supply candidate only when its delta equals the logged mint minus burn. Balance, allowance, claim, and other mapping slots are not decoded. Nothing is broadcast.",
    inputSchema: stateDiffInput,
    annotations: readOnly,
  }, readTransactionStateDiff);

  server.registerTool(
    "evm_replay_transaction",
    {
      description:
        "Read-only replay of a mined transaction at its index in the block, after earlier transactions in that block. Uses debug_traceTransaction, trace_replayTransaction, or cast run. eth_call and eth_simulateV1 are not used. Nothing is broadcast.",
      inputSchema: {
        chain: z.string().describe(CHAIN_PARAM_DESCRIPTION),
        hash: z.string().describe("Transaction hash (0x plus 64 hex characters)"),
      },
      annotations: readOnly,
    },
    async (args) => {
      try {
        const input = TxHashInput.parse(args);
        const chain = input.chain.toLowerCase();
        const hash = requireTxHash(input.hash);
        const txRaw = await withChainRpcRetry(chain, (provider) =>
          sendOrNull(provider, "eth_getTransactionByHash", [hash]),
        );
        const tx = formatRpcTransaction(txRaw);
        const position = replayPosition(tx.blockNumber, tx.transactionIndex);
        const traced = await traceTransaction(chain, hash);
        const receiptRaw = await withChainRpcRetry(chain, (provider) =>
          sendOrNull(provider, "eth_getTransactionReceipt", [hash]),
        );
        const receipt = formatRpcReceipt(receiptRaw);
        return jsonResult({
          ok: true,
          chain,
          hash,
          ...position,
          from: tx.from,
          to: tx.to,
          value: tx.value,
          source: traced.source,
          success: receipt.success,
          gasUsed: receipt.gasUsed,
          output: traced.root.output,
          error: traced.root.error,
        });
      } catch (err) {
        return toolErrorResult(err);
      }
    },
  );

  server.registerTool(
    "evm_decode_transaction_flow",
    {
      description:
        "Connect a transaction's call trace to constructor calls, delegated calls, ERC-2612 permit parameters, DEX swaps, token transfers, and the addresses that receive tokens. Nothing is broadcast.",
      inputSchema: {
        chain: z.string().describe(CHAIN_PARAM_DESCRIPTION),
        hash: z.string().describe("Transaction hash (0x plus 64 hex characters)"),
      },
      annotations: readOnly,
    },
    async (args) => {
      try {
        const input = TxHashInput.parse(args);
        const chain = input.chain.toLowerCase();
        const hash = requireTxHash(input.hash);
        const traced = await traceTransaction(chain, hash);
        const receiptRaw = await withChainRpcRetry(chain, (provider) =>
          sendOrNull(provider, "eth_getTransactionReceipt", [hash]),
        );
        const receipt = formatRpcReceipt(receiptRaw);
        return jsonResult({
          ok: true,
          chain,
          hash,
          source: traced.source,
          ...decodeTransactionFlow(traced.root, receipt.logs),
        });
      } catch (err) {
        return toolErrorResult(err);
      }
    },
  );

  server.registerTool(
    "evm_signature_binding_analysis",
    {
      description:
        "Check whether an EIP-712 authorization digest changes when the user, amount, nonce, chain id, or verifying contract changes. It compares hashes only and does not produce a signature.",
      inputSchema: {
        fields: z.array(z.object({
          name: z.string(),
          type: z.enum(["address", "uint256", "bytes32", "string", "bool"]),
          value: z.string(),
        })).min(1).max(12),
        signedFields: z.array(z.string()).max(12).optional().describe("Fields included in the digest. Defaults to every field."),
        domain: z.object({
          name: z.string().optional(),
          version: z.string().optional(),
          chainId: z.number().int().nonnegative().nullable().optional(),
          verifyingContract: z.string().nullable().optional(),
        }).optional(),
      },
      annotations: readOnly,
    },
    async (args) => {
      try {
        const input = z.object({
          fields: z.array(z.object({
            name: z.string().min(1),
            type: z.enum(["address", "uint256", "bytes32", "string", "bool"]),
            value: z.string(),
          })).min(1).max(12),
          signedFields: z.array(z.string()).max(12).optional(),
          domain: z.object({
            name: z.string().optional(),
            version: z.string().optional(),
            chainId: z.number().int().nonnegative().nullable().optional(),
            verifyingContract: z.string().nullable().optional(),
          }).optional(),
        }).parse(args);
        const domain = input.domain
          ? {
              ...input.domain,
              chainId: input.domain.chainId ?? null,
              verifyingContract: input.domain.verifyingContract ?? null,
            }
          : undefined;
        return jsonResult({ ok: true, ...analyzeSignatureBinding({ ...input, domain }) });
      } catch (err) {
        return toolErrorResult(err);
      }
    },
  );

  const rewardInvariantTool = {
    description:
      "Reward provenance, beneficiaries, and budget conservation for one transaction. Paid tokens must not exceed the distributor's balance before the transaction plus tokens funded in it. The pre-balance is exact only when the transaction index is 0. Nothing is broadcast.",
    inputSchema: {
      chain: z.string().describe(CHAIN_PARAM_DESCRIPTION),
      hash: z.string().describe("Transaction hash (0x plus 64 hex characters)"),
      rewardToken: z.string().describe("ERC-20 reward token"),
      distributor: z.string().describe("Account that holds and pays the reward token"),
    },
    annotations: readOnly,
  };
  const readRewardInvariants = async (args: { chain: string; hash: string; rewardToken: string; distributor: string }) => {
      try {
        const input = z.object({
          chain: z.string(),
          hash: z.string(),
          rewardToken: z.string(),
          distributor: z.string(),
        }).parse(args);
        const chain = input.chain.toLowerCase();
        const hash = requireTxHash(input.hash);
        const rewardToken = requireAddress(input.rewardToken, "rewardToken");
        const distributor = requireAddress(input.distributor, "distributor");
        const txRaw = await withChainRpcRetry(chain, (provider) =>
          sendOrNull(provider, "eth_getTransactionByHash", [hash]),
        );
        const tx = formatRpcTransaction(txRaw);
        if (tx.blockNumber == null || tx.transactionIndex == null) {
          throw new ToolError("transaction is not mined");
        }
        const receiptRaw = await withChainRpcRetry(chain, (provider) =>
          sendOrNull(provider, "eth_getTransactionReceipt", [hash]),
        );
        const receipt = formatRpcReceipt(receiptRaw);
        let balanceBefore: bigint | null = null;
        let balanceError: string | null = null;
        const scope = tx.transactionIndex === 0 && tx.blockNumber > 0 ? "transaction" : "logs-only";
        if (scope === "transaction") {
          try {
            const call = balanceOfCall(rewardToken, distributor);
            const parent = `0x${(tx.blockNumber - 1).toString(16)}`;
            const data = await withChainRpcRetry(chain, (provider) =>
              provider.send("eth_call", [{ to: call.to, input: call.input, data: call.input }, parent]),
            );
            if (data === "0x") balanceBefore = 0n;
            else {
              const parsed = uint256Return(typeof data === "string" ? data : null);
              if (parsed == null) balanceError = "balanceOf did not return a uint256";
              else balanceBefore = BigInt(parsed);
            }
          } catch (err) {
            balanceError = err instanceof Error ? err.message : String(err);
          }
        }
        return jsonResult({
          ok: true,
          chain,
          hash,
          blockNumber: tx.blockNumber,
          transactionIndex: tx.transactionIndex,
          scope,
          balanceError,
          ...rewardInvariantReport({ distributor, rewardToken, balanceBefore, logs: receipt.logs }),
        });
      } catch (err) {
        return toolErrorResult(err);
      }
  };
  server.registerTool("evm_reward_funding_invariant", rewardInvariantTool, readRewardInvariants);
  server.registerTool("evm_analyze_reward_invariants", rewardInvariantTool, readRewardInvariants);

  server.registerTool(
    "evm_snapshot_state",
    {
      description:
        "At one block, read totalSupply and balanceOf for up to 8 accounts, and try totalSupplyAt and balanceOfAt. A missing checkpoint method stays null. balanceOf and balanceOfAt are compared when both answer. Nothing is broadcast.",
      inputSchema: {
        chain: z.string().describe(CHAIN_PARAM_DESCRIPTION),
        token: z.string().describe("ERC-20 or checkpoint token"),
        accounts: z.array(z.string()).min(1).max(8).describe("Accounts whose balances are read"),
        ...blockInputSchema,
      },
      annotations: readOnly,
    },
    async (args) => {
      try {
        const input = z.object({
          chain: z.string(),
          token: z.string(),
          accounts: z.array(z.string()).min(1).max(8),
          blockTag: z.union([z.string(), z.number()]).optional(),
          blockNumber: z.number().int().nonnegative().optional(),
        }).parse(args);
        const chain = input.chain.toLowerCase();
        const token = requireAddress(input.token, "token");
        const accounts = input.accounts.map((account) => requireAddress(account, "account"));
        const provider = getProvider(chain);
        const readBlock = await prepareReadBlock(chain, provider, input);
        const asUint = (value: unknown) => {
          if (typeof value === "bigint") return value;
          if (typeof value === "number" && Number.isInteger(value)) return BigInt(value);
          if (typeof value === "string") {
            try {
              return BigInt(value);
            } catch {
              return null;
            }
          }
          return null;
        };
        const readUint = (signature: string, name: string, callArgs: unknown[]) => bestEffortRead(() => readContractFunction(
          chain,
          provider,
          token,
          [signature],
          name,
          callArgs,
          readBlock.blockTag,
        )).then(asUint);
        const checkpoint = readBlock.blockNumber;
        const [totalSupply, totalSupplyAt, balances] = await Promise.all([
          readUint("function totalSupply() view returns (uint256)", "totalSupply", []),
          checkpoint == null ? Promise.resolve(null) : readUint("function totalSupplyAt(uint256) view returns (uint256)", "totalSupplyAt", [checkpoint]),
          Promise.all(accounts.map(async (account) => ({
            account,
            balanceOf: await readUint("function balanceOf(address) view returns (uint256)", "balanceOf", [account]),
            balanceOfAt: checkpoint == null ? null : await readUint("function balanceOfAt(address,uint256) view returns (uint256)", "balanceOfAt", [account, checkpoint]),
          }))),
        ]);
        return jsonResult({
          ok: true,
          chain,
          token,
          ...snapshotState({ blockNumber: readBlock.blockNumber, totalSupply, totalSupplyAt, balances }),
        });
      } catch (err) {
        return toolErrorResult(err);
      }
    },
  );

  server.registerTool(
    "evm_get_storage_layout",
    {
      description:
        "Compiler storage layout from Sourcify: variable name, slot, offset, and type. This is not a decompiler. Unverified contracts return no slots.",
      inputSchema: {
        chain: z.string().describe(CHAIN_PARAM_DESCRIPTION),
        address: z.string().describe("Contract address (0x…)"),
      },
      annotations: readOnly,
    },
    async (args) => {
      try {
        const input = z.object({ chain: z.string(), address: z.string() }).parse(args);
        const chain = input.chain.toLowerCase();
        const address = requireAddress(input.address, "address");
        const chainId = resolveEvmChain(chain).chainId;
        const url = `https://sourcify.dev/server/v2/contract/${chainId}/${address}?fields=storageLayout`;
        const res = await fetch(url, { signal: AbortSignal.timeout(15_000) });
        if (res.status === 404) {
          return jsonResult({ ok: true, chain, address, verified: false, ...formatStorageLayout(null) });
        }
        if (!res.ok) throw new ToolError(`Sourcify HTTP ${res.status}`);
        const body = await res.json() as { storageLayout?: unknown };
        return jsonResult({
          ok: true,
          chain,
          address,
          verified: true,
          ...formatStorageLayout(body.storageLayout),
        });
      } catch (err) {
        return toolErrorResult(err);
      }
    },
  );

  const dependencyViews: { role: "token" | "reward" | "pair" | "payer" | "guard" | "factory"; name: string; abi: string; args?: unknown[] }[] = [
    { role: "token", name: "token0", abi: "function token0() view returns (address)" },
    { role: "token", name: "token1", abi: "function token1() view returns (address)" },
    { role: "token", name: "token", abi: "function token() view returns (address)" },
    { role: "token", name: "asset", abi: "function asset() view returns (address)" },
    { role: "token", name: "stakingToken", abi: "function stakingToken() view returns (address)" },
    { role: "reward", name: "rewardToken", abi: "function rewardToken() view returns (address)" },
    { role: "reward", name: "rewardsToken", abi: "function rewardsToken() view returns (address)" },
    ...Array.from({ length: 8 }, (_, index) => ({
      role: "reward" as const,
      name: `rewardTokens(${index})`,
      abi: "function rewardTokens(uint256) view returns (address)",
      args: [index],
    })),
    { role: "pair", name: "pair", abi: "function pair() view returns (address)" },
    { role: "payer", name: "payer", abi: "function payer() view returns (address)" },
    { role: "payer", name: "rewardsDistribution", abi: "function rewardsDistribution() view returns (address)" },
    { role: "guard", name: "guardian", abi: "function guardian() view returns (address)" },
    { role: "guard", name: "guard", abi: "function guard() view returns (address)" },
    { role: "factory", name: "factory", abi: "function factory() view returns (address)" },
  ];
  server.registerTool(
    "evm_enumerate_dependencies",
    {
      description:
        "Call a fixed set of view functions for tokens, reward tokens, pairs, payers, guards, and factories. Addresses that revert or are zero are omitted. This does not discover private storage or nonstandard names.",
      inputSchema: {
        chain: z.string().describe(CHAIN_PARAM_DESCRIPTION),
        address: z.string().describe("Contract address (0x…)"),
        ...blockInputSchema,
      },
      annotations: readOnly,
    },
    async (args) => {
      try {
        const input = z.object({
          chain: z.string(),
          address: z.string(),
          blockTag: z.union([z.string(), z.number()]).optional(),
          blockNumber: z.number().int().nonnegative().optional(),
        }).parse(args);
        const chain = input.chain.toLowerCase();
        const provider = getProvider(chain);
        const readBlock = await prepareReadBlock(chain, provider, input);
        const address = requireAddress(input.address, "address");
        const reads = await Promise.all(dependencyViews.map(async (view) => {
          const value = await bestEffortRead(() =>
            readContractFunction(chain, provider, address, [view.abi], view.abi.slice("function ".length).split("(")[0], view.args, readBlock.blockTag),
          );
          return { role: view.role, name: view.name, value: typeof value === "string" ? value : null };
        }));
        return jsonResult({
          ok: true,
          chain,
          address,
          blockNumber: readBlock.blockNumber,
          blockTag: readBlock.requestedBlockTag,
          probed: dependencyViews.map((view) => view.name),
          ...classifyDependencies(reads),
        });
      } catch (err) {
        return toolErrorResult(err);
      }
    },
  );

  const chainlinkAbi = [
    "function latestRoundData() view returns (uint80 roundId, int256 answer, uint256 startedAt, uint256 updatedAt, uint80 answeredInRound)",
    "function decimals() view returns (uint8)",
    "function description() view returns (string)",
  ];
  server.registerTool(
    "evm_get_oracle_provenance",
    {
      description:
        "Read a Chainlink aggregator on the address, follow oracle/priceFeed/feed/aggregator to a linked feed, and read a Uniswap V3 observation window. A view that reverts is omitted. Nothing is broadcast.",
      inputSchema: {
        chain: z.string().describe(CHAIN_PARAM_DESCRIPTION),
        address: z.string().describe("Oracle, feed, or pool address"),
        windowSeconds: z.number().int().min(1).max(86_400).optional().describe("Uniswap V3 lookback in seconds. Defaults to 1800."),
        ...blockInputSchema,
      },
      annotations: readOnly,
    },
    async (args) => {
      try {
        const input = z.object({
          chain: z.string(),
          address: z.string(),
          windowSeconds: z.number().int().min(1).max(86_400).optional(),
          blockTag: z.union([z.string(), z.number()]).optional(),
          blockNumber: z.number().int().nonnegative().optional(),
        }).parse(args);
        const chain = input.chain.toLowerCase();
        const provider = getProvider(chain);
        const readBlock = await prepareReadBlock(chain, provider, input);
        const address = requireAddress(input.address, "address");
        const windowSeconds = input.windowSeconds ?? 1800;
        const asBigint = (value: unknown): bigint | null => {
          if (typeof value === "bigint") return value;
          if (typeof value === "number" && Number.isInteger(value)) return BigInt(value);
          if (typeof value === "string" && /^-?\d+$/.test(value)) return BigInt(value);
          return null;
        };
        const readChainlink = async (target: string) => {
          const round = await bestEffortRead(() =>
            readContractFunction(chain, provider, target, chainlinkAbi, "latestRoundData", [], readBlock.blockTag),
          );
          if (!round || typeof round !== "object") return null;
          const row = round as Record<string, unknown>;
          const roundId = asBigint(row.roundId);
          const answer = asBigint(row.answer);
          const startedAt = asBigint(row.startedAt);
          const updatedAt = asBigint(row.updatedAt);
          const answeredInRound = asBigint(row.answeredInRound);
          if (roundId == null || answer == null || startedAt == null || updatedAt == null || answeredInRound == null) return null;
          const decimalsRaw = await bestEffortRead(() =>
            readContractFunction(chain, provider, target, chainlinkAbi, "decimals", [], readBlock.blockTag),
          );
          const description = await bestEffortRead(() =>
            readContractFunction(chain, provider, target, chainlinkAbi, "description", [], readBlock.blockTag),
          );
          const decimals = typeof decimalsRaw === "bigint" || typeof decimalsRaw === "number" ? Number(decimalsRaw) : null;
          return formatChainlinkRound(
            { roundId, answer, startedAt, updatedAt, answeredInRound },
            decimals,
            typeof description === "string" ? description : null,
          );
        };
        const pointerNames = ["oracle", "priceFeed", "feed", "aggregator"] as const;
        const [chainlink, pointers, slot0] = await Promise.all([
          readChainlink(address),
          Promise.all(pointerNames.map(async (name) => {
            const value = await bestEffortRead(() =>
              readContractFunction(chain, provider, address, [`function ${name}() view returns (address)`], name, [], readBlock.blockTag),
            );
            return { name, value: typeof value === "string" ? value : null };
          })),
          bestEffortRead(() =>
            readContractFunction(
              chain,
              provider,
              address,
              ["function slot0() view returns (uint160 sqrtPriceX96, int24 tick, uint16 observationIndex, uint16 observationCardinality, uint16 observationCardinalityNext, uint8 feeProtocol, bool unlocked)"],
              "slot0",
              [],
              readBlock.blockTag,
            ),
          ),
        ]);
        const linked = pointers.find((pointer) => pointer.value && pointer.value.toLowerCase() !== "0x0000000000000000000000000000000000000000");
        const linkedFeed = linked?.value
          ? { source: linked.name, address: linked.value, chainlink: await readChainlink(linked.value) }
          : null;
        let pool: Record<string, unknown> | null = null;
        if (slot0 && typeof slot0 === "object" && "sqrtPriceX96" in slot0 && typeof slot0.sqrtPriceX96 === "bigint") {
          const [token0, token1, observed] = await Promise.all([
            bestEffortRead(() => readContractFunction(chain, provider, address, ["function token0() view returns (address)"], "token0", [], readBlock.blockTag)),
            bestEffortRead(() => readContractFunction(chain, provider, address, ["function token1() view returns (address)"], "token1", [], readBlock.blockTag)),
            bestEffortRead(() =>
              readContractFunction(
                chain,
                provider,
                address,
                ["function observe(uint32[] secondsAgos) view returns (int56[] tickCumulatives, uint160[] secondsPerLiquidityCumulativeX128s)"],
                "observe",
                [[windowSeconds, 0]],
                readBlock.blockTag,
              ),
            ),
          ]);
          const cumulatives = observed && typeof observed === "object" && "tickCumulatives" in observed
            ? observed.tickCumulatives as bigint[]
            : null;
          pool = {
            token0: typeof token0 === "string" ? token0 : null,
            token1: typeof token1 === "string" ? token1 : null,
            sqrtPriceX96: slot0.sqrtPriceX96.toString(),
            tick: (() => {
              const tick = slot0.tick;
              if (typeof tick === "bigint") return tick.toString();
              if (typeof tick === "number" && Number.isInteger(tick)) return String(tick);
              return null;
            })(),
            observationCardinality: typeof slot0.observationCardinality === "number" ? slot0.observationCardinality : Number(slot0.observationCardinality),
            observationCardinalityNext: typeof slot0.observationCardinalityNext === "number" ? slot0.observationCardinalityNext : Number(slot0.observationCardinalityNext),
            windowSeconds,
            averageTick: cumulatives && cumulatives.length >= 2 ? averageTick(cumulatives[0], cumulatives[1], windowSeconds) : null,
          };
        }
        return jsonResult({
          ok: true,
          chain,
          address,
          blockNumber: readBlock.blockNumber,
          blockTag: readBlock.requestedBlockTag,
          chainlink,
          linkedFeed,
          pool,
        });
      } catch (err) {
        return toolErrorResult(err);
      }
    },
  );

  server.registerTool(
    "evm_resolve_eip7702",
    {
      description:
        "Read an account's EIP-7702 delegation designator at a block, and the calls that account made when a transaction hash is set. The code is read from the chain RPC at that block.",
      inputSchema: {
        chain: z.string().describe(CHAIN_PARAM_DESCRIPTION),
        address: z.string().describe("Account address (0x…)"),
        blockNumber: z.number().int().nonnegative().describe("Block to read the delegation at"),
        hash: z.string().optional().describe("Transaction whose calls from this account should be listed"),
      },
      annotations: readOnly,
    },
    async (args) => {
      try {
        const input = z.object({
          chain: z.string(),
          address: z.string(),
          blockNumber: z.number().int().nonnegative(),
          hash: z.string().optional(),
        }).parse(args);
        const chain = input.chain.toLowerCase();
        const address = requireAddress(input.address, "address");
        const blockTag = `0x${input.blockNumber.toString(16)}`;
        const code = await withChainRpcRetry(chain, (provider) => provider.send("eth_getCode", [address, blockTag]));
        if (typeof code !== "string" || !code.startsWith("0x")) throw new ToolError("eth_getCode did not return bytecode");
        const classified = classifyEip7702Code(code);
        let delegation: { address: string; sizeBytes: number; codeHash: string; empty: boolean } | null = null;
        if (classified.eip7702Address) {
          const delegatedCode = await withChainRpcRetry(chain, (provider) =>
            provider.send("eth_getCode", [classified.eip7702Address, blockTag]),
          );
          if (typeof delegatedCode === "string" && delegatedCode.startsWith("0x")) {
            const formatted = formatRpcCode(delegatedCode, blockTag);
            delegation = {
              address: classified.eip7702Address,
              sizeBytes: formatted.sizeBytes,
              codeHash: formatted.codeHash,
              empty: formatted.empty,
            };
          }
        }
        let execution: ReturnType<typeof delegatedExecution> | null = null;
        if (input.hash) {
          const traced = await traceTransaction(chain, requireTxHash(input.hash));
          execution = delegatedExecution(traced.root, address);
        }
        return jsonResult({
          ok: true,
          chain,
          address,
          blockNumber: input.blockNumber,
          delegated: classified.isEip7702,
          delegation,
          execution,
        });
      } catch (err) {
        return toolErrorResult(err);
      }
    },
  );

  server.registerTool(
    "evm_get_historical_delegation",
    {
      description:
        "Read whether an account's code at a block is an EIP-7702 delegation designator (0xef0100 plus the delegate address), and the delegate's code hash at that block. When it is delegated, up to 16 earlier eth_getCode calls search for the block where that bytecode was set. The search returns a block only when a different code is found on the previous block. A cleared account is not walked backward. Nothing is broadcast.",
      inputSchema: {
        chain: z.string().describe(CHAIN_PARAM_DESCRIPTION),
        address: z.string().describe("Account address (0x…)"),
        blockNumber: z.number().int().nonnegative().describe("Block to read the delegation at"),
      },
      annotations: readOnly,
    },
    async (args) => {
      try {
        const input = z.object({
          chain: z.string(),
          address: z.string(),
          blockNumber: z.number().int().nonnegative(),
        }).parse(args);
        const chain = input.chain.toLowerCase();
        const address = requireAddress(input.address, "address");
        const blockTag = `0x${input.blockNumber.toString(16)}`;
        const readCode = async (tag: string) => {
          const code = await withChainRpcRetry(chain, (provider) => provider.send("eth_getCode", [address, tag]));
          if (typeof code !== "string" || !code.startsWith("0x")) throw new ToolError("eth_getCode did not return bytecode");
          return code.toLowerCase();
        };
        const code = await readCode(blockTag);
        const classified = classifyEip7702Code(code);
        const formatted = formatRpcCode(code, blockTag);
        let delegateCode: { address: string; sizeBytes: number; codeHash: string; empty: boolean } | null = null;
        if (classified.eip7702Address) {
          const delegated = await withChainRpcRetry(chain, (provider) =>
            provider.send("eth_getCode", [classified.eip7702Address, blockTag]),
          );
          if (typeof delegated === "string" && delegated.startsWith("0x")) {
            const delegateFormatted = formatRpcCode(delegated, blockTag);
            delegateCode = {
              address: classified.eip7702Address,
              sizeBytes: delegateFormatted.sizeBytes,
              codeHash: delegateFormatted.codeHash,
              empty: delegateFormatted.empty,
            };
          }
        }
        const samples: { block: number; matches: boolean }[] = [];
        let search = delegationChangeSearch(input.blockNumber, samples);
        let changeReason: string | null = classified.isEip7702 ? null : "not-delegated";
        if (classified.isEip7702) {
          let probes = 0;
          while (search.nextBlock != null && probes < 16) {
            try {
              const earlier = await readCode(`0x${search.nextBlock.toString(16)}`);
              samples.push({ block: search.nextBlock, matches: earlier === code });
            } catch (err) {
              changeReason = "historical-code-unavailable";
              break;
            }
            probes += 1;
            search = delegationChangeSearch(input.blockNumber, samples);
          }
          if (changeReason == null && !search.exact) changeReason = "probe-cap";
        }
        return jsonResult({
          ok: true,
          chain,
          address,
          blockNumber: input.blockNumber,
          delegated: classified.isEip7702,
          delegate: classified.eip7702Address,
          designator: classified.isEip7702 ? code : null,
          codeHash: formatted.codeHash,
          sizeBytes: formatted.sizeBytes,
          delegateCode,
          changedAtBlock: classified.isEip7702 && search.exact ? search.changedAtBlock : null,
          exact: classified.isEip7702 ? search.exact : false,
          lowerBlock: classified.isEip7702 ? search.lowerBlock : null,
          upperBlock: classified.isEip7702 ? search.upperBlock : null,
          probes: samples.length,
          changeReason,
        });
      } catch (err) {
        return toolErrorResult(err);
      }
    },
  );

  server.registerTool(
    "evm_find_erc20_approvers",
    {
      description:
        "Wallets that emitted Approval for a spender in a block range of at most 2000 blocks. The value is the last approval in that range, not the allowance at a later block. Nothing is broadcast.",
      inputSchema: {
        chain: z.string().describe(CHAIN_PARAM_DESCRIPTION),
        token: z.string().describe("ERC-20 token"),
        spender: z.string().describe("Account that was approved"),
        fromBlock: z.number().int().nonnegative(),
        toBlock: z.number().int().nonnegative(),
      },
      annotations: readOnly,
    },
    async (args) => {
      try {
        const input = z.object({
          chain: z.string(),
          token: z.string(),
          spender: z.string(),
          fromBlock: z.number().int().nonnegative(),
          toBlock: z.number().int().nonnegative(),
        }).parse(args);
        assertBoundedLogQuery(input);
        const chain = input.chain.toLowerCase();
        const token = requireAddress(input.token, "token");
        const spender = requireAddress(input.spender, "spender");
        const logs = await withChainRpcRetry(chain, (provider) => provider.getLogs({
          address: token,
          fromBlock: input.fromBlock,
          toBlock: input.toBlock,
          topics: [
            id("Approval(address,address,uint256)"),
            null,
            "0x" + spender.slice(2).toLowerCase().padStart(64, "0"),
          ],
        }));
        const capped = logs.slice(0, 2000);
        const found = collectApprovers(capped.map((log) => ({
          topics: log.topics,
          data: log.data,
          logIndex: log.index,
        })), spender);
        return jsonResult({
          ok: true,
          chain,
          token,
          spender,
          fromBlock: input.fromBlock,
          toBlock: input.toBlock,
          logsTruncated: logs.length > capped.length,
          ...found,
        });
      } catch (err) {
        return toolErrorResult(err);
      }
    },
  );

  server.registerTool(
    "evm_batch_allowance_exposure",
    {
      description:
        "At one block, read each owner's token balance and allowance to a spender. pullable is the smaller of the two, which is what the spender can transfer. Nothing is broadcast.",
      inputSchema: {
        chain: z.string().describe(CHAIN_PARAM_DESCRIPTION),
        token: z.string().describe("ERC-20 token"),
        spender: z.string().describe("Approved spender"),
        owners: z.array(z.string()).min(1).max(16).describe("Owners to check"),
        ...blockInputSchema,
      },
      annotations: readOnly,
    },
    async (args) => {
      try {
        const input = z.object({
          chain: z.string(),
          token: z.string(),
          spender: z.string(),
          owners: z.array(z.string()).min(1).max(16),
          blockTag: z.union([z.string(), z.number()]).optional(),
          blockNumber: z.number().int().nonnegative().optional(),
        }).parse(args);
        const chain = input.chain.toLowerCase();
        const provider = getProvider(chain);
        const readBlock = await prepareReadBlock(chain, provider, input);
        const token = requireAddress(input.token, "token");
        const spender = requireAddress(input.spender, "spender");
        const owners = input.owners.map((owner) => requireAddress(owner, "owner"));
        const erc20 = new Interface([
          "function balanceOf(address) view returns (uint256)",
          "function allowance(address,address) view returns (uint256)",
        ]);
        const calls = owners.flatMap((owner) => [
          { target: token, allowFailure: true, callData: erc20.encodeFunctionData("balanceOf", [owner]) },
          { target: token, allowFailure: true, callData: erc20.encodeFunctionData("allowance", [owner, spender]) },
        ]);
        const multicall = new Interface(MULTICALL3_ABI);
        const data = multicall.encodeFunctionData("aggregate3", [calls]);
        const raw = await withChainRpcRetry(chain, (rpc) =>
          rpc.call({ to: MULTICALL3_ADDRESS, data, blockTag: readBlock.blockTag }),
        );
        const [results] = multicall.decodeFunctionResult("aggregate3", raw) as [{ success: boolean; returnData: string }[]];
        const asUint = (row: { success: boolean; returnData: string } | undefined): bigint | null => {
          if (!row?.success || !/^0x[0-9a-fA-F]{64}$/.test(row.returnData)) return null;
          return BigInt(row.returnData);
        };
        const exposure = allowanceExposure(owners.map((owner, index) => ({
          owner,
          balance: asUint(results[index * 2]),
          allowance: asUint(results[index * 2 + 1]),
        })));
        return jsonResult({
          ok: true,
          chain,
          blockNumber: readBlock.blockNumber,
          blockTag: readBlock.requestedBlockTag,
          token,
          spender,
          owners: exposure,
        });
      } catch (err) {
        return toolErrorResult(err);
      }
    },
  );

  server.registerTool(
    "evm_validate_pool",
    {
      description:
        "Check a Uniswap V2 or V3 pool against its factory. Returns token order, fee tier when the pool exposes one, whether the factory derives this address, and the runtime code hash. Nothing is broadcast.",
      inputSchema: {
        chain: z.string().describe(CHAIN_PARAM_DESCRIPTION),
        pool: z.string().describe("Pair or pool address"),
        ...blockInputSchema,
      },
      annotations: readOnly,
    },
    async (args) => {
      try {
        const input = z.object({
          chain: z.string(),
          pool: z.string(),
          blockTag: z.union([z.string(), z.number()]).optional(),
          blockNumber: z.number().int().nonnegative().optional(),
        }).parse(args);
        const chain = input.chain.toLowerCase();
        const provider = getProvider(chain);
        const readBlock = await prepareReadBlock(chain, provider, input);
        const pool = requireAddress(input.pool, "pool");
        const readAddress = (name: "token0" | "token1" | "factory") => bestEffortRead(() =>
          readContractFunction(chain, provider, pool, [`function ${name}() view returns (address)`], name, [], readBlock.blockTag),
        );
        const [token0, token1, factory, feeRaw, bytecode] = await Promise.all([
          readAddress("token0"),
          readAddress("token1"),
          readAddress("factory"),
          bestEffortRead(() => readContractFunction(chain, provider, pool, ["function fee() view returns (uint24)"], "fee", [], readBlock.blockTag)),
          withChainRpcRetry(chain, (rpc) => rpc.send("eth_getCode", [pool, toBlockTag(input)])),
        ]);
        const fee = typeof feeRaw === "bigint" || typeof feeRaw === "number" ? Number(feeRaw) : null;
        let derived: string | null = null;
        if (typeof factory === "string" && typeof token0 === "string" && typeof token1 === "string") {
          const derivedRaw = fee == null
            ? await bestEffortRead(() => readContractFunction(chain, provider, factory, ["function getPair(address,address) view returns (address)"], "getPair", [token0, token1], readBlock.blockTag))
            : await bestEffortRead(() => readContractFunction(chain, provider, factory, ["function getPool(address,address,uint24) view returns (address)"], "getPool", [token0, token1, fee], readBlock.blockTag));
          derived = typeof derivedRaw === "string" ? derivedRaw : null;
        }
        const code = typeof bytecode === "string" && bytecode.startsWith("0x") ? formatRpcCode(bytecode, toBlockTag(input)) : null;
        return jsonResult({
          ok: true,
          chain,
          blockNumber: readBlock.blockNumber,
          blockTag: readBlock.requestedBlockTag,
          codeBytes: code?.sizeBytes ?? null,
          ...poolIdentity({
            pool,
            factory: typeof factory === "string" ? factory : null,
            token0: typeof token0 === "string" ? token0 : null,
            token1: typeof token1 === "string" ? token1 : null,
            fee,
            derived,
            codeHash: code?.codeHash ?? null,
          }),
        });
      } catch (err) {
        return toolErrorResult(err);
      }
    },
  );

  server.registerTool(
    "audit_numeric_cast_paths",
    {
      description:
        "Scan verified Solidity for integer casts narrower than 256 bits in collateral, debt, share, claim, borrow, withdraw, or redeem code. A comment is ignored. Unverified bytecode is not decompiled, so those casts stay unresolved. Nothing is broadcast.",
      inputSchema: {
        chain: z.string().describe(CHAIN_PARAM_DESCRIPTION),
        address: z.string().describe("Contract address (0x…)"),
      },
      annotations: readOnly,
    },
    async (args) => {
      try {
        const input = z.object({ chain: z.string(), address: z.string() }).parse(args);
        const chain = input.chain.toLowerCase();
        const address = requireAddress(input.address, "address");
        const source = await verifiedSource(chain, address);
        const casts = auditNumericCasts(source.files);
        return jsonResult({
          ok: true,
          chain,
          address,
          sourceKind: source.sourceKind,
          verified: source.verified,
          ...casts,
          reason: casts.scanned ? null : "No verified source. Bytecode is not decompiled, so narrowing casts stay unresolved.",
        });
      } catch (err) {
        return toolErrorResult(err);
      }
    },
  );

  server.registerTool(
    "audit_value_flow_graph",
    {
      description:
        "From one transaction, connect a mint to the approval it funds, that approval to the transferFrom payer, and that payment to a withdrawal. A withdrawal is a transfer to the transaction sender or out of a withdraw, redeem, claim, or defund call. Relationships that the logs do not show are omitted. Nothing is broadcast.",
      inputSchema: {
        chain: z.string().describe(CHAIN_PARAM_DESCRIPTION),
        hash: z.string().describe("Transaction hash (0x plus 64 hex characters)"),
      },
      annotations: readOnly,
    },
    async (args) => {
      try {
        const input = TxHashInput.parse(args);
        const chain = input.chain.toLowerCase();
        const hash = requireTxHash(input.hash);
        const [txRaw, receiptRaw, traced] = await Promise.all([
          withChainRpcRetry(chain, (provider) => sendOrNull(provider, "eth_getTransactionByHash", [hash])),
          withChainRpcRetry(chain, (provider) => sendOrNull(provider, "eth_getTransactionReceipt", [hash])),
          traceTransaction(chain, hash),
        ]);
        const tx = formatRpcTransaction(txRaw);
        const receipt = formatRpcReceipt(receiptRaw);
        const execution = traceExecution(traced.root, traced.logsScope === "frame" ? null : traced.logs);
        return jsonResult({
          ok: true,
          chain,
          hash,
          success: receipt.success,
          ...valueFlowGraph({
            sender: tx.from,
            logs: receipt.logs,
            actions: execution.steps.map((step) => ({
              action: step.action,
              from: step.from,
              to: step.to,
              error: step.error,
            })),
          }),
        });
      } catch (err) {
        return toolErrorResult(err);
      }
    },
  );

  server.registerTool(
    "audit_solvency_invariants",
    {
      description:
        "Compare cash, totalAssets, and a debt view at a block. Debt is treated as missing from valuation when totalAssets equals cash while debt is positive. Verified source is scanned for valuation functions that never mention a declared debt variable. A debt cleared inside one transaction cannot be proven from unnamed storage. Nothing is broadcast.",
      inputSchema: {
        chain: z.string().describe(CHAIN_PARAM_DESCRIPTION),
        address: z.string().describe("Vault or market address"),
        asset: z.string().optional().describe("Underlying asset. Omit to read asset()."),
        ...blockInputSchema,
      },
      annotations: readOnly,
    },
    async (args) => {
      try {
        const input = z.object({
          chain: z.string(),
          address: z.string(),
          asset: z.string().optional(),
          blockTag: z.union([z.string(), z.number()]).optional(),
          blockNumber: z.number().int().nonnegative().optional(),
        }).parse(args);
        const chain = input.chain.toLowerCase();
        const address = requireAddress(input.address, "address");
        const asset = input.asset ? requireAddress(input.asset, "asset") : null;
        const provider = getProvider(chain);
        const readBlock = await prepareReadBlock(chain, provider, input);
        const judgment = await readSolvency(chain, address, readBlock.blockTag, asset);
        return jsonResult({
          ok: true,
          chain,
          address,
          blockNumber: readBlock.blockNumber,
          blockTag: readBlock.requestedBlockTag,
          ...judgment,
        });
      } catch (err) {
        return toolErrorResult(err);
      }
    },
  );

  server.registerTool(
    "audit_coverage_report",
    {
      description:
        "Run the audit screens that can be answered for one address and optional transaction. Each screen is completed, unresolved, or not run. A screen is completed only when its evidence was fetched. Simulation is not run here. Nothing is broadcast.",
      inputSchema: {
        chain: z.string().describe(CHAIN_PARAM_DESCRIPTION),
        address: z.string().describe("Contract address (0x…)"),
        hash: z.string().optional().describe("Transaction hash for the receipt, trace, and value-flow screens"),
        ...blockInputSchema,
      },
      annotations: readOnly,
    },
    async (args) => {
      try {
        const input = z.object({
          chain: z.string(),
          address: z.string(),
          hash: z.string().optional(),
          blockTag: z.union([z.string(), z.number()]).optional(),
          blockNumber: z.number().int().nonnegative().optional(),
        }).parse(args);
        const chain = input.chain.toLowerCase();
        const address = requireAddress(input.address, "address");
        const hash = input.hash ? requireTxHash(input.hash) : null;
        const provider = getProvider(chain);
        const readBlock = await prepareReadBlock(chain, provider, input);
        const blockTag = typeof readBlock.blockTag === "number" ? `0x${readBlock.blockTag.toString(16)}` : readBlock.blockTag;
        const screens: { name: string; status: "completed" | "unresolved" | "not-run"; reason: string | null }[] = [];
        const note = (name: string, status: "completed" | "unresolved" | "not-run", reason: string | null) => {
          screens.push({ name, status, reason });
        };
        try {
          const bytecode = await withChainRpcRetry(chain, (rpc) => rpc.send("eth_getCode", [address, blockTag]));
          if (typeof bytecode !== "string" || !bytecode.startsWith("0x")) throw new Error("eth_getCode did not return bytecode");
          const code = formatRpcCode(bytecode, blockTag);
          note("evm_get_code", "completed", input.blockNumber == null ? `Read at latest. ${code.sizeBytes} bytes. Pass blockNumber for a historical pin.` : `${code.sizeBytes} bytes at block ${readBlock.blockNumber}.`);
        } catch (err) {
          note("evm_get_code", "unresolved", err instanceof Error ? err.message : String(err));
        }
        try {
          const raw = await withChainRpcRetry(chain, (rpc) => rpc.send("eth_getBlockByNumber", [blockTag, false]));
          const block = formatRpcBlock(raw);
          if (block.blockHash && block.timestamp != null) {
            note("evm_get_block_by_number", "completed", `hash ${block.blockHash} timestamp ${block.timestamp}`);
          } else {
            note("evm_get_block_by_number", "unresolved", "The block did not include a hash and timestamp.");
          }
        } catch (err) {
          note("evm_get_block_by_number", "unresolved", err instanceof Error ? err.message : String(err));
        }
        if (input.blockNumber == null) {
          note("archive_rpc_probe", "unresolved", "No historical block was supplied. archive_rpc_probe checks state, code, receipts, and tracing about 1000000 blocks behind head.");
        } else {
          try {
            await withChainRpcRetry(chain, (rpc) => rpc.send("eth_getBalance", [address, blockTag]));
            note("archive_rpc_probe", "completed", "Balance and code answered at the supplied block. This is not the million-block probe.");
          } catch (err) {
            const message = err instanceof Error ? err.message : String(err);
            note("archive_rpc_probe", "unresolved", `${classifyArchiveRead(false, message)}: ${message}`);
          }
        }
        try {
          const source = await verifiedSource(chain, address);
          const files = source.files.filter((file) => file.content.length > 0);
          if (files.length > 0) {
            note("evm_get_verified_source", "completed", `${source.sourceKind}; compiler ${source.compilerVersion ?? "unknown"}`);
            const casts = auditNumericCasts(files);
            note("audit_numeric_cast_paths", casts.scanned ? "completed" : "unresolved", casts.scanned ? `${casts.findings.length} narrowing casts in scope` : "Verified files were empty.");
          } else {
            note("evm_get_verified_source", "unresolved", source.etherscanError ?? "Unverified. Bytecode is not decompiled.");
            note("audit_numeric_cast_paths", "unresolved", "No verified source, so narrowing casts were not scanned.");
          }
        } catch (err) {
          const message = err instanceof Error ? err.message : String(err);
          note("evm_get_verified_source", "unresolved", message);
          note("audit_numeric_cast_paths", "unresolved", message);
        }
        try {
          const judgment = await readSolvency(chain, address, readBlock.blockTag, null);
          note("audit_solvency_invariants", judgment.answered ? "completed" : "unresolved", judgment.answered ? `valuation ${judgment.valuation}; debt can disappear ${judgment.debtCanDisappear}` : "Debt and valuation views reverted, and no verified source was available.");
        } catch (err) {
          note("audit_solvency_invariants", "unresolved", err instanceof Error ? err.message : String(err));
        }
        if (!hash) {
          note("evm_get_transaction_receipt", "unresolved", "Transaction hash was not supplied.");
          note("evm_trace_transaction", "unresolved", "Transaction hash was not supplied.");
          note("audit_value_flow_graph", "unresolved", "Transaction hash was not supplied.");
        } else {
          try {
            const receiptRaw = await withChainRpcRetry(chain, (rpc) => sendOrNull(rpc, "eth_getTransactionReceipt", [hash]));
            const receipt = formatRpcReceipt(receiptRaw);
            if (receipt.transactionHash && receipt.blockHash) {
              note("evm_get_transaction_receipt", "completed", `status ${receipt.status ?? "unknown"}, ${receipt.logs.length} logs, block ${receipt.blockHash}`);
            } else {
              note("evm_get_transaction_receipt", "unresolved", "No receipt was found.");
            }
            try {
              const traced = await traceTransaction(chain, hash);
              const execution = traceExecution(traced.root, traced.logsScope === "frame" ? null : traced.logs);
              note("evm_trace_transaction", "completed", `${execution.steps.length} steps from ${traced.source}`);
              const txRaw = await withChainRpcRetry(chain, (rpc) => sendOrNull(rpc, "eth_getTransactionByHash", [hash]));
              const graph = valueFlowGraph({
                sender: formatRpcTransaction(txRaw).from,
                logs: receipt.logs,
                actions: execution.steps.map((step) => ({ action: step.action, from: step.from, to: step.to, error: step.error })),
              });
              note("audit_value_flow_graph", "completed", `${graph.relationships.length} relationships, ${graph.completePaths} complete paths`);
            } catch (err) {
              const message = err instanceof Error ? err.message : String(err);
              note("evm_trace_transaction", "unresolved", message);
              note("audit_value_flow_graph", "unresolved", message);
            }
          } catch (err) {
            const message = err instanceof Error ? err.message : String(err);
            note("evm_get_transaction_receipt", "unresolved", message);
            note("evm_trace_transaction", "unresolved", message);
            note("audit_value_flow_graph", "unresolved", message);
          }
        }
        note("evm_simulate_sequence", "not-run", "No calls were supplied. evm_simulate_sequence uses eth_simulateV1 on one pinned block and can move that block's timestamp with warpSeconds. It does not start a local Anvil fork or advance time between calls.");
        return jsonResult({
          ok: true,
          chain,
          address,
          blockNumber: readBlock.blockNumber,
          hash,
          ...coverageReport(screens),
        });
      } catch (err) {
        return toolErrorResult(err);
      }
    },
  );

  server.registerTool(
    "evm_scan_pool_consumers",
    {
      description:
        "Find contracts that appear in a pool's logs and expose a view returning that pool or one of its tokens. The block span is at most 2000. Contracts that only keep the pool in an unnamed storage slot are not discovered. Nothing is broadcast.",
      inputSchema: {
        chain: z.string().describe(CHAIN_PARAM_DESCRIPTION),
        pool: z.string().describe("Pool or pair address"),
        fromBlock: z.number().int().nonnegative(),
        toBlock: z.number().int().nonnegative(),
      },
      annotations: readOnly,
    },
    async (args) => {
      try {
        const input = z.object({
          chain: z.string(),
          pool: z.string(),
          fromBlock: z.number().int().nonnegative(),
          toBlock: z.number().int().nonnegative(),
        }).parse(args);
        assertBoundedLogQuery(input);
        const chain = input.chain.toLowerCase();
        const pool = requireAddress(input.pool, "pool");
        const tag = `0x${input.toBlock.toString(16)}`;
        const provider = getProvider(chain);
        const readAddress = (name: "token0" | "token1" | "asset") => bestEffortRead(() =>
          readContractFunction(chain, provider, pool, [`function ${name}() view returns (address)`], name, [], tag),
        );
        const [token0, token1, asset, logs] = await Promise.all([
          readAddress("token0"),
          readAddress("token1"),
          readAddress("asset"),
          withChainRpcRetry(chain, (rpc) => rpc.getLogs({ address: pool, fromBlock: input.fromBlock, toBlock: input.toBlock })),
        ]);
        const tokens = [token0, token1, asset].filter((value): value is string => typeof value === "string");
        const cappedLogs = logs.slice(0, 2000).map((log) => ({ topics: [...log.topics] }));
        const discovered = poolConsumerCandidates(cappedLogs, pool);
        const viewNames = ["pool", "token", "asset", "stakingToken", "want", "pair", "underlying", "rewardToken"];
        const viewInterface = new Interface(viewNames.map((name) => `function ${name}() view returns (address)`));
        const calls = discovered.candidates.flatMap((candidate) => viewNames.map((name) => ({
          target: candidate,
          allowFailure: true,
          callData: viewInterface.encodeFunctionData(name, []),
        })));
        let decoded: { success: boolean; returnData: string }[] = [];
        if (calls.length > 0) {
          const multicall = new Interface(MULTICALL3_ABI);
          const data = multicall.encodeFunctionData("aggregate3", [calls]);
          const raw = await withChainRpcRetry(chain, (rpc) => rpc.call({ to: MULTICALL3_ADDRESS, data, blockTag: tag }));
          decoded = (multicall.decodeFunctionResult("aggregate3", raw) as [{ success: boolean; returnData: string }[]])[0];
        }
        const consumers = discovered.candidates.flatMap((candidate, index) => {
          const reads = viewNames.map((name, viewIndex) => {
            const result = decoded[index * viewNames.length + viewIndex];
            const word = result?.success ? result.returnData : null;
            const value = word && word.length >= 66 ? `0x${word.slice(-40)}` : null;
            return { name, value: value && value !== `0x${"0".repeat(40)}` ? value : null };
          });
          const dependency = matchesPoolDependency(reads, pool, tokens);
          return dependency.sharesValuation ? [{ address: candidate, ...dependency }] : [];
        });
        return jsonResult({
          ok: true,
          chain,
          pool,
          fromBlock: input.fromBlock,
          toBlock: input.toBlock,
          tokens,
          logCount: logs.length,
          logsTruncated: logs.length > 2000 || discovered.truncated,
          candidates: discovered.candidates,
          consumers,
        });
      } catch (err) {
        return toolErrorResult(err);
      }
    },
  );

  server.registerTool(
    "evm_check_economic_invariants",
    {
      description:
        "Quote two join-then-exit rounds and report cumulative payout, whether the last quote returns no more than the first input, and whether a deposit would mint zero shares. Compare pool reserves with token balances, and optionally check one transaction's conservation. The quotes are views, so they do not execute repeated state transitions. This does not start a local fork. Nothing is broadcast.",
      inputSchema: {
        chain: z.string().describe(CHAIN_PARAM_DESCRIPTION),
        address: z.string().describe("Vault or pool address"),
        assets: z.string().optional().describe("Decimal asset amount for the first join. Defaults to 1000000."),
        hash: z.string().optional().describe("Transaction whose token and native deltas are checked for conservation"),
        ...blockInputSchema,
      },
      annotations: readOnly,
    },
    async (args) => {
      try {
        const input = z.object({
          chain: z.string(),
          address: z.string(),
          assets: z.string().optional(),
          hash: z.string().optional(),
          blockTag: z.union([z.string(), z.number()]).optional(),
          blockNumber: z.number().int().nonnegative().optional(),
        }).parse(args);
        const chain = input.chain.toLowerCase();
        const address = requireAddress(input.address, "address");
        const hash = input.hash ? requireTxHash(input.hash) : null;
        const assets = input.assets ? requireDecimal(input.assets, "assets") : 1_000_000n;
        const provider = getProvider(chain);
        const readBlock = await prepareReadBlock(chain, provider, input);
        const readUint = (name: string, args: unknown[], signature = `function ${name}(uint256) view returns (uint256)`) =>
          bestEffortRead(() => readContractFunction(chain, provider, address, [signature], name, args, readBlock.blockTag)).then(optionalUint);
        const readAddress = (name: "token0" | "token1") => bestEffortRead(() =>
          readContractFunction(chain, provider, address, [`function ${name}() view returns (address)`], name, [], readBlock.blockTag),
        );
        const [totalAssets, totalSupply, depositShares, convertShares, token0, token1, reservesRaw] = await Promise.all([
          readUint("totalAssets", [], "function totalAssets() view returns (uint256)"),
          readUint("totalSupply", [], "function totalSupply() view returns (uint256)"),
          readUint("previewDeposit", [assets]),
          readUint("convertToShares", [assets]),
          readAddress("token0"),
          readAddress("token1"),
          bestEffortRead(() => readContractFunction(chain, provider, address, ["function getReserves() view returns (uint112,uint112,uint32)"], "getReserves", [], readBlock.blockTag)),
        ]);
        const shares = depositShares ?? convertShares;
        const assetsOut = shares == null ? null : await readUint("previewRedeem", [shares]) ?? await readUint("convertToAssets", [shares]);
        const rounds: { assetsIn: bigint; shares: bigint | null; assetsOut: bigint | null }[] = [];
        if (shares != null || assetsOut != null) rounds.push({ assetsIn: assets, shares, assetsOut });
        if (assetsOut != null && assetsOut > 0n) {
          const secondShares = await readUint("previewDeposit", [assetsOut]) ?? await readUint("convertToShares", [assetsOut]);
          const secondOut = secondShares == null ? null : await readUint("previewRedeem", [secondShares]) ?? await readUint("convertToAssets", [secondShares]);
          if (secondShares != null || secondOut != null) rounds.push({ assetsIn: assetsOut, shares: secondShares, assetsOut: secondOut });
        }
        const reservePair = reservesRaw != null && typeof reservesRaw === "object" ? reservesRaw as { 0?: unknown; 1?: unknown } : null;
        const reserve0 = optionalUint(reservePair?.[0]);
        const reserve1 = optionalUint(reservePair?.[1]);
        let reserveSides: { token: string; reserve: bigint; balance: bigint | null }[] | null = null;
        if (reserve0 != null && reserve1 != null && typeof token0 === "string" && typeof token1 === "string") {
          const [balance0, balance1] = await Promise.all([
            bestEffortRead(() => readContractFunction(chain, provider, token0, ["function balanceOf(address) view returns (uint256)"], "balanceOf", [address], readBlock.blockTag)).then(optionalUint),
            bestEffortRead(() => readContractFunction(chain, provider, token1, ["function balanceOf(address) view returns (uint256)"], "balanceOf", [address], readBlock.blockTag)).then(optionalUint),
          ]);
          reserveSides = [
            { token: token0, reserve: reserve0, balance: balance0 },
            { token: token1, reserve: reserve1, balance: balance1 },
          ];
        }
        let conservation: { tokenReconciled: boolean; nativeReconciled: boolean } | null = null;
        let conservationError: string | null = null;
        if (hash) {
          try {
            const [txRaw, receiptRaw] = await Promise.all([
              withChainRpcRetry(chain, (rpc) => sendOrNull(rpc, "eth_getTransactionByHash", [hash])),
              withChainRpcRetry(chain, (rpc) => sendOrNull(rpc, "eth_getTransactionReceipt", [hash])),
            ]);
            const tx = formatRpcTransaction(txRaw);
            const receipt = formatRpcReceipt(receiptRaw);
            let root: TraceFrame = { type: "CALL", from: null, to: null, value: null, input: "0x", output: null, error: null, gasUsed: null, salt: null, logs: [], calls: [] };
            try {
              root = (await traceTransaction(chain, hash)).root;
            } catch (err) {
              conservationError = err instanceof Error ? err.message : String(err);
            }
            if (conservationError == null) {
              const changes = collectTraceBalanceChanges(root, receipt.logs);
              const accounting = tokenAccounting(receipt.logs);
              const summary = participantBalances({
                sender: tx.from,
                gasUsed: receipt.gasUsed,
                effectiveGasPrice: receipt.effectiveGasPrice,
                nativeNets: changes.nativeNets,
                tokenBalanceChanges: accounting.tokenBalanceChanges,
                supplyChanges: accounting.supplyChanges,
              });
              conservation = { tokenReconciled: summary.tokenReconciled, nativeReconciled: summary.nativeReconciled };
            }
          } catch (err) {
            conservationError = err instanceof Error ? err.message : String(err);
          }
        }
        const verdict = economicInvariants({
          rounds,
          totalSupply,
          totalAssets,
          reserves: reserveSides,
          conservation,
        });
        return jsonResult({
          ok: true,
          chain,
          address,
          blockNumber: readBlock.blockNumber,
          assets: assets.toString(),
          answered: rounds.length > 0 || reserveSides != null || conservation != null,
          conservationError,
          ...verdict,
        });
      } catch (err) {
        return toolErrorResult(err);
      }
    },
  );

  server.registerTool(
    "evm_build_value_call_graph",
    {
      description:
        "From one transaction, connect the entry call to nested calls, token transfers, and Uniswap v2 or v3 reserve changes. A call is privileged when it is a DELEGATECALL or a known admin or skim selector. The trace does not prove that the entry is unrestricted. Nothing is broadcast.",
      inputSchema: {
        chain: z.string().describe(CHAIN_PARAM_DESCRIPTION),
        hash: z.string().describe("Transaction hash (0x plus 64 hex characters)"),
      },
      annotations: readOnly,
    },
    async (args) => {
      try {
        const input = TxHashInput.parse(args);
        const chain = input.chain.toLowerCase();
        const hash = requireTxHash(input.hash);
        const traced = await traceTransaction(chain, hash);
        return jsonResult({
          ok: true,
          chain,
          hash,
          source: traced.source,
          ...valueCallGraph(traced.root, traced.logsScope === "frame" ? null : traced.logs),
        });
      } catch (err) {
        return toolErrorResult(err);
      }
    },
  );

  server.registerTool(
    "evm_tx_asset_flows",
    {
      description:
        "Decode one transaction's ERC-20 transfers, Uniswap v2 Mint or Burn and v3 liquidity events, and the cumulative Transfer-log delta for each holder. Native value is the top-level transaction value. Nothing is broadcast.",
      inputSchema: {
        chain: z.string().describe(CHAIN_PARAM_DESCRIPTION),
        hash: z.string().describe("Transaction hash (0x plus 64 hex characters)"),
      },
      annotations: readOnly,
    },
    async (args) => {
      try {
        const input = TxHashInput.parse(args);
        const chain = input.chain.toLowerCase();
        const hash = requireTxHash(input.hash);
        const [txRaw, receiptRaw] = await Promise.all([
          withChainRpcRetry(chain, (provider) => sendOrNull(provider, "eth_getTransactionByHash", [hash])),
          withChainRpcRetry(chain, (provider) => sendOrNull(provider, "eth_getTransactionReceipt", [hash])),
        ]);
        const tx = formatRpcTransaction(txRaw);
        const receipt = formatRpcReceipt(receiptRaw);
        if (tx.hash == null || receipt.transactionHash == null) throw new ToolError("Transaction or receipt was not found");
        return jsonResult({
          ok: true,
          chain,
          hash,
          status: receipt.status,
          success: receipt.success,
          nativeValue: tx.value,
          ...txAssetFlows(receipt.logs),
        });
      } catch (err) {
        return toolErrorResult(err);
      }
    },
  );

  server.registerTool(
    "evm_fork_sequence_simulation",
    {
      description:
        "Run a price-move, a deposit, and a reversal as one eth_simulateV1 sequence on a pinned block. Later calls see earlier state. priceRestored ignores the deposit and is false when a swap fee, or any other residual, remains. The caller supplies the calldata. Nothing is broadcast. This does not start a local Anvil fork and does not advance time between calls.",
      inputSchema: {
        chain: z.string().describe(CHAIN_PARAM_DESCRIPTION),
        blockNumber: z.number().int().nonnegative().optional().describe("Block to simulate against. Defaults to latest."),
        move: z.array(SimulateCall).min(1).max(6).describe("Calls that move the price"),
        deposit: z.array(SimulateCall).min(1).max(6).describe("Calls that deposit after the price move"),
        reverse: z.array(SimulateCall).min(1).max(6).describe("Calls that reverse the price move"),
        stateOverrides: simulationSchema.stateOverrides,
        warpSeconds: z.number().int().nonnegative().max(315360000).optional(),
      },
      annotations: readOnly,
    },
    async (args) => {
      try {
        const input = z.object({
          chain: z.string().min(1),
          blockNumber: z.number().int().nonnegative().optional(),
          move: z.array(SimulateCall).min(1).max(6),
          deposit: z.array(SimulateCall).min(1).max(6),
          reverse: z.array(SimulateCall).min(1).max(6),
          stateOverrides: SimulateInput.shape.stateOverrides,
          warpSeconds: z.number().int().nonnegative().max(315360000).optional(),
        }).parse(args);
        const phases = [
          { name: "move", calls: input.move },
          { name: "deposit", calls: input.deposit },
          { name: "reverse", calls: input.reverse },
        ];
        const calls = phases.flatMap((phase) => phase.calls);
        if (calls.length > 8) throw new ToolError("move, deposit, and reverse together allow at most 8 calls");
        const ran = await executeSimulation({
          chain: input.chain,
          blockNumber: input.blockNumber,
          calls,
          stateOverrides: input.stateOverrides,
          warpSeconds: input.warpSeconds,
        });
        let cursor = 0;
        const grouped = phases.map((phase) => {
          const slice = ran.simulation.calls.slice(cursor, cursor + phase.calls.length);
          cursor += phase.calls.length;
          return { name: phase.name, calls: slice };
        });
        return jsonResult({
          ok: true,
          chain: ran.chain,
          pinnedBlock: ran.blockTag,
          historicalPin: ran.input.blockNumber != null,
          warpedTimestamp: ran.warpedTimestamp,
          ...phasedAssetSequence(grouped),
        });
      } catch (err) {
        return toolErrorResult(err);
      }
    },
  );

  const asInteger = (value: unknown): bigint | null => {
    if (typeof value === "bigint") return value;
    if (typeof value === "number" && Number.isInteger(value)) return BigInt(value);
    if (typeof value === "string" && /^-?\d+$/.test(value)) return BigInt(value);
    return null;
  };

  server.registerTool(
    "evm_pool_price_analysis",
    {
      description:
        "Read a Uniswap v3 pool's slot0 price, in-range liquidity, fee, tick spacing, and the tick deviation from an observe TWAP. An address without slot0 is reported as unanswered. Nothing is broadcast.",
      inputSchema: {
        chain: z.string().describe(CHAIN_PARAM_DESCRIPTION),
        pool: z.string().describe("Uniswap v3 pool address"),
        windowSeconds: z.number().int().min(1).max(86_400).optional().describe("TWAP lookback in seconds. Defaults to 1800."),
        ...blockInputSchema,
      },
      annotations: readOnly,
    },
    async (args) => {
      try {
        const input = z.object({
          chain: z.string(),
          pool: z.string(),
          windowSeconds: z.number().int().min(1).max(86_400).optional(),
          blockTag: z.union([z.string(), z.number()]).optional(),
          blockNumber: z.number().int().nonnegative().optional(),
        }).parse(args);
        const chain = input.chain.toLowerCase();
        const pool = requireAddress(input.pool, "pool");
        const provider = getProvider(chain);
        const readBlock = await prepareReadBlock(chain, provider, input);
        const windowSeconds = input.windowSeconds ?? 1800;
        const slot0 = await bestEffortRead(() => readContractFunction(
          chain,
          provider,
          pool,
          ["function slot0() view returns (uint160 sqrtPriceX96, int24 tick, uint16 observationIndex, uint16 observationCardinality, uint16 observationCardinalityNext, uint8 feeProtocol, bool unlocked)"],
          "slot0",
          [],
          readBlock.blockTag,
        ));
        const slot = slot0 && typeof slot0 === "object" ? slot0 as { sqrtPriceX96?: unknown; tick?: unknown } : null;
        const sqrtPrice = asInteger(slot?.sqrtPriceX96);
        const tick = asInteger(slot?.tick);
        if (sqrtPrice == null || tick == null) {
          return jsonResult({ ok: true, chain, pool, blockNumber: readBlock.blockNumber, answered: false, reason: "The address did not return a Uniswap v3 slot0." });
        }
        const readUint = (target: string, name: string, signature: string) =>
          bestEffortRead(() => readContractFunction(chain, provider, target, [signature], name, [], readBlock.blockTag)).then(asInteger);
        const [liquidity, fee, tickSpacing, token0, token1, observed] = await Promise.all([
          readUint(pool, "liquidity", "function liquidity() view returns (uint128)"),
          readUint(pool, "fee", "function fee() view returns (uint24)"),
          readUint(pool, "tickSpacing", "function tickSpacing() view returns (int24)"),
          bestEffortRead(() => readContractFunction(chain, provider, pool, ["function token0() view returns (address)"], "token0", [], readBlock.blockTag)),
          bestEffortRead(() => readContractFunction(chain, provider, pool, ["function token1() view returns (address)"], "token1", [], readBlock.blockTag)),
          bestEffortRead(() => readContractFunction(
            chain,
            provider,
            pool,
            ["function observe(uint32[] secondsAgos) view returns (int56[] tickCumulatives, uint160[] secondsPerLiquidityCumulativeX128s)"],
            "observe",
            [[windowSeconds, 0]],
            readBlock.blockTag,
          )),
        ]);
        const [decimals0, decimals1] = await Promise.all([
          typeof token0 === "string" ? readUint(token0, "decimals", "function decimals() view returns (uint8)") : null,
          typeof token1 === "string" ? readUint(token1, "decimals", "function decimals() view returns (uint8)") : null,
        ]);
        const cumulatives = observed && typeof observed === "object"
          ? (observed as { tickCumulatives?: unknown[] }).tickCumulatives ?? null
          : null;
        return jsonResult({
          ok: true,
          chain,
          pool,
          blockNumber: readBlock.blockNumber,
          answered: true,
          token0: typeof token0 === "string" ? token0 : null,
          token1: typeof token1 === "string" ? token1 : null,
          ...v3PoolPrice({
            sqrtPriceX96: sqrtPrice,
            tick,
            liquidity: liquidity ?? 0n,
            fee: fee == null ? null : Number(fee),
            tickSpacing: tickSpacing == null ? null : Number(tickSpacing),
            token0Decimals: decimals0 == null ? null : Number(decimals0),
            token1Decimals: decimals1 == null ? null : Number(decimals1),
            tickCumulativeThen: cumulatives ? asInteger(cumulatives[0]) : null,
            tickCumulativeNow: cumulatives ? asInteger(cumulatives[1]) : null,
            windowSeconds,
          }),
        });
      } catch (err) {
        return toolErrorResult(err);
      }
    },
  );

  server.registerTool(
    "evm_liquidity_position_state",
    {
      description:
        "Value one Uniswap v3 NFT position at the pool's current price and, when afterTick is set, at that second price. The amounts are principal liquidity only. tokensOwed is included, and fees accrued since the last poke are not. Nothing is broadcast.",
      inputSchema: {
        chain: z.string().describe(CHAIN_PARAM_DESCRIPTION),
        positionManager: z.string().describe("NFT position manager address"),
        tokenId: z.string().describe("Decimal position id"),
        pool: z.string().describe("Pool whose current price values the position"),
        afterTick: z.number().int().min(-887272).max(887272).optional().describe("Tick used as the price after a move"),
        ...blockInputSchema,
      },
      annotations: readOnly,
    },
    async (args) => {
      try {
        const input = z.object({
          chain: z.string(),
          positionManager: z.string(),
          tokenId: z.string(),
          pool: z.string(),
          afterTick: z.number().int().min(-887272).max(887272).optional(),
          blockTag: z.union([z.string(), z.number()]).optional(),
          blockNumber: z.number().int().nonnegative().optional(),
        }).parse(args);
        const chain = input.chain.toLowerCase();
        const manager = requireAddress(input.positionManager, "positionManager");
        const pool = requireAddress(input.pool, "pool");
        const tokenId = requireDecimal(input.tokenId, "tokenId");
        const provider = getProvider(chain);
        const readBlock = await prepareReadBlock(chain, provider, input);
        const position = await bestEffortRead(() => readContractFunction(
          chain,
          provider,
          manager,
          ["function positions(uint256 tokenId) view returns (uint96 nonce, address operator, address token0, address token1, uint24 fee, int24 tickLower, int24 tickUpper, uint128 liquidity, uint256 feeGrowthInside0LastX128, uint256 feeGrowthInside1LastX128, uint128 tokensOwed0, uint128 tokensOwed1)"],
          "positions",
          [tokenId],
          readBlock.blockTag,
        ));
        const row = position && typeof position === "object" ? position as Record<string, unknown> : null;
        if (asInteger(row?.liquidity) == null) {
          return jsonResult({ ok: true, chain, positionManager: manager, tokenId: tokenId.toString(), answered: false, reason: "positions(tokenId) did not return a position." });
        }
        const tickLower = asInteger(row.tickLower);
        const tickUpper = asInteger(row.tickUpper);
        const liquidity = asInteger(row.liquidity);
        const lowerSqrt = tickLower == null ? null : sqrtRatioAtTick(Number(tickLower));
        const upperSqrt = tickUpper == null ? null : sqrtRatioAtTick(Number(tickUpper));
        const slot0 = await bestEffortRead(() => readContractFunction(
          chain,
          provider,
          pool,
          ["function slot0() view returns (uint160 sqrtPriceX96, int24 tick, uint16 observationIndex, uint16 observationCardinality, uint16 observationCardinalityNext, uint8 feeProtocol, bool unlocked)"],
          "slot0",
          [],
          readBlock.blockTag,
        ));
        const slot = slot0 && typeof slot0 === "object" ? slot0 as { sqrtPriceX96?: unknown; tick?: unknown } : null;
        const sqrtPrice = asInteger(slot?.sqrtPriceX96);
        const currentTick = asInteger(slot?.tick);
        const before = sqrtPrice != null && lowerSqrt != null && upperSqrt != null && liquidity != null
          ? { tick: currentTick?.toString() ?? null, ...amountsForLiquidity(sqrtPrice, lowerSqrt, upperSqrt, liquidity) }
          : null;
        const afterSqrt = input.afterTick == null ? null : sqrtRatioAtTick(input.afterTick);
        const after = afterSqrt != null && lowerSqrt != null && upperSqrt != null && liquidity != null
          ? { tick: String(input.afterTick), ...amountsForLiquidity(afterSqrt, lowerSqrt, upperSqrt, liquidity) }
          : null;
        return jsonResult({
          ok: true,
          chain,
          positionManager: manager,
          pool,
          tokenId: tokenId.toString(),
          blockNumber: readBlock.blockNumber,
          answered: before != null,
          token0: typeof row.token0 === "string" ? row.token0 : null,
          token1: typeof row.token1 === "string" ? row.token1 : null,
          fee: asInteger(row.fee)?.toString() ?? null,
          tickLower: tickLower?.toString() ?? null,
          tickUpper: tickUpper?.toString() ?? null,
          liquidity: liquidity?.toString() ?? null,
          tokensOwed0: asInteger(row.tokensOwed0)?.toString() ?? null,
          tokensOwed1: asInteger(row.tokensOwed1)?.toString() ?? null,
          feesAccruedSinceLastPoke: false,
          before,
          after,
        });
      } catch (err) {
        return toolErrorResult(err);
      }
    },
  );

  server.registerTool(
    "evm_shared_oracle_consumers",
    {
      description:
        "Find addresses in a pool's recent logs whose bytecode stores that pool and an oracle selector, or whose view returns the pool. The block span is at most 2000. Contracts that never appear in those logs are not discovered. Nothing is broadcast.",
      inputSchema: {
        chain: z.string().describe(CHAIN_PARAM_DESCRIPTION),
        pool: z.string().describe("Pool or pair address"),
        fromBlock: z.number().int().nonnegative(),
        toBlock: z.number().int().nonnegative(),
      },
      annotations: readOnly,
    },
    async (args) => {
      try {
        const input = z.object({
          chain: z.string(),
          pool: z.string(),
          fromBlock: z.number().int().nonnegative(),
          toBlock: z.number().int().nonnegative(),
        }).parse(args);
        assertBoundedLogQuery(input);
        const chain = input.chain.toLowerCase();
        const pool = requireAddress(input.pool, "pool");
        const tag = `0x${input.toBlock.toString(16)}`;
        const provider = getProvider(chain);
        const readAddress = (name: "token0" | "token1") => bestEffortRead(() =>
          readContractFunction(chain, provider, pool, [`function ${name}() view returns (address)`], name, [], tag),
        );
        const [token0, token1, logs] = await Promise.all([
          readAddress("token0"),
          readAddress("token1"),
          withChainRpcRetry(chain, (rpc) => rpc.getLogs({ address: pool, fromBlock: input.fromBlock, toBlock: input.toBlock })),
        ]);
        const tokens = [token0, token1].filter((value): value is string => typeof value === "string");
        const discovered = poolConsumerCandidates(logs.slice(0, 2000).map((log) => ({ topics: [...log.topics] })), pool);
        const codes = await Promise.all(discovered.candidates.map((candidate) =>
          withChainRpcRetry(chain, (rpc) => rpc.send("eth_getCode", [candidate, tag])).then((code) => typeof code === "string" ? code : "0x"),
        ));
        const viewNames = ["pool", "token", "oracle", "pair"];
        const viewInterface = new Interface(viewNames.map((name) => `function ${name}() view returns (address)`));
        const calls = discovered.candidates.flatMap((candidate) => viewNames.map((name) => ({
          target: candidate,
          allowFailure: true,
          callData: viewInterface.encodeFunctionData(name, []),
        })));
        let decoded: { success: boolean; returnData: string }[] = [];
        if (calls.length > 0) {
          const multicall = new Interface(MULTICALL3_ABI);
          const data = multicall.encodeFunctionData("aggregate3", [calls]);
          const raw = await withChainRpcRetry(chain, (rpc) => rpc.call({ to: MULTICALL3_ADDRESS, data, blockTag: tag }));
          decoded = (multicall.decodeFunctionResult("aggregate3", raw) as [{ success: boolean; returnData: string }[]])[0];
        }
        const consumers = discovered.candidates.flatMap((candidate, index) => {
          const reads = viewNames.map((name, viewIndex) => {
            const result = decoded[index * viewNames.length + viewIndex];
            const word = result?.success ? result.returnData : null;
            const value = word && word.length >= 66 ? `0x${word.slice(-40)}` : null;
            return { name, value: value && value !== `0x${"0".repeat(40)}` ? value : null };
          });
          const dependency = matchesPoolDependency(reads, pool, tokens);
          const code = sharedOracleCode(codes[index] ?? "0x", pool);
          if (!code.oracleConsumer && !dependency.sharesPool) return [];
          return [{ address: candidate, ...code, sharesPool: dependency.sharesPool }];
        });
        return jsonResult({
          ok: true,
          chain,
          pool,
          fromBlock: input.fromBlock,
          toBlock: input.toBlock,
          discovery: "Only addresses indexed in this pool's logs are checked.",
          logCount: logs.length,
          logsTruncated: logs.length > 2000 || discovered.truncated,
          candidates: discovered.candidates,
          consumers,
        });
      } catch (err) {
        return toolErrorResult(err);
      }
    },
  );

  const slotKey = (slot: bigint) => `0x${slot.toString(16).padStart(64, "0")}`;
  const readWord = async (
    chain: string,
    market: string,
    slot: bigint,
    blockTag: string,
    cache: Map<string, bigint>,
    overlay: Map<string, string>,
  ) => {
    const key = slotKey(slot);
    const replaced = overlay.get(key);
    if (replaced != null) return BigInt(replaced);
    const cached = cache.get(key);
    if (cached != null) return cached;
    const raw = await withChainRpcRetry(chain, (provider) => provider.getStorage(market, key, blockTag));
    const value = BigInt(raw);
    cache.set(key, value);
    return value;
  };
  const readOrderNode = async (
    chain: string,
    market: string,
    treeBase: bigint,
    unitPrice: bigint,
    blockTag: string,
    cache: Map<string, bigint>,
    overlay: Map<string, string>,
    reachable: boolean,
  ) => {
    const base = orderNodeBaseSlot(treeBase, unitPrice);
    const words = await Promise.all([0n, 1n, 2n, 3n, 4n, 5n].map((offset) => readWord(chain, market, base + offset, blockTag, cache, overlay)));
    const meta = decodeNodeMeta(words[3] ?? 0n);
    const orders: { orderId: string; next: string; prev: string; maker: string; amount: string }[] = [];
    const seen = new Set<string>();
    let cursor = BigInt(meta.head);
    let ordersComplete = true;
    while (cursor !== 0n && orders.length < 16) {
      const id = cursor.toString();
      if (seen.has(id)) {
        ordersComplete = false;
        break;
      }
      seen.add(id);
      const itemSlot = orderItemBaseSlot(base, cursor);
      const [head, maker, amount] = await Promise.all([0n, 1n, 2n].map((offset) => readWord(chain, market, itemSlot + offset, blockTag, cache, overlay)));
      const item = decodeOrderItem(head ?? 0n, maker ?? 0n, amount ?? 0n);
      orders.push(item);
      cursor = BigInt(item.next);
    }
    if (cursor !== 0n) ordersComplete = false;
    return {
      unitPrice: unitPrice.toString(),
      parent: (words[0] ?? 0n).toString(),
      left: (words[1] ?? 0n).toString(),
      right: (words[2] ?? 0n).toString(),
      red: meta.red,
      head: meta.head,
      tail: meta.tail,
      orderCounter: (words[4] ?? 0n).toString(),
      orderTotalAmount: (words[5] ?? 0n).toString(),
      orders,
      ordersComplete: ordersComplete && orders.length === Number(words[4] ?? 0n),
      reachable,
    };
  };
  const walkOrderTree = async (
    chain: string,
    market: string,
    treeBase: bigint,
    blockTag: string,
    cache: Map<string, bigint>,
    overlay: Map<string, string>,
  ) => {
    const root = await readWord(chain, market, treeBase, blockTag, cache, overlay);
    const nodes = [];
    const queue = root === 0n ? [] : [root];
    const seen = new Set<string>();
    while (queue.length > 0 && nodes.length < 48) {
      const price = queue.shift();
      if (price == null || seen.has(price.toString())) continue;
      seen.add(price.toString());
      const node = await readOrderNode(chain, market, treeBase, price, blockTag, cache, overlay, true);
      nodes.push(node);
      if (node.left !== "0") queue.push(BigInt(node.left));
      if (node.right !== "0") queue.push(BigInt(node.right));
    }
    return { root: root.toString(), nodes, complete: queue.length === 0, seen };
  };

  server.registerTool(
    "evm_orderbook_snapshot",
    {
      description:
        "Read one Secured Finance lending-market order book at a block. The tree is the OrderStatisticsTreeLib layout: root, parent, left, right, red, and linked maker orders. Prices found in the prior 2000 blocks of market logs are read even when they are not reachable from the root. This is not a generic order book. Nothing is broadcast.",
      inputSchema: {
        chain: z.string().describe(CHAIN_PARAM_DESCRIPTION),
        market: z.string().describe("Lending market proxy address"),
        orderBookId: z.number().int().min(0).max(255),
        blockNumber: z.number().int().nonnegative(),
      },
      annotations: readOnly,
    },
    async (args) => {
      try {
        const input = z.object({
          chain: z.string(),
          market: z.string(),
          orderBookId: z.number().int().min(0).max(255),
          blockNumber: z.number().int().nonnegative(),
        }).parse(args);
        const chain = input.chain.toLowerCase();
        const market = requireAddress(input.market, "market");
        const blockTag = `0x${input.blockNumber.toString(16)}`;
        const provider = getProvider(chain);
        const maturityRaw = await readContractFunction(chain, provider, market, ["function getMaturity(uint8) view returns (uint256)"], "getMaturity", [input.orderBookId], blockTag);
        const maturity = typeof maturityRaw === "bigint" ? maturityRaw : BigInt(maturityRaw as string | number);
        const cache = new Map<string, bigint>();
        const storedMaturity = await readWord(chain, market, orderBookBaseSlot(input.orderBookId), blockTag, cache, new Map());
        const layoutMatches = storedMaturity === maturity;
        if (!layoutMatches || maturity === 0n) {
          return jsonResult({
            ok: true,
            chain,
            market,
            orderBookId: input.orderBookId,
            blockNumber: input.blockNumber,
            maturity: maturity.toString(),
            layoutMatches,
            complete: false,
            reason: layoutMatches ? "This order book has no maturity." : "Storage maturity does not match getMaturity, so the tree was not read.",
            sides: [],
          });
        }
        const fromBlock = input.blockNumber > 1999 ? input.blockNumber - 1999 : 0;
        const logs = await withChainRpcRetry(chain, (rpc) => rpc.getLogs({ address: market, fromBlock, toBlock: input.blockNumber })).catch(() => []);
        const candidates = orderBookEventPrices(logs.map((log) => ({ topics: [...log.topics], data: log.data })));
        const sides = [];
        for (const side of ["lend", "borrow"] as const) {
          const treeBase = orderTreeBaseSlot(input.orderBookId, maturity, side);
          const walked = await walkOrderTree(chain, market, treeBase, blockTag, cache, new Map());
          const disconnected = [];
          for (const price of candidates) {
            if (walked.seen.has(price) || disconnected.length >= 16) continue;
            const node = await readOrderNode(chain, market, treeBase, BigInt(price), blockTag, cache, new Map(), false);
            const stored = node.parent !== "0" || node.left !== "0" || node.right !== "0" || node.orderCounter !== "0" || node.orderTotalAmount !== "0";
            if (stored) disconnected.push(node);
          }
          const nodes = [...walked.nodes, ...disconnected];
          sides.push({
            side,
            root: walked.root,
            complete: walked.complete,
            nodes,
            orderIds: nodes.flatMap((node) => node.orders.map((order) => order.orderId)),
            ...checkOrderBookInvariants(walked.root, nodes, walked.complete && disconnected.length === 0),
          });
        }
        return jsonResult({
          ok: true,
          chain,
          market,
          orderBookId: input.orderBookId,
          blockNumber: input.blockNumber,
          maturity: maturity.toString(),
          layoutMatches,
          eventWindow: { fromBlock, toBlock: input.blockNumber },
          candidatePrices: candidates,
          complete: sides.every((side) => side.complete),
          sides,
        });
      } catch (err) {
        return toolErrorResult(err);
      }
    },
  );

  server.registerTool(
    "evm_check_orderbook_invariants",
    {
      description:
        "Check one Secured Finance order book at a block: parent links, binary-search order, red parents, black height, root color, order reachability, and linked amounts. Returns the violating price or order id. Nothing is broadcast.",
      inputSchema: {
        chain: z.string().describe(CHAIN_PARAM_DESCRIPTION),
        market: z.string().describe("Lending market proxy address"),
        orderBookId: z.number().int().min(0).max(255),
        blockNumber: z.number().int().nonnegative(),
      },
      annotations: readOnly,
    },
    async (args) => {
      try {
        const input = z.object({
          chain: z.string(),
          market: z.string(),
          orderBookId: z.number().int().min(0).max(255),
          blockNumber: z.number().int().nonnegative(),
        }).parse(args);
        const snapshot = await (async () => {
          const chain = input.chain.toLowerCase();
          const market = requireAddress(input.market, "market");
          const blockTag = `0x${input.blockNumber.toString(16)}`;
          const provider = getProvider(chain);
          const maturityRaw = await readContractFunction(chain, provider, market, ["function getMaturity(uint8) view returns (uint256)"], "getMaturity", [input.orderBookId], blockTag);
          const maturity = typeof maturityRaw === "bigint" ? maturityRaw : BigInt(maturityRaw as string | number);
          const cache = new Map<string, bigint>();
          const storedMaturity = await readWord(chain, market, orderBookBaseSlot(input.orderBookId), blockTag, cache, new Map());
          if (storedMaturity !== maturity || maturity === 0n) {
            return { ok: true, chain, market, orderBookId: input.orderBookId, blockNumber: input.blockNumber, layoutMatches: storedMaturity === maturity, consistent: null, sides: [] };
          }
          const sides = [];
          for (const side of ["lend", "borrow"] as const) {
            const walked = await walkOrderTree(chain, market, orderTreeBaseSlot(input.orderBookId, maturity, side), blockTag, cache, new Map());
            sides.push({ side, root: walked.root, complete: walked.complete, ...checkOrderBookInvariants(walked.root, walked.nodes, walked.complete) });
          }
          return {
            ok: true,
            chain,
            market,
            orderBookId: input.orderBookId,
            blockNumber: input.blockNumber,
            maturity: maturity.toString(),
            layoutMatches: true,
            consistent: sides.every((side) => side.consistent),
            sides,
          };
        })();
        return jsonResult(snapshot);
      } catch (err) {
        return toolErrorResult(err);
      }
    },
  );

  server.registerTool(
    "evm_simulate_stateful_sequence",
    {
      description:
        "Run up to 4 labeled market calls with debug_traceCall on one pinned block. Each call uses the previous call's storage overlay, then the Secured Finance order-book invariants are checked. The from address is only the simulated caller. Nothing is broadcast. This does not start a local Anvil fork. If the RPC cannot trace, the calls run with eth_simulateV1 and the tree is not rechecked between calls.",
      inputSchema: {
        chain: z.string().describe(CHAIN_PARAM_DESCRIPTION),
        market: z.string().describe("Lending market proxy whose tree is checked"),
        orderBookId: z.number().int().min(0).max(255),
        blockNumber: z.number().int().nonnegative(),
        calls: z.array(z.object({
          action: z.enum(["place", "fill", "cancel", "cleanup", "withdraw"]),
          from: z.string(),
          to: z.string(),
          data: z.string().optional(),
          input: z.string().optional(),
          value: z.string().optional(),
        })).min(1).max(4),
      },
      annotations: readOnly,
    },
    async (args) => {
      try {
        const input = z.object({
          chain: z.string(),
          market: z.string(),
          orderBookId: z.number().int().min(0).max(255),
          blockNumber: z.number().int().nonnegative(),
          calls: z.array(z.object({
            action: z.enum(["place", "fill", "cancel", "cleanup", "withdraw"]),
            from: z.string(),
            to: z.string(),
            data: z.string().optional(),
            input: z.string().optional(),
            value: z.string().optional(),
          })).min(1).max(4),
        }).parse(args);
        const chain = input.chain.toLowerCase();
        const market = requireAddress(input.market, "market");
        const blockTag = `0x${input.blockNumber.toString(16)}`;
        const overlay = new Map<string, string>();
        const steps = [];
        let traceFailed: string | null = null;
        for (const call of input.calls) {
          const tx = {
            from: requireAddress(call.from, "from"),
            to: requireAddress(call.to, "to"),
            data: call.data ?? call.input ?? "0x",
            ...(call.value != null ? { value: toQuantity(call.value) } : {}),
          };
          const stateOverrides = overlay.size === 0 ? undefined : {
            [market]: { stateDiff: Object.fromEntries([...overlay.entries()].slice(0, 256)) },
          };
          try {
            const traced = await withChainRpcRetry(chain, (provider) => provider.send("debug_traceCall", [tx, blockTag, { tracer: "callTracer", ...(stateOverrides ? { stateOverrides } : {}) }]));
            const row = traced && typeof traced === "object" ? traced as { error?: string } : {};
            const success = row.error == null;
            if (success) {
              const diff = await withChainRpcRetry(chain, (provider) => provider.send("debug_traceCall", [tx, blockTag, { tracer: "prestateTracer", tracerConfig: { diffMode: true }, ...(stateOverrides ? { stateOverrides } : {}) }]));
              const post = diff && typeof diff === "object" ? (diff as { post?: Record<string, { storage?: Record<string, string> }> }).post : undefined;
              const account = post && Object.entries(post).find(([address]) => address.toLowerCase() === market.toLowerCase())?.[1];
              let applied = 0;
              for (const [slot, value] of Object.entries(account?.storage ?? {})) {
                if (typeof value !== "string" || applied >= 256) break;
                overlay.set(slotKey(BigInt(slot)), value);
                applied += 1;
              }
            }
            const provider = getProvider(chain);
            const maturityRaw = success ? await readContractFunction(chain, provider, market, ["function getMaturity(uint8) view returns (uint256)"], "getMaturity", [input.orderBookId], blockTag) : 0n;
            const maturity = typeof maturityRaw === "bigint" ? maturityRaw : BigInt(String(maturityRaw));
            const cache = new Map<string, bigint>();
            const sides = [];
            if (success && maturity !== 0n) {
              for (const side of ["lend", "borrow"] as const) {
                const walked = await walkOrderTree(chain, market, orderTreeBaseSlot(input.orderBookId, maturity, side), blockTag, cache, overlay);
                sides.push({ side, root: walked.root, ...checkOrderBookInvariants(walked.root, walked.nodes, walked.complete) });
              }
            }
            steps.push({
              action: call.action,
              success,
              error: row.error ?? null,
              storageInvariantsChecked: success,
              consistent: sides.length === 0 ? null : sides.every((side) => side.consistent),
              sides,
            });
          } catch (err) {
            if (!isUnsupportedRpcMethod(err)) throw err;
            traceFailed = err instanceof Error ? err.message : String(err);
            break;
          }
        }
        if (traceFailed == null) {
          return jsonResult({ ok: true, chain, market, orderBookId: input.orderBookId, blockNumber: input.blockNumber, localFork: false, stateRetained: true, steps });
        }
        const ran = await executeSimulation({
          chain,
          blockNumber: input.blockNumber,
          calls: input.calls.map((call) => ({ from: call.from, to: call.to, data: call.data ?? call.input, value: call.value })),
        });
        const logs = ran.simulation.calls.flatMap((call) => call.logs);
        return jsonResult({
          ok: true,
          chain,
          market,
          orderBookId: input.orderBookId,
          blockNumber: input.blockNumber,
          localFork: false,
          stateRetained: true,
          storageInvariantsChecked: false,
          reason: "The RPC does not expose debug_traceCall, so the order-book storage was not rechecked between calls.",
          ...entitlementConservation(logs),
          calls: ran.simulation.calls,
        });
      } catch (err) {
        return toolErrorResult(err);
      }
    },
  );

  server.registerTool(
    "evm_check_entitlement_conservation",
    {
      description:
        "Join OrdersFilledInAsync claims in one transaction to OrdersCleaned events with the same user, side, maturity, amount, and future value. Real OrderFilled and OrderPartiallyFilled trades are listed separately. TokenVault addDepositAmount and removeDepositAmount do not emit, so those credits are not visible here. Nothing is broadcast.",
      inputSchema: {
        chain: z.string().describe(CHAIN_PARAM_DESCRIPTION),
        hash: z.string().describe("Transaction hash (0x plus 64 hex characters)"),
      },
      annotations: readOnly,
    },
    async (args) => {
      try {
        const input = TxHashInput.parse(args);
        const chain = input.chain.toLowerCase();
        const hash = requireTxHash(input.hash);
        const receiptRaw = await withChainRpcRetry(chain, (provider) => sendOrNull(provider, "eth_getTransactionReceipt", [hash]));
        const receipt = formatRpcReceipt(receiptRaw);
        if (receipt.transactionHash == null) throw new ToolError("Transaction receipt was not found");
        return jsonResult({
          ok: true,
          chain,
          hash,
          blockNumber: receipt.blockNumber,
          ...entitlementConservation(receipt.logs),
        });
      } catch (err) {
        return toolErrorResult(err);
      }
    },
  );

  server.registerTool(
    "evm_diamond_facets",
    {
      description:
        "Read an EIP-2535 diamond loupe: facet addresses, the selectors on each facet, and optional selector lookups. A contract that does not implement facetAddresses is unanswered. At most 16 facets and 64 selectors per facet are returned. Nothing is broadcast.",
      inputSchema: {
        chain: z.string().describe(CHAIN_PARAM_DESCRIPTION),
        address: z.string().describe("Diamond address"),
        selectors: z.array(z.string()).max(8).optional().describe("4-byte selectors to resolve with facetAddress"),
        ...blockInputSchema,
      },
      annotations: readOnly,
    },
    async (args) => {
      try {
        const input = z.object({
          chain: z.string(),
          address: z.string(),
          selectors: z.array(z.string()).max(8).optional(),
          blockTag: z.union([z.string(), z.number()]).optional(),
          blockNumber: z.number().int().nonnegative().optional(),
        }).parse(args);
        const chain = input.chain.toLowerCase();
        const address = requireAddress(input.address, "address");
        const provider = getProvider(chain);
        const readBlock = await prepareReadBlock(chain, provider, input);
        const facetsRaw = await bestEffortRead(() => readContractFunction(
          chain,
          provider,
          address,
          ["function facetAddresses() view returns (address[])"],
          "facetAddresses",
          [],
          readBlock.blockTag,
        ));
        const facetList = Array.isArray(facetsRaw) ? facetsRaw.filter((value): value is string => typeof value === "string") : [];
        if (facetList.length === 0) {
          return jsonResult({ ok: true, chain, address, blockNumber: readBlock.blockNumber, answered: false, reason: "facetAddresses() did not return any facets." });
        }
        const rows = await Promise.all(facetList.slice(0, 16).map(async (facet) => {
          const selectors = await bestEffortRead(() => readContractFunction(
            chain,
            provider,
            address,
            ["function facetFunctionSelectors(address) view returns (bytes4[])"],
            "facetFunctionSelectors",
            [facet],
            readBlock.blockTag,
          ));
          return { facet, selectors: Array.isArray(selectors) ? selectors.filter((value): value is string => typeof value === "string") : [] };
        }));
        const lookups = await Promise.all((input.selectors ?? []).map(async (selector) => {
          const normalized = selector.startsWith("0x") ? selector : `0x${selector}`;
          const facet = await bestEffortRead(() => readContractFunction(
            chain,
            provider,
            address,
            ["function facetAddress(bytes4) view returns (address)"],
            "facetAddress",
            [normalized],
            readBlock.blockTag,
          ));
          const found = typeof facet === "string" && facet !== "0x0000000000000000000000000000000000000000" ? facet : null;
          return { selector: normalized, facet: found };
        }));
        return jsonResult({
          ok: true,
          chain,
          address,
          blockNumber: readBlock.blockNumber,
          answered: true,
          ...diamondFacetIndex(rows, lookups),
        });
      } catch (err) {
        return toolErrorResult(err);
      }
    },
  );
}
