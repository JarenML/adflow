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

export const heygenConnector = (all?: McpServer[] | null) => all?.find((m) => /^claude\.ai HeyGen$/i.test(m.name));
export const heygenLocal = (all?: McpServer[] | null) => all?.find((m) => /^heygen$/i.test(m.name));
/** The HeyGen server AdFlow uses: the connector of the Claude account when connected, otherwise the local «heygen». */
export const heygenInUse = (all?: McpServer[] | null) => {
  const c = heygenConnector(all);
  return c?.status === 'connected' ? c : (heygenLocal(all) ?? c);
};
