// Modo automático: an episode with its script approved and every later choice already made runs Imágenes →
// Videos → Voz → Render final on its own, writes the ad texts and the miniatura, and sends them to the panel
// with the video. It never marks the episode delivered nor approves Entrega: that is the person's. Queued
// episodes run one after another, never at the same time (renders share the computer).
import type { CoverStyle } from './covers';
import type { EpisodeState, StepId } from './types';

/** queued: waiting its turn · running: on `step` · review: done, waiting for your approval · error: stopped on `error`. */
export interface AutoState {
  state: 'queued' | 'running' | 'review' | 'error';
  queuedAt: string;
  step?: StepId;
  error?: string;
  /** The miniatura it makes and sends (chosen when it was queued). */
  coverStyle?: CoverStyle;
  /** Video, texts and miniatura are in the panel (not delivered). */
  uploaded?: boolean;
}

/** The steps it runs and approves, in order. Entrega is made and sent but never approved. */
export const AUTO_STEPS = ['images', 'videos', 'voice', 'render'] as const;

/** One choice the episode needs before it can run alone. `step`: where it is made. */
export interface AutoCheck {
  id: 'script' | 'voice' | 'clips' | 'feed' | 'delivered';
  label: string;
  ok: boolean;
  detail: string;
  step?: StepId;
}

type AutoEpisode = Pick<EpisodeState, 'steps' | 'voice' | 'videoConfig' | 'feed45' | 'source' | 'voiceUnlimited' | 'voiceCreditLimit'>;

/** The panel of Producción de redes is where it sends things. */
export const sendsToPanel = (e: Pick<EpisodeState, 'source'>) => e.source?.id === 'produccion-redes';

/** Pure: everything the episode must have chosen, as a checklist. `clipScenes`: scenes of its script that are clips. */
export function autoChecklist(e: AutoEpisode, clipScenes: number): AutoCheck[] {
  const out: AutoCheck[] = [];
  const s = e.steps;
  out.push({ id: 'script', label: 'Guion aprobado', ok: s.script.status === 'approved', detail: 'El modo automático empieza después del guion.', step: 'script' });
  if (!s.voice.skipped && s.voice.status !== 'approved')
    out.push({
      id: 'voice',
      label: 'Voz del narrador',
      ok: !!e.voice,
      detail: e.voice ? `${e.voice.voiceName}${e.voiceUnlimited ? ' · sin límite de créditos' : e.voiceCreditLimit ? ` · límite ${e.voiceCreditLimit} créditos` : ''}` : 'Elige la voz en el paso Voz.',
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
export function autoBlock(e: AutoEpisode, clipScenes: number): string | null {
  const miss = autoChecklist(e, clipScenes).find((c) => !c.ok);
  return miss ? `${miss.label}: ${miss.detail}` : null;
}

/** Pure: the next episode to run: the queued one that was queued first. */
export function nextAuto<T extends { auto?: AutoState }>(episodes: T[]): T | undefined {
  return episodes.filter((e) => e.auto?.state === 'queued').sort((a, b) => a.auto!.queuedAt.localeCompare(b.auto!.queuedAt))[0];
}
