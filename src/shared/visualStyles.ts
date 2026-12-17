import { sceneDuration, type Scene } from './schemas';

/**
 * Visual styles of a video (owner's request, Dec 2026): how the real images move. Each style needs
 * AdFlow code (a tool that makes its clips), so the list lives here, not in the playbook.
 */
export const VISUAL_STYLES = [
  { id: 'normal', label: 'Normal', short: 'Acercamientos suaves y animación 2D.', description: 'Imágenes con acercamiento suave y animaciones 2D. El de siempre.' },
  { id: '25d', label: '2.5D', short: 'La cámara entra en la foto, con profundidad.', description: 'La cámara se mueve dentro de cada imagen real: el frente y el fondo se separan, con profundidad.' },
  { id: '3d', label: '3D', short: 'Fotos flotando en 3D y un logo que gira.', description: 'Las imágenes flotan como paneles en un espacio 3D, la cámara las recorre y el logo es un bloque 3D que gira.' },
  { id: 'cine', label: 'Cinemático', short: 'Destellos, grano y color de película.', description: 'Look de película: destellos de luz en los cortes, grano, viñeta, color de cine y desenfoque en los movimientos rápidos.' },
] as const;
export type VisualStyle = (typeof VISUAL_STYLES)[number]['id'];
export const DEFAULT_STYLE: VisualStyle = 'normal';
/** Styles work on the real images: a format without them (Presentador, Explicador isométrico…) keeps its own look. */
export const styleApplies = (skipSteps?: readonly string[]) => !skipSteps?.includes('images');
export const styleLabel = (s?: string) => VISUAL_STYLES.find((x) => x.id === s)?.label ?? 'Normal';

/** Packages of the Remotion template a style uses, and whether it draws with WebGL (Chromium then uses ANGLE). */
export const STYLE_NEEDS: Partial<Record<VisualStyle, { packages: readonly string[]; webgl: boolean }>> = {
  '3d': { packages: ['@remotion/three', 'three', '@react-three/fiber'], webgl: true },
  cine: { packages: ['@remotion/light-leaks', '@remotion/motion-blur'], webgl: true },
};

/** Camera moves of the 2.5D tool (herramientas/parallax_25d.py). */
export const MOVES_25D = ['empuje', 'paneo', 'orbita', 'subida', 'alejar'] as const;
export type Move25d = (typeof MOVES_25D)[number];

/** Episode folder of the 2.5D clips; the Remotion project gets them in public/escenas-25d. */
export const CLIPS_25D_DIR = 'video-25d';

export interface Clip25d {
  sceneId: string;
  /** The scene's image, relative to the episode folder. */
  image: string;
  move: Move25d;
  seconds: number;
}

/**
 * Pure: one 2.5D clip per real-image scene. The script may pick the move (`movimiento_25d`); if not,
 * they rotate so two scenes in a row never move the same way, and the last one pulls back. Clips run
 * a bit longer than the scene, since the final timing comes from the voice.
 */
export function plan25d(scenes: Scene[]): Clip25d[] {
  const real = scenes.filter((s) => s.tipo === 'real_imagen' && s.imagen);
  return real.map((s, i) => {
    const asked = (s as Record<string, unknown>).movimiento_25d;
    const fallback: Move25d = i === real.length - 1 && real.length > 1 ? 'alejar' : (['empuje', 'paneo', 'orbita', 'subida'] as const)[i % 4];
    return {
      sceneId: s.id,
      image: s.imagen!,
      move: MOVES_25D.includes(asked as Move25d) ? (asked as Move25d) : fallback,
      seconds: Math.round(Math.max(4, sceneDuration(s) + 1.5) * 10) / 10,
    };
  });
}
