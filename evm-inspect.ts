import { AbiCoder, Interface, TypedDataEncoder, getAddress, getCreate2Address, id, keccak256, solidityPacked, toUtf8Bytes, verifyAuthorization } from "ethers";

const MAX_TRACE_FRAMES = 200;
const MAX_LOGS = 200;
const MAX_RECEIPT_LOGS = 5_000;
const MAX_STATE_ACCOUNTS = 64;
const MAX_STORAGE_SLOTS = 64;
const MAX_SOURCE_CHARS = 200_000;
const MAX_BLOCK_TX_HASHES = 2_000;

export type TraceLog = {
  address: string;
  topics: string[];
  data: string;
  logIndex: number | null;
};

export type TraceFrame = {
  type: string;
  from: string | null;
  to: string | null;
  value: string | null;
  input: string;
  output: string | null;
  error: string | null;
  gasUsed: string | null;
  salt: string | null;
  logs: TraceLog[];
  calls: TraceFrame[];
};

export type StateChange = {
  address: string;
  balance: { before: string | null; after: string | null } | null;
  nonce: { before: string | null; after: string | null } | null;
  codeChanged: boolean;
  storage: { slot: string; before: string | null; after: string | null }[];
};

type SourcifyBody = {
  match?: string | null;
  creationMatch?: string | null;
  runtimeMatch?: string | null;
  verifiedAt?: string | null;
  compilation?: {
    compilerVersion?: string;
    name?: string;
    compilerSettings?: {
      optimizer?: { enabled?: boolean; runs?: number };
      evmVersion?: string;
    };
  };
  proxyResolution?: {
    isProxy?: boolean;
    implementations?: { address?: string; name?: string }[];
  };
  stdJsonInput?: { sources?: Record<string, { content?: string }> };
};

function quantityToDecimal(value: unknown): string | null {
  if (value == null) return null;
  try {
    if (typeof value === "number") return String(value);
    if (typeof value === "bigint") return value.toString();
    if (typeof value === "string" && value.length > 0) return BigInt(value).toString();
  } catch {
    return null;
  }
  return null;
}

function quantityToNumber(value: unknown): number | null {
  const decimal = quantityToDecimal(value);
  if (decimal == null) return null;
  const n = Number(decimal);
  return Number.isSafeInteger(n) ? n : null;
}

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" ? (value as Record<string, unknown>) : {};
}

export function formatLogs(value: unknown, limit = MAX_LOGS): { logs: TraceLog[]; truncated: boolean } {
  const rows = Array.isArray(value) ? value : [];
  const logs = rows.slice(0, limit).map((row) => {
    const log = asRecord(row);
    return {
      address: typeof log.address === "string" ? log.address : "",
      topics: Array.isArray(log.topics) ? log.topics.filter((topic) => typeof topic === "string") : [],
      data: typeof log.data === "string" ? log.data : "0x",
      logIndex: quantityToNumber(log.logIndex),
    };
  });
  return { logs, truncated: rows.length > limit };
}

function authorizationQuantity(value: unknown): bigint | null {
  if (typeof value === "bigint" && value >= 0n) return value;
  if (typeof value === "number" && Number.isInteger(value) && value >= 0) return BigInt(value);
  if (typeof value === "string" && (/^0x[0-9a-fA-F]+$/.test(value) || /^\d+$/.test(value))) return BigInt(value);
  return null;
}

export function formatAuthorizationList(raw: unknown) {
  if (!Array.isArray(raw)) return { authorizations: null, truncated: false };
  const authorizations = raw.slice(0, 16).map((item) => {
    const row = asRecord(item);
    const chainId = authorizationQuantity(row.chainId);
    const nonce = authorizationQuantity(row.nonce);
    let yParity = authorizationQuantity(row.yParity);
    if (yParity === 27n) yParity = 0n;
    if (yParity === 28n) yParity = 1n;
    const r = typeof row.r === "string" ? row.r : null;
    const s = typeof row.s === "string" ? row.s : null;
    let delegate: string | null = null;
    try {
      delegate = typeof row.address === "string" ? getAddress(row.address) : null;
    } catch {
      delegate = null;
    }
    let authority: string | null = null;
    let error: string | null = null;
    if (delegate == null || chainId == null || nonce == null || yParity == null || yParity > 1n || r == null || s == null) {
      error = "authorization-fields-invalid";
    } else {
      try {
        authority = verifyAuthorization({ address: delegate, chainId, nonce }, { yParity: Number(yParity), r, s });
      } catch {
        error = "signer-recovery-failed";
      }
    }
    return {
      authority,
      delegate,
      chainId: chainId?.toString() ?? null,
      nonce: nonce?.toString() ?? null,
      yParity: yParity == null || yParity > 1n ? null : Number(yParity),
      r,
      s,
      error,
    };
  });
  return { authorizations, truncated: raw.length > 16 };
}

export function delegationChangeSearch(pin: number, samples: { block: number; matches: boolean }[]) {
  if (!Number.isInteger(pin) || pin < 0) {
    return { changedAtBlock: null, exact: false, lowerBlock: null, upperBlock: null, nextBlock: null };
  }
  if (pin === 0) return { changedAtBlock: 0, exact: true, lowerBlock: null, upperBlock: 0, nextBlock: null };
  const seen = new Set<number>();
  let lower: number | null = null;
  for (const sample of samples) {
    if (!Number.isInteger(sample.block) || sample.block < 0 || sample.block >= pin) continue;
    seen.add(sample.block);
    if (!sample.matches && (lower == null || sample.block > lower)) lower = sample.block;
  }
  let upper = pin;
  for (const sample of samples) {
    if (!sample.matches || !seen.has(sample.block)) continue;
    if (sample.block < upper && (lower == null || sample.block > lower)) upper = sample.block;
  }
  if (lower != null && upper === lower + 1) {
    return { changedAtBlock: upper, exact: true, lowerBlock: lower, upperBlock: upper, nextBlock: null };
  }
  if (lower != null && lower + 1 < upper) {
    let next = lower + Math.floor((upper - lower) / 2);
    if (next <= lower) next = lower + 1;
    if (seen.has(next)) {
      let unsampled: number | null = null;
      for (let block = lower + 1; block < upper; block += 1) {
        if (!seen.has(block)) { unsampled = block; break; }
      }
      next = unsampled ?? next;
    }
    return {
      changedAtBlock: null,
      exact: false,
      lowerBlock: lower,
      upperBlock: upper,
      nextBlock: seen.has(next) ? null : next,
    };
  }
  const distance = pin - upper;
  const step = distance === 0 ? 1 : distance * 2;
  let next = pin - step;
  if (next < 0) next = 0;
  if (seen.has(next) || next >= upper) {
    return { changedAtBlock: upper === 0 ? 0 : null, exact: upper === 0, lowerBlock: lower, upperBlock: upper, nextBlock: null };
  }
  return { changedAtBlock: null, exact: false, lowerBlock: lower, upperBlock: upper, nextBlock: next };
}

export function formatRpcTransaction(raw: unknown) {
  const tx = asRecord(raw);
  const authorizations = formatAuthorizationList(tx.authorizationList);
  return {
    hash: typeof tx.hash === "string" ? tx.hash : null,
    from: typeof tx.from === "string" ? tx.from : null,
    to: typeof tx.to === "string" ? tx.to : null,
    input: typeof tx.input === "string" ? tx.input : typeof tx.data === "string" ? tx.data : "0x",
    value: quantityToDecimal(tx.value),
    transactionIndex: quantityToNumber(tx.transactionIndex),
    blockHash: typeof tx.blockHash === "string" ? tx.blockHash : null,
    blockNumber: quantityToNumber(tx.blockNumber),
    nonce: quantityToNumber(tx.nonce),
    type: quantityToNumber(tx.type),
    mined: quantityToNumber(tx.blockNumber) != null,
    contractCreation: tx.to == null,
    initCode: tx.to == null
      ? (typeof tx.input === "string" ? tx.input : typeof tx.data === "string" ? tx.data : "0x")
      : null,
    authorizationList: authorizations.authorizations,
    authorizationListTruncated: authorizations.truncated,
  };
}

export function formatRpcReceipt(raw: unknown) {
  const receipt = asRecord(raw);
  const status = quantityToNumber(receipt.status);
    const logs = formatLogs(receipt.logs, MAX_RECEIPT_LOGS);
  return {
    status,
    success: status == null ? null : status === 1,
    gasUsed: quantityToDecimal(receipt.gasUsed),
    cumulativeGasUsed: quantityToDecimal(receipt.cumulativeGasUsed),
    effectiveGasPrice: quantityToDecimal(receipt.effectiveGasPrice),
    contractAddress: typeof receipt.contractAddress === "string" ? receipt.contractAddress : null,
    blockNumber: quantityToNumber(receipt.blockNumber),
    from: typeof receipt.from === "string" ? receipt.from : null,
    to: typeof receipt.to === "string" ? receipt.to : null,
    blockHash: typeof receipt.blockHash === "string" ? receipt.blockHash : null,
    transactionHash: typeof receipt.transactionHash === "string" ? receipt.transactionHash : null,
    transactionIndex: quantityToNumber(receipt.transactionIndex),
    logs: logs.logs,
    logsTruncated: logs.truncated,
  };
}

export function affectedContracts(receipt: {
  to?: string | null;
  contractAddress?: string | null;
  logs?: { address?: string | null }[];
}) {
  const found: string[] = [];
  const add = (value: string | null | undefined) => {
    if (!value || found.length >= 64) return;
    try {
      const address = getAddress(value);
      if (!found.includes(address)) found.push(address);
    } catch {
      // A non-address log field is not a contract touched by this receipt.
    }
  };
  add(receipt.to ?? null);
  add(receipt.contractAddress ?? null);
  for (const log of receipt.logs ?? []) add(log.address);
  return found;
}

function hexWord(value: unknown): string | null {
  if (typeof value !== "string" || !value.startsWith("0x")) return null;
  const body = value.slice(2);
  if (body.length === 0 || body.length > 64 || !/^[0-9a-fA-F]+$/.test(body)) return null;
  return `0x${body.padStart(64, "0").toLowerCase()}`;
}

export function formatTransientOps(raw: unknown) {
  const row = asRecord(raw);
  const listed = Array.isArray(row.ops) ? row.ops : [];
  const ops: { op: "TSTORE" | "TLOAD"; account: string; caller: string | null; key: string; value: string | null; depth: number | null }[] = [];
  for (const item of listed) {
    if (ops.length >= 128) break;
    const op = asRecord(item);
    if (op.op !== "TSTORE" && op.op !== "TLOAD") continue;
    let account: string;
    try {
      account = getAddress(String(op.account));
    } catch {
      continue;
    }
    const key = hexWord(op.key);
    if (!key) continue;
    const value = op.value == null ? null : hexWord(op.value);
    if (op.value != null && value == null) continue;
    let caller: string | null = null;
    if (op.caller != null) {
      try {
        caller = getAddress(String(op.caller));
      } catch {
        caller = null;
      }
    }
    ops.push({
      op: op.op,
      account,
      caller,
      key,
      value,
      depth: typeof op.depth === "number" && Number.isFinite(op.depth) ? op.depth : null,
    });
  }
  return {
    ops,
    truncated: row.truncated === true || listed.length > 128,
    transientStoragePersists: false as const,
  };
}

// Geth calls step before the opcode runs. TSTORE's key is stack peek(0) and its value is peek(1).
// A TLOAD result is not on the stack until the following step.
// https://geth.ethereum.org/docs/developers/evm-tracing/custom-tracer
export const TRANSIENT_STORAGE_TRACER = `{
  ops: [],
  truncated: false,
  pending: null,
  word: function(value) {
    var hex = value.toString(16);
    return hex.slice(0, 2) === "0x" ? hex : "0x" + hex;
  },
  fault: function() {},
  step: function(log) {
    if (log.getError()) {
      if (this.pending) { this.ops.push(this.pending); this.pending = null; }
      return;
    }
    if (this.pending) {
      if (log.stack.length() > 0) this.pending.value = this.word(log.stack.peek(0));
      this.ops.push(this.pending);
      this.pending = null;
    }
    var op = log.op.toString();
    if (op !== "TSTORE" && op !== "TLOAD") return;
    if (this.ops.length >= 128) { this.truncated = true; return; }
    var row = {
      op: op,
      account: toHex(log.contract.getAddress()),
      caller: toHex(log.contract.getCaller()),
      key: this.word(log.stack.peek(0)),
      value: op === "TSTORE" ? this.word(log.stack.peek(1)) : null,
      depth: log.getDepth()
    };
    if (op === "TLOAD") this.pending = row;
    else this.ops.push(row);
  },
  result: function() {
    if (this.pending) this.ops.push(this.pending);
    return { ops: this.ops, truncated: this.truncated };
  }
}`;

const BRIDGE_IFACE = new Interface([
  "event MessagePassed(uint256 indexed nonce, address indexed sender, address indexed target, uint256 value, uint256 gasLimit, bytes data, bytes32 withdrawalHash)",
  "event SentMessage(address indexed target, address sender, bytes message, uint256 messageNonce, uint256 gasLimit)",
  "event RelayedMessage(bytes32 indexed msgHash)",
  "event MessageSent(bytes message)",
  "event MessageReceived(address indexed caller, uint32 sourceDomain, uint64 indexed nonce, bytes32 sender, bytes messageBody)",
  "event LogMessagePublished(address indexed sender, uint64 sequence, uint32 nonce, bytes payload, uint8 consistencyLevel)",
]);

type BridgeMessage = {
  protocol: "optimism-withdrawal" | "optimism-messenger" | "cctp" | "wormhole";
  direction: "send" | "relay" | "receive" | "publish";
  id: string | null;
  matchable: boolean;
  emitter: string;
  logIndex: number | null;
  detail: string | null;
  fields: Record<string, string | null>;
};

function bridgeText(value: unknown): string | null {
  if (typeof value === "bigint") return value.toString();
  if (typeof value === "string") return value;
  return null;
}

function parseCctpHeader(message: string): { sourceDomain: string; destinationDomain: string; nonce: string } | null {
  const body = message.startsWith("0x") ? message.slice(2) : message;
  if (!/^[0-9a-fA-F]+$/.test(body) || body.length < 232) return null;
  const read = (byte: number, size: number) => BigInt(`0x${body.slice(byte * 2, (byte + size) * 2)}`);
  return {
    sourceDomain: read(4, 4).toString(),
    destinationDomain: read(8, 4).toString(),
    nonce: read(12, 8).toString(),
  };
}

export function crossChainMessages(logs: { address: string; topics: string[]; data: string; logIndex?: number | null }[]) {
  const topicOf = (name: string) => BRIDGE_IFACE.getEvent(name).topicHash.toLowerCase();
  const known = new Map([
    [topicOf("MessagePassed"), "MessagePassed"],
    [topicOf("SentMessage"), "SentMessage"],
    [topicOf("RelayedMessage"), "RelayedMessage"],
    [topicOf("MessageSent"), "MessageSent"],
    [topicOf("MessageReceived"), "MessageReceived"],
    [topicOf("LogMessagePublished"), "LogMessagePublished"],
  ]);
  const messages: BridgeMessage[] = [];
  for (const log of logs) {
    if (messages.length >= 32) break;
    const topic = log.topics[0]?.toLowerCase();
    if (!topic || !known.has(topic)) continue;
    let decoded;
    try {
      decoded = BRIDGE_IFACE.parseLog({ topics: [...log.topics], data: log.data });
      if (!decoded) continue;
    } catch {
      continue;
    }
    let emitter: string;
    try {
      emitter = getAddress(log.address);
    } catch {
      continue;
    }
    const logIndex = log.logIndex ?? null;
    if (decoded.name === "MessagePassed") {
      const withdrawalHash = bridgeText(decoded.args.withdrawalHash)?.toLowerCase() ?? null;
      messages.push({
        protocol: "optimism-withdrawal",
        direction: "send",
        id: withdrawalHash,
        matchable: withdrawalHash != null,
        emitter,
        logIndex,
        detail: null,
        fields: {
          nonce: bridgeText(decoded.args.nonce),
          sender: bridgeText(decoded.args.sender),
          target: bridgeText(decoded.args.target),
          withdrawalHash,
        },
      });
    } else if (decoded.name === "SentMessage") {
      messages.push({
        protocol: "optimism-messenger",
        direction: "send",
        id: bridgeText(decoded.args.messageNonce),
        matchable: false,
        emitter,
        logIndex,
        detail: "RelayedMessage stores a versioned message hash, not this nonce.",
        fields: {
          target: bridgeText(decoded.args.target),
          sender: bridgeText(decoded.args.sender),
          messageNonce: bridgeText(decoded.args.messageNonce),
        },
      });
    } else if (decoded.name === "RelayedMessage") {
      messages.push({
        protocol: "optimism-messenger",
        direction: "relay",
        id: bridgeText(decoded.args.msgHash)?.toLowerCase() ?? null,
        matchable: false,
        emitter,
        logIndex,
        detail: "This hash is not recomputed from the source SentMessage.",
        fields: { msgHash: bridgeText(decoded.args.msgHash) },
      });
    } else if (decoded.name === "MessageSent") {
      const header = parseCctpHeader(bridgeText(decoded.args.message) ?? "");
      messages.push({
        protocol: "cctp",
        direction: "send",
        id: header ? `${header.sourceDomain}:${header.nonce}` : null,
        matchable: header != null,
        emitter,
        logIndex,
        detail: header ? null : "The MessageSent payload is shorter than a CCTP header.",
        fields: {
          sourceDomain: header?.sourceDomain ?? null,
          destinationDomain: header?.destinationDomain ?? null,
          nonce: header?.nonce ?? null,
        },
      });
    } else if (decoded.name === "MessageReceived") {
      const sourceDomain = bridgeText(decoded.args.sourceDomain);
      const nonce = bridgeText(decoded.args.nonce);
      messages.push({
        protocol: "cctp",
        direction: "receive",
        id: sourceDomain != null && nonce != null ? `${sourceDomain}:${nonce}` : null,
        matchable: false,
        emitter,
        logIndex,
        detail: null,
        fields: { sourceDomain, nonce, sender: bridgeText(decoded.args.sender) },
      });
    } else if (decoded.name === "LogMessagePublished") {
      messages.push({
        protocol: "wormhole",
        direction: "publish",
        id: null,
        matchable: false,
        emitter,
        logIndex,
        detail: "Wormhole does not put the destination chain or the receiving contract in this event.",
        fields: {
          sender: bridgeText(decoded.args.sender),
          sequence: bridgeText(decoded.args.sequence),
          nonce: bridgeText(decoded.args.nonce),
        },
      });
    }
  }
  return {
    messages,
    protocols: ["cctp", "optimism-withdrawal", "optimism-messenger", "wormhole"] as const,
  };
}

export function matchCrossChainMessages(
  sourceLogs: { address: string; topics: string[]; data: string; logIndex?: number | null }[],
  destinationLogs: { address: string; topics: string[]; data: string; logIndex?: number | null }[],
) {
  const source = crossChainMessages(sourceLogs);
  const destination = crossChainMessages(destinationLogs);
  const topicWords = new Set<string>();
  for (const log of destinationLogs) {
    for (const topic of log.topics) {
      if (typeof topic === "string") topicWords.add(topic.toLowerCase());
    }
  }
  const messages = source.messages.map((message) => {
    if (message.protocol === "cctp" && message.direction === "send" && message.id) {
      const found = destination.messages.find((row) => row.protocol === "cctp" && row.direction === "receive" && row.id === message.id);
      return { ...message, matched: Boolean(found), destinationLogIndex: found?.logIndex ?? null };
    }
    if (message.protocol === "optimism-withdrawal" && message.id && topicWords.has(message.id.toLowerCase())) {
      return { ...message, matched: true, destinationLogIndex: null };
    }
    return { ...message, matched: false, destinationLogIndex: null };
  });
  return {
    protocols: source.protocols,
    messages,
    matched: messages.some((message) => message.matched),
    causedByMessage: "not-proven" as const,
  };
}

const WITHDRAWAL_FINALIZED = new Interface([
  "event WithdrawalFinalized(bytes32 indexed withdrawalHash, bool success)",
]);
const WITHDRAWAL_FINALIZED_TOPIC = WITHDRAWAL_FINALIZED.getEvent("WithdrawalFinalized").topicHash.toLowerCase();

function cctpV1Body(message: string): string | null {
  const hex = message.startsWith("0x") ? message.slice(2) : message;
  if (!/^[0-9a-fA-F]+$/.test(hex) || hex.length < 232 || hex.length % 2 !== 0) return null;
  const rest = hex.slice(232);
  return rest.length === 0 ? "0x" : `0x${rest.toLowerCase()}`;
}

function sameBytes(left: string | null, right: string | null): boolean {
  if (left == null || right == null) return false;
  return left.toLowerCase() === right.toLowerCase();
}

type CrossChainLog = { address: string; topics: string[]; data: string; logIndex?: number | null };

function logAt(logs: CrossChainLog[], logIndex: number | null): CrossChainLog | null {
  if (logIndex == null) return null;
  return logs.find((log) => log.logIndex === logIndex) ?? null;
}

