# Simple Calculator MCP

A tiny TypeScript MCP server using the Streamable HTTP transport and no MCP framework.

It exposes one endpoint:

- `POST /mcp` for JSON-RPC MCP messages
- `GET /mcp` for the optional Streamable HTTP SSE stream

## Run

```sh
npm install
npm run build
npm start
```

The server listens on `http://127.0.0.1:3000/mcp` by default. Set `PORT` or `HOST` to change that.

## Tools

- `add`: adds two integers
- `multiply`: multiplies two integers
- `subtract`: subtracts `b` from `a`
- `divide`: returns an integer quotient and remainder

Each tool accepts:

```json
{
  "a": 7,
  "b": 3
}
```

## Example Requests

Initialize:

```sh
curl -s http://127.0.0.1:3000/mcp \
  -H 'Content-Type: application/json' \
  -H 'Accept: application/json, text/event-stream' \
  -d '{"jsonrpc":"2.0","id":1,"method":"initialize","params":{"protocolVersion":"2025-06-18","capabilities":{},"clientInfo":{"name":"curl","version":"1.0.0"}}}'
```

Send the initialized notification:

```sh
curl -i http://127.0.0.1:3000/mcp \
  -H 'Content-Type: application/json' \
  -H 'Accept: application/json, text/event-stream' \
  -d '{"jsonrpc":"2.0","method":"notifications/initialized"}'
```

List tools:

```sh
curl -s http://127.0.0.1:3000/mcp \
  -H 'Content-Type: application/json' \
  -H 'Accept: application/json, text/event-stream' \
  -d '{"jsonrpc":"2.0","id":2,"method":"tools/list"}'
```

Call divide:

```sh
curl -s http://127.0.0.1:3000/mcp \
  -H 'Content-Type: application/json' \
  -H 'Accept: application/json, text/event-stream' \
  -d '{"jsonrpc":"2.0","id":3,"method":"tools/call","params":{"name":"divide","arguments":{"a":7,"b":3}}}'
```
