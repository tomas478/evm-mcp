import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

type ChainlistRpc = {
  url?: string;
  tracking?: string;
};

type ChainlistEntry = {
  name?: string;
  chainId?: number;
  chainSlug?: string;
  shortName?: string;
  isTestnet?: boolean;
  status?: string;
  nativeCurrency?: { decimals?: number };
  rpc?: ChainlistRpc[];
};

type ChainIndex = {
  byId: Map<number, ChainlistEntry>;
  byAlias: Map<string, number>;
};

const TRACK_RANK: Record<string, number> = {
  none: 0,
  limited: 1,
  unspecified: 2,
  yes: 3,
};

let cached: ChainIndex | null = null;

function chainlistPath(): string {
  return (
    process.env.CHAINLIST_RPCS_PATH?.trim() ||
    join(dirname(fileURLToPath(import.meta.url)), "data", "rpcs.json")
  );
}

function preferChain(entries: ChainlistEntry[]): ChainlistEntry | undefined {
  const unique = new Map<number, ChainlistEntry>();
  for (const entry of entries) {
    if (typeof entry.chainId === "number") unique.set(entry.chainId, entry);
  }
  const list = [...unique.values()];
  const mains = list.filter((entry) => entry.isTestnet !== true);
  if (mains.length === 1) return mains[0];
  if (list.length === 1) return list[0];
  return undefined;
}

function addAlias(
  groups: Map<string, ChainlistEntry[]>,
  alias: string | undefined,
  entry: ChainlistEntry,
) {
  const key = alias?.trim().toLowerCase();
  if (!key) return;
  const list = groups.get(key);
  if (list) list.push(entry);
  else groups.set(key, [entry]);
}

export function indexChains(entries: ChainlistEntry[]): ChainIndex {
  const byId = new Map<number, ChainlistEntry>();
  const groups = new Map<string, ChainlistEntry[]>();
  for (const entry of entries) {
    if (typeof entry.chainId !== "number" || !Number.isSafeInteger(entry.chainId)) continue;
    if (entry.isTestnet === true || entry.status === "incubating") continue;
    byId.set(entry.chainId, entry);
    addAlias(groups, entry.chainSlug, entry);
    addAlias(groups, entry.shortName, entry);
    addAlias(groups, entry.name, entry);
  }
  const byAlias = new Map<string, number>();
  for (const [alias, entries] of groups) {
    const chosen = preferChain(entries);
    if (chosen && typeof chosen.chainId === "number") byAlias.set(alias, chosen.chainId);
  }
  return { byId, byAlias };
}

function loadChainIndex(): ChainIndex {
  if (cached) return cached;
  const data = JSON.parse(readFileSync(chainlistPath(), "utf8")) as ChainlistEntry[];
  cached = indexChains(data);
  return cached;
}

export function nativeCurrencyDecimals(chainId: number): number {
  try {
    const decimals = loadChainIndex().byId.get(chainId)?.nativeCurrency?.decimals;
    if (typeof decimals === "number" && Number.isInteger(decimals) && decimals >= 0 && decimals <= 36) {
      return decimals;
    }
  } catch {
    return 18;
  }
  return 18;
}

/** Chain id for a chainlist slug, short name, or chain name. Ambiguous aliases return undefined. */
export function lookupChainId(alias: string): number | undefined {
  try {
    return loadChainIndex().byAlias.get(alias.trim().toLowerCase());
  } catch {
    return undefined;
  }
}

export function chainlistHasChain(chainId: number): boolean {
  try {
    return loadChainIndex().byId.has(chainId);
  } catch {
    return false;
  }
}

function usableHttpsRpc(url: string): boolean {
  if (url.includes("${") || url.includes("{")) return false;
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return false;
  }
  if (parsed.protocol !== "https:") return false;
  if (parsed.username || parsed.password) return false;
  const host = parsed.hostname.toLowerCase();
  if (
    host === "localhost" ||
    host === "127.0.0.1" ||
    host === "0.0.0.0" ||
    host === "[::1]" ||
    host.endsWith(".local")
  ) {
    return false;
  }
  return true;
}

/** Public https RPCs from the chainlist snapshot, best-ranked first. No cap unless limit is set. */
export function chainlistRpcUrls(chainId: number, limit?: number): string[] {
  let entry: ChainlistEntry | undefined;
  try {
    entry = loadChainIndex().byId.get(chainId);
  } catch {
    return [];
  }
  if (!entry?.rpc) return [];
  const ranked = entry.rpc
    .map((rpc) => ({
      url: rpc.url?.trim() ?? "",
      rank: TRACK_RANK[rpc.tracking ?? "unspecified"] ?? TRACK_RANK.unspecified,
    }))
    .filter((rpc) => usableHttpsRpc(rpc.url))
    .sort((a, b) => a.rank - b.rank);

  const urls: string[] = [];
  const seen = new Set<string>();
  for (const rpc of ranked) {
    if (seen.has(rpc.url)) continue;
    seen.add(rpc.url);
    urls.push(rpc.url);
    if (limit !== undefined && urls.length >= limit) break;
  }
  return urls;
}
