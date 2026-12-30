import { canHaveLife, LIFE_STYLES, MAX_LIFE } from './life';
import { sceneDuration, type Scene } from './schemas';

/**
 * Visual styles of a video (owner's request, Dec 2026): how the video looks. Each style needs AdFlow
 * code (a tool, a preview, its notes), so the list lives here. Their rules and Remotion pieces are in
 * src/estilos/ and work for any brand; a playbook can replace a style with its own `styles`.
 */
export const VISUAL_STYLES = [
  { id: 'normal', label: 'Normal', short: 'Acercamientos suaves y animación 2D.', description: 'Imágenes con acercamiento suave y animaciones 2D. El de siempre.' },
  { id: '25d', label: '2.5D', short: 'La cámara entra en la foto, con profundidad.', description: 'La cámara se mueve dentro de cada imagen real: el frente y el fondo se separan, con profundidad.' },
  { id: '3d', label: '3D', short: 'Fotos flotando en 3D y un logo que gira.', description: 'Las imágenes flotan como paneles en un espacio 3D, la cámara las recorre y el logo es un bloque 3D que gira.' },
  { id: 'cine', label: 'Cinemático', short: 'Destellos, grano y color de película.', description: 'Look de película: destellos de luz en los cortes, grano, viñeta, color de cine y desenfoque en los movimientos rápidos.' },
  { id: 'iso', label: 'Isométrico', short: 'Una maqueta que crece y se resuelve.', description: 'Sin fotos: una maqueta isométrica que crece capítulo a capítulo, con el problema en rojo, la pieza de IA en verde, puntos de luz que fluyen y contadores en vivo.' },
  { id: 'caricatura', label: 'Caricatura 3D', short: 'Mundo de juguete 3D, con Robly.', description: 'Imágenes de juguete 3D en corte transversal: se ve «por dentro» dónde se atasca el negocio y Robly 3D lo arregla. Título grande y palabras clave en color.' },
  { id: 'ilustrado', label: 'Ilustrado', short: 'Cuento pintado con una protagonista.', description: 'Ilustración pintada de cuento con una protagonista fija que se anima en cada escena: la cámara salta de escala (de la multitud a una persona, del celular a su interior), el dato vive dentro de la escena, la palabra clave va en una caja de selección y cierra con «Envíaselo a…».' },
  { id: 'minimal', label: 'Minimalista', short: 'Un punto de luz y líneas sobre negro.', description: 'Fondo negro, un punto blanco que se mueve y líneas finas: la idea explicada con lo mínimo. Incluye la gráfica que se dibuja sola con tus números.' },
  { id: 'palitos', label: 'Palitos', short: 'Monitos que actúan y comparan.', description: 'Personas de caricatura con forma humana (extremidades gruesas color piel, camiseta de color y zapatos) que actúan con todo el cuerpo: se agarran la cabeza, piensan, señalan y celebran, con objetos que cambian, flechas a mano y título con la palabra clave en rojo. También cavan, caminan o martillan, y comparan dos caminos en pantalla dividida con contadores y un final que paga la historia.' },
  { id: 'desarme', label: 'Desarme 3D', short: 'El objeto se abre en capas.', description: 'Un objeto en 3D (un producto o el «por dentro» de un servicio) se abre en capas en diagonal y cada capa dice qué es.' },
  { id: 'mapa', label: 'Mapa 3D', short: 'Ruta real sobre la ciudad en 3D.', description: 'La ciudad real en 3D (edificios de OpenStreetMap) y una ruta de luz entre dos lugares reales: para cómo llegar, zona de reparto o cobertura.' },
  { id: 'realista', label: '3D realista', short: 'Animación 3D que muestra lo de adentro.', description: 'Imágenes de animación 3D realista (corte, macro, luz de estudio) que se mueven con clips de IA, con rótulos finos que nombran cada parte.' },
  { id: 'mascota', label: 'Mascota', short: 'Robly chibi presenta, con neón.', description: 'Robly en versión chibi presenta sobre un escritorio oscuro: cambia de pose en cada frase, títulos en dos niveles con un color por idea, etiquetas neón, celular con chat y tarjetas de producto.' },
  { id: 'pixel', label: 'Pixel', short: 'Videojuego de 8 bits.', description: 'Pixel art de videojuego retro: un personaje que camina y salta, monedas que suman, barra de puntos y vidas, cajas de diálogo y pantallas de «NIVEL 2».' },
  { id: 'pizarra', label: 'Pizarra', short: 'La clase escrita con tiza.', description: 'Pizarra verde con todo dibujado y escrito a tiza: el título de la clase, flechas y círculos que se trazan solos y el borrador que limpia entre escenas.' },
  { id: 'comic', label: 'Cómic', short: 'Viñetas, globos y ¡PUM!', description: 'Cómic pop: imágenes con tinta negra, colores planos y trama de puntos, en viñetas que entran de golpe, con globos de diálogo, cartelas del narrador y onomatopeyas.' },
  { id: 'afiche', label: 'Afiche', short: 'Ilustración plana y títulos enormes.', description: 'Ilustración plana de afiche con cuatro colores, formas grandes y grano de imprenta: títulos enormes en bloques de color, el dato en un círculo y cortes con un bloque de color que barre la pantalla.' },
  { id: 'caricatura2d', label: 'Caricatura 2D', short: 'Sketch de comedia en dibujo animado.', description: 'Dibujo animado plano con personajes de cara blanca y ojos grandes sobre fondos detallados: un sketch corto con dos personajes que dialogan en globos, se mueven con clips de IA y un remate con la cara de susto, temblor y estallido.' },
  { id: 'tinta', label: 'Tinta', short: 'Línea a tinta, del día a la noche.', description: 'Dibujo a tinta fina sobre papel cálido: la calle del negocio de frente, figuras sin cara que caminan de verdad y el paso de la tarde a la noche, con la tinta que se invierte, las ventanas que se encienden y los locales que cierran.' },
  { id: 'terminal', label: 'Terminal', short: 'Letras verdes de consola.', description: 'Todo hecho de caracteres verdes sobre negro, como una consola: comandos que se escriben con cursor, figuras armadas con letras que se descifran, un registro de lo que pasa y barras de progreso que se llenan.' },
  { id: 'plano', label: 'Plano', short: 'Plano técnico azul con cotas.', description: 'Un plano técnico azul: líneas blancas que se trazan solas sobre la cuadrícula, cotas con flechas, flujos que conectan las piezas, notas numeradas y el rótulo del plano en la esquina.' },
  { id: 'silueta', label: 'Silueta', short: 'Siluetas negras al atardecer.', description: 'Figuras negras recortadas contra un atardecer, como sombras chinescas: sin caras, todo se cuenta con la pose y la luz; el sol que baja, ventanas que se encienden, aves que cruzan y frases claras sobre el cielo.' },
  { id: 'recortes', label: 'Recortes', short: 'Papel recortado en stop-motion.', description: 'Piezas de papel recortado con borde blanco y sombra sobre un papel tapiz, que se mueven a saltos como stop-motion: un muñeco de papel con chinches, objetos que entran y un título con cada letra en un color.' },
  { id: 'manguera', label: 'Manguera', short: 'Dibujo animado de los años 30.', description: 'Película en blanco y negro con grano, rayas y parpadeo: Robly en versión años 30, con brazos de manguera y guantes, baila al compás junto a objetos que también bailan, con carteles de cine mudo y cierre en iris.' },
  { id: 'lowpoly', label: 'Low poly', short: 'Mundo 3D de juego de los 90.', description: 'Un mundo 3D de polígonos planos a media resolución, como un juego de los 90: Robly en bloques recorre colinas, árboles y el local, con monedas que giran como logros y un título cromado de época.' },
  { id: 'voxel', label: 'Vóxel', short: 'Maqueta de cubitos que se arma.', description: 'Una maqueta 3D de cubitos, como pixel art con volumen, que se arma pieza por pieza mientras gira: el local con su letrero, Robly y los clientes que caminan y saludan, y cada logro que cae en su lugar (moneda, check, corazón).' },
  { id: 'linograbado', label: 'Linograbado', short: 'Estampa tallada, en tinta y un color.', description: 'Cada escena es una estampa tallada a mano: tinta negra y un solo color sobre papel, con líneas gruesas en la sombra y finas en la luz. El local, las personas y Robly se estampan uno a uno, y un rodillo entinta la pantalla en los cortes.' },
  { id: 'risografia', label: 'Risografía', short: 'Impreso de tres tintas, con trama.', description: 'Un impreso de tres tintas (rosa, amarilla y azul) sobre papel, con trama de puntos y los colores apenas corridos: formas planas y alegres, el local, las personas y Robly, y cada figura se imprime tinta por tinta.' },
  { id: 'escenario', label: 'Escenario 3D', short: 'Una máquina 3D que cuenta la idea.', description: 'Un escenario oscuro con un solo foco y una máquina 3D de yeso blanco que explica la idea con su movimiento: el embudo que pierde clientes, la banda que entrega cajas listas, la balanza, el dominó o los engranajes. Un único color marca lo que importa.' },
  { id: 'maniqui', label: 'Maniquí', short: 'Documental con maniquíes 3D sin cara.', description: 'Figuras 3D de maniquí gris mate sin cara actúan la historia en escenarios mínimos del negocio, con luz de estudio cálida y tono de documental: todo se cuenta con la pose y el gesto, y el mismo personaje se ve igual en todas las escenas.' },
  { id: 'mural', label: 'Mural', short: 'Tablero de investigación con hilo rojo.', description: 'Un tablero de corcho con fotos, recortes, notas y un mapa unidos por un hilo rojo: la cámara viaja de una pieza a otra sin cortes, sellos y resaltador caen en la palabra, y al final se aleja y se entiende todo el caso. Puede usar fotos de archivo reales de dominio público.' },
] as const;
export type VisualStyle = (typeof VISUAL_STYLES)[number]['id'];
export const DEFAULT_STYLE: VisualStyle = 'normal';
/** How the picker shows them: similar looks together, in this order. Every style is in exactly one group. */
export const STYLE_GROUPS: readonly { label: string; hint: string; styles: readonly VisualStyle[] }[] = [
  { label: 'Clásicos', hint: 'El video de siempre: solo cambian la cámara y el acabado.', styles: ['normal', '25d', '3d', 'cine'] },
  { label: 'Personajes con vida', hint: 'Dibujos cuyo personaje respira, parpadea y puede saludar. Viene activado; se quita en Preparación.', styles: LIFE_STYLES },
  { label: 'Personajes en 3D', hint: 'Imágenes 3D hechas con IA.', styles: ['caricatura', 'realista', 'maniqui'] },
  { label: 'Dibujos animados', hint: 'Los dibuja y anima AdFlow, sin imágenes de IA.', styles: ['palitos', 'mascota', 'manguera', 'recortes', 'silueta', 'tinta', 'pixel', 'lowpoly', 'voxel', 'linograbado', 'risografia'] },
  { label: 'Para explicar', hint: 'Diagramas, datos, mapas y pasos.', styles: ['pizarra', 'minimal', 'plano', 'terminal', 'iso', 'desarme', 'mapa', 'mural', 'escenario'] },
];
/** Styles that change the script and the images, not only the montage: chosen before Preparación is approved. */
export const SCRIPT_STYLES: readonly VisualStyle[] = ['iso', 'caricatura', 'ilustrado', 'minimal', 'palitos', 'desarme', 'mapa', 'realista', 'mascota', 'pixel', 'pizarra', 'comic', 'afiche', 'caricatura2d', 'tinta', 'terminal', 'plano', 'silueta', 'recortes', 'manguera', 'lowpoly', 'voxel', 'linograbado', 'risografia', 'escenario', 'maniqui', 'mural'];

