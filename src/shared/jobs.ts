// Jobs: what is being made and is not finished, grouped by what it needs now.
import { toTeamStatus } from './progress';
import { STEP_IDS, type EpisodeState, type StepId } from './types';

/** In the order the view shows them: what waits for the person first. */
export const JOB_GROUPS = ['error', 'review', 'working', 'queued', 'idle'] as const;
export type JobGroup = (typeof JOB_GROUPS)[number];

type JobEpisode = Pick<EpisodeState, 'steps' | 'current' | 'publication' | 'delivered' | 'reworking' | 'auto'>;

/** Pure: its group, or null when it is not a job: not started yet, delivered or published (they are in the Biblioteca). */
export function jobGroup(e: JobEpisode): JobGroup | null {
  const { status } = toTeamStatus(e);
  if (status === 'terminado' || status === 'publicado') return null;
  // Modo automático can queue an episode before its script exists.
  if (e.auto?.state === 'running') return 'working';
  if (e.auto?.state === 'queued') return 'queued';
  if (status === 'pendiente') return null;
  const has = (s: string) => Object.values(e.steps).some((x) => x.status === s);
  if (has('working')) return 'working';
  if (e.auto?.state === 'error' || has('error')) return 'error';
  if (e.auto?.state === 'review' || has('review')) return 'review';
  return 'idle';
}

/** Pure: the step the group is about (the one that failed, waits or runs), otherwise the current one. */
export function jobStep(e: JobEpisode, group: JobGroup): StepId {
  if (e.auto?.step && (e.auto.state === 'running' || e.auto.state === 'error')) return e.auto.step;
  return STEP_IDS.find((s) => e.steps[s].status === group) ?? toTeamStatus(e).step ?? e.current;
}
