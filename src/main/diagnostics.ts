// First-run checks: what this computer has and what is missing. Nothing here spends credits.
import type { DiagnosticItem, Settings } from '@shared/types';
import { runCli } from './proc';
import { playbookReady, sectionStatus } from './playbook';
import { activePlaybook } from './store';

async function version(cmd: string, args: string[]): Promise<{ ok: boolean; out: string }> {
  const r = await runCli(cmd, args, { timeoutMs: 20_000 });
  const out = (r.stdout || r.stderr).trim().split('\n')[0] ?? '';
  return { ok: r.code === 0, out };
}

/**
 * What AdFlow can install from Diagnóstico, by item id: a fixed command per tool (the renderer only sends
 * the id, never a command). The pip ones need Python and Codex/Claude need Node (npm); Node, Python and
 * ffmpeg come from winget, so only on Windows.
 */
const INSTALLERS: Record<string, { cmd: string; args: string[]; needs?: 'python' | 'node'; windowsOnly?: boolean }> = {
  edge: { cmd: 'python', args: ['-m', 'pip', 'install', '--upgrade', 'edge-tts'], needs: 'python' },
  whisper: { cmd: 'python', args: ['-m', 'pip', 'install', '--upgrade', 'faster-whisper'], needs: 'python' },
  codex: { cmd: 'npm', args: ['install', '-g', '@openai/codex'], needs: 'node' },
  claude: { cmd: 'npm', args: ['install', '-g', '@anthropic-ai/claude-code'], needs: 'node' },
  node: { cmd: 'winget', args: ['install', '-e', '--id', 'OpenJS.NodeJS.LTS', '--accept-source-agreements', '--accept-package-agreements'], windowsOnly: true },
  python: { cmd: 'winget', args: ['install', '-e', '--id', 'Python.Python.3.12', '--accept-source-agreements', '--accept-package-agreements'], windowsOnly: true },
  ffmpeg: { cmd: 'winget', args: ['install', '-e', '--id', 'Gyan.FFmpeg', '--accept-source-agreements', '--accept-package-agreements'], windowsOnly: true },
};

const NEEDS_LABEL = { python: 'Instala Python primero', node: 'Instala Node.js primero' } as const;

/** The install offer of a missing item, or none when AdFlow cannot install it here. */
function installFor(id: string, have: { python: boolean; node: boolean }): DiagnosticItem['install'] {
  const i = INSTALLERS[id];
  if (!i || (i.windowsOnly && process.platform !== 'win32')) return undefined;
  return { command: [i.cmd, ...i.args].join(' '), ...(i.needs && !have[i.needs] ? { blockedBy: NEEDS_LABEL[i.needs] } : {}) };
}

/**
 * Installs one tool from Diagnóstico. Up to 10 minutes; the last lines of its output come back so the
 * person sees why it failed. A tool installed with winget may need AdFlow restarted to be found (PATH).
 */
export async function installTool(id: string): Promise<{ ok: boolean; output: string }> {
  const i = INSTALLERS[id];
  if (!i || (i.windowsOnly && process.platform !== 'win32')) return { ok: false, output: 'AdFlow no puede instalar esta herramienta en esta computadora.' };
  const r = await runCli(i.cmd, i.args, { timeoutMs: 10 * 60_000 });
  const output = `${r.stdout}\n${r.stderr}`.trim().split(/\r?\n/).filter(Boolean).slice(-6).join('\n');
  return { ok: r.code === 0, output: output || (r.code === 0 ? 'Instalado.' : `Terminó con código ${r.code}.`) };
}

export async function runDiagnostics(settings: Settings): Promise<DiagnosticItem[]> {
  const pb = activePlaybook(settings);
  const [claude, codex, node, python, ffmpeg, edge, whisper] = await Promise.all([
    version('claude', ['--version']),
    version('codex', ['--version']),
    version('node', ['--version']),
    version('python', ['--version']),
    version('ffmpeg', ['-version']),
    runCli('python', ['-c', 'import edge_tts'], { timeoutMs: 20_000, shell: false }),
    runCli('python', ['-c', 'import faster_whisper'], { timeoutMs: 30_000, shell: false }),
  ]);
  const ready = playbookReady(pb);
  const missingSections = ready.ok ? sectionStatus(pb).filter((s) => !s.found).map((s) => s.id) : [];

  const have = { python: python.ok, node: node.ok };
  const items: DiagnosticItem[] = [
    {
      id: 'claude',
      label: 'Claude Code (agente)',
      ok: claude.ok,
      detail: claude.ok ? `${claude.out} · usa la sesión iniciada en esta computadora` : 'Instala Claude Code e inicia sesión con tu cuenta.',
      required: true,
    },
    {
      id: 'playbook',
      label: `Playbook · ${pb.name}`,
      ok: ready.ok && missingSections.length === 0,
      detail: !ready.ok
        ? ready.problems.join(' ')
        : missingSections.length
          ? `El prompt maestro no tiene las secciones: ${missingSections.join(', ')}`
          : pb.rootDir,
      required: true,
    },
    {
      id: 'codex',
      label: 'Codex CLI (imágenes)',
      ok: codex.ok,
      detail: codex.ok ? codex.out : 'Instala Codex CLI (npm i -g @openai/codex) e inicia sesión.',
      required: false,
    },
    { id: 'node', label: 'Node.js (Remotion)', ok: node.ok, detail: node.ok ? node.out : 'Instala Node 20 o superior.', required: true },
    { id: 'ffmpeg', label: 'ffmpeg (mezcla y cuadros)', ok: ffmpeg.ok, detail: ffmpeg.ok ? ffmpeg.out.slice(0, 60) : 'Instala ffmpeg y agrégalo al PATH.', required: false },
    { id: 'python', label: 'Python (herramientas)', ok: python.ok, detail: python.ok ? python.out : 'Instala Python 3.10 o superior.', required: false },
    {
      id: 'whisper',
      label: 'faster-whisper (transcripción)',
      ok: whisper.code === 0,
      detail: whisper.code === 0 ? 'Instalado' : 'pip install faster-whisper',
      required: false,
    },
    {
      id: 'edge',
      label: 'Edge TTS (voz gratis: prueba de narración en el Guion)',
      ok: edge.code === 0,
      detail: edge.code === 0 ? 'Instalado' : 'Opcional: hace falta para «Escuchar la narración» en el Guion.',
      required: false,
    },
  ];
  return items.map((d) => (d.ok ? d : { ...d, install: installFor(d.id, have) }));
}
