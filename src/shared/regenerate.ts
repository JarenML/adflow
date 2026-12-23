// «Regenerar»: the episode is made again keeping only what the person chooses. The idea (title, brief), the
// voice, the models and the providers always stay. What is not kept is moved to .adflow/versions, never deleted.
import { STEP_IDS, type StepId, type StepState } from './types';

type Steps = Record<StepId, StepState>;
export type RegenPiece = Exclude<StepId, 'prep'>;

export const REGEN_PIECES: { id: RegenPiece; label: string; hint: string; files: string[] }[] = [
  { id: 'script', label: 'Guion', hint: 'Escenas, locución y textos en pantalla', files: ['guion.md', 'escenas.json'] },
  { id: 'images', label: 'Imágenes', hint: 'La imagen de cada escena', files: ['images-9x16', 'prompts_imagenes.json', 'fotos-archivo.json', '.adflow/images.json'] },
  { id: 'videos', label: 'Clips de video', hint: 'Los clips de IA o los que subiste', files: ['video', 'prompts_video.json', 'prompts_firefly.md', '.adflow/clips.json'] },
  { id: 'voice', label: 'Voces', hint: 'Las tomas del narrador y los personajes', files: ['voces'] },
  { id: 'render', label: 'Video final', hint: 'El montaje, la música y el video renderizado', files: ['remotion', 'musica', 'video-25d', '.adflow/render.json'] },
  { id: 'publish', label: 'Textos y miniaturas', hint: 'Lo de Entrega', files: ['anuncio.md', 'miniaturas'] },
];

/** What each piece is made from: without it, the piece would show another video. */
const NEEDS: Record<RegenPiece, RegenPiece[]> = {
  script: [],
  images: ['script'],
  videos: ['script', 'images'],
  voice: ['script'],
  render: ['script', 'images', 'videos', 'voice'],
  publish: ['script'],
};

export interface RegenOptions {
  keep: RegenPiece[];
  /** Back to Preparación first, to change the style or the kind of video (only when the script is not kept). */
  fromPrep?: boolean;
  /** Goes on alone in modo automático. */
  auto?: boolean;
}

const PIECES = REGEN_PIECES.map((p) => p.id);

/** Pure: the piece exists (a step the format does not use has nothing to keep). */
export const isMade = (steps: Steps, id: RegenPiece) => !steps[id].skipped && ['review', 'approved'].includes(steps[id].status);

/** Pure: of what the person wants to keep, what can be: it exists and so does everything it is made from. */
export function keptPieces(steps: Steps, wanted: readonly RegenPiece[]): RegenPiece[] {
  const out: RegenPiece[] = [];
  for (const p of PIECES) if (wanted.includes(p) && isMade(steps, p) && NEEDS[p].every((n) => steps[n].skipped || out.includes(n))) out.push(p);
  return out;
}

/** Pure: ticking a piece brings what it is made from; unticking it takes away what is made from it. */
export function toggleKeep(steps: Steps, keep: readonly RegenPiece[], id: RegenPiece): RegenPiece[] {
  return keptPieces(steps, keep.includes(id) ? keep.filter((k) => k !== id) : [...keep, id, ...NEEDS[id]]);
}

/** Pure: the pieces already made that will be made again. */
export const remadePieces = (steps: Steps, keep: readonly RegenPiece[]) => PIECES.filter((p) => isMade(steps, p) && !keep.includes(p));

/** Pure: the steps after regenerating. The first one to make is ready; the rest wait for it. */
export function regeneratedSteps(steps: Steps, keep: readonly RegenPiece[], fromPrep = false): Steps {
  // From Preparación the kind of video may change, and with it the steps it does not use.
  if (fromPrep) return Object.fromEntries(STEP_IDS.map((s, i) => [s, { status: i === 0 ? 'review' : 'locked' }])) as Steps;
  const out = { ...steps };
  for (const p of PIECES) {
    if (steps[p].skipped) continue;
    // The texts and miniaturas stay, but the new video has to be delivered again.
    const again = !keep.includes(p) || (p === 'publish' && !keep.includes('render'));
    if (again) out[p] = { status: STEP_IDS.slice(0, STEP_IDS.indexOf(p)).every((s) => out[s].status === 'approved') ? 'ready' : 'locked' };
  }
  return out;
}
