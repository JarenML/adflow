// HeyGen by the connection chosen in Ajustes → Proveedores: the API key when it goes first, otherwise
// one of the two MCP ways through Claude. The way is decided before a run and never changes inside it,
// so a line that may have been charged is never sent again by another one.
import { heygenInUse } from '@shared/heygen';
import { getSecrets } from '../secrets';
import { loadSettings } from '../store';
import { apiSpeech, apiVoice, apiVoices } from './heygenApi';
import { cachedVoice, cachedVoices, catalogFile, heygenSpeech as mcpSpeech, HEYGEN_PREFIXES, mcpVoice, mcpVoices, voicesAt } from './heygenMcp';
import { mcpServers } from './mcpUsage';

/** The key, only when the API goes first. */
export const heygenKey = () => (loadSettings().heygenFirst === 'api' ? getSecrets().heygen || undefined : undefined);

/** The MCP server in use; both, in case the check fails (Claude then uses the one it finds). */
export async function heygenPrefixes(): Promise<readonly string[]> {
  const way = heygenInUse(loadSettings().heygenFirst, await mcpServers().catch(() => null), false);
  return way === 'connector' ? [HEYGEN_PREFIXES[0]] : way === 'mcp' ? [HEYGEN_PREFIXES[1]] : HEYGEN_PREFIXES;
}

// The key may belong to another HeyGen workspace, with other private voices: each has its own catalog.
export const heygenVoicesAt = (dataDir: string) => voicesAt(catalogFile(dataDir, !!heygenKey()));

export function heygenVoices(dataDir: string, refresh?: boolean) {
  const key = heygenKey();
  return cachedVoices(catalogFile(dataDir, !!key), refresh, key ? () => apiVoices(key) : async () => mcpVoices(dataDir, await heygenPrefixes()));
}

export function heygenVoiceById(dataDir: string, voiceId: string) {
  const key = heygenKey();
  return cachedVoice(catalogFile(dataDir, !!key), voiceId, key ? () => apiVoice(key, voiceId) : async () => mcpVoice(dataDir, voiceId, await heygenPrefixes()));
}

export async function heygenSpeech(opts: Omit<Parameters<typeof mcpSpeech>[0], 'prefixes'>) {
  const key = heygenKey();
  return key ? apiSpeech(key, opts) : mcpSpeech({ ...opts, prefixes: await heygenPrefixes() });
}
