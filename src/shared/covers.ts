// Miniaturas (covers) of an episode, made in Entrega: Claude writes the copy and one image prompt per
// format (miniaturas/miniaturas.json), Codex draws them, AdFlow fits each to its exact size and the
// person uploads them to the team's panel, which uses the current one as the post's cover.
import { z } from 'zod';
import type { VideoFormat } from './finalVideo';

export const COVER_FORMATS: VideoFormat[] = ['9x16', '4x5'];
export const COVER_SIZE: Record<VideoFormat, { w: number; h: number }> = { '9x16': { w: 1080, h: 1920 }, '4x5': { w: 1080, h: 1350 } };
/** How Codex is asked to frame each format. */
export const COVER_SHAPE: Record<VideoFormat, string> = {
  '9x16': 'portrait 9:16, 1080x1920 or larger in that same shape',
  '4x5': 'portrait 4:5, 1080x1350 or larger in that same shape',
};

export const COVERS_DIR = 'miniaturas';
export const COVERS_PLAN = `${COVERS_DIR}/miniaturas.json`;
/** Codex's raw image and the final JPEG of each format. */
export const coverRaw = (f: VideoFormat) => `${COVERS_DIR}/miniatura-${f}.png`;
export const coverFile = (f: VideoFormat) => `${COVERS_DIR}/miniatura-${f}.jpg`;

/** What Claude writes: the copy (shown in AdFlow for review) and one prompt per format. */
export const coverPlanSchema = z.object({
  texto: z.object({
    gancho: z.string().min(1),
    destacado: z.array(z.string()).max(3).default([]),
    beneficios: z.array(z.string().min(1)).min(2).max(4),
    cierre: z.string().min(1),
  }),
  /** Images given to Codex: the episode's (relative) or the playbook's brand files (absolute). */
  referencias: z.array(z.string()).max(6).default([]),
  prompts: z.object({ '9x16': z.string().min(40), '4x5': z.string().min(40) }),
});
export type CoverPlan = z.infer<typeof coverPlanSchema>;

/** Where the miniaturas are: being made, ready to review, failed; and the version already in the panel. */
export interface CoverState {
  status: 'working' | 'review' | 'error';
  error?: string;
  /** The cover version the panel recorded, and when (from the last upload). */
  uploaded?: { version: number; at: string };
}

/** A miniatura on disk. */
export interface LocalCover {
  format: VideoFormat;
  file: string;
  url: string;
  size: number;
  mtimeMs: number;
}

/** A cover version as the panel keeps it (SocialCover in robles.ai). */
export interface RemoteCover {
  id: number;
  version: number;
  format: VideoFormat;
  size: number;
  isCurrent: boolean;
  uploadedBy: string | null;
  createdAt: string;
}

/** What Entrega shows next to the miniaturas: the plan, the local images and the panel's versions. */
export interface CoversView {
  plan: CoverPlan | null;
  local: LocalCover[];
  /** false: not an episode of Producción de redes. */
  team: boolean;
  storage: boolean;
  remote: RemoteCover[];
  error?: string;
}

/** Pure: true when the local images changed after the last upload (or were never uploaded). */
export function coversPending(local: LocalCover[], state: CoverState | undefined): boolean {
  if (!local.length) return false;
  if (!state?.uploaded) return true;
  const at = Date.parse(state.uploaded.at);
  return local.some((c) => c.mtimeMs > at);
}
