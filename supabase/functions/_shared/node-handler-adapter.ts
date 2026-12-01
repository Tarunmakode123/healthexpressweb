import { Buffer } from "node:buffer";

type NodeRequest = {
  method: string;
  headers: Record<string, string>;
  body?: unknown;
  rawBody?: Buffer;
  socket: { encrypted: boolean };
};

type NodeResponse = {
  status(code: number): NodeResponse;
  setHeader(name: string, value: string): void;
  json(body: unknown): NodeResponse;
  end(): NodeResponse;
};

type Handler = (req: NodeRequest, res: NodeResponse) => unknown | Promise<unknown>;

export function serveNodeHandler(handler: Handler, { rawBody = false } = {}) {
  Deno.serve(async (request) => {
    let payload: Uint8Array | undefined;
    let body: unknown = {};
    if (request.method !== "GET" && request.method !== "HEAD" && request.method !== "OPTIONS") {
      payload = new Uint8Array(await request.arrayBuffer());
      if (rawBody && payload.byteLength > 1024 * 1024) {
        return Response.json({ error: "Webhook payload exceeds the allowed size." }, { status: 413 });
      }
      if (!rawBody && payload.byteLength > 2 * 1024 * 1024) {
        return Response.json({ error: "Request payload exceeds the allowed size." }, { status: 413 });
      }
      if (!rawBody && payload.byteLength > 0) {
        try {
          body = JSON.parse(new TextDecoder().decode(payload));
        } catch {
          return Response.json({ error: "Invalid JSON payload." }, { status: 400 });
        }
      }
    }

    const nodeReq: NodeRequest = {
      method: request.method,
      headers: Object.fromEntries(request.headers.entries()),
      socket: { encrypted: new URL(request.url).protocol === "https:" },
      body
    };
    if (rawBody && payload) nodeReq.rawBody = Buffer.from(payload);

    let statusCode = 200;
    const headers = new Headers();
    let response: Response | null = null;
    const nodeRes: NodeResponse = {
      status(code) {
        statusCode = code;
        return nodeRes;
      },
      setHeader(name, value) {
        headers.set(name, value);
      },
      json(value) {
        headers.set("Content-Type", "application/json");
        response = new Response(JSON.stringify(value), { status: statusCode, headers });
        return nodeRes;
      },
      end() {
        response = new Response(null, { status: statusCode, headers });
        return nodeRes;
      }
    };

    try {
      await handler(nodeReq, nodeRes);
      return response || new Response(null, { status: statusCode, headers });
    } catch (error) {
      console.error("Edge function handler failed:", error);
      return Response.json({ error: "The request could not be completed." }, { status: 500 });
    }
  });
}