export function crossChainMessageProof(sourceLogs: CrossChainLog[], destinationLogs: CrossChainLog[]) {
  const source = crossChainMessages(sourceLogs);
  const binds: {
    protocol: BridgeMessage["protocol"];
    id: string | null;
    bound: boolean;
    reason: string | null;
    sourceLogIndex: number | null;
    destinationLogIndex: number | null;
  }[] = [];
  for (const message of source.messages) {
    if (message.protocol === "cctp" && message.direction === "send" && message.id) {
      const received = crossChainMessages(destinationLogs).messages.find((row) =>
        row.protocol === "cctp" && row.direction === "receive" && row.id === message.id);
      const sentLog = logAt(sourceLogs, message.logIndex);
      let sentBody: string | null = null;
      if (sentLog) {
        try {
          const decoded = BRIDGE_IFACE.parseLog({ topics: [...sentLog.topics], data: sentLog.data });
          sentBody = decoded?.name === "MessageSent" ? cctpV1Body(bridgeText(decoded.args.message) ?? "") : null;
        } catch {
          sentBody = null;
        }
      }
      const receivedLog = received ? logAt(destinationLogs, received.logIndex) : null;
      let receivedBody: string | null = null;
      if (receivedLog) {
        try {
          const decoded = BRIDGE_IFACE.parseLog({ topics: [...receivedLog.topics], data: receivedLog.data });
          receivedBody = decoded?.name === "MessageReceived" ? bridgeText(decoded.args.messageBody)?.toLowerCase() ?? null : null;
        } catch {
          receivedBody = null;
        }
      }
      const payloadBound = received != null && sameBytes(sentBody, receivedBody);
      binds.push({
        protocol: "cctp",
        id: message.id,
        bound: payloadBound,
        reason: payloadBound ? null : received == null ? "destination-message-missing" : "cctp-body-mismatch",
        sourceLogIndex: message.logIndex,
        destinationLogIndex: received?.logIndex ?? null,
      });
    } else if (message.protocol === "optimism-withdrawal" && message.id) {
      const finalized = destinationLogs.find((log) =>
        log.topics[0]?.toLowerCase() === WITHDRAWAL_FINALIZED_TOPIC && log.topics[1]?.toLowerCase() === message.id);
      let success = false;
      if (finalized) {
        try {
          const decoded = WITHDRAWAL_FINALIZED.parseLog({ topics: [...finalized.topics], data: finalized.data });
          success = decoded?.args.success === true;
        } catch {
          success = false;
        }
      }
      binds.push({
        protocol: "optimism-withdrawal",
        id: message.id,
        bound: success,
        reason: success ? null : finalized == null ? "withdrawal-not-finalized" : "withdrawal-call-failed",
        sourceLogIndex: message.logIndex,
        destinationLogIndex: finalized?.logIndex ?? null,
      });
    } else if (message.protocol === "wormhole") {
      binds.push({
        protocol: "wormhole",
        id: message.id,
        bound: false,
        reason: "wormhole-vaa-not-checked",
        sourceLogIndex: message.logIndex,
        destinationLogIndex: null,
      });
    } else if (message.protocol === "optimism-messenger") {
      binds.push({
        protocol: "optimism-messenger",
        id: message.id,
        bound: false,
        reason: "relayed-message-hash-not-recomputed",
        sourceLogIndex: message.logIndex,
        destinationLogIndex: null,
      });
    }
  }
  const bound = binds.some((row) => row.bound);
  return {
    binds,
    bound,
    reason: bound ? null : binds[0]?.reason ?? "no-recognized-source-message",
  };
}

export function messageProofVerdict(input: {
  bound: boolean;
  sourceSuccess: boolean | null;
  destinationSuccess: boolean | null;
  sourceBlockAvailable: boolean;
  sourceCanonical: boolean;
  destinationBlockAvailable: boolean;
  destinationCanonical: boolean;
  sourceBlockNumber: number | null;
  finalizedBlockNumber: number | null;
  logsTruncated: boolean;
}) {
  if (input.logsTruncated) return { proven: false, reason: "receipt-logs-truncated" };
  if (!input.bound) return { proven: false, reason: "message-not-bound" };
  if (input.sourceSuccess !== true || input.destinationSuccess !== true) return { proven: false, reason: "receipt-failed" };
  if (!input.sourceBlockAvailable) return { proven: false, reason: "source-block-unavailable" };
  if (!input.sourceCanonical) return { proven: false, reason: "source-block-not-canonical" };
  if (!input.destinationBlockAvailable) return { proven: false, reason: "destination-block-unavailable" };
  if (!input.destinationCanonical) return { proven: false, reason: "destination-block-not-canonical" };
  if (input.finalizedBlockNumber == null || input.sourceBlockNumber == null) return { proven: false, reason: "source-finality-unavailable" };
  if (input.sourceBlockNumber > input.finalizedBlockNumber) return { proven: false, reason: "source-block-not-finalized" };
  return { proven: true, reason: null };
}

function blockTransactionHash(item: unknown): string | null {
  if (typeof item === "string" && item.startsWith("0x")) return item;
  const row = asRecord(item);
  return typeof row.hash === "string" ? row.hash : null;
}

export function formatRpcBlock(raw: unknown) {
  const block = asRecord(raw);
  const transactions = Array.isArray(block.transactions) ? block.transactions : null;
  const hashes = transactions?.map(blockTransactionHash).filter((hash): hash is string => hash != null) ?? [];
  const beneficiary = typeof block.miner === "string"
    ? block.miner
    : typeof block.coinbase === "string"
      ? block.coinbase
      : typeof block.author === "string"
        ? block.author
        : null;
  return {
    blockNumber: quantityToNumber(block.number),
    blockHash: typeof block.hash === "string" ? block.hash : null,
    parentHash: typeof block.parentHash === "string" ? block.parentHash : null,
    stateRoot: typeof block.stateRoot === "string" ? block.stateRoot : null,
    timestamp: quantityToNumber(block.timestamp),
    beneficiary,
    transactionCount: transactions?.length ?? null,
    transactionHashes: hashes.slice(0, MAX_BLOCK_TX_HASHES),
    transactionsTruncated: hashes.length > MAX_BLOCK_TX_HASHES,
  };
}

export function formatRpcCode(bytecode: string, blockTag: string | number) {
  const normalized = bytecode === "0x" ? "0x" : bytecode;
  const sizeBytes = normalized === "0x" ? 0 : (normalized.length - 2) / 2;
  return {
    blockTag,
    bytecode: normalized,
    sizeBytes,
    codeHash: keccak256(normalized),
    empty: normalized === "0x",
  };
}

function formatGethFrame(raw: unknown, counter: { n: number }): TraceFrame {
  const row = asRecord(raw);
  counter.n += 1;
  const canDescend = counter.n <= MAX_TRACE_FRAMES && Array.isArray(row.calls);
  const calls = canDescend ? row.calls.map((call) => formatGethFrame(call, counter)) : [];
  return {
    type: typeof row.type === "string" ? row.type : "CALL",
    from: typeof row.from === "string" ? row.from : null,
    to: typeof row.to === "string" ? row.to : null,
    value: quantityToDecimal(row.value),
    input: typeof row.input === "string" ? row.input : "0x",
    output: typeof row.output === "string" ? row.output : null,
    salt: typeof row.salt === "string" ? row.salt : null,
    error: typeof row.error === "string"
      ? row.error
      : typeof row.revertReason === "string"
        ? row.revertReason
        : null,
    gasUsed: quantityToDecimal(row.gasUsed),
    logs: formatLogs(row.logs).logs,
    calls,
  };
}

function formatCastArena(raw: { arena: { children?: number[]; trace?: Record<string, unknown> }[] }) {
  const counter = { n: 0 };
  function build(index: number): TraceFrame {
    const node = raw.arena[index];
    const trace = node?.trace ?? {};
    counter.n += 1;
    const children = counter.n <= MAX_TRACE_FRAMES && Array.isArray(node?.children) ? node.children : [];
    return {
      type: typeof trace.kind === "string" ? trace.kind : "CALL",
      from: typeof trace.caller === "string" ? trace.caller : null,
      to: typeof trace.address === "string" ? trace.address : null,
      value: quantityToDecimal(trace.value),
      input: typeof trace.data === "string" ? trace.data : "0x",
      output: typeof trace.output === "string" ? trace.output : null,
      salt: typeof trace.salt === "string" ? trace.salt : null,
      error: trace.success === false ? String(trace.status ?? "failed") : null,
      gasUsed: trace.gas_used == null ? null : String(trace.gas_used),
      logs: [],
      calls: children.map((child) => build(child)),
    };
  }
  return { truncated: false, root: build(0), counter };
}

