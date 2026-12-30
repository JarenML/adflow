/**
 * Estilo Risografía (§39 del playbook): un impreso de tres tintas (rosa, amarilla y azul) sobre papel, con trama de
 * puntos y las tintas un poco corridas. Los demás colores salen de sumar tintas. Todo se dibuja aquí: sin imágenes.
 *   <HojaRiso piezas fondo? suelo? imprime? camara? />   la escena entera, a 12 poses por segundo.
 *        fondo: sol | arcos | colinas | ventana | liso; suelo: altura del piso;
 *        imprime: cuadro en que la hoja se imprime tinta por tinta (es el corte: 0 al inicio de la escena; dura 8 cuadros);
 *        camara { de, a, desde?, hasta? }, con de y a = [x, y, zoom] (el centro del cuadro)
 *     piezas, de atrás hacia adelante; x y `suelo?` son el centro de la base; `desde` = se imprime ahí; `escala?`:
 *        { tipo: 'local', x, letrero? }
 *        { tipo: 'persona', x, pose?, ropa?, piel?, pelo?, a?, sale?, llega? }   ropa: un color de RISO; piel: clara | media | oscura;
 *                                   pelo: corto | largo | moño; pose: parado | saluda | celebra | senala | cabizbajo; con a, sale y llega camina
 *        { tipo: 'robly', x, pose? }
 *        { tipo: 'planta' | 'celular' | 'taza' | 'reloj' | 'calendario' | 'moneda' | 'check' | 'alerta' | 'corazon' | 'sobre' | 'estrella', x, y? }
 *                                   y = centro de la pieza, para que flote; celular y sobre: `numero?` en su globo
 *        { tipo: 'propio', x, trazos }   otro objeto: TrazoRiso[] en coordenadas propias, (0,0) en la base y hacia arriba negativo
 *     TrazoRiso: { d, tinta, a?, y?, sobre?, grosor?, texto? }  tinta = [rosa, amarillo, azul] de 0 a 1 (o un color de RISO); entre 0 y 1
 *                                   sale la trama; a + y [arriba, abajo] = degradado hacia otra tinta; sobre = se suma a lo de abajo
 *   <TituloRiso texto clave? desde? claveDesde? top? />  el título, con la palabra clave en grande
 *   <RotuloRiso texto x y desde? hasta? />               etiqueta en px del cuadro
 */
import React from 'react';
import { continueRender, delayRender, Easing, interpolate, useCurrentFrame, useVideoConfig } from 'remotion';
import { loadFont } from '@remotion/google-fonts/BowlbyOne';
import { caja, circ, RUIDO, ruido, rgb } from './linograbado';

