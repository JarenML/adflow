// Codex subscription usage (5 hours and week, the same numbers as /status in Codex). Two sources,
// neither spends usage nor sends anything elsewhere:
//  - live: asked now to `codex app-server` (account/rateLimits/read), with the Codex sign-in of this
//    computer (AdFlow never reads it);
//  - log: the last limits Codex wrote into its session logs under ~/.codex/sessions.
// The freshest one wins.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { CodexUsage, LimitWindow } from '@shared/api';
import { startCli } from '../proc';

interface RawWindow {
  used_percent?: number;
  window_minutes?: number;
  resets_at?: number;
}

const toWindow = (w?: RawWindow): LimitWindow | undefined =>
  w && typeof w.used_percent === 'number' && typeof w.resets_at === 'number'
    ? { pct: Math.max(0, Math.min(100, w.used_percent)), resetsAt: w.resets_at * 1000 }
    : undefined;

/** Pure: the last limits in a session log (JSON lines), with when they were written. */
export function parseCodexLimits(text: string): Omit<CodexUsage, 'found'> | null {
  const lines = text.split('\n');
  for (let i = lines.length - 1; i >= 0; i--) {
    const line = lines[i];
    if (!line.includes('"rate_limits"')) continue;
    try {
      const row = JSON.parse(line) as { timestamp?: string; payload?: { rate_limits?: { primary?: RawWindow; secondary?: RawWindow } } };
      const rl = row.payload?.rate_limits;
      if (!rl) continue;
      // Codex calls them primary/secondary; pick them by their window, not by their order.
      const all = [rl.primary, rl.secondary].filter((w): w is RawWindow => !!w);
      const fiveHour = toWindow(all.find((w) => (w.window_minutes ?? 0) <= 600));
      const sevenDay = toWindow(all.find((w) => (w.window_minutes ?? 0) > 600));
      if (!fiveHour && !sevenDay) continue;
      return { fiveHour, sevenDay, at: row.timestamp };
    } catch {
      // A line cut off while Codex was still writing it.
    }
  }
  return null;
}

function codexHome(): string {
  return process.env.CODEX_HOME || path.join(os.homedir(), '.codex');
}

/** Session logs, newest first (sessions/YYYY/MM/DD/rollout-….jsonl). */
function newestLogs(limit: number): string[] {
  const root = path.join(codexHome(), 'sessions');
  const out: string[] = [];
  const dirs = (p: string) => {
    try {
      return fs.readdirSync(p, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name).sort().reverse();
    } catch {
      return [];
    }
  };
  for (const y of dirs(root))
    for (const m of dirs(path.join(root, y)))
      for (const d of dirs(path.join(root, y, m))) {
        const day = path.join(root, y, m, d);
        const files = fs
          .readdirSync(day)
          .filter((f) => f.endsWith('.jsonl'))
          .map((f) => path.join(day, f))
          .sort((a, b) => fs.statSync(b).mtimeMs - fs.statSync(a).mtimeMs);
        out.push(...files);
        if (out.length >= limit) return out.slice(0, limit);
      }
  return out;
}

/** The end of a file (limits are written as the session goes, so the last ones are at the end). */
function tail(file: string, bytes = 512 * 1024): string {
  const size = fs.statSync(file).size;
  const fd = fs.openSync(file, 'r');
  try {
    const len = Math.min(size, bytes);
    const buf = Buffer.alloc(len);
    fs.readSync(fd, buf, 0, len, size - len);
    return buf.toString('utf8');
  } finally {
    fs.closeSync(fd);
  }
}

function fromLogs(): CodexUsage {
  try {
    for (const file of newestLogs(5)) {
      const limits = parseCodexLimits(tail(file));
      if (limits) return { found: true, source: 'log', ...limits, at: limits.at ?? new Date(fs.statSync(file).mtimeMs).toISOString() };
    }
  } catch {
    // No Codex on this computer, or its folder cannot be read.
  }
  return { found: false };
}

let lastLive: CodexUsage | null = null;

/** The freshest limits known: the last live read or the last session log. */
export function codexUsage(): CodexUsage {
  const log = fromLogs();
  if (!lastLive) return log;
  if (!log.found || Date.parse(lastLive.at ?? '') >= Date.parse(log.at ?? '')) return lastLive;
  return log;
}

interface LiveWindow {
  usedPercent?: number;
  windowDurationMins?: number;
  resetsAt?: number;
}

/** Pure: the answer of account/rateLimits/read. */
export function parseLiveLimits(result: unknown, at: string): CodexUsage | null {
  const rl = (result as { rateLimits?: { primary?: LiveWindow; secondary?: LiveWindow; planType?: string } } | null)?.rateLimits;
  if (!rl) return null;
  const conv = (w?: LiveWindow): RawWindow | undefined => (w ? { used_percent: w.usedPercent, window_minutes: w.windowDurationMins, resets_at: w.resetsAt } : undefined);
  const all = [conv(rl.primary), conv(rl.secondary)].filter((w): w is RawWindow => !!w);
  const fiveHour = toWindow(all.find((w) => (w.window_minutes ?? 0) <= 600));
  const sevenDay = toWindow(all.find((w) => (w.window_minutes ?? 0) > 600));
  if (!fiveHour && !sevenDay) return null;
  return { found: true, source: 'live', fiveHour, sevenDay, at, plan: rl.planType ?? undefined };
}

/** Asks Codex now (a short `codex app-server` session; no model call, no usage spent). */
export function refreshCodexUsage(timeoutMs = 25_000): Promise<CodexUsage> {
  return new Promise((resolve, reject) => {
    const child = startCli('codex', ['app-server'], { stdio: ['pipe', 'pipe', 'pipe'] });
    let buf = '';
    let done = false;
    const finish = (err: Error | null, value?: CodexUsage) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      // Through a shell on Windows: stop the whole tree, not only the shell.
      if (process.platform === 'win32' && child.pid) startCli('taskkill', ['/pid', String(child.pid), '/T', '/F'], { shell: false, stdio: 'ignore' }).on('error', () => {});
      else child.kill();
      if (err) reject(err);
      else resolve(value!);
    };
    const timer = setTimeout(() => finish(new Error('Codex no respondió a tiempo.')), timeoutMs);
    const send = (msg: object) => child.stdin?.write(`${JSON.stringify(msg)}\n`);
    child.on('error', () => finish(new Error('No se encontró Codex en esta computadora.')));
    child.on('exit', () => finish(new Error('Codex se cerró sin responder. ¿Iniciaste sesión en Codex?')));
    child.stdout?.on('data', (chunk: Buffer) => {
      buf += chunk.toString('utf8');
      let i: number;
      while ((i = buf.indexOf('\n')) >= 0) {
        const line = buf.slice(0, i);
        buf = buf.slice(i + 1);
        let msg: { id?: number; result?: unknown; error?: { message?: string } };
        try {
          msg = JSON.parse(line);
        } catch {
          continue;
        }
        if (msg.id === 1) {
          send({ method: 'initialized' });
          send({ id: 2, method: 'account/rateLimits/read' });
        } else if (msg.id === 2) {
          if (msg.error) return finish(new Error(msg.error.message || 'Codex no devolvió el uso.'));
          const usage = parseLiveLimits(msg.result, new Date().toISOString());
          if (!usage) return finish(new Error('Codex no devolvió el uso de la cuenta.'));
          lastLive = usage;
          return finish(null, usage);
        }
      }
    });
    send({ id: 1, method: 'initialize', params: { clientInfo: { name: 'adflow', version: '1' } } });
  });
}
