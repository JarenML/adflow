/**
 * Estilo Linograbado (§38 del playbook): una estampa tallada a mano, tinta negra y una sola tinta de color sobre papel.
 * La luz se cuenta con líneas talladas: gruesas en la sombra, finas en la luz. Todo se dibuja aquí: sin imágenes.
 *   <Estampa piezas hora? sol? suelo? camara? color? />   la escena entera a pantalla completa, a 10 poses por segundo.
 *        hora: dia | noche; sol [x, y, radio] (el sol va siempre en color y el cielo se talla a su alrededor; null = sin sol);
 *        suelo: altura del piso; camara { de, a, desde?, hasta? }, con de y a = [x, y, zoom] (el centro del cuadro)
 *     piezas, de atrás hacia adelante; x y `suelo?` son el centro de la base; `desde` = se estampa en ese cuadro; `escala?`:
 *        { tipo: 'ciudad' }                              edificios al fondo (escala = alto)
 *        { tipo: 'local', x, letrero?, abierto? }        el negocio con su toldo; abierto: ventana con luz (número 0…1) o a oscuras (0)
 *        { tipo: 'persona', x, pose?, ropa?, pelo?, a?, sale?, llega?, dir? }   ropa: color | rayas | negro; pelo: corto | largo | moño;
 *                                                        pose: parado | saluda | celebra | senala | cabizbajo; con a, sale y llega camina
 *        { tipo: 'robly', x, pose? }                     el robot, con las mismas poses
 *        { tipo: 'arbol' | 'celular' | 'taza' | 'reloj' | 'calendario' | 'moneda' | 'check' | 'alerta' | 'corazon' | 'sobre', x, y? }
 *                                                        y = centro de la pieza, para que flote; celular y sobre: `numero?` en su globo
 *        { tipo: 'propio', x, trazos }                   otro objeto: Trazo[] en coordenadas propias, con (0,0) en la base y hacia arriba negativo
 *     Trazo: { d, luz?, color?, dir?, grosor?, texto? }  d = trazo SVG; luz 0 (negro) … 1 (papel o color liso), entre medio salen las líneas;
 *                                                        dir = ángulo de las líneas en grados; grosor = se pinta la línea y no el relleno
 *   <TituloLino texto clave? desde? claveDesde? top? />  el título en letras talladas; la palabra clave, en una tira de color
 *   <RotuloLino texto x y desde? hasta? />               etiqueta en px del cuadro, papel sobre negro
 *   <Rodillo desde color? />                             el corte: el rodillo entinta la pantalla y, al pasar, deja ver la escena de
 *                                                        debajo. Dura 16 cuadros y tapa todo en desde + 8: ahí cambia la escena
 */
import React, { useEffect, useRef, useState } from 'react';
import { AbsoluteFill, continueRender, delayRender, Easing, interpolate, useCurrentFrame, useVideoConfig } from 'remotion';
import { loadFont } from '@remotion/google-fonts/LondrinaSolid';

