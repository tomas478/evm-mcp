import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";

import {
  MAX_LOG_BLOCK_SPAN,
  assertBoundedLogQuery,
  authorizeMcpRequest,
  classifyEip7702Code,
  formatVaultAmounts,
  resolveEvmChain,
  settleMulticallReturn,
  withinFailoverBudget,
} from "../evm-tools.js";

describe("log query bounds", () => {
  it("rejects a query with no block range", () => {
    assert.throws(() => assertBoundedLogQuery({}), /fromBlock and toBlock/);
  });

  it("accepts a single block tag", () => {
    assert.doesNotThrow(() => assertBoundedLogQuery({ blockNumber: 100 }));
  });

  it("accepts a short numeric span and rejects a span past the cap", () => {
    assert.doesNotThrow(() => assertBoundedLogQuery({ fromBlock: 10, toBlock: 20 }));
    assert.throws(
      () => assertBoundedLogQuery({ fromBlock: 1, toBlock: 1 + MAX_LOG_BLOCK_SPAN + 1 }),
      /span/,
    );
  });

  it("rejects a reversed range", () => {
    assert.throws(() => assertBoundedLogQuery({ fromBlock: 50, toBlock: 10 }), /fromBlock/);
  });
});

describe("vault amount formatting", () => {
  it("formats totalAssets with asset decimals, not share decimals", () => {
    const formatted = formatVaultAmounts({
      totalAssets: 1_000_000n,
      assetDecimals: 6,
      totalSupply: 2_000_000_000_000_000_000n,
      shareDecimals: 18,
    });
    assert.equal(formatted.totalAssetsFormatted, "1.0");
    assert.equal(formatted.totalSupplyFormatted, "2.0");
  });

  it("leaves totalAssets unformatted when asset decimals are unknown", () => {
    const formatted = formatVaultAmounts({
      totalAssets: 1_000_000n,
      assetDecimals: null,
      totalSupply: 1n,
      shareDecimals: 18,
    });
    assert.equal(formatted.totalAssetsFormatted, null);
    assert.equal(formatted.totalSupplyFormatted, "0.000000000000000001");
  });
});

describe("multicall decode", () => {
  it("reports a decode failure as unsuccessful", () => {
    const row = settleMulticallReturn(true, "0x1234", () => {
      throw new Error("bad data");
    });
    assert.equal(row.success, false);
    assert.equal(row.result, null);
    assert.match(row.error ?? "", /decode failed/);
  });

  it("keeps a decoded return as success", () => {
    const row = settleMulticallReturn(true, "0x", () => 6);
    assert.equal(row.success, true);
    assert.equal(row.result, 6);
    assert.equal(row.error, null);
  });
});

describe("eip-7702 classification", () => {
  it("does not treat empty code as a wallet", () => {
    const empty = classifyEip7702Code("0x");
    assert.equal(empty.isWallet, false);
    assert.equal(empty.isEip7702, false);
  });

  it("treats a delegation designator as a wallet", () => {
    const delegated = classifyEip7702Code(
      "0xef0100aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
    );
    assert.equal(delegated.isEip7702, true);
    assert.equal(delegated.isWallet, true);
    assert.equal(delegated.eip7702Address, "0xaAaAaAaaAaAaAaaAaAAAAAAAAaaaAaAaAaaAaaAa");
  });
});

describe("failover budget", () => {
  it("stops trying URLs once the budget is spent", () => {
    assert.equal(withinFailoverBudget(1_000, 1_000, 20_000), true);
    assert.equal(withinFailoverBudget(1_000, 20_999, 20_000), true);
    assert.equal(withinFailoverBudget(1_000, 21_000, 20_000), false);
  });
});

describe("mcp auth", () => {
  it("allows requests when no token is configured", () => {
    assert.equal(authorizeMcpRequest(undefined, undefined), true);
    assert.equal(authorizeMcpRequest(undefined, "  "), true);
  });

  it("requires the configured bearer token", () => {
    assert.equal(authorizeMcpRequest("Bearer secret", "secret"), true);
    assert.equal(authorizeMcpRequest(undefined, "secret"), false);
    assert.equal(authorizeMcpRequest("Bearer other", "secret"), false);
  });
});

describe("chain aliases", () => {
  it("resolves snapshot names and the four aliases the snapshot does not have", () => {
    assert.equal(resolveEvmChain("ethereum").chainId, 1);
    assert.equal(resolveEvmChain("gnosis").chainId, 100);
    assert.equal(resolveEvmChain("ink").chainId, 57073);
    assert.equal(resolveEvmChain("hyperevm").chainId, 999);
    assert.equal(resolveEvmChain("57073").chainId, 57073);
    assert.equal(resolveEvmChain("bsc").chainId, 56);
    assert.equal(resolveEvmChain("uni").chainId, 130);
    assert.equal(resolveEvmChain("bera").chainId, 80094);
    assert.equal(resolveEvmChain("hyper").chainId, 999);
  });

  it("uses one Multicall3 address and does not keep a slug env map", () => {
    const src = readFileSync(new URL("../evm-tools.ts", import.meta.url), "utf8");
    assert.equal(src.includes("MULTICALL3_BY_CHAIN"), false);
    assert.equal(src.includes("CHAIN_ENV_MAP"), false);
    assert.equal(src.includes("chainSlugForId"), false);
    assert.match(
      src,
      /const MULTICALL3_ADDRESS = "0xcA11bde05977b3631167028862bE2a173976CA11"/,
    );
  });
});

describe("secrets and deploy paths", () => {
  it("does not keep hardcoded Alchemy URLs or the old key fallback", () => {
    const src = readFileSync(new URL("../evm-tools.ts", import.meta.url), "utf8");
    assert.equal(src.includes("DEFAULT_ALCHEMY_API_KEYS"), false);
    assert.equal(src.includes("alchemy.com"), false);
  });

  it("points the service unit at this tree and bounds the public proxy", () => {
    const unit = readFileSync(new URL("../deploy/evm-mcp-http.service", import.meta.url), "utf8");
    assert.match(unit, /WorkingDirectory=\/root\/work\/evm/);
    assert.match(unit, /ExecStart=.*\/root\/work\/evm\/evm-mcp-http\.ts/);
    const nginx = readFileSync(new URL("../deploy/nginx-evm-location.conf", import.meta.url), "utf8");
    assert.match(nginx, /proxy_read_timeout 120s;/);
    assert.match(nginx, /proxy_send_timeout 120s;/);
  });
});
