// «Escuchar la narración» in the Guion step: a free test of the whole narration with Edge TTS, before
// any real voice is chosen or credit is spent. Its audio lives apart (.adflow/preview/narracion/) and
// never reaches the video; the real narration is made in the Voz step with the voice the person picks.

/** Edge TTS voices offered for the test (free, Spanish). The first one is the default. */
export const PREVIEW_VOICES = [
  { id: 'es-PE-AlexNeural', label: 'Alex · Perú (hombre)' },
  { id: 'es-PE-CamilaNeural', label: 'Camila · Perú (mujer)' },
  { id: 'es-MX-JorgeNeural', label: 'Jorge · México (hombre)' },
  { id: 'es-MX-DaliaNeural', label: 'Dalia · México (mujer)' },
] as const;

export type PreviewVoiceId = (typeof PREVIEW_VOICES)[number]['id'];

export const isPreviewVoice = (v: unknown): v is PreviewVoiceId => PREVIEW_VOICES.some((p) => p.id === v);

/** Pure: the test voice of a character: of its gender and not the narrator's. */
export const characterPreviewVoice = (narrator: PreviewVoiceId, gender?: 'female' | 'male'): PreviewVoiceId =>
  PREVIEW_VOICES.find((p) => p.id !== narrator && (!gender || p.label.includes(gender === 'female' ? '(mujer)' : '(hombre)')))!.id;

/** One line of the test, in script order. */
export interface PreviewLine {
  sceneId: string;
  text: string;
  /** Its audio, when it could be made. */
  url?: string;
  error?: string;
}

/**
 * Pure: the cache name of a line's test audio. Same voice and same text (ignoring extra spaces) give
 * the same file, so after a script change only the lines that changed are made again.
 */
export function previewFileName(voiceId: string, text: string, hash: (s: string) => string): string {
  return `${hash(`${voiceId}\n${text.replace(/\s+/g, ' ').trim()}`).slice(0, 16)}.mp3`;
}
