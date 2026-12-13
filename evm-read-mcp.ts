#!/usr/bin/env node
/**
 * Stdio MCP server for read-only EVM audit checks.
 * For remote HTTP access use evm-mcp-http.ts → https://api.cowboy.center/evm
 */
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";

import { registerEvmTools } from "./evm-tools.js";

const server = new McpServer({
  name: "evm-read-mcp",
  version: "0.2.0",
});

registerEvmTools(server);

const transport = new StdioServerTransport();
await server.connect(transport);
