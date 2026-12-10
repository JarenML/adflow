// Providers reached through Claude Code's MCP (ElevenLabs and HeyGen), for the Uso view:
// - which MCP servers are connected: `claude mcp list` (a health check, spends nothing);
// - their balances: only Claude can call MCP tools, so a short Claude run reads them (spends a little
//   Claude usage, so it only runs when asked) and the result is kept on disk.
import fs from 'node:fs';
import path from 'node:path';
import type { McpBalances, McpServer } from '@shared/api';
import { runCli } from '../proc';
import { runBrain } from '../brain/claudeCli';
import { HEYGEN_PREFIXES } from './heygenMcp';

/** Pure: the lines of `claude mcp list` («name: target - ✔ Connected»). */
export function parseMcpList(out: string): McpServer[] {
  const servers: McpServer[] = [];
  for (const line of out.split(/\r?\n/)) {
    const m = /^(.+?): (.+) - (.+)$/.exec(line.trim());
    if (!m) continue;
    const s = m[3].toLowerCase();
    const status = /connected/.test(s) ? 'connected' : /auth/.test(s) ? 'auth' : /fail|error|✘|✗/.test(s) ? 'failed' : 'unknown';
    servers.push({ name: m[1], target: m[2].replace(/ \((HTTP|SSE|stdio)\)$/i, ''), status });
  }
  return servers;
}

export async function mcpServers(): Promise<McpServer[]> {
  const r = await runCli('claude', ['mcp', 'list'], { timeoutMs: 90_000 });
  if (r.code !== 0 && !r.stdout) throw new Error((r.stderr || 'No se pudo consultar Claude Code.').slice(0, 300));
  return parseMcpList(r.stdout);
}

const cacheFile = (dataDir: string) => path.join(dataDir, 'mcp-saldos.json');

export function cachedMcpBalances(dataDir: string): McpBalances | null {
  try {
    return JSON.parse(fs.readFileSync(cacheFile(dataDir), 'utf8')) as McpBalances;
  } catch {
    return null;
  }
}

const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : undefined);

/** Asks Claude to read both balances with the MCP tools that only read (nothing is generated). */
export async function readMcpBalances(dataDir: string): Promise<McpBalances> {
  const work = path.join(dataDir, 'mcp-saldos');
  fs.mkdirSync(work, { recursive: true });
  const out = path.join(work, 'resultado.json');
  fs.rmSync(out, { force: true });
  const res = await runBrain({
    cwd: work,
    system: 'Eres el lector de saldos de AdFlow. Solo llamas a las herramientas permitidas, que solo leen datos, y escribes el archivo pedido. No generas nada.',
    prompt: `Las herramientas MCP pueden tardar en cargar: si aún no aparecen, espera con \`sleep 10\` y reintenta (hasta 1 minuto).

1. ElevenLabs: llama a account_get_usage. Toma los créditos (caracteres) usados y el total del período, el plan y cuándo se renuevan.
2. HeyGen: llama a get_current_user. Toma subscription.credits.premium_credits.remaining y el plan.
Si una herramienta no está disponible o falla, pon null en ese proveedor y sigue.

Escribe ${out.replace(/\\/g, '/')} con este JSON (números tal cual vienen, sin inventar; null si no está el dato):
{"elevenlabs": {"used": 0, "limit": 0, "tier": "…", "resets_at": "ISO o null"} | null, "heygen": {"remaining": 0, "plan": "…"} | null}
Responde en una línea qué leíste.`,
    tools: ['Write', 'Bash'],
    allowedTools: ['mcp__claude_ai_ElevenLabs__account_get_usage', ...HEYGEN_PREFIXES.map((p) => `${p}get_current_user`), 'Bash(sleep:*)'],
    accountMcp: true,
    model: 'haiku',
    effort: 'low',
  });
  let got: { elevenlabs?: Record<string, unknown> | null; heygen?: Record<string, unknown> | null } | null = null;
  try {
    got = JSON.parse(fs.readFileSync(out, 'utf8'));
  } catch {
    /* handled below */
  }
  if (!got) throw new Error(`No se pudieron leer los saldos por MCP: ${res.error || res.text || 'sin respuesta'}`.slice(0, 300));
  const el = got.elevenlabs;
  const hg = got.heygen;
  const resets = typeof el?.resets_at === 'string' ? Date.parse(el.resets_at) : NaN;
  const result: McpBalances = {
    at: new Date().toISOString(),
    elevenlabs: el ? { used: num(el.used), limit: num(el.limit), tier: typeof el.tier === 'string' ? el.tier : undefined, resetsAt: Number.isNaN(resets) ? undefined : resets } : null,
    heygen: hg ? { remaining: num(hg.remaining), plan: typeof hg.plan === 'string' ? hg.plan : undefined } : null,
  };
  fs.writeFileSync(cacheFile(dataDir), JSON.stringify(result, null, 2));
  return result;
}
