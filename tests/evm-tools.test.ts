import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import { AbiCoder, Interface, SigningKey, computeAddress, getAddress, getCreate2Address, hashAuthorization, id, keccak256, solidityPacked, toUtf8Bytes } from "ethers";

import { indexChains, nativeCurrencyDecimals } from "../chainlist.js";

import {
  MAX_LOG_BLOCK_SPAN,
  assertBoundedLogQuery,
  authorizeMcpRequest,
  classifyEip7702Code,
  analyzeSignatureBinding,
  analyzeAssetShareQuotes,
  annotateBalanceDeltas,
  collectActions,
  allowanceExposure,
  collectApprovals,
  collectApprovers,
  classifyArchiveRead,
  checkRewardFunding,
  rewardInvariantReport,
  snapshotState,
  averageTick,
  classifyDependencies,
  formatChainlinkRound,
  classifyTokenLogs,
  listTokenTransfers,
  tokenFlows,
  roundTripPayouts,
  collectTraceBalanceChanges,
  delegatedExecution,
  auditNumericCasts,
  bundleProfitability,
  coverageReport,
  deployedContract,
  matchesPoolDependency,
  participantBalances,
  poolConsumerCandidates,
  debtOmittedFromValuation,
  classifyCodeTargets,
  classifyDelegateTargets,
  decodeKnownArgs,
  economicInvariants,
  delegatecallEdges,
  decodeTransactionFlow,
  collectCreate2,
  collectCreates,
  compareSettlement,
  filterInvolvedTransfers,
  formatCallTrace,
  formatNativeBalance,
  formatVaultAmounts,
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
  delegationChangeSearch,
  formatStorageLayout,
  formatSimulation,
  formatStateDiff,
  formatVerifiedSource,
  sourceImports,
  mmrVerifyProof,
  decodeV4Slot0,
  v4PoolId,
  v4WithinTickPayout,
  freshIdentityResult,
  historicalProbeBlock,
  isUnsupportedRpcMethod,
  poolIdentity,
  poolTokenState,
  recognizeShareCalls,
  reconcileAssetFlows,
  replayPosition,
  resolveEvmChain,
  sequenceBalanceDeltas,
  summarizeFundDefund,
  simulationInvariants,
  solvencyJudgment,
  summarizeSelectors,
  traceValueMovements,
  valueCallGraph,
  txAssetFlows,
  phasedAssetSequence,
  sqrtRatioAtTick,
  amountsForLiquidity,
  v3PoolPrice,
  sharedOracleCode,
  diamondFacetIndex,
  lendingMarketStorageSlot,
  orderItemBaseSlot,
  decodeNodeMeta,
  checkOrderBookInvariants,
  entitlementConservation,
  allowanceChanges,
  runForkAssertions,
  narrowArchiveBracket,
  tokenAccounting,
  storageSupplyConservation,
  pageTransactionLogs,
  actionOrder,
  assetDeltas,
  accountingStores,
  decodeTraceCalls,
  tokenBalanceDeltas,
  resolveProxyCandidates,
  creationForAddress,
  traceActivity,
  traceExecution,
  valueFlowGraph,
  vaultPositionDelta,
  verifiedSourceResult,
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

  it("drops incubating and testnet entries from the chain index", () => {
    const index = indexChains([
      { chainId: 1, name: "Live", status: "active" },
      { chainId: 2, name: "Early", status: "incubating" },
      { chainId: 3, name: "Test", isTestnet: true },
    ]);
    assert.equal(index.byId.has(1), true);
    assert.equal(index.byId.has(2), false);
    assert.equal(index.byId.has(3), false);
    assert.equal(index.byAlias.get("early"), undefined);
  });

  it("uses the snapshot native decimals and falls back to 18", () => {
    assert.equal(nativeCurrencyDecimals(1), 18);
    assert.equal(nativeCurrencyDecimals(989), 6);
    assert.equal(nativeCurrencyDecimals(999999), 18);
    assert.equal(formatNativeBalance(1_000_000n, 6), "1.0");
    assert.equal(formatNativeBalance(10n ** 18n, 18), "1.0");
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

describe("transaction and block formatting", () => {
  it("keeps the transaction fields an audit needs", () => {
    const tx = formatRpcTransaction({
      hash: "0x" + "ab".repeat(32),
      from: "0x1111111111111111111111111111111111111111",
      to: "0x2222222222222222222222222222222222222222",
      input: "0x1234",
      value: "0x2a",
      transactionIndex: "0x3",
      blockHash: "0x" + "cd".repeat(32),
      blockNumber: "0x10",
    });
    assert.equal(tx.from, "0x1111111111111111111111111111111111111111");
    assert.equal(tx.to, "0x2222222222222222222222222222222222222222");
    assert.equal(tx.input, "0x1234");
    assert.equal(tx.value, "42");
    assert.equal(tx.transactionIndex, 3);
    assert.equal(tx.blockNumber, 16);
    assert.equal(tx.mined, true);
    assert.equal(tx.contractCreation, false);
    assert.equal(tx.initCode, null);
    assert.equal(tx.authorizationList, null);
  });

  it("recovers an EIP-7702 authority and finds the delegation change block", () => {
    const key = new SigningKey(`0x${"11".repeat(32)}`);
    const delegate = getAddress(`0x${"22".repeat(20)}`);
    const authorization = { address: delegate, chainId: 1, nonce: 7 };
    const signature = key.sign(hashAuthorization(authorization));
    const tx = formatRpcTransaction({
      type: "0x4",
      authorizationList: [{
        address: delegate,
        chainId: "0x1",
        nonce: "0x7",
        yParity: signature.yParity === 0 ? "0x0" : "0x1",
        r: signature.r,
        s: signature.s,
      }],
    });
    assert.equal(tx.type, 4);
    assert.equal(tx.authorizationList?.[0].authority, computeAddress(key));
    assert.equal(tx.authorizationList?.[0].delegate, delegate);
    assert.equal(tx.authorizationList?.[0].chainId, "1");
    assert.equal(tx.authorizationList?.[0].nonce, "7");
    assert.equal(tx.authorizationList?.[0].error, null);
    assert.equal(delegationChangeSearch(100, []).nextBlock, 99);
    assert.equal(delegationChangeSearch(100, [{ block: 99, matches: false }]).changedAtBlock, 100);
    const walked = delegationChangeSearch(100, [{ block: 99, matches: true }, { block: 98, matches: true }]);
    assert.equal(walked.nextBlock, 96);
    const bracket = delegationChangeSearch(100, [{ block: 90, matches: false }, { block: 50, matches: true }]);
    assert.equal(bracket.lowerBlock, 90);
    assert.equal(bracket.upperBlock, 100);
    assert.equal(bracket.nextBlock, 95);
  });

  it("keeps contract-creation bytecode when the node names it data", () => {
    const tx = formatRpcTransaction({
      from: "0x1111111111111111111111111111111111111111",
      to: null,
      data: "0x60006000",
    });
    assert.equal(tx.contractCreation, true);
    assert.equal(tx.input, "0x60006000");
    assert.equal(tx.initCode, "0x60006000");
  });

  it("marks a receipt success and a created contract", () => {
    const receipt = formatRpcReceipt({
      status: "0x1",
      gasUsed: "0x5208",
      blockNumber: "0x10",
      from: "0x1111111111111111111111111111111111111111",
      contractAddress: "0x3333333333333333333333333333333333333333",
      logs: [{ address: "0x3333333333333333333333333333333333333333", topics: ["0xaa"], data: "0x", logIndex: "0x0" }],
    });
    assert.equal(receipt.success, true);
    assert.equal(receipt.gasUsed, "21000");
    assert.equal(receipt.blockNumber, 16);
    assert.equal(receipt.from, "0x1111111111111111111111111111111111111111");
    assert.equal(receipt.contractAddress, "0x3333333333333333333333333333333333333333");
    assert.equal(receipt.logs.length, 1);
    assert.equal(formatRpcReceipt({ status: "0x1", gasUsed: "0x1", effectiveGasPrice: "0xa", logs: [] }).effectiveGasPrice, "10");
  });

  it("keeps every log from one receipt past the general log cap", () => {
    const logs = Array.from({ length: 201 }, (_, index) => ({
      address: "0x3333333333333333333333333333333333333333",
      topics: ["0xaa"],
      data: "0x",
      logIndex: `0x${index.toString(16)}`,
    }));
    const receipt = formatRpcReceipt({ status: "0x1", logs });
    assert.equal(receipt.logs.length, 201);
    assert.equal(receipt.logsTruncated, false);
  });

  it("returns block hash, number, and timestamp", () => {
    const block = formatRpcBlock({
      number: "0x20",
      hash: "0x" + "11".repeat(32),
      parentHash: "0x" + "22".repeat(32),
      stateRoot: "0x" + "33".repeat(32),
      miner: "0x000000000000000000000000000000000000000b",
      timestamp: "0x64",
      transactions: ["0x" + "aa".repeat(32), "0x" + "bb".repeat(32)],
    });
    assert.equal(block.blockNumber, 32);
    assert.equal(block.blockHash, "0x" + "11".repeat(32));
    assert.equal(block.stateRoot, "0x" + "33".repeat(32));
    assert.equal(block.beneficiary, "0x000000000000000000000000000000000000000b");
    assert.deepEqual(block.transactionHashes, ["0x" + "aa".repeat(32), "0x" + "bb".repeat(32)]);
    assert.equal(block.timestamp, 100);
  });

  it("sizes runtime code at the requested block", () => {
    const code = formatRpcCode("0x1234", "0x10");
    assert.equal(code.bytecode, "0x1234");
    assert.equal(code.sizeBytes, 2);
    assert.equal(code.codeHash, keccak256("0x1234"));
    assert.equal(code.empty, false);
    const empty = formatRpcCode("0x", 1);
    assert.equal(empty.empty, true);
    assert.equal(empty.codeHash, keccak256("0x"));
  });
});

describe("trace, state diff, and simulation formatting", () => {
  it("keeps a nested call tree with frame logs", () => {
    const formatted = formatCallTrace({
      type: "CALL",
      from: "0x1111111111111111111111111111111111111111",
      to: "0x2222222222222222222222222222222222222222",
      input: "0x01",
      output: "0x02",
      calls: [{
        type: "DELEGATECALL",
        from: "0x2222222222222222222222222222222222222222",
        to: "0x3333333333333333333333333333333333333333",
        input: "0x03",
        error: "execution reverted",
        logs: [{ address: "0x3333333333333333333333333333333333333333", topics: ["0xaa"], data: "0x" }],
      }],
    });
    assert.equal(formatted.root.type, "CALL");
    assert.equal(formatted.root.calls[0].type, "DELEGATECALL");
    assert.equal(formatted.root.calls[0].error, "execution reverted");
    assert.equal(formatted.root.calls[0].logs[0].topics[0], "0xaa");
  });

  it("rebuilds a cast-run arena into a call tree", () => {
    const formatted = formatCallTrace({
      arena: [
        { children: [1], trace: { kind: "CALL", caller: "0x1111111111111111111111111111111111111111", address: "0x2222222222222222222222222222222222222222", data: "0x01", output: "0x", value: "0x0", success: true, gas_used: 21 } },
        { children: [], trace: { kind: "DELEGATECALL", caller: "0x2222222222222222222222222222222222222222", address: "0x3333333333333333333333333333333333333333", data: "0x03", output: "0x04", value: "0x0", success: false, status: "Revert", gas_used: 5 } },
      ],
    });
    assert.equal(formatted.root.calls[0].type, "DELEGATECALL");
    assert.equal(formatted.root.calls[0].error, "Revert");
    assert.equal(formatted.root.calls[0].output, "0x04");
  });

  it("pairs prestate balances and storage slots", () => {
    const diff = formatStateDiff({
      pre: {
        "0x1111111111111111111111111111111111111111": { balance: "0x100", storage: { "0x01": "0x02" } },
      },
      post: {
        "0x1111111111111111111111111111111111111111": { balance: "0x50", storage: { "0x01": "0x03" } },
      },
    });
    assert.equal(diff.changes[0].balance.before, "256");
    assert.equal(diff.changes[0].balance.after, "80");
    assert.equal(diff.changes[0].storage[0].before, "0x02");
    assert.equal(diff.changes[0].storage[0].after, "0x03");
  });

  it("reads a parity state diff", () => {
    const diff = formatStateDiff({
      "0x1111111111111111111111111111111111111111": {
        balance: { "*": { from: "0x100", to: "0x50" } },
        storage: { "0x01": { "+": "0x03" } },
      },
    });
    assert.equal(diff.changes[0].balance.before, "256");
    assert.equal(diff.changes[0].balance.after, "80");
    assert.equal(diff.changes[0].storage[0].before, null);
    assert.equal(diff.changes[0].storage[0].after, "0x03");
  });

  it("formats an eth_simulateV1 sequence", () => {
    const sim = formatSimulation([{
      number: "0x10",
      calls: [{ status: "0x1", gasUsed: "0x10", returnData: "0x01", logs: [] }, { status: "0x0", gasUsed: "0x2", returnData: "0x", logs: [] }],
    }]);
    assert.equal(sim.localFork, false);
    assert.equal(sim.blockNumber, 16);
    assert.equal(sim.calls[0].success, true);
    assert.equal(sim.calls[1].success, false);
    assert.equal(sim.calls[0].gasUsed, "16");
  });

  it("recognizes RPCs that do not expose tracing", () => {
    assert.equal(isUnsupportedRpcMethod(new Error("the method debug_traceTransaction does not exist/is not available")), true);
    assert.equal(isUnsupportedRpcMethod(new Error("Archive requests require a personal token")), true);
    assert.equal(isUnsupportedRpcMethod(new Error("missing trie node")), false);
  });

  it("probes a block far enough back to miss a full node's state window", () => {
    assert.equal(historicalProbeBlock(5_000_000), 4_000_000);
    assert.equal(historicalProbeBlock(100), 1);
  });
});

describe("verified source formatting", () => {
  it("parses multi-file etherscan source and sourcify provenance", () => {
    const standard = {
      language: "Solidity",
      sources: { "A.sol": { content: "contract A {}" } },
      settings: { optimizer: { enabled: true, runs: 200 }, evmVersion: "paris" },
    };
    const formatted = formatVerifiedSource(
      {
        SourceCode: `{${JSON.stringify(standard)}}`,
        ContractName: "A",
        CompilerVersion: "v0.8.24+commit.e11b9ed9",
        OptimizationUsed: "1",
        Runs: "200",
        EVMVersion: "paris",
        ConstructorArguments: "0x",
        Proxy: "0",
        Implementation: "",
        SwarmSource: "ipfs://meta",
      },
      {
        match: "match",
        creationMatch: "exact_match",
        runtimeMatch: "match",
        compilation: { compilerVersion: "0.8.24+commit.e11b9ed9", name: "A" },
      },
    );
    assert.equal(formatted.verified, true);
    assert.equal(formatted.contractName, "A");
    assert.equal(formatted.optimizer, true);
    assert.equal(formatted.optimizerRuns, 200);
    assert.equal(formatted.files[0].path, "A.sol");
    assert.equal(formatted.files[0].content, "contract A {}");
    assert.equal(formatted.provenance.sourcify.match, "match");
    assert.equal(formatted.deployment.runtimeMatch, "match");
    assert.equal(formatted.deployment.corresponds, false);
    assert.equal(formatted.metadata.swarmSource, "ipfs://meta");
    assert.equal(formatted.sourceKind, "verified-solidity");
    assert.equal(formatted.pseudocode, null);
  });

  it("keeps a similar match distinct from compiler-verified source", () => {
    const similar = formatVerifiedSource(
      { SourceCode: "", SimilarMatch: "0x1111111111111111111111111111111111111111" },
      null,
    );
    assert.equal(similar.sourceKind, "similar-match");
    assert.equal(similar.pseudocode, null);
    const missing = formatVerifiedSource(null, null);
    assert.equal(missing.sourceKind, "unverified");
    assert.equal(missing.decompiled, false);
  });

  it("returns unverified when Etherscan rejects the chain and Sourcify has no match", () => {
    const result = verifiedSourceResult(4689, null, null, "unsupported chainid");
    assert.equal(result.chainId, 4689);
    assert.equal(result.sourceKind, "unverified");
    assert.equal(result.etherscanError, "unsupported chainid");
    assert.equal(result.pseudocode, null);
  });
});

function frame(partial: {
  type?: string;
  from?: string | null;
  to?: string | null;
  input?: string;
  error?: string | null;
  salt?: string | null;
  value?: string | null;
  calls?: ReturnType<typeof frame>[];
}) {
  return {
    type: partial.type ?? "CALL",
    from: partial.from ?? null,
    to: partial.to ?? null,
    value: partial.value ?? null,
    input: partial.input ?? "0x",
    output: null,
    error: partial.error ?? null,
    gasUsed: null,
    salt: partial.salt ?? null,
    logs: [],
    calls: partial.calls ?? [],
  };
}

describe("audit trace analysis", () => {
  it("flags deposit and claim when both execute in one trace", () => {
    const root = frame({
      input: "0xaaaaaaaa",
      calls: [
        frame({ input: "0x1111111100" }),
        frame({ input: "0x2222222200", calls: [frame({ input: "0x11111111ff", error: "reverted" })] }),
      ],
    });
    const found = collectActions(root, [
      { name: "deposit", selector: "0x11111111" },
      { name: "claim", selector: "0x22222222" },
    ]);
    assert.equal(found.combined, true);
    assert.equal(found.actions[0].executed, 1);
    assert.equal(found.actions[0].count, 2);
    assert.equal(found.actions[1].frames[0].depth, 1);
  });

  it("does not treat a reverted claim as executed", () => {
    const root = frame({
      calls: [frame({ input: "0x1111111100" }), frame({ input: "0x2222222200", error: "reverted" })],
    });
    const found = collectActions(root, [
      { name: "deposit", selector: "0x11111111" },
      { name: "claim", selector: "0x22222222" },
    ]);
    assert.equal(found.combined, false);
    assert.equal(found.actions[1].executed, 0);
  });

  it("checks a CREATE2 address against the salt and init code", () => {
    const from = "0x0000000000000000000000000000000000000001";
    const salt = "0x" + "00".repeat(31) + "02";
    const initCode = "0x6000";
    const address = getCreate2Address(from, salt, keccak256(initCode));
    const root = frame({
      type: "CREATE2",
      from,
      to: address,
      input: initCode,
      salt,
    });
    const found = collectCreates(root);
    assert.equal(found.creates.length, 1);
    assert.equal(found.creates[0].type, "CREATE2");
    assert.equal(found.creates[0].addressMatches, true);
    assert.equal(found.creates[0].initCodeHash, keccak256(initCode));
    const detailed = collectCreate2(frame({
      type: "CREATE2",
      from,
      to: address,
      input: initCode,
      salt,
      calls: [frame({ type: "CALL", to: "0x0000000000000000000000000000000000000009", input: id("transferFrom(address,address,uint256)").slice(0, 10) })],
    }));
    assert.equal(detailed.creates[0].deployer, from);
    assert.equal(detailed.creates[0].initCode, initCode);
    assert.equal(detailed.creates[0].constructorCalls[0].selector, id("transferFrom(address,address,uint256)").slice(0, 10));
  });

  it("separates gas from the sender's native loss and sums token transfers", () => {
    const sender = "0x0000000000000000000000000000000000000001";
    const reserve = "0x0000000000000000000000000000000000000002";
    const token = "0x0000000000000000000000000000000000000003";
    const topic = (address: string) => "0x" + address.slice(2).padStart(64, "0");
    const flows = reconcileAssetFlows({
      from: sender,
      gasUsed: "10",
      effectiveGasPrice: "5",
      attackers: [sender],
      reserves: [reserve],
      changes: [{
        address: sender,
        balance: { before: "1000", after: "900" },
      }, {
        address: reserve,
        balance: { before: "500", after: "450" },
      }],
      logs: [{
        address: token,
        topics: [
          "0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef",
          topic(reserve),
          topic(sender),
        ],
        data: "0x64",
      }],
    });
    assert.equal(flows.gasPaid, "50");
    assert.equal(flows.native.find((row) => row.address === sender)?.delta, "-100");
    assert.equal(flows.native.find((row) => row.address === sender)?.deltaExcludingGas, "-50");
    assert.equal(flows.attacker.nativeNet, "-50");
    assert.equal(flows.attacker.tokens[0].net, "100");
    assert.equal(flows.reserves.tokens[0].net, "-100");
    assert.equal(flows.reserves.nativeNet, "-50");
  });

  it("assigns token deltas to the step that caused them", () => {
    const deltas = sequenceBalanceDeltas([["10", "5"], ["15", "5"], ["15", "9"]], 2);
    assert.deepEqual(deltas[0].deltas, ["5", "0"]);
    assert.deepEqual(deltas[1].deltas, ["0", "4"]);
  });

  it("compares a view amount with the simulated balance change", () => {
    const amount = "0x" + (1n).toString(16).padStart(64, "0");
    const same = compareSettlement(amount, "0x", "1");
    assert.equal(same.consistent, true);
    assert.equal(same.comparison, "balanceDelta");
    const different = compareSettlement(amount, "0x", "2");
    assert.equal(different.consistent, false);
    const raw = compareSettlement(amount, amount, null);
    assert.equal(raw.consistent, true);
    assert.equal(raw.comparison, "returnData");
  });

  it("marks a fresh identity as repeatable only when both calls succeed", () => {
    assert.equal(freshIdentityResult(true, true).repeatableWithFreshIdentity, true);
    assert.equal(freshIdentityResult(true, false).repeatableWithFreshIdentity, false);
  });

  it("names deposit, mint, burn, and transfer frames", () => {
    const root = frame({
      input: id("deposit(uint256,address)").slice(0, 10) + "00",
      calls: [
        frame({ input: id("transfer(address,uint256)").slice(0, 10) }),
        frame({ input: id("burn(uint256)").slice(0, 10), error: "reverted" }),
      ],
    });
    const named = recognizeShareCalls(root);
    assert.deepEqual(named.map((call) => call.name), ["deposit(uint256,address)", "transfer(address,uint256)", "burn(uint256)"]);
    assert.equal(named[2].executed, 0);
  });

  it("flags a share conversion that returns more assets than were supplied", () => {
    const broken = analyzeAssetShareQuotes({
      assets: 100n,
      shares: 100n,
      totalAssets: 1000n,
      totalSupply: 1000n,
      convertToShares: 100n,
      convertToAssets: 100n,
      assetsFromConvertedShares: 101n,
      sharesFromConvertedAssets: 100n,
      previewDeposit: 100n,
      assetsFromDepositPreview: 100n,
      previewRedeem: 100n,
      previewMint: 100n,
      previewWithdraw: 100n,
      sharesForOneAssetUnit: 1n,
    });
    assert.equal(broken.profitable, true);
    assert.equal(broken.findings[0].check, "assetsRoundTrip");
    assert.equal(broken.findings[0].surplus, "1");
  });

  it("flags a redeem that pays more than convertToAssets and a mint that costs less", () => {
    const broken = analyzeAssetShareQuotes({
      assets: 50n,
      shares: 40n,
      totalAssets: 500n,
      totalSupply: 400n,
      convertToShares: 50n,
      convertToAssets: 40n,
      assetsFromConvertedShares: 50n,
      sharesFromConvertedAssets: 40n,
      previewDeposit: null,
      assetsFromDepositPreview: null,
      previewRedeem: 45n,
      previewMint: 30n,
      previewWithdraw: 40n,
      sharesForOneAssetUnit: 0n,
    });
    assert.deepEqual(broken.findings.map((finding) => finding.check), ["redeemAboveConvert", "mintCostsLessThanAssets", "withdrawBurnsFewerShares"]);
    assert.equal(broken.inflation.oneUnitBuysZeroShares, true);
  });

  it("reports a donated empty vault without calling the rounding a profit", () => {
    const empty = analyzeAssetShareQuotes({
      assets: 10n,
      shares: 10n,
      totalAssets: 5n,
      totalSupply: 0n,
      convertToShares: null,
      convertToAssets: null,
      assetsFromConvertedShares: null,
      sharesFromConvertedAssets: null,
      previewDeposit: null,
      assetsFromDepositPreview: null,
      previewRedeem: null,
      previewMint: null,
      previewWithdraw: null,
      sharesForOneAssetUnit: null,
    });
    assert.equal(empty.profitable, false);
    assert.equal(empty.inflation.donatedAssets, true);
    assert.equal(empty.inflation.emptySupply, true);
  });

  it("sums trace value transfers and ignores reverted or delegated value", () => {
    const sender = "0x0000000000000000000000000000000000000001";
    const vault = "0x0000000000000000000000000000000000000002";
    const token = "0x0000000000000000000000000000000000000003";
    const topic = (address: string) => "0x" + address.slice(2).padStart(64, "0");
    const root = frame({
      from: sender,
      to: vault,
      value: "10",
      calls: [
        frame({ from: vault, to: sender, value: "4" }),
        frame({ from: vault, to: sender, value: "7", error: "reverted" }),
        frame({
          from: vault,
          to: sender,
          value: "3",
          error: "reverted",
          calls: [frame({ from: sender, to: vault, value: "3" })],
        }),
        frame({ type: "DELEGATECALL", from: vault, to: token, value: "9" }),
      ],
    });
    const changes = collectTraceBalanceChanges(root, [{
      address: token,
      topics: [
        "0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef",
        topic(vault),
        topic(sender),
      ],
      data: "0x64",
    }]);
    assert.equal(changes.nativeTransfers.length, 2);
    assert.equal(changes.nativeNets.find((row) => row.address === sender)?.net, "-6");
    assert.equal(changes.nativeNets.find((row) => row.address === vault)?.net, "6");
    assert.equal(changes.erc20[0].amount, "100");
    assert.equal(changes.erc20[0].from, vault);
  });

  it("reads Approval logs and balance deltas without guessing storage slots", () => {
    const owner = "0x0000000000000000000000000000000000000001";
    const spender = "0x0000000000000000000000000000000000000002";
    const token = "0x0000000000000000000000000000000000000003";
    const topic = (address: string) => "0x" + address.slice(2).padStart(64, "0");
    const approvals = collectApprovals([{
      address: token,
      topics: [id("Approval(address,address,uint256)"), topic(owner), topic(spender)],
      data: "0x" + (50n).toString(16).padStart(64, "0"),
    }]);
    assert.equal(approvals[0].owner, owner);
    assert.equal(approvals[0].spender, spender);
    assert.equal(approvals[0].value, "50");
    const annotated = annotateBalanceDeltas([{
      address: owner,
      balance: { before: "10", after: "4" },
      nonce: null,
      codeChanged: false,
      storage: [],
    }]);
    assert.equal(annotated[0].balanceDelta, "-6");
  });

  it("requires a mined transaction index for a positional replay", () => {
    assert.deepEqual(replayPosition(10, 2), { blockNumber: 10, transactionIndex: 2, position: "transaction-index" });
    assert.throws(() => replayPosition(null, null), /not in a block/);
  });

  it("lists CALL, DELEGATECALL, transferFrom, and Approval in execution order", () => {
    const token = "0x0000000000000000000000000000000000000003";
    const root = frame({
      type: "CALL",
      input: "0xaaaaaaaa",
      calls: [
        frame({ type: "DELEGATECALL", to: token, input: id("transferFrom(address,address,uint256)").slice(0, 10) }),
        frame({
          type: "CALL",
          to: token,
          input: id("approve(address,uint256)").slice(0, 10),
          calls: [],
        }),
      ],
    });
    root.calls[1].logs = [{
      address: token,
      topics: [id("Approval(address,address,uint256)")],
      data: "0x",
      logIndex: 1,
    }];
    const execution = traceExecution(root, null);
    assert.deepEqual(execution.steps.map((step) => [step.order, step.type, step.action]), [
      [0, "CALL", null],
      [1, "DELEGATECALL", "transferFrom(address,address,uint256)"],
      [2, "CALL", "approve(address,uint256)"],
      [3, "LOG", "Approval(address,address,uint256)"],
    ]);
  });

  it("separates a pruned historical read from an unsupported method", () => {
    assert.equal(classifyArchiveRead(true, null), "available");
    assert.equal(classifyArchiveRead(false, "missing trie node"), "pruned");
    assert.equal(classifyArchiveRead(false, "the method debug_traceTransaction does not exist/is not available"), "unsupported");
    assert.equal(classifyArchiveRead(false, "Archive requests require a personal token"), "unsupported");
    assert.equal(classifyArchiveRead(false, "connection reset"), "unavailable");
    assert.equal(classifyArchiveRead(false, "no transaction found within 20 blocks of the historical probe block"), "absent");
  });

  it("separates mints and burns from ordinary transfers", () => {
    const token = "0x0000000000000000000000000000000000000003";
    const user = "0x0000000000000000000000000000000000000001";
    const zero = "0x" + "0".repeat(64);
    const topic = (address: string) => "0x" + address.slice(2).padStart(64, "0");
    const classified = classifyTokenLogs([
      { address: token, topics: ["0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef", zero, topic(user)], data: "0x0a", logIndex: 0 },
      { address: token, topics: ["0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef", topic(user), zero], data: "0x02", logIndex: 1 },
      { address: token, topics: [id("Swap(address,uint256,uint256,uint256,uint256,address)")], data: "0x", logIndex: 2 },
    ]);
    assert.equal(classified.mints[0].amount, "10");
    assert.equal(classified.burns[0].amount, "2");
    assert.equal(classified.transfers.length, 0);
    assert.equal(classified.settlements[0].kind, "swap");
    const listed = listTokenTransfers([
      { address: token, topics: ["0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef", topic(user), topic("0x0000000000000000000000000000000000000004")], data: "0x05", logIndex: 3 },
      { address: token, topics: ["0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef", zero, topic(user)], data: "0x0a", logIndex: 0 },
    ]);
    assert.equal(listed.movements[0].kind, "mint");
    assert.equal(listed.movements[1].kind, "transfer");
    assert.deepEqual(listed.assets, [token.toLowerCase()]);
    assert.equal(listed.recipients.length, 2);
    const filtered = filterInvolvedTransfers(listed, user);
    assert.equal(filtered.movements.length, 2);
    assert.equal(filterInvolvedTransfers(listed, "0x0000000000000000000000000000000000000009").movements.length, 0);
  });

  it("records selector 0xaf4ad15b even when its name is unknown", () => {
    const root = frame({
      input: "0xaf4ad15b" + "00".repeat(4),
      calls: [frame({ input: "0xaf4ad15b", error: "reverted" })],
    });
    const summary = summarizeSelectors(traceExecution(root, null).steps);
    assert.equal(summary[0].selector, "0xaf4ad15b");
    assert.equal(summary[0].count, 2);
    assert.equal(summary[0].executed, 1);
    assert.equal(summary[0].firstOrder, 0);
    const relay = traceExecution(frame({
      input: id("execute(address,uint256,bytes)").slice(0, 10),
      calls: [frame({ input: id("transferFrom(address,address,uint256)").slice(0, 10) })],
    }), null);
    assert.deepEqual(relay.steps.map((step) => step.action), [
      "execute(address,uint256,bytes)",
      "transferFrom(address,address,uint256)",
    ]);
    const account = "0x0000000000000000000000000000000000000001";
    const delegated = delegatedExecution(frame({
      type: "CALL",
      from: account,
      to: "0x0000000000000000000000000000000000000002",
      calls: [frame({ type: "DELEGATECALL", from: account, to: "0x0000000000000000000000000000000000000003" })],
    }), account);
    assert.equal(delegated.delegatedCalls, 1);
    assert.equal(delegated.calls.length, 2);
  });

  it("keeps a fund followed by defund calls, including a revert, within 64", () => {
    const root = frame({
      input: id("fund()").slice(0, 10),
      calls: [
        frame({ input: id("defund(uint256)").slice(0, 10) }),
        frame({ input: id("defund(uint256)").slice(0, 10), error: "reverted" }),
      ],
    });
    const summary = summarizeFundDefund(root);
    assert.equal(summary.fund, 1);
    assert.equal(summary.defund, 1);
    assert.equal(summary.fundBeforeDefund, true);
    assert.equal(summary.sequence.length, 3);
    assert.equal(summary.sequence[2].reverted, true);
    assert.equal(summary.sequenceTruncated, false);
  });

  it("reads native value and token transfers from the call tree", () => {
    const token = "0x0000000000000000000000000000000000000003";
    const sender = "0x0000000000000000000000000000000000000001";
    const recipient = "0x0000000000000000000000000000000000000002";
    const root = frame({
      from: sender,
      to: recipient,
      value: "5",
      calls: [frame({ from: sender, to: token, value: "0" })],
    });
    root.calls[0].logs = [{
      address: token,
      topics: [
        "0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef",
        "0x" + sender.slice(2).padStart(64, "0"),
        "0x" + recipient.slice(2).padStart(64, "0"),
      ],
      data: "0x07",
      logIndex: 0,
    }];
    const movements = traceValueMovements(root, null);
    assert.equal(movements.nativeTransfers.length, 1);
    assert.equal(movements.nativeTransfers[0].value, "5");
    assert.equal(movements.erc20[0].amount, "7");
  });

  it("rejects a reward payout larger than the funded balance", () => {
    const token = "0x0000000000000000000000000000000000000003";
    const distributor = "0x0000000000000000000000000000000000000004";
    const funder = "0x0000000000000000000000000000000000000001";
    const claimant = "0x0000000000000000000000000000000000000002";
    const topic = (address: string) => "0x" + address.slice(2).padStart(64, "0");
    const transfer = (from: string, to: string, amount: bigint) => ({
      address: token,
      topics: ["0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef", topic(from), topic(to)],
      data: "0x" + amount.toString(16),
    });
    const covered = checkRewardFunding({
      distributor,
      rewardToken: token,
      balanceBefore: 10n,
      logs: [transfer(funder, distributor, 5n), transfer(distributor, claimant, 12n)],
    });
    assert.equal(covered.solvent, true);
    assert.equal(covered.available, "15");
    assert.equal(covered.surplus, "3");
    const short = checkRewardFunding({
      distributor,
      rewardToken: token,
      balanceBefore: 10n,
      logs: [transfer(distributor, claimant, 12n)],
    });
    assert.equal(short.solvent, false);
    assert.equal(short.shortfall, "2");
    const unknown = checkRewardFunding({
      distributor,
      rewardToken: token,
      balanceBefore: null,
      logs: [transfer(distributor, claimant, 4n), transfer(distributor, distributor, 9n)],
    });
    assert.equal(unknown.solvent, null);
    assert.equal(unknown.paid, "4");
    assert.equal(unknown.funded, "0");
  });

  it("labels a swap callback and a token transfer in call order", () => {
    const root = frame({
      input: id("uniswapV3SwapCallback(int256,int256,bytes)").slice(0, 10),
    });
    root.logs = [{
      address: "0x0000000000000000000000000000000000000003",
      topics: ["0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef"],
      data: "0x",
      logIndex: 0,
    }];
    const execution = traceExecution(root, null);
    assert.equal(execution.steps[0].action, "uniswapV3SwapCallback(int256,int256,bytes)");
    assert.equal(execution.steps[1].action, "Transfer(address,address,uint256)");
    const controller = traceExecution(frame({ input: id("isController(address)").slice(0, 10) }), null);
    const router = traceExecution(frame({ input: id("multicall(bytes[])").slice(0, 10) }), null);
    assert.equal(controller.steps[0].action, "isController(address)");
    assert.equal(router.steps[0].action, "multicall(bytes[])");
  });

  it("formats a chainlink round and a uniswap observation window", () => {
    const round = formatChainlinkRound({
      roundId: 4n,
      answer: -25n,
      startedAt: 10n,
      updatedAt: 12n,
      answeredInRound: 4n,
    }, 8, "ETH / USD");
    assert.equal(round.answer, "-25");
    assert.equal(round.decimals, 8);
    assert.equal(averageTick(1000n, 2800n, 1800), "1");
    assert.equal(averageTick(1000n, 2800n, 0), null);
  });

  it("reports pair surplus above reserves and compiler storage slots", () => {
    const state = poolTokenState({
      token0: "0x0000000000000000000000000000000000000002",
      token1: "0x0000000000000000000000000000000000000003",
      reserve0: 90n,
      reserve1: 40n,
      balance0: 100n,
      balance1: null,
    });
    assert.equal(state.ordered, true);
    assert.equal(state.token0.surplus, "10");
    assert.equal(state.token1.surplus, null);
    const layout = formatStorageLayout({
      storage: [{ label: "reserve0", slot: "8", offset: 0, type: "t_uint112" }],
      types: { t_uint112: { label: "uint112" } },
    });
    assert.equal(layout.decompiled, false);
    assert.equal(layout.slots[0].name, "reserve0");
    assert.equal(layout.slots[0].slot, "8");
    assert.equal(layout.slots[0].type, "uint112");
  });

  it("groups configured addresses and drops a zero guard", () => {
    const found = classifyDependencies([
      { role: "token", name: "token0", value: "0x0000000000000000000000000000000000000002" },
      { role: "guard", name: "guardian", value: "0x0000000000000000000000000000000000000000" },
      { role: "reward", name: "rewardToken", value: null },
    ]);
    assert.equal(found.token[0].name, "token0");
    assert.equal(found.guard.length, 0);
    assert.equal(found.reward.length, 0);
  });

  it("keeps the last approval for one spender and the amount that spender can pull", () => {
    const spender = "0x0000000000000000000000000000000000000002";
    const owner = "0x0000000000000000000000000000000000000001";
    const topic = (address: string) => "0x" + address.slice(2).padStart(64, "0");
    const approval = (value: string) => ({
      topics: [id("Approval(address,address,uint256)"), topic(owner), topic(spender)],
      data: value,
      logIndex: 1,
    });
    const found = collectApprovers([
      approval("0x01"),
      approval("0x05"),
      { topics: [id("Approval(address,address,uint256)"), topic(owner), topic("0x0000000000000000000000000000000000000009")], data: "0x08", logIndex: 2 },
    ], spender);
    assert.equal(found.approvers.length, 1);
    assert.equal(found.approvers[0].approvals, 2);
    assert.equal(found.approvers[0].lastValue, "5");
    const exposure = allowanceExposure([
      { owner, balance: 10n, allowance: 4n },
      { owner: spender, balance: null, allowance: 1n },
    ]);
    assert.equal(exposure[0].pullable, "4");
    assert.equal(exposure[1].pullable, null);
  });

  it("decodes a known call and a mint's supply change", () => {
    const decoded = decodeKnownArgs("transferFrom(address,address,uint256)", id("transferFrom(address,address,uint256)").slice(0, 10) + "0".repeat(24) + "11".repeat(20) + "0".repeat(24) + "22".repeat(20) + "0".repeat(62) + "0a");
    assert.equal(decoded?.[2], "10");
    const token = "0x0000000000000000000000000000000000000003";
    const user = "0x0000000000000000000000000000000000000001";
    const zero = "0x" + "0".repeat(64);
    const topic = (address: string) => "0x" + address.slice(2).padStart(64, "0");
    const accounting = tokenAccounting([{
      address: token,
      topics: ["0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef", zero, topic(user)],
      data: "0x07",
      logIndex: 0,
    }]);
    assert.equal(accounting.supplyChanges[0].delta, "7");
    assert.equal(accounting.tokenBalanceChanges[0].net, "7");
    const identity = poolIdentity({
      pool: "0x0000000000000000000000000000000000000004",
      factory: "0x0000000000000000000000000000000000000005",
      token0: "0x0000000000000000000000000000000000000002",
      token1: "0x0000000000000000000000000000000000000003",
      fee: 3000,
      derived: "0x0000000000000000000000000000000000000004",
      codeHash: "0x" + "ab".repeat(32),
    });
    assert.equal(identity.identityMatches, true);
    assert.equal(identity.ordered, true);
    assert.equal(identity.fee, 3000);
  });

  it("attributes bundle token gain and separates a custom delegatecall from EIP-1967", () => {
    const account = "0x" + "01".repeat(20);
    const token = "0x" + "03".repeat(20);
    const topic = (value: string) => "0x" + value.slice(2).padStart(64, "0");
    const profit = bundleProfitability(
      [{ from: account, value: "5" }],
      [{
        address: token,
        topics: ["0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef", topic("0x" + "04".repeat(20)), topic(account)],
        data: "0x07",
      }],
    );
    assert.equal(profit.localFork, false);
    assert.equal(profit.profitable, true);
    assert.equal(profit.positions[0].nativeSpent, "5");
    const impl = "11".repeat(20);
    const other = "22".repeat(20);
    const bytecode = "0x363d3d373d3d3d363d73" + impl + "5af43d82803e903d91602b57fd5bf3" + "73" + other + "f4";
    const targets = classifyCodeTargets(bytecode, "0x" + impl);
    assert.equal(targets.find((row) => row.target === "0x" + impl)?.relationship, "eip1967");
    assert.equal(targets.find((row) => row.target === "0x" + other)?.relationship, "custom");
    assert.equal(classifyCodeTargets("0x73" + other + "00".repeat(8), null).length, 0);
    const proxy = "0x" + "aa".repeat(20);
    const edges = delegatecallEdges(frame({
      calls: [frame({ type: "DELEGATECALL", from: proxy, to: "0x" + other, input: "0x12345678" })],
    }));
    const classified = classifyDelegateTargets(edges, [{ proxy, implementation: "0x" + impl }]);
    assert.equal(classified[0].relationship, "custom");
    const position = vaultPositionDelta({
      exactBefore: true,
      sharesBefore: 10n,
      shareDelta: 2n,
      assetBefore: 4n,
      assetDelta: -1n,
      allowanceBefore: 9n,
      allowanceAfter: 3n,
      liabilityBefore: 8n,
    });
    assert.equal(position.shares.after, "12");
    assert.equal(position.assets.after, "3");
    assert.equal(position.liability.after, null);
    assert.equal(position.liability.decoded, false);
    const later = vaultPositionDelta({
      exactBefore: false,
      sharesBefore: 10n,
      shareDelta: 2n,
      assetBefore: null,
      assetDelta: null,
      allowanceBefore: null,
      allowanceAfter: 3n,
      liabilityBefore: 8n,
    });
    assert.equal(later.scope, "logs-only");
    assert.equal(later.shares.before, null);
    assert.equal(later.allowance.after, "3");
  });

  it("flags a narrowing share cast and a valuation that ignores debt", () => {
    const casts = auditNumericCasts([{
      path: "Vault.sol",
      content: [
        "function withdraw(uint256 assets) public returns (uint256) {",
        "  // uint128(debt) in a comment is not a cast",
        "  uint128 shares = uint128(assets);",
        "}",
        "function label() public pure returns (uint8) { return uint8(1); }",
      ].join("\n"),
    }]);
    assert.equal(casts.findings.length, 1);
    assert.equal(casts.findings[0].cast, "uint128");
    assert.equal(casts.findings[0].functionName, "withdraw");
    const omissions = debtOmittedFromValuation([{
      path: "Vault.sol",
      content: [
        "uint256 public totalDebt;",
        "function totalAssets() public view returns (uint256) { return asset.balanceOf(address(this)); }",
        "function convertToAssets(uint256 shares) public view returns (uint256) { return shares * (cash - totalDebt) / supply; }",
      ].join("\n"),
    }]);
    assert.deepEqual(omissions.map((row) => row.functionName), ["totalAssets"]);
    const absent = solvencyJudgment({ cash: 100n, totalAssets: 100n, debt: 5n, sourceScanned: true, omissions });
    assert.equal(absent.valuation, "debt-absent");
    assert.equal(absent.debtCanDisappear, true);
    const kept = solvencyJudgment({ cash: 100n, totalAssets: 90n, debt: 5n, sourceScanned: false, omissions: [] });
    assert.equal(kept.valuation, "debt-in-valuation");
    assert.equal(kept.debtCanDisappear, false);
    const sender = "0x" + "01".repeat(20);
    const token = "0x" + "03".repeat(20);
    const vault = "0x" + "04".repeat(20);
    const topic = (value: string) => "0x" + value.slice(2).padStart(64, "0");
    const transfer = (from: string, to: string, amount: string) => ({
      address: token,
      topics: ["0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef", topic(from), topic(to)],
      data: amount,
    });
    const graph = valueFlowGraph({
      sender,
      logs: [
        transfer("0x" + "00".repeat(20), sender, "0x0a"),
        { address: token, topics: [id("Approval(address,address,uint256)"), topic(sender), topic(vault)], data: "0x0a" },
        transfer(sender, vault, "0x0a"),
        transfer(vault, sender, "0x07"),
      ],
      actions: [
        { action: "transferFrom(address,address,uint256)", from: vault, to: token, error: null },
        { action: "withdraw(uint256,address,address)", from: sender, to: vault, error: null },
      ],
    });
    assert.equal(graph.completePaths, 1);
    assert.equal(graph.relationships.some((row) => row.kind === "producer-entitlement"), true);
    const report = coverageReport([
      { name: "evm_get_code", status: "completed" as const, reason: null },
      { name: "audit_numeric_cast_paths", status: "unresolved" as const, reason: "no source" },
      { name: "evm_simulate_sequence", status: "not-run" as const, reason: "no calls" },
    ]);
    assert.deepEqual(report.completed, ["evm_get_code"]);
    assert.deepEqual(report.unresolved, ["audit_numeric_cast_paths"]);
    assert.deepEqual(report.notRun, ["evm_simulate_sequence"]);
  });

  it("reconciles participant balances and a pool dependency", () => {
    const sender = "0x" + "01".repeat(20);
    const other = "0x" + "02".repeat(20);
    const token = "0x" + "03".repeat(20);
    const pool = "0x" + "04".repeat(20);
    const balances = participantBalances({
      sender,
      gasUsed: "2",
      effectiveGasPrice: "5",
      nativeNets: [{ address: sender, net: "8" }, { address: other, net: "-8" }],
      tokenBalanceChanges: [{ token, address: sender, net: "4" }, { token, address: other, net: "-4" }],
      supplyChanges: [],
    });
    assert.equal(balances.nativeReconciled, true);
    assert.equal(balances.tokenReconciled, true);
    assert.equal(balances.gasPaid, "10");
    assert.equal(balances.participants.find((row) => row.address === sender)?.nativeNetAfterGas, "-2");
    const activity = traceActivity([
      { order: 1, from: sender, to: pool, action: "swapExactTokensForTokens(uint256,uint256,address[],address,uint256)", error: null },
      { order: 2, from: pool, to: sender, action: "withdraw(uint256,address,address)", error: null },
      { order: 3, from: sender, to: pool, action: "deposit(uint256,address)", error: "reverted" },
    ]);
    assert.equal(activity.swaps[0].from, sender);
    assert.equal(activity.withdrawals[0].to, sender);
    assert.equal(activity.deposits[0].reverted, true);
    const invariants = simulationInvariants(
      [{ from: sender }],
      [{
        address: token,
        topics: ["0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef", "0x" + other.slice(2).padStart(64, "0"), "0x" + sender.slice(2).padStart(64, "0")],
        data: "0x04",
      }],
    );
    assert.equal(invariants.localFork, false);
    assert.equal(invariants.conserved, true);
    assert.equal(invariants.profitable, true);
    const topic = "0x" + pool.slice(2).padStart(64, "0");
    const candidates = poolConsumerCandidates([{ topics: ["0x" + "ab".repeat(32), topic] }], "0x" + "09".repeat(20));
    assert.deepEqual(candidates.candidates, [pool]);
    const dependency = matchesPoolDependency([{ name: "pool", value: pool }, { name: "asset", value: null }], pool, [token]);
    assert.equal(dependency.sharesPool, true);
    assert.equal(deployedContract(pool, "0x60")?.sizeBytes, 1);
    assert.equal(deployedContract(null, "0x6000"), null);
    const economics = economicInvariants({
      rounds: [
        { assetsIn: 100n, shares: 0n, assetsOut: 110n },
        { assetsIn: 110n, shares: 11n, assetsOut: 125n },
      ],
      totalSupply: 5n,
      totalAssets: 5n,
      reserves: [
        { token: "0x" + "03".repeat(20), reserve: 100n, balance: 90n },
        { token: "0x" + "05".repeat(20), reserve: 40n, balance: 40n },
      ],
      conservation: { tokenReconciled: true, nativeReconciled: true },
    });
    assert.equal(economics.repeatedGain, true);
    assert.equal(economics.inflation.shareCompression, true);
    assert.equal(economics.reserveCompressed, true);
    assert.equal(economics.reserves[1].compressed, false);
    assert.equal(economics.conservation?.tokenReconciled, true);
    assert.equal(economics.closedCycle, false);
    assert.equal(economics.cumulativePayout, "25");
    assert.equal(economics.shareConserved, false);
    assert.equal(economics.stateTransitionsExecuted, false);
    const padTopic = (value: string) => "0x" + value.slice(2).padStart(64, "0");
    const graph = valueCallGraph({
      type: "CALL",
      from: sender,
      to: pool,
      value: "0",
      input: "0x12345678",
      output: "0x",
      error: null,
      gasUsed: null,
      salt: null,
      logs: [
        { address: token, topics: ["0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef", padTopic(sender), padTopic(pool)], data: "0x05", logIndex: 0 },
        { address: pool, topics: [id("Swap(address,uint256,uint256,uint256,uint256,address)"), padTopic(sender), padTopic(sender)], data: "0x" + "0".repeat(63) + "a" + "0".repeat(64) + "0".repeat(63) + "3" + "0".repeat(64), logIndex: 1 },
      ],
      calls: [{
        type: "CALL",
        from: pool,
        to: pool,
        value: "0",
        input: id("skim(address)").slice(0, 10),
        output: null,
        error: null,
        gasUsed: null,
        salt: null,
        logs: [],
        calls: [],
      }],
    });
    assert.equal(graph.nodes[0].access, "not-proven");
    assert.equal(graph.nodes[0].reachesPrivileged, true);
    assert.equal(graph.nodes[0].reachesTransfer, true);
    assert.equal(graph.nodes[0].reachesReserve, true);
    assert.equal(graph.nodes[0].reserveChanges[0].amount0, "7");
    assert.equal(graph.nodes[1].action, "skim(address)");
  });

  it("labels creation bytecode as a constructor even when its prefix matches a function", () => {
    const created = frame({
      type: "CREATE",
      input: id("approve(address,uint256)").slice(0, 10) + "00",
    });
    assert.equal(traceExecution(created, null).steps[0].action, "constructor");
    assert.equal(traceExecution(created, null).steps[0].selector, null);
    assert.equal(traceExecution(created, null).steps[0].inputTruncated, false);
    assert.equal(traceExecution(created, null).steps[0].storageContext, created.to);
  });

  it("connects swaps, transfers, and the address that receives the tokens", () => {
    const sender = "0x0000000000000000000000000000000000000001";
    const router = "0x0000000000000000000000000000000000000002";
    const token = "0x0000000000000000000000000000000000000003";
    const topic = (address: string) => "0x" + address.slice(2).padStart(64, "0");
    const root = frame({
      type: "CALL",
      from: sender,
      to: router,
      calls: [
        frame({ type: "DELEGATECALL", from: router, to: token, input: "0x12345678" }),
        frame({
          type: "CALL",
          from: sender,
          to: router,
          input: id("swapExactTokensForTokens(uint256,uint256,address[],address,uint256)").slice(0, 10),
        }),
      ],
    });
    const flow = decodeTransactionFlow(root, [{
      address: token,
      topics: [
        "0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef",
        topic(router),
        topic(sender),
      ],
      data: "0x64",
    }]);
    assert.equal(flow.delegates.length, 1);
    assert.equal(flow.swaps[0].action, "swapExactTokensForTokens(uint256,uint256,address[],address,uint256)");
    assert.equal(flow.recipients[0].address, sender);
    assert.equal(flow.recipients[0].amount, "100");
  });

  it("reports a digest that ignores nonce or chain id", () => {
    const fields = [
      { name: "user", type: "address" as const, value: "0x0000000000000000000000000000000000000001" },
      { name: "amount", type: "uint256" as const, value: "5" },
      { name: "nonce", type: "uint256" as const, value: "1" },
    ];
    const domain = {
      name: "Vault",
      version: "1",
      chainId: 1,
      verifyingContract: "0x0000000000000000000000000000000000000002",
    };
    const bound = analyzeSignatureBinding({ fields, domain });
    assert.equal(bound.collision, false);
    assert.equal(bound.fields.every((field) => field.bound), true);
    assert.equal(bound.domain.chainIdBound, true);
    const loose = analyzeSignatureBinding({
      fields,
      signedFields: ["user", "amount"],
      domain: { name: "Vault", version: "1", verifyingContract: domain.verifyingContract },
    });
    assert.equal(loose.fields.find((field) => field.name === "nonce")?.bound, false);
    assert.equal(loose.collision, true);
    assert.equal(loose.domain.chainIdBound, false);
  });

  it("decodes LP issuance, a reversed price move, and a v3 position", () => {
    const user = "0x" + "22".repeat(20);
    const pair = "0x" + "11".repeat(20);
    const token = "0x" + "33".repeat(20);
    const npm = "0x" + "44".repeat(20);
    const pad = (address: string) => "0x" + address.slice(2).padStart(64, "0");
    const transfer = "0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef";
    const flows = txAssetFlows([
      { address: token, topics: [transfer, pad(user), pad(pair)], data: "0x0a", logIndex: 0 },
      { address: pair, topics: [id("Mint(address,uint256,uint256)"), pad(user)], data: "0x" + "0".repeat(63) + "5" + "0".repeat(63) + "7", logIndex: 1 },
      { address: pair, topics: [transfer, pad("0x" + "00".repeat(20)), pad(user)], data: "0x04", logIndex: 2 },
      { address: npm, topics: [id("IncreaseLiquidity(uint256,uint128,uint256,uint256)"), pad("0x" + "03".repeat(20))], data: "0x" + "0".repeat(63) + "9" + "0".repeat(128), logIndex: 3 },
      { address: npm, topics: [transfer, pad("0x" + "00".repeat(20)), pad(user), pad("0x" + "03".repeat(20))], data: "0x", logIndex: 4 },
    ]);
    assert.equal(flows.movements.length, 2);
    assert.equal(flows.lpTokenMints[0].amount, "4");
    assert.equal(flows.lp[0].kind, "v2-mint");
    assert.equal(flows.lp[0].amount0, "5");
    assert.equal(flows.lp[1].kind, "v3-increase");
    assert.equal(flows.lp[1].liquidity, "9");
    assert.equal(flows.lp[2].kind, "nft-mint");
    assert.equal(flows.tokenBalanceChanges.find((row) => row.token === token && row.address === user)?.net, "-10");
    const moved = (amount: string) => [{
      success: true,
      logs: [{ address: token, topics: [transfer, pad(user), pad(pair)], data: amount, logIndex: 0 }],
    }];
    const restored = phasedAssetSequence([
      { name: "move", calls: moved("0x0a") },
      { name: "deposit", calls: [{ success: true, logs: [{ address: pair, topics: [transfer, pad("0x" + "00".repeat(20)), pad(user)], data: "0x01", logIndex: 1 }] }] },
      { name: "reverse", calls: [{ success: true, logs: [{ address: token, topics: [transfer, pad(pair), pad(user)], data: "0x0a", logIndex: 2 }] }] },
    ]);
    assert.equal(restored.conserved, true);
    assert.equal(restored.priceRestored, true);
    assert.equal(restored.localFork, false);
    const leaked = phasedAssetSequence([
      { name: "move", calls: moved("0x0a") },
      { name: "deposit", calls: [{ success: true, logs: [] }] },
      { name: "reverse", calls: [{ success: true, logs: [{ address: token, topics: [transfer, pad(pair), pad(user)], data: "0x09", logIndex: 2 }] }] },
    ]);
    assert.equal(leaked.priceRestored, false);
    assert.equal(leaked.conserved, true);
    const q96 = 1n << 96n;
    assert.equal(sqrtRatioAtTick(0), q96);
    assert.equal(sqrtRatioAtTick(-887272)?.toString(), "4295128739");
    assert.equal(sqrtRatioAtTick(887272)?.toString(), "1461446703485210103287273052203988822378723970342");
    const below = amountsForLiquidity(q96, q96, q96 * 2n, 1000n);
    assert.equal(below.side, "below");
    assert.equal(below.amount0, "500");
    assert.equal(below.amount1, "0");
    const above = amountsForLiquidity(q96 * 2n, q96, q96 * 2n, 1000n);
    assert.equal(above.amount0, "0");
    assert.equal(above.amount1, "1000");
    const quote = v3PoolPrice({
      sqrtPriceX96: q96,
      tick: 0n,
      liquidity: 5n,
      fee: 3000,
      tickSpacing: 60,
      token0Decimals: 18,
      token1Decimals: 18,
      tickCumulativeThen: 0n,
      tickCumulativeNow: -100n,
      windowSeconds: 10,
    });
    assert.equal(quote.priceToken1PerToken0, "1");
    assert.equal(quote.twapTick, "-10");
    assert.equal(quote.tickDeviation, "10");
    assert.equal(quote.liquidity, "5");
    const pool = "0x" + "ab".repeat(20);
    const marked = sharedOracleCode(`0x63${id("slot0()").slice(2, 10)}${pool.slice(2)}`, pool);
    assert.equal(marked.oracleConsumer, true);
    assert.deepEqual(marked.oracleSelectors, ["slot0()"]);
    assert.equal(sharedOracleCode(`0x${pool.slice(2)}`, pool).oracleConsumer, false);
    const delegate = frame({ type: "DELEGATECALL", from: user, to: pair, input: "0x12345678" });
    assert.equal(traceExecution(delegate, null).steps[0].storageContext, user);
    const changed = allowanceChanges(
      [{ token, owner: user, spender: pair, value: "9" }],
      [{ token, owner: user, spender: pair, before: "2" }],
      false,
    );
    assert.equal(changed[0].before, null);
    assert.equal(changed[0].after, "9");
    assert.equal(allowanceChanges([{ token, owner: user, spender: pair, value: "9" }], [{ token, owner: user, spender: pair, before: "2" }], true)[0].before, "2");
    const asserted = runForkAssertions(
      [{ success: true, returnData: "0x01" }, { success: false, returnData: "0x" }],
      [{ index: 0, success: true, returnData: "0x01" }, { index: 1, success: true }],
      false,
    );
    assert.equal(asserted.passed, false);
    assert.equal(asserted.localFork, false);
    assert.equal(asserted.stateRetained, true);
    assert.equal(asserted.failures.length, 2);
    const bracket = narrowArchiveBracket({ low: 0, high: 100, oldestAvailable: null, youngestMissing: null }, 50, true);
    assert.equal(bracket.oldestAvailable, 50);
    assert.equal(bracket.high, 49);
    const missing = narrowArchiveBracket(bracket, 20, false);
    assert.equal(missing.youngestMissing, 20);
    assert.equal(missing.low, 21);
    assert.equal(lendingMarketStorageSlot(), BigInt(keccak256(toUtf8Bytes("sf.storage.lendingMarket"))) - 1n);
    assert.equal(decodeNodeMeta(1n | (7n << 8n) | (9n << 56n)).head, "7");
    assert.notEqual(orderItemBaseSlot(5n, 1n), orderItemBaseSlot(5n, 2n));
    const bookNode = (price: string, parent: string, left: string, right: string, red: boolean) => ({
      unitPrice: price,
      parent,
      left,
      right,
      red,
      head: "0",
      tail: "0",
      orderCounter: "0",
      orderTotalAmount: "0",
      orders: [],
      ordersComplete: true,
      reachable: true,
    });
    const valid = checkOrderBookInvariants("100", [
      { ...bookNode("100", "0", "50", "150", false), head: "1", tail: "1", orderCounter: "1", orderTotalAmount: "5", orders: [{ orderId: "1", next: "0", prev: "0", maker: "0x" + "11".repeat(20), amount: "5" }] },
      bookNode("50", "100", "0", "0", true),
      bookNode("150", "100", "0", "0", true),
    ], true);
    assert.equal(valid.consistent, true);
    const broken = checkOrderBookInvariants("100", [
      bookNode("100", "0", "50", "0", false),
      bookNode("50", "0", "0", "0", true),
    ], true);
    assert.equal(broken.violations.some((row) => row.rule === "parent-mismatch"), true);
    const events = new Interface([
      "event OrdersCleaned(uint48[] orderIds, address indexed maker, uint8 side, bytes32 indexed ccy, uint256 maturity, uint256 amount, uint256 futureValue)",
      "event OrdersFilledInAsync(address indexed taker, bytes32 indexed ccy, uint8 side, uint256 indexed maturity, uint256 amount, uint256 amountInFV)",
    ]);
    const maker = "0x" + "22".repeat(20);
    const ccy = "0x" + "33".repeat(32);
    const cleanedLog = events.getEvent("OrdersCleaned");
    const claimLog = events.getEvent("OrdersFilledInAsync");
    const cleaned = events.encodeEventLog(cleanedLog, [[1], maker, 0, ccy, 10, 4, 8]);
    const claim = events.encodeEventLog(claimLog, [maker, ccy, 0, 10, 4, 8]);
    const backed = entitlementConservation([
      { topics: [...cleaned.topics], data: cleaned.data },
      { topics: [...claim.topics], data: claim.data },
    ]);
    assert.equal(backed.conserved, true);
    assert.equal(backed.tokenVaultLogged, false);
    const bare = entitlementConservation([{ topics: [...claim.topics], data: claim.data }]);
    assert.equal(bare.conserved, false);
    assert.equal(bare.unbackedClaims[0].amountInFV, "8");
    const facet = "0x" + "ab".repeat(20);
    const other = "0x" + "cd".repeat(20);
    const indexed = diamondFacetIndex(
      [{ facet, selectors: ["0x12345678", "0x12345678"] }, { facet: other, selectors: ["0x12345678"] }],
      [{ selector: "0x12345678", facet }],
    );
    assert.equal(indexed.selectorCount, 1);
    assert.equal(indexed.duplicates.length, 1);
    assert.equal(indexed.lookups[0].agrees, true);
    const named = traceExecution(frame({ input: id("submit(address)").slice(0, 10) }), null);
    assert.equal(named.steps[0].action, "submit(address)");
    const curve = traceExecution(frame({ input: id("exchange(int128,int128,uint256,uint256)").slice(0, 10) }), null);
    assert.equal(curve.steps[0].action, "exchange(int128,int128,uint256,uint256)");
    const returned = traceExecution({ ...frame({ input: "0x12345678" }), output: `0x${"ab".repeat(400)}` }, null);
    assert.equal(returned.steps[0].outputTruncated, true);
    assert.equal(returned.steps[0].output?.length, 514);
    const supplyToken = "0x" + "aa".repeat(20);
    const supplyHolder = "0x" + "bb".repeat(20);
    const transferIface = new Interface(["event Transfer(address indexed from, address indexed to, uint256 value)"]);
    const minted = transferIface.encodeEventLog(transferIface.getEvent("Transfer"), ["0x" + "00".repeat(20), supplyHolder, 5]);
    const mintLog = { address: supplyToken, topics: [...minted.topics], data: minted.data, logIndex: 0 };
    const matchedSupply = storageSupplyConservation(
      [{ address: supplyToken, storage: [{ slot: "0x01", before: "0x0a", after: "0x0f" }] }],
      [mintLog],
    );
    assert.equal(matchedSupply.balanceSlotsDecoded, false);
    assert.equal(matchedSupply.tokens[0].conserved, true);
    assert.equal(matchedSupply.tokens[0].storageProven, true);
    const missingSupply = storageSupplyConservation(
      [{ address: supplyToken, storage: [{ slot: "0x01", before: "0x0a", after: "0x0c" }] }],
      [mintLog],
    );
    assert.equal(missingSupply.violated, true);
    assert.equal(missingSupply.tokens[0].supplyWrite, "missing");
    const paged = pageTransactionLogs([mintLog, { ...mintLog, logIndex: 1 }], 1, 1);
    assert.equal(paged.total, 2);
    assert.equal(paged.nextOffset, null);
    assert.equal(paged.logs[0].event, "Transfer(address,address,uint256)");
    const created = "0x" + "cc".repeat(20);
    const deployer = "0x" + "dd".repeat(20);
    const found = creationForAddress(frame({
      type: "CREATE",
      from: deployer,
      to: created,
      input: "0x6000",
      calls: [frame({ input: id("transfer(address,uint256)").slice(0, 10) })],
    }), created);
    assert.equal(found?.deployer, deployer);
    assert.equal(found?.initCode, "0x6000");
    assert.equal(found?.constructorCalls.length, 1);
    const rewardPath = traceExecution(frame({
      input: id("collectReward()").slice(0, 10),
      calls: [frame({
        input: id("createLock(uint256,uint256)").slice(0, 10),
        calls: [frame({
          input: id("claim()").slice(0, 10),
          calls: [frame({ input: id("swapAll()").slice(0, 10) })],
        })],
      })],
    }), null);
    const rewardOrder = actionOrder(rewardPath.steps, ["collectReward", "createLock", "claim", "swapAll"]);
    assert.equal(rewardOrder.complete, true);
    assert.equal(rewardOrder.inOrder, true);
    const reversed = actionOrder([
      { order: 0, action: "swapAll()", error: null },
      { order: 1, action: "collectReward()", error: null },
    ], ["collectReward", "createLock", "claim", "swapAll"]);
    assert.equal(reversed.inOrder, false);
    assert.equal(reversed.complete, false);
    const flashPool = "0x" + "11".repeat(20);
    const flashToken = "0x" + "22".repeat(20);
    const flashBeneficiary = "0x" + "33".repeat(20);
    const flashIface = new Interface(["event Flash(address indexed sender, address indexed recipient, uint256 amount0, uint256 amount1, uint256 paid0, uint256 paid1)"]);
    const flashed = flashIface.encodeEventLog(flashIface.getEvent("Flash"), [flashBeneficiary, flashBeneficiary, 5, 0, 6, 0]);
    const paid = transferIface.encodeEventLog(transferIface.getEvent("Transfer"), [flashPool, flashBeneficiary, 5]);
    const deltas = assetDeltas({
      logs: [
        { address: flashPool, topics: [...flashed.topics], data: flashed.data, logIndex: 0 },
        { address: flashToken, topics: [...paid.topics], data: paid.data, logIndex: 1 },
      ],
      native: [{ address: flashBeneficiary, delta: "9" }],
      beneficiaries: [flashBeneficiary],
    });
    assert.equal(deltas.flashLoans[0].repaid, true);
    assert.equal(deltas.poolLosses[0].net, "-5");
    assert.equal(deltas.proceeds?.[0].tokens[0].net, "5");
    assert.equal(deltas.proceeds?.[0].native, "9");
    const storedToken = "0x" + "44".repeat(20);
    const stored = accountingStores(
      [{ address: storedToken, storage: [{ slot: "0x01", before: "0x01", after: "0x06" }, { slot: "0x02", before: "0x01", after: "0x02" }] }],
      [{ token: storedToken, delta: "5" }],
    );
    assert.equal(stored.balanceSlotsDecoded, false);
    assert.equal(stored.sstores[0].label, "supply-candidate");
    assert.equal(stored.sstores[1].label, "unlabeled");
    const decodedCalls = decodeTraceCalls(frame({
      input: id("claim()").slice(0, 10),
      value: "1",
      calls: [frame({
        type: "CALL",
        input: id("uniswapV2Call(address,uint256,uint256,bytes)").slice(0, 10),
        calls: [frame({ input: "0xabcdef01" + "11".repeat(32) })],
      })],
    }));
    assert.equal(decodedCalls.calls[0].signature, "claim()");
    assert.equal(decodedCalls.calls[0].value, "1");
    assert.equal(decodedCalls.callbackChains[0].callback.startsWith("uniswapV2Call"), true);
    assert.equal(decodedCalls.calls[2].known, false);
    assert.equal(decodedCalls.calls[2].words?.[0], "0x" + "11".repeat(32));
    assert.equal(decodedCalls.unknownNamed, false);
    const wrapper = "0x" + "55".repeat(20);
    const wrapAccount = "0x" + "66".repeat(20);
    const wrapIface = new Interface(["event Deposit(address indexed dst, uint256 wad)"]);
    const wrapped = wrapIface.encodeEventLog(wrapIface.getEvent("Deposit"), [wrapAccount, 5]);
    const wrapDeltas = tokenBalanceDeltas({
      logs: [{ address: wrapper, topics: [...wrapped.topics], data: wrapped.data, logIndex: 0 }],
      txTo: wrapper,
      txValue: "5",
      nativeNets: [],
    });
    assert.equal(wrapDeltas.conversions[0].kind, "wrap");
    assert.equal(wrapDeltas.conversions[0].native, "-5");
    assert.equal(wrapDeltas.conversions[0].nativeSource, "transaction-value");
    const proxyImpl = "0x" + "77".repeat(20);
    const otherImpl = "0x" + "88".repeat(20);
    const agreed = resolveProxyCandidates({
      eip1967: proxyImpl,
      eip1822: null,
      eip1167: null,
      beaconImplementation: proxyImpl,
      custom: [{ slot: "0x" + "00".repeat(32), address: null }],
    });
    assert.equal(agreed.conflict, false);
    assert.equal(agreed.implementation, proxyImpl);
    assert.equal(agreed.unresolvedCustomSlots.length, 1);
    const conflicted = resolveProxyCandidates({
      eip1967: proxyImpl,
      eip1822: otherImpl,
      eip1167: null,
      beaconImplementation: null,
      custom: [],
    });
    assert.equal(conflicted.conflict, true);
    assert.equal(conflicted.implementation, null);
    const holder = "0x" + "99".repeat(20);
    const snap = snapshotState({
      blockNumber: 5,
      totalSupply: 10n,
      totalSupplyAt: 10n,
      balances: [{ account: holder, balanceOf: 3n, balanceOfAt: 1n }],
    });
    assert.equal(snap.checkpointSupply, true);
    assert.equal(snap.accounts[0].agrees, false);
    const rewardDistributor = "0x" + "ab".repeat(20);
    const rewardToken = "0x" + "cd".repeat(20);
    const funder = "0x" + "ef".repeat(20);
    const rewardIface = new Interface(["event Transfer(address indexed from, address indexed to, uint256 value)"]);
    const fundedLog = rewardIface.encodeEventLog(rewardIface.getEvent("Transfer"), [funder, rewardDistributor, 4]);
    const paidLog = rewardIface.encodeEventLog(rewardIface.getEvent("Transfer"), [rewardDistributor, holder, 12]);
    const rewards = rewardInvariantReport({
      distributor: rewardDistributor,
      rewardToken,
      balanceBefore: 10n,
      logs: [
        { address: rewardToken, topics: [...fundedLog.topics], data: fundedLog.data },
        { address: rewardToken, topics: [...paidLog.topics], data: paidLog.data },
      ],
    });
    assert.equal(rewards.budgetConserved, true);
    assert.equal(rewards.provenance[0].address, funder);
    assert.equal(rewards.beneficiaries[0].amount, "12");
    const cycleToken = "0x" + "12".repeat(20);
    const first = "0x" + "13".repeat(20);
    const second = "0x" + "14".repeat(20);
    const cycleIface = new Interface(["event Transfer(address indexed from, address indexed to, uint256 value)"]);
    const outbound = cycleIface.encodeEventLog(cycleIface.getEvent("Transfer"), [first, second, 5]);
    const inbound = cycleIface.encodeEventLog(cycleIface.getEvent("Transfer"), [second, first, 5]);
    const cycleFlows = tokenFlows([
      { address: cycleToken, topics: [...outbound.topics], data: outbound.data, logIndex: 0 },
      { address: cycleToken, topics: [...inbound.topics], data: inbound.data, logIndex: 1 },
    ]);
    assert.equal(cycleFlows.callDepthKnown, false);
    assert.equal(cycleFlows.assets[0].holders.length, 2);
    assert.equal(cycleFlows.assets[0].holders.every((row) => row.net === "0"), true);
    assert.equal(cycleFlows.cycles.length, 1);
    assert.equal(cycleFlows.cycles[0].amounts[0], "5");
    assert.equal(cycleFlows.assets[0].positiveNet, "0");
    assert.equal(cycleFlows.ordered.length, 2);
    const profitable = cycleIface.encodeEventLog(cycleIface.getEvent("Transfer"), [second, first, 6]);
    const roundTrip = roundTripPayouts([
      { address: cycleToken, topics: [...outbound.topics], data: outbound.data, logIndex: 0 },
      { address: cycleToken, topics: [...profitable.topics], data: profitable.data, logIndex: 1 },
    ]);
    assert.equal(roundTrip.positivePayout, true);
    assert.equal(roundTrip.trips[0].payout, "1");
    assert.equal(roundTrip.callDepthKnown, false);
  });

  it("names the effective sender, transient words, and bridge messages", () => {
    const caller = "0x" + "11".repeat(20);
    const proxy = "0x" + "22".repeat(20);
    const impl = "0x" + "33".repeat(20);
    const token = "0x" + "44".repeat(20);
    const nested = traceExecution(frame({
      from: caller,
      to: proxy,
      calls: [
        frame({ type: "DELEGATECALL", from: proxy, to: impl, input: "0x12345678" }),
        frame({ from: proxy, to: token, input: "0xa9059cbb" }),
      ],
    }), null);
    assert.equal(nested.steps[0].msgSender, caller);
    assert.equal(nested.steps[1].msgSender, caller);
    assert.equal(nested.steps[1].privilegedWrapper, true);
    assert.equal(nested.steps[2].msgSender, proxy);
    assert.equal(nested.steps[2].privileged, false);
    const skim = traceExecution(frame({ from: caller, to: proxy, input: id("skim(address)").slice(0, 10) }), null);
    assert.equal(skim.steps[0].privileged, true);
    assert.equal(skim.steps[0].privilegedWrapper, false);
    const touched = affectedContracts({ to: proxy, contractAddress: null, logs: [{ address: proxy }, { address: token }] });
    assert.deepEqual(touched, [getAddress(proxy), getAddress(token)]);
    const transient = formatTransientOps({
      ops: [
        { op: "TSTORE", account: proxy, caller, key: "0x2", value: "0x3", depth: 1 },
        { op: "TLOAD", account: proxy, key: "0x2", value: null, depth: 1 },
      ],
    });
    assert.equal(transient.ops[0].key, `0x${"0".repeat(63)}2`);
    assert.equal(transient.ops[0].value, `0x${"0".repeat(63)}3`);
    assert.equal(transient.ops[1].value, null);
    assert.equal(transient.transientStoragePersists, false);
    assert.match(TRANSIENT_STORAGE_TRACER, /TSTORE/);
    assert.match(TRANSIENT_STORAGE_TRACER, /toString\(16\)/);
    assert.doesNotMatch(TRANSIENT_STORAGE_TRACER, /structLogs/);
    assert.doesNotMatch(TRANSIENT_STORAGE_TRACER, /toHex\(log\.stack/);
    const cctp = new Interface([
      "event MessageSent(bytes message)",
      "event MessageReceived(address indexed caller, uint32 sourceDomain, uint64 indexed nonce, bytes32 sender, bytes messageBody)",
    ]);
    const header = `0x${"00000001"}${"00000000"}${"00000006"}${"0000000000000002"}${"11".repeat(32)}${"22".repeat(32)}${"00".repeat(32)}`;
    const sent = cctp.encodeEventLog(cctp.getEvent("MessageSent"), [header]);
    const received = cctp.encodeEventLog(cctp.getEvent("MessageReceived"), [caller, 0, 2n, `0x${"11".repeat(32)}`, "0x"]);
    const emitter = `0x${"55".repeat(20)}`;
    const matched = matchCrossChainMessages(
      [{ address: emitter, topics: [...sent.topics], data: sent.data, logIndex: 0 }],
      [{ address: emitter, topics: [...received.topics], data: received.data, logIndex: 4 }],
    );
    assert.equal(matched.matched, true);
    assert.equal(matched.messages[0].id, "0:2");
    assert.equal(matched.messages[0].destinationLogIndex, 4);
    assert.equal(matched.causedByMessage, "not-proven");
    const passer = new Interface(["event MessagePassed(uint256 indexed nonce, address indexed sender, address indexed target, uint256 value, uint256 gasLimit, bytes data, bytes32 withdrawalHash)"]);
    const withdrawal = `0x${"ab".repeat(32)}`;
    const passed = passer.encodeEventLog(passer.getEvent("MessagePassed"), [1n, caller, proxy, 0n, 100000n, "0x", withdrawal]);
    const portal = matchCrossChainMessages(
      [{ address: emitter, topics: [...passed.topics], data: passed.data, logIndex: 1 }],
      [{ address: emitter, topics: [id("WithdrawalProven(bytes32,address,address)"), withdrawal], data: "0x", logIndex: 2 }],
    );
    assert.equal(portal.messages[0].protocol, "optimism-withdrawal");
    assert.equal(portal.matched, true);
    const wormhole = new Interface(["event LogMessagePublished(address indexed sender, uint64 sequence, uint32 nonce, bytes payload, uint8 consistencyLevel)"]);
    const published = wormhole.encodeEventLog(wormhole.getEvent("LogMessagePublished"), [caller, 9n, 1, "0x", 1]);
    const publishedMessages = crossChainMessages([{ address: emitter, topics: [...published.topics], data: published.data, logIndex: 3 }]);
    assert.equal(publishedMessages.messages[0].matchable, false);
    assert.equal(publishedMessages.messages[0].fields.sequence, "9");
    const leaf0 = `0x${"11".repeat(32)}`;
    const leaf1 = `0x${"22".repeat(32)}`;
    const mountain = keccak256(solidityPacked(["bytes32", "bytes32"], [leaf0, leaf1]));
    const proven = mmrVerifyProof({ root: mountain, proof: [], leaves: [{ index: 0, hash: leaf0 }, { index: 1, hash: leaf1 }], leafCount: 2 });
    assert.equal(proven.valid, true);
    assert.equal(proven.rootDependsOnLeaves, true);
    assert.equal(proven.leavesConsumed, true);
    const oneLeaf = mmrVerifyProof({ root: mountain, proof: [leaf1], leaves: [{ index: 0, hash: leaf0 }], leafCount: 2 });
    assert.equal(oneLeaf.valid, true);
    const outside = mmrVerifyProof({ root: mountain, proof: [], leaves: [{ index: 2, hash: leaf0 }], leafCount: 2 });
    assert.equal(outside.boundsOk, false);
    assert.equal(outside.leavesConsumed, false);
    const ignored = mmrVerifyProof({ root: leaf0, proof: [], leaves: [{ index: 0, hash: leaf1 }], leafCount: 1 });
    assert.equal(ignored.rootDependsOnLeaves, false);
    const imports = sourceImports([
      { path: "A.sol", content: 'import "./B.sol"; import "@oz/Token.sol";' },
      { path: "B.sol", content: "contract B {}" },
    ], false);
    assert.equal(imports.relativeComplete, true);
    assert.equal(imports.missingRelative, 0);
    assert.equal(sourceImports([{ path: "A.sol", content: 'import "./Missing.sol";' }], false).relativeComplete, false);
    const sqrt = 1n << 96n;
    const slot0 = decodeV4Slot0(`0x${(sqrt | (3000n << 208n)).toString(16).padStart(64, "0")}`);
    assert.equal(slot0.tick, 0);
    assert.equal(slot0.lpFee, 3000);
    assert.equal(slot0.initialized, true);
    const payout = v4WithinTickPayout(sqrt, 0, 10n ** 18n);
    assert.equal(payout.token1BeforePreviousTick, "0");
    assert.equal(payout.crossTick, false);
    assert.notEqual(payout.token0BeforeNextTick, "0");
    const currency0 = "0x0000000000000000000000000000000000000000";
    const currency1 = "0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48";
    const hooks = currency0;
    const poolId = v4PoolId({ currency0, currency1, fee: 3000, tickSpacing: 60, hooks });
    assert.equal(poolId, keccak256(AbiCoder.defaultAbiCoder().encode(
      ["address", "address", "uint24", "int24", "address"],
      [currency0, currency1, 3000, 60, hooks],
    )));
  });

  it("binds a finalized bridge unlock only for a matching CCTP body or a successful withdrawal", () => {
    const caller = "0x" + "11".repeat(20);
    const emitter = `0x${"55".repeat(20)}`;
    const cctp = new Interface([
      "event MessageSent(bytes message)",
      "event MessageReceived(address indexed caller, uint32 sourceDomain, uint64 indexed nonce, bytes32 sender, bytes messageBody)",
    ]);
    const header = `0x${"00000001"}${"00000000"}${"00000006"}${"0000000000000002"}${"11".repeat(32)}${"22".repeat(32)}${"00".repeat(32)}`;
    const sent = cctp.encodeEventLog(cctp.getEvent("MessageSent"), [`${header}abcd`]);
    const received = cctp.encodeEventLog(cctp.getEvent("MessageReceived"), [caller, 0, 2n, `0x${"11".repeat(32)}`, "0xabcd"]);
    const mismatched = cctp.encodeEventLog(cctp.getEvent("MessageReceived"), [caller, 0, 2n, `0x${"11".repeat(32)}`, "0x"]);
    const bound = crossChainMessageProof(
      [{ address: emitter, topics: [...sent.topics], data: sent.data, logIndex: 0 }],
      [{ address: emitter, topics: [...received.topics], data: received.data, logIndex: 4 }],
    );
    assert.equal(bound.bound, true);
    assert.equal(bound.binds[0].id, "0:2");
    const bodyMismatch = crossChainMessageProof(
      [{ address: emitter, topics: [...sent.topics], data: sent.data, logIndex: 0 }],
      [{ address: emitter, topics: [...mismatched.topics], data: mismatched.data, logIndex: 4 }],
    );
    assert.equal(bodyMismatch.bound, false);
    assert.equal(bodyMismatch.reason, "cctp-body-mismatch");
    const passer = new Interface(["event MessagePassed(uint256 indexed nonce, address indexed sender, address indexed target, uint256 value, uint256 gasLimit, bytes data, bytes32 withdrawalHash)"]);
    const portal = new Interface(["event WithdrawalFinalized(bytes32 indexed withdrawalHash, bool success)"]);
    const withdrawal = `0x${"ab".repeat(32)}`;
    const passed = passer.encodeEventLog(passer.getEvent("MessagePassed"), [1n, caller, caller, 0n, 100000n, "0x", withdrawal]);
    const finalized = portal.encodeEventLog(portal.getEvent("WithdrawalFinalized"), [withdrawal, true]);
    const provenOnly = crossChainMessageProof(
      [{ address: emitter, topics: [...passed.topics], data: passed.data, logIndex: 1 }],
      [{ address: emitter, topics: [id("WithdrawalProven(bytes32,address,address)"), withdrawal], data: "0x", logIndex: 2 }],
    );
    assert.equal(provenOnly.bound, false);
    assert.equal(provenOnly.reason, "withdrawal-not-finalized");
    const unlocked = crossChainMessageProof(
      [{ address: emitter, topics: [...passed.topics], data: passed.data, logIndex: 1 }],
      [{ address: emitter, topics: [...finalized.topics], data: finalized.data, logIndex: 2 }],
    );
    assert.equal(unlocked.bound, true);
    const failed = portal.encodeEventLog(portal.getEvent("WithdrawalFinalized"), [withdrawal, false]);
    const reverted = crossChainMessageProof(
      [{ address: emitter, topics: [...passed.topics], data: passed.data, logIndex: 1 }],
      [{ address: emitter, topics: [...failed.topics], data: failed.data, logIndex: 2 }],
    );
    assert.equal(reverted.reason, "withdrawal-call-failed");
    const ready = messageProofVerdict({
      bound: true,
      sourceSuccess: true,
      destinationSuccess: true,
      sourceBlockAvailable: true,
      sourceCanonical: true,
      destinationBlockAvailable: true,
      destinationCanonical: true,
      sourceBlockNumber: 10,
      finalizedBlockNumber: 20,
      logsTruncated: false,
    });
    assert.equal(ready.proven, true);
    const early = messageProofVerdict({
      bound: true,
      sourceSuccess: true,
      destinationSuccess: true,
      sourceBlockAvailable: true,
      sourceCanonical: true,
      destinationBlockAvailable: true,
      destinationCanonical: true,
      sourceBlockNumber: 30,
      finalizedBlockNumber: 20,
      logsTruncated: false,
    });
    assert.equal(early.reason, "source-block-not-finalized");
  });
});
