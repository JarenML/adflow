// Contracts of the files the brain writes in each episode folder. They follow the format the
// Robles.AI episodes already use (escenas.json), so an episode made by hand and one made with
// AdFlow are interchangeable. Unknown fields are kept (passthrough).
import { z } from 'zod';

const textList = z.union([z.array(z.string()), z.string()]).optional();

export const narrationSchema = z
  .object({
    quien: z.string().default('Narrador'),
    tono: z.string().optional().default(''),
    texto: z.string().default(''),
  })
  .passthrough();

export const sceneSchema = z
  .object({
    id: z.string(),
    inicio: z.number().optional(),
    fin: z.number().optional(),
    duracion_s: z.number().optional(),
    tipo: z.string(),
    imagen: z.string().optional(),
    locucion: z.union([narrationSchema, z.string(), z.null()]).optional(),
    texto_pantalla: textList,
    descripcion: z.string().optional(),
    prompt_imagen: z.string().optional(),
    transicion_salida: z.string().optional(),
    motor: z.string().optional(),
    motivo: z.string().optional(),
  })
  .passthrough();

export const scriptSchema = z
  .object({
    serie: z.string().optional(),
    episodio: z.union([z.number(), z.string()]).optional(),
    titulo: z.string().optional(),
    solucion: z.string().optional(),
    formato: z.record(z.string(), z.unknown()).optional(),
    voz: z.unknown().optional(),
    bloque_estilo_imagen: z.string().optional(),
    bloque_personajes: z.unknown().optional(),
    escenarios: z.unknown().optional(),
    pendientes: z.array(z.string()).optional(),
    escenas: z.array(sceneSchema).min(1),
  })
  .passthrough();

export type Scene = z.infer<typeof sceneSchema>;
export type Script = z.infer<typeof scriptSchema>;

export const imagePromptsSchema = z.object({
  imagenes: z
    .array(
      z.object({
        escena: z.string(),
        archivo: z.string(),
        prompt: z.string().min(20),
        referencias: z.array(z.string()).default([]),
        /** Search (in English) for a real archive photo; without a free one, the prompt is drawn. */
        foto_archivo: z.string().trim().min(3).optional().catch(undefined),
        /** «Personajes con vida» (life.ts): this scene has a second drawing with what moves. */
        vida: z
          .object({ boca: z.string().trim().min(3).optional().catch(undefined), brazo: z.string().trim().min(3).optional().catch(undefined) })
          .optional()
          .catch(undefined),
      }),
    )
    .min(1),
});
export type ImagePrompts = z.infer<typeof imagePromptsSchema>;

export const videoPromptsSchema = z.object({
  clips: z
    .array(
      z.object({
        escena: z.string(),
        imagen: z.string(),
        archivo: z.string(),
        prompt: z.string().min(20),
        audio: z.boolean().default(false),
        duracion_s: z.number().default(4),
      }),
    )
    // Empty when the script has no clip scenes (AdFlow writes it; Claude never does).
    .max(6),
});
export type VideoPrompts = z.infer<typeof videoPromptsSchema>;

/** Seconds a scene lasts, from duracion_s or inicio/fin. */
export function sceneDuration(s: Scene): number {
  if (typeof s.duracion_s === 'number') return s.duracion_s;
  if (typeof s.inicio === 'number' && typeof s.fin === 'number') return Math.max(0, s.fin - s.inicio);
  if (s.tipo.startsWith('logo')) return 2.5;
  if (s.tipo.includes('final')) return 6.36;
  return 0;
}

export function sceneNarration(s: Scene): { who: string; tone: string; text: string } | null {
  const l = s.locucion;
  if (!l) return null;
  if (typeof l === 'string') return l.trim() ? { who: 'Narrador', tone: '', text: l } : null;
  return l.texto?.trim() ? { who: l.quien ?? 'Narrador', tone: l.tono ?? '', text: l.texto } : null;
}

export function screenTexts(s: Scene): string[] {
  const t = s.texto_pantalla;
  if (!t) return [];
  return Array.isArray(t) ? t : [t];
}

/** Seconds a text needs on screen to be read: 0.3 s a word, never under 0.7 s (anidoodle's craft bar). */
export const readSeconds = (text: string) => Math.max(0.7, 0.3 * (text.match(/[\p{L}\p{N}]+/gu)?.length ?? 0));

