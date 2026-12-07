// Image generation through the Codex CLI (`codex exec`), as the playbook describes: the prompt is
// written to stdin, references go with -i, and Codex saves one PNG at the requested path.
import fs from 'node:fs';
import path from 'node:path';
import { runCli } from '../proc';
import { loadSettings } from '../store';
import type { CodexEffort, CodexModel } from '@shared/types';

export interface ImageJob {
  cwd: string;
  file: string;
  prompt: string;
  /** Relative to cwd, or absolute (brand files of the playbook). */
  references: string[];
  /**
   * Finished pieces of the same brand to match in finish and style only (the miniaturas of the
   * playbook): their text, people and business are never copied. Absolute paths.
   */
  styleReferences?: string[];
  /** The official Robly (absolute path), for an image where the robot appears. */
  roblyReference?: string;
  /** How Codex is asked to frame it (default portrait 9:16, at least 1080x1920). */
  shape?: string;
  /** The agent model and effort (default: the ones in Ajustes → Proveedores → Codex). */
  model?: CodexModel;
  effort?: CodexEffort;
  signal?: AbortSignal;
}

/** The arguments of `codex exec`, with the model and effort chosen in AdFlow instead of ~/.codex/config.toml. */
export function codexArgs(cwd: string, model: CodexModel, effort: CodexEffort, images: string[]): string[] {
  const args = ['exec', '--skip-git-repo-check', '--sandbox', 'workspace-write', '-m', model, '-c', `model_reasoning_effort=${effort}`, '-C', cwd];
  for (const r of images) args.push('-i', r);
  args.push('-');
  return args;
}

export async function generateWithCodex(job: ImageJob): Promise<{ ok: boolean; error?: string }> {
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
    robly.length
      ? `Attached image ${refs.length + 1} is Robly, the brand's official robot: draw the robot exactly like it (head and visor shape, cyan eyes, blue ear discs, «R» badge on the chest, colors), as a 3D character lit like the scene; only its pose may change.`
      : '',
    styles.length
      ? `The last ${styles.length} attached image(s) are STYLE references only: finished thumbnails of the same brand. Match their level of finish (photorealistic, cinematic light, glow, depth), the 3D look of the robot, the typography treatment and how full and layered the layout is. Never copy their text, people, business, devices or exact composition.`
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
  if (after > before) return { ok: true };
  const tail = (res.stderr || res.stdout).trim().split('\n').slice(-4).join(' ');
  return { ok: false, error: job.signal?.aborted ? 'Cancelado' : `Codex no guardó la imagen. ${tail}`.trim() };
}
