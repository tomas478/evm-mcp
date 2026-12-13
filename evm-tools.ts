import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import {
  Interface,
  JsonRpcProvider,
  formatUnits,
  getAddress,
  isAddress,
} from "ethers";
import { z } from "zod";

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

const MULTICALL3_BY_CHAIN: Record<string, string> = {
  bsc: "0xcA11bde05977b3631167028862bE2a173976CA11",
  ethereum: "0xcA11bde05977b3631167028862bE2a173976CA11",
  base: "0xcA11bde05977b3631167028862bE2a173976CA11",
  arbitrum: "0xcA11bde05977b3631167028862bE2a173976CA11",
  optimism: "0xcA11bde05977b3631167028862bE2a173976CA11",
  unichain: "0xcA11bde05977b3631167028862bE2a173976CA11",
  uni: "0xcA11bde05977b3631167028862bE2a173976CA11",
  gnosis: "0xcA11bde05977b3631167028862bE2a173976CA11",
  ink: "0xcA11bde05977b3631167028862bE2a173976CA11",
  polygon: "0xcA11bde05977b3631167028862bE2a173976CA11",
  bera: "0xcA11bde05977b3631167028862bE2a173976CA11",
  berachain: "0xcA11bde05977b3631167028862bE2a173976CA11",
  sei: "0xcA11bde05977b3631167028862bE2a173976CA11",
  avalanche: "0xcA11bde05977b3631167028862bE2a173976CA11",
  robinhood: "0xcA11bde05977b3631167028862bE2a173976CA11",
  hyperevm: "0xcA11bde05977b3631167028862bE2a173976CA11",
  hyperliquid: "0xcA11bde05977b3631167028862bE2a173976CA11",
  hyper: "0xcA11bde05977b3631167028862bE2a173976CA11",
  monad: "0xcA11bde05977b3631167028862bE2a173976CA11",
  arc: "0xcA11bde05977b3631167028862bE2a173976CA11",
};

const CHAIN_ENV_MAP: Record<string, string> = {
  bsc: "BSC_RPC_URL",
  ethereum: "ETHEREUM_RPC_URL",
  base: "BASE_RPC_URL",
  arbitrum: "ARBITRUM_RPC_URL",
  optimism: "OPTIMISM_RPC_URL",
  unichain: "UNICHAIN_RPC_URL",
  uni: "UNICHAIN_RPC_URL",
  gnosis: "GNOSIS_RPC_URL",
  ink: "INK_RPC_URL",
  polygon: "POLYGON_RPC_URL",
  bera: "BERA_RPC_URL",
  berachain: "BERA_RPC_URL",
  sei: "SEI_RPC_URL",
  avalanche: "AVALANCHE_RPC_URL",
  robinhood: "ROBINHOOD_RPC_URL",
  hyperevm: "HYPEREVM_RPC_URL",
  hyperliquid: "HYPEREVM_RPC_URL",
  hyper: "HYPEREVM_RPC_URL",
  monad: "MONAD_RPC_URL",
  arc: "ARC_RPC_URL",
};

const CHAIN_SLUGS =
  "bsc, ethereum, base, arbitrum, optimism, unichain, uni, gnosis, ink, polygon, bera, berachain, sei, avalanche, robinhood, hyperevm, hyperliquid, hyper, monad, arc";

/** Chains added to evm-mcp-http and contract-mcp-http, with the names clients send. */
export const ADDED_CHAIN_SUPPORT =
  "Supports 9 added chains: " +
  "Unichain (slug unichain or uni, chain id 130, Uniswap Ethereum L2); " +
  "Berachain (slug bera or berachain, chain id 80094); " +
  "Optimism (slug optimism, chain id 10, OP Mainnet); " +
  "Gnosis (slug gnosis, chain id 100, Gnosis Chain); " +
  "Ink (slug ink, chain id 57073, Kraken Ethereum L2; verified source is read from Blockscout); " +
  "HyperEVM (slug hyperevm, hyperliquid, or hyper, chain id 999); " +
  "Robinhood Chain (slug robinhood, chain id 4663); " +
  "Monad (slug monad, chain id 143); " +
  "Arc (slug arc, chain id 5042, Circle L1).";

const CHAIN_PARAM_DESCRIPTION = `Chain slug. ${ADDED_CHAIN_SUPPORT} Also supported: ${CHAIN_SLUGS}.`;

const BLOCKSCOUT_API_BY_CHAIN_ID: Record<number, string> = {
  57073: "https://explorer.inkonchain.com/api",
};

