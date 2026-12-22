// Turns AdFlow's MCP server on and off (Ajustes → MCP). It is on while its token exists: turning it off
// deletes the token, so whoever had it loses access, and turning it on makes a new one.
import { randomBytes } from 'node:crypto';
import type { Server } from 'node:http';
import type { McpServerState } from '@shared/api';
import { errorDetail, monitor } from '../monitor';
import type { Pipeline } from '../pipeline';
import { getSecrets, setSecret } from '../secrets';
import { startMcpServer } from './server';
import { MCP_INSTRUCTIONS, mcpTools } from './tools';

const SECRET = 'mcp-server-token';
const PORT = Number(process.env.ADFLOW_MCP_PORT) || 47615;
const url = `http://127.0.0.1:${PORT}/mcp`;

let server: Server | null = null;
let error: string | undefined;

export const mcpState = (): McpServerState => ({ enabled: !!getSecrets()[SECRET], running: !!server, url, error });

function stop() {
  server?.close();
  server?.closeAllConnections();
  server = null;
  error = undefined;
}

/** At start, and after turning it on: listens if it is on. */
export async function runMcp(pipeline: Pipeline, version: string): Promise<McpServerState> {
  stop();
  const token = getSecrets()[SECRET];
  if (!token) return mcpState();
  try {
    server = await startMcpServer({
      port: PORT,
      token,
      version,
      instructions: MCP_INSTRUCTIONS,
      tools: mcpTools(pipeline),
      onError: (tool, err) => monitor({ level: 'warn', area: 'proceso', message: `MCP · ${tool}: ${String((err as Error)?.message ?? err)}`, detail: errorDetail(err) }),
    });
    monitor({ level: 'info', area: 'proceso', message: `Servidor MCP activo en ${url}.` });
  } catch (err) {
    error = (err as NodeJS.ErrnoException).code === 'EADDRINUSE' ? `El puerto ${PORT} está ocupado (¿otro AdFlow abierto?).` : String((err as Error).message);
    monitor({ level: 'error', area: 'proceso', message: `No se pudo abrir el servidor MCP: ${error}` });
  }
  return mcpState();
}

export function setMcp(on: boolean, pipeline: Pipeline, version: string): Promise<McpServerState> {
  setSecret(SECRET, on ? randomBytes(32).toString('base64url') : '');
  return runMcp(pipeline, version);
}

/** What to paste in each AI to connect it. It carries the token, so the main process copies it: it never reaches the window. */
export function mcpSetup(client: 'claude' | 'codex' | 'json'): string {
  const auth = `Bearer ${getSecrets()[SECRET] ?? ''}`;
  if (client === 'claude') return `claude mcp add --scope user --transport http adflow ${url} --header "Authorization: ${auth}"`;
  if (client === 'codex') return `[mcp_servers.adflow]\nurl = "${url}"\nhttp_headers = { Authorization = "${auth}" }\ntool_timeout_sec = 600\n`;
  return JSON.stringify({ mcpServers: { adflow: { type: 'http', url, headers: { Authorization: auth } } } }, null, 2);
}
