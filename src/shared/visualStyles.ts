import { sceneDuration, type Scene } from './schemas';

/**
 * Visual styles of a video (owner's request, Dec 2026): how the video looks. Each style needs AdFlow
 * code (a tool, a preview, its notes), so the list lives here; what a style changes in the script and
 * the montage of a brand (sections, references) is the playbook's `styles`.
 */
export const VISUAL_STYLES = [
  { id: 'normal', label: 'Normal', short: 'Acercamientos suaves y animación 2D.', description: 'Imágenes con acercamiento suave y animaciones 2D. El de siempre.' },
  { id: '25d', label: '2.5D', short: 'La cámara entra en la foto, con profundidad.', description: 'La cámara se mueve dentro de cada imagen real: el frente y el fondo se separan, con profundidad.' },
  { id: '3d', label: '3D', short: 'Fotos flotando en 3D y un logo que gira.', description: 'Las imágenes flotan como paneles en un espacio 3D, la cámara las recorre y el logo es un bloque 3D que gira.' },
  { id: 'cine', label: 'Cinemático', short: 'Destellos, grano y color de película.', description: 'Look de película: destellos de luz en los cortes, grano, viñeta, color de cine y desenfoque en los movimientos rápidos.' },
  { id: 'iso', label: 'Isométrico', short: 'Una maqueta que crece y se resuelve.', description: 'Sin fotos: una maqueta isométrica que crece capítulo a capítulo, con el problema en rojo, la pieza de AI en verde, puntos de luz que fluyen y contadores en vivo.' },
  { id: 'caricatura', label: 'Caricatura 3D', short: 'Mundo de juguete 3D, con Robly.', description: 'Imágenes de juguete 3D en corte transversal: se ve «por dentro» dónde se atasca el negocio y Robly 3D lo arregla. Título grande y palabras clave en color.' },
  { id: 'ilustrado', label: 'Ilustrado', short: 'Cuento pintado con una protagonista.', description: 'Ilustración pintada de cuento con una protagonista fija que se anima en cada escena: la cámara salta de escala (de la multitud a una persona, del celular a su interior), el dato vive dentro de la escena, la palabra clave va en una caja de selección y cierra con «Envíaselo a…».' },
  { id: 'minimal', label: 'Minimalista', short: 'Un punto de luz y líneas sobre negro.', description: 'Fondo negro, un punto blanco que se mueve y líneas finas: la idea explicada con lo mínimo. Incluye la gráfica que se dibuja sola con tus números.' },
  { id: 'palitos', label: 'Palitos', short: 'Caricatura de monitos de palitos.', description: 'Monitos de palitos con cuerpo de color, trazo negro grueso y caras que cuentan la historia: esperan, lloran, se sorprenden y celebran.' },
  { id: 'desarme', label: 'Desarme 3D', short: 'El objeto se abre en capas.', description: 'Un objeto en 3D (un producto o el «por dentro» de un servicio) se abre en capas en diagonal y cada capa dice qué es.' },
  { id: 'mapa', label: 'Mapa 3D', short: 'Ruta real sobre la ciudad en 3D.', description: 'La ciudad real en 3D (edificios de OpenStreetMap) y una ruta de luz entre dos lugares reales: para cómo llegar, zona de reparto o cobertura.' },
  { id: 'realista', label: '3D realista', short: 'Explicativo en CGI, por dentro.', description: 'Imágenes de animación 3D realista (corte, macro, luz de estudio) que se mueven con clips de IA, con rótulos finos que nombran cada parte.' },
  { id: 'mascota', label: 'Mascota', short: 'Robly chibi presenta, con neón.', description: 'Robly en versión chibi presenta sobre un escritorio oscuro: cambia de pose en cada frase, títulos en dos niveles con un color por idea, etiquetas neón, celular con chat y tarjetas de producto.' },
  { id: 'ranking', label: 'Ranking', short: 'Top 3, de la 3 a la 1.', description: 'Una cuenta regresiva de tres, de la tercera a la primera: tres cajas misterio que se destapan, un color por puesto, «guárdate esto, que viene la mejor» y una pregunta para los comentarios. Ordena también el guion.' },
] as const;
export type VisualStyle = (typeof VISUAL_STYLES)[number]['id'];
export const DEFAULT_STYLE: VisualStyle = 'normal';
/** Styles that change the script and the images, not only the montage: chosen before Preparación is approved. */
export const SCRIPT_STYLES: readonly VisualStyle[] = ['iso', 'caricatura', 'ilustrado', 'minimal', 'palitos', 'desarme', 'mapa', 'realista', 'mascota', 'ranking'];

/**
 * Whether a style can be used by a format with that shape. A format with its own template (Presentador)
 * keeps its look; the drawn styles (Isométrico, Minimalista, Palitos, Desarme 3D, Mapa 3D, Mascota) need no images,
 * Cinemático is a look over any montage, and Caricatura 3D, Ilustrado and 3D realista bring their own
 * images (the playbook's needsSteps); only 2.5D and 3D work on the format's images.
 */
export function styleAvailable(style: VisualStyle, shape: { skipSteps?: readonly string[]; template?: string }): boolean {
  if (style === 'normal') return true;
  if (shape.template) return false;
  return (style !== '25d' && style !== '3d') || !shape.skipSteps?.includes('images');
}
/**
 * The styles to offer for a format with that shape. Once Preparación is approved (`locked`) only the
 * montage styles can still change, and none if the episode already uses one that changed its script.
 */
export function stylesFor(shape: { skipSteps?: readonly string[]; template?: string }, opts: { locked?: boolean; current?: VisualStyle } = {}): VisualStyle[] {
  const ok = VISUAL_STYLES.map((s) => s.id).filter((id) => styleAvailable(id, shape));
  if (!opts.locked) return ok;
  if (opts.current && SCRIPT_STYLES.includes(opts.current)) return [];
  return ok.filter((id) => !SCRIPT_STYLES.includes(id));
}
/** Why a style is missing for a format with that shape (the «i» table of the style picker). */
export function styleMissingWhy(shape: { skipSteps?: readonly string[]; template?: string }): string {
  return shape.template ? 'Usa la plantilla del presentador: su propio look.' : 'Sin imágenes generadas: 2.5D y 3D trabajan sobre ellas.';
}
/** «Normal, 2.5D, 3D y Cinemático»: the styles that can still change after Preparación (the rest change the script). */
export const montageStylesText = () => {
  const l = VISUAL_STYLES.filter((s) => !SCRIPT_STYLES.includes(s.id)).map((s) => s.label);
  return l.length > 1 ? `${l.slice(0, -1).join(', ')} y ${l[l.length - 1]}` : l.join('');
};
export const styleLabel = (s?: string) => VISUAL_STYLES.find((x) => x.id === s)?.label ?? 'Normal';

/** Packages of the Remotion template a style uses, and whether it draws with WebGL (Chromium then uses ANGLE). */
export const STYLE_NEEDS: Partial<Record<VisualStyle, { packages: readonly string[]; webgl: boolean }>> = {
  '3d': { packages: ['@remotion/three', 'three', '@react-three/fiber'], webgl: true },
  cine: { packages: ['@remotion/light-leaks', '@remotion/motion-blur'], webgl: true },
  desarme: { packages: ['@remotion/three', 'three', '@react-three/fiber'], webgl: true },
  mapa: { packages: ['@remotion/three', 'three', '@react-three/fiber'], webgl: true },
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
