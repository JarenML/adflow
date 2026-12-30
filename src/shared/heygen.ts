// Which connection reaches HeyGen. Three ways: the connector of the Claude account, the MCP server of
// Claude Code on this computer and the person's API key. Which one goes first is a setting.
import type { McpServer } from './api';

export const HEYGEN_WAYS = ['connector', 'mcp', 'api'] as const;
export type HeygenWay = (typeof HEYGEN_WAYS)[number];

export const heygenConnector = (all?: McpServer[] | null) => all?.find((m) => /^claude\.ai HeyGen$/i.test(m.name));
export const heygenLocal = (all?: McpServer[] | null) => all?.find((m) => /^heygen$/i.test(m.name));

/**
 * The way AdFlow uses now: the first one when it works, otherwise the next. The API key charges its own
 * balance (not the plan's premium credits), so it is never a silent backup: only used when it goes first.
 * Undefined: none works (or the MCP servers are not known yet).
 */
export function heygenInUse(first: HeygenWay, all: McpServer[] | null | undefined, hasKey: boolean): HeygenWay | undefined {
  if (first === 'api' && hasKey) return 'api';
  const works = { connector: heygenConnector(all)?.status === 'connected', mcp: heygenLocal(all)?.status === 'connected' };
  const order = first === 'mcp' ? (['mcp', 'connector'] as const) : (['connector', 'mcp'] as const);
  return order.find((w) => works[w]);
}