/**
 * Scenes whose on-screen texts, one after the other, need more time than the scene lasts. The logo
 * and the closing scene are templates and are left out.
 */
export function readingProblems(script: Script): { id: string; words: number; need: number; has: number }[] {
  return script.escenas.flatMap((s) => {
    const kind = sceneKind(s.tipo);
    const texts = screenTexts(s).filter((t) => t.trim());
    if (kind === 'logo' || kind === 'final' || !texts.length) return [];
    const need = texts.reduce((a, t) => a + readSeconds(t), 0);
    const has = sceneDuration(s);
    const words = texts.reduce((a, t) => a + (t.match(/[\p{L}\p{N}]+/gu)?.length ?? 0), 0);
    return has > 0 && need > has + 0.05 ? [{ id: s.id, words, need, has }] : [];
  });
}

/** Longest a clip scene may last in the script: the clips are generated at 4 s. */
export const MAX_CLIP_S = 4;

/** Clip scenes of the script that last longer than MAX_CLIP_S, as problems for the brain to fix. */
export function longClipProblems(script: Script): string[] {
  return script.escenas
    .filter((s) => isClipScene(s) && sceneDuration(s) > MAX_CLIP_S + 0.05)
    .map((s) => `${s.id}: es real_clip y dura ${sceneDuration(s).toFixed(2)} s; un clip dura como máximo ${MAX_CLIP_S} s.`);
}

/**
 * Most words of a character's line in a clip. The video model starts talking about 0.6 s in and says
 * some 2.5 words a second, so a longer line is cut at the end of the 4 s clip (it happened: «Rocky
 * tiene ci…», Dec 2026).
 */
export const MAX_DIALOGUE_WORDS = 6;

const words = (t: string) => t.split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w)).length;

/** Clip scenes whose line does not fit: too many words, or a scene shorter than the clip that says it. */
export function dialogueProblems(script: Script): string[] {
  const out: string[] = [];
  for (const s of script.escenas) {
    const text = (s as { dialogo?: { texto?: string } | null }).dialogo?.texto?.trim();
    if (!isClipScene(s) || !text) continue;
    const n = words(text);
    if (n > MAX_DIALOGUE_WORDS) out.push(`${s.id}: la frase del personaje tiene ${n} palabras («${text}»); en un clip de ${MAX_CLIP_S} s caben ${MAX_DIALOGUE_WORDS} como máximo, o se corta.`);
    if (sceneDuration(s) < MAX_CLIP_S - 0.05) out.push(`${s.id}: es un clip con diálogo y dura ${sceneDuration(s).toFixed(2)} s; debe durar ${MAX_CLIP_S} s (el clip completo), o la frase se corta en el video.`);
  }
  return out;
}

/**
 * Most AI video clips one episode may have: the playbook asks for 2–3 (master prompt, Paso 3), in this
 * order: the hook, the `costo` line, the `espejo` gesture. Any other dialogue goes to the narrator.
 */
export const MAX_CLIPS = 3;

/** More clip scenes than MAX_CLIPS, as a problem for the brain to fix (each extra clip spends credits). */
export function tooManyClipsProblem(script: Script): string | null {
  const clips = script.escenas.filter(isClipScene).map((s) => s.id);
  return clips.length > MAX_CLIPS
    ? `Hay ${clips.length} escenas real_clip (${clips.join(', ')}) y el máximo es ${MAX_CLIPS}. Deja como clip solo, en este orden: el gancho, la línea del costo y el gesto del espejo. Las demás pasan a real_imagen y su diálogo lo dice el narrador sobre la imagen.`
    : null;
}

export type SceneKind = 'real' | '2d' | 'logo' | 'final' | 'other';

/**
 * Whether the script decided this scene is an AI video clip (tipo real_clip). The script is the only
 * place that decides it: Videos takes exactly these scenes, and adding or removing a clip there
 * changes the scene's tipo in escenas.json.
 */
export function isClipScene(s: { tipo: string }): boolean {
  const t = s.tipo.toLowerCase();
  return t.startsWith('real') && t.includes('clip');
}

export function sceneKind(tipo: string): SceneKind {
  const t = tipo.toLowerCase();
  if (t.startsWith('logo')) return 'logo';
  if (t.includes('final')) return 'final';
  if (t.startsWith('2d')) return '2d';
  if (t.startsWith('real')) return 'real';
  return 'other';
}

export interface ScriptCheck {
  id: string;
  label: string;
  ok: boolean;
  detail: string;
}
