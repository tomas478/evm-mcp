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

Set one or more RPC URLs:

```bash
export BSC_RPC_URL=https://bsc-dataseed.binance.org
export ETHEREUM_RPC_URL=https://ethereum-rpc.publicnode.com
export BASE_RPC_URL=https://mainnet.base.org
export ARBITRUM_RPC_URL=https://arb1.arbitrum.io/rpc
export OPTIMISM_RPC_URL=https://mainnet.optimism.io
export UNICHAIN_RPC_URL=https://mainnet.unichain.org
export GNOSIS_RPC_URL=https://rpc.gnosischain.com
export INK_RPC_URL=https://rpc-gel.inkonchain.com
export POLYGON_RPC_URL=https://polygon-rpc.com
export BERA_RPC_URL=https://rpc.berachain.com
export SEI_RPC_URL=https://evm-rpc.sei-apis.com
export AVALANCHE_RPC_URL=https://avax-mainnet.g.alchemy.com/v2/<key>
export ROBINHOOD_RPC_URL=https://robinhood-mainnet.g.alchemy.com/v2/<key>
export HYPEREVM_RPC_URL=https://hyperliquid-mainnet.g.alchemy.com/v2/<key>
export MONAD_RPC_URL=https://monad-mainnet.g.alchemy.com/v2/<key>
export ARC_RPC_URL=https://arc-mainnet.g.alchemy.com/v2/<key>
```

Supported chain slugs: `bsc`, `ethereum`, `base`, `arbitrum`, `optimism`, `unichain` (`uni`), `gnosis`, `ink`, `polygon`, `bera` (`berachain`), `sei`, `avalanche`, `robinhood`, `hyperevm` (`hyperliquid`, `hyper`), `monad`, `arc`.

For Etherscan-backed tools (`evm_address_txs`, `evm_address_internal_txs`, `evm_token_holders`, `evm_event_logs`, `evm_eip7702`):

```bash
export ETHERSCAN_API_KEY=your_etherscan_api_key
```

`evm_token_holders` requires an Etherscan Standard (or higher) plan.

## Run (stdio)

```bash
npm run dev
```

## Run (HTTP, local)

```bash
npm run mcp:http
```

Listens on `http://127.0.0.1:3003/mcp`. Public URL (with nginx): `https://api.cowboy.center/evm`.

## MCP config example

```json
{
  "mcpServers": {
    "evm-read": {
      "command": "node",
      "args": ["--env-file", "/root/evm/.env", "--import", "tsx", "/root/evm/evm-read-mcp.ts"]
    },
    "evm-read-remote": {
      "url": "https://api.cowboy.center/evm"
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
