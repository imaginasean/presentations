import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { randomUUID } from "node:crypto";
import { URL } from "node:url";

const PORT = Number(process.env.PORT ?? 3000);
const HOST = process.env.HOST ?? "127.0.0.1";
const MCP_ENDPOINT = "/mcp";
const MAX_BODY_BYTES = 1024 * 1024;
const SUPPORTED_PROTOCOL_VERSIONS = ["2025-06-18", "2025-03-26", "2024-11-05"] as const;

type JsonValue =
  | null
  | boolean
  | number
  | string
  | JsonValue[]
  | { [key: string]: JsonValue };

type JsonObject = { [key: string]: JsonValue };
type JsonRpcId = string | number | null;

type JsonRpcRequest = {
  jsonrpc: "2.0";
  id?: JsonRpcId;
  method: string;
  params?: JsonValue;
};

type JsonRpcSuccess = {
  jsonrpc: "2.0";
  id: JsonRpcId;
  result: JsonValue;
};

type JsonRpcFailure = {
  jsonrpc: "2.0";
  id: JsonRpcId;
  error: {
    code: number;
    message: string;
    data?: JsonValue;
  };
};

type JsonRpcResponse = JsonRpcSuccess | JsonRpcFailure;

type Tool = {
  name: string;
  title: string;
  description: string;
  inputSchema: JsonObject;
};

type ToolResult = {
  content: Array<{ type: "text"; text: string }>;
  isError?: boolean;
};

const integerPairSchema: JsonObject = {
  type: "object",
  properties: {
    a: {
      type: "integer",
      description: "The first integer.",
    },
    b: {
      type: "integer",
      description: "The second integer.",
    },
  },
  required: ["a", "b"],
  additionalProperties: false,
};

const tools: Tool[] = [
  {
    name: "add",
    title: "Add",
    description: "Add two integers.",
    inputSchema: integerPairSchema,
  },
  {
    name: "multiply",
    title: "Multiply",
    description: "Multiply two integers.",
    inputSchema: integerPairSchema,
  },
  {
    name: "subtract",
    title: "Subtract",
    description: "Subtract the second integer from the first.",
    inputSchema: integerPairSchema,
  },
  {
    name: "divide",
    title: "Divide",
    description: "Divide two integers and return an integer quotient with an integer remainder.",
    inputSchema: integerPairSchema,
  },
];

let initializeSeen = false;
let initializedNotificationSeen = false;

const server = createServer(async (request, response) => {
  try {
    const url = new URL(request.url ?? "/", `http://${request.headers.host ?? `${HOST}:${PORT}`}`);

    if (url.pathname !== MCP_ENDPOINT) {
      writeJson(response, 404, { error: "Not found. Use POST /mcp for MCP JSON-RPC messages." });
      return;
    }

    if (request.method === "GET") {
      handleSseStream(request, response);
      return;
    }

    if (request.method === "POST") {
      await handlePost(request, response);
      return;
    }

    response.setHeader("Allow", "GET, POST");
    writeJson(response, 405, { error: "Method not allowed." });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unexpected server error.";
    writeJson(response, 500, { error: message });
  }
});

server.listen(PORT, HOST, () => {
  console.log(`Calculator MCP server listening on http://${HOST}:${PORT}${MCP_ENDPOINT}`);
});

async function handlePost(request: IncomingMessage, response: ServerResponse): Promise<void> {
  if (!hasJsonContentType(request.headers["content-type"])) {
    writeJson(response, 415, { error: "POST /mcp requires Content-Type: application/json." });
    return;
  }

  if (!accepts(request.headers.accept, ["application/json", "text/event-stream"])) {
    writeJson(response, 406, {
      error: "POST /mcp requires Accept to include application/json or text/event-stream.",
    });
    return;
  }

  let payload: unknown;

  try {
    payload = JSON.parse(await readBody(request));
  } catch (error) {
    writeJsonRpc(response, 200, jsonRpcError(null, -32700, "Parse error.", errorMessage(error)));
    return;
  }

  if (Array.isArray(payload)) {
    if (payload.length === 0) {
      writeJsonRpc(response, 200, jsonRpcError(null, -32600, "Invalid Request.", "Batch cannot be empty."));
      return;
    }

    const responses = payload.flatMap((message) => {
      const rpcResponse = handleJsonRpcMessage(message);
      return rpcResponse === undefined ? [] : [rpcResponse];
    });

    if (responses.length === 0) {
      response.writeHead(202).end();
      return;
    }

    writeJsonRpc(response, 200, responses);
    return;
  }

  const rpcResponse = handleJsonRpcMessage(payload);

  if (rpcResponse === undefined) {
    response.writeHead(202).end();
    return;
  }

  writeJsonRpc(response, 200, rpcResponse);
}

