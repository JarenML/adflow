/**
 * Estilo Vóxel (§37 del playbook): una maqueta de cubitos que se arma pieza por pieza y gira despacio.
 * La dibuja ply2d (danielwh2, MIT) en un canvas 2D, sin WebGL; cada cuadro depende solo del frame.
 *   <FondoVoxel hora? />                          degradado liso: dia | atardecer | noche
 *   <MundoVoxel piezas vuelta? px? y? hora? />    la maqueta. `vuelta` [de, a] = giro en radianes en toda la escena
 *                                                 (entre 0.6 y -0.6); px = tamaño del cubito: 4 (lejos), 6 u 8 (cerca);
 *                                                 y = altura del centro del suelo; hora, la misma del fondo
 *     piezas: [{ tipo, x?, y?, z?, desde?, hasta?, giro?, … }]   x a la derecha, y hacia la cámara, z arriba (en
 *     cubitos; el suelo va de -43 a 43 en x y de -33 a 33 en y). Cae en `desde` y se va por arriba en `hasta`.
 *       suelo                                     la base con pasto y vereda (va primero)
 *       local      letrero? color?                el negocio; se arma solo en 34 cuadros (letrero: máx. 7 letras)
 *       robly      pose? a? llega? sale?          pose: parado | saluda | celebra | senala; con a = [x, y] camina hasta
 *       persona    color? pelo? + lo de robly     ahí entre los cuadros `sale` y `llega`
 *       arbol | caja | celular | calendario       objetos que se apoyan en el suelo
 *       moneda | check | corazon | alerta         logros o problemas: flotan y se mecen
 *       propio     vol                            tu objeto, hecho con vox(ancho, fondo, alto, (b) => b.fillBox(…))
 *   <TituloVoxel texto clave? desde? top? hora? />   el título, con la palabra clave grande en color
 *   <RotuloVoxel texto x y desde? hasta? color? />   etiqueta nítida en px del cuadro: TODO texto chico va aquí, no en cubitos
 */
import React, { useLayoutEffect, useMemo, useRef } from 'react';
import { applyOutlines, createStage, createVolume, drawProjectedShadow, drawVolumeInverse, makeLight, mul3, mulVec3, packRgba, rotAxis, type Color3, type Vec3, type Volume, type VolumeBuilder } from 'ply2d';
import { AbsoluteFill, Easing, interpolate, useCurrentFrame, useVideoConfig } from 'remotion';
import { loadFont } from '@remotion/google-fonts/Montserrat';