/** The styles approved for the playbook's own Episodio for now (owner's call, Dec 2026); the rest only for the video formats. */
export const EPISODE_STYLES: readonly VisualStyle[] = ['normal', 'cine'];
/** What a format's styles depend on: the steps it skips, its own template and, if set, the only styles it allows. */
export interface StyleShape { skipSteps?: readonly string[]; template?: string; only?: readonly VisualStyle[] }

/**
 * Whether a style can be used by a format with that shape. A format with its own template (Presentador)
 * keeps its look; the drawn styles (Isométrico, Minimalista, Palitos, Desarme 3D, Mapa 3D, Mascota, Pixel, Pizarra, Tinta, Terminal, Plano, Silueta, Recortes, Manguera, Low poly, Vóxel, Linograbado, Risografía, Escenario 3D) need no images,
 * Cinemático is a look over any montage, and Caricatura 3D, Ilustrado, 3D realista, Cómic, Afiche, Caricatura 2D, Maniquí and Mural bring their own
 * images (the playbook's needsSteps); only 2.5D and 3D work on the format's images.
 */
export function styleAvailable(style: VisualStyle, shape: StyleShape): boolean {
  if (style === 'normal') return true;
  if (shape.only && !shape.only.includes(style)) return false;
  if (shape.template) return false;
  return (style !== '25d' && style !== '3d') || !shape.skipSteps?.includes('images');
}
/**
 * The styles to offer for a format with that shape. Once Preparación is approved (`locked`) only the
 * montage styles can still change, and none if the episode already uses one that changed its script.
 */
