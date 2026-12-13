# evm-read-mcp

Read-only MCP server for EVM audit checks.

## Tools

- `evm_latest_block`
- `evm_multicall`
- `evm_native_balance`
- `evm_call`
- `evm_call_raw` (raw calldata, including the revert data)
- `evm_proxy_slots`
- `evm_storage_at`
- `evm_logs`
- `erc20_metadata`
- `pair_reserves`
- `vault_state`
- `evm_address_txs` (Etherscan)
- `evm_address_internal_txs` (Etherscan)
- `evm_token_holders` (Etherscan; PRO/Standard plan)
- `evm_event_logs` (Etherscan)
- `evm_eip7702` (Etherscan)
- `evm_get_transaction` and `evm_get_transaction_by_hash` (input, type, sender, target, block, receipt status, and the EIP-7702 authorization list)
- `evm_get_authorization_details` (EIP-7702 authority, delegate, chain id, nonce, and signature)
- `evm_get_transaction_receipt` (status, logs, and the contracts those logs name)
- `evm_get_transaction_token_transfers` (ERC-20 mints, burns, transfers, and the top-level native value)
- `evm_get_token_transfers` (same movements, optionally limited to one sender or recipient)
- `evm_get_transaction_token_flows` and `evm_get_token_flows` (ordered ERC-20 deltas, per-asset positive nets, and receipt-ordered cycles; call depth is not known)
- `evm_check_round_trip_invariant` (same-token cycle whose return exceeds the amount sent)
- `evm_call` (optional caller and eth_call state override)
- `evm_trace_create2` (CREATE2 deployer, salt, initialization code, and constructor calls)
- `evm_resolve_eip7702` (delegation designator at a block, plus that account's calls in a transaction)
- `evm_get_historical_delegation` (delegation designator at a block, the delegate code hash, and the block where that bytecode was set, within 16 probes)
- `evm_trace_transaction` (nested calls, effective msg.sender, and DELEGATECALL wrappers; RPC trace, or a local `cast run` replay when the RPC disables it)
- `evm_trace_transient_storage` (EIP-1153 TSTORE and TLOAD from a JavaScript tracer, at most 128; unsupported when the node rejects that tracer)
- `evm_trace_cross_chain_message` (CCTP, Optimism, and Wormhole events in one transaction; a destination hash is required to match a message, and the match does not prove the destination writes)
- `evm_cross_chain_message_proof` (CCTP v1 body match, or an Optimism withdrawal hash in `WithdrawalFinalized` with success; the source block must be canonical and at or behind `finalized`. Wormhole VAAs, Optimism messenger hashes, output roots, and Circle attestations are not checked)
- `evm_get_code` (runtime bytecode and its keccak at a block, EIP-7702 `0xef0100` delegation, plus EIP-1967 and EIP-1167 targets; constructor initcode is not in `eth_getCode`)
- `evm_get_contract_creation` (explorer-indexed creator and deployment transaction, with constructor initcode when the transaction or its trace contains it)
- `evm_get_logs_by_tx_hash` (paged receipt logs, with Transfer, Approval, and Uniswap Swap decoding)
- `evm_trace_storage_diff` (logged mint and burn total compared with changed uint256 words on that token; balance mapping slots are not decoded)
- `evm_get_block_by_number` (hash, parent hash, and timestamp)
- `evm_get_transaction_state_diff` and `evm_get_state_diff` (SSTORE before and after, native balances, and Approval allowances; balance, allowance, and claim slots are not decoded)
- `evm_decode_transaction_trace` (known selectors are named; unknown selectors stay unnamed 32-byte words; callback chains are linked)
- `evm_get_token_balance_deltas` (token nets plus ETH and wrapped-ETH conversions from Deposit and Withdrawal events)
- `evm_simulate_transaction_bundle` (same isolated `eth_simulateV1` bundle as `evm_simulate_bundle`; not a local Anvil fork)
- `evm_transaction_balance_changes`, `evm_get_balance_changes`, and `evm_transaction_balance_diff` (token and native deltas from one transaction's logs and call trace, not a difference of two block-end balances)
- `evm_check_economic_invariants` (two join-then-exit quotes, reserve versus balance, and optional per-transaction conservation)
- `evm_build_value_call_graph` (entry call, nested calls, token transfers, and Uniswap reserve changes in one transaction; access control is not proven)
- `evm_tx_asset_flows` (ERC-20 transfers, Uniswap v2 and v3 LP mint or burn events, and cumulative Transfer-log deltas)
- `evm_fork_sequence_simulation` (price-move, deposit, and reversal calls on one pinned block with `eth_simulateV1`; not a local Anvil fork)
- `evm_pool_price_analysis` (Uniswap v3 spot price, in-range liquidity, and tick deviation from a TWAP)
- `evm_liquidity_position_state` (principal token amounts of one NFT position at the current price and an optional second tick)
- `evm_shared_oracle_consumers` (log counterparties whose bytecode stores the pool and an oracle selector; at most 2000 blocks)
- `evm_fork_simulate`, `evm_fork_simulate_sequence`, and `fork_simulate_sequence` (`eth_simulateV1` at one pinned block, plus a token-conservation check; not a local Anvil fork)
- `evm_snapshot_state` (`totalSupply`, `balanceOf`, and checkpoint `totalSupplyAt` / `balanceOfAt` for up to 8 accounts at one block)
- `evm_analyze_reward_invariants` (reward funders, beneficiaries, and whether the payout stays within the funded balance)
- `evm_scan_pool_consumers` (contracts in a pool's recent logs whose views return that pool or its tokens; at most 2000 blocks)
- `evm_transaction_state_diff` and `evm_trace_state_diff` (pre/post native balance and storage, Transfer-log token nets, Approval allowances, and optional vault share comparison)
- `evm_replay_transaction` (read-only replay at the transaction's index in its block)
- `evm_decode_transaction_flow` (constructors, delegates, swaps, transfers, and token recipients)
- `evm_signature_binding_analysis` (whether an EIP-712 digest changes for a different user, amount, nonce, or domain)
- `evm_get_verified_source` (compiler-verified Solidity and its import report; pass blockNumber to attach the implementation tree at that pin; does not decompile)
- `evm_get_pool_state` (Uniswap V2 reserves, or a Uniswap V4 pool's price, liquidity, and within-tick payout)
- `mmr_verify_proof` (Polytope Labs MMR: leaf bounds, every supplied leaf hashed into the root, and root equality; not a Verus sibling walk)
- `evm_analyze_asset_share_invariants` (ERC-4626 round-trip and preview quotes for the supplied amounts)
- `evm_run_fork_sequence` (`eth_simulateV1` on one pinned block, with caller assertions and token conservation; not a local Anvil fork)
- `evm_orderbook_snapshot` (Secured Finance red-black order tree at a block, including stored nodes that recent market logs name but the root cannot reach)
- `evm_check_orderbook_invariants` (parent links, price order, red parents, black height, root color, and linked order amounts)
- `evm_simulate_stateful_sequence` (up to 4 calls on one pinned block via `debug_traceCall`, with the order-book invariants checked after each call; not a local Anvil fork)
- `evm_check_entitlement_conservation` (OrdersFilledInAsync must match an OrdersCleaned event; TokenVault deposit credits are not logged)
- `archive_rpc_probe` (code, storage, call, and trace at a block, plus a 6-probe sample of how far back that node serves state)
- `evm_simulate_sequence`, `evm_trace_call_sequence`, `evm_simulate_transaction`, and `evm_simulate_bundle` (`eth_simulateV1` against one block, including a historical block; bundle profit is token-log gain for each `from`, not a local anvil fork)
- `evm_resolve_execution_targets` (EIP-1167 clones, PUSH20 delegatecall targets, and trace edges that are not the EIP-1967 implementation)
- `evm_call_raw` and `evm_raw_call` (raw `eth_call` calldata at a block)
- `evm_call_as` (read-only call at a block with a simulated `from`)
- `evm_find_erc20_approvers` (Approval events for one spender inside a 2000-block range)
- `evm_batch_allowance_exposure` (balance, allowance, and the smaller pullable amount at a block)
- `evm_get_oracle_provenance` (Chainlink round, linked feed, and Uniswap V3 observation window)
- `evm_get_transaction_trace` (same nested call tree as `evm_trace_transaction`, with decoded arguments for known selectors)
- `evm_validate_pool` (factory-derived pair or pool identity, token order, fee tier, and code hash)
- `audit_numeric_cast_paths` (narrowing integer casts in verified collateral, debt, share, and claim code; unverified bytecode is not decompiled)
- `audit_value_flow_graph` (mint, approval, payer, and withdrawal links in one transaction)
- `audit_solvency_invariants` (whether totalAssets equals cash while debt is positive, and whether a valuation function never mentions a declared debt)
- `audit_coverage_report` (which of those screens finished, which are unresolved, and which were not run)
- `evm_trace_actions` (named calls in one transaction, such as deposit and claim)
- `evm_trace_creates` (CREATE and CREATE2 addresses)
- `evm_asset_flows` and `evm_asset_flow` (native and ERC-20 nets, with sender gas separated; pass account and vault for share, allowance, and a named debt view)
- `evm_get_asset_deltas` and `evm_get_transaction_asset_deltas` (ETH and ERC-20 nets, wrapped-ETH conversions, flash-loan repayment, pool losses, and beneficiary proceeds)
- `evm_resolve_proxy` (EIP-1967, EIP-1822, EIP-1167, beacon `implementation()`, and caller-supplied slots)
- `evm_diamond_facets` (EIP-2535 facet addresses and their selectors; a contract without the loupe is reported as unanswered)
- `evm_execution_sequence` (labeled calls plus watched token-balance deltas)
- `evm_fresh_identity_check` (repeat the same call from a fresh address)
- `evm_compare_view_mutator` (view return versus simulated settlement)
- `evm_reward_funding_invariant` (reward paid by one transaction cannot exceed the distributor's prior balance plus tokens funded in that transaction)

## Install

```bash
npm install
```

## Environment

Public RPCs come from `data/rpcs.json`. Override one chain with `RPC_<chainId>`:

```bash
export RPC_1=https://ethereum-rpc.publicnode.com
export RPC_56=https://bsc-dataseed.binance.org
```

Supported chains: every live mainnet in `data/rpcs.json` (Chainlist mainnets that are not testnets, are not marked incubating, and publish a free https RPC). Pass a chain id, chain slug, short name, or chain name. Built-in aliases, which the snapshot does not already resolve: `bsc` (56), `uni` (130), `bera` (80094), `hyper` (999). `gnosis` and `hyperevm` resolve from the snapshot names.

For Etherscan-backed tools (`evm_address_txs`, `evm_address_internal_txs`, `evm_token_holders`, `evm_event_logs`, `evm_eip7702`):

```bash
export ETHERSCAN_API_KEY=your_etherscan_api_key
```

`evm_token_holders` requires an Etherscan Standard (or higher) plan.

`evm_logs` needs `fromBlock` and `toBlock` at most 2000 blocks apart, or a single `blockTag` / `blockNumber`.

Set `EVM_MCP_TOKEN` to require `Authorization: Bearer <token>` on `POST /mcp`. Leave it unset for local use. Public RPC failover stops after `EVM_RPC_FAILOVER_BUDGET_MS` (default 20000).

## Run (stdio)

```bash
npm run dev
```

## Run (HTTP, local)

```bash
npm run mcp:http
```

Listens on `http://127.0.0.1:3003/mcp`. To expose it, point your own DNS name at this host and add that name to `ALLOWED_HOSTS`.

## MCP config example

```json
{
  "mcpServers": {
    "evm-read": {
      "command": "node",
      "args": ["--env-file", "/root/work/evm/.env", "--import", "tsx", "/root/work/evm/evm-read-mcp.ts"]
    },
    "evm-read-remote": {
      "url": "https://your-hostname.example/mcp"
    }
  }
}
```

## Example: BM balance of proxy

Use `evm_multicall`:

```json
{
  "chain": "bsc",
  "calls": [
    {
      "label": "bm_balance_proxy",
      "target": "0xee6eff5854cb50b344e495728ef188fad4fa7777",
      "abi": ["function balanceOf(address) view returns (uint256)"],
      "function": "balanceOf",
      "args": ["0xebd9e4d0cb0ac752131d454a13f9f2c966bd72ee"]
    }
  ]
}
```

## Example: EIP-1967 proxy slots

Use `evm_proxy_slots`:

```json
{
  "chain": "bsc",
  "address": "0xebd9e4d0cb0ac752131d454a13f9f2c966bd72ee"
}
```