const CHAIN_ID_MAP: Record<string, number> = {
  bsc: 56,
  ethereum: 1,
  base: 8453,
  arbitrum: 42161,
  optimism: 10,
  unichain: 130,
  uni: 130,
  gnosis: 100,
  ink: 57073,
  polygon: 137,
  bera: 80094,
  berachain: 80094,
  sei: 1329,
  avalanche: 43114,
  robinhood: 4663,
  hyperevm: 999,
  hyperliquid: 999,
  hyper: 999,
  monad: 143,
  arc: 5042,
};

const DEFAULT_LATEST_BLOCK_MAX_DRIFT = 3;
const DEFAULT_MAX_FUTURE_BLOCK_TIME_SECONDS = 30;

const providerCache = new Map<string, JsonRpcProvider>();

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
  const id = CHAIN_ID_MAP[chain.toLowerCase()];
  if (!id) {
    throw new ToolError(`Unsupported chain for Etherscan: ${chain}`);
  }
  return id;
}

function chainSlugForId(chainId: number): string | undefined {
  return Object.entries(CHAIN_ID_MAP).find(([, id]) => id === chainId)?.[0];
}

async function proxyViaRpc(chainId: number, params: Record<string, string>): Promise<unknown> {
  const chain = chainSlugForId(chainId);
  if (!chain) {
    throw new ToolError(`No RPC configured for chain id ${chainId}`);
  }
  if (params.action !== "eth_getCode" || !params.address) {
    throw new ToolError(`Unsupported explorer proxy action: ${params.action ?? "(missing)"}`);
  }
  const provider = getProvider(chain);
  return provider.send("eth_getCode", [params.address, params.tag ?? "latest"]);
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

const DEFAULT_ALCHEMY_API_KEYS = [
  "J9dnCf8sthZ2BBInBgEY_",
  "XXAx_GF80Jlmr81xwsq3T",
];

const alchemyKeyIndexByEnv = new Map<string, number>();

function getAlchemyApiKeys(): string[] {
  const fromEnv = process.env.ALCHEMY_API_KEYS?.split(",")
    .map((k) => k.trim())
    .filter(Boolean);
  return fromEnv && fromEnv.length > 0 ? fromEnv : DEFAULT_ALCHEMY_API_KEYS;
}

function isAlchemyRpcUrl(url: string): boolean {
  return /\.alchemy\.com\b/i.test(url);
}

function applyAlchemyKeyToUrl(url: string, keyIndex: number): string {
  const keys = getAlchemyApiKeys();
  const key = keys[keyIndex % keys.length];
  return url.replace(/\/v2\/[^/?#]+$/, `/v2/${key}`);
}

function getRpcUrl(chain: string): string {
  const normalized = chain.toLowerCase();
  const envName = CHAIN_ENV_MAP[normalized];
  if (!envName) {
    throw new ToolError(`Unsupported chain: ${chain}`);
  }
  const url = process.env[envName];
  if (!url) {
    throw new ToolError(`Missing RPC env var ${envName} for chain ${chain}`);
  }
  if (isAlchemyRpcUrl(url)) {
    return applyAlchemyKeyToUrl(url, alchemyKeyIndexByEnv.get(envName) ?? 0);
  }
  return url;
}

function rotateAlchemyApiKey(chain: string): boolean {
  const normalized = chain.toLowerCase();
  const envName = CHAIN_ENV_MAP[normalized];
  if (!envName) return false;
  const url = process.env[envName];
  if (!url || !isAlchemyRpcUrl(url)) return false;
  const keys = getAlchemyApiKeys();
  if (keys.length <= 1) return false;
  const current = alchemyKeyIndexByEnv.get(envName) ?? 0;
  alchemyKeyIndexByEnv.set(envName, (current + 1) % keys.length);
  return true;
}

function clearProviderCacheForChain(chain: string): void {
  const normalized = chain.toLowerCase();
  const prefix = `${normalized}:`;
  for (const key of [...providerCache.keys()]) {
    if (key.startsWith(prefix)) {
      providerCache.delete(key);
    }
  }
}

function isRetryableRpcError(err: unknown): boolean {
  if (err && typeof err === "object") {
    const e = err as { code?: string | number };
    if (e.code === "CALL_EXCEPTION" || e.code === "INVALID_ARGUMENT" || e.code === "BAD_DATA") {
      return false;
    }
    if (
      e.code === 429 ||
      e.code === "SERVER_ERROR" ||
      e.code === "TIMEOUT" ||
      e.code === "NETWORK_ERROR"
    ) {
      return true;
    }
  }
  const msg = (err instanceof Error ? err.message : String(err)).toLowerCase();
  return /timeout|rate limit|too many requests|429|503|502|504|econnreset|etimedout|enotfound|socket hang up|overloaded|temporarily unavailable|capacity|missing response|bad gateway|service unavailable|block not found|header not found|unable to perform request/.test(
    msg,
  );
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

const ALCHEMY_RPC_MAX_ATTEMPTS = 3;
const RPC_RETRY_BASE_DELAY_MS = 250;

function isNonContractRpcError(err: unknown): boolean {
  if (err && typeof err === "object") {
    const e = err as { code?: string | number };
    if (e.code === "CALL_EXCEPTION" || e.code === "INVALID_ARGUMENT" || e.code === "BAD_DATA") {
      return false;
    }
  }
  return true;
}

function shouldRetryAlchemyRpc(err: unknown): boolean {
  return isNonContractRpcError(err);
}

async function withChainRpcRetry<T>(
  chain: string,
  fn: (provider: JsonRpcProvider) => Promise<T>,
): Promise<T> {
  const envName = CHAIN_ENV_MAP[chain.toLowerCase()];
  const baseUrl = envName ? process.env[envName] : undefined;
  const isAlchemy = baseUrl ? isAlchemyRpcUrl(baseUrl) : false;
  const keyCount = isAlchemy ? getAlchemyApiKeys().length : 1;
  const maxAttempts = isAlchemy ? keyCount * ALCHEMY_RPC_MAX_ATTEMPTS : 1;
  let lastError: unknown;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      return await fn(getProvider(chain));
    } catch (err) {
      lastError = err;
      const canRetry = attempt < maxAttempts && shouldRetryAlchemyRpc(err);
      if (!canRetry) {
        throw err;
      }
      if (isAlchemy && rotateAlchemyApiKey(chain)) {
        clearProviderCacheForChain(chain);
      }
      await sleep(RPC_RETRY_BASE_DELAY_MS * attempt);
    }
  }
  throw lastError;
}


function getProvider(chain: string): JsonRpcProvider {
  return new JsonRpcProvider(getProviderUrls(chain)[0]);
}


// function getProvider(chain: string): JsonRpcProvider {
//   const normalized = chain.toLowerCase();
//   const url = getRpcUrl(chain);
//   const chainId = CHAIN_ID_MAP[normalized];
//   const cacheKey = `${normalized}:${url}`;
//   const cachedProvider = providerCache.get(cacheKey);
//   if (cachedProvider) {
//     return cachedProvider;
//   }

//   const provider = new JsonRpcProvider(url, chainId, { staticNetwork: true });
//   providerCache.set(cacheKey, provider);
//   return provider;
// }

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
  const normalized = chain.toLowerCase();
  const expected = CHAIN_ID_MAP[normalized];
  if (expected === undefined) {
    throw new McpError(ErrorCode.InvalidParams, `Unsupported chain: ${chain}`);
  }
  return expected;
}

function latestBlockMaxDrift(): number {
  const raw = process.env.EVM_LATEST_BLOCK_MAX_DRIFT;
  if (raw === undefined || raw.trim() === "") return DEFAULT_LATEST_BLOCK_MAX_DRIFT;
  const parsed = Number(raw);
  if (!Number.isInteger(parsed) || parsed < 0) {
    throw new McpError(
      ErrorCode.InvalidParams,
      `EVM_LATEST_BLOCK_MAX_DRIFT must be a nonnegative integer, got: ${raw}`,
    );
  }
  return parsed;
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


function getProviderUrls(chain: string): string[] {
  const normalized = chain.toLowerCase();
  const envName = CHAIN_ENV_MAP[normalized];
  if (!envName) {
    throw new McpError(ErrorCode.InvalidParams, `Unsupported chain: ${chain}`);
  }
  const raw = process.env[envName];
  if (!raw) {
    throw new McpError(
      ErrorCode.InternalError,
      `Missing RPC env var ${envName} for chain ${chain}`,
    );
  }
  const urls = raw
    .split(",")
    .map((url) => url.trim())
    .filter(Boolean);
  if (urls.length === 0) {
    throw new McpError(
      ErrorCode.InternalError,
      `RPC env var ${envName} for chain ${chain} does not contain a usable URL`,
    );
  }
  return urls;
}

function getProviders(chain: string): JsonRpcProvider[] {
  return getProviderUrls(chain).map((url) => new JsonRpcProvider(url));
}

async function getQuorumLatestBlock(chain: string): Promise<ResolvedLatestBlock> {
  const providers = getProviders(chain);
  const settled = await Promise.allSettled(
    providers.map((provider) => getValidatedLatestBlockFromProvider(provider, chain)),
  );

  const successes = settled
    .filter((r): r is PromiseFulfilledResult<ResolvedLatestBlock> => r.status === "fulfilled")
    .map((r) => r.value)
    .sort((a, b) => a.blockNumber - b.blockNumber);

  if (successes.length === 0) {
    const errors = settled
      .filter((r): r is PromiseRejectedResult => r.status === "rejected")
      .map((r) => r.reason?.message ?? String(r.reason));
    throw new McpError(
      ErrorCode.InternalError,
      `Unable to resolve latest block from any ${chain} RPC: ${errors.join(" | ")}`,
    );
  }

  const median = successes[Math.floor(successes.length / 2)];
  const maxDrift = Math.max(...successes.map((s) => Math.abs(s.blockNumber - median.blockNumber)));
  const allowedDrift = latestBlockMaxDrift();
  if (maxDrift > allowedDrift) {
    throw new McpError(
      ErrorCode.InternalError,
      `RPC latest-block disagreement for ${chain} exceeds ${allowedDrift}: ${successes
        .map((s) => `${s.blockNumber}${s.blockHash ? `:${s.blockHash}` : ""}`)
        .join(", ")}`,
    );
  }

  return median;
}

/**
 * Resolve the latest validated block for a supported EVM chain.
 *
 * All configured RPC URLs for the chain are queried, their chain IDs and
 * returned block data are validated, and the median head is returned when
 * providers agree within EVM_LATEST_BLOCK_MAX_DRIFT.
 */
export async function getLatestBlock(chain: string): Promise<ResolvedLatestBlock> {
  const normalized = chain.trim().toLowerCase();
  if (!normalized) {
    throw new McpError(ErrorCode.InvalidParams, "chain is required");
  }
  return getQuorumLatestBlock(normalized);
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

  await assertProviderChain(provider, chain);

  const block = await withChainRpcRetry(chain, (provider) => provider.getBlock(requested));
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
        const multicallAddress = MULTICALL3_BY_CHAIN[chain];
        if (!multicallAddress) {
          throw new ToolError(`No Multicall3 configured for chain: ${chain}`);
        }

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
            if (!r.success) {
              return {
                index: i,
                label: spec.label,
                target: spec.target,
                function: spec.function,
                success: false,
                result: null,
                error: "call failed",
              };
            }
            try {
              const decoded = iface.decodeFunctionResult(spec.function, r.returnData);
              const result =
                decoded.length === 1
                  ? normalizeValue(decoded[0])
                  : Array.from(decoded).map(normalizeValue);
              return {
                index: i,
                label: spec.label,
                target: spec.target,
                function: spec.function,
                success: true,
                result,
                error: null,
              };
            } catch (err: unknown) {
              const message = err instanceof Error ? err.message : String(err);
              return {
                index: i,
                label: spec.label,
                target: spec.target,
                function: spec.function,
                success: true,
                result: null,
                error: `decode failed: ${message}`,
                rawReturnData: r.returnData,
              };
            }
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
      description: "Read logs with address/topics filters on an EVM chain.",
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
          totalAssetsRaw: totalAssets?.toString?.() ?? null,
          totalAssetsFormatted:
            totalAssets !== null ? safeFormatUnits(totalAssets as string | bigint, decimalsNum) : null,
          totalSupplyRaw: totalSupply?.toString?.() ?? null,
          totalSupplyFormatted:
            totalSupply !== null ? safeFormatUnits(totalSupply as string | bigint, decimalsNum) : null,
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
        const code = result.toLowerCase();
        const empty = code === "0x" || /^0x0+$/.test(code);
        const eip7702Address = parseEip7702Delegation(code);
        const isEip7702 = eip7702Address !== null;
        const isWallet = empty || isEip7702;
        return jsonResult({
          ok: true,
          chain,
          address,
          blockNumber: input.blockNumber ?? null,
          isWallet,
          isEip7702,
          eip7702Address,
        });
      } catch (err) {
        return toolErrorResult(err);
      }
    },
  );
}