const bowlby = loadFont('normal', { weights: ['400'], subsets: ['latin'] });
export const GORDA = bowlby.fontFamily;
export const TINTAS = { rosa: '#ff4a86', amarillo: '#ffd21a', azul: '#1b6fd4', papel: '#f7f0e0' } as const;
type Tinta = readonly [number, number, number];
export const RISO = {
  papel: [0, 0, 0], rosa: [1, 0, 0], amarillo: [0, 1, 0], azul: [0, 0, 1], rojo: [1, 1, 0], verde: [0, 1, 0.62], morado: [1, 0, 1],
  naranja: [0.5, 1, 0], celeste: [0, 0, 0.38], rosado: [0.38, 0, 0], crema: [0, 0.3, 0], negro: [1, 0.6, 1],
} as const satisfies Record<string, Tinta>;
type Color = keyof typeof RISO;
const clamp = { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' } as const;

export type TrazoRiso = { d?: string; tinta: Tinta | Color; a?: Tinta | Color; y?: [number, number]; sobre?: boolean; grosor?: number; texto?: { t: string; x: number; y: number; tam: number; ancho?: number } };
type Pose = 'parado' | 'saluda' | 'celebra' | 'senala' | 'cabizbajo';
type Comun = { desde?: number; suelo?: number; escala?: number };
export type PiezaRiso = Comun & (
  | { tipo: 'local'; x: number; letrero?: string }
  | { tipo: 'persona'; x: number; pose?: Pose; ropa?: Color; piel?: 'clara' | 'media' | 'oscura'; pelo?: 'corto' | 'largo' | 'moño'; a?: number; sale?: number; llega?: number }
  | { tipo: 'robly'; x: number; pose?: Pose }
  | { tipo: 'planta' | 'celular' | 'taza' | 'reloj' | 'calendario' | 'moneda' | 'check' | 'alerta' | 'corazon' | 'sobre' | 'estrella'; x: number; y?: number; numero?: number }
  | { tipo: 'propio'; x: number; y?: number; trazos: TrazoRiso[] }
);
type Camara = { de: [number, number, number]; a: [number, number, number]; desde?: number; hasta?: number };

const PIEL: Record<'clara' | 'media' | 'oscura', [Tinta, Tinta]> = { clara: [[0.2, 0.28, 0], [0.5, 0.45, 0]], media: [[0.42, 0.6, 0.12], [0.7, 0.75, 0.22]], oscura: [[0.62, 0.85, 0.42], [0.8, 0.9, 0.6]] };
/** From the shoulder: elbow and hand (positive x = outwards), [left, right]. */
const brazos = (pose: Pose, t: number): [number[], number[]] => {
  const m = Math.sin(t * 7), abajo = [22, 60, 4, 104];
  if (pose === 'saluda') return [abajo, [56, -2, 48 + m * 16, -78]];
  if (pose === 'celebra') return [[56, -10, 40 + m * 6, -92], [56, -10, 40 - m * 6, -92]];
  if (pose === 'senala') return [abajo, [52, 14, 112, -10 + m * 3]];
  if (pose === 'cabizbajo') return [[6, 58, -4, 112], [6, 58, -4, 112]];
  return [abajo, abajo];
};
const persona = (pose: Pose, ropa: Color, piel: [Tinta, Tinta], pelo: string, paso: number | null, t: number): TrazoRiso[] => {
  const tela = RISO[ropa], sombra = tela.map((v) => Math.min(1, v + 0.12)) as unknown as Tinta, baja = pose === 'cabizbajo' ? 18 : 0;
  const y = pose === 'celebra' ? -Math.abs(Math.sin(t * 6)) * 20 : paso !== null ? -Math.abs(Math.sin(paso)) * 8 : 0;
  const z = paso === null ? 0 : Math.sin(paso) * 34;
  const b = paso === null ? brazos(pose, t) : ([[14, 56, 4 + z * 0.9, 100], [14, 56, 4 + z * 0.9, 100]] as [number[], number[]]);
  const brazo = (l: 1 | -1, k: number[]): TrazoRiso[] => {
    const hx = l * 46, hy = -252 + y + baja * 0.5;
    return [{ d: `M${hx} ${hy} Q${hx + l * k[0]} ${hy + k[1]} ${hx + l * k[2]} ${hy + k[3]}`, grosor: 32, tinta: sombra, a: [Math.min(1, tela[0] + 0.3), tela[1], Math.min(1, tela[2] + 0.22)], y: [-300, -100] }, { d: circ(hx + l * k[2], hy + k[3], 17), tinta: piel[0] }];
  };
  const cy = -338 + y + baja;
  return [
    { d: `M-22 ${-140 + y} L${-22 - z * 0.4} -70 L${-22 - z} -10`, grosor: 36, tinta: 'azul' }, { d: `M22 ${-140 + y} L${22 + z * 0.4} -70 L${22 + z} -10`, grosor: 36, tinta: [0.35, 0, 1] },
    { d: `${circ(-14 - z, -8, 28, 12)} ${circ(30 + z, -8, 28, 12)}`, tinta: 'negro' },
    ...(pelo === 'largo' ? [{ d: `M-58 ${cy} Q-66 ${cy - 74} 0 ${cy - 74} Q66 ${cy - 74} 58 ${cy} L70 ${cy + 92} Q0 ${cy + 112} -70 ${cy + 92} Z`, tinta: 'negro' as const }] : []),
    ...(pelo === 'moño' ? [{ d: circ(6, cy - 80, 27), tinta: 'negro' as const }] : []),
    ...brazo(-1, b[0]),
    { d: `M-34 ${-276 + y + baja * 0.5} Q0 ${-292 + y + baja * 0.5} 34 ${-276 + y + baja * 0.5} Q64 ${-262 + y} 66 ${-214 + y} L74 ${-118 + y} Q0 ${-98 + y} -74 ${-118 + y} L-66 ${-214 + y} Q-64 ${-262 + y} -34 ${-276 + y + baja * 0.5} Z`, tinta: tela, a: [Math.min(1, tela[0] + 0.35), tela[1], Math.min(1, tela[2] + 0.35)], y: [-250, -80] },
    ...brazo(1, b[1]),
    { d: `M0 ${cy + 40} V${cy + 50}`, grosor: 30, tinta: piel[1] },
    { d: circ(0, cy, 52, 56), tinta: piel[0], a: piel[1], y: [cy - 10, cy + 80] },
    { d: `M-55 ${cy + 2} Q-66 ${cy - 66} 0 ${cy - 68} Q66 ${cy - 66} 55 ${cy + 2} Q44 ${cy - 34} 8 ${cy - 36} Q-34 ${cy - 34} -55 ${cy + 2} Z`, tinta: 'negro' },
    { d: `${circ(-17, cy + 6 + baja * 0.3, 5.5, 7)} ${circ(21, cy + 6 + baja * 0.3, 5.5, 7)}`, tinta: 'negro' },
    { d: `${circ(-31, cy + 22, 10, 8)} ${circ(36, cy + 22, 10, 8)}`, tinta: [0.6, 0, 0], sobre: true },
    { d: baja ? `M-10 ${cy + 34} Q2 ${cy + 24} 14 ${cy + 34}` : `M-14 ${cy + 24} Q2 ${cy + 40} 18 ${cy + 24}`, grosor: 6, tinta: 'negro' },
  ];
};
const robly = (pose: Pose, t: number): TrazoRiso[] => {
  const y = pose === 'celebra' ? -Math.abs(Math.sin(t * 6)) * 20 : Math.sin(t * 2.4) * 3;
  const b = brazos(pose, t), abre = t % 3.1 < 0.14 ? 2 : 13;
  const brazo = (l: 1 | -1, k: number[]): TrazoRiso[] => [{ d: `M${l * 54} ${-150 + y} Q${l * (54 + k[0] * 0.8)} ${-150 + y + k[1] * 0.8} ${l * (54 + k[2] * 0.8)} ${-150 + y + k[3] * 0.8}`, grosor: 28, tinta: 'celeste' }, { d: circ(l * (54 + k[2] * 0.8), -150 + y + k[3] * 0.8, 17), tinta: 'rosa' }];
  return [
    { d: `M-26 ${-70 + y} V-16 M26 ${-70 + y} V-16`, grosor: 28, tinta: 'celeste' }, { d: `${caja(-52, -24, 44, 24, 12)} ${caja(8, -24, 44, 24, 12)}`, tinta: 'rosa' },
    ...brazo(-1, b[0]),
    { d: `M-58 ${-168 + y} Q0 ${-184 + y} 58 ${-168 + y} L46 ${-62 + y} Q0 ${-44 + y} -46 ${-62 + y} Z`, tinta: [0, 0, 0.1], a: [0, 0, 0.55], y: [-170, -40] },
    { d: circ(0, -118 + y, 19), tinta: 'amarillo' },
    ...brazo(1, b[1]),
    { d: `M0 ${-312 + y} V${-348 + y}`, grosor: 9, tinta: 'azul' }, { d: circ(0, -356 + y, 15), tinta: 'rosa' },
    { d: `${caja(-104, -270 + y, 26, 56, 10)} ${caja(78, -270 + y, 26, 56, 10)}`, tinta: 'rosa' },
    { d: caja(-88, -318 + y, 176, 140, 46), tinta: [0, 0, 0.07], a: [0, 0, 0.5], y: [-290, -150] },
    { d: caja(-66, -290 + y, 132, 86, 32), tinta: 'azul' },
    { d: `${circ(-28, -252 + y, 12, abre)} ${circ(28, -252 + y, 12, abre)}`, tinta: 'amarillo' }, { d: `M-15 ${-226 + y} Q0 ${-214 + y} 15 ${-226 + y}`, grosor: 6, tinta: 'papel' },
  ];
};
const local = (letrero: string, t: number): TrazoRiso[] => {
  const n = 8, w = 400 / n;
  return [
    { d: caja(-184, -350, 368, 350), tinta: 'amarillo', a: [0.55, 1, 0], y: [-350, 40] },
    { d: caja(-160, -424, 320, 96, 18), tinta: 'azul' }, { tinta: 'papel', texto: { t: letrero, x: 0, y: -355, tam: 62, ancho: 280 } },
    { d: caja(-156, -196, 178, 126, 8), tinta: [0, 0, 0.12], a: [0, 0, 0.6], y: [-200, -60] }, { d: `M-140 -92 L-70 -196 H-30 L-100 -92 Z`, tinta: 'papel' },
    { d: caja(54, -200, 100, 200, 8), tinta: 'rosa', a: [1, 0, 0.5], y: [-180, 20] }, { d: circ(72, -92, 7), tinta: 'amarillo' },
    ...Array.from({ length: n }, (_, i): TrazoRiso => ({ d: `M${-180 + i * 45} -286 H${-135 + i * 45} L${-200 + (i + 1) * w} -218 q${-w / 2} ${34 + Math.sin(t * 2 + i) * 3} ${-w} 0 Z`, tinta: i % 2 ? 'papel' : 'rosa' })),
  ];
};
/** Drawn around (0,0), its centre. */
const objeto = (tipo: string, t: number, numero?: number): TrazoRiso[] => {
  const late = 1 + Math.sin(t * 5) * 0.035;
  const globo = (x: number, y: number): TrazoRiso[] => (numero === undefined ? [] : [{ d: circ(x, y, 38 * late), tinta: 'rosa' }, { tinta: 'papel', texto: { t: String(numero), x, y: y + 15, tam: 42, ancho: 54 } }]);
  const mano = (r: number, g: number) => `M0 0 L${r * Math.sin(g)} ${-r * Math.cos(g)}`;
  switch (tipo) {
    case 'planta': return [
      ...[-62, -34, 0, 34, 62].map((g, i): TrazoRiso => ({ d: ((k) => `M0 20 Q${-34 + k} -70 ${k * 1.9} ${-150 + Math.abs(g) * 0.9} Q${44 + k} -60 0 20 Z`)(g + Math.sin(t * 1.5 + i) * 4), tinta: i % 2 ? 'verde' : [0, 0.9, 0.35], sobre: i === 2 })),
      { d: `M-52 14 H52 L38 104 H-38 Z`, tinta: 'rosa', a: [1, 0.3, 0.35], y: [10, 110] }];
    case 'celular': return [{ d: caja(-76, -138, 152, 276, 28), tinta: 'azul' }, { d: caja(-60, -110, 120, 212, 10), tinta: [0, 0.18, 0] }, { d: caja(-48, -92, 78, 42, 14), tinta: 'celeste' }, { d: caja(-24, -36, 72, 42, 14), tinta: 'rosa' }, { d: caja(-48, 20, 84, 42, 14), tinta: 'celeste' }, ...globo(70, -128)];
    case 'taza': return [
      { d: `M70 -20 q60 -6 46 40 q-12 36 -64 28`, grosor: 18, tinta: 'rosa' }, { d: `M-88 -48 H88 Q86 74 26 84 H-26 Q-86 74 -88 -48 Z`, tinta: 'rosa', a: [1, 0, 0.55], y: [-30, 110] }, { d: circ(0, -48, 88, 18), tinta: [1, 1, 0.5] },
      ...[-32, 6, 44].map((x, i): TrazoRiso => ({ d: `M${x} -78 q${16 * Math.sin(t * 3 + i)} -22 0 -44 t0 -42`, grosor: 12, tinta: [0, 0, 0.3], sobre: true }))];
    case 'reloj': return [{ d: circ(0, 0, 100), tinta: 'azul' }, { d: circ(0, 0, 80), tinta: [0, 0.2, 0], a: [0, 0.8, 0], y: [-60, 110] }, ...[0, 1, 2, 3].map((q): TrazoRiso => ({ d: circ(62 * Math.cos((q * Math.PI) / 2), 62 * Math.sin((q * Math.PI) / 2), 6), tinta: 'azul' })), { d: mano(38, t * 0.22 + 1), grosor: 13, tinta: 'azul' }, { d: mano(56, t * 2.6), grosor: 9, tinta: 'rosa' }, { d: circ(0, 0, 9), tinta: 'azul' }];
    case 'calendario': return [{ d: caja(-100, -94, 200, 196, 18), tinta: [0, 0.12, 0] }, { d: caja(-100, -94, 200, 58, 18), tinta: 'azul' }, { d: `M-50 -112 V-76 M50 -112 V-76`, grosor: 15, tinta: 'rosa' }, ...Array.from({ length: 12 }, (_, i): TrazoRiso => ({ d: circ(-66 + (i % 4) * 44, -8 + Math.floor(i / 4) * 40, i === 6 ? 19 : 13), tinta: i === 6 ? 'rosa' : 'celeste' }))];
    case 'moneda': return [{ d: circ(0, 0, 80), tinta: 'amarillo', a: [0.7, 1, 0], y: [-40, 100] }, { d: circ(0, 0, 58), tinta: [0.12, 1, 0] }, { tinta: 'azul', texto: { t: '$', x: 0, y: 30, tam: 82 } }];
    case 'check': return [{ d: circ(0, 0, 84), tinta: 'verde', a: [0, 0.6, 1], y: [-60, 130] }, { d: `M-38 4 L-10 33 L42 -28`, grosor: 24, tinta: 'papel' }];
    case 'alerta': return [{ d: `M0 -92 L98 80 H-98 Z`, tinta: 'rosa', a: [1, 0.8, 0], y: [-90, 90] }, { d: `M0 -28 V26`, grosor: 21, tinta: 'papel' }, { d: circ(0, 54, 12), tinta: 'papel' }];
    case 'corazon': return [{ d: `M0 ${74 * late} C-118 -8 -84 -92 -36 -84 C-12 -80 0 -62 0 -48 C0 -62 12 -80 36 -84 C84 -92 118 -8 0 ${74 * late} Z`, tinta: 'rosa', a: [1, 0.2, 0.4], y: [-60, 110] }];
    case 'sobre': return [{ d: caja(-110, -72, 220, 150, 14), tinta: 'amarillo', a: [0.4, 1, 0], y: [-70, 110] }, { d: `M-106 -66 L0 26 L106 -66`, grosor: 12, tinta: 'azul' }, ...globo(102, -66)];
    case 'estrella': return [{ d: `M${Array.from({ length: 16 }, (_, i) => { const r = i % 2 ? 50 : 92, g = (i / 16) * Math.PI * 2 + t * 0.5; return `${r * Math.cos(g)} ${r * Math.sin(g)}`; }).join(' L')} Z`, tinta: 'amarillo', a: [0.8, 1, 0], y: [-60, 90] }];
    default: throw new Error(`Risografía: no existe la pieza «${tipo}»; usa tipo propio con trazos`);
  }
};
const FONDOS: Record<string, (s: number) => TrazoRiso[]> = {
  liso: () => [],
  sol: (s) => [{ d: circ(360, s - 330, 270), tinta: [0.05, 1, 0], a: [0.85, 0.7, 0], y: [s - 560, s - 20] }],
  arcos: (s) => [330, 262, 194].map((r, i): TrazoRiso => ({ d: `M${360 - r} ${s} V${s - 300} A${r} ${r} 0 0 1 ${360 + r} ${s - 300} V${s} Z`, tinta: (['rosado', 'naranja', [0, 0.35, 0]] as const)[i] })),
  colinas: (s) => [{ d: circ(545, s - 420, 118), tinta: 'amarillo', a: 'naranja', y: [s - 530, s - 300] }, { d: `M-200 ${s} V${s - 170} Q100 ${s - 360} 420 ${s - 160} T1000 ${s - 230} V${s} Z`, tinta: [0, 0.2, 0.3], a: [0, 0.8, 0.3], y: [s - 280, s] }, { d: `M-200 ${s} V${s - 60} Q200 ${s - 200} 520 ${s - 60} T1100 ${s - 90} V${s} Z`, tinta: [0, 1, 0.42] }],
  ventana: (s) => [{ d: caja(120, s - 640, 480, 420, 20), tinta: [0, 0, 0.18], a: [0.5, 0, 0], y: [s - 620, s - 240] }, { d: circ(470, s - 500, 62), tinta: 'amarillo' }, { d: `M360 ${s - 640} V${s - 220} M120 ${s - 430} H600`, grosor: 14, tinta: 'papel' }],
};

const pintar = (g: CanvasRenderingContext2D, trazos: TrazoRiso[], hay: Tinta) => {
  g.lineJoin = g.lineCap = 'round';
  const css = (c: Tinta | Color) => `rgb(${(typeof c === 'string' ? RISO[c] : c).map((v, i) => Math.round(Math.max(0, Math.min(1, v)) * 255 * hay[i])).join()})`;
  for (const k of trazos) {
    let p: string | CanvasGradient = css(k.tinta);
    if (k.a) { const [y0, y1] = k.y ?? [-200, 0]; const l = g.createLinearGradient(0, y0, 0, y1); l.addColorStop(0, p); l.addColorStop(1, css(k.a)); p = l; }
    g.globalCompositeOperation = k.sobre ? 'lighter' : 'source-over';
    if (k.texto) { const { t, x, y, tam, ancho } = k.texto; g.font = `400 ${tam}px ${GORDA}`; g.textAlign = 'center'; g.fillStyle = p; g.fillText(t, x, y, ancho); }
    else if (k.d) { const d = new Path2D(k.d); if (k.grosor) { g.strokeStyle = p; g.lineWidth = k.grosor; g.stroke(d); } else { g.fillStyle = p; g.fill(d); } }
  }
  g.globalCompositeOperation = 'source-over';
};

const ANCHO = 1080, ALTO = 1920, ESC = 1.5;
/** The inks reach the paper one at a time: yellow, then pink, then blue. */
const llegan = (pasos: number): Tinta => (pasos < 0 ? [0, 0, 0] : pasos < 1 ? [0, 1, 0] : pasos < 2 ? [1, 1, 0] : [1, 1, 1]);

export const HojaRiso: React.FC<{ piezas: PiezaRiso[]; fondo?: 'sol' | 'arcos' | 'colinas' | 'ventana' | 'liso'; suelo?: number; imprime?: number; camara?: Camara }> = ({ piezas, fondo = 'sol', suelo = 960, imprime, camara }) => {
  const real = useCurrentFrame();
  const { fps } = useVideoConfig();
  const paso = Math.max(1, Math.round(fps / 12));
  const f = Math.floor(real / paso) * paso;
  const ref = React.useRef<HTMLCanvasElement>(null);
  const [espera] = React.useState(() => delayRender('Risografía: la letra'));
  const [lista, setLista] = React.useState(false);
  React.useEffect(() => { bowlby.waitUntilDone().then(() => { setLista(true); continueRender(espera); }); }, [espera]);

  React.useLayoutEffect(() => {
    const salida = ref.current?.getContext('2d');
    if (!salida) return;
    const lienzo = document.createElement('canvas');
    lienzo.width = ANCHO; lienzo.height = ALTO;
    const g = lienzo.getContext('2d', { willReadFrequently: true, alpha: false })!;
    const k = camara ? interpolate(f, [camara.desde ?? 0, camara.hasta ?? (camara.desde ?? 0) + 60], [0, 1], { ...clamp, easing: Easing.inOut(Easing.cubic) }) : 0;
    const [cx, cy, z] = camara ? camara.de.map((v, i) => v + (camara.a[i] - v) * k) : [360, 640, 1];
    const s = ESC * z, t = f / fps, todas: Tinta = [1, 1, 1];
    g.setTransform(s, 0, 0, s, ANCHO / 2 - cx * s, ALTO / 2 - cy * s);
    pintar(g, FONDOS[fondo](suelo), todas);
    pintar(g, [{ d: caja(-1000, suelo, 3000, 1500), tinta: [0.55, 0, 0], a: [1, 0, 0.55], y: [suelo, suelo + 330] }], todas);
    for (const p of piezas) {
      if (p.desde !== undefined && f < p.desde) continue;
      const hay = p.desde === undefined ? todas : llegan((f - p.desde) / (paso * 1.5));
      const e = p.escala ?? 1, base = p.suelo ?? suelo;
      let x = p.x, y = base, trazos: TrazoRiso[];
      if (p.tipo === 'local') trazos = local(p.letrero ?? '', t);
      else if (p.tipo === 'persona') {
        const { a, sale = 0, llega = 0 } = p;
        if (a !== undefined && llega <= sale) throw new Error('Risografía: `llega` tiene que ser después de `sale`');
        if (a !== undefined) x = interpolate(f, [sale, llega], [p.x, a], clamp);
        // One stride every 108 px, so the feet do not slide.
        trazos = persona(p.pose ?? 'parado', p.ropa ?? 'rosa', PIEL[p.piel ?? 'media'], p.pelo ?? 'corto', a !== undefined && f >= sale && f < llega ? (Math.abs(x - p.x) / (108 * e)) * Math.PI : null, t);
      } else if (p.tipo === 'robly') trazos = robly(p.pose ?? 'parado', t);
      else if (p.tipo === 'propio') { trazos = p.trazos; y = p.y ?? base; }
      else { trazos = objeto(p.tipo, t, p.numero); y = p.y ?? base - (p.tipo === 'planta' ? 104 : 138) * e; }
      g.save(); g.translate(x, y); g.scale(e, e); pintar(g, trazos, hay); g.restore();
    }

    // ---- printing: each ink has its own screen of dots, its own angle and lands a little off ----
    const img = g.getImageData(0, 0, ANCHO, ALTO), src = img.data, out = new Uint8ClampedArray(src.length);
    const P = rgb(TINTAS.papel), hojas = imprime === undefined ? todas : llegan((f - imprime) / (paso * 1.5));
    const pose = (f / paso) % 4;
    const capas = ([['rosa', 75, 5, -4], ['amarillo', 5, -5, 3], ['azul', 40, 0, 0]] as const).map(([n, g0, dx, dy], i) => {
      const a = (g0 * Math.PI) / 180, w = (2 * Math.PI) / 10.5;
      return { c: i, q: rgb(TINTAS[n]).map((v) => v / 255), dx: dx + (RUIDO[i * 7 + pose] > 0.5 ? 1 : 0), dy: dy + (RUIDO[i * 11 + pose] > 0.5 ? 1 : 0), cos: Math.cos(a) * w, sin: Math.sin(a) * w };
    }).filter((c) => hojas[c.c]);
    for (let y = 0, i = 0; y < ALTO; y++) for (let x = 0; x < ANCHO; x++, i += 4) {
      let r = P[0], v = P[1], b = P[2];
      const fibra = RUIDO[((y & 255) << 8) + (x & 255)];
      for (const c of capas) {
        const sx = x - c.dx, sy = y - c.dy;
        if (sx < 0 || sy < 0 || sx >= ANCHO || sy >= ALTO) continue;
        const d = src[(sy * ANCHO + sx) * 4 + c.c] / 255;
        if (d < 0.02) continue;
        let q = 1;
        if (d < 0.97) {
          const punto = (Math.cos(x * c.cos + y * c.sin) + Math.cos(y * c.cos - x * c.sin)) / 4 + 0.5;
          q = Math.max(0, Math.min(1, (punto - (1 - d)) * 5 + 0.5));
        }
        // The ink never covers evenly: soft patches and a fine grain.
        q *= 0.97 - 0.16 * ruido(x / 70 + c.c * 40, y / 70) - (fibra > 0.8 ? 0.22 : 0);
        r *= 1 - q * (1 - c.q[0]); v *= 1 - q * (1 - c.q[1]); b *= 1 - q * (1 - c.q[2]);
      }
      const papel = (fibra - 0.5) * 7;
      out[i] = r + papel; out[i + 1] = v + papel; out[i + 2] = b + papel; out[i + 3] = 255;
    }
    img.data.set(out);
    salida.putImageData(img, 0, 0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [f, lista, JSON.stringify([piezas, fondo, suelo, imprime, camara])]);
  return <canvas ref={ref} width={ANCHO} height={ALTO} style={{ position: 'absolute', inset: 0, width: '100%', height: '100%' }} />;
};

/** Letters with the pink ink a little off, arriving one ink at a time like everything else. */
const Letras: React.FC<{ t: string; px: number; f: number; desde: number; color?: string }> = ({ t, px, f, desde, color = TINTAS.azul }) => {
  if (f < desde) return null;
  const n = Math.floor((f - desde) / 3), corre = Math.max(3, px * 0.05);
  return (
    <div style={{ position: 'relative', fontSize: px, lineHeight: 1.04, whiteSpace: 'nowrap', transform: `translateY(${[14, 4][n] ?? 0}px)` }}>
      <span style={{ position: 'absolute', left: corre, top: corre * 0.8, color: n < 1 ? TINTAS.amarillo : color === TINTAS.azul ? TINTAS.rosa : TINTAS.amarillo, mixBlendMode: 'multiply' }}>{t}</span>
      <span style={{ position: 'relative', color, opacity: n < 2 ? 0 : 1, mixBlendMode: 'multiply' }}>{t}</span>
    </div>
  );
};
export const TituloRiso: React.FC<{ texto: string; clave?: string; desde?: number; claveDesde?: number; top?: number }> = ({ texto, clave, desde = 0, claveDesde, top = 150 }) => {
  const f = useCurrentFrame();
  const px = (t: string, tam: number) => Math.min(tam, 880 / Math.max(1, t.length));
  return (
    <div style={{ position: 'absolute', left: 0, right: 0, top, display: 'flex', flexDirection: 'column', alignItems: 'center', fontFamily: GORDA, zIndex: 20 }}>
      <Letras t={texto} px={px(texto, 50)} f={f} desde={desde} />
      {clave && <Letras t={clave} px={px(clave, 104)} f={f} desde={claveDesde ?? desde + 8} />}
    </div>
  );
};
export const RotuloRiso: React.FC<{ texto: string; x: number; y: number; desde?: number; hasta?: number }> = ({ texto, x, y, desde = 0, hasta }) => {
  const f = useCurrentFrame();
  if (f < desde || (hasta !== undefined && f >= hasta)) return null;
  const e = [1.12, 0.97][Math.floor((f - desde) / 2)] ?? 1;
  return <div style={{ position: 'absolute', left: x, top: y, transform: `translate(-50%, -50%) scale(${e})`, background: TINTAS.azul, color: TINTAS.papel, fontFamily: GORDA, fontSize: 32, lineHeight: 1, padding: '11px 20px 13px', borderRadius: 40, boxShadow: `6px 5px 0 ${TINTAS.rosa}`, whiteSpace: 'nowrap', zIndex: 18 }}>{texto}</div>;
};
