// «Intermedia» miniaturas: between the minimalist one and Codex's poster. Codex draws ONE scene with no text
// at all and AdFlow sets the title, the logo and the closing over it with the minimalist typography
// (minimalCover.ts), so the letters are always sharp and well spelled.
import { z } from 'zod';
import { COVERS_DIR } from './covers';
import type { VideoFormat } from './finalVideo';
import { coverTextSchema, DEFAULT_ACCENT, highlightProblem } from './minimalCover';

export const MID_DIR = `${COVERS_DIR}/intermedia`;
export const MID_PLAN = `${COVERS_DIR}/intermedia.json`;
/** Codex's scene, without text; and the finished miniatura. */
export const midRaw = (f: VideoFormat) => `${MID_DIR}/escena-${f}.png`;
export const midFile = (f: VideoFormat) => `${MID_DIR}/miniatura-${f}.jpg`;

export const midPlanSchema = z.object({
  texto: coverTextSchema,
  /** Images given to Codex: the episode's (relative) or the playbook's brand files (absolute). */
  referencias: z.array(z.string()).max(6).default([]),
  /** Frames of the final video that show its visual style. */
  estilo: z.array(z.string()).max(3).default([]),
  logo: z.string().nullable().default(null),
  marca: z.string().default(''),
  acento: z
    .string()
    .regex(/^#[0-9a-fA-F]{6}$/)
    .default(DEFAULT_ACCENT),
  prompts: z.object({ '9x16': z.string().min(40), '4x5': z.string().min(40) }),
});
export type MidPlan = z.infer<typeof midPlanSchema>;

/** Pure: what is wrong with a plan beyond its shape. */
export function midPlanProblems(plan: MidPlan, exists: (rel: string) => boolean): string[] {
  return [...(plan.logo && !exists(plan.logo) ? [`logo: no existe ${plan.logo}`] : []), ...highlightProblem(plan.texto)];
}