function formatParityTraces(traces: Record<string, unknown>[]) {
  const ordered = [...traces].sort((a, b) => {
    const left = Array.isArray(a.traceAddress) ? a.traceAddress.join(".") : "";
    const right = Array.isArray(b.traceAddress) ? b.traceAddress.join(".") : "";
    return left.length - right.length || left.localeCompare(right);
  });
  const root: TraceFrame = {
    type: "ROOT",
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
  const nodes = new Map<string, TraceFrame>();
  let truncated = false;
  for (const trace of ordered) {
    if (nodes.size >= MAX_TRACE_FRAMES) {
      truncated = true;
      break;
    }
    const action = asRecord(trace.action);
    const result = asRecord(trace.result);
    const callType = typeof action.callType === "string" ? action.callType.toUpperCase() : null;
    const frame: TraceFrame = {
      type: callType ?? (typeof trace.type === "string" ? trace.type.toUpperCase() : "CALL"),
      from: typeof action.from === "string" ? action.from : null,
      to: typeof action.to === "string" ? action.to : null,
      value: quantityToDecimal(action.value),
      input: typeof action.input === "string" ? action.input : "0x",
      output: typeof result.output === "string" ? result.output : null,
      salt: typeof action.salt === "string" ? action.salt : null,
      error: typeof trace.error === "string" ? trace.error : null,
      gasUsed: quantityToDecimal(result.gasUsed),
      logs: [],
      calls: [],
    };
    const address = Array.isArray(trace.traceAddress) ? trace.traceAddress.map(String) : [];
    const key = address.join(".");
    nodes.set(key, frame);
    if (address.length === 0) root.calls.push(frame);
    else nodes.get(address.slice(0, -1).join("."))?.calls.push(frame);
  }
  const single = root.calls.length === 1 ? root.calls[0] : root;
  return { truncated, root: single };
}

export function formatCallTrace(raw: unknown): { truncated: boolean; root: TraceFrame } {
  const record = asRecord(raw);
  if (Array.isArray(record.arena)) {
    const formatted = formatCastArena(raw as { arena: { children?: number[]; trace?: Record<string, unknown> }[] });
    return { truncated: formatted.counter.n > MAX_TRACE_FRAMES, root: formatted.root };
  }
  if (Array.isArray(record.trace)) {
    return formatParityTraces(record.trace.filter((row) => row && typeof row === "object") as Record<string, unknown>[]);
  }
  if (Array.isArray(raw)) {
    return formatParityTraces(raw.filter((row) => row && typeof row === "object") as Record<string, unknown>[]);
  }
  const counter = { n: 0 };
  const root = formatGethFrame(raw, counter);
  return { truncated: counter.n > MAX_TRACE_FRAMES, root };
}

function parityLeaf(value: unknown, asDecimal: boolean): { before: string | null; after: string | null; changed: boolean } {
  if (value === "=" || value == null) return { before: null, after: null, changed: false };
  let before: string | null = null;
  let after: string | null = null;
  if (typeof value === "object") {
    const obj = value as Record<string, unknown>;
    const star = asRecord(obj["*"]);
    if ("*" in obj && (star.from != null || star.to != null)) {
      before = star.from == null ? null : String(star.from);
      after = star.to == null ? null : String(star.to);
    } else if ("+" in obj) after = String(obj["+"]);
    else if ("-" in obj) before = String(obj["-"]);
    else return { before: null, after: null, changed: false };
  } else {
    return { before: null, after: null, changed: false };
  }
  if (asDecimal) {
    before = before == null ? null : quantityToDecimal(before);
    after = after == null ? null : quantityToDecimal(after);
  }
  return { before, after, changed: true };
}

function gethSide(value: unknown): { balance: string | null; nonce: string | null; code: string | null; storage: Record<string, string> } {
  const row = asRecord(value);
  const storage: Record<string, string> = {};
  for (const [slot, raw] of Object.entries(asRecord(row.storage))) {
    if (typeof raw === "string") storage[slot] = raw;
  }
  return {
    balance: quantityToDecimal(row.balance),
    nonce: quantityToDecimal(row.nonce),
    code: typeof row.code === "string" ? row.code : null,
    storage,
  };
}

function pushStorage(
  changes: StateChange["storage"],
  slot: string,
  before: string | null,
  after: string | null,
) {
  if (before === after || changes.length >= MAX_STORAGE_SLOTS) return;
  changes.push({ slot, before, after });
}

export function formatStateDiff(raw: unknown): { truncated: boolean; changes: StateChange[] } {
  const record = asRecord(raw);
  const body = asRecord(record.stateDiff ?? raw);
  const changes: StateChange[] = [];
  let truncated = false;

  if ("pre" in record || "post" in record) {
    const pre = asRecord(record.pre);
    const post = asRecord(record.post);
    const addresses = [...new Set([...Object.keys(pre), ...Object.keys(post)])];
    for (const address of addresses) {
      if (changes.length >= MAX_STATE_ACCOUNTS) {
        truncated = true;
        break;
      }
      const before = gethSide(pre[address]);
      const after = gethSide(post[address]);
      const storage: StateChange["storage"] = [];
      for (const slot of new Set([...Object.keys(before.storage), ...Object.keys(after.storage)])) {
        pushStorage(storage, slot, before.storage[slot] ?? null, after.storage[slot] ?? null);
      }
      const balanceChanged = before.balance !== after.balance;
      const nonceChanged = before.nonce !== after.nonce;
      if (!balanceChanged && !nonceChanged && before.code === after.code && storage.length === 0) continue;
      changes.push({
        address,
        balance: balanceChanged ? { before: before.balance, after: after.balance } : null,
        nonce: nonceChanged ? { before: before.nonce, after: after.nonce } : null,
        codeChanged: before.code !== after.code,
        storage,
      });
    }
    return { truncated, changes };
  }

  for (const [address, rawChange] of Object.entries(body)) {
    if (!address.startsWith("0x")) continue;
    if (changes.length >= MAX_STATE_ACCOUNTS) {
      truncated = true;
      break;
    }
    const row = asRecord(rawChange);
    const balance = parityLeaf(row.balance, true);
    const nonce = parityLeaf(row.nonce, true);
    const storage: StateChange["storage"] = [];
    for (const [slot, rawSlot] of Object.entries(asRecord(row.storage))) {
      const leaf = parityLeaf(rawSlot, false);
      if (!leaf.changed) continue;
      pushStorage(storage, slot, leaf.before, leaf.after);
    }
    const code = parityLeaf(row.code, false);
    if (!balance.changed && !nonce.changed && !code.changed && storage.length === 0) continue;
    changes.push({
      address,
      balance: balance.changed ? { before: balance.before, after: balance.after } : null,
      nonce: nonce.changed ? { before: nonce.before, after: nonce.after } : null,
      codeChanged: code.changed,
      storage,
    });
  }
  return { truncated, changes };
}

export function formatSimulation(raw: unknown) {
  const blocks = Array.isArray(raw) ? raw : [];
  const block = asRecord(blocks[0]);
  const calls = Array.isArray(block.calls) ? block.calls : [];
  return {
    mode: "eth_simulateV1" as const,
    isolated: true,
    localFork: false,
    blockNumber: quantityToNumber(block.number),
    calls: calls.map((call, index) => {
      const row = asRecord(call);
      const status = quantityToNumber(row.status);
      return {
        index,
        success: status === 1,
        status,
        gasUsed: quantityToDecimal(row.gasUsed),
        returnData: typeof row.returnData === "string" ? row.returnData : "0x",
        logs: formatLogs(row.logs).logs,
      };
    }),
  };
}

export function isUnsupportedRpcMethod(err: unknown): boolean {
  const message = err instanceof Error ? err.message : String(err);
  return /does not exist|not available|not supported|method not found|personal token|archive requests|does not have archive/i.test(message);
}

export function historicalProbeBlock(head: number): number {
  if (head > 1_000_000) return head - 1_000_000;
  if (head > 1) return 1;
  return head;
}

function parseEtherscanSource(sourceCode: string, contractName: string): {
  files: { path: string; content: string }[];
  settings: unknown;
} {
  const trimmed = sourceCode.trim();
  if (!trimmed) return { files: [], settings: null };
  let parsed: unknown = null;
  const wrapped = trimmed.startsWith("{{") && trimmed.endsWith("}");
  try {
    parsed = JSON.parse(wrapped ? trimmed.slice(1, -1) : trimmed);
  } catch {
    parsed = null;
  }
  const record = asRecord(parsed);
  if (record.sources && typeof record.sources === "object") {
    const files = Object.entries(record.sources as Record<string, { content?: string }>).map(([path, file]) => ({
      path,
      content: file?.content ?? "",
    }));
    return { files, settings: record.settings ?? null };
  }
  return { files: [{ path: `${contractName || "Contract"}.sol`, content: trimmed }], settings: null };
}

function capFiles(files: { path: string; content: string }[]): { files: { path: string; content: string }[]; sourceTruncated: boolean } {
  let used = 0;
  let sourceTruncated = false;
  const capped = files.map((file) => {
    if (sourceTruncated) return { path: file.path, content: "" };
    if (used + file.content.length <= MAX_SOURCE_CHARS) {
      used += file.content.length;
      return file;
    }
    sourceTruncated = true;
    const content = file.content.slice(0, Math.max(0, MAX_SOURCE_CHARS - used));
    used = MAX_SOURCE_CHARS;
    return { path: file.path, content };
  });
  return { files: capped, sourceTruncated };
}

function stripSolidityComments(source: string): string {
  return source.replace(/\/\*[\s\S]*?\*\//g, " ").replace(/\/\/.*$/gm, " ");
}

export function sourceImports(files: { path: string; content: string }[], sourceTruncated: boolean) {
  const paths = new Set(files.filter((file) => file.content.length > 0).map((file) => file.path.replaceAll("\\", "/")));
  const rows: { file: string; spec: string; resolved: string | null; relative: boolean; present: boolean }[] = [];
  const pattern = /import\s+(?:[^"';]*?\s+from\s+)?["']([^"']+)["']/g;
  for (const file of files) {
    if (!file.content) continue;
    const dir = file.path.replaceAll("\\", "/").split("/").slice(0, -1);
    for (const match of stripSolidityComments(file.content).matchAll(pattern)) {
      if (rows.length >= 256) break;
      const spec = match[1] ?? "";
      const relative = spec.startsWith(".");
      let resolved: string | null = null;
      let present = false;
      if (relative) {
        const parts = [...dir];
        for (const part of spec.split("/")) {
          if (part === "" || part === ".") continue;
          if (part === "..") parts.pop();
          else parts.push(part);
        }
        resolved = parts.join("/");
        const candidates = resolved.endsWith(".sol") ? [resolved] : [resolved, `${resolved}.sol`];
        present = candidates.some((candidate) => paths.has(candidate));
      } else {
        present = [...paths].some((path) => path === spec || path.endsWith(`/${spec}`));
      }
      rows.push({ file: file.path, spec, resolved, relative, present });
    }
  }
  const relativeRows = rows.filter((row) => row.relative);
  return {
    imports: rows,
    importsTruncated: rows.length >= 256,
    relativeComplete: sourceTruncated ? null : relativeRows.every((row) => row.present),
    missingRelative: relativeRows.filter((row) => !row.present).length,
  };
}

export function formatVerifiedSource(etherscanRow: Record<string, string> | null, sourcify: SourcifyBody | null) {
  const contractName = etherscanRow?.ContractName || sourcify?.compilation?.name || null;
  const parsed = parseEtherscanSource(etherscanRow?.SourceCode ?? "", contractName ?? "Contract");
  let files = parsed.files;
  if (files.length === 0 && sourcify?.stdJsonInput?.sources) {
    files = Object.entries(sourcify.stdJsonInput.sources).map(([path, file]) => ({
      path,
      content: file?.content ?? "",
    }));
  }
  const capped = capFiles(files);
  const optimizerRuns = etherscanRow?.Runs ? Number(etherscanRow.Runs) : sourcify?.compilation?.compilerSettings?.optimizer?.runs ?? null;
  const verified = capped.files.some((file) => file.content.length > 0) || Boolean(sourcify?.match);
  const similar = Boolean(etherscanRow?.SimilarMatch);
  const exactSourcify = sourcify?.match === "exact_match" || sourcify?.runtimeMatch === "exact_match";
  const etherscanExact = Boolean(etherscanRow?.SourceCode) && !similar;
  const sourceKind = exactSourcify || etherscanExact
    ? "verified-solidity"
    : similar || sourcify?.match === "match" || verified
      ? "similar-match"
      : "unverified";
  return {
    verified,
    sourceKind,
    pseudocode: null,
    decompiled: false,
    contractName,
    compilerVersion: etherscanRow?.CompilerVersion || sourcify?.compilation?.compilerVersion || null,
    optimizer: etherscanRow?.OptimizationUsed === "1" || sourcify?.compilation?.compilerSettings?.optimizer?.enabled === true,
    optimizerRuns: Number.isFinite(optimizerRuns) ? optimizerRuns : null,
    evmVersion: etherscanRow?.EVMVersion || sourcify?.compilation?.compilerSettings?.evmVersion || null,
    constructorArguments: etherscanRow?.ConstructorArguments || null,
    proxy: etherscanRow?.Proxy === "1" || sourcify?.proxyResolution?.isProxy === true,
    implementation: etherscanRow?.Implementation || sourcify?.proxyResolution?.implementations?.[0]?.address || null,
    abi: etherscanRow?.ABI ?? null,
    files: capped.files,
    sourceTruncated: capped.sourceTruncated,
    imports: sourceImports(capped.files, capped.sourceTruncated),
    metadata: {
      swarmSource: etherscanRow?.SwarmSource || null,
      settings: parsed.settings,
      sourcifyCompilerSettings: sourcify?.compilation?.compilerSettings ?? null,
    },
    provenance: {
      etherscan: {
        verified: Boolean(etherscanRow?.SourceCode),
        similarMatch: etherscanRow?.SimilarMatch || null,
      },
      sourcify: {
        match: sourcify?.match ?? null,
        creationMatch: sourcify?.creationMatch ?? null,
        runtimeMatch: sourcify?.runtimeMatch ?? null,
        verifiedAt: sourcify?.verifiedAt ?? null,
      },
    },
    deployment: {
      runtimeMatch: sourcify?.runtimeMatch ?? null,
      creationMatch: sourcify?.creationMatch ?? null,
      proxy: etherscanRow?.Proxy === "1" || sourcify?.proxyResolution?.isProxy === true,
      implementation: etherscanRow?.Implementation || sourcify?.proxyResolution?.implementations?.[0]?.address || null,
      corresponds: sourcify?.runtimeMatch === "exact_match" ? true : sourcify?.runtimeMatch ? false : null,
    },
  };
}

const TRANSFER_TOPIC = "0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef";
const APPROVAL_TOPIC = id("Approval(address,address,uint256)").toLowerCase();
const VALUE_TRANSFER_TYPES = new Set(["CALL", "CREATE", "CREATE2"]);

function walkFrames(frame: TraceFrame, depth: number, visit: (frame: TraceFrame, depth: number) => void) {
  visit(frame, depth);
  for (const child of frame.calls) walkFrames(child, depth + 1, visit);
}

const SHARE_CALL_SIGNATURES = [
  "deposit()",
  "deposit(uint256)",
  "deposit(uint256,address)",
  "mint(uint256,address)",
  "mint(address,uint256)",
  "burn(uint256)",
  "burn(address,uint256)",
  "withdraw(uint256,address,address)",
  "redeem(uint256,address,address)",
  "transfer(address,uint256)",
  "transferFrom(address,address,uint256)",
];

const SHARE_CALLS = new Map(SHARE_CALL_SIGNATURES.map((signature) => [id(signature).slice(0, 10), signature]));

const FLOW_SIGNATURES = [
  "joinPool(bytes32,address,address,(address[],uint256[],bytes,bool))",
  "swap((bytes32,uint8,address,address,uint256,bytes),(address,bool,address,bool),uint256,uint256)",
  "batchSwap(uint8,(bytes32,uint256,uint256,uint256,bytes)[],address[],(address,bool,address,bool),int256[],uint256)",
  "submit(address)",
  "exchange(int128,int128,uint256,uint256)",
  "add_liquidity(uint256[],uint256)",
  "swapExactTokensForTokens(uint256,uint256,address[],address,uint256)",
  "swapTokensForExactTokens(uint256,uint256,address[],address,uint256)",
  "swapExactETHForTokens(uint256,address[],address,uint256)",
  "swapExactTokensForETH(uint256,uint256,address[],address,uint256)",
  "swapExactTokensForTokensSupportingFeeOnTransferTokens(uint256,uint256,address[],address,uint256)",
  "swap(address,bool,int256,uint160,bytes)",
  "exactInputSingle((address,address,uint24,address,uint256,uint256,uint256,uint160))",
  "exactInput((bytes,address,uint256,uint256,uint256))",
  "permit(address,address,uint256,uint256,uint8,bytes32,bytes32)",
];

const ORDERED_ACTIONS = new Map([
  ...SHARE_CALL_SIGNATURES.map((signature) => [id(signature).slice(0, 10), signature] as const),
  ...FLOW_SIGNATURES.map((signature) => [id(signature).slice(0, 10), signature] as const),
  [id("approve(address,uint256)").slice(0, 10), "approve(address,uint256)"],
  [id("approve(address,uint256,uint256)").slice(0, 10), "approve(address,uint256,uint256)"],
  [id("fund()").slice(0, 10), "fund()"],
  [id("fund(uint256)").slice(0, 10), "fund(uint256)"],
  [id("fund(address,uint256)").slice(0, 10), "fund(address,uint256)"],
  [id("defund()").slice(0, 10), "defund()"],
  [id("defund(uint256)").slice(0, 10), "defund(uint256)"],
  [id("defund(address,uint256)").slice(0, 10), "defund(address,uint256)"],
  [id("uniswapV2Call(address,uint256,uint256,bytes)").slice(0, 10), "uniswapV2Call(address,uint256,uint256,bytes)"],
  [id("uniswapV3SwapCallback(int256,int256,bytes)").slice(0, 10), "uniswapV3SwapCallback(int256,int256,bytes)"],
  [id("pancakeCall(address,uint256,uint256,bytes)").slice(0, 10), "pancakeCall(address,uint256,uint256,bytes)"],
  [id("algebraSwapCallback(int256,int256,bytes)").slice(0, 10), "algebraSwapCallback(int256,int256,bytes)"],
  [id("receiveFlashLoan(address[],uint256[],uint256[],bytes)").slice(0, 10), "receiveFlashLoan(address[],uint256[],uint256[],bytes)"],
  [id("isController(address)").slice(0, 10), "isController(address)"],
  [id("controller()").slice(0, 10), "controller()"],
  [id("hasRole(bytes32,address)").slice(0, 10), "hasRole(bytes32,address)"],
  [id("multicall(bytes[])").slice(0, 10), "multicall(bytes[])"],
  [id("multicall(uint256,bytes[])").slice(0, 10), "multicall(uint256,bytes[])"],
  [id("execute(bytes,bytes[],uint256)").slice(0, 10), "execute(bytes,bytes[],uint256)"],
  [id("execute(address,uint256,bytes)").slice(0, 10), "execute(address,uint256,bytes)"],
  [id("collectReward()").slice(0, 10), "collectReward()"],
  [id("collectReward(address)").slice(0, 10), "collectReward(address)"],
  [id("createLock(uint256,uint256)").slice(0, 10), "createLock(uint256,uint256)"],
  [id("createLock(uint256,uint256,address)").slice(0, 10), "createLock(uint256,uint256,address)"],
  [id("claim()").slice(0, 10), "claim()"],
  [id("claim(address)").slice(0, 10), "claim(address)"],
  [id("claim(uint256)").slice(0, 10), "claim(uint256)"],
  [id("swapAll()").slice(0, 10), "swapAll()"],
  [id("swapAll(address)").slice(0, 10), "swapAll(address)"],
]);

const PERMIT_SELECTOR = id("permit(address,address,uint256,uint256,uint8,bytes32,bytes32)").slice(0, 10);

function abiText(value: unknown): string {
  if (typeof value === "bigint") return value.toString();
  if (typeof value === "string") return value.length > 256 ? `${value.slice(0, 256)}…` : value;
  if (typeof value === "boolean") return value ? "true" : "false";
  if (Array.isArray(value)) return value.slice(0, 8).map((item) => abiText(item)).join(",");
  return String(value);
}

export function decodeKnownArgs(signature: string, input: string): string[] | null {
  const name = signature.slice(0, signature.indexOf("("));
  if (!name) return null;
  try {
    const decoded = new Interface([`function ${signature}`]).decodeFunctionData(name, input);
    return Array.from(decoded).slice(0, 12).map((value) => abiText(value));
  } catch {
    return null;
  }
}

export function traceExecution(
  root: TraceFrame,
  transactionLogs: { address: string; topics: string[] }[] | null,
) {
  const steps: {
    order: number;
    depth: number | null;
    type: string;
    from: string | null;
    to: string | null;
    storageContext: string | null;
    selector: string | null;
    action: string | null;
    args: string[] | null;
    input: string | null;
    inputTruncated: boolean;
    output: string | null;
    outputTruncated: boolean;
    error: string | null;
    msgSender: string | null;
    privileged: boolean;
    privilegedWrapper: boolean;
  }[] = [];
  let truncated = false;
  const push = (step: Omit<(typeof steps)[number], "order">) => {
    if (steps.length >= MAX_TRACE_FRAMES) {
      truncated = true;
      return;
    }
    steps.push({ order: steps.length, ...step });
  };
  const walk = (frame: TraceFrame, depth: number, inheritedSender: string | null) => {
    if (truncated) return;
    const creation = frame.type.toUpperCase() === "CREATE" || frame.type.toUpperCase() === "CREATE2";
    const selector = !creation && frame.input.length >= 10 ? frame.input.slice(0, 10).toLowerCase() : null;
    const before = steps.length;
    const kind = frame.type.toUpperCase();
    const delegated = kind === "DELEGATECALL" || kind === "CALLCODE";
    const msgSender = delegated ? inheritedSender : frame.from;
    const cappedInput = frame.input.length <= 514 ? frame.input : frame.input.slice(0, 514);
    const cappedOutput = frame.output == null || frame.output.length <= 514 ? frame.output : frame.output.slice(0, 514);
    push({
      depth,
      type: frame.type,
      from: frame.from,
      to: frame.to,
      storageContext: delegated ? frame.from : frame.to,
      msgSender,
      privileged: delegated || (selector != null && PRIVILEGED_SELECTORS.has(selector)),
      privilegedWrapper: delegated,
      selector,
      action: creation ? "constructor" : selector ? ORDERED_ACTIONS.get(selector) ?? null : null,
      args: null,
      input: cappedInput,
      inputTruncated: frame.input.length > 514,
      output: cappedOutput,
      outputTruncated: (frame.output?.length ?? 0) > 514,
      error: frame.error,
    });
    const recorded = steps[before];
    if (steps.length === before + 1 && recorded?.action?.includes("(") && frame.input.length >= 10) {
      recorded.args = decodeKnownArgs(recorded.action, frame.input);
    }
    for (const log of frame.logs) {
      const action = log.topics[0]?.toLowerCase() === APPROVAL_TOPIC
        ? "Approval(address,address,uint256)"
        : log.topics[0]?.toLowerCase() === TRANSFER_TOPIC
          ? "Transfer(address,address,uint256)"
          : null;
      if (!action) continue;
      push({
        depth,
        type: "LOG",
        from: null,
        to: log.address,
        storageContext: null,
        selector: null,
        action,
        args: null,
        input: null,
        inputTruncated: false,
        output: null,
        outputTruncated: false,
        error: null,
        msgSender: null,
        privileged: false,
        privilegedWrapper: false,
      });
    }
    for (const child of frame.calls) walk(child, depth + 1, msgSender);
  };
  walk(root, 0, root.from);
  if (transactionLogs) {
    for (const log of transactionLogs) {
      const action = log.topics[0]?.toLowerCase() === APPROVAL_TOPIC
        ? "Approval(address,address,uint256)"
        : log.topics[0]?.toLowerCase() === TRANSFER_TOPIC
          ? "Transfer(address,address,uint256)"
          : null;
      if (!action) continue;
      push({
        depth: null,
        type: "LOG",
        from: null,
        to: log.address,
        storageContext: null,
        selector: null,
        action,
        args: null,
        input: null,
        inputTruncated: false,
        output: null,
        outputTruncated: false,
        error: null,
        msgSender: null,
        privileged: false,
        privilegedWrapper: false,
      });
    }
  }
  return { steps, truncated };
}

const CALLBACK_ACTION = /^(uniswapV2Call|uniswapV3SwapCallback|pancakeCall|algebraSwapCallback|receiveFlashLoan)/;

function calldataWords(input: string | null) {
  if (!input || input === "0x") return { words: [] as string[], complete: true };
  const body = input.startsWith("0x") ? input.slice(10) : input.slice(8);
  const words: string[] = [];
  for (let index = 0; index + 64 <= body.length && words.length < 16; index += 64) words.push(`0x${body.slice(index, index + 64)}`);
  return { words, complete: body.length <= 16 * 64 && body.length % 64 === 0 };
}

export function decodeTraceCalls(root: TraceFrame) {
  const calls: {
    depth: number;
    type: string;
    from: string | null;
    to: string | null;
    value: string | null;
    selector: string | null;
    signature: string | null;
    known: boolean;
    args: string[] | null;
    words: string[] | null;
    wordsComplete: boolean;
    error: string | null;
  }[] = [];
  const callbackChains: { depth: number; parentSelector: string | null; parentTo: string | null; callback: string; callbackTo: string | null; error: string | null }[] = [];
  let truncated = false;
  const walk = (frame: TraceFrame, depth: number, parent: { selector: string | null; to: string | null } | null) => {
    if (calls.length >= 200) {
      truncated = true;
      return;
    }
    const creation = frame.type.toUpperCase() === "CREATE" || frame.type.toUpperCase() === "CREATE2";
    const selector = !creation && frame.input.length >= 10 ? frame.input.slice(0, 10).toLowerCase() : null;
    const signature = creation ? "constructor" : selector ? ORDERED_ACTIONS.get(selector) ?? null : null;
    const known = signature != null;
    const decoded = known ? { words: [] as string[], complete: true } : calldataWords(frame.input);
    calls.push({
      depth,
      type: frame.type,
      from: frame.from,
      to: frame.to,
      value: frame.value,
      selector,
      signature,
      known,
      args: known && signature.includes("(") ? decodeKnownArgs(signature, frame.input) : null,
      words: known ? null : decoded.words,
      wordsComplete: known ? true : decoded.complete,
      error: frame.error,
    });
    if (signature && CALLBACK_ACTION.test(signature)) {
      callbackChains.push({ depth, parentSelector: parent?.selector ?? null, parentTo: parent?.to ?? null, callback: signature, callbackTo: frame.to, error: frame.error });
    }
    for (const child of frame.calls) walk(child, depth + 1, { selector, to: frame.to });
  };
  walk(root, 0, null);
  return { calls, callbackChains: callbackChains.slice(0, 32), truncated, unknownNamed: false as const };
}

export function classifyArchiveRead(available: boolean, detail: string | null): "available" | "pruned" | "unsupported" | "absent" | "unavailable" {
  if (available) return "available";
  const text = detail ?? "";
  if (/method not found|does not exist|not supported|personal token|is not available/i.test(text)) return "unsupported";
  if (/missing trie|pruned|historical state|header not found|unknown block/i.test(text)) return "pruned";
  if (/no transaction found|returned no result/i.test(text)) return "absent";
  return "unavailable";
}

export function summarizeFundDefund(root: TraceFrame) {
  const calls = traceExecution(root, null).steps.filter((step) =>
    step.action === "fund()" || step.action?.startsWith("fund(") || step.action === "defund()" || step.action?.startsWith("defund("),
  );
  const sequence = calls.slice(0, 64).map((step) => ({
    action: step.action,
    error: step.error,
    reverted: step.error != null,
  }));
  const executed = sequence
    .filter((step) => !step.reverted)
    .map((step) => (step.action?.startsWith("defund") ? "defund" : "fund"));
  const fundAt = executed.indexOf("fund");
  const defundAt = executed.indexOf("defund");
  return {
    fund: executed.filter((name) => name === "fund").length,
    defund: executed.filter((name) => name === "defund").length,
    fundBeforeDefund: fundAt !== -1 && defundAt > fundAt,
    sequence,
    sequenceTruncated: calls.length > 64,
  };
}

export function recognizeShareCalls(root: TraceFrame) {
  const found = new Map<string, {
    name: string;
    selector: string;
    count: number;
    executed: number;
    frames: { depth: number; type: string; from: string | null; to: string | null; error: string | null }[];
  }>();
  walkFrames(root, 0, (frame, depth) => {
    if (frame.input.length < 10) return;
    const selector = frame.input.slice(0, 10).toLowerCase();
    const name = SHARE_CALLS.get(selector);
    if (!name) return;
    const row = found.get(selector) ?? { name, selector, count: 0, executed: 0, frames: [] };
    row.count += 1;
    if (frame.error == null) row.executed += 1;
    if (row.frames.length < 20) {
      row.frames.push({ depth, type: frame.type, from: frame.from, to: frame.to, error: frame.error });
    }
    found.set(selector, row);
  });
  return [...found.values()];
}

export function analyzeAssetShareQuotes(input: {
  assets: bigint;
  shares: bigint;
  totalAssets: bigint | null;
  totalSupply: bigint | null;
  convertToShares: bigint | null;
  convertToAssets: bigint | null;
  assetsFromConvertedShares: bigint | null;
  sharesFromConvertedAssets: bigint | null;
  previewDeposit: bigint | null;
  assetsFromDepositPreview: bigint | null;
  previewRedeem: bigint | null;
  previewMint: bigint | null;
  previewWithdraw: bigint | null;
  sharesForOneAssetUnit: bigint | null;
}) {
  const findings: { check: string; input: string; output: string; surplus: string }[] = [];
  const gain = (check: string, amountIn: bigint, amountOut: bigint | null) => {
    if (amountOut == null || amountOut <= amountIn) return;
    findings.push({
      check,
      input: amountIn.toString(),
      output: amountOut.toString(),
      surplus: (amountOut - amountIn).toString(),
    });
  };
  const cheaper = (check: string, fair: bigint | null, paid: bigint | null) => {
    if (fair == null || paid == null || paid >= fair) return;
    findings.push({
      check,
      input: fair.toString(),
      output: paid.toString(),
      surplus: (fair - paid).toString(),
    });
  };
  gain("assetsRoundTrip", input.assets, input.assetsFromConvertedShares);
  gain("sharesRoundTrip", input.shares, input.sharesFromConvertedAssets);
  gain("depositThenAssets", input.assets, input.assetsFromDepositPreview);
  if (input.previewRedeem != null && input.convertToAssets != null && input.previewRedeem > input.convertToAssets) {
    findings.push({
      check: "redeemAboveConvert",
      input: input.convertToAssets.toString(),
      output: input.previewRedeem.toString(),
      surplus: (input.previewRedeem - input.convertToAssets).toString(),
    });
  }
  cheaper("mintCostsLessThanAssets", input.convertToAssets, input.previewMint);
  cheaper("withdrawBurnsFewerShares", input.convertToShares, input.previewWithdraw);
  const emptySupply = input.totalSupply === 0n;
  return {
    profitable: findings.length > 0,
    findings,
    inflation: {
      emptySupply,
      donatedAssets: emptySupply && input.totalAssets != null && input.totalAssets > 0n,
      oneUnitBuysZeroShares: input.sharesForOneAssetUnit === 0n && input.totalSupply != null && input.totalSupply > 0n,
    },
  };
}

export function normalizeSelector(signatureOrSelector: string): string {
  const value = signatureOrSelector.trim().toLowerCase();
  if (/^0x[0-9a-f]{8}$/.test(value)) return value;
  throw new Error(`Not a 4-byte selector: ${signatureOrSelector}`);
}

export function collectActions(root: TraceFrame, selectors: { name: string; selector: string }[]) {
  const wanted = selectors.map((item) => ({ ...item, selector: item.selector.toLowerCase(), frames: [] as { depth: number; type: string; from: string | null; to: string | null; error: string | null }[] }));
  const seen = new Map<string, number>();
  walkFrames(root, 0, (frame, depth) => {
    if (frame.input.length < 10) return;
    const selector = frame.input.slice(0, 10).toLowerCase();
    seen.set(selector, (seen.get(selector) ?? 0) + 1);
    const match = wanted.find((item) => item.selector === selector);
    if (!match || match.frames.length >= 20) return;
    match.frames.push({ depth, type: frame.type, from: frame.from, to: frame.to, error: frame.error });
  });
  const actions = wanted.map((item) => ({
    name: item.name,
    selector: item.selector,
    count: item.frames.length,
    executed: item.frames.filter((frame) => frame.error == null).length,
    frames: item.frames,
  }));
  return {
    combined: actions.length >= 2 && actions.every((action) => action.executed > 0),
    actions,
    selectorsSeen: [...seen.entries()].slice(0, 32).map(([selector, count]) => ({ selector, count })),
  };
}

function bytes32(value: string): string | null {
  const hex = value.startsWith("0x") ? value.slice(2) : value;
  if (!/^[0-9a-fA-F]+$/.test(hex) || hex.length > 64) return null;
  return `0x${hex.padStart(64, "0")}`;
}

function creationKind(frame: TraceFrame): "CREATE" | "CREATE2" | null {
  const type = frame.type.toUpperCase();
  if (type === "CREATE2") return "CREATE2";
  if (type === "CREATE" && frame.salt) return "CREATE2";
  if (type === "CREATE") return "CREATE";
  return null;
}

export function collectCreates(root: TraceFrame) {
  const creates: {
    type: "CREATE" | "CREATE2";
    from: string | null;
    address: string | null;
    salt: string | null;
    initCodeHash: string | null;
    addressMatches: boolean | null;
    value: string | null;
    error: string | null;
  }[] = [];
  walkFrames(root, 0, (frame) => {
    const kind = creationKind(frame);
    if (!kind || creates.length >= 50) return;
    const salt = frame.salt ? bytes32(frame.salt) : null;
    const initCodeHash = frame.input && frame.input !== "0x" ? keccak256(frame.input) : null;
    let addressMatches: boolean | null = null;
    if (kind === "CREATE2" && frame.from && salt && initCodeHash && frame.to) {
      try {
        const computed = getCreate2Address(frame.from, salt, initCodeHash);
        addressMatches = computed.toLowerCase() === frame.to.toLowerCase();
      } catch {
        addressMatches = null;
      }
    }
    creates.push({
      type: kind,
      from: frame.from,
      address: frame.to,
      salt,
      initCodeHash,
      addressMatches,
      value: frame.value,
      error: frame.error,
    });
  });
  return { creates };
}

const MAX_INIT_CODE_CHARS = 8_000;

export function collectCreate2(root: TraceFrame) {
  const creates: {
    deployer: string | null;
    address: string | null;
    salt: string | null;
    initCode: string;
    initCodeBytes: number;
    initCodeTruncated: boolean;
    initCodeHash: string | null;
    addressMatches: boolean | null;
    error: string | null;
    constructorCalls: { depth: number; type: string; to: string | null; selector: string | null; error: string | null }[];
  }[] = [];
  walkFrames(root, 0, (frame) => {
    if (creationKind(frame) !== "CREATE2" || creates.length >= 20) return;
    const salt = frame.salt ? bytes32(frame.salt) : null;
    const initCode = frame.input && frame.input !== "0x" ? frame.input : "0x";
    const initCodeHash = initCode !== "0x" ? keccak256(initCode) : null;
    let addressMatches: boolean | null = null;
    if (frame.from && salt && initCodeHash && frame.to) {
      try {
        addressMatches = getCreate2Address(frame.from, salt, initCodeHash).toLowerCase() === frame.to.toLowerCase();
      } catch {
        addressMatches = null;
      }
    }
    const constructorCalls: { depth: number; type: string; to: string | null; selector: string | null; error: string | null }[] = [];
    const walkCalls = (child: TraceFrame, depth: number) => {
      if (constructorCalls.length >= 32) return;
      const nestedCreate = child.type.toUpperCase() === "CREATE" || child.type.toUpperCase() === "CREATE2";
      constructorCalls.push({
        depth,
        type: child.type,
        to: child.to,
        selector: !nestedCreate && child.input.length >= 10 ? child.input.slice(0, 10).toLowerCase() : null,
        error: child.error,
      });
      for (const nested of child.calls) walkCalls(nested, depth + 1);
    };
    for (const child of frame.calls) walkCalls(child, 1);
    creates.push({
      deployer: frame.from,
      address: frame.to,
      salt,
      initCode: initCode.length <= MAX_INIT_CODE_CHARS ? initCode : initCode.slice(0, MAX_INIT_CODE_CHARS),
      initCodeBytes: initCode === "0x" ? 0 : (initCode.length - 2) / 2,
      initCodeTruncated: initCode.length > MAX_INIT_CODE_CHARS,
      initCodeHash,
      addressMatches,
      error: frame.error,
      constructorCalls,
    });
  });
  return { creates };
}

export function creationForAddress(root: TraceFrame, address: string) {
  const target = address.toLowerCase();
  let found: {
    type: "CREATE" | "CREATE2";
    deployer: string | null;
    initCode: string;
    initCodeBytes: number;
    initCodeTruncated: boolean;
    constructorCalls: { depth: number; type: string; to: string | null; selector: string | null; error: string | null }[];
  } | null = null;
  walkFrames(root, 0, (frame) => {
    if (found || frame.to?.toLowerCase() !== target) return;
    const kind = creationKind(frame);
    if (!kind) return;
    const initCode = frame.input && frame.input !== "0x" ? frame.input : "0x";
    const constructorCalls: { depth: number; type: string; to: string | null; selector: string | null; error: string | null }[] = [];
    const walkCalls = (child: TraceFrame, depth: number) => {
      if (constructorCalls.length >= 32) return;
      const nestedCreate = child.type.toUpperCase() === "CREATE" || child.type.toUpperCase() === "CREATE2";
      constructorCalls.push({
        depth,
        type: child.type,
        to: child.to,
        selector: !nestedCreate && child.input.length >= 10 ? child.input.slice(0, 10).toLowerCase() : null,
        error: child.error,
      });
      for (const nested of child.calls) walkCalls(nested, depth + 1);
    };
    for (const child of frame.calls) walkCalls(child, 1);
    found = {
      type: kind,
      deployer: frame.from,
      initCode: initCode.length <= MAX_INIT_CODE_CHARS ? initCode : initCode.slice(0, MAX_INIT_CODE_CHARS),
      initCodeBytes: initCode === "0x" ? 0 : (initCode.length - 2) / 2,
      initCodeTruncated: initCode.length > MAX_INIT_CODE_CHARS,
      constructorCalls,
    };
  });
  return found;
}

function topicAddress(topic: string): string | null {
  if (!/^0x[0-9a-fA-F]{64}$/.test(topic)) return null;
  return `0x${topic.slice(26).toLowerCase()}`;
}

const ZERO_ADDRESS = "0x0000000000000000000000000000000000000000";
const SWAP_EVENT_TOPICS = new Set([
  id("Swap(address,uint256,uint256,uint256,uint256,address)").toLowerCase(),
  id("Swap(address,address,int256,int256,uint160,uint128,int24)").toLowerCase(),
]);

export function classifyTokenLogs(logs: { address: string; topics: string[]; data: string; logIndex?: number | null }[]) {
  const mints: { token: string; to: string | null; amount: string; logIndex: number | null }[] = [];
  const burns: { token: string; from: string | null; amount: string; logIndex: number | null }[] = [];
  const transfers: { token: string; from: string | null; to: string | null; amount: string; logIndex: number | null }[] = [];
  const settlements: { token: string; kind: "swap"; logIndex: number | null }[] = [];
  for (const log of logs) {
    const topic0 = log.topics[0]?.toLowerCase();
    const logIndex = log.logIndex ?? null;
    if (topic0 && SWAP_EVENT_TOPICS.has(topic0)) {
      settlements.push({ token: log.address.toLowerCase(), kind: "swap", logIndex });
      continue;
    }
    if (topic0 !== TRANSFER_TOPIC || log.topics.length < 3) continue;
    let amount: bigint;
    try {
      amount = BigInt(log.data);
    } catch {
      continue;
    }
    const from = topicAddress(log.topics[1] ?? "");
    const to = topicAddress(log.topics[2] ?? "");
    const row = { token: log.address.toLowerCase(), from, to, amount: amount.toString(), logIndex };
    if (from === ZERO_ADDRESS) mints.push({ token: row.token, to, amount: row.amount, logIndex });
    else if (to === ZERO_ADDRESS) burns.push({ token: row.token, from, amount: row.amount, logIndex });
    else transfers.push(row);
  }
  return { mints, burns, transfers, settlements };
}

export function listTokenTransfers(logs: { address: string; topics: string[]; data: string; logIndex?: number | null }[]) {
  const classified = classifyTokenLogs(logs);
  const movements = [
    ...classified.mints.map((row) => ({ kind: "mint" as const, token: row.token, from: ZERO_ADDRESS, to: row.to, amount: row.amount, logIndex: row.logIndex })),
    ...classified.burns.map((row) => ({ kind: "burn" as const, token: row.token, from: row.from, to: ZERO_ADDRESS, amount: row.amount, logIndex: row.logIndex })),
    ...classified.transfers.map((row) => ({ kind: "transfer" as const, token: row.token, from: row.from, to: row.to, amount: row.amount, logIndex: row.logIndex })),
  ].sort((left, right) => (left.logIndex ?? 0) - (right.logIndex ?? 0));
  const assets = [...new Set(movements.map((row) => row.token))];
  const recipients = [...new Set(movements.map((row) => row.to).filter((to): to is string => to != null && to !== ZERO_ADDRESS))];
  return { movements, assets, recipients };
}

export function tokenFlows(logs: { address: string; topics: string[]; data: string; logIndex?: number | null }[]) {
  const listed = listTokenTransfers(logs);
  const accounting = tokenAccounting(logs);
  const holders = new Map<string, { address: string; net: string }[]>();
  for (const row of accounting.tokenBalanceChanges) {
    const rows = holders.get(row.token) ?? [];
    rows.push({ address: row.address, net: row.net });
    holders.set(row.token, rows);
  }
  const supply = new Map(accounting.supplyChanges.map((row) => [row.token, row.delta]));
  const assets = [...new Set([...holders.keys(), ...supply.keys()])].slice(0, 32).map((token) => {
    const rows = (holders.get(token) ?? []).slice(0, 32);
    return {
      token,
      supplyDelta: supply.get(token) ?? "0",
      holders: rows,
      positiveNet: rows.reduce((sum, row) => {
        const net = BigInt(row.net);
        return net > 0n ? sum + net : sum;
      }, 0n).toString(),
    };
  });
  const running = new Map<string, bigint>();
  const ordered = listed.movements.slice(0, 64).map((step) => {
    const key = (address: string | null) => address ? `${step.token}|${address}` : null;
    const fromKey = key(step.from);
    const toKey = key(step.to);
    if (fromKey) running.set(fromKey, (running.get(fromKey) ?? 0n) - BigInt(step.amount));
    if (toKey) running.set(toKey, (running.get(toKey) ?? 0n) + BigInt(step.amount));
    return {
      token: step.token,
      from: step.from,
      to: step.to,
      amount: step.amount,
      logIndex: step.logIndex,
      fromNet: fromKey ? running.get(fromKey)?.toString() ?? null : null,
      toNet: toKey ? running.get(toKey)?.toString() ?? null : null,
    };
  });
  const cycles: { token: string; accounts: string[]; amounts: string[] }[] = [];
  for (let start = 0; start < listed.movements.length && cycles.length < 8; start += 1) {
    const origin = listed.movements[start].from;
    const token = listed.movements[start].token;
    if (!origin) continue;
    let cursor = origin;
    const path: { to: string | null; amount: string }[] = [];
    for (let index = start; index < listed.movements.length && path.length < 6; index += 1) {
      const step = listed.movements[index];
      if (step.token !== token || step.from !== cursor || step.to == null) continue;
      path.push({ to: step.to, amount: step.amount });
      cursor = step.to;
      if (cursor === origin && path.length >= 2) {
        cycles.push({ token, accounts: [origin, ...path.map((step) => step.to ?? origin)], amounts: path.map((step) => step.amount) });
        break;
      }
    }
  }
  return { assets, ordered, cycles, callDepthKnown: false as const };
}

export function roundTripPayouts(logs: { address: string; topics: string[]; data: string; logIndex?: number | null }[]) {
  const trips = tokenFlows(logs).cycles.map((cycle) => {
    const sent = BigInt(cycle.amounts[0] ?? "0");
    const received = BigInt(cycle.amounts[cycle.amounts.length - 1] ?? "0");
    const payout = received - sent;
    return {
      token: cycle.token,
      origin: cycle.accounts[0] ?? null,
      sent: sent.toString(),
      received: received.toString(),
      payout: payout.toString(),
      positive: payout > 0n,
    };
  });
  return {
    trips,
    positivePayout: trips.some((trip) => trip.positive),
    cumulativePayout: trips.reduce((sum, trip) => sum + BigInt(trip.payout), 0n).toString(),
    callDepthKnown: false as const,
  };
}

export function tokenAccounting(logs: { address: string; topics: string[]; data: string; logIndex?: number | null }[]) {
  const nets = new Map<string, bigint>();
  const supply = new Map<string, bigint>();
  const add = (token: string, address: string | null, delta: bigint) => {
    if (!address || address === ZERO_ADDRESS) return;
    const key = `${token}|${address}`;
    nets.set(key, (nets.get(key) ?? 0n) + delta);
  };
  for (const row of listTokenTransfers(logs).movements) {
    const amount = BigInt(row.amount);
    if (row.kind === "mint") {
      add(row.token, row.to, amount);
      supply.set(row.token, (supply.get(row.token) ?? 0n) + amount);
    } else if (row.kind === "burn") {
      add(row.token, row.from, -amount);
      supply.set(row.token, (supply.get(row.token) ?? 0n) - amount);
    } else {
      add(row.token, row.from, -amount);
      add(row.token, row.to, amount);
    }
  }
  return {
    tokenBalanceChanges: [...nets.entries()].slice(0, 200).map(([key, net]) => {
      const [token, address] = key.split("|");
      return { token, address, net: net.toString() };
    }),
    supplyChanges: [...supply.entries()].map(([token, delta]) => ({ token, delta: delta.toString() })),
  };
}

function storageWord(value: string | null): bigint | null {
  if (value == null || value === "") return null;
  try {
    return BigInt(value);
  } catch {
    return null;
  }
}

export function storageSupplyConservation(
  changes: { address: string; storage: { slot: string; before: string | null; after: string | null }[] }[],
  logs: { address: string; topics: string[]; data: string; logIndex?: number | null }[],
) {
  const accounting = tokenAccounting(logs);
  const tokens = [...new Set([
    ...accounting.supplyChanges.map((row) => row.token),
    ...accounting.tokenBalanceChanges.map((row) => row.token),
  ])].slice(0, 32);
  const rows = tokens.map((token) => {
    const supplyDelta = BigInt(accounting.supplyChanges.find((row) => row.token === token)?.delta ?? "0");
    const change = changes.find((row) => row.address.toLowerCase() === token);
    const writes = (change?.storage ?? []).slice(0, 16).map((slot) => {
      const before = storageWord(slot.before);
      const after = storageWord(slot.after);
      const delta = before != null && after != null ? after - before : null;
      return {
        slot: slot.slot,
        before: before?.toString() ?? null,
        after: after?.toString() ?? null,
        delta: delta?.toString() ?? null,
        matchesSupply: delta === supplyDelta && supplyDelta !== 0n,
      };
    });
    const matches = writes.filter((row) => row.matchesSupply).length;
    const supplyWrite = change == null
      ? "unobserved" as const
      : supplyDelta === 0n
        ? "unchanged" as const
        : matches === 1
          ? "matched" as const
          : matches > 1
            ? "ambiguous" as const
            : "missing" as const;
    return {
      token,
      supplyDelta: supplyDelta.toString(),
      supplyWrite,
      conserved: supplyWrite === "matched" || supplyWrite === "unchanged" ? true : supplyWrite === "missing" ? false : null,
      storageProven: supplyWrite === "matched",
      writes,
    };
  });
  return { balanceSlotsDecoded: false as const, violated: rows.some((row) => row.conserved === false), tokens: rows };
}

export function accountingStores(
  changes: { address: string; storage: { slot: string; before: string | null; after: string | null }[] }[],
  supplyChanges: { token: string; delta: string }[],
) {
  const supply = new Map(supplyChanges.map((row) => [row.token.toLowerCase(), BigInt(row.delta)]));
  const sstores: { address: string; slot: string; before: string | null; after: string | null; delta: string | null; label: "supply-candidate" | "unlabeled" }[] = [];
  let truncated = false;
  for (const change of changes) {
    const address = change.address.toLowerCase();
    const expected = supply.get(address);
    for (const slot of change.storage) {
      if (sstores.length >= 128) {
        truncated = true;
        break;
      }
      const before = storageWord(slot.before);
      const after = storageWord(slot.after);
      const delta = before != null && after != null ? after - before : null;
      sstores.push({
        address,
        slot: slot.slot,
        before: before?.toString() ?? null,
        after: after?.toString() ?? null,
        delta: delta?.toString() ?? null,
        label: expected != null && expected !== 0n && delta === expected ? "supply-candidate" : "unlabeled",
      });
    }
  }
  return { balanceSlotsDecoded: false as const, allowanceSlotsDecoded: false as const, truncated, sstores };
}

const KNOWN_EVENT_IFACE = new Interface([
  "event Transfer(address indexed from, address indexed to, uint256 value)",
  "event Approval(address indexed owner, address indexed spender, uint256 value)",
  "event Swap(address indexed sender, uint256 amount0In, uint256 amount1In, uint256 amount0Out, uint256 amount1Out, address indexed to)",
  "event Swap(address indexed sender, address indexed recipient, int256 amount0, int256 amount1, uint160 sqrtPriceX96, uint128 liquidity, int24 tick)",
]);

const FLASH_IFACE = new Interface([
  "event Flash(address indexed sender, address indexed recipient, uint256 amount0, uint256 amount1, uint256 paid0, uint256 paid1)",
  "event FlashLoan(address indexed target, address indexed initiator, address indexed asset, uint256 amount, uint8 interestRateMode, uint256 premium, uint16 referralCode)",
  "event FlashLoan(address indexed target, address indexed initiator, address indexed asset, uint256 amount, uint256 premium, uint16 referralCode)",
  "event FlashLoan(address indexed recipient, address indexed token, uint256 amount, uint256 feeAmount)",
  "event FlashLoan(address indexed initiator, address indexed receiver, address indexed token, uint256 amount, uint256 fee)",
]);

export function pageTransactionLogs(
  logs: { address: string; topics: string[]; data: string; logIndex?: number | null }[],
  offset: number,
  limit: number,
) {
  const start = Math.max(0, offset);
  const size = Math.min(Math.max(limit, 1), 200);
  const page = logs.slice(start, start + size);
  return {
    total: logs.length,
    offset: start,
    limit: size,
    nextOffset: start + page.length < logs.length ? start + page.length : null,
    logs: page.map((log) => {
      let event: string | null = null;
      let args: string[] | null = null;
      try {
        const parsed = KNOWN_EVENT_IFACE.parseLog({ topics: log.topics, data: log.data });
        if (parsed) {
          event = parsed.signature;
          args = Array.from(parsed.args).slice(0, 12).map((value) => abiText(value));
        }
      } catch {
        event = null;
      }
      return { address: log.address, topics: log.topics, data: log.data, logIndex: log.logIndex ?? null, event, args };
    }),
  };
}

export function actionOrder(steps: { order: number; action: string | null; error: string | null }[], names: string[]) {
  const called = (action: string) => action.slice(0, action.includes("(") ? action.indexOf("(") : undefined);
  const found = names.map((name) => {
    const hits = steps.filter((step) => step.action != null && called(step.action) === name);
    const executed = hits.find((step) => step.error == null) ?? null;
    return { name, executed: executed != null, order: executed?.order ?? null, reverted: hits.length > 0 && executed == null };
  });
  const present = found.filter((row) => row.order != null);
  let inOrder: boolean | null = present.length === 0 ? null : true;
  let previous = -1;
  for (const row of present) {
    if (row.order != null && row.order < previous) inOrder = false;
    if (row.order != null) previous = row.order;
  }
  return { requested: names, found, inOrder, complete: present.length === names.length && inOrder === true };
}

function flashProtocol(signature: string): "uniswap-v3" | "aave-v3" | "aave-v2" | "balancer" | "erc3156" {
  if (signature.startsWith("Flash(")) return "uniswap-v3";
  if (signature.includes("interestRateMode")) return "aave-v3";
  if (signature.includes("feeAmount")) return "balancer";
  if (signature.includes("receiver")) return "erc3156";
  return "aave-v2";
}

function transferBack(logs: { address: string; topics: string[]; data: string; logIndex?: number | null }[], pool: string, token: string, after: number, owed: bigint) {
  let paid = 0n;
  for (const log of logs) {
    if ((log.logIndex ?? 0) <= after) continue;
    if (log.address.toLowerCase() !== token || log.topics[0]?.toLowerCase() !== TRANSFER_TOPIC) continue;
    if (topicAddress(log.topics[2] ?? "") !== pool) continue;
    try {
      paid += BigInt(log.data);
    } catch {
      continue;
    }
  }
  return paid >= owed;
}

export function assetDeltas(input: {
  logs: { address: string; topics: string[]; data: string; logIndex?: number | null }[];
  native: { address: string; delta: string }[];
  pools?: string[];
  beneficiaries?: string[];
}) {
  const accounting = tokenAccounting(input.logs);
  const pools = new Set((input.pools ?? []).map((address) => address.toLowerCase()));
  const flashLoans: {
    protocol: string;
    pool: string;
    token: string | null;
    amount: string | null;
    fee: string | null;
    amount0: string | null;
    amount1: string | null;
    paid0: string | null;
    paid1: string | null;
    repaid: boolean | null;
    logIndex: number | null;
  }[] = [];
  input.logs.forEach((log, index) => {
    if (flashLoans.length >= 32) return;
    try {
      const parsed = FLASH_IFACE.parseLog({ topics: log.topics, data: log.data });
      if (!parsed) return;
      const pool = log.address.toLowerCase();
      pools.add(pool);
      const protocol = flashProtocol(parsed.signature);
      const logIndex = log.logIndex ?? index;
      if (protocol === "uniswap-v3") {
        const amount0 = parsed.args.amount0 as bigint;
        const amount1 = parsed.args.amount1 as bigint;
        const paid0 = parsed.args.paid0 as bigint;
        const paid1 = parsed.args.paid1 as bigint;
        flashLoans.push({
          protocol,
          pool,
          token: null,
          amount: null,
          fee: null,
          amount0: amount0.toString(),
          amount1: amount1.toString(),
          paid0: paid0.toString(),
          paid1: paid1.toString(),
          repaid: paid0 >= amount0 && paid1 >= amount1,
          logIndex,
        });
        return;
      }
      const token = String(parsed.args.asset ?? parsed.args.token).toLowerCase();
      const amount = parsed.args.amount as bigint;
      const fee = (parsed.args.premium ?? parsed.args.feeAmount ?? parsed.args.fee ?? 0n) as bigint;
      flashLoans.push({
        protocol,
        pool,
        token,
        amount: amount.toString(),
        fee: fee.toString(),
        amount0: null,
        amount1: null,
        paid0: null,
        paid1: null,
        repaid: transferBack(input.logs, pool, token, logIndex, amount + fee),
        logIndex,
      });
    } catch {
      return;
    }
  });
  const poolLosses = accounting.tokenBalanceChanges.filter((row) => pools.has(row.address) && BigInt(row.net) < 0n).slice(0, 64);
  const beneficiaries = input.beneficiaries?.map((address) => address.toLowerCase()) ?? null;
  const proceeds = beneficiaries == null ? null : beneficiaries.map((address) => ({
    address,
    native: input.native.filter((row) => row.address.toLowerCase() === address).reduce((sum, row) => sum + BigInt(row.delta), 0n).toString(),
    tokens: accounting.tokenBalanceChanges.filter((row) => row.address === address && BigInt(row.net) > 0n),
  }));
  return {
    movements: listTokenTransfers(input.logs).movements,
    flashLoans,
    poolLosses,
    proceeds,
    ...accounting,
  };
}

const WRAP_DEPOSIT_TOPIC = id("Deposit(address,uint256)").toLowerCase();
const WRAP_WITHDRAW_TOPIC = id("Withdrawal(address,uint256)").toLowerCase();

export function tokenBalanceDeltas(input: {
  logs: { address: string; topics: string[]; data: string; logIndex?: number | null }[];
  txTo: string | null;
  txValue: string | null;
  nativeNets: { address: string; net: string }[];
}) {
  const accounting = tokenAccounting(input.logs);
  const conversions: { kind: "wrap" | "unwrap"; wrapper: string; account: string | null; amount: string; native: string; nativeSource: "transaction-value" | "trace" | "unobserved" }[] = [];
  for (const log of input.logs) {
    if (conversions.length >= 32) break;
    const topic = log.topics[0]?.toLowerCase();
    if (topic !== WRAP_DEPOSIT_TOPIC && topic !== WRAP_WITHDRAW_TOPIC) continue;
    let amount: bigint;
    try {
      amount = BigInt(log.data);
    } catch {
      continue;
    }
    const wrapper = log.address.toLowerCase();
    const account = topicAddress(log.topics[1] ?? "");
    const wrap = topic === WRAP_DEPOSIT_TOPIC;
    const nativeNet = input.nativeNets.find((row) => row.address.toLowerCase() === wrapper);
    const valueMatches = wrap && input.txTo?.toLowerCase() === wrapper && input.txValue != null && BigInt(input.txValue) === amount;
    const traceMatches = nativeNet != null && BigInt(nativeNet.net) === (wrap ? -amount : amount);
    conversions.push({
      kind: wrap ? "wrap" : "unwrap",
      wrapper,
      account,
      amount: amount.toString(),
      native: (wrap ? -amount : amount).toString(),
      nativeSource: valueMatches ? "transaction-value" : traceMatches ? "trace" : "unobserved",
    });
  }
  return { conversions, ...accounting };
}

function asWei(value: string | undefined): bigint {
  if (value == null || value === "") return 0n;
  try {
    return value.startsWith("0x") || value.startsWith("0X") ? BigInt(value) : BigInt(value);
  } catch {
    return 0n;
  }
}

export function bundleProfitability(
  calls: { from?: string; value?: string }[],
  logs: { address: string; topics: string[]; data: string; logIndex?: number | null }[],
) {
  const watchers = [...new Set(calls.map((call) => call.from?.toLowerCase()).filter((account): account is string => Boolean(account)))];
  const accounting = tokenAccounting(logs);
  const positions = watchers.map((account) => {
    const nativeSpent = calls.reduce((sum, call) => (
      call.from?.toLowerCase() === account ? sum + asWei(call.value) : sum
    ), 0n);
    const tokens = accounting.tokenBalanceChanges.filter((row) => row.address === account);
    return {
      account,
      nativeSpent: nativeSpent.toString(),
      tokens,
      gained: tokens.some((row) => BigInt(row.net) > 0n),
    };
  });
  return {
    localFork: false,
    attributable: watchers.length > 0,
    profitable: watchers.length === 0 ? null : positions.some((row) => row.gained),
    positions,
  };
}

const EIP1167_PATTERN = /363d3d373d3d3d363d73([0-9a-f]{40})5af43d82803e903d91602b57fd5bf3/;

export function minimalProxyTarget(bytecode: string): string | null {
  const match = bytecode.toLowerCase().match(EIP1167_PATTERN);
  return match ? `0x${match[1]}` : null;
}

export function staticDelegateTargets(bytecode: string): string[] {
  const code = bytecode.toLowerCase().replace(/^0x/, "");
  if (code.length % 2 !== 0) return [];
  const found: string[] = [];
  const seen = new Set<string>();
  let pending: string | null = null;
  let index = 0;
  while (index < code.length) {
    const op = Number.parseInt(code.slice(index, index + 2), 16);
    if (Number.isNaN(op)) break;
    index += 2;
    if (op >= 0x60 && op <= 0x7f) {
      const size = op - 0x5f;
      const data = code.slice(index, index + size * 2);
      if (data.length !== size * 2) break;
      index += size * 2;
      pending = op === 0x73 ? `0x${data}` : null;
      continue;
    }
    if (op === 0xf4 && pending && !seen.has(pending)) {
      seen.add(pending);
      found.push(pending);
      if (found.length >= 16) break;
    }
    if (op !== 0x5a) pending = null;
  }
  return found;
}

export function classifyCodeTargets(bytecode: string, declared: string | null) {
  const declaredKey = declared?.toLowerCase() ?? null;
  const rows = new Map<string, "eip1167" | "push20-delegatecall">();
  const clone = minimalProxyTarget(bytecode);
  if (clone) rows.set(clone, "eip1167");
  for (const target of staticDelegateTargets(bytecode)) {
    if (!rows.has(target)) rows.set(target, "push20-delegatecall");
  }
  return [...rows.entries()].map(([target, source]) => ({
    target,
    source,
    relationship: declaredKey == null ? "unlisted" as const : target === declaredKey ? "eip1967" as const : "custom" as const,
  }));
}

export function runtimeCodeContext(bytecode: string, implementation: string | null) {
  return {
    kind: "runtime" as const,
    constructorBytecode: false,
    eip1167: minimalProxyTarget(bytecode),
    delegateTargets: classifyCodeTargets(bytecode, implementation),
  };
}

export function resolveProxyCandidates(input: {
  eip1967: string | null;
  eip1822: string | null;
  eip1167: string | null;
  beaconImplementation: string | null;
  custom: { slot: string; address: string | null }[];
}) {
  const candidates: { source: "eip1967" | "eip1822" | "eip1167" | "beacon" | "custom"; address: string; slot: string | null }[] = [];
  const push = (source: (typeof candidates)[number]["source"], address: string | null, slot: string | null) => {
    if (!address) return;
    const key = address.toLowerCase();
    if (candidates.some((row) => row.source === source && row.address === key && row.slot === slot)) return;
    candidates.push({ source, address: key, slot });
  };
  push("eip1967", input.eip1967, null);
  push("eip1822", input.eip1822, null);
  push("eip1167", input.eip1167, null);
  push("beacon", input.beaconImplementation, null);
  for (const row of input.custom.slice(0, 4)) push("custom", row.address, row.slot.toLowerCase());
  const addresses = [...new Set(candidates.map((row) => row.address))];
  return {
    candidates,
    implementation: addresses.length === 1 ? addresses[0] : null,
    conflict: addresses.length > 1,
    unresolvedCustomSlots: input.custom.filter((row) => row.address == null).map((row) => row.slot.toLowerCase()),
  };
}

export function delegatecallEdges(root: TraceFrame) {
  const edges: { depth: number; from: string | null; to: string | null; selector: string | null; error: string | null }[] = [];
  walkFrames(root, 0, (frame, depth) => {
    if (frame.type.toUpperCase() !== "DELEGATECALL" || edges.length >= 64) return;
    edges.push({
      depth,
      from: frame.from,
      to: frame.to,
      selector: frame.input.length >= 10 ? frame.input.slice(0, 10).toLowerCase() : null,
      error: frame.error,
    });
  });
  return edges;
}

export function classifyDelegateTargets(
  edges: { depth: number; from: string | null; to: string | null; selector: string | null; error: string | null }[],
  implementations: { proxy: string; implementation: string | null }[],
) {
  const declared = new Map(implementations.map((row) => [row.proxy.toLowerCase(), row.implementation?.toLowerCase() ?? null]));
  return edges.map((edge) => {
    const proxy = edge.from?.toLowerCase() ?? null;
    const target = edge.to?.toLowerCase() ?? null;
    const eip1967 = proxy != null && declared.has(proxy) ? declared.get(proxy) ?? null : null;
    const relationship = eip1967 == null ? "unlisted" as const : target === eip1967 ? "eip1967" as const : "custom" as const;
    return { ...edge, eip1967, relationship };
  });
}

export function vaultPositionDelta(input: {
  exactBefore: boolean;
  sharesBefore: bigint | null;
  shareDelta: bigint;
  assetBefore: bigint | null;
  assetDelta: bigint | null;
  allowanceBefore: bigint | null;
  allowanceAfter: bigint | null;
  liabilityBefore: bigint | null;
}) {
  const apply = (before: bigint | null, delta: bigint | null) => (
    input.exactBefore && before != null && delta != null ? (before + delta).toString() : null
  );
  return {
    scope: input.exactBefore ? "transaction" as const : "logs-only" as const,
    shares: {
      before: input.exactBefore ? input.sharesBefore?.toString() ?? null : null,
      delta: input.shareDelta.toString(),
      after: apply(input.sharesBefore, input.shareDelta),
    },
    assets: {
      before: input.exactBefore ? input.assetBefore?.toString() ?? null : null,
      delta: input.assetDelta?.toString() ?? null,
      after: apply(input.assetBefore, input.assetDelta),
    },
    allowance: {
      before: input.exactBefore ? input.allowanceBefore?.toString() ?? null : null,
      after: input.allowanceAfter?.toString() ?? null,
    },
    liability: {
      before: input.exactBefore ? input.liabilityBefore?.toString() ?? null : null,
      after: null,
      decoded: false,
    },
  };
}

export function filterInvolvedTransfers(
  listed: ReturnType<typeof listTokenTransfers>,
  involved: string | null,
) {
  if (!involved) return { ...listed, involved: null };
  const key = involved.toLowerCase();
  const movements = listed.movements.filter((row) => row.from === key || row.to === key);
  return {
    involved: key,
    movements,
    assets: [...new Set(movements.map((row) => row.token))],
    recipients: [...new Set(movements.map((row) => row.to).filter((to): to is string => to != null && to !== ZERO_ADDRESS))],
  };
}

export function collectApprovers(logs: { topics: string[]; data: string; logIndex?: number | null }[], spender: string) {
  const wanted = spender.toLowerCase();
  const rows = new Map<string, { owner: string; approvals: number; lastValue: string; lastLogIndex: number | null }>();
  let matched = 0;
  for (const log of logs) {
    if (log.topics[0]?.toLowerCase() !== APPROVAL_TOPIC || log.topics.length < 3) continue;
    if (topicAddress(log.topics[2] ?? "") !== wanted) continue;
    const owner = topicAddress(log.topics[1] ?? "");
    if (!owner) continue;
    let value: bigint | null = null;
    try {
      if (log.data && log.data !== "0x") value = BigInt(log.data);
      else if (log.topics[3]) value = BigInt(log.topics[3]);
    } catch {
      value = null;
    }
    if (value == null) continue;
    matched += 1;
    if (rows.size >= 200 && !rows.has(owner)) continue;
    const current = rows.get(owner) ?? { owner, approvals: 0, lastValue: "0", lastLogIndex: null };
    current.approvals += 1;
    current.lastValue = value.toString();
    current.lastLogIndex = log.logIndex ?? current.lastLogIndex;
    rows.set(owner, current);
  }
  return { approvers: [...rows.values()], approversTruncated: rows.size >= 200 && matched > rows.size };
}

export function allowanceExposure(rows: { owner: string; balance: bigint | null; allowance: bigint | null }[]) {
  return rows.map((row) => {
    const pullable = row.balance != null && row.allowance != null
      ? (row.balance < row.allowance ? row.balance : row.allowance)
      : null;
    return {
      owner: row.owner.toLowerCase(),
      balance: row.balance?.toString() ?? null,
      allowance: row.allowance?.toString() ?? null,
      pullable: pullable?.toString() ?? null,
    };
  });
}

export function summarizeSelectors(steps: { order: number; selector: string | null; error: string | null }[]) {
  const rows = new Map<string, { selector: string; count: number; executed: number; firstOrder: number }>();
  for (const step of steps) {
    if (!step.selector) continue;
    const selector = step.selector.toLowerCase();
    const row = rows.get(selector) ?? { selector, count: 0, executed: 0, firstOrder: step.order };
    row.count += 1;
    if (step.error == null) row.executed += 1;
    rows.set(selector, row);
  }
  return [...rows.values()];
}

export function delegatedExecution(root: TraceFrame, account: string) {
  const key = account.toLowerCase();
  const calls: { depth: number; type: string; from: string | null; to: string | null; selector: string | null; delegated: boolean; error: string | null }[] = [];
  walkFrames(root, 0, (frame, depth) => {
    const from = frame.from?.toLowerCase() ?? null;
    const to = frame.to?.toLowerCase() ?? null;
    if (from !== key && to !== key) return;
    if (calls.length >= 64) return;
    const creation = frame.type.toUpperCase() === "CREATE" || frame.type.toUpperCase() === "CREATE2";
    calls.push({
      depth,
      type: frame.type,
      from: frame.from,
      to: frame.to,
      selector: !creation && frame.input.length >= 10 ? frame.input.slice(0, 10).toLowerCase() : null,
      delegated: frame.type.toUpperCase() === "DELEGATECALL",
      error: frame.error,
    });
  });
  return {
    account: key,
    delegatedCalls: calls.filter((call) => call.delegated).length,
    calls,
  };
}

function signed(value: bigint): string {
  return value.toString();
}

export function reconcileAssetFlows(input: {
  from: string;
  logs: { address: string; topics: string[]; data: string }[];
  changes: { address: string; balance: { before: string | null; after: string | null } | null }[];
  gasUsed: string | null;
  effectiveGasPrice: string | null;
  attackers?: string[];
  reserves?: string[];
}) {
  const sender = input.from.toLowerCase();
  let gasPaid: bigint | null = null;
  if (input.gasUsed && input.effectiveGasPrice) {
    try {
      gasPaid = BigInt(input.gasUsed) * BigInt(input.effectiveGasPrice);
    } catch {
      gasPaid = null;
    }
  }
  const native = input.changes.flatMap((change) => {
    if (!change.balance?.before || !change.balance.after) return [];
    const before = BigInt(change.balance.before);
    const after = BigInt(change.balance.after);
    const delta = after - before;
    const address = change.address.toLowerCase();
    const excludingGas = address === sender && gasPaid != null ? delta + gasPaid : delta;
    return [{
      address,
      before: signed(before),
      after: signed(after),
      delta: signed(delta),
      deltaExcludingGas: signed(excludingGas),
    }];
  });
  const tokenNets = new Map<string, bigint>();
  for (const log of input.logs) {
    if (log.topics[0]?.toLowerCase() !== TRANSFER_TOPIC || log.topics.length < 3) continue;
    const from = topicAddress(log.topics[1] ?? "");
    const to = topicAddress(log.topics[2] ?? "");
    let amount: bigint;
    try {
      amount = BigInt(log.data);
    } catch {
      continue;
    }
    const token = log.address.toLowerCase();
    if (from) tokenNets.set(`${token}|${from}`, (tokenNets.get(`${token}|${from}`) ?? 0n) - amount);
    if (to) tokenNets.set(`${token}|${to}`, (tokenNets.get(`${token}|${to}`) ?? 0n) + amount);
  }
  const tokens = [...tokenNets.entries()].map(([key, net]) => {
    const [token, address] = key.split("|");
    return { token, address, net: signed(net) };
  });
  const attackers = (input.attackers?.length ? input.attackers : [input.from]).map((address) => address.toLowerCase());
  const reserves = (input.reserves ?? []).map((address) => address.toLowerCase());
  const summarize = (addresses: string[]) => {
    const nativeNet = native
      .filter((row) => addresses.includes(row.address))
      .reduce((sum, row) => sum + BigInt(row.deltaExcludingGas), 0n);
    const grouped = new Map<string, bigint>();
    for (const row of tokens) {
      if (!addresses.includes(row.address)) continue;
      grouped.set(row.token, (grouped.get(row.token) ?? 0n) + BigInt(row.net));
    }
    return {
      addresses,
      nativeNet: signed(nativeNet),
      tokens: [...grouped.entries()].map(([token, net]) => ({ token, net: signed(net) })),
    };
  };
  return {
    gasPaid: gasPaid == null ? null : signed(gasPaid),
    nativeAvailable: native.length > 0,
    native,
    tokens,
    attacker: summarize(attackers),
    reserves: summarize(reserves),
  };
}

export function collectTraceBalanceChanges(
  root: TraceFrame,
  logs: { address: string; topics: string[]; data: string }[],
) {
  const nativeTransfers: { depth: number; type: string; from: string | null; to: string | null; value: string }[] = [];
  const nets = new Map<string, bigint>();
  const add = (address: string | null, delta: bigint) => {
    if (!address) return;
    const key = address.toLowerCase();
    nets.set(key, (nets.get(key) ?? 0n) + delta);
  };
  const walk = (frame: TraceFrame, depth: number, reverted: boolean) => {
    const failed = reverted || frame.error != null;
    if (!failed && VALUE_TRANSFER_TYPES.has(frame.type.toUpperCase()) && frame.value && frame.value !== "0") {
      try {
        const value = BigInt(frame.value);
        if (value > 0n && nativeTransfers.length < 100) {
          nativeTransfers.push({ depth, type: frame.type, from: frame.from, to: frame.to, value: frame.value });
          add(frame.from, -value);
          add(frame.to, value);
        }
      } catch {
        // A non-decimal value is not a native transfer.
      }
    }
    for (const child of frame.calls) walk(child, depth + 1, failed);
  };
  walk(root, 0, false);
  const erc20: { token: string; from: string | null; to: string | null; amount: string }[] = [];
  for (const log of logs) {
    if (erc20.length >= 200) break;
    if (log.topics[0]?.toLowerCase() !== TRANSFER_TOPIC || log.topics.length < 3) continue;
    let amount: bigint;
    try {
      amount = BigInt(log.data);
    } catch {
      continue;
    }
    erc20.push({
      token: log.address.toLowerCase(),
      from: topicAddress(log.topics[1] ?? ""),
      to: topicAddress(log.topics[2] ?? ""),
      amount: amount.toString(),
    });
  }
  return {
    erc20,
    nativeTransfers,
    nativeNets: [...nets.entries()].map(([address, net]) => ({ address, net: net.toString() })),
  };
}

function flattenFrameLogs(root: TraceFrame): TraceLog[] {
  const logs: TraceLog[] = [];
  const walk = (frame: TraceFrame) => {
    for (const log of frame.logs) {
      if (logs.length >= MAX_LOGS) return;
      logs.push(log);
    }
    for (const child of frame.calls) walk(child);
  };
  walk(root);
  return logs;
}

export function traceValueMovements(root: TraceFrame, transactionLogs: TraceLog[] | null) {
  return collectTraceBalanceChanges(root, transactionLogs ?? flattenFrameLogs(root));
}

export function checkRewardFunding(input: {
  distributor: string;
  rewardToken: string;
  balanceBefore: bigint | null;
  logs: { address: string; topics: string[]; data: string }[];
}) {
  const distributor = input.distributor.toLowerCase();
  const rewardToken = input.rewardToken.toLowerCase();
  let funded = 0n;
  let paid = 0n;
  let movementCount = 0;
  const movements: { direction: "fund" | "pay"; from: string | null; to: string | null; amount: string }[] = [];
  for (const log of input.logs) {
    if (log.address.toLowerCase() !== rewardToken) continue;
    if (log.topics[0]?.toLowerCase() !== TRANSFER_TOPIC || log.topics.length < 3) continue;
    let amount: bigint;
    try {
      amount = BigInt(log.data);
    } catch {
      continue;
    }
    const from = topicAddress(log.topics[1] ?? "");
    const to = topicAddress(log.topics[2] ?? "");
    if (from === distributor && to === distributor) continue;
    const direction = to === distributor ? "fund" : from === distributor ? "pay" : null;
    if (!direction) continue;
    if (direction === "fund") funded += amount;
    else paid += amount;
    movementCount += 1;
    if (movements.length < 64) movements.push({ direction, from, to, amount: amount.toString() });
  }
  const available = input.balanceBefore == null ? null : input.balanceBefore + funded;
  const solvent = available == null ? null : paid <= available;
  return {
    rewardToken,
    distributor,
    funded: funded.toString(),
    paid: paid.toString(),
    balanceBefore: input.balanceBefore?.toString() ?? null,
    available: available?.toString() ?? null,
    surplus: available == null ? null : (available - paid).toString(),
    shortfall: available == null || paid <= available ? "0" : (paid - available).toString(),
    solvent,
    movements,
    movementsTruncated: movementCount > 64,
  };
}

export function rewardInvariantReport(input: {
  distributor: string;
  rewardToken: string;
  balanceBefore: bigint | null;
  logs: { address: string; topics: string[]; data: string }[];
}) {
  const funding = checkRewardFunding(input);
  const funders = new Map<string, bigint>();
  const beneficiaries = new Map<string, bigint>();
  for (const row of funding.movements) {
    const amount = BigInt(row.amount);
    if (row.direction === "fund" && row.from) funders.set(row.from, (funders.get(row.from) ?? 0n) + amount);
    if (row.direction === "pay" && row.to) beneficiaries.set(row.to, (beneficiaries.get(row.to) ?? 0n) + amount);
  }
  return {
    ...funding,
    provenance: [...funders.entries()].map(([address, amount]) => ({ address, amount: amount.toString() })),
    beneficiaries: [...beneficiaries.entries()].map(([address, amount]) => ({ address, amount: amount.toString() })),
    budgetConserved: funding.solvent,
  };
}

export function snapshotState(input: {
  blockNumber: number | null;
  totalSupply: bigint | null;
  totalSupplyAt: bigint | null;
  balances: { account: string; balanceOf: bigint | null; balanceOfAt: bigint | null }[];
}) {
  return {
    blockNumber: input.blockNumber,
    totalSupply: input.totalSupply?.toString() ?? null,
    totalSupplyAt: input.totalSupplyAt?.toString() ?? null,
    checkpointSupply: input.totalSupplyAt != null,
    accounts: input.balances.slice(0, 8).map((row) => ({
      account: row.account.toLowerCase(),
      balanceOf: row.balanceOf?.toString() ?? null,
      balanceOfAt: row.balanceOfAt?.toString() ?? null,
      agrees: row.balanceOf != null && row.balanceOfAt != null ? row.balanceOf === row.balanceOfAt : null,
    })),
  };
}

export function poolTokenState(input: {
  token0: string;
  token1: string;
  reserve0: bigint;
  reserve1: bigint;
  balance0: bigint | null;
  balance1: bigint | null;
}) {
  const side = (token: string, reserve: bigint, balance: bigint | null) => ({
    token: token.toLowerCase(),
    reserve: reserve.toString(),
    balance: balance?.toString() ?? null,
    surplus: balance == null ? null : (balance - reserve).toString(),
  });
  const token0 = input.token0.toLowerCase();
  const token1 = input.token1.toLowerCase();
  return {
    token0: side(token0, input.reserve0, input.balance0),
    token1: side(token1, input.reserve1, input.balance1),
    ordered: token0 < token1,
  };
}

export function poolIdentity(input: {
  pool: string;
  factory: string | null;
  token0: string | null;
  token1: string | null;
  fee: number | null;
  derived: string | null;
  codeHash: string | null;
}) {
  const pool = input.pool.toLowerCase();
  const token0 = input.token0?.toLowerCase() ?? null;
  const token1 = input.token1?.toLowerCase() ?? null;
  const derived = input.derived?.toLowerCase() ?? null;
  return {
    pool,
    factory: input.factory?.toLowerCase() ?? null,
    token0,
    token1,
    fee: input.fee,
    ordered: token0 != null && token1 != null ? token0 < token1 : null,
    derived,
    identityMatches: derived != null ? derived === pool : null,
    codeHash: input.codeHash,
  };
}

export function formatStorageLayout(raw: unknown) {
  const record = asRecord(raw);
  const storage = Array.isArray(record.storage) ? record.storage : [];
  const types = asRecord(record.types);
  const slots = storage.slice(0, 256).map((row) => {
    const item = asRecord(row);
    const typeId = typeof item.type === "string" ? item.type : "";
    const typeInfo = asRecord(types[typeId]);
    const offset = typeof item.offset === "number" ? item.offset : Number(item.offset ?? 0);
    return {
      name: typeof item.label === "string" ? item.label : null,
      slot: typeof item.slot === "string" ? item.slot : null,
      offset: Number.isFinite(offset) ? offset : 0,
      type: typeof typeInfo.label === "string" ? typeInfo.label : typeId || null,
    };
  });
  return { decompiled: false, slots, truncated: storage.length > 256 };
}

const DEPENDENCY_ROLES = ["token", "reward", "pair", "payer", "guard", "factory"] as const;

export function classifyDependencies(reads: { role: string; name: string; value: string | null }[]) {
  const grouped = {
    token: [] as { name: string; address: string }[],
    reward: [] as { name: string; address: string }[],
    pair: [] as { name: string; address: string }[],
    payer: [] as { name: string; address: string }[],
    guard: [] as { name: string; address: string }[],
    factory: [] as { name: string; address: string }[],
  };
  for (const read of reads) {
    if (!read.value) continue;
    const address = read.value.toLowerCase();
    if (!/^0x[0-9a-f]{40}$/.test(address) || address === "0x0000000000000000000000000000000000000000") continue;
    const role = DEPENDENCY_ROLES.find((item) => item === read.role);
    if (!role || grouped[role].length >= 16) continue;
    grouped[role].push({ name: read.name, address });
  }
  return grouped;
}

export function formatChainlinkRound(
  round: { roundId: bigint; answer: bigint; startedAt: bigint; updatedAt: bigint; answeredInRound: bigint },
  decimals: number | null,
  description: string | null,
) {
  return {
    kind: "chainlink-aggregator" as const,
    roundId: round.roundId.toString(),
    answer: round.answer.toString(),
    startedAt: Number(round.startedAt),
    updatedAt: Number(round.updatedAt),
    answeredInRound: round.answeredInRound.toString(),
    decimals,
    description,
  };
}

export function averageTick(older: bigint, newer: bigint, seconds: number): string | null {
  if (!Number.isInteger(seconds) || seconds <= 0) return null;
  return ((newer - older) / BigInt(seconds)).toString();
}

export function collectApprovals(logs: { address: string; topics: string[]; data: string }[]) {
  const approvals: { token: string; owner: string | null; spender: string | null; value: string }[] = [];
  for (const log of logs) {
    if (approvals.length >= 100) break;
    if (log.topics[0]?.toLowerCase() !== APPROVAL_TOPIC || log.topics.length < 3) continue;
    let value: bigint | null = null;
    try {
      if (log.data && log.data !== "0x") value = BigInt(log.data);
      else if (log.topics[3]) value = BigInt(log.topics[3]);
    } catch {
      value = null;
    }
    if (value == null) continue;
    approvals.push({
      token: log.address.toLowerCase(),
      owner: topicAddress(log.topics[1] ?? ""),
      spender: topicAddress(log.topics[2] ?? ""),
      value: value.toString(),
    });
  }
  return approvals;
}

export function annotateBalanceDeltas(changes: StateChange[]) {
  return changes.map((change) => {
    let balanceDelta: string | null = null;
    if (change.balance?.before != null && change.balance.after != null) {
      try {
        balanceDelta = (BigInt(change.balance.after) - BigInt(change.balance.before)).toString();
      } catch {
        balanceDelta = null;
      }
    }
    return { ...change, balanceDelta };
  });
}

export function replayPosition(blockNumber: number | null, transactionIndex: number | null) {
  if (blockNumber == null || transactionIndex == null) {
    throw new Error("Transaction is not in a block, so it cannot be replayed at a block position");
  }
  return { blockNumber, transactionIndex, position: "transaction-index" as const };
}

function callWord(input: string, index: number): string | null {
  const start = 10 + index * 64;
  const word = input.slice(start, start + 64);
  return word.length === 64 ? `0x${word}` : null;
}

function addressWord(word: string): string {
  return `0x${word.slice(26).toLowerCase()}`;
}

export function decodeTransactionFlow(
  root: TraceFrame,
  logs: { address: string; topics: string[]; data: string }[],
) {
  const execution = traceExecution(root, null);
  const verifications: {
    depth: number | null;
    to: string | null;
    owner: string;
    spender: string;
    value: string;
    deadline: string;
    v: string;
    r: string;
    s: string;
  }[] = [];
  const walkPermit = (frame: TraceFrame, depth: number) => {
    const selector = frame.input.length >= 10 ? frame.input.slice(0, 10).toLowerCase() : null;
    if (selector === PERMIT_SELECTOR && frame.input.length === 458) {
      const owner = callWord(frame.input, 0);
      const spender = callWord(frame.input, 1);
      const value = callWord(frame.input, 2);
      const deadline = callWord(frame.input, 3);
      const v = callWord(frame.input, 4);
      const r = callWord(frame.input, 5);
      const s = callWord(frame.input, 6);
      if (owner && spender && value && deadline && v && r && s) {
        verifications.push({
          depth,
          to: frame.to,
          owner: addressWord(owner),
          spender: addressWord(spender),
          value: BigInt(value).toString(),
          deadline: BigInt(deadline).toString(),
          v: BigInt(v).toString(),
          r,
          s,
        });
      }
    }
    for (const child of frame.calls) walkPermit(child, depth + 1);
  };
  walkPermit(root, 0);
  const nets = new Map<string, { token: string; address: string; amount: bigint }>();
  for (const transfer of collectTraceBalanceChanges(root, logs).erc20) {
    const add = (address: string | null, amount: bigint) => {
      if (!address) return;
      const key = `${transfer.token}|${address}`;
      const row = nets.get(key) ?? { token: transfer.token, address, amount: 0n };
      row.amount += amount;
      nets.set(key, row);
    };
    add(transfer.from, -BigInt(transfer.amount));
    add(transfer.to, BigInt(transfer.amount));
  }
  return {
    constructors: execution.steps.filter((step) => step.action === "constructor"),
    delegates: execution.steps.filter((step) => step.type.toUpperCase() === "DELEGATECALL"),
    swaps: execution.steps.filter((step) => step.action?.startsWith("swap") || step.action?.startsWith("exactInput")),
    verifications,
    transfers: collectTraceBalanceChanges(root, logs).erc20,
    recipients: [...nets.values()].filter((row) => row.amount > 0n).map((row) => ({
      token: row.token,
      address: row.address,
      amount: row.amount.toString(),
    })),
  };
}

const BINDING_TYPES = new Set(["address", "uint256", "bytes32", "string", "bool"]);

type BindingField = { name: string; type: "address" | "uint256" | "bytes32" | "string" | "bool"; value: string };

function coerceBinding(field: BindingField): string | bigint | boolean {
  if (field.type === "address") return getAddress(field.value);
  if (field.type === "uint256") return BigInt(field.value);
  if (field.type === "bool") return field.value === "true";
  if (field.type === "bytes32") {
    const hex = field.value.startsWith("0x") ? field.value.slice(2) : field.value;
    if (!/^[0-9a-fA-F]{1,64}$/.test(hex)) throw new Error(`Invalid bytes32: ${field.name}`);
    return `0x${hex.padStart(64, "0")}`;
  }
  return field.value;
}

function mutateBinding(field: BindingField): BindingField {
  if (field.type === "address") {
    const next = field.value.toLowerCase().endsWith("2")
      ? "0x0000000000000000000000000000000000000003"
      : "0x0000000000000000000000000000000000000002";
    return { ...field, value: next };
  }
  if (field.type === "uint256") return { ...field, value: (BigInt(field.value) + 1n).toString() };
  if (field.type === "bool") return { ...field, value: field.value === "true" ? "false" : "true" };
  if (field.type === "bytes32") return { ...field, value: `0x${"11".repeat(32)}` };
  return { ...field, value: `${field.value}x` };
}

function authorizationDigest(
  fields: BindingField[],
  domain: { name?: string; version?: string; chainId?: number | null; verifyingContract?: string | null },
): string {
  const types = { Authorization: fields.map((field) => ({ name: field.name, type: field.type })) };
  const message: Record<string, string | bigint | boolean> = {};
  for (const field of fields) message[field.name] = coerceBinding(field);
  const domainValues: Record<string, string | number> = {};
  if (domain.name) domainValues.name = domain.name;
  if (domain.version) domainValues.version = domain.version;
  if (domain.chainId != null) domainValues.chainId = domain.chainId;
  if (domain.verifyingContract) domainValues.verifyingContract = getAddress(domain.verifyingContract);
  if (Object.keys(domainValues).length === 0) domainValues.name = "Binding";
  return TypedDataEncoder.hash(domainValues, types, message);
}

export function analyzeSignatureBinding(input: {
  fields: BindingField[];
  signedFields?: string[];
  domain?: { name?: string; version?: string; chainId?: number | null; verifyingContract?: string | null };
}) {
  for (const field of input.fields) {
    if (!BINDING_TYPES.has(field.type)) throw new Error(`Unsupported field type: ${field.type}`);
  }
  const domain = input.domain ?? {};
  const signedNames = new Set(input.signedFields ?? input.fields.map((field) => field.name));
  const signed = input.fields.filter((field) => signedNames.has(field.name));
  if (signed.length === 0) throw new Error("At least one field must be signed");
  const digest = authorizationDigest(signed, domain);
  const fields = input.fields.map((field) => {
    if (!signedNames.has(field.name)) return { name: field.name, bound: false };
    const mutated = signed.map((item) => item.name === field.name ? mutateBinding(item) : item);
    return { name: field.name, bound: authorizationDigest(mutated, domain) !== digest };
  });
  const chainIdBound = domain.chainId == null
    ? false
    : authorizationDigest(signed, { ...domain, chainId: domain.chainId + 1 }) !== digest;
  const otherContract = domain.verifyingContract?.toLowerCase().endsWith("3")
    ? "0x0000000000000000000000000000000000000002"
    : "0x0000000000000000000000000000000000000003";
  const verifyingContractBound = domain.verifyingContract == null
    ? false
    : authorizationDigest(signed, { ...domain, verifyingContract: otherContract }) !== digest;
  return {
    digest,
    collision: fields.some((field) => !field.bound) || !chainIdBound || !verifyingContractBound,
    fields,
    domain: { chainIdBound, verifyingContractBound },
  };
}

export function sequenceBalanceDeltas(readings: string[][], stepCount: number) {
  const steps = [];
  for (let step = 0; step < stepCount; step++) {
    const before = readings[step] ?? [];
    const after = readings[step + 1] ?? [];
    steps.push({
      step,
      deltas: before.map((start, index) => signed(BigInt(after[index] ?? start) - BigInt(start))),
    });
  }
  return steps;
}

function uint256Amount(data: string): string | null {
  if (!/^0x[0-9a-fA-F]{64}$/.test(data)) return null;
  return BigInt(data).toString();
}

export function compareSettlement(viewReturn: string | null, mutatorReturn: string | null, balanceDelta: string | null) {
  if (balanceDelta != null) {
    const viewAmount = viewReturn ? uint256Amount(viewReturn) : null;
    return {
      comparison: "balanceDelta" as const,
      consistent: viewAmount != null && viewAmount === balanceDelta,
      viewAmount,
      mutatorAmount: balanceDelta,
    };
  }
  const left = (viewReturn ?? "").toLowerCase();
  const right = (mutatorReturn ?? "").toLowerCase();
  return {
    comparison: "returnData" as const,
    consistent: left.length > 0 && left === right,
    viewAmount: viewReturn ? uint256Amount(viewReturn) : null,
    mutatorAmount: mutatorReturn ? uint256Amount(mutatorReturn) : null,
  };
}

export function freshIdentityResult(originalSuccess: boolean, freshSuccess: boolean) {
  return {
    originalSucceeded: originalSuccess,
    freshSucceeded: freshSuccess,
    repeatableWithFreshIdentity: originalSuccess && freshSuccess,
  };
}

const NARROW_CAST = /\b((?:uint|int)(?:8|16|24|32|40|48|56|64|72|80|88|96|104|112|120|128|136|144|152|160|168|176|184|192|200|208|216|224|232|240|248))\s*\(/g;
const CAST_DOMAIN = /collateral|debt|shares?|claims?|borrow|liabilit|withdraw|redeem|liquidat|repay|deposit|mint|burn/i;
const DEBT_DECLARATION = /\b(totalDebt|totalBorrows|outstandingDebt|totalLiability|liabilities)\b/;
const VALUATION_FUNCTION = /\bfunction\s+(totalAssets|exchangeRate|exchangeRateStored|convertToAssets|getAccountLiquidity|collateralValue|accountValue)\s*\(/;
const WITHDRAWAL_ACTION = /^(withdraw|redeem|claim|defund)/;

function visibleSolidityLines(source: string): string[] {
  const lines = source.split("\n");
  let block = false;
  return lines.map((line) => {
    if (block) {
      const end = line.indexOf("*/");
      if (end === -1) return "";
      block = false;
      line = line.slice(end + 2);
    }
    let visible = "";
    for (let index = 0; index < line.length; index += 1) {
      if (line.startsWith("//", index)) break;
      if (line.startsWith("/*", index)) {
        const end = line.indexOf("*/", index + 2);
        if (end === -1) {
          block = true;
          break;
        }
        index = end + 1;
        continue;
      }
      if (line[index] === "\"") {
        const end = line.indexOf("\"", index + 1);
        if (end === -1) break;
        index = end;
        continue;
      }
      visible += line[index];
    }
    return visible;
  });
}

export function auditNumericCasts(files: { path: string; content: string }[]) {
  const findings: { path: string; line: number; functionName: string; cast: string; snippet: string }[] = [];
  const scanned = files.some((file) => file.content.length > 0);
  for (const file of files) {
    const lines = visibleSolidityLines(file.content);
    let functionName = "<file>";
    for (let index = 0; index < lines.length; index += 1) {
      const line = lines[index];
      const named = line.match(/\bfunction\s+([A-Za-z_][A-Za-z0-9_]*)/);
      if (named) functionName = named[1];
      if (!CAST_DOMAIN.test(functionName) && !CAST_DOMAIN.test(line)) continue;
      NARROW_CAST.lastIndex = 0;
      for (const match of line.matchAll(NARROW_CAST)) {
        if (findings.length >= 40) return { scanned, findings, truncated: true };
        findings.push({
          path: file.path,
          line: index + 1,
          functionName,
          cast: match[1],
          snippet: line.trim().slice(0, 180),
        });
      }
    }
  }
  return { scanned, findings, truncated: false };
}

function functionBody(lines: string[], start: number): string {
  let body = "";
  let depth = 0;
  let started = false;
  for (let index = start; index < lines.length; index += 1) {
    body += `${lines[index]}\n`;
    for (const char of lines[index]) {
      if (char === "{") {
        depth += 1;
        started = true;
      } else if (char === "}") depth -= 1;
    }
    if (started && depth <= 0) break;
  }
  return body.includes("{") ? body : "";
}

export function debtOmittedFromValuation(files: { path: string; content: string }[]) {
  const findings: { path: string; line: number; functionName: string }[] = [];
  for (const file of files) {
    const lines = visibleSolidityLines(file.content);
    if (!DEBT_DECLARATION.test(lines.join("\n"))) continue;
    for (let index = 0; index < lines.length; index += 1) {
      const named = lines[index].match(VALUATION_FUNCTION);
      if (!named) continue;
      const body = functionBody(lines, index);
      if (!body || /debt|borrow|liabilit/i.test(body)) continue;
      if (findings.length >= 20) return findings;
      findings.push({ path: file.path, line: index + 1, functionName: named[1] });
    }
  }
  return findings;
}

export function solvencyJudgment(input: {
  cash: bigint | null;
  totalAssets: bigint | null;
  debt: bigint | null;
  sourceScanned: boolean;
  omissions: { functionName: string }[];
}) {
  const comparable = input.cash != null && input.totalAssets != null && input.debt != null && input.debt > 0n;
  const valuation = !comparable
    ? "unresolved" as const
    : input.totalAssets === input.cash
      ? "debt-absent" as const
      : input.totalAssets! < input.cash!
        ? "debt-in-valuation" as const
        : "unresolved" as const;
  return {
    valuation,
    sourceOmissions: input.omissions,
    debtCanDisappear: valuation === "debt-absent" || input.omissions.length > 0,
    answered: valuation !== "unresolved" || input.sourceScanned,
  };
}

export function valueFlowGraph(input: {
  sender: string | null;
  logs: { address: string; topics: string[]; data: string; logIndex?: number | null }[];
  actions: { action: string | null; from: string | null; to: string | null; error: string | null }[];
}) {
  const classified = classifyTokenLogs(input.logs);
  const approvals = collectApprovals(input.logs);
  const sender = input.sender?.toLowerCase() ?? null;
  const exitTargets = new Set(input.actions
    .filter((action) => action.error == null && action.action != null && WITHDRAWAL_ACTION.test(action.action))
    .map((action) => action.to?.toLowerCase())
    .filter((target): target is string => Boolean(target)));
  const withdrawals = classified.transfers.filter((row) =>
    (sender != null && row.to === sender) || (row.from != null && exitTargets.has(row.from)),
  );
  const relationships: { kind: "producer-entitlement" | "entitlement-payer" | "payer-withdrawal"; token: string; from: string | null; to: string | null; amount: string }[] = [];
  for (const mint of classified.mints) {
    for (const approval of approvals) {
      if (approval.token === mint.token && approval.owner != null && approval.owner === mint.to && approval.spender) {
        relationships.push({ kind: "producer-entitlement", token: mint.token, from: mint.to, to: approval.spender, amount: mint.amount });
      }
    }
  }
  for (const approval of approvals) {
    if (!approval.owner || !approval.spender) continue;
    const pulled = input.actions.some((action) =>
      action.error == null && action.action?.startsWith("transferFrom") && action.from?.toLowerCase() === approval.spender,
    );
    const paid = classified.transfers.some((row) => row.token === approval.token && row.from === approval.owner);
    if (pulled && paid) {
      relationships.push({ kind: "entitlement-payer", token: approval.token, from: approval.owner, to: approval.spender, amount: approval.value });
    }
  }
  for (const payment of classified.transfers) {
    const direct = sender != null && payment.to === sender;
    const forwarded = withdrawals.some((row) => row.token === payment.token && row.from === payment.to);
    if (direct || forwarded) {
      relationships.push({ kind: "payer-withdrawal", token: payment.token, from: payment.from, to: payment.to, amount: payment.amount });
    }
  }
  const completePaths = relationships.filter((step) => step.kind === "payer-withdrawal").filter((step) =>
    relationships.some((row) => row.kind === "entitlement-payer" && row.token === step.token && row.from === step.from && row.to === step.to)
    && relationships.some((row) => row.kind === "producer-entitlement" && row.token === step.token && row.from === step.from && row.to === step.to),
  ).length;
  return {
    producers: classified.mints.slice(0, 64),
    entitlements: approvals.slice(0, 64),
    payers: classified.transfers.slice(0, 64),
    withdrawals: withdrawals.slice(0, 64),
    relationships: relationships.slice(0, 64),
    completePaths,
  };
}

export function coverageReport<T extends { name: string; status: "completed" | "unresolved" | "not-run" }>(screens: T[]) {
  return {
    completed: screens.filter((screen) => screen.status === "completed").map((screen) => screen.name),
    unresolved: screens.filter((screen) => screen.status === "unresolved").map((screen) => screen.name),
    notRun: screens.filter((screen) => screen.status === "not-run").map((screen) => screen.name),
    screens,
  };
}

export function deployedContract(address: string | null, bytecode: string | null) {
  if (!address || bytecode == null || !bytecode.startsWith("0x")) return null;
  const code = formatRpcCode(bytecode, "deployment");
  return { address, codeHash: code.codeHash, sizeBytes: code.sizeBytes, empty: code.empty };
}

export function traceActivity(steps: { order: number; from: string | null; to: string | null; action: string | null; error: string | null }[]) {
  const take = (match: (action: string) => boolean) => steps.filter((step) => step.action != null && match(step.action)).slice(0, 64).map((step) => ({
    order: step.order,
    from: step.from,
    to: step.to,
    action: step.action,
    reverted: step.error != null,
  }));
  return {
    callbacks: take((action) => /^(uniswapV2Call|uniswapV3SwapCallback|pancakeCall|algebraSwapCallback|receiveFlashLoan)/.test(action)),
    swaps: take((action) => action.startsWith("swap") || action.startsWith("exactInput")),
    deposits: take((action) => action.startsWith("deposit") || action.startsWith("mint(") || action === "fund()" || action.startsWith("fund(")),
    withdrawals: take((action) => action.startsWith("withdraw") || action.startsWith("redeem") || action.startsWith("claim") || action.startsWith("burn(") || action.startsWith("defund")),
  };
}

export function participantBalances(input: {
  sender: string | null;
  gasUsed: string | null;
  effectiveGasPrice: string | null;
  nativeNets: { address: string; net: string }[];
  tokenBalanceChanges: { token: string; address: string; net: string }[];
  supplyChanges: { token: string; delta: string }[];
}) {
  let gasPaid: bigint | null = null;
  if (input.gasUsed && input.effectiveGasPrice) {
    try {
      gasPaid = BigInt(input.gasUsed) * BigInt(input.effectiveGasPrice);
    } catch {
      gasPaid = null;
    }
  }
  const rows = new Map<string, { address: string; native: bigint; tokens: Map<string, bigint> }>();
  const row = (address: string) => {
    const key = address.toLowerCase();
    const existing = rows.get(key) ?? { address: key, native: 0n, tokens: new Map<string, bigint>() };
    rows.set(key, existing);
    return existing;
  };
  let nativeSum = 0n;
  for (const net of input.nativeNets) {
    const value = BigInt(net.net);
    row(net.address).native += value;
    nativeSum += value;
  }
  const tokenSums = new Map<string, bigint>();
  for (const change of input.tokenBalanceChanges) {
    const value = BigInt(change.net);
    const tokens = row(change.address).tokens;
    tokens.set(change.token, (tokens.get(change.token) ?? 0n) + value);
    tokenSums.set(change.token, (tokenSums.get(change.token) ?? 0n) + value);
  }
  const sender = input.sender?.toLowerCase() ?? null;
  if (sender) row(sender);
  const supply = new Map(input.supplyChanges.map((change) => [change.token, BigInt(change.delta)]));
  const tokenChecks = [...new Set([...tokenSums.keys(), ...supply.keys()])].map((token) => {
    const net = tokenSums.get(token) ?? 0n;
    const supplyDelta = supply.get(token) ?? 0n;
    return { token, net: net.toString(), supplyDelta: supplyDelta.toString(), reconciled: net === supplyDelta };
  });
  return {
    gasPaid: gasPaid?.toString() ?? null,
    nativeSum: nativeSum.toString(),
    nativeReconciled: nativeSum === 0n,
    tokenReconciled: tokenChecks.every((check) => check.reconciled),
    tokens: tokenChecks,
    participants: [...rows.values()].slice(0, 200).map((participant) => ({
      address: participant.address,
      nativeNet: participant.native.toString(),
      nativeNetAfterGas: participant.address === sender && gasPaid != null ? (participant.native - gasPaid).toString() : participant.native.toString(),
      tokens: [...participant.tokens.entries()].filter(([, net]) => net !== 0n).map(([token, net]) => ({ token, net: net.toString() })),
    })),
  };
}

export function simulationInvariants(
  calls: { from?: string; value?: string }[],
  logs: { address: string; topics: string[]; data: string; logIndex?: number | null }[],
) {
  const accounting = tokenAccounting(logs);
  const sums = new Map<string, bigint>();
  for (const change of accounting.tokenBalanceChanges) {
    sums.set(change.token, (sums.get(change.token) ?? 0n) + BigInt(change.net));
  }
  const supply = new Map(accounting.supplyChanges.map((change) => [change.token, BigInt(change.delta)]));
  const imbalances = [...new Set([...sums.keys(), ...supply.keys()])].flatMap((token) => {
    const net = sums.get(token) ?? 0n;
    const supplyDelta = supply.get(token) ?? 0n;
    return net === supplyDelta ? [] : [{ token, net: net.toString(), supplyDelta: supplyDelta.toString() }];
  });
  return {
    localFork: false,
    conserved: imbalances.length === 0,
    imbalances,
    ...bundleProfitability(calls, logs),
  };
}

export function poolConsumerCandidates(logs: { topics: string[] }[], pool: string) {
  const poolKey = pool.toLowerCase();
  const found: string[] = [];
  const seen = new Set<string>();
  for (const log of logs) {
    for (const topic of log.topics.slice(1)) {
      const address = topicAddress(topic);
      if (!address || address === ZERO_ADDRESS || address === poolKey || seen.has(address)) continue;
      seen.add(address);
      found.push(address);
      if (found.length >= 16) return { candidates: found, truncated: true };
    }
  }
  return { candidates: found, truncated: false };
}

export function matchesPoolDependency(reads: { name: string; value: string | null }[], pool: string, tokens: string[]) {
  const poolKey = pool.toLowerCase();
  const tokenKeys = new Set(tokens.map((token) => token.toLowerCase()));
  const matches = reads.filter((read) => read.value != null && (read.value.toLowerCase() === poolKey || tokenKeys.has(read.value.toLowerCase())));
  return {
    sharesPool: matches.some((match) => match.value?.toLowerCase() === poolKey),
    sharesValuation: matches.length > 0,
    matches,
  };
}

export function economicInvariants(input: {
  rounds: { assetsIn: bigint; shares: bigint | null; assetsOut: bigint | null }[];
  totalSupply: bigint | null;
  totalAssets: bigint | null;
  reserves: { token: string; reserve: bigint; balance: bigint | null }[] | null;
  conservation: { tokenReconciled: boolean; nativeReconciled: boolean } | null;
}) {
  const rounds = input.rounds.map((round, index) => {
    const surplus = round.assetsOut == null ? null : round.assetsOut - round.assetsIn;
    return {
      round: index + 1,
      assetsIn: round.assetsIn.toString(),
      shares: round.shares?.toString() ?? null,
      assetsOut: round.assetsOut?.toString() ?? null,
      surplus: surplus?.toString() ?? null,
      gained: surplus != null && surplus > 0n,
    };
  });
  const reserves = (input.reserves ?? []).map((side) => {
    const surplus = side.balance == null ? null : side.balance - side.reserve;
    return {
      token: side.token.toLowerCase(),
      reserve: side.reserve.toString(),
      balance: side.balance?.toString() ?? null,
      surplus: surplus?.toString() ?? null,
      unaccounted: surplus != null && surplus > 0n,
      compressed: surplus != null && surplus < 0n,
    };
  });
  const first = input.rounds[0];
  const shareCompression = first?.shares === 0n && first.assetsIn > 0n && input.totalSupply != null && input.totalSupply > 0n;
  return {
    rounds,
    repeatedGain: rounds.length >= 2 && rounds.every((round) => round.gained),
    anyGain: rounds.some((round) => round.gained),
    inflation: {
      emptySupply: input.totalSupply === 0n,
      donatedAssets: input.totalSupply === 0n && input.totalAssets != null && input.totalAssets > 0n,
      shareCompression,
    },
    reserves,
    reserveCompressed: reserves.some((side) => side.compressed),
    conservation: input.conservation,
    cumulativePayout: rounds.some((round) => round.surplus != null)
      ? rounds.reduce((sum, round) => sum + (round.surplus == null ? 0n : BigInt(round.surplus)), 0n).toString()
      : null,
    closedCycle: rounds.length >= 2 && rounds[0]?.assetsIn != null && rounds[rounds.length - 1]?.assetsOut != null
      ? BigInt(rounds[rounds.length - 1].assetsOut ?? "0") <= BigInt(rounds[0].assetsIn)
      : null,
    shareConserved: first == null || first.shares == null ? null : !shareCompression,
    stateTransitionsExecuted: false as const,
  };
}

const PRIVILEGED_SELECTORS = new Map([
  [id("skim(address)").slice(0, 10), "skim(address)"],
  [id("sync()").slice(0, 10), "sync()"],
  [id("transferOwnership(address)").slice(0, 10), "transferOwnership(address)"],
  [id("grantRole(bytes32,address)").slice(0, 10), "grantRole(bytes32,address)"],
  [id("renounceOwnership()").slice(0, 10), "renounceOwnership()"],
  [id("setFeeProtocol(uint8,uint8)").slice(0, 10), "setFeeProtocol(uint8,uint8)"],
]);
const SYNC_TOPIC = id("Sync(uint112,uint112)").toLowerCase();
const V2_SWAP_TOPIC = id("Swap(address,uint256,uint256,uint256,uint256,address)").toLowerCase();

function dataWords(data: string, count: number): bigint[] {
  const body = data.startsWith("0x") ? data.slice(2) : data;
  const words: bigint[] = [];
  for (let index = 0; index + 64 <= body.length && words.length < count; index += 64) {
    words.push(BigInt(`0x${body.slice(index, index + 64)}`));
  }
  return words;
}

function frameReserveChanges(logs: TraceLog[]) {
  const changes: { pool: string; kind: "swap" | "sync"; amount0: string | null; amount1: string | null; reserve0: string | null; reserve1: string | null }[] = [];
  for (const log of logs) {
    if (changes.length >= 32) break;
    const topic = log.topics[0]?.toLowerCase();
    const pool = log.address.toLowerCase();
    if (topic === SYNC_TOPIC) {
      const words = dataWords(log.data, 2);
      changes.push({ pool, kind: "sync", amount0: null, amount1: null, reserve0: words[0]?.toString() ?? null, reserve1: words[1]?.toString() ?? null });
    } else if (topic === V2_SWAP_TOPIC) {
      const words = dataWords(log.data, 4);
      if (words.length < 4) continue;
      changes.push({
        pool,
        kind: "swap",
        amount0: (words[0] - words[2]).toString(),
        amount1: (words[1] - words[3]).toString(),
        reserve0: null,
        reserve1: null,
      });
    } else if (topic && SWAP_EVENT_TOPICS.has(topic)) {
      const words = dataWords(log.data, 2);
      const signed = (value: bigint | undefined) => value == null ? null : (value >= 2n ** 255n ? value - 2n ** 256n : value).toString();
      changes.push({ pool, kind: "swap", amount0: signed(words[0]), amount1: signed(words[1]), reserve0: null, reserve1: null });
    }
  }
  return changes;
}

function frameTransfers(logs: TraceLog[]) {
  const transfers: { token: string; from: string | null; to: string | null; amount: string }[] = [];
  for (const log of logs) {
    if (transfers.length >= 64) break;
    if (log.topics[0]?.toLowerCase() !== TRANSFER_TOPIC || log.topics.length < 3) continue;
    try {
      transfers.push({
        token: log.address.toLowerCase(),
        from: topicAddress(log.topics[1] ?? ""),
        to: topicAddress(log.topics[2] ?? ""),
        amount: BigInt(log.data).toString(),
      });
    } catch {
      // A non-numeric Transfer payload is skipped.
    }
  }
  return transfers;
}

function treeHasLogs(frame: TraceFrame): boolean {
  return frame.logs.length > 0 || frame.calls.some(treeHasLogs);
}

export function valueCallGraph(root: TraceFrame, transactionLogs: TraceLog[] | null = null) {
  const useReceipt = transactionLogs != null && !treeHasLogs(root);
  const nodes: {
    order: number;
    depth: number;
    type: string;
    from: string | null;
    to: string | null;
    selector: string | null;
    action: string | null;
    entry: boolean;
    access: "not-proven";
    privileged: boolean;
    reverted: boolean;
    transfers: ReturnType<typeof frameTransfers>;
    reserveChanges: ReturnType<typeof frameReserveChanges>;
    reachesPrivileged: boolean;
    reachesTransfer: boolean;
    reachesReserve: boolean;
  }[] = [];
  const links: { from: number; to: number; kind: "call" | "transfer" | "reserve" }[] = [];
  let truncated = false;
  const walk = (frame: TraceFrame, depth: number, parent: number | null): { privileged: boolean; transfer: boolean; reserve: boolean } => {
    if (nodes.length >= MAX_TRACE_FRAMES) {
      truncated = true;
      return { privileged: false, transfer: false, reserve: false };
    }
    const order = nodes.length;
    const creation = frame.type.toUpperCase() === "CREATE" || frame.type.toUpperCase() === "CREATE2";
    const selector = !creation && frame.input.length >= 10 ? frame.input.slice(0, 10).toLowerCase() : null;
    const logs = order === 0 && useReceipt ? transactionLogs : frame.logs;
    const transfers = frameTransfers(logs);
    const reserveChanges = frameReserveChanges(logs);
    const privileged = frame.type.toUpperCase() === "DELEGATECALL" || (selector != null && PRIVILEGED_SELECTORS.has(selector));
    nodes.push({
      order,
      depth,
      type: frame.type,
      from: frame.from,
      to: frame.to,
      selector,
      action: creation ? "constructor" : selector ? ORDERED_ACTIONS.get(selector) ?? PRIVILEGED_SELECTORS.get(selector) ?? null : null,
      entry: depth === 0,
      access: "not-proven",
      privileged,
      reverted: frame.error != null,
      transfers,
      reserveChanges,
      reachesPrivileged: false,
      reachesTransfer: false,
      reachesReserve: false,
    });
    if (parent != null) links.push({ from: parent, to: order, kind: "call" });
    let childPrivileged = false;
    let childTransfer = false;
    let childReserve = false;
    for (const child of frame.calls) {
      const reached = walk(child, depth + 1, order);
      childPrivileged = childPrivileged || reached.privileged;
      childTransfer = childTransfer || reached.transfer;
      childReserve = childReserve || reached.reserve;
    }
    const node = nodes[order];
    node.reachesPrivileged = privileged || childPrivileged;
    node.reachesTransfer = transfers.length > 0 || childTransfer;
    node.reachesReserve = reserveChanges.length > 0 || childReserve;
    return { privileged: node.reachesPrivileged, transfer: node.reachesTransfer, reserve: node.reachesReserve };
  };
  walk(root, 0, null);
  return {
    logsOnFrames: !useReceipt,
    accessProven: false,
    nodes,
    links: links.slice(0, 400),
    truncated,
  };
}

const V2_MINT_TOPIC = id("Mint(address,uint256,uint256)").toLowerCase();
const V2_BURN_TOPIC = id("Burn(address,uint256,uint256,address)").toLowerCase();
const V3_INCREASE_TOPIC = id("IncreaseLiquidity(uint256,uint128,uint256,uint256)").toLowerCase();
const V3_DECREASE_TOPIC = id("DecreaseLiquidity(uint256,uint128,uint256,uint256)").toLowerCase();

export function txAssetFlows(logs: { address: string; topics: string[]; data: string; logIndex?: number | null }[]) {
  const listed = listTokenTransfers(logs);
  const lp: { kind: "v2-mint" | "v2-burn" | "v3-increase" | "v3-decrease" | "nft-mint"; pool: string; tokenId: string | null; liquidity: string | null; amount0: string | null; amount1: string | null }[] = [];
  for (const log of logs) {
    if (lp.length >= 64) break;
    const topic = log.topics[0]?.toLowerCase();
    const pool = log.address.toLowerCase();
    if (topic === V2_MINT_TOPIC || topic === V2_BURN_TOPIC) {
      const words = dataWords(log.data, 2);
      lp.push({
        kind: topic === V2_MINT_TOPIC ? "v2-mint" : "v2-burn",
        pool,
        tokenId: null,
        liquidity: null,
        amount0: words[0]?.toString() ?? null,
        amount1: words[1]?.toString() ?? null,
      });
    } else if (topic === V3_INCREASE_TOPIC || topic === V3_DECREASE_TOPIC) {
      const words = dataWords(log.data, 3);
      lp.push({
        kind: topic === V3_INCREASE_TOPIC ? "v3-increase" : "v3-decrease",
        pool,
        tokenId: log.topics[1]?.toLowerCase() ?? null,
        liquidity: words[0]?.toString() ?? null,
        amount0: words[1]?.toString() ?? null,
        amount1: words[2]?.toString() ?? null,
      });
    } else if (topic === TRANSFER_TOPIC && log.topics.length >= 4 && topicAddress(log.topics[1] ?? "") === ZERO_ADDRESS) {
      lp.push({ kind: "nft-mint", pool, tokenId: log.topics[3]?.toLowerCase() ?? null, liquidity: null, amount0: null, amount1: null });
    }
  }
  const mintedPairs = new Set(lp.filter((row) => row.kind === "v2-mint").map((row) => row.pool));
  return {
    movements: listed.movements,
    lp,
    lpTokenMints: listed.movements.filter((row) => row.kind === "mint" && mintedPairs.has(row.token)),
    ...tokenAccounting(logs),
  };
}

export function phasedAssetSequence(phases: { name: string; calls: { success: boolean; logs: { address: string; topics: string[]; data: string; logIndex?: number | null }[] }[] }[]) {
  const labeled = phases.map((phase) => ({
    name: phase.name,
    success: phase.calls.every((call) => call.success),
    calls: phase.calls.length,
    ...tokenAccounting(phase.calls.flatMap((call) => call.logs)),
  }));
  const allLogs = phases.flatMap((phase) => phase.calls.flatMap((call) => call.logs));
  const invariants = simulationInvariants([], allLogs);
  const nets = new Map<string, bigint>();
  for (const phase of labeled) {
    if (phase.name === "deposit") continue;
    for (const row of phase.tokenBalanceChanges) {
      nets.set(`${row.token}|${row.address}`, (nets.get(`${row.token}|${row.address}`) ?? 0n) + BigInt(row.net));
    }
  }
  const priceMoveResidual = [...nets.entries()].filter(([, net]) => net !== 0n).slice(0, 64).map(([key, net]) => {
    const [token, address] = key.split("|");
    return { token, address, net: net.toString() };
  });
  return {
    localFork: false,
    phases: labeled,
    conserved: invariants.conserved,
    imbalances: invariants.imbalances,
    priceMoveResidual,
    priceRestored: priceMoveResidual.length === 0,
  };
}

const Q96 = 1n << 96n;
const MAX_TICK = 887272;
const TICK_MULTIPLIERS = [
  0xfff97272373d413259a46990580e213an,
  0xfff2e50f5f656932ef12357cf3c7fdccn,
  0xffe5caca7e10e4e61c3624eaa0941cd0n,
  0xffcb9843d60f6159c9db58835c926644n,
  0xff973b41fa98c081472e6896dfb254c0n,
  0xff2ea16466c96a3843ec78b326b52861n,
  0xfe5dee046a99a2a811c461f1969c3053n,
  0xfcbe86c7900a88aedcffc83b479aa3a4n,
  0xf987a7253ac413176f2b074cf7815e54n,
  0xf3392b0822b70005940c7a398e4b70f3n,
  0xe7159475a2c29b7443b29c7fa6e889d9n,
  0xd097f3bdfd2022b8845ad8f792aa5825n,
  0xa9f746462d870fdf8a65dc1f90e061e5n,
  0x70d869a156d2a1b890bb3df62baf32f7n,
  0x31be135f97d08fd981231505542fcfa6n,
  0x9aa508b5b7a84e1c677de54f3e99bc9n,
  0x5d6af8dedb81196699c329225ee604n,
  0x2216e584f5fa1ea926041bedfe98n,
  0x48a170391f7dc42444e8fa2n,
];

export function sqrtRatioAtTick(tick: number): bigint | null {
  if (!Number.isInteger(tick) || tick < -MAX_TICK || tick > MAX_TICK) return null;
  const abs = tick < 0 ? -tick : tick;
  let ratio = (abs & 0x1) !== 0 ? 0xfffcb933bd6fad37aa2d162d1a594001n : 1n << 128n;
  for (let bit = 0; bit < TICK_MULTIPLIERS.length; bit += 1) {
    if ((abs & (1 << (bit + 1))) !== 0) ratio = (ratio * TICK_MULTIPLIERS[bit]) >> 128n;
  }
  if (tick > 0) ratio = ((1n << 256n) - 1n) / ratio;
  return (ratio >> 32n) + (ratio % (1n << 32n) === 0n ? 0n : 1n);
}

function amount0ForLiquidity(sqrtA: bigint, sqrtB: bigint, liquidity: bigint): bigint {
  if (sqrtA > sqrtB) return amount0ForLiquidity(sqrtB, sqrtA, liquidity);
  return ((liquidity << 96n) * (sqrtB - sqrtA) / sqrtB) / sqrtA;
}

function amount1ForLiquidity(sqrtA: bigint, sqrtB: bigint, liquidity: bigint): bigint {
  if (sqrtA > sqrtB) return amount1ForLiquidity(sqrtB, sqrtA, liquidity);
  return liquidity * (sqrtB - sqrtA) / Q96;
}

export function amountsForLiquidity(sqrtPrice: bigint, sqrtLower: bigint, sqrtUpper: bigint, liquidity: bigint) {
  const lower = sqrtLower < sqrtUpper ? sqrtLower : sqrtUpper;
  const upper = sqrtLower < sqrtUpper ? sqrtUpper : sqrtLower;
  if (sqrtPrice <= lower) {
    return { side: "below" as const, amount0: amount0ForLiquidity(lower, upper, liquidity).toString(), amount1: "0" };
  }
  if (sqrtPrice >= upper) {
    return { side: "above" as const, amount0: "0", amount1: amount1ForLiquidity(lower, upper, liquidity).toString() };
  }
  return {
    side: "inside" as const,
    amount0: amount0ForLiquidity(sqrtPrice, upper, liquidity).toString(),
    amount1: amount1ForLiquidity(lower, sqrtPrice, liquidity).toString(),
  };
}

const WORD = (1n << 256n) - 1n;
export const V4_POOLS_SLOT = `0x${"0".repeat(63)}6`;

function hashWord(value: string): string | null {
  return /^0x[0-9a-fA-F]{64}$/.test(value) ? `0x${value.slice(2).toLowerCase()}` : null;
}

function keccakWords(left: string, right: string): string {
  return keccak256(solidityPacked(["bytes32", "bytes32"], [left, right]));
}

function mmrHashPair(pos: bigint, current: string, sibling: string): string {
  return (pos & 1n) === 0n ? keccakWords(current, sibling) : keccakWords(sibling, current);
}

export function mmrVerifyProof(input: {
  root: string;
  proof: string[];
  leaves: { index: number; hash: string }[];
  leafCount: number;
}) {
  const algorithm = "polytope-mmr-keccak" as const;
  const result = (
    reason: string | null,
    fields: {
      valid: boolean;
      rootDependsOnLeaves: boolean;
      leavesConsumed: boolean;
      boundsOk: boolean;
      proofConsumed: boolean;
      calculatedRoot: string | null;
    },
  ) => ({ algorithm, reason, ...fields });
  if (!Number.isSafeInteger(input.leafCount) || input.leafCount <= 0) {
    return result("empty-tree", { valid: false, rootDependsOnLeaves: false, leavesConsumed: false, boundsOk: false, proofConsumed: false, calculatedRoot: null });
  }
  if (input.leaves.length === 0) {
    return result("empty-leaves", { valid: false, rootDependsOnLeaves: false, leavesConsumed: false, boundsOk: false, proofConsumed: false, calculatedRoot: null });
  }
  if (input.leaves.length > 32 || input.proof.length > 64) {
    return result("proof-cap", { valid: false, rootDependsOnLeaves: false, leavesConsumed: false, boundsOk: false, proofConsumed: false, calculatedRoot: null });
  }
  const root = hashWord(input.root);
  const proof = input.proof.map(hashWord);
  const leaves = input.leaves.map((leaf) => ({ index: leaf.index, hash: hashWord(leaf.hash) }));
  if (!root || proof.some((item) => item == null) || leaves.some((leaf) => leaf.hash == null || !Number.isSafeInteger(leaf.index) || leaf.index < 0)) {
    return result("hash-format", { valid: false, rootDependsOnLeaves: false, leavesConsumed: false, boundsOk: false, proofConsumed: false, calculatedRoot: null });
  }
  const typedLeaves = leaves.map((leaf) => ({ index: leaf.index, hash: leaf.hash as string }));
  const typedProof = proof as string[];
  for (let index = 1; index < typedLeaves.length; index += 1) {
    if (typedLeaves[index].index <= typedLeaves[index - 1].index) {
      return result("unsorted-leaves", { valid: false, rootDependsOnLeaves: false, leavesConsumed: false, boundsOk: typedLeaves.every((leaf) => leaf.index < input.leafCount), proofConsumed: false, calculatedRoot: null });
    }
  }
  const boundsOk = typedLeaves.every((leaf) => leaf.index < input.leafCount);
  if (!boundsOk) {
    return result("out-of-bounds-leaves", { valid: false, rootDependsOnLeaves: false, leavesConsumed: false, boundsOk: false, proofConsumed: false, calculatedRoot: null });
  }
  if (input.leafCount === 1 && typedLeaves.length === 1 && typedLeaves[0].index === 0) {
    if (typedProof.length !== 0) {
      return result("unconsumed-proof", { valid: false, rootDependsOnLeaves: false, leavesConsumed: true, boundsOk: true, proofConsumed: false, calculatedRoot: typedLeaves[0].hash });
    }
    const valid = typedLeaves[0].hash === root;
    return result(valid ? null : "root-mismatch", { valid, rootDependsOnLeaves: valid, leavesConsumed: true, boundsOk: true, proofConsumed: true, calculatedRoot: typedLeaves[0].hash });
  }
  const peaks: string[] = [];
  let proofOffset = 0;
  let leafOffset = 0;
  let nextSubtreeStart = 0;
  let remaining = input.leafCount;
  let exhausted = false;
  while (remaining !== 0) {
    let height = 0;
    let span = BigInt(remaining);
    while (span > 1n) {
      span >>= 1n;
      height += 1;
    }
    const subtreeSize = 1 << height;
    remaining -= subtreeSize;
    nextSubtreeStart += subtreeSize;
    let end = leafOffset;
    while (end < typedLeaves.length && nextSubtreeStart > typedLeaves[end].index) end += 1;
    const subtree = typedLeaves.slice(leafOffset, end);
    leafOffset = end;
    if (subtree.length === 0) {
      if (proofOffset === typedProof.length) break;
      peaks.push(typedProof[proofOffset]);
      proofOffset += 1;
    } else if (subtree.length === 1 && height === 0) {
      peaks.push(subtree[0].hash);
    } else {
      const startPos = (BigInt(2 * subtreeSize) - BigInt(nextSubtreeStart)) & WORD;
      let positions = subtree.map((leaf) => (startPos + BigInt(leaf.index)) & WORD);
      let hashes = subtree.map((leaf) => leaf.hash);
      while (positions[0] !== 1n) {
        const nextPos: bigint[] = [];
        const nextHash: string[] = [];
        let index = 0;
        while (index < positions.length) {
          const pos = positions[index];
          if (index + 1 < positions.length && positions[index + 1] === (pos ^ 1n)) {
            nextHash.push(mmrHashPair(pos, hashes[index], hashes[index + 1]));
            nextPos.push(pos >> 1n);
            index += 2;
          } else if (proofOffset >= typedProof.length) {
            exhausted = true;
            break;
          } else {
            nextHash.push(mmrHashPair(pos, hashes[index], typedProof[proofOffset]));
            proofOffset += 1;
            nextPos.push(pos >> 1n);
            index += 1;
          }
        }
        if (exhausted) break;
        positions = nextPos;
        hashes = nextHash;
      }
      if (exhausted) break;
      peaks.push(hashes[0]);
    }
  }
  if (exhausted) {
    return result("proof-exhausted", { valid: false, rootDependsOnLeaves: false, leavesConsumed: false, boundsOk: true, proofConsumed: false, calculatedRoot: null });
  }
  if (leafOffset !== typedLeaves.length) {
    return result("out-of-bounds-leaves", { valid: false, rootDependsOnLeaves: false, leavesConsumed: false, boundsOk: false, proofConsumed: false, calculatedRoot: null });
  }
  if (proofOffset !== typedProof.length) {
    return result("unconsumed-proof", { valid: false, rootDependsOnLeaves: false, leavesConsumed: true, boundsOk: true, proofConsumed: false, calculatedRoot: null });
  }
  let offset = peaks.length - 1;
  while (offset !== 0) {
    const right = peaks[offset];
    offset -= 1;
    const left = peaks[offset];
    offset -= 1;
    offset += 1;
    peaks[offset] = keccakWords(right, left);
  }
  const calculatedRoot = peaks[0] ?? null;
  const valid = calculatedRoot === root;
  return result(valid ? null : "root-mismatch", {
    valid,
    rootDependsOnLeaves: valid,
    leavesConsumed: true,
    boundsOk: true,
    proofConsumed: true,
    calculatedRoot,
  });
}

export function v4PoolId(key: { currency0: string; currency1: string; fee: number; tickSpacing: number; hooks: string }): string {
  return keccak256(AbiCoder.defaultAbiCoder().encode(
    ["address", "address", "uint24", "int24", "address"],
    [key.currency0, key.currency1, key.fee, key.tickSpacing, key.hooks],
  ));
}

export function v4PoolStateSlot(poolId: string): string {
  return keccak256(solidityPacked(["bytes32", "bytes32"], [poolId, V4_POOLS_SLOT]));
}

export function decodeV4Slot0(word: string) {
  const value = BigInt(word);
  const sqrtPriceX96 = value & ((1n << 160n) - 1n);
  let tick = Number((value >> 160n) & 0xffffffn);
  if (tick >= 0x800000) tick -= 0x1000000;
  return {
    sqrtPriceX96,
    tick,
    protocolFee: Number((value >> 184n) & 0xffffffn),
    lpFee: Number((value >> 208n) & 0xffffffn),
    initialized: sqrtPriceX96 !== 0n,
  };
}

export function decodeV4Liquidity(word: string): bigint {
  return BigInt(word) & ((1n << 128n) - 1n);
}

export function v4WithinTickPayout(sqrtPriceX96: bigint, tick: number, liquidity: bigint) {
  const lower = sqrtRatioAtTick(tick);
  const upper = sqrtRatioAtTick(tick + 1);
  if (lower == null || upper == null || sqrtPriceX96 === 0n || sqrtPriceX96 < lower || sqrtPriceX96 >= upper) {
    return { token0BeforeNextTick: null, token1BeforePreviousTick: null, crossTick: false as const, feesIncluded: false as const };
  }
  const amounts = amountsForLiquidity(sqrtPriceX96, lower, upper, liquidity);
  return {
    token0BeforeNextTick: amounts.amount0,
    token1BeforePreviousTick: amounts.amount1,
    crossTick: false as const,
    feesIncluded: false as const,
  };
}

export function v3PoolPrice(input: {
  sqrtPriceX96: bigint;
  tick: bigint;
  liquidity: bigint;
  fee: number | null;
  tickSpacing: number | null;
  token0Decimals: number | null;
  token1Decimals: number | null;
  tickCumulativeThen: bigint | null;
  tickCumulativeNow: bigint | null;
  windowSeconds: number;
}) {
  const priceX192 = input.sqrtPriceX96 * input.sqrtPriceX96;
  const twap = input.tickCumulativeThen != null && input.tickCumulativeNow != null
    ? averageTick(input.tickCumulativeThen, input.tickCumulativeNow, input.windowSeconds)
    : null;
  const twapTick = twap == null ? null : BigInt(twap);
  let priceToken1PerToken0: string | null = null;
  if (input.token0Decimals != null && input.token1Decimals != null && input.token0Decimals >= 0 && input.token1Decimals >= 0) {
    const scaled = priceX192 * 10n ** BigInt(input.token0Decimals + 18) / ((1n << 192n) * 10n ** BigInt(input.token1Decimals));
    const whole = scaled / 10n ** 18n;
    const fraction = (scaled % 10n ** 18n).toString().padStart(18, "0").replace(/0+$/, "");
    priceToken1PerToken0 = fraction.length === 0 ? whole.toString() : `${whole}.${fraction}`;
  }
  return {
    kind: "uniswap-v3" as const,
    sqrtPriceX96: input.sqrtPriceX96.toString(),
    tick: input.tick.toString(),
    liquidity: input.liquidity.toString(),
    fee: input.fee,
    tickSpacing: input.tickSpacing,
    priceX192: priceX192.toString(),
    priceToken1PerToken0,
    decimalsAdjusted: priceToken1PerToken0 != null,
    windowSeconds: input.windowSeconds,
    twapTick: twap,
    tickDeviation: twapTick == null ? null : (input.tick - twapTick).toString(),
  };
}

const ORACLE_SELECTORS = [
  ["slot0()", id("slot0()").slice(2, 10).toLowerCase()],
  ["observe(uint32[])", id("observe(uint32[])").slice(2, 10).toLowerCase()],
  ["consult(address,uint32)", id("consult(address,uint32)").slice(2, 10).toLowerCase()],
  ["getReserves()", id("getReserves()").slice(2, 10).toLowerCase()],
] as const;

export function sharedOracleCode(bytecode: string, pool: string) {
  const code = bytecode.toLowerCase().replace(/^0x/, "");
  const poolWord = pool.toLowerCase().replace(/^0x/, "");
  const holdsPool = poolWord.length === 40 && code.includes(poolWord);
  const oracleSelectors = ORACLE_SELECTORS.filter(([, selector]) => code.includes(selector)).map(([name]) => name);
  return { holdsPool, oracleSelectors, oracleConsumer: holdsPool && oracleSelectors.length > 0 };
}

export function diamondFacetIndex(
  rows: { facet: string; selectors: string[] }[],
  lookups: { selector: string; facet: string | null }[],
) {
  const owners = new Map<string, string[]>();
  const facets = rows.slice(0, 16).map((row) => {
    const facet = row.facet.toLowerCase();
    const selectors = row.selectors.slice(0, 64).map((selector) => selector.toLowerCase());
    for (const selector of selectors) {
      const found = owners.get(selector) ?? [];
      if (!found.includes(facet)) found.push(facet);
      owners.set(selector, found);
    }
    return { facet, selectors, selectorCount: selectors.length, truncated: row.selectors.length > 64 };
  });
  const duplicates = [...owners.entries()].filter(([, facetsForSelector]) => facetsForSelector.length > 1).slice(0, 32).map(([selector, facetsForSelector]) => ({
    selector,
    facets: facetsForSelector,
  }));
  return {
    facets,
    facetsTruncated: rows.length > 16,
    selectorCount: owners.size,
    duplicates,
    lookups: lookups.map((lookup) => {
      const selector = lookup.selector.toLowerCase();
      const facet = lookup.facet?.toLowerCase() ?? null;
      return {
        selector,
        facet,
        listed: owners.has(selector),
        agrees: facet == null ? null : (owners.get(selector) ?? []).includes(facet),
      };
    }),
  };
}

const abiCoder = AbiCoder.defaultAbiCoder();

function mapSlot(key: bigint, slot: bigint): bigint {
  return BigInt(keccak256(abiCoder.encode(["uint256", "uint256"], [key, slot])));
}

export function lendingMarketStorageSlot(): bigint {
  return BigInt(keccak256(toUtf8Bytes("sf.storage.lendingMarket"))) - 1n;
}

export function orderBookBaseSlot(orderBookId: number): bigint {
  return mapSlot(BigInt(orderBookId), lendingMarketStorageSlot() + 4n);
}

export function orderTreeBaseSlot(orderBookId: number, maturity: bigint, side: "lend" | "borrow"): bigint {
  return mapSlot(maturity, orderBookBaseSlot(orderBookId) + (side === "lend" ? 11n : 12n));
}

export function orderNodeBaseSlot(treeBase: bigint, unitPrice: bigint): bigint {
  return mapSlot(unitPrice, treeBase + 1n);
}

export function orderItemBaseSlot(nodeBase: bigint, orderId: bigint): bigint {
  return mapSlot(orderId, nodeBase + 6n);
}

export function decodeNodeMeta(word: bigint) {
  const mask = (1n << 48n) - 1n;
  return {
    red: (word & 0xffn) !== 0n,
    head: ((word >> 8n) & mask).toString(),
    tail: ((word >> 56n) & mask).toString(),
  };
}

export function decodeOrderItem(head: bigint, makerWord: bigint, amount: bigint) {
  const mask = (1n << 48n) - 1n;
  return {
    orderId: (head & mask).toString(),
    next: ((head >> 48n) & mask).toString(),
    prev: ((head >> 96n) & mask).toString(),
    maker: `0x${makerWord.toString(16).padStart(40, "0").slice(-40)}`,
    amount: amount.toString(),
  };
}

export type OrderBookNode = {
  unitPrice: string;
  parent: string;
  left: string;
  right: string;
  red: boolean;
  head: string;
  tail: string;
  orderCounter: string;
  orderTotalAmount: string;
  orders: { orderId: string; next: string; prev: string; maker: string; amount: string }[];
  ordersComplete: boolean;
  reachable: boolean;
};

export function checkOrderBookInvariants(root: string, nodes: OrderBookNode[], complete: boolean) {
  const byPrice = new Map(nodes.map((node) => [node.unitPrice, node]));
  const violations: { unitPrice: string; orderId: string | null; rule: string; evidence: string }[] = [];
  const push = (unitPrice: string, orderId: string | null, rule: string, evidence: string) => {
    if (violations.length < 32) violations.push({ unitPrice, orderId, rule, evidence });
  };
  if (root !== "0") {
    const rootNode = byPrice.get(root);
    if (!rootNode) push(root, null, "root-missing", "The root price is not in the node set.");
    else {
      if (rootNode.parent !== "0") push(root, null, "root-parent", `Root parent is ${rootNode.parent}.`);
      if (rootNode.red) push(root, null, "root-red", "The root is red.");
    }
  }
  for (const node of nodes) {
    if (!node.reachable) push(node.unitPrice, null, "disconnected", "The node is stored but not reachable from the root.");
    for (const side of ["left", "right"] as const) {
      const child = node[side];
      if (child === "0") continue;
      const childNode = byPrice.get(child);
      if (!childNode) {
        if (complete) push(node.unitPrice, null, "missing-child", `${side} child ${child} was not loaded.`);
        continue;
      }
      if (childNode.parent !== node.unitPrice) {
        push(child, null, "parent-mismatch", `${side} child parent is ${childNode.parent}.`);
      }
      const childPrice = BigInt(child);
      const price = BigInt(node.unitPrice);
      if (side === "left" && childPrice >= price) push(node.unitPrice, null, "bst-order", `Left child ${child} is not lower.`);
      if (side === "right" && childPrice <= price) push(node.unitPrice, null, "bst-order", `Right child ${child} is not higher.`);
      if (node.red && childNode.red) push(child, null, "red-parent", `Parent ${node.unitPrice} is also red.`);
    }
    if (node.ordersComplete) {
      if (node.orders.length !== Number(node.orderCounter)) {
        push(node.unitPrice, null, "order-count", `${node.orders.length} orders were linked and the counter is ${node.orderCounter}.`);
      }
      const sum = node.orders.reduce((total, order) => total + BigInt(order.amount), 0n);
      if (sum.toString() !== node.orderTotalAmount) {
        push(node.unitPrice, null, "order-amount", `Linked amounts sum to ${sum.toString()} and the node stores ${node.orderTotalAmount}.`);
      }
      for (const order of node.orders) {
        if (!node.reachable) push(node.unitPrice, order.orderId, "unreachable-order", "The order is on a node that cannot be reached from the root.");
      }
    }
  }
  const blackHeight = (price: string, seen: Set<string>): number | null => {
    if (price === "0") return 1;
    if (seen.has(price)) return null;
    const node = byPrice.get(price);
    if (!node) return complete ? null : 1;
    seen.add(price);
    const left = blackHeight(node.left, seen);
    const right = blackHeight(node.right, seen);
    if (left == null || right == null || left !== right) {
      push(price, null, "black-height", `Left height ${left ?? "missing"} and right height ${right ?? "missing"} differ.`);
      return null;
    }
    return left + (node.red ? 0 : 1);
  };
  if (complete && root !== "0") blackHeight(root, new Set());
  return { consistent: violations.length === 0, violations, blackHeightChecked: complete && root !== "0" };
}

const ORDER_EVENT_IFACE = new Interface([
  "event OrdersCleaned(uint48[] orderIds, address indexed maker, uint8 side, bytes32 indexed ccy, uint256 maturity, uint256 amount, uint256 futureValue)",
  "event OrdersFilledInAsync(address indexed taker, bytes32 indexed ccy, uint8 side, uint256 indexed maturity, uint256 amount, uint256 amountInFV)",
  "event OrderFilled(address indexed taker, bytes32 indexed ccy, uint8 side, uint256 indexed maturity, uint256 amount, uint256 amountInFV, uint256 feeInFV)",
  "event OrderPartiallyFilled(uint48 orderId, address indexed maker, bytes32 indexed ccy, uint8 side, uint256 maturity, uint256 amount, uint256 amountInFV)",
  "event Transfer(address indexed from, address indexed to, uint8 orderBookId, uint256 maturity, int256 value)",
]);

function decodeOrderEvent(log: { topics: string[]; data: string }) {
  try {
    const parsed = ORDER_EVENT_IFACE.parseLog({ topics: [...log.topics], data: log.data });
    return parsed;
  } catch {
    return null;
  }
}

export function entitlementConservation(logs: { topics: string[]; data: string }[]) {
  const cleaned: { maker: string; side: string; maturity: string; amount: string; futureValue: string; orderIds: string[] }[] = [];
  const claims: { taker: string; side: string; maturity: string; amount: string; amountInFV: string }[] = [];
  const trades: { kind: string; user: string; side: string; maturity: string; amount: string; amountInFV: string }[] = [];
  const vaultCredits: { to: string; maturity: string; value: string }[] = [];
  for (const log of logs) {
    const parsed = decodeOrderEvent(log);
    if (!parsed) continue;
    if (parsed.name === "OrdersCleaned") {
      cleaned.push({
        maker: String(parsed.args.maker).toLowerCase(),
        side: String(parsed.args.side),
        maturity: String(parsed.args.maturity),
        amount: String(parsed.args.amount),
        futureValue: String(parsed.args.futureValue),
        orderIds: Array.from(parsed.args.orderIds as bigint[]).map((id) => id.toString()),
      });
    } else if (parsed.name === "OrdersFilledInAsync") {
      claims.push({
        taker: String(parsed.args.taker).toLowerCase(),
        side: String(parsed.args.side),
        maturity: String(parsed.args.maturity),
        amount: String(parsed.args.amount),
        amountInFV: String(parsed.args.amountInFV),
      });
    } else if (parsed.name === "OrderFilled" || parsed.name === "OrderPartiallyFilled") {
      const user = parsed.name === "OrderFilled" ? parsed.args.taker : parsed.args.maker;
      trades.push({
        kind: parsed.name,
        user: String(user).toLowerCase(),
        side: String(parsed.args.side),
        maturity: String(parsed.args.maturity),
        amount: String(parsed.args.amount),
        amountInFV: String(parsed.args.amountInFV),
      });
    } else if (parsed.name === "Transfer") {
      const value = BigInt(parsed.args.value);
      if (value > 0n) vaultCredits.push({ to: String(parsed.args.to).toLowerCase(), maturity: String(parsed.args.maturity), value: value.toString() });
    }
  }
  const unbackedClaims = claims.flatMap((claim) => {
    const match = cleaned.find((row) => row.maker === claim.taker && row.side === claim.side && row.maturity === claim.maturity && row.amount === claim.amount && row.futureValue === claim.amountInFV);
    return match ? [] : [{ ...claim, evidence: "No OrdersCleaned event matches this user, side, maturity, amount, and future value." }];
  });
  return {
    cleaned,
    claims,
    trades,
    vaultCredits,
    unbackedClaims,
    tokenVaultLogged: false,
    conserved: unbackedClaims.length === 0,
  };
}

const ORDER_PRICE_IFACE = new Interface([
  "event OrderCanceled(uint48 orderId, address indexed maker, uint8 side, bytes32 ccy, uint256 maturity, uint256 amount, uint256 unitPrice)",
  "event OrderExecuted(address indexed user, uint8 side, bytes32 indexed ccy, uint256 indexed maturity, uint256 inputAmount, uint256 inputUnitPrice, uint256 filledAmount, uint256 filledUnitPrice, uint256 filledAmountInFV, uint256 feeInFV, uint48 placedOrderId, uint256 placedAmount, uint256 placedUnitPrice, bool isCircuitBreakerTriggered)",
]);

export function orderBookEventPrices(logs: { topics: string[]; data: string }[]) {
  const prices: string[] = [];
  const seen = new Set<string>();
  for (const log of logs) {
    let parsed: ReturnType<Interface["parseLog"]> = null;
    try {
      parsed = ORDER_PRICE_IFACE.parseLog({ topics: [...log.topics], data: log.data });
    } catch {
      parsed = null;
    }
    if (!parsed) continue;
    const values = parsed.name === "OrderCanceled"
      ? [parsed.args.unitPrice]
      : [parsed.args.inputUnitPrice, parsed.args.filledUnitPrice, parsed.args.placedUnitPrice];
    for (const value of values) {
      const price = String(value);
      if (price === "0" || seen.has(price) || prices.length >= 16) continue;
      seen.add(price);
      prices.push(price);
    }
  }
  return prices;
}

export function allowanceChanges(
  approvals: { token: string; owner: string | null; spender: string | null; value: string }[],
  before: { token: string; owner: string | null; spender: string | null; before: string | null }[],
  exactBefore: boolean,
) {
  return approvals.slice(0, 8).map((row) => {
    const prior = before.find((item) => item.token === row.token && item.owner === row.owner && item.spender === row.spender);
    return {
      token: row.token,
      owner: row.owner,
      spender: row.spender,
      before: exactBefore ? prior?.before ?? null : null,
      after: row.value,
      exactBefore,
    };
  });
}

export function runForkAssertions(
  calls: { success: boolean; returnData: string }[],
  assertions: { index: number; success?: boolean; returnData?: string }[],
  conserved: boolean,
) {
  const failures: { index: number | null; reason: string }[] = [];
  for (const assertion of assertions) {
    const call = calls[assertion.index];
    if (!call) {
      failures.push({ index: assertion.index, reason: "That call index is outside the sequence." });
      continue;
    }
    if (assertion.success != null && call.success !== assertion.success) {
      failures.push({ index: assertion.index, reason: call.success ? "The call succeeded." : "The call reverted." });
    }
    if (assertion.returnData != null && call.returnData.toLowerCase() !== assertion.returnData.toLowerCase()) {
      failures.push({ index: assertion.index, reason: "Return data did not match the assertion." });
    }
  }
  if (!conserved) failures.push({ index: null, reason: "Token Transfer logs did not conserve supply." });
  return { passed: failures.length === 0, failures, stateRetained: true, localFork: false };
}

export function narrowArchiveBracket(
  state: { low: number; high: number; oldestAvailable: number | null; youngestMissing: number | null },
  mid: number,
  served: boolean,
) {
  if (served) {
    return { low: state.low, high: mid - 1, oldestAvailable: mid, youngestMissing: state.youngestMissing };
  }
  return { low: mid + 1, high: state.high, oldestAvailable: state.oldestAvailable, youngestMissing: mid };
}