function handleSseStream(request: IncomingMessage, response: ServerResponse): void {
  if (!accepts(request.headers.accept, ["text/event-stream"])) {
    writeJson(response, 406, { error: "GET /mcp requires Accept: text/event-stream." });
    return;
  }

  response.writeHead(200, {
    "Content-Type": "text/event-stream",
    "Cache-Control": "no-cache",
    Connection: "keep-alive",
  });

  response.write(`: stream ${randomUUID()} open\n\n`);

  const keepAlive = setInterval(() => {
    response.write(": keepalive\n\n");
  }, 30_000);

  request.on("close", () => {
    clearInterval(keepAlive);
  });
}

function handleJsonRpcMessage(message: unknown): JsonRpcResponse | undefined {
  if (!isJsonRpcRequest(message)) {
    return jsonRpcError(extractId(message), -32600, "Invalid Request.");
  }

  const isNotification = !Object.prototype.hasOwnProperty.call(message, "id");

  try {
    const result = handleMethod(message.method, message.params, isNotification);
    return isNotification ? undefined : jsonRpcSuccess(message.id ?? null, result);
  } catch (error) {
    return isNotification
      ? undefined
      : jsonRpcError(
          message.id ?? null,
          error instanceof RpcError ? error.code : -32603,
          error instanceof Error ? error.message : "Internal error."
        );
  }
}

function handleMethod(method: string, params: JsonValue | undefined, isNotification: boolean): JsonValue {
  switch (method) {
    case "initialize":
      if (isNotification) {
        throw new RpcError(-32600, "initialize must be sent as a request.");
      }

      initializeSeen = true;
      return initializeResult(params);

    case "notifications/initialized":
      if (!isNotification) {
        throw new RpcError(-32600, "notifications/initialized must be sent as a notification.");
      }

      initializedNotificationSeen = true;
      return {};

    case "ping":
      return {};

    case "tools/list":
      assertInitialized();
      return { tools };

    case "tools/call":
      assertInitialized();
      return callTool(params) as JsonValue;

    default:
      throw new RpcError(-32601, `Method not found: ${method}`);
  }
}

function initializeResult(params: JsonValue | undefined): JsonObject {
  const requestedVersion =
    isJsonObject(params) && typeof params.protocolVersion === "string" ? params.protocolVersion : undefined;

  return {
    protocolVersion: chooseProtocolVersion(requestedVersion),
    capabilities: {
      tools: {
        listChanged: false,
      },
    },
    serverInfo: {
      name: "simple-calculator-mcp",
      version: "1.0.0",
    },
    instructions:
      "Use tools/list to discover calculator tools, then tools/call with add, multiply, subtract, or divide.",
  };
}

function chooseProtocolVersion(requestedVersion: string | undefined): string {
  if (requestedVersion !== undefined && SUPPORTED_PROTOCOL_VERSIONS.includes(requestedVersion as never)) {
    return requestedVersion;
  }

  return SUPPORTED_PROTOCOL_VERSIONS[0];
}

function assertInitialized(): void {
  if (!initializeSeen || !initializedNotificationSeen) {
    throw new RpcError(
      -32002,
      "Server is not initialized. Send initialize, then notifications/initialized before using tools."
    );
  }
}

