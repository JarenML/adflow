import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { CLIPS_25D_DIR, type Clip25d } from '@shared/visualStyles';
import { runCli } from './proc';
import { PARALLAX_PY } from './tools/parallax25d';

/** DepthFlow lives in its own venv (Python 3.12, torch with CUDA), outside AdFlow and the playbook. */
export const DEPTHFLOW_DIR = path.join(process.env.LOCALAPPDATA ?? path.join(os.homedir(), 'AppData', 'Local'), 'AdFlow', 'tools', 'depthflow');
const PYTHON = path.join(DEPTHFLOW_DIR, '.venv', process.platform === 'win32' ? 'Scripts/python.exe' : 'bin/python');

/** How to install it on a PC that does not have it (needs uv and an NVIDIA GPU). */
export const INSTALL_25D = `cd "${DEPTHFLOW_DIR}" && uv venv -p 3.12 .venv && uv pip install -p .venv torch torchvision --index-url https://download.pytorch.org/whl/cu128 && uv pip install -p .venv depthflow`;

export const has25d = () => fs.existsSync(PYTHON);

const MANIFEST = 'plan.json';
const keyOf = (dir: string, c: Clip25d) => `${fs.statSync(path.join(dir, c.image)).mtimeMs}|${c.move}|${c.seconds}`;

/**
 * Makes the 2.5D clip of each real-image scene in <episode>/video-25d/<scene>.mp4. A clip is made
 * again only if its image, move or length changed (video-25d/plan.json remembers them).
 */
export async function make25dClips(dir: string, clips: Clip25d[], log: (t: string) => void, signal?: AbortSignal): Promise<{ made: number; failed: string[] }> {
  const out = path.join(dir, CLIPS_25D_DIR);
  fs.mkdirSync(out, { recursive: true });
  const manifestFile = path.join(out, MANIFEST);
  const done: Record<string, string> = fs.existsSync(manifestFile) ? JSON.parse(fs.readFileSync(manifestFile, 'utf8')) : {};
  const usable = clips.filter((c) => fs.existsSync(path.join(dir, c.image)));
  const todo = usable.filter((c) => done[c.sceneId] !== keyOf(dir, c) || !fs.existsSync(path.join(out, `${c.sceneId}.mp4`)));
  if (!todo.length) return { made: 0, failed: [] };

  fs.writeFileSync(path.join(DEPTHFLOW_DIR, 'parallax_25d.py'), PARALLAX_PY);
  const planFile = path.join(out, '.render-plan.json');
  const outOf = (c: Clip25d) => path.join(out, `${c.sceneId}.mp4`);
  fs.writeFileSync(planFile, JSON.stringify({ width: 720, height: 1280, fps: 24, clips: todo.map((c) => ({ image: path.join(dir, c.image), out: outOf(c), move: c.move, seconds: c.seconds })) }));
  log(`Genera ${todo.length} clip(s) 2.5D: ${todo.map((c) => `${c.sceneId} (${c.move})`).join(', ')}`);
  const r = await runCli(PYTHON, [path.join(DEPTHFLOW_DIR, 'parallax_25d.py'), planFile], { timeoutMs: 30 * 60_000, shell: false, signal, cwd: DEPTHFLOW_DIR });
  fs.rmSync(planFile, { force: true });

  const ok = new Set(r.stdout.split(/\r?\n/).filter((l) => l.startsWith('OK ')).map((l) => path.resolve(l.slice(3).trim())));
  const failed: string[] = [];
  for (const c of todo) {
    if (ok.has(path.resolve(outOf(c)))) done[c.sceneId] = keyOf(dir, c);
    else failed.push(c.sceneId);
  }
  fs.writeFileSync(manifestFile, JSON.stringify(done, null, 2));
  if (failed.length) log(`No salieron en 2.5D: ${failed.join(', ')} (${(r.stdout.match(/^ERR .*$/m)?.[0] ?? r.stderr.trim().split(/\r?\n/).pop() ?? '').slice(0, 200)})`);
  return { made: todo.length - failed.length, failed };
}
