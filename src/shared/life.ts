import type { VisualStyle } from './visualStyles';

/**
 * «Personajes con vida»: in a few scenes the character of the image breathes, blinks, smiles or waves. Each of
 * those scenes has a second drawing (the same one, with the eyes closed, the mouth open and maybe an arm up) and
 * the montage moves only those pieces (src/main/montage/PersonajeVivo.tsx.txt).
 */
export const LIFE_STYLES: readonly VisualStyle[] = ['ilustrado', 'afiche', 'comic', 'caricatura2d'];
/** Each one costs an extra image: only the key scenes. */
export const MAX_LIFE = 3;
export const canHaveLife = (style?: VisualStyle) => !!style && LIFE_STYLES.includes(style);
/** On unless it was turned off in Preparación. */
export const lifeOn = (e: { life?: boolean }) => e.life !== false;

/** The second drawing, next to the scene's image: images-9x16/01.png → images-9x16/01-vida.png. */
export const lifeFile = (image: string) => image.replace(/\.(png|jpe?g|webp)$/i, '-vida.png');

export interface LifeAsk { boca?: string; brazo?: string }

/** Pure: the images that get a second drawing: the first MAX_LIFE that ask for it, never a clip or an archive photo. */
export const lifeScenes = (images: { escena: string; vida?: LifeAsk; foto_archivo?: string }[], isClip: (scene: string) => boolean): string[] =>
  images.filter((i) => i.vida && !i.foto_archivo && !isClip(i.escena)).slice(0, MAX_LIFE).map((i) => i.escena);

/** The prompt of the second drawing: an edit that must overlay the first one exactly. */
export function lifePrompt({ boca, brazo }: LifeAsk): string {
  const changes = [
    'The eyes of the main character are gently closed: relaxed eyelids with one clean lash line, in the same place; the eyebrows stay exactly where they are.',
    `The mouth of the main character is ${boca ?? 'open in a warm happy smile, showing the upper teeth'}, in the same place; the jaw and the face outline do not move.`,
    ...(brazo
      ? [`${brazo} The upper arm stays close to the body in the same place, and the elbow bends beside the torso. The raised forearm and hand are completely in front of plain background, with a clear gap between them and the head and shoulder, fully inside the image, with correct anatomy, natural size and the same skin tone and light as the face.`]
      : []),
  ];
  return `Edit the attached image. The result is the second drawing of a hand-drawn animation, so it must overlay the first one exactly: same framing, camera, scale, head position and size, hair, body, clothes, objects, background, lighting, colors and brushwork, all identical and aligned. Change only this:
${changes.map((c, i) => `${i + 1}) ${c}`).join('\n')}
Everything else stays the same${brazo ? '' : ', including both arms and hands'}. No text.`;
}
