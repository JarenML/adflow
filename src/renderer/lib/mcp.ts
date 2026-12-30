// The MCP servers of Claude Code that AdFlow calls, as `claude mcp list` names them. Shared by Ajustes
// → Proveedores (where they are connected) and Uso (where their balance is read).
import type { McpServer } from '@shared/api';

export const MCP_LABEL: Record<McpServer['status'], string> = { connected: 'Conectado', auth: 'Requiere iniciar sesión', failed: 'No conecta', unknown: 'Estado desconocido' };
export const MCP_DOT: Record<McpServer['status'], string> = { connected: 'bg-ok', auth: 'bg-warn', failed: 'bg-bad', unknown: 'bg-line-2' };

/** A connector of the Claude account («claude.ai …»), set up in claude.ai, not on this computer. */
export const isAccountConnector = (m: McpServer) => m.name.startsWith('claude.ai ');

/** Where the connectors of the Claude account are authorized. */
export const CONNECTORS_URL = 'https://claude.ai/settings/connectors';

/** ElevenLabs: only the connector of the Claude account (AdFlow calls its tools as mcp__claude_ai_ElevenLabs__…). */
export const elevenConnector = (all?: McpServer[] | null) => all?.find((m) => /^claude\.ai ElevenLabs$/i.test(m.name));
