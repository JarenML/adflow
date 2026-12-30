// Image generation through the Codex CLI (`codex exec`), as the playbook describes: the prompt is
// written to stdin, references go with -i, and Codex saves one PNG at the requested path.
import fs from 'node:fs';
import path from 'node:path';
import { runCli } from '../proc';
import { loadSettings } from '../store';
import type { CodexEffort, CodexModel, CostEntry } from '@shared/types';

export interface ImageJob {
  cwd: string;
  file: string;
  prompt: string;
  /** Relative to cwd, or absolute (brand files of the playbook). */
  references: string[];
  /**
   * Frames of the video this image is the cover of: it must look drawn by the same hand, without
   * their text or layout. Absolute paths.
   */
  styleReferences?: string[];
  /** The official Robly (absolute path), for an image where the robot appears. */
  roblyReference?: string;
  /** That image is another brand's mascot: its name. */
  mascot?: string;
  /** How Codex is asked to frame it (default portrait 9:16, at least 1080x1920). */
  shape?: string;
  /** The agent model and effort (default: the ones in Ajustes → Proveedores → Codex). */
  model?: CodexModel;
  effort?: CodexEffort;
  signal?: AbortSignal;
}

/**
 * The arguments of `codex exec`, with the model and effort chosen in AdFlow instead of ~/.codex/config.toml.
 * --json makes Codex print its events as JSONL, so AdFlow reads the tokens it really used.
 */
export function codexArgs(cwd: string, model: CodexModel, effort: CodexEffort, images: string[]): string[] {
  const args = ['exec', '--json', '--skip-git-repo-check', '--sandbox', 'workspace-write', '-m', model, '-c', `model_reasoning_effort=${effort}`, '-C', cwd];
  for (const r of images) args.push('-i', r);
  args.push('-');
  return args;
}

/**
 * The tokens of a `codex exec --json` run: the sum of its `turn.completed` usages. Codex counts the cached
 * part inside input_tokens; here it goes apart, like Claude's (input = new tokens, cacheRead = cached).
 * Undefined when Codex reported no usage (an older Codex, or it stopped before finishing a turn).
 */
export function codexTokens(stdout: string): CostEntry['tokens'] {
  let found = false;
  const t = { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 };
  const n = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : 0);
  for (const line of stdout.split('\n')) {
    if (!line.includes('turn.completed')) continue;
    try {
      const ev = JSON.parse(line);
      if (ev?.type !== 'turn.completed' || !ev.usage) continue;
      const cached = n(ev.usage.cached_input_tokens);
      t.input += Math.max(0, n(ev.usage.input_tokens) - cached);
      t.cacheRead += cached;
      t.cacheWrite += n(ev.usage.cache_write_input_tokens);
      t.output += n(ev.usage.output_tokens);
      found = true;
    } catch {
      /* not an event */
    }
  }
  return found ? t : undefined;
}

/** Why a `codex exec --json` run failed: its last error event, else the end of stderr. */
function codexError(stdout: string, stderr: string): string {
  let msg = '';
  for (const line of stdout.split('\n')) {
    if (!line.includes('error') && !line.includes('turn.failed')) continue;
    try {
      const ev = JSON.parse(line);
      const m = ev?.type === 'error' ? ev.message : ev?.type === 'turn.failed' ? ev.error?.message : undefined;
      if (typeof m === 'string' && m.trim()) msg = m.trim();
    } catch {
      /* not an event */
    }
  }
  return msg || stderr.trim().split('\n').slice(-4).join(' ');
}

export async function generateWithCodex(job: ImageJob): Promise<{ ok: boolean; error?: string; tokens?: CostEntry['tokens'] }> {
  const target = path.join(job.cwd, job.file);
  fs.mkdirSync(path.dirname(target), { recursive: true });
  const before = fs.existsSync(target) ? fs.statSync(target).mtimeMs : 0;

  const refs = job.references.map((r) => (path.isAbsolute(r) ? r : path.join(job.cwd, r))).filter((r) => fs.existsSync(r));
  const robly = job.roblyReference && fs.existsSync(job.roblyReference) && !refs.includes(job.roblyReference) ? [job.roblyReference] : [];
  const styles = (job.styleReferences ?? []).filter((r) => fs.existsSync(r) && !refs.includes(r) && !robly.includes(r));
  const instructions = [
    'Generate exactly one image with your image generation tool, using the prompt below verbatim.',
    `Save it as a PNG at ${job.file.replace(/\\/g, '/')} (${job.shape ?? 'portrait 9:16, at least 1080x1920'}).`,
    refs.length ? `The first ${refs.length} attached image(s) are references: keep the same people, clothes and objects.` : '',
    robly.length && job.mascot
      ? `Attached image ${refs.length + 1} is ${job.mascot}, the brand's official mascot: draw it exactly like that (shape, face, colors and details); only its pose and the light of the scene may change.`
      : robly.length
      ? `Attached image ${refs.length + 1} is Robly, the brand's official robot: draw the robot exactly like it (head and visor shape, cyan eyes, blue ear discs, «R» badge on the chest, colors), as a 3D character lit like the scene; only its pose may change.`
      : '',
    styles.length
      ? `The last ${styles.length} attached image(s) are frames of the video this image is the cover of. Their visual style wins over every other reference: same drawing or rendering technique, line, palette, texture, light and character design, for everything in the image (people and the robot included; only the brand logo stays as it is). Never copy their subtitles, text, watermark or layout.`
      : '',
    'Do not create, edit or delete any other file. Reply with the saved path only.',
    '',
    'PROMPT:',
    job.prompt,
  ]
    .filter((l) => l !== '')
    .join('\n');

  const codex = job.model && job.effort ? { model: job.model, effort: job.effort } : loadSettings().codex;
  const args = codexArgs(job.cwd, job.model ?? codex.model, job.effort ?? codex.effort, [...refs, ...robly, ...styles]);

  const res = await runCli('codex', args, {
    cwd: job.cwd,
    input: instructions,
    timeoutMs: 6 * 60_000,
    signal: job.signal,
  });
  const after = fs.existsSync(target) ? fs.statSync(target).mtimeMs : 0;
  const tokens = codexTokens(res.stdout);
  if (after > before) return { ok: true, tokens };
  const tail = codexError(res.stdout, res.stderr);
  return { ok: false, tokens, error: job.signal?.aborted ? 'Cancelado' : `Codex no guardó la imagen. ${tail}`.trim() };
}
