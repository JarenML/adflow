// Modo automático: an episode with its script approved and every later choice already made runs Imágenes →
// Videos → Voz → Render final on its own, writes the ad texts and the miniatura, and sends them to the panel
// with the video. It never marks the episode delivered nor approves Entrega: that is the person's. Queued
// episodes run one after another, never at the same time (renders share the computer).
import { COVER_STYLES, STYLE_VARIANT, type CoverItem, type CoverState, type CoverStyle } from './covers';
import { firstPending, STEPS, type EpisodeState, type StepId } from './types';

/** queued: waiting its turn · running: on `step` · review: done, waiting for your approval · error: stopped on `error`. */
export interface AutoState {
  state: 'queued' | 'running' | 'review' | 'error';
  queuedAt: string;
  step?: StepId;
  error?: string;
  /** The miniaturas it makes and sends (chosen when it was queued; none or «ambas»: every style). */
  coverStyle?: CoverStyle | 'ambas';
  /**
   * Queued before its script exists (MCP): it takes the episode and writes the script first. approve: goes on if
   * the script passes every check; review: stops there for someone to read it.
   */
  fromScript?: 'approve' | 'review';
  /** Video, texts and miniatura are in the panel (not delivered). */
  uploaded?: boolean;
}

/** The steps it runs and approves, in order. Entrega is made and sent but never approved. */
export const AUTO_STEPS = ['images', 'videos', 'voice', 'render'] as const;

/** One choice the episode needs before it can run alone. `step`: where it is made. */
export interface AutoCheck {
  id: 'pending' | 'script' | 'voice' | 'clips' | 'feed' | 'delivered';
  label: string;
  ok: boolean;
  detail: string;
  step?: StepId;
}

type AutoEpisode = Pick<EpisodeState, 'steps' | 'voice' | 'videoConfig' | 'feed45' | 'source' | 'voiceUnlimited' | 'voiceCreditLimit'>;

/** The panel of Producción de redes is where it sends things. */
export const sendsToPanel = (e: Pick<EpisodeState, 'source'>) => e.source?.id === 'produccion-redes';

/** Pure: everything the episode must have chosen, as a checklist. `clipScenes`: scenes of its script that are clips. */
export function autoChecklist(e: AutoEpisode, clipScenes: number, fromScript = false): AutoCheck[] {
  const out: AutoCheck[] = [];
  const s = e.steps;
  if (!fromScript) out.push({ id: 'script', label: 'Guion aprobado', ok: s.script.status === 'approved', detail: 'El modo automático empieza después del guion.', step: 'script' });
  const pending = firstPending(s);
  if (pending) out.push({ id: 'pending', label: 'Cambios del chat', ok: false, detail: `Aplica o descarta los de ${STEPS.find((x) => x.id === pending)!.label}.`, step: pending });
  if (!s.voice.skipped && s.voice.status !== 'approved')
    out.push({
      id: 'voice',
      label: 'Voz del narrador',
      ok: !!e.voice,
      detail: e.voice ? `${e.voice.voiceName}${e.voiceUnlimited ? ' · sin límite de créditos' : e.voice.provider === 'elevenlabs' && e.voiceCreditLimit ? ` · límite ${e.voiceCreditLimit} créditos` : ''}` : 'Elige la voz en el paso Voz.',
      step: 'voice',
    });
  if (!s.videos.skipped && s.videos.status !== 'approved' && clipScenes > 0)
    out.push({
      id: 'clips',
      label: `Modelo de los clips (${clipScenes})`,
      ok: !!e.videoConfig,
      detail: e.videoConfig ? `${e.videoConfig.model} · ${e.videoConfig.resolution}` : 'Elige proveedor, modelo y resolución en el paso Videos.',
      step: 'videos',
    });
  if (sendsToPanel(e)) out.push({ id: 'feed', label: 'Video 4:5 para el panel', ok: e.feed45 !== false, detail: 'El panel publica los feeds en 4:5: se renderiza con el 9:16.' });
  if (s.publish.status === 'approved') out.push({ id: 'delivered', label: 'Sin entregar', ok: false, detail: 'Este episodio ya está entregado.' });
  return out;
}

/** Pure: why this episode cannot go in automático yet, or null. */
export function autoBlock(e: AutoEpisode, clipScenes: number, fromScript = false): string | null {
  const miss = autoChecklist(e, clipScenes, fromScript).find((c) => !c.ok);
  return miss ? `${miss.label}: ${miss.detail}` : null;
}

/**
 * Pure: the miniatura styles still to make, one after another. The ilustrada goes last: it is the one that needs
 * Codex, and Entrega shows the last style made. A style already made is not made again.
 */
export function autoCovers(choice: CoverStyle | 'ambas', items: Pick<CoverItem, 'variant' | 'complete'>[], state?: Pick<CoverState, 'status' | 'style'>): CoverStyle[] {
  const done = (s: CoverStyle) =>
    !(state?.style === s && state.status !== 'review') && items.some((i) => i.variant === STYLE_VARIANT[s] && i.complete);
  return [...COVER_STYLES].reverse().filter((s) => (choice === 'ambas' || choice === s) && !done(s));
}

/** Pure: the next episode to run: the queued one that was queued first. */
export function nextAuto<T extends { auto?: AutoState }>(episodes: T[]): T | undefined {
  return episodes.filter((e) => e.auto?.state === 'queued').sort((a, b) => a.auto!.queuedAt.localeCompare(b.auto!.queuedAt))[0];
}
