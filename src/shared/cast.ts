// The voices of the characters. A line in a balloon is also said out loud, with a voice of its own, so
// whoever only listens to the video follows it too (owner's decision, 23 Dec 2026: Caricatura 2D left 11 s
// of music alone while the balloons told the joke).
import { isClipScene, sceneDuration, sceneKind, sceneNarration, type Scene, type Script } from './schemas';
import type { VoiceChoice, VoiceOption } from './types';
import type { VisualStyle } from './visualStyles';
import { voiceLanguage } from './voiceFilter';

/** Styles told with balloons: every character's line is a voice take, also in clips (the montage mutes them). */
const TALKING_STYLES: readonly VisualStyle[] = ['caricatura2d', 'comic'];
export const isTalkingStyle = (style?: VisualStyle) => !!style && TALKING_STYLES.includes(style);

export type Gender = 'female' | 'male';
export interface CharacterLine { who: string; text: string; gender?: Gender }

const genderOf = (t: unknown): Gender | undefined =>
  typeof t !== 'string' ? undefined : /\b(mujer|niña|woman|girl|female)\b/i.test(t) ? 'female' : /\b(hombre|niño|man|boy|male)\b/i.test(t) ? 'male' : undefined;

/**
 * Pure: what a character says in a scene and needs a voice take. Null when nobody speaks, or when the clip
 * itself carries the voice (a real_clip outside the talking styles).
 */
export function characterLine(s: Scene, talking: boolean, people?: unknown): CharacterLine | null {
  if (['logo', 'final'].includes(sceneKind(s.tipo)) || (isClipScene(s) && !talking)) return null;
  const d = (s as { dialogo?: { quien?: string; texto?: string; voz?: string } | null }).dialogo;
  const text = d?.texto?.trim();
  if (!text) return null;
  const who = d?.quien?.trim() || 'Personaje';
  // Scripts from before «voz» existed: the character's description («a 45-year-old woman»), or the ending of the name.
  // ponytail: only a first guess for old scripts; the person changes the voice in Voz.
  const byName = /a$/i.test(who) ? 'female' : /o$/i.test(who) ? 'male' : undefined;
  return { who, text, gender: genderOf(d?.voz) ?? genderOf((people as Record<string, unknown> | undefined)?.[who]) ?? byName };
}

/** A shorter scene may go without a voice: a beat, not a hole. */
const MAX_SILENT_S = 1.5;

/** Pure: scenes where nothing would be heard but music, as problems for the brain to fix. */
export function silentProblems(script: Script): string[] {
  return script.escenas.flatMap((s) => {
    if (['logo', 'final'].includes(sceneKind(s.tipo)) || sceneDuration(s) <= MAX_SILENT_S) return [];
    const n = sceneNarration(s);
    const speaks = (s as { dialogo?: { texto?: string } | null }).dialogo?.texto?.trim();
    if (speaks || (n && /narrador/i.test(n.who))) return [];
    return [
      n
        ? `${s.id}: la frase de ${n.who} está en "locucion" y no sonaría: "locucion" es solo del Narrador; pásala a "dialogo".`
        : `${s.id}: dura ${sceneDuration(s).toFixed(1)} s y nadie habla. Dale una frase al narrador ("locucion") o al personaje ("dialogo"); un grito del remate también va en "dialogo".`,
    ];
  });
}

const WORDS_PER_S = 2.6;

/** Pure: scenes where the narrator and a character both speak and would overlap: a clip (4 s), or too short for both. */
export function overlapProblems(script: Script): string[] {
  return script.escenas.flatMap((s) => {
    if (['logo', 'final'].includes(sceneKind(s.tipo))) return [];
    const n = sceneNarration(s);
    const d = (s as { dialogo?: { texto?: string } | null }).dialogo?.texto?.trim();
    if (!n || !d) return [];
    if (isClipScene(s)) return [`${s.id}: es real_clip y hablan el narrador y un personaje; no caben sin encimarse. Deja una sola voz y pasa la otra a otra escena.`];
    const need = `${n.text.replace(/\[[^\]]*\]/g, '')} ${d}`.split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w)).length / WORDS_PER_S;
    return sceneDuration(s) < need
      ? [`${s.id}: dura ${sceneDuration(s).toFixed(1)} s y las frases del narrador y del personaje, una después de la otra, piden ${(need + 0.4).toFixed(1)} s. Alarga la escena, acorta las frases o pasa una a otra escena.`]
      : [];
  });
}

/**
 * Pure: the voice of each character. A saved one stays while it is of the narrator's provider and not the
 * narrator's own; the rest get a Spanish voice of their gender that nobody else in the video uses. The
 * person's own cloned voices are never picked alone (they come without a gender). Without any voice to
 * choose from, the narrator's: a repeated voice is better than a silent scene.
 */
export function castVoices(people: { who: string; gender?: Gender }[], voices: VoiceOption[], narrator: VoiceChoice, saved: Record<string, VoiceChoice> = {}): Record<string, VoiceChoice> {
  const out: Record<string, VoiceChoice> = {};
  for (const { who } of people) {
    const v = saved[who];
    if (v && v.provider === narrator.provider && v.voiceId !== narrator.voiceId) out[who] = v;
  }
  for (const { who, gender } of people) {
    if (out[who]) continue;
    const used = new Set([narrator.voiceId, ...Object.values(out).map((v) => v.voiceId)]);
    const known = voices.filter((v) => v.gender && v.id !== narrator.voiceId);
    const right = (v: VoiceOption) => !gender || v.gender!.toLowerCase() === gender;
    const es = (v: VoiceOption) => voiceLanguage(v) === 'es';
    const free = (v: VoiceOption) => !used.has(v.id);
    const pick =
      known.find((v) => free(v) && right(v) && es(v)) ?? known.find((v) => right(v) && es(v)) ?? known.find((v) => free(v) && right(v)) ?? known.find((v) => free(v) && es(v));
    out[who] = pick ? { provider: narrator.provider, voiceId: pick.id, voiceName: pick.name } : narrator;
  }
  return out;
}
