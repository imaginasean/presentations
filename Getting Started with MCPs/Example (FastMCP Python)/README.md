# FastMCP Calculator Example

This is a very small MCP server written with FastMCP for Python. It exposes four integer calculator tools over Streamable HTTP.

## Run

With uv:

```bash
uv run calculator-mcp
```

Or with pip:

```bash
python3 -m venv .venv
source .venv/bin/activate
pip install -e .
calculator-mcp
```

The MCP endpoint is:

```text
http://127.0.0.1:8000/mcp
```

## Tools

Each tool has typed integer parameters named `a` and `b`, plus descriptions so MCP clients can discover how to call them.

- `add(a, b)`: returns `a + b`
- `subtract(a, b)`: returns `a - b`
- `multiply(a, b)`: returns `a * b`
- `divide(a, b)`: returns an object with integer `quotient` and integer `remainder`

`divide` raises an error if `b` is zero.
