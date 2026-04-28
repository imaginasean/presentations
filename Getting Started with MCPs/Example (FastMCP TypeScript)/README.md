# Simple Calculator MCP

A very small TypeScript MCP server using FastMCP with streamable HTTP.

## Run

```bash
npm install
npm run dev
```

The MCP endpoint is:

```text
http://localhost:8080/mcp
```

Set a different port with:

```bash
PORT=3000 npm run dev
```

FastMCP also exposes the SSE compatibility endpoint at:

```text
http://localhost:8080/sse
```

## Tools

Each tool accepts two integer parameters:

```json
{
  "a": 10,
  "b": 3
}
```

- `add_integers`: returns `a + b`
- `multiply_integers`: returns `a * b`
- `subtract_integers`: returns `a - b`
- `divide_integers`: returns an integer `quotient` and `remainder`

Example divide result:

```json
{
  "operation": "divide",
  "dividend": 10,
  "divisor": 3,
  "quotient": 3,
  "remainder": 1
}
```

The tool schemas include parameter descriptions, and each tool includes MCP annotations declaring it read-only, non-destructive, idempotent, and closed-world.
