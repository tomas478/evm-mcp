# evm-read-mcp

Read-only MCP server for EVM audit checks.

## Tools

- `evm_latest_block`
- `evm_multicall`
- `evm_native_balance`
- `evm_call`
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
