import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import {
  FetchRequest,
  Interface,
  JsonRpcProvider,
  formatUnits,
  getAddress,
  isAddress,
} from "ethers";
import { z } from "zod";

import { chainlistRpcUrls, lookupChainId } from "./chainlist.js";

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
  fn: (provider: JsonRpcProvider) => Promise<T>,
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
      return await fn(providerForUrl(url, chainId));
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
): Promise<unknown> {
  const iface = new Interface(abi);
  const callData = iface.encodeFunctionData(functionName, args ?? []);
  const rawReturnData = await withChainRpcRetry(chain, (provider) =>
    provider.call({ to: target, data: callData, blockTag }),
  );
  const decoded = iface.decodeFunctionResult(functionName, rawReturnData);
  return decoded.length === 1 ? decoded[0] : decoded;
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
      description: "Read the native coin balance of an address on an EVM chain.",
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
        return jsonResult({
          ok: true,
          chain,
          blockNumber: readBlock.blockNumber,
          blockTag: readBlock.requestedBlockTag,
          address,
          wei: balance.toString(),
          etherFormatted: formatUnits(balance, 18),
        });
      } catch (err) {
        return toolErrorResult(err);
      }
    },
  );

  server.registerTool(
    "evm_call",
    {
      description: "Execute one read-only contract call on an EVM chain.",
      inputSchema: {
        chain: z.string().describe(CHAIN_PARAM_DESCRIPTION),
        target: z.string(),
        abi: z.array(z.string()),
        function: z.string(),
        args: z.array(z.unknown()).optional(),
        ...blockInputSchema,
      },
      annotations: readOnly,
    },
    async (args) => {
      try {
        const input = EvmCallInput.parse(args);
        const chain = input.chain.toLowerCase();
        const provider = getProvider(chain);
        const readBlock = await prepareReadBlock(chain, provider, input);
        const target = requireAddress(input.target, "target");
        const result = await readContractFunction(
          chain,
          provider,
          target,
          input.abi,
          input.function,
          input.args,
          readBlock.blockTag,
        );
        return jsonResult({
          ok: true,
          chain,
          blockNumber: readBlock.blockNumber,
          blockTag: readBlock.requestedBlockTag,
          target,
          function: input.function,
          args: input.args ?? [],
          result: normalizeValue(result),
        });
      } catch (err) {
        return toolErrorResult(err);
      }
    },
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
}