const FUENTE = loadFont('normal', { weights: ['800', '900'], subsets: ['latin', 'latin-ext'] }).fontFamily;
const clamp = { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' } as const;
const W = 720, H = 1280, SQUASH = 0.62;

const HORAS = {
  dia: { cielo: 'linear-gradient(#bfe6ff, #8ccbf5)', sombra: [[112, 176, 220], [126, 188, 230]], texto: '#14213d', clave: '#1d4ed8' },
  atardecer: { cielo: 'linear-gradient(#ffd98f, #f4b867)', sombra: [[214, 160, 92], [226, 176, 108]], texto: '#1b2140', clave: '#1d4ed8' },
  noche: { cielo: 'linear-gradient(#101a3d, #24356e)', sombra: [[18, 28, 64], [22, 34, 76]], texto: '#ffffff', clave: '#22d3ee' },
} as const;
export type Hora = keyof typeof HORAS;

// ── Volúmenes ─────────────────────────────────────────────────────────────────────────────────
const BLANCO: Color3 = [226, 231, 242], AZUL: Color3 = [37, 99, 235], CIAN: Color3 = [34, 211, 238], NEGRO: Color3 = [22, 26, 44];
const ROJO: Color3 = [232, 72, 62], VERDE: Color3 = [40, 186, 98], MADERA: Color3 = [140, 86, 50], AMBAR: Color3 = [250, 190, 50];
const PIEL: Color3 = [232, 176, 134], VIDRIO: Color3 = [150, 222, 250], PARED: Color3 = [226, 200, 160], GRIS: Color3 = [160, 168, 188];

/** Un objeto de cubitos propio; se apoya en el centro de su base. Créalo fuera del componente. */
export const vox = (ancho: number, fondo: number, alto: number, pinta: (b: VolumeBuilder) => void, pivot: Vec3 = [ancho / 2, fondo / 2, 0]): Volume => {
  const b = createVolume(ancho, fondo, alto);
  pinta(b);
  return b.build({ pivot });
};
const guardados = new Map<string, Volume>();
const una = (clave: string, crea: () => Volume) => {
  let v = guardados.get(clave);
  if (!v) guardados.set(clave, (v = crea()));
  return v;
};
const rgb = (hex: string): Color3 => {
  if (!/^#[0-9a-f]{6}$/i.test(hex)) throw new Error(`Vóxel: el color «${hex}» debe ser #rrggbb`);
  return [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as Color3;
};

const LETRAS: Record<string, string> = {
  A: '010 101 111 101 101', B: '110 101 110 101 110', C: '111 100 100 100 111', D: '110 101 101 101 110', E: '111 100 110 100 111',
  F: '111 100 110 100 100', G: '111 100 101 101 111', H: '101 101 111 101 101', I: '111 010 010 010 111', J: '001 001 001 101 111',
  K: '101 101 110 101 101', L: '100 100 100 100 111', M: '10001 11011 10101 10001 10001', N: '1001 1101 1011 1001 1001', Ñ: '1111 0000 1101 1011 1001',
  O: '111 101 101 101 111', P: '111 101 111 100 100', Q: '111 101 101 111 001', R: '110 101 110 101 101', S: '111 100 111 001 111',
  T: '111 010 010 010 010', U: '101 101 101 101 111', V: '101 101 101 101 010', W: '10001 10001 10101 11011 10001', X: '101 101 010 101 101',
  Y: '101 101 010 010 010', Z: '111 001 010 100 111', ' ': '0 0 0 0 0', '0': '111 101 101 101 111', '1': '010 110 010 010 111', '2': '111 001 111 100 111',
  '3': '111 001 011 001 111', '4': '101 101 111 001 001', '5': '111 100 111 001 111', '6': '111 100 111 101 111', '7': '111 001 010 010 010',
  '8': '111 101 111 101 111', '9': '111 101 111 001 111',
};
/** Letras de 2 cubitos de grosor: más finas se rompen al girar. */
const letrero = (texto: string) => una(`letrero ${texto}`, () => {
  // Sin tilde, pero la Ñ se queda.
  const letras = [...texto.toUpperCase()].map((c) => (c === 'Ñ' ? c : c.normalize('NFD')[0]));
  const mala = letras.find((c) => !LETRAS[c]);
  if (mala) throw new Error(`Vóxel: el letrero «${texto}» usa «${mala}»; solo letras, números y espacios`);
  const filas = letras.map((c) => LETRAS[c].split(' '));
  const ancho = filas.reduce((n, f) => n + f[0].length * 2 + 2, 0) + 4;
  if (ancho > 62) throw new Error(`Vóxel: el letrero «${texto}» no cabe en el local; máximo 7 letras`);
  return vox(ancho, 4, 16, (b) => {
    b.fillBox(0, 0, 0, ancho - 1, 1, 15, NEGRO);
    let x = 3;
    for (const f of filas) {
      f.forEach((fila, j) => [...fila].forEach((c, i) => { if (c === '1') b.fillBox(x + i * 2, 2, 11 - j * 2, x + i * 2 + 1, 3, 12 - j * 2, [255, 224, 102], 0, true); }));
      x += f[0].length * 2 + 2;
    }
  });
});

const SUELO = () => una('suelo', () => vox(86, 66, 4, (b) => {
  b.fillBox(0, 0, 0, 85, 65, 2, [122, 82, 58]).fillBox(0, 0, 3, 85, 65, 3, [116, 196, 98]).fillBox(0, 48, 3, 85, 65, 3, [196, 202, 214]);
  for (let x = 0; x < 86; x += 12) b.fillBox(x, 48, 3, x, 65, 3, [170, 177, 192]);
}));
const PAREDES = () => una('paredes', () => vox(52, 32, 26, (b) => { b.fillBox(0, 0, 0, 51, 31, 25, PARED).fillBox(0, 0, 0, 51, 31, 2, [204, 142, 92]); }));
const FRENTE = () => una('frente', () => vox(52, 2, 20, (b) => {
  b.fillBox(5, 0, 5, 25, 0, 17, MADERA).fillBox(6, 0, 6, 24, 1, 16, VIDRIO, 3, true).fillBox(15, 0, 6, 16, 1, 16, MADERA);
  b.fillBox(32, 0, 0, 44, 0, 18, MADERA).fillBox(33, 0, 0, 43, 1, 17, AZUL).fillBox(35, 1, 9, 41, 1, 15, VIDRIO, 3, true).fillBox(41, 1, 6, 42, 1, 7, AMBAR);
}));
// Macizo por debajo: en láminas finas se llenaba de huecos al girar.
const TOLDO = (hex: string) => una(`toldo ${hex}`, () => { const c = rgb(hex); return vox(54, 10, 6, (b) => {
  for (let x = 0; x < 54; x++) for (let y = 0; y < 10; y++) b.fillBox(x, y, 0, x, y, 5 - Math.floor(y / 2), Math.floor(x / 6) % 2 ? BLANCO : c);
}, [27, 0, 0]); });
const TECHO = () => una('techo', () => vox(56, 36, 8, (b) => { b.fillBox(0, 0, 0, 55, 35, 3, [74, 84, 124]).fillBox(3, 3, 4, 52, 32, 4, [98, 110, 156]).fillBox(8, 8, 5, 18, 18, 7, [190, 198, 214]); }));

const OBJETOS = {
  arbol: () => vox(18, 18, 26, (b) => { b.fillCylinder(9, 9, 0, 9, 1.8, MADERA).fillSphere(9, 9, 16, 8, [72, 168, 84]).recolor((x, y, z) => (z > 9 && (x * 7 + y * 3 + z * 5) % 11 === 0 ? { color: [120, 206, 104] } : undefined)); }),
  caja: () => vox(16, 14, 13, (b) => { b.fillBox(0, 0, 0, 15, 13, 12, [196, 146, 92]).fillBox(6, 0, 0, 9, 13, 12, [226, 190, 140]).fillBox(0, 6, 12, 15, 7, 12, [160, 112, 66]); }),
  celular: () => vox(20, 4, 34, (b) => { b.fillBox(0, 0, 0, 19, 3, 33, NEGRO).fillBox(2, 3, 4, 17, 3, 31, [236, 242, 250], 0, true)
    .fillBox(2, 3, 28, 17, 3, 31, VERDE, 0, true).fillBox(4, 3, 21, 12, 3, 25, GRIS, 0, true).fillBox(7, 3, 14, 15, 3, 18, [120, 214, 150], 0, true).fillBox(4, 3, 7, 13, 3, 11, GRIS, 0, true).fillBox(8, 3, 1, 11, 3, 2, GRIS); }),
  calendario: () => vox(28, 5, 28, (b) => { b.fillBox(0, 0, 0, 27, 4, 25, BLANCO).fillBox(0, 0, 19, 27, 4, 25, ROJO).fillBox(6, 1, 24, 8, 3, 27, NEGRO).fillBox(19, 1, 24, 21, 3, 27, NEGRO);
    for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) b.fillBox(3 + i * 6, 4, 2 + j * 6, 6 + i * 6, 4, 5 + j * 6, i === 2 && j === 1 ? VERDE : [150, 162, 188]); }),
  moneda: () => vox(17, 4, 17, (b) => { for (let x = 0; x < 17; x++) for (let z = 0; z < 17; z++) { const r = Math.hypot(x - 8, z - 8); if (r <= 8.3) b.fillBox(x, 0, z, x, 3, z, r > 6.2 ? [214, 146, 28] : AMBAR); }
    b.fillBox(7, 0, 4, 9, 3, 12, [255, 236, 150]); }),
  check: () => vox(20, 4, 15, (b) => { for (let i = 0; i < 6; i++) b.fillBox(i, 0, 6 - i, i + 3, 3, 9 - i, VERDE); for (let i = 0; i < 11; i++) b.fillBox(5 + i, 0, 1 + i, 9 + i, 3, 4 + i, VERDE); }),
  corazon: () => vox(18, 4, 16, (b) => { ['0011100001110000', '0111110011111000', '1111111111111100', '1111111111111100', '1111111111111100', '0111111111111000', '0011111111110000', '0001111111100000', '0000111111000000', '0000011110000000', '0000001100000000']
    .forEach((fila, j) => [...fila].forEach((c, i) => { if (c === '1') b.fillBox(i + 2, 0, 12 - j, i + 2, 3, 12 - j, ROJO); })); }),
  alerta: () => vox(8, 4, 22, (b) => { b.fillBox(1, 0, 9, 6, 3, 21, ROJO).fillBox(1, 0, 0, 6, 3, 4, ROJO); }),
} as const;
const FLOTAN = new Set(['moneda', 'check', 'corazon', 'alerta']);

// Muñecos: cuerpo con la cabeza, y brazos y piernas aparte para que caminen y saluden.
const ROBLY = () => una('robly', () => vox(22, 14, 26, (b) => {
  b.fillBox(5, 3, 0, 16, 10, 8, BLANCO);
  ['110', '101', '110', '101', '101'].forEach((fila, j) => [...fila].forEach((c, i) => { if (c === '1') b.set(9 + i, 11, 6 - j, AZUL); }));
  b.fillBox(2, 1, 10, 19, 12, 23, BLANCO).fillBox(7, 4, 9, 14, 9, 9, GRIS).fillBox(4, 12, 12, 17, 13, 21, NEGRO);
  b.fillBox(6, 13, 15, 8, 13, 18, CIAN, 0, true).fillBox(13, 13, 15, 15, 13, 18, CIAN, 0, true).fillBox(9, 13, 13, 12, 13, 13, CIAN, 0, true);
  b.fillBox(0, 4, 14, 1, 9, 19, AZUL).fillBox(20, 4, 14, 21, 9, 19, AZUL).fillBox(10, 6, 24, 11, 7, 25, CIAN, 0, true);
}));
const PERSONA = (ropa: string, pelo: string) => una(`persona ${ropa} ${pelo}`, () => vox(16, 12, 26, (b) => {
  const p = rgb(pelo);
  b.fillBox(2, 3, 0, 13, 9, 11, rgb(ropa)).fillBox(6, 4, 12, 9, 8, 12, PIEL).fillBox(3, 1, 13, 12, 10, 23, PIEL);
  b.fillBox(2, 0, 21, 13, 10, 25, p).fillBox(2, 0, 14, 13, 3, 21, p);
  b.fillBox(5, 10, 17, 5, 10, 19, NEGRO).fillBox(10, 10, 17, 10, 10, 19, NEGRO).fillBox(6, 10, 14, 9, 10, 14, [168, 74, 66]).set(5, 10, 15, [168, 74, 66]).set(10, 10, 15, [168, 74, 66]);
}));
const MIEMBRO = (clave: string, largo: number, color: Color3, punta: Color3) => una(`miembro ${clave}`, () => vox(4, 4, largo, (b) => { b.fillBox(0, 0, 3, 3, 3, largo - 1, color).fillBox(0, 0, 0, 3, 3, 2, punta); }, [2, 2, largo - 1]));

// ── Piezas ────────────────────────────────────────────────────────────────────────────────────
type Comun = { x?: number; y?: number; z?: number; desde?: number; hasta?: number; giro?: number };
type Muneco = { pose?: 'parado' | 'saluda' | 'celebra' | 'senala'; a?: [number, number]; sale?: number; llega?: number };
export type PiezaVoxel = Comun & (
  | { tipo: 'suelo' | keyof typeof OBJETOS }
  | { tipo: 'local'; letrero?: string; color?: string }
  | ({ tipo: 'robly' } & Muneco)
  | ({ tipo: 'persona'; color?: string; pelo?: string } & Muneco)
  | { tipo: 'propio'; vol: Volume });
type Parte = { vol: Volume; pos: Vec3; giro: number; lado?: number; paso?: number };

/** Cuánto le falta por caer (0 = en su sitio); null si no está. */
const caida = (f: number, desde: number | undefined, hasta: number | undefined): number | null => {
  if (hasta !== undefined && f >= hasta + 8) return null;
  const sube = hasta === undefined ? 0 : interpolate(f, [hasta, hasta + 8], [0, 170], { ...clamp, easing: Easing.in(Easing.quad) });
  if (desde === undefined) return sube;
  if (f < desde) return null;
  return sube + interpolate(f, [desde, desde + 9, desde + 12, desde + 15], [26, 0, 3, 0], clamp);
};

function partes(p: PiezaVoxel, f: number): Parte[] {
  const { x = 0, y = 0, giro = 0, desde, hasta } = p;
  const z = p.z ?? (p.tipo === 'suelo' ? 0 : 4);
  if (p.tipo === 'local') {
    const d = (n: number) => (desde === undefined ? undefined : desde + n);
    const piezas: [Volume, Vec3, number | undefined][] = [[PAREDES(), [0, 0, 0], d(0)], [FRENTE(), [0, 17, 0], d(6)], [TECHO(), [0, 0, 26], d(11)], [TOLDO(p.color ?? '#e8483e'), [0, 16, 18], d(15)]];
    if (p.letrero) piezas.push([letrero(p.letrero), [0, 16, 30], d(19)]);
    return piezas.flatMap(([vol, pos, cuando]) => {
      const cae = caida(f, cuando, hasta), r = mulVec3(rotAxis('z', giro), ...pos);
      return cae === null ? [] : [{ vol, pos: [x + r[0], y + r[1], z + r[2] + cae] as Vec3, giro }];
    });
  }
  const cae = caida(f, desde, hasta);
  if (cae === null) return [];
  if (p.tipo === 'robly' || p.tipo === 'persona') {
    const ini = desde ?? 0, sale = p.sale ?? ini + 15, llega = p.llega ?? sale + 36;
    if (p.a && llega <= sale) throw new Error('Vóxel: `llega` tiene que ser después de `sale`');
    const anda = !!p.a && f >= sale && f < llega, t = p.a ? interpolate(f, [sale, llega], [0, 1], clamp) : 0;
    const [ax, ay] = p.a ?? [x, y];
    const px = x + (ax - x) * t, py = y + (ay - y) * t;
    const g = anda ? Math.atan2(-(ax - x), ay - y) : giro;
    // La pose empieza cuando ya está en su sitio.
    const n = f - (p.a ? llega : ini + 15), pose = !anda && n >= 0 && (!p.a || f >= llega) ? p.pose ?? 'parado' : 'parado';
    const salto = pose === 'celebra' ? Math.abs(Math.sin(n / 4)) * 6 : anda ? Math.abs(Math.sin(f / 2.6)) * 1.2 : 0;
    const robot = p.tipo === 'robly', ropa = p.tipo === 'persona' ? p.color ?? '#e8742e' : '';
    const cuerpo = robot ? ROBLY() : PERSONA(ropa, p.tipo === 'persona' ? p.pelo ?? '#4a2c1a' : '');
    const brazo = robot ? MIEMBRO('brazo robly', 10, BLANCO, AZUL) : MIEMBRO(`brazo ${ropa}`, 11, rgb(ropa), PIEL);
    const pierna = robot ? MIEMBRO('pierna robly', 6, GRIS, AZUL) : MIEMBRO('pierna persona', 7, [52, 66, 104], NEGRO);
    const alto = robot ? 5 : 6, hombro = robot ? 7 : 10, ancho = 8.5, paso = anda ? Math.sin(f / 2.6) * 0.65 : 0;
    const arriba = Math.min(1, Math.max(0, n / 5)) * (2.4 + Math.sin(n / 2.6) * 0.3);
    const levanta = { parado: [0, 0], saluda: [0, arriba], celebra: [arriba, arriba], senala: [0, Math.min(1, Math.max(0, n / 5)) * 1.6] }[pose];
    const en = (dx: number, dz: number): Vec3 => { const r = mulVec3(rotAxis('z', g), dx, 0, 0); return [px + r[0], py + r[1], z + cae + salto + dz]; };
    return [
      { vol: pierna, pos: en(-3.5, alto), giro: g, paso }, { vol: pierna, pos: en(3.5, alto), giro: g, paso: -paso },
      { vol: cuerpo, pos: en(0, alto), giro: g },
      { vol: brazo, pos: en(-ancho, alto + hombro), giro: g, lado: levanta[0], paso: -paso }, { vol: brazo, pos: en(ancho, alto + hombro), giro: g, lado: -levanta[1], paso },
    ];
  }
  if (p.tipo === 'propio') return [{ vol: p.vol, pos: [x, y, z + cae], giro }];
  if (p.tipo === 'suelo') return [{ vol: SUELO(), pos: [x, y, z + cae], giro }];
  const flota = FLOTAN.has(p.tipo), n = f - (desde ?? 0), vol = una(p.tipo, OBJETOS[p.tipo]);
  return [{ vol, pos: [x, y, z + cae + (flota ? 2 + Math.sin(n / 9) * 2 : 0)], giro: giro + (flota ? Math.sin(n / 11) * 0.45 : 0) }];
}

export const FondoVoxel: React.FC<{ hora?: Hora }> = ({ hora = 'atardecer' }) => <AbsoluteFill style={{ background: HORAS[hora].cielo }} />;

export const MundoVoxel: React.FC<{ piezas: PiezaVoxel[]; vuelta?: [number, number]; px?: 4 | 6 | 8; y?: number; hora?: Hora }> = ({ piezas, vuelta = [0.5, -0.4], px = 6, y = 775, hora = 'atardecer' }) => {
  const f = useCurrentFrame();
  const { durationInFrames } = useVideoConfig();
  const ref = useRef<HTMLCanvasElement>(null);
  // 4, 6 u 8 px a 720 de ancho son píxeles enteros a 1080: todos los cubitos salen iguales.
  const aw = W / px, ah = Math.ceil(H / px);
  const stage = useMemo(() => createStage(aw, ah), [aw, ah]);
  const giro = interpolate(f, [0, Math.max(1, durationInFrames - 1)], vuelta, { ...clamp, easing: Easing.inOut(Easing.sin) });
  useLayoutEffect(() => {
    const ctx = ref.current!.getContext('2d')!;
    stage.clearFull(0);
    const R = rotAxis('z', giro), origen = { originX: aw / 2, originY: Math.round(y / px), squash: SQUASH };
    const inst = piezas.flatMap((p) => partes(p, f)).map((p, i) => {
      const M = mul3(mul3(R, rotAxis('z', p.giro)), mul3(rotAxis('y', p.lado ?? 0), rotAxis('x', p.paso ?? 0)));
      const w = mulVec3(R, ...p.pos), c = mulVec3(M, ...p.vol.pivot);
      return { vol: p.vol, M, bx: w[0] - c[0], by: w[1] - c[1], bz: w[2] - c[2], partId: i + 1 };
    });
    const [cerca, lejos] = HORAS[hora].sombra;
    drawProjectedShadow(stage, inst, { ...origen, nearCol: packRgba(cerca[0], cerca[1], cerca[2]), farCol: packRgba(lejos[0], lejos[1], lejos[2]) });
    const light = makeLight([-0.45, 0.5, 0.75], SQUASH);
    for (const i of inst) drawVolumeInverse(stage, i.vol, i, { ...origen, lift: 1, light });
    applyOutlines(stage);
    const img = ctx.createImageData(aw, ah);
    img.data.set(new Uint8ClampedArray(stage.buf32.buffer as ArrayBuffer, stage.buf32.byteOffset, stage.buf32.byteLength));
    ctx.putImageData(img, 0, 0);
  });
  return <canvas ref={ref} width={aw} height={ah} style={{ position: 'absolute', left: 0, top: 0, width: aw * px, height: ah * px, imageRendering: 'pixelated' }} />;
};

const entra = (f: number, d: number): React.CSSProperties => ({ opacity: interpolate(f, [d, d + 4], [0, 1], clamp), transform: `translateY(${interpolate(f, [d, d + 8], [26, 0], { ...clamp, easing: Easing.out(Easing.cubic) })}px)` });

export const TituloVoxel: React.FC<{ texto: string; clave?: string; desde?: number; claveDesde?: number; top?: number; hora?: Hora }> = ({ texto, clave, desde = 0, claveDesde, top = 180, hora = 'atardecer' }) => {
  const f = useCurrentFrame(), c = HORAS[hora];
  return (
    <div style={{ position: 'absolute', left: 48, right: 48, top, textAlign: 'center', fontFamily: FUENTE, fontWeight: 900, color: c.texto, lineHeight: 1.04 }}>
      <div style={{ fontSize: 46, ...entra(f, desde) }}>{texto}</div>
      {clave && <div style={{ fontSize: clave.length > 11 ? 66 : 88, color: c.clave, ...entra(f, claveDesde ?? desde + 6) }}>{clave}</div>}
    </div>
  );
};

export const RotuloVoxel: React.FC<{ texto: string; x: number; y: number; desde?: number; hasta?: number; color?: string }> = ({ texto, x, y, desde = 0, hasta, color = '#14213d' }) => {
  const f = useCurrentFrame();
  if (f < desde || (hasta !== undefined && f >= hasta)) return null;
  const s = interpolate(f, [desde, desde + 5, desde + 8], [0.6, 1.08, 1], clamp);
  return (
    <div style={{ position: 'absolute', left: x, top: y, transform: `translate(-50%, -50%) scale(${s})`, padding: '10px 20px', background: '#fff', border: `6px solid ${color}`, color, fontFamily: FUENTE, fontWeight: 800, fontSize: 34, whiteSpace: 'nowrap' }}>{texto}</div>
  );
};