const londrina = loadFont('normal', { weights: ['900'], subsets: ['latin'] });
export const TALLA = londrina.fontFamily;
export const LINO = { tinta: '#1a1512', papel: '#efe3c8', color: '#d5321e' } as const;
const clamp = { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' } as const;

export type Trazo = { d?: string; luz?: number; color?: boolean; dir?: number; grosor?: number; texto?: { t: string; x: number; y: number; tam: number; ancho?: number } };
type Pose = 'parado' | 'saluda' | 'celebra' | 'senala' | 'cabizbajo';
type Comun = { desde?: number; suelo?: number; escala?: number };
export type PiezaLino = Comun & (
  | { tipo: 'ciudad' }
  | { tipo: 'local'; x: number; letrero?: string; abierto?: number }
  | { tipo: 'persona'; x: number; pose?: Pose; ropa?: 'color' | 'rayas' | 'negro'; pelo?: 'corto' | 'largo' | 'moño'; a?: number; sale?: number; llega?: number; dir?: 1 | -1 }
  | { tipo: 'robly'; x: number; pose?: Pose }
  | { tipo: 'arbol' | 'celular' | 'taza' | 'reloj' | 'calendario' | 'moneda' | 'check' | 'alerta' | 'corazon' | 'sobre'; x: number; y?: number; numero?: number }
  | { tipo: 'propio'; x: number; y?: number; trazos: Trazo[] }
);
type Camara = { de: [number, number, number]; a: [number, number, number]; desde?: number; hasta?: number };

// ---- noise: a repeating 256×256 grid, read with linear blending ----
const N = 256;
export const RUIDO = (() => {
  const t = new Float32Array(N * N);
  let s = 1234567;
  for (let i = 0; i < t.length; i++) { s = (Math.imul(s, 1103515245) + 12345) & 0x7fffffff; t[i] = ((s >> 8) & 0xffff) / 0xffff; }
  return t;
})();
export const ruido = (x: number, y: number) => {
  const xi = Math.floor(x), yi = Math.floor(y), a = x - xi, b = y - yi;
  const x0 = xi & 255, x1 = (xi + 1) & 255, y0 = (yi & 255) * N, y1 = ((yi + 1) & 255) * N;
  const p = RUIDO[y0 + x0], q = RUIDO[y1 + x0];
  const top = p + (RUIDO[y0 + x1] - p) * a, bot = q + (RUIDO[y1 + x1] - q) * a;
  return top + (bot - top) * b;
};
const hash = (n: number) => RUIDO[(Math.floor(n * 7919) >>> 0) % (N * N)];
export const rgb = (h: string) => {
  if (!/^#[0-9a-f]{6}$/i.test(h)) throw new Error(`El color «${h}» debe ser #rrggbb`);
  return [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
};

// ---- shapes ----
export const circ = (x: number, y: number, r: number, ry = r) => `M${x - r} ${y} a${r} ${ry} 0 1 0 ${2 * r} 0 a${r} ${ry} 0 1 0 ${-2 * r} 0 Z`;
export const caja = (x: number, y: number, w: number, h: number, r = 0) => r
  ? `M${x + r} ${y} H${x + w - r} Q${x + w} ${y} ${x + w} ${y + r} V${y + h - r} Q${x + w} ${y + h} ${x + w - r} ${y + h} H${x + r} Q${x} ${y + h} ${x} ${y + h - r} V${y + r} Q${x} ${y} ${x + r} ${y} Z`
  : `M${x} ${y} H${x + w} V${y + h} H${x} Z`;

/** Hands for each pose, from the shoulder (positive x = outwards), [left, right] with the elbow first. */
const brazos = (pose: Pose, t: number): [number[], number[]] => {
  const m = Math.sin(t * 7);
  switch (pose) {
    case 'saluda': return [[14, 44, 8, 88], [34, -14, 34 + m * 13, -66]];
    case 'celebra': return [[34, -22, 26 + m * 5, -76], [34, -22, 26 - m * 5, -76]];
    case 'senala': return [[14, 44, 8, 88], [44, 2, 96, -14 + m * 2]];
    case 'cabizbajo': return [[4, 46, 0, 92], [4, 46, 0, 92]];
    default: return [[14, 44, 8, 88], [14, 44, 8, 88]];
  }
};
const brazo = (hx: number, hy: number, lado: 1 | -1, b: number[], extra: Trazo): Trazo[] => [
  { d: `M${hx} ${hy} Q${hx + lado * b[0]} ${hy + b[1]} ${hx + lado * b[2]} ${hy + b[3]}`, grosor: 21, ...extra },
  { d: circ(hx + lado * b[2], hy + b[3], 12), luz: 0.93 },
];

const persona = (pose: Pose, ropa: 'color' | 'rayas' | 'negro', pelo: string, paso: number | null, t: number): Trazo[] => {
  const baja = pose === 'cabizbajo' ? 14 : 0;
  const y = pose === 'celebra' ? -Math.abs(Math.sin(t * 6)) * 16 : paso !== null ? -Math.abs(Math.sin(paso)) * 7 : 0;
  const z = paso === null ? 0 : Math.sin(paso) * 30;
  const tela: Trazo = ropa === 'color' ? { color: true, luz: 0.84, dir: 62 } : ropa === 'negro' ? { luz: 0.16, dir: 62 } : { luz: 0.55, dir: 0 };
  const pie = (x: number, dx: number): Trazo[] => [
    { d: `M${x} ${-126 + y} L${x + dx * 0.4} -66 L${x + dx} -14`, grosor: 28, luz: 0.12, dir: 80 },
    { d: circ(x + dx + 6, -9, 21, 9), luz: 0 },
  ];
  const b = paso === null ? brazos(pose, t) : [[12, 42, 8 + z * 0.9, 84], [12, 42, 8 + z * 0.9, 84]] as [number[], number[]];
  const cy = -286 + y + baja;
  const cara: Trazo[] = [
    ...(pelo === 'largo' ? [{ d: `M-46 ${cy - 8} Q-50 ${cy - 58} 0 ${cy - 58} Q50 ${cy - 58} 46 ${cy - 8} L54 ${cy + 62} H-54 Z`, luz: 0.16, dir: 85 }] : []),
    ...(pelo === 'moño' ? [{ d: circ(0, cy - 60, 20), luz: 0.16, dir: 20 }] : []),
    { d: `M-13 ${cy + 28} H13 V${cy + 62} H-13 Z`, luz: 0.7, dir: 0 },
    { d: circ(0, cy, 41, 45), luz: 0.95, dir: 70 },
    { d: `M-43 ${cy - 2} Q-50 ${cy - 54} 0 ${cy - 54} Q50 ${cy - 54} 43 ${cy - 2} Q34 ${cy - 30} 4 ${cy - 30} Q-30 ${cy - 30} -43 ${cy - 2} Z`, luz: 0.16, dir: 55 },
    { d: `${circ(-15, cy + 4 + baja * 0.3, 4.5, 6)} ${circ(17, cy + 4 + baja * 0.3, 4.5, 6)}`, luz: 0 },
    { d: `M-25 ${cy - 9} L-8 ${cy - (baja ? 15 : 11)} M9 ${cy - (baja ? 15 : 11)} L26 ${cy - 9}`, grosor: 4, luz: 0 },
    { d: baja ? `M-10 ${cy + 27} Q1 ${cy + 18} 12 ${cy + 27}` : `M-14 ${cy + 20} Q1 ${cy + 34} 16 ${cy + 20}`, grosor: 4.5, luz: 0 },
  ];
  return [
    ...pie(-19, -z), ...pie(19, z),
    ...brazo(-38, -212 + y + baja * 0.6, -1, b[0], tela),
    { d: `M-46 ${-216 + y + baja * 0.5} Q0 ${-242 + y + baja * 0.5} 46 ${-216 + y + baja * 0.5} L42 ${-112 + y} H-42 Z`, ...tela },
    ...brazo(38, -212 + y + baja * 0.6, 1, b[1], tela),
    ...cara,
  ];
};

const robly = (pose: Pose, t: number): Trazo[] => {
  const y = pose === 'celebra' ? -Math.abs(Math.sin(t * 6)) * 18 : Math.sin(t * 2.4) * 2.5;
  const b = brazos(pose, t).map((v) => v.map((n) => n * 0.86)) as [number[], number[]];
  const blanco: Trazo = { luz: 0.9, dir: 70 };
  const abre = (t % 3.1) < 0.14 ? 1.5 : 10;
  return [
    { d: `M-20 ${-70 + y} V-14 M20 ${-70 + y} V-14`, grosor: 22, luz: 0.6, dir: 0 },
    { d: `${caja(-40, -20, 34, 20, 8)} ${caja(6, -20, 34, 20, 8)}`, color: true, luz: 1 },
    ...brazo(-46, -134 + y, -1, b[0], blanco),
    { d: `M-50 ${-146 + y} Q0 ${-160 + y} 50 ${-146 + y} L40 ${-60 + y} Q0 ${-46 + y} -40 ${-60 + y} Z`, ...blanco },
    { d: circ(0, -104 + y, 15), color: true, luz: 1 },
    ...brazo(46, -134 + y, 1, b[1], blanco),
    { d: `M0 ${-274 + y} V${-304 + y}`, grosor: 6, luz: 0 },
    { d: circ(0, -310 + y, 11), color: true, luz: 1 },
    { d: `${caja(-88, -234 + y, 20, 44, 8)} ${caja(68, -234 + y, 20, 44, 8)}`, color: true, luz: 1 },
    { d: caja(-74, -276 + y, 148, 118, 36), ...blanco },
    { d: caja(-56, -252 + y, 112, 72, 24), luz: 0 },
    { d: `${circ(-24, -220 + y, 9, abre)} ${circ(24, -220 + y, 9, abre)}`, luz: 1 },
    { d: `M-13 ${-200 + y} Q0 ${-190 + y} 13 ${-200 + y}`, grosor: 4.5, luz: 1 },
  ];
};

const local = (letrero: string, abierto: number, t: number): Trazo[] => {
  const n = 9, w = 372 / n;
  const toldo = Array.from({ length: n }, (_, i): Trazo => ({
    d: `M${-160 + (i * 320) / n} -262 H${-160 + ((i + 1) * 320) / n} L${-186 + (i + 1) * w} -196 q${-w / 2} ${26 + Math.sin(t * 2 + i) * 3} ${-w} 0 Z`, color: i % 2 === 0, luz: i % 2 ? 0.96 : 1,
  }));
  return [
    { d: caja(-172, -372, 344, 372), luz: 0.42, dir: 0 },
    { d: caja(-186, -386, 372, 22), luz: 0.9, dir: 90 },
    { d: caja(-150, -350, 300, 74, 6), luz: 0 },
    { texto: { t: letrero, x: 0, y: -293, tam: 60, ancho: 272 }, luz: 1 },
    { d: caja(-146, -184, 168, 122), luz: 0.06 + 0.92 * abierto, dir: 55 },
    { d: `M-62 -184 V-62 M-146 -122 H22`, grosor: 7, luz: 0 },
    { d: caja(-158, -62, 192, 14), luz: 0.95 },
    { d: caja(56, -186, 88, 186), color: true, luz: 0.72, dir: 90 },
    { d: caja(70, -170, 60, 74), luz: 0.06 + 0.92 * abierto, dir: 55 },
    { d: circ(70, -72, 5), luz: 1 },
    ...toldo,
  ];
};

/** Objects are drawn around (0,0), which is their centre. */
const objeto = (tipo: string, t: number, numero?: number): Trazo[] => {
  const late = 1 + Math.sin(t * 5) * 0.03;
  const globo = (x: number, y: number): Trazo[] => (numero === undefined ? [] : [
    { d: circ(x, y, 32 * late), color: true, luz: 1 },
    { texto: { t: String(numero), x, y: y + 15, tam: 44, ancho: 50 }, luz: 1 },
  ]);
  switch (tipo) {
    case 'celular': return [
      { d: caja(-62, -112, 124, 224, 20), luz: 0 },
      { d: caja(-50, -90, 100, 176, 6), luz: 0.94, dir: 60 },
      { d: caja(-40, -74, 62, 34, 9), luz: 0.4, dir: 0 },
      { d: caja(-16, -28, 58, 34, 9), color: true, luz: 0.95, dir: 0 },
      { d: caja(-40, 18, 68, 34, 9), luz: 0.4, dir: 0 },
      ...globo(58, -104),
    ];
    case 'taza': return [
      { d: `M62 -22 q52 -4 40 34 q-10 30 -56 26`, grosor: 14, color: true, luz: 1 },
      { d: `M-74 -42 H74 Q72 62 22 70 H-22 Q-72 62 -74 -42 Z`, color: true, luz: 0.76, dir: 65 },
      { d: circ(0, -42, 74, 15), luz: 0.1, dir: 0 },
      { d: caja(-88, 68, 176, 14, 7), luz: 0.9 },
      ...[-28, 6, 40].map((x, i): Trazo => ({ d: `M${x} -66 q${12 * Math.sin(t * 3 + i)} -18 0 -36 t0 -34`, grosor: 8, luz: 1 })),
    ];
    case 'reloj': return [
      { d: circ(0, 0, 84), color: true, luz: 1 }, { d: circ(0, 0, 66), luz: 0.95, dir: 60 },
      ...[0, 90, 180, 270].map((g): Trazo => ({ d: `M${54 * Math.cos((g * Math.PI) / 180)} ${54 * Math.sin((g * Math.PI) / 180)} L${44 * Math.cos((g * Math.PI) / 180)} ${44 * Math.sin((g * Math.PI) / 180)}`, grosor: 7, luz: 0 })),
      { d: `M0 0 L${46 * Math.sin(t * 2.6)} ${-46 * Math.cos(t * 2.6)} M0 0 L${28 * Math.sin(t * 0.22 + 1)} ${-28 * Math.cos(t * 0.22 + 1)}`, grosor: 8, luz: 0 },
    ];
    case 'calendario': return [
      { d: caja(-80, -76, 160, 158, 10), luz: 0.95, dir: 60 }, { d: caja(-80, -76, 160, 42, 8), color: true, luz: 1 },
      { d: `M-42 -92 V-62 M42 -92 V-62`, grosor: 11, luz: 0 },
      ...Array.from({ length: 12 }, (_, i): Trazo => ({ d: caja(-64 + (i % 4) * 34, -18 + Math.floor(i / 4) * 31, 24, 21), luz: i === 6 ? 1 : 0.35, color: i === 6, dir: 0 })),
    ];
    case 'moneda': return [{ d: circ(0, 0, 66), color: true, luz: 0.86, dir: 40 }, { d: circ(0, 0, 48), luz: 0.94 }, { texto: { t: '$', x: 0, y: 26, tam: 76 }, luz: 0 }];
    case 'check': return [{ d: circ(0, 0, 70), luz: 0 }, { d: `M-32 2 L-9 27 L35 -25`, grosor: 19, luz: 1 }];
    case 'alerta': return [{ d: `M0 -76 L80 66 H-80 Z`, color: true, luz: 1 }, { d: `M0 -26 V22`, grosor: 17, luz: 1 }, { d: circ(0, 45, 9), luz: 1 }];
    case 'corazon': return [{ d: `M0 ${62 * late} C-98 -6 -70 -76 -30 -70 C-10 -67 0 -52 0 -40 C0 -52 10 -67 30 -70 C70 -76 98 -6 0 ${62 * late} Z`, color: true, luz: 0.88, dir: 55 }];
    case 'sobre': return [{ d: caja(-90, -58, 180, 120, 8), luz: 0.93, dir: 0 }, { d: `M-88 -54 L0 16 L88 -54`, grosor: 8, luz: 0 }, ...globo(84, -52)];
    default: throw new Error(`Linograbado: no existe la pieza «${tipo}»; usa tipo propio con trazos`);
  }
};
const arbol = (t: number): Trazo[] => {
  const m = Math.sin(t * 1.6) * 4;
  return [
    { d: `M-13 0 L-7 -150 H7 L13 0 Z`, luz: 0.3, dir: 85 },
    { d: `M${m} -352 C${88 + m} -346 104 -232 62 -174 C34 -138 -34 -138 -62 -174 C-104 -232 ${-88 + m} -346 ${m} -352 Z`, luz: 0.42, dir: 88 },
  ];
};

/** The scene as three numbers per pixel: light (R), whether it takes the colour ink (G) and the direction of the cuts (B, 255 = around the sun). */
const pintar = (g: CanvasRenderingContext2D, trazos: Trazo[]) => {
  g.lineJoin = 'round'; g.lineCap = 'round';
  // The clean cut that frees the figure from its background, then the figure itself.
  g.strokeStyle = g.fillStyle = 'rgb(255,0,0)';
  for (const k of trazos) if (k.d) { g.lineWidth = (k.grosor ?? 0) + 17; g.stroke(new Path2D(k.d)); }
  for (const k of trazos) {
    const dir = Math.round(((((k.dir ?? 45) % 180) + 180) % 180) / 180 * 250);
    const tono = `rgb(${Math.round(Math.max(0, Math.min(1, k.luz ?? 0)) * 255)},${k.color ? 255 : 0},${dir})`;
    if (k.texto) {
      const { t, x, y, tam, ancho } = k.texto;
      g.font = `900 ${tam}px ${TALLA}`; g.textAlign = 'center'; g.fillStyle = tono;
      g.fillText(t, x, y, ancho);
    } else if (k.d) {
      const p = new Path2D(k.d);
      g.strokeStyle = 'rgb(0,0,0)';
      if (k.grosor) {
        if ((k.luz ?? 0) > 0.05 && k.grosor > 8) { g.lineWidth = k.grosor + 7; g.stroke(p); }
        g.strokeStyle = tono; g.lineWidth = k.grosor; g.stroke(p);
      } else { g.lineWidth = 7; g.stroke(p); g.fillStyle = tono; g.fill(p); }
    }
  }
};

const ANCHO = 1080, ALTO = 1920, ESC = 1.5;

export const Estampa: React.FC<{ piezas: PiezaLino[]; hora?: 'dia' | 'noche'; sol?: [number, number, number] | null; suelo?: number; camara?: Camara; color?: string }> = ({ piezas, hora = 'dia', sol = [500, 480, 120], suelo = 960, camara, color = LINO.color }) => {
  const real = useCurrentFrame();
  const { fps } = useVideoConfig();
  const paso = Math.max(1, Math.round(fps / 10));
  const f = Math.floor(real / paso) * paso; // ten poses a second, like prints pulled one by one
  const ref = useRef<HTMLCanvasElement>(null);
  const [espera] = useState(() => delayRender('Linograbado: la letra'));
  const [lista, setLista] = useState(false);
  useEffect(() => { londrina.waitUntilDone().then(() => { setLista(true); continueRender(espera); }); }, [espera]);

  React.useLayoutEffect(() => {
    const salida = ref.current?.getContext('2d');
    if (!salida) return;
    const lienzo = document.createElement('canvas');
    lienzo.width = ANCHO; lienzo.height = ALTO;
    const g = lienzo.getContext('2d', { willReadFrequently: true, alpha: false })!;
    const k = camara ? interpolate(f, [camara.desde ?? 0, camara.hasta ?? (camara.desde ?? 0) + 60], [0, 1], { ...clamp, easing: Easing.inOut(Easing.cubic) }) : 0;
    const [cx, cy, z] = camara ? camara.de.map((v, i) => v + (camara.a[i] - v) * k) : [360, 640, 1];
    const s = ESC * z, ox = ANCHO / 2 - cx * s, oy = ALTO / 2 - cy * s;
    g.setTransform(s, 0, 0, s, ox, oy);
    const [sx, sy, sr] = sol ?? [360, 300, 0];
    const noche = hora === 'noche';
    const L = -2000, W = 5000;
    const cielo = g.createRadialGradient(sx, sy, sr, sx, sy, 900);
    const luces = noche ? [0.5, 0.16, 0.05] : [0.9, 0.62, 0.34];
    luces.forEach((v, i) => cielo.addColorStop(i / 2, `rgb(${Math.round(v * 255)},0,255)`));
    g.fillStyle = cielo; g.fillRect(L, L, W, W);
    if (sol) { g.fillStyle = 'rgb(255,255,0)'; g.beginPath(); g.arc(sx, sy, sr, 0, 7); g.fill(); }
    const t = f / fps;
    const base = (x: number, y: number, e: number, trazos: Trazo[], desde?: number) => {
      if (desde !== undefined && f < desde) return;
      // Stamped: it lands big, squashes and settles.
      const golpe = desde === undefined ? 1 : [1.16, 0.96, 1.03][Math.floor((f - desde) / paso)] ?? 1;
      g.save(); g.translate(x, y); g.scale(e * golpe, e * golpe); pintar(g, trazos); g.restore();
    };
    const poner = (p: PiezaLino) => {
      const y = p.suelo ?? suelo, e = p.escala ?? 1;
      if (p.tipo === 'ciudad') {
        const edif: Trazo[] = [];
        for (let i = 0; i < 9; i++) {
          const w = 92 + hash(i + 1) * 30, h = 150 + hash(i + 40) * 210, x = -430 + i * 98;
          edif.push({ d: caja(x, -h, w, h + 6), luz: noche ? 0.1 : 0.24 + hash(i + 9) * 0.16, dir: 88 });
          for (let v = 0; v < Math.floor((h - 34) / 48) * 2; v++) {
            const enc = hash(i * 31 + v + 3);
            if (enc > 0.35) edif.push({ d: caja(x + 18 + (v % 2) * 36, -h + 24 + Math.floor(v / 2) * 48, 18, 25), luz: enc > 0.6 ? 1 : 0, color: noche && enc > 0.82 });
          }
        }
        base(360, y, e, edif, p.desde);
      } else if (p.tipo === 'local') base(p.x, y, e, local(p.letrero ?? '', p.abierto ?? 1, t), p.desde);
      else if (p.tipo === 'persona') {
        const { a, sale = 0, llega = 0 } = p;
        if (a !== undefined && llega <= sale) throw new Error('Linograbado: `llega` tiene que ser después de `sale`');
        const x = a === undefined ? p.x : interpolate(f, [sale, llega], [p.x, a], clamp);
        const anda = a !== undefined && f >= sale && f < llega;
        // One stride every 95 px, so the feet do not slide.
        const tr = persona(p.pose ?? 'parado', p.ropa ?? 'rayas', p.pelo ?? 'corto', anda ? (Math.abs(x - p.x) / (95 * e)) * Math.PI : null, t);
        base(x, y, e, tr, p.desde);
      } else if (p.tipo === 'robly') base(p.x, y, e, robly(p.pose ?? 'parado', t), p.desde);
      else if (p.tipo === 'arbol') base(p.x, y, e, arbol(t), p.desde);
      else if (p.tipo === 'propio') base(p.x, p.y ?? y, e, p.trazos, p.desde);
      else base(p.x, p.y ?? y - 118 * e, e, objeto(p.tipo, t, p.numero), p.desde);
    };
    const esFondo = (p: PiezaLino) => p.tipo === 'ciudad';
    piezas.filter(esFondo).forEach(poner);
    const piso = g.createLinearGradient(0, suelo, 0, suelo + 330);
    (noche ? [0.42, 0.2, 0] : [0.86, 0.5, 0.05]).forEach((v, i) => piso.addColorStop(i / 2, `rgb(${Math.round(v * 255)},0,0)`));
    g.fillStyle = piso; g.fillRect(L, suelo, W, W);
    g.fillStyle = 'rgb(0,0,0)'; g.fillRect(L, suelo - 3, W, 7);
    piezas.filter((p) => !esFondo(p)).forEach(poner);

    // ---- carving: each pixel becomes ink or paper ----
    const img = g.getImageData(0, 0, ANCHO, ALTO), d = img.data;
    const T = rgb(LINO.tinta), P = rgb(LINO.papel), C = rgb(color);
    const pose = f / paso, tiembla = (pose % 3) * 0.12; // the line trembles a little between prints
    const cos = new Float32Array(256), sin = new Float32Array(256);
    for (let i = 0; i < 256; i++) { cos[i] = Math.cos((i / 250) * Math.PI); sin[i] = Math.sin((i / 250) * Math.PI); }
    const per = 13, borde = (per * s) / 1.6;
    for (let py = 0, i = 0; py < ALTO; py++) {
      const wy = (py - oy) / s;
      for (let px = 0; px < ANCHO; px++, i += 4) {
        const wx = (px - ox) / s, b = d[i + 2];
        let luz = d[i] / 255;
        const esColor = d[i + 1] > 127;
        let negro = 1 - luz;
        if (luz > 0.02 && luz < 0.98) {
          const onda = (ruido(wx / 62 + tiembla, wy / 62) - 0.5) * 20 + (ruido(wx / 11, wy / 11 + tiembla) - 0.5) * 4;
          let u: number, v: number;
          if (b > 252) { const dx = wx - sx, dy = wy - sy; u = Math.sqrt(dx * dx + dy * dy) + onda; v = Math.abs(Math.atan2(dx, dy)) * 260; }
          else { u = wy * cos[b] - wx * sin[b] + onda; v = wx * cos[b] + wy * sin[b]; }
          const q = u / per, fila = Math.floor(q);
          // Each cut starts and ends on its own: that taper is what reads as a gouge.
          luz += (ruido(v / 34 + fila * 7.3, fila * 3.7) - 0.5) * 0.62 * Math.min(1, 4 * luz * (1 - luz));
          negro = (Math.abs(q - fila - 0.5) * 2 - luz) * borde + 0.5;
        }
        negro = negro < 0 ? 0 : negro > 1 ? 1 : negro;
        // Ink that did not take, and the odd speck on the paper.
        const mota = ruido(wx * 0.62 + 40, wy * 0.62) * 0.72 + ruido(wx / 5, wy / 5 + 90) * 0.28;
        const falta = mota > 0.83 ? Math.min(1, (mota - 0.83) * 26) : 0;
        const grano = (RUIDO[((py & 255) * N) + (px & 255)] - 0.5) * 9;
        for (let c = 0; c < 3; c++) {
          const claro = esColor ? C[c] + (P[c] - C[c]) * falta : P[c];
          d[i + c] = claro + (T[c] + (P[c] - T[c]) * falta * 0.75 - claro) * negro + grano;
        }
      }
    }
    salida.putImageData(img, 0, 0);
    // Only the pose, the letter and what the scene holds change the print.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [f, lista, JSON.stringify([piezas, hora, sol, suelo, camara, color])]);

  return <canvas ref={ref} width={ANCHO} height={ALTO} style={{ position: 'absolute', inset: 0, width: '100%', height: '100%' }} />;
};

/** Hand-cut edges for the letters and strips (HTML, over the print). */
const Filtro: React.FC<{ id: string; f: number }> = ({ id, f }) => (
  <svg width={0} height={0} style={{ position: 'absolute' }}>
    <filter id={id} x="-5%" y="-10%" width="110%" height="120%"><feTurbulence type="fractalNoise" baseFrequency="0.045" numOctaves={2} seed={3 + (Math.floor(f / 3) % 3)} /><feDisplacementMap in="SourceGraphic" scale={6} xChannelSelector="R" yChannelSelector="G" /></filter>
  </svg>
);
const estampa = (f: number, desde: number) => (f < desde ? 0 : [1.14, 0.97, 1.02][Math.floor((f - desde) / 3)] ?? 1);

export const TituloLino: React.FC<{ texto: string; clave?: string; desde?: number; claveDesde?: number; top?: number; color?: string }> = ({ texto, clave, desde = 0, claveDesde, top = 170, color = LINO.color }) => {
  const f = useCurrentFrame();
  const tira = (t: string, d: number, tam: number, fondo: string, giro: number) => {
    const e = estampa(f, d);
    // It fits by shrinking: 640 px wide at most.
    const px = Math.min(tam, 1250 / Math.max(1, t.length));
    return e ? <div style={{ background: fondo, color: LINO.papel, fontSize: px, lineHeight: 1, padding: `${px * 0.1}px ${px * 0.28}px ${px * 0.14}px`, transform: `rotate(${giro}deg) scale(${e})`, boxShadow: `0 0 0 6px ${LINO.papel}`, whiteSpace: 'nowrap' }}>{t}</div> : null;
  };
  return (
    <>
      <Filtro id="lino-t" f={f} />
      <div style={{ position: 'absolute', left: 0, right: 0, top, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8, fontFamily: TALLA, fontWeight: 900, filter: 'url(#lino-t)', zIndex: 20 }}>
        {tira(texto, desde, 78, LINO.tinta, -1.2)}
        {clave && tira(clave, claveDesde ?? desde + 8, 128, color, 0.8)}
      </div>
    </>
  );
};

export const RotuloLino: React.FC<{ texto: string; x: number; y: number; desde?: number; hasta?: number }> = ({ texto, x, y, desde = 0, hasta }) => {
  const f = useCurrentFrame();
  const e = hasta !== undefined && f >= hasta ? 0 : estampa(f, desde);
  if (!e) return null;
  return (
    <>
      <Filtro id="lino-r" f={f} />
      <div style={{ position: 'absolute', left: x, top: y, transform: `translate(-50%, -50%) scale(${e})`, background: LINO.tinta, color: LINO.papel, fontFamily: TALLA, fontWeight: 900, fontSize: 40, lineHeight: 1, padding: '8px 18px 11px', boxShadow: `0 0 0 5px ${LINO.papel}`, whiteSpace: 'nowrap', filter: 'url(#lino-r)', zIndex: 18 }}>{texto}</div>
    </>
  );
};

export const Rodillo: React.FC<{ desde: number; color?: string }> = ({ desde, color = LINO.tinta }) => {
  const f = useCurrentFrame();
  if (f < desde || f >= desde + 16) return null;
  const mov = { ...clamp, easing: Easing.inOut(Easing.quad) };
  const frente = interpolate(f, [desde, desde + 8], [-120, 1290], mov), cola = interpolate(f, [desde + 8, desde + 16], [-60, 1400], mov);
  return (
    <AbsoluteFill style={{ zIndex: 40, overflow: 'hidden' }}>
      <Filtro id="lino-k" f={f} />
      <div style={{ position: 'absolute', left: -30, right: -30, top: Math.max(-60, cola), height: Math.max(0, frente - Math.max(-60, cola)), background: color, filter: 'url(#lino-k)' }} />
      {frente < 1290 && <div style={{ position: 'absolute', left: 24, right: 24, top: frente - 46, height: 92, borderRadius: 14, background: `repeating-linear-gradient(90deg, ${LINO.tinta} 0 26px, #3a302a 26px 29px)`, border: `7px solid ${LINO.papel}` }} />}
    </AbsoluteFill>
  );
};
