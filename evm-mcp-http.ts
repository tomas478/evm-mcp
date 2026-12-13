/**
 * MCP server (Streamable HTTP, stateless) for read-only EVM audit tools.
 * Binds to 127.0.0.1:3003. Set ALLOWED_HOSTS to your own public hostname.
 *
 * Endpoints:
 *   POST /mcp   (initialize + tool calls; no persistent sessions)
 *   GET  /mcp   (405 — stateless mode, no SSE stream)
 *   DELETE /mcp (405 — stateless mode, no sessions to terminate)
 */
import type { Response } from "express";

import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { createMcpExpressApp } from "@modelcontextprotocol/sdk/server/express.js";

import { ADDED_CHAIN_SUPPORT, authorizeMcpRequest, registerEvmTools } from "./evm-tools.js";

const HOST = process.env.HOST || "127.0.0.1";

function parseAllowedHostnames() {
  const defaults = ["localhost", "127.0.0.1", "[::1]"];
  const raw = (process.env.ALLOWED_HOSTS || "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  const out = [...defaults];
  for (const h of raw) {
    if (!out.includes(h)) out.push(h);
  }
  return out;
}

function getServer() {
  const server = new McpServer(
    {
      name: "evm-mcp-http",
      version: "0.2.0",
      title: "evm-mcp-http",
      description: `evm-mcp-http read-only EVM tools. ${ADDED_CHAIN_SUPPORT}`,
    },
    {
      instructions: `evm-mcp-http ${ADDED_CHAIN_SUPPORT}`,
    },
  );
  registerEvmTools(server);
  return server;
}

function methodNotAllowed(res: Response) {
  res.status(405).json({
    jsonrpc: "2.0",
    error: { code: -32000, message: "Method not allowed." },
    id: null,
  });
}

const app = createMcpExpressApp({
  host: HOST,
  allowedHosts: parseAllowedHostnames(),
});

app.post("/mcp", async (req, res) => {
  if (!authorizeMcpRequest(req.header("authorization"), process.env.EVM_MCP_TOKEN)) {
    res.status(401).json({
      jsonrpc: "2.0",
      error: { code: -32001, message: "Unauthorized" },
      id: null,
    });
    return;
  }
  const server = getServer();
  try {
    const transport = new StreamableHTTPServerTransport({
      sessionIdGenerator: undefined,
    });
    await server.connect(transport);
    await transport.handleRequest(req, res, req.body);
    res.on("close", () => {
      void transport.close();
      void server.close();
    });
  } catch {
    if (!res.headersSent) {
      res.status(500).json({
        jsonrpc: "2.0",
        error: { code: -32603, message: "Internal server error" },
        id: null,
      });
    }
    void server.close();
  }
});

app.get("/mcp", (_req, res) => {
  methodNotAllowed(res);
});

app.delete("/mcp", (_req, res) => {
  methodNotAllowed(res);
});

const PORT = Number(process.env.PORT || "3003");
app.listen(PORT, HOST, (err?: Error) => {
  if (err) {
    console.error("Failed to start EVM MCP HTTP server:", err);
    process.exit(1);
  }
  console.log(`EVM MCP HTTP server (stateless) listening on http://${HOST}:${PORT}/mcp`);
});
