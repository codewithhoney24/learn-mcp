https://learn-mcp-step-01.onlinework42101.workers.dev/mcp

# Step 01 notes: Hello World MCP server

## Status (evidence-based)

- **Live MCP URL:** https://learn-mcp-step-01.onlinework42101.workers.dev/mcp
- **Local implementation:** Present in `step-01-hello-world/src/index.ts` and tests/config files.
- **Local automated checks (verified in this workspace session):** `npm run typecheck` passed; `npm test` passed (5/5).
- **Cloudflare deployment:** SUCCESSFUL (live Worker deployed).
- **Live MCP endpoint verification:** SUCCESSFUL
  - `tools/list`: PASS
  - `greet`: PASS
  - `get_time`: PASS
- **MCP Inspector verification (live):** SUCCESSFUL (separately recorded from local Inspector verification).
  - Evidence screenshots in this folder: `mcp-inspector-greet.PNG`, `mcp-inspector-get-time.PNG`
- **MCP Inspector verification (local):** Not separately recorded in this workspace session (local run steps are documented below).
- **Client verification (Claude):** SUCCESSFUL (confirmed successful `greet` call; screenshot: `claude.png`).
- **Client verification (ChatGPT):** SUCCESSFUL (confirmed successful `greet` call; screenshot: `chatgpt.png`).

## What this step builds

- Worker name: `learn-mcp-step-01` (configured in `cloudflare.config.ts`).
- MCP endpoint: `/mcp` (served by `createMcpHandler` in `src/index.ts`).
- Tools:
  - `greet` (required `name` string) returns a friendly greeting.
  - `get_time` (optional IANA `timezone`, defaults to UTC when omitted/blank after trim) returns the current time for the requested timezone.

## Implementation details (from code)

### MCP server configuration

- `src/index.ts` imports `McpServer` from `@modelcontextprotocol/server` and `createMcpHandler` from `agents/mcp/server`.
- `createServer()` builds a fresh `McpServer` (`name: "learn-mcp-step-01"`, `version: "1.0.0"`) and registers tools.
- The handler is created once at module scope: `const handler = createMcpHandler(createServer);`
- The Worker exports `fetch(request, env, ctx)` and forwards to the handler. No request data is stored in module scope.

### `greet` tool

- Input schema (Zod, wrapped in `z.object(...)`): `name` is a required trimmed string, min 1, max 100, with a description.
- Description tells the model when to use it (friendly greeting for a specific person).
- Annotations: `readOnlyHint: true`, `destructiveHint: false`, `idempotentHint: true`, `openWorldHint: false`.
- Behavior: returns text `Hello, ${name}! Welcome to Stockroom's MCP server.` plus `structuredContent` containing `greeting` and `name`.

### `get_time` tool

- Input schema (Zod, wrapped in `z.object(...)`): optional `timezone` trimmed string (min 1 when provided) with an IANA timezone description/default note.
- Description tells the model when to use it (current time, optional IANA timezone; UTC default).
- Annotations: `readOnlyHint: true`, `destructiveHint: false`, `idempotentHint: false`, `openWorldHint: false`.
- Behavior:
  - Uses `timezone?.trim() || "UTC"`.
  - Validates timezone with `Intl.DateTimeFormat` (`RangeError` => invalid).
  - Invalid timezone returns a clear error text, `structuredContent` with `ok: false`, `error: "invalid_timezone"`, `timezone`, and `isError: true` (no thrown opaque error).
  - Valid timezone returns formatted local time + ISO timestamp and `structuredContent` with `ok: true`, `timezone`, `formattedTime`, `isoTime`.

### Zod schemas and tool annotations (summary)

- Both tools use Zod 4 schemas via `z.object(...)` (MCP SDK v2-compatible shape).
- Schemas are tight (required/optional as intended, trimming, length/min checks, descriptions).
- Annotations are set on both tools (`readOnlyHint`/`destructiveHint`/`idempotentHint`/`openWorldHint`).

## Why the per-request server matters

The handler can be created once, but the `McpServer` must be created inside the factory for each request. If one `McpServer` were created once at module scope and reused, request-scoped state could be shared across concurrent requests in the same isolate. That can mix up tool calls (for example, one user's greeting leaking into another response) and breaks the stateless request model expected by MCP 2026-07-28.

## Local development and testing

From `step-01-hello-world/`:

```bash
npm install
npm run typecheck
npm test
npm run dev
```

- `npm run dev` starts the local Worker (Vite + Cloudflare plugin). Expected local MCP endpoint: `http://localhost:8787/mcp`.
- Local Inspector check (when running locally): `npx @modelcontextprotocol/inspector`, connect to `http://localhost:8787/mcp` (Streamable HTTP), then list tools and call `greet` / `get_time`.

## Automated test evidence (verified)

Verified in this workspace session (2027-01-01, local workspace):

- `npm run typecheck` passed (`cf workers types && tsc`).
- `npm test` passed (`vp test run`, Vitest/Cloudflare test runtime): **1 test file passed, 5 tests passed**.

Tests in `test/index.test.ts` cover:

- `tools/list` returns both `greet` and `get_time`.
- `greet` returns the provided name in text and structured content.
- 20 concurrent `greet` calls remain isolated (each response matches its own name).
- `get_time` returns UTC time for a valid timezone.
- `get_time` returns a clear `isError` result for an invalid timezone.

## Deployment and live MCP verification evidence

- **Cloudflare deployment:** SUCCESSFUL.
- **Live MCP URL:** https://learn-mcp-step-01.onlinework42101.workers.dev/mcp
- **Live MCP verification (successful):**
  - `tools/list`: PASS
  - `greet`: PASS
  - `get_time`: PASS
- **MCP Inspector (live) verification:** SUCCESSFUL (recorded separately from local Inspector verification).
- **Screenshot evidence (existing files in this folder):**
  - `claude.png` (Claude client, successful `greet` call)
  - `chatgpt.png` (ChatGPT client, successful `greet` call)
  - `mcp-inspector-greet.PNG` (MCP Inspector live `greet` test)
  - `mcp-inspector-get-time.PNG` (MCP Inspector live `get_time` test)

## Remaining submission tasks (manual)

- [ ] Do a final diff review in GitHub Desktop.
- [ ] Commit and push in GitHub Desktop (do not use agent to commit/push).
- [ ] Create/push tag `step-01-done` after the final commit is on the fork.

## Reflection

- What I learned: I learned how to build an MCP server with two tools, greet and get_time. I also learned how to deploy it on Cloudflare and connect it with Claude and ChatGPT.
- What was hard, and how I got past it: Understanding MCP server setup, Cloudflare deployment, and client connections was difficult at first. I solved these problems by following the steps, testing the tools, and fixing errors one by one.
- What I will learn next on my own: I will learn how to build more advanced MCP servers, create useful tools, and connect them with AI agents.
