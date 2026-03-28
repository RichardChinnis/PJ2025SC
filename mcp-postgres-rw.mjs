// MCP server for read-write PostgreSQL access (owner credentials)
// Used by Claude Code skills that need to INSERT/UPDATE/DELETE
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import pg from "pg";
import { z } from "zod";
import { readFileSync } from "fs";
import { dirname, join } from "path";
import { fileURLToPath } from "url";

const __dirname = dirname(fileURLToPath(import.meta.url));

// Read DATABASE_URL_OWNER from .env
const envFile = readFileSync(join(__dirname, ".env"), "utf-8");
const match = envFile.match(/^DATABASE_URL_OWNER=(.+)$/m);
if (!match) {
  console.error("DATABASE_URL_OWNER not found in .env");
  process.exit(1);
}

const pool = new pg.Pool({ connectionString: match[1] });

const server = new McpServer({
  name: "postgres-rw",
  version: "1.0.0",
});

server.registerTool(
  "query",
  {
    description:
      "Execute a read-write SQL query against the pj2025sc database using the owner account. Supports SELECT, INSERT, UPDATE, DELETE, and DDL statements.",
    inputSchema: {
      sql: z.string().describe("The SQL statement to execute"),
    },
  },
  async ({ sql }) => {
    try {
      const result = await pool.query(sql);
      return {
        content: [
          {
            type: "text",
            text: JSON.stringify(result.rows, null, 2),
          },
        ],
      };
    } catch (err) {
      return {
        content: [
          {
            type: "text",
            text: `SQL error: ${err.message}`,
          },
        ],
        isError: true,
      };
    }
  }
);

const transport = new StdioServerTransport();
await server.connect(transport);
console.error("postgres-rw MCP server running");
