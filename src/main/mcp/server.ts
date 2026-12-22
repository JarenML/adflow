// AdFlow as an MCP server: any AI on this computer (Claude Code, Codex, Cursor…) can ask it for videos.
// MCP's Streamable HTTP in its simplest form: every POST is one JSON-RPC message with one JSON answer, no
// sessions and no streams. Only on 127.0.0.1 and only with the token, which leaves the app when copied.
import { createHash, timingSafeEqual } from 'node:crypto';
import http from 'node:http';
import { z } from 'zod';

export interface McpTool<S extends z.ZodObject = z.ZodObject> {
  name: string;
  description: string;
  input: S;
  readOnly?: boolean;
  run(args: z.infer<S>): Promise<unknown>;
}
/** Keeps each tool's arguments typed by its own schema. */
export const tool = <S extends z.ZodObject>(t: McpTool<S>) => t as unknown as McpTool;

export interface McpOptions {
  port: number;
  token: string;
  version: string;
  instructions: string;
  tools: McpTool[];
  onError?: (tool: string, err: unknown) => void;
}

const VERSIONS = ['2025-11-25', '2025-06-18', '2025-03-26'];
const MAX_BODY = 1_000_000;
const LOCAL = /^(127\.0\.0\.1|localhost)(:\d+)?$/;

const sameToken = (header: string | undefined, token: string) => {
  const hash = (s: string) => createHash('sha256').update(s).digest();
  return timingSafeEqual(hash(header ?? ''), hash(`Bearer ${token}`));
};

/** A web page must never reach it (DNS rebinding): the Host, and the Origin if there is one, are this computer. */
const isLocal = (req: http.IncomingMessage) => {
  const { origin } = req.headers;
  return LOCAL.test(req.headers.host ?? '') && (!origin || LOCAL.test(origin.replace(/^https?:\/\//, '')));
};

async function readBody(req: http.IncomingMessage): Promise<string | null> {
  const parts: Buffer[] = [];
  let size = 0;
  for await (const p of req) {
    size += (p as Buffer).length;
    if (size > MAX_BODY) return null;
    parts.push(p as Buffer);
  }
  return Buffer.concat(parts).toString('utf8');
}

const rpcMessage = z.object({ id: z.union([z.string(), z.number()]).optional(), method: z.string().optional(), params: z.record(z.string(), z.unknown()).optional() });

async function answer(msg: z.infer<typeof rpcMessage>, o: McpOptions): Promise<Record<string, unknown>> {
  const fail = (code: number, message: string) => ({ error: { code, message } });
  switch (msg.method) {
    case 'initialize': {
      const asked = String(msg.params?.protocolVersion);
      return { result: { protocolVersion: VERSIONS.includes(asked) ? asked : VERSIONS[0], capabilities: { tools: {} }, serverInfo: { name: 'adflow', version: o.version }, instructions: o.instructions } };
    }
    case 'ping':
      return { result: {} };
    case 'tools/list':
      return { result: { tools: o.tools.map((t) => ({ name: t.name, description: t.description, inputSchema: z.toJSONSchema(t.input, { io: 'input' }), annotations: { readOnlyHint: !!t.readOnly } })) } };
    case 'tools/call': {
      const t = o.tools.find((x) => x.name === msg.params?.name);
      if (!t) return fail(-32602, `No existe la herramienta ${String(msg.params?.name)}.`);
      const text = (s: string, isError = false) => ({ result: { content: [{ type: 'text', text: s }], ...(isError && { isError }) } });
      const args = t.input.safeParse(msg.params?.arguments ?? {});
      if (!args.success) return text(`Argumentos no válidos: ${args.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ')}`, true);
      try {
        return text(JSON.stringify(await t.run(args.data), null, 1));
      } catch (err) {
        o.onError?.(t.name, err);
        return text(String((err as Error)?.message ?? err), true);
      }
    }
    default:
      return fail(-32601, `Método no disponible: ${msg.method}`);
  }
}

/** Starts it; rejects when the port is taken. */
export function startMcpServer(o: McpOptions): Promise<http.Server> {
  const server = http.createServer(async (req, res) => {
    const end = (status: number, body?: unknown) => {
      res.writeHead(status, body === undefined ? {} : { 'Content-Type': 'application/json' });
      res.end(body === undefined ? undefined : JSON.stringify(body));
    };
    try {
      if (!isLocal(req)) return end(403);
      if (!sameToken(req.headers.authorization, o.token)) return end(401);
      if (req.url !== '/mcp') return end(404);
      if (req.method !== 'POST') return end(405);
      const body = await readBody(req);
      if (body === null) return end(413);
      let json: unknown;
      try {
        json = JSON.parse(body);
      } catch {
        return end(400, { jsonrpc: '2.0', id: null, error: { code: -32700, message: 'JSON no válido.' } });
      }
      const msg = rpcMessage.safeParse(json);
      if (!msg.success) return end(400, { jsonrpc: '2.0', id: null, error: { code: -32600, message: 'Mensaje no válido.' } });
      // Notifications and answers carry nothing to reply to.
      if (msg.data.id === undefined || !msg.data.method) return end(202);
      end(200, { jsonrpc: '2.0', id: msg.data.id, ...(await answer(msg.data, o)) });
    } catch (err) {
      o.onError?.('servidor', err);
      if (!res.headersSent) end(500);
    }
  });
  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(o.port, '127.0.0.1', () => resolve(server));
  });
}