function callTool(params: JsonValue | undefined): ToolResult {
  if (!isJsonObject(params) || typeof params.name !== "string") {
    throw new RpcError(-32602, "tools/call params must include a tool name.");
  }

  const args = readIntegerPair(params.arguments);

  switch (params.name) {
    case "add":
      return textResult(String(args.a + args.b));

    case "multiply":
      return textResult(String(args.a * args.b));

    case "subtract":
      return textResult(String(args.a - args.b));

    case "divide":
      if (args.b === 0) {
        return {
          content: [{ type: "text", text: "Division by zero is not allowed." }],
          isError: true,
        };
      }

      return textResult(`quotient: ${Math.trunc(args.a / args.b)}, remainder: ${args.a % args.b}`);

    default:
      throw new RpcError(-32602, `Unknown tool: ${params.name}`);
  }
}

function readIntegerPair(value: JsonValue | undefined): { a: number; b: number } {
  if (!isJsonObject(value)) {
    throw new RpcError(-32602, "Tool arguments must be an object with integer fields a and b.");
  }

  const { a, b } = value;

  if (typeof a !== "number" || typeof b !== "number" || !Number.isSafeInteger(a) || !Number.isSafeInteger(b)) {
    throw new RpcError(-32602, "Tool arguments a and b must be safe integers.");
  }

  return { a, b };
}

function textResult(text: string): ToolResult {
  return {
    content: [{ type: "text", text }],
  };
}

function isJsonRpcRequest(value: unknown): value is JsonRpcRequest {
  return (
    isJsonObject(value) &&
    value.jsonrpc === "2.0" &&
    typeof value.method === "string" &&
    (!Object.prototype.hasOwnProperty.call(value, "id") ||
      value.id === null ||
      typeof value.id === "string" ||
      typeof value.id === "number")
  );
}

function isJsonObject(value: unknown): value is JsonObject {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function extractId(value: unknown): JsonRpcId {
  if (!isJsonObject(value)) {
    return null;
  }

  const { id } = value;
  return id === null || typeof id === "string" || typeof id === "number" ? id : null;
}

function jsonRpcSuccess(id: JsonRpcId, result: JsonValue): JsonRpcSuccess {
  return {
    jsonrpc: "2.0",
    id,
    result,
  };
}

function jsonRpcError(id: JsonRpcId, code: number, message: string, data?: JsonValue): JsonRpcFailure {
  return {
    jsonrpc: "2.0",
    id,
    error: data === undefined ? { code, message } : { code, message, data },
  };
}

function writeJsonRpc(response: ServerResponse, statusCode: number, body: JsonValue): void {
  writeJson(response, statusCode, body, {
    "Mcp-Protocol-Version": SUPPORTED_PROTOCOL_VERSIONS[0],
  });
}

function writeJson(
  response: ServerResponse,
  statusCode: number,
  body: JsonValue,
  headers: Record<string, string> = {}
): void {
  response.writeHead(statusCode, {
    "Content-Type": "application/json",
    ...headers,
  });
  response.end(JSON.stringify(body));
}

function hasJsonContentType(contentType: string | string[] | undefined): boolean {
  const value = Array.isArray(contentType) ? contentType.join(",") : contentType;
  return value?.toLowerCase().includes("application/json") ?? false;
}

function accepts(header: string | undefined, types: string[]): boolean {
  if (header === undefined || header.trim() === "" || header.includes("*/*")) {
    return true;
  }

  return header
    .split(",")
    .map((part) => part.split(";")[0]?.trim().toLowerCase())
    .some((part) => part !== undefined && types.includes(part));
}

function readBody(request: IncomingMessage): Promise<string> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let bytesRead = 0;

    request.on("data", (chunk: Buffer) => {
      bytesRead += chunk.byteLength;

      if (bytesRead > MAX_BODY_BYTES) {
        reject(new RpcError(-32700, "Request body is too large."));
        request.destroy();
        return;
      }

      chunks.push(chunk);
    });

    request.on("end", () => {
      resolve(Buffer.concat(chunks).toString("utf8"));
    });

    request.on("error", reject);
  });
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

class RpcError extends Error {
  constructor(
    public readonly code: number,
    message: string
  ) {
    super(message);
  }
}