export function stylesFor(shape: StyleShape, opts: { locked?: boolean; current?: VisualStyle } = {}): VisualStyle[] {
  const ok = VISUAL_STYLES.map((s) => s.id).filter((id) => styleAvailable(id, shape));
  if (!opts.locked) return ok;
  if (opts.current && SCRIPT_STYLES.includes(opts.current)) return [];
  return ok.filter((id) => !SCRIPT_STYLES.includes(id));
}
/**
 * The AI images and clips a script style asks for in the playbook (its scriptNote); one that is not here is drawn in code.
 * `ifFormat`: the clips are optional, so there are none in a format that skips them («Solo 2D»).
 */
const STYLE_MEDIA: Partial<Record<VisualStyle, { clips?: string; ifFormat?: boolean }>> = {
  caricatura: { clips: 'Hasta 2 clips', ifFormat: true },
  ilustrado: { clips: 'De 2 a 4 clips' },
  realista: { clips: 'De 2 a 4 clips' },
  caricatura2d: { clips: 'De 2 a 4 clips' },
  maniqui: { clips: 'De 2 a 4 clips' },
  comic: {},
  afiche: {},
  mural: {},
};
export interface StyleUse { id: 'images' | 'clips' | 'claude'; label: string; detail: string }

/** Pure: what a style uses (and spends) in a format with that shape: AI images, AI clips, or only Claude. */
export function styleUses(style: VisualStyle, shape: StyleShape): StyleUse[] {
  const own = STYLE_MEDIA[style];
  const drawn = SCRIPT_STYLES.includes(style);
  const skips = (step: string) => !!shape.skipSteps?.includes(step);
  const images = drawn ? !!own : !skips('images');
  const clips = drawn ? (own?.ifFormat && skips('videos') ? undefined : own?.clips) : skips('videos') ? undefined : 'Clips en algunas escenas';
  const uses: StyleUse[] = [];
  if (images) {
    const extra = [
      canHaveLife(style) && ` Con «Personajes con vida», hasta ${MAX_LIFE} imágenes más.`,
      style === 'mural' && ' También puede traer fotos de archivo de dominio público, gratis.',
    ].filter(Boolean).join('');
    uses.push({ id: 'images', label: 'Imágenes IA', detail: `Las hace Codex, incluido en tu plan: cerca de 1 minuto por imagen.${extra}` });
  }
  if (clips) uses.push({ id: 'clips', label: 'Clips IA', detail: `${clips} de 4 s. Gastan créditos de ElevenLabs, o los subes tú (por ejemplo, hechos en Firefly).` });
  if (!uses.length) {
    uses.push({ id: 'claude', label: 'Solo Claude', detail: `Claude lo dibuja y lo anima con código, sin imágenes ni clips de IA.${style === 'mapa' ? ' El mapa sale de OpenStreetMap, gratis; necesita internet.' : ''}` });
  }
  return uses;
}

/** Why a style is missing for a format with that shape (the «i» table of the style picker). */
export function styleMissingWhy(shape: StyleShape): string {
  if (shape.only) return `Por ahora solo ${shape.only.map(styleLabel).join(' y ')}: los demás estilos son para los tipos de video.`;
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
  voxel: { packages: ['ply2d'], webgl: false },
  escenario: { packages: ['@remotion/three', 'three', '@react-three/fiber'], webgl: true },
};

/** Versions of those packages, for a template that does not bring them. The @remotion ones follow the project's Remotion. */
export const STYLE_PACKAGE_VERSIONS: Record<string, string> = { three: '0.170.0', '@react-three/fiber': '8.18.0', ply2d: '0.1.1' };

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
