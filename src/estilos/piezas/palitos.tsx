/**
 * Estilo Palitos (§19 del playbook): caricatura de monitos de palitos, trazo negro grueso, cuerpo de color.
 *   <Escenario tipo? cielo? suelo? pared? camara? />  cielo (nubes que pasan y suelo), interior (pared, zócalo y piso),
 *                                                papel (blanco cuadriculado) o noche (estrellas y el suelo en corte;
 *                                                `camara` lo sube junto con el mundo cuando la cámara baja)
 *   <svg width={720} height={1280}> … </svg>    dentro van los monitos, los objetos, las flechas y el decorado
 *   <Monito x y color cara? pose? marca? accion? gorro? guion? celular? salto? parpadea? escala? apunta? mira? />
 *       cara:  normal | feliz | triste | llora | sorpresa | enojado
 *       pose:  parado | desesperado | piensa | celebra | senala | encoge | sentado | escribe | celular
 *       marca: sudor | exclama | pregunta | idea | zzz | enojo   (la señal sobre la cabeza)
 *       accion: cavar | caminar | martillar | teclear   (un movimiento que se repite, con su herramienta;
 *              mientras camina, mueve x tú); gorro: gorra | casco (con su color en colorGorro);
 *              mira: 1 a la derecha, -1 a la izquierda (hacia dónde cava, martilla o camina)
 *       guion: [{ desde, pose?, cara?, marca?, accion? }, …]  los cambios en las palabras de la voz; entre poses el cuerpo
 *              pasa en 6 cuadros (sin saltos). `apunta` es el punto exacto al que señala la pose senala.
 *       figura: humana (por defecto: persona de caricatura con extremidades gruesas color piel, camiseta sin mangas
 *              del color del personaje y zapatos; piel y pantalon cambian sus colores) | palito (el monito clásico,
 *              cabeza grande y palitos finos)
 *       Parpadea solo de vez en cuando; `parpadea` cierra los ojos ahora.
 *   <Objeto tipo x y escala? color? hora? pantalla? />  celular | laptop | reloj | caja | billete | mesa | silla |
 *                                                mostrador | puerta | calendario | taza: objetos reconocibles, mismo trazo
 *   <Flecha x1 y1 x2 y2 desde color? />          la flecha a mano que se dibuja y cae justo en el objeto
 *   <Titulo texto clave? desde y? />             el título a mano arriba (fuera del svg): la palabra clave en rojo con
 *                                                subrayado de plumón
 *   <Hora de a desde hasta x y />                la hora que avanza (19:00 → 19:45): el tiempo que pasa (fuera del svg)
 *   <Burbuja x y texto desde hasta? fondo? />   el globo de diálogo o del celular, con borde negro (fuera del svg)
 *   saltito(frame, desde, retraso)              altura de un salto de alegría para el prop salto
 *   CICLO[accion]                               cuadros de cada repetición (para sincronizar Particulas con las paladas)
 * Para contar más (pantalla dividida, profundidad, el final que paga la historia):
 *   <Mitad lado> … </Mitad>                     media pantalla con su propia escena (izq | der): A contra B lado a lado
 *   <Hoyo x ancho suelo profundidad />          el hoyo en corte que crece (en el svg, con Escenario tipo noche)
 *   <Regla x suelo de? a paso? porUnidad unidad? />  la regla de profundidad al costado (en el svg)
 *   <g transform={`translate(0 ${-camara})`}>   la cámara que baja con el personaje: el mundo sube
 *   <Contador etiqueta de a desde hasta x y sufijo? color? />  el rótulo con el número que sube («MISMO LUGAR 36 m»);
 *                                                con `valor` en vez de de/a, el número lo pones tú
 *   <Particulas x y desde cada? color? />       tierra, chispas o papeles que saltan en cada repetición
 *   <Revelacion x y desde color? alto? />       el chorro con destello: el pago de la historia (agua, éxito)
 * Una pose fija por idea; la historia la cuentan el cuerpo, la cara y lo que cambia en el objeto.
 */
import React from 'react';
import { AbsoluteFill, Easing, interpolate, spring, useCurrentFrame, useVideoConfig } from 'remotion';
import { loadFont } from '@remotion/google-fonts/Kalam';
import { FONT } from '../common';

const clamp = { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' } as const;
export const LETRA_MANO = loadFont('normal', { weights: ['700'], subsets: ['latin', 'latin-ext'] }).fontFamily;
export type Cara = 'normal' | 'triste' | 'llora' | 'sorpresa' | 'feliz' | 'enojado';
export type Pose = 'parado' | 'desesperado' | 'piensa' | 'celebra' | 'senala' | 'encoge' | 'sentado' | 'escribe' | 'celular';
export type Marca = 'sudor' | 'exclama' | 'pregunta' | 'idea' | 'zzz' | 'enojo';
export type Accion = 'cavar' | 'caminar' | 'martillar' | 'teclear';
export const CICLO: Record<Accion, number> = { cavar: 18, caminar: 16, martillar: 12, teclear: 6 };
const TRAZO = '#111';
const ROJO = '#e63946';
const L = { stroke: TRAZO, strokeWidth: 6, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const, fill: 'none' };

// ── Escenario ──────────────────────────────────────────────────────────────────────────────────────
export const Escenario: React.FC<{ tipo?: 'cielo' | 'interior' | 'papel' | 'noche'; cielo?: string; suelo?: string; pared?: string; horizonte?: number; camara?: number }> = ({ tipo = 'cielo', cielo = '#7cc8ff', suelo, pared = '#f6e7c8', horizonte = 58, camara = 0 }) => {
  const f = useCurrentFrame();
  const y = (horizonte / 100) * 1280;
  if (tipo === 'papel') {
    return (
      <AbsoluteFill style={{ background: '#fdfdfc', backgroundImage: 'linear-gradient(rgba(76,90,105,.05) 1px, transparent 1px), linear-gradient(90deg, rgba(76,90,105,.05) 1px, transparent 1px)', backgroundSize: '48px 48px' }}>
        <svg width={720} height={1280} style={{ position: 'absolute' }}><path d={`M30 ${y} Q360 ${y - 5} 690 ${y + 2}`} {...L} strokeWidth={4} /></svg>
      </AbsoluteFill>
    );
  }
  if (tipo === 'noche') {
    // Noche con estrellas arriba y el suelo en corte (la tierra por dentro, con piedras); `camara` lo sube con el mundo.
    return (
      <AbsoluteFill style={{ background: '#0d1530', overflow: 'hidden' }}>
        <div style={{ position: 'absolute', left: 0, top: -camara, width: 720, height: 4000, background: `linear-gradient(#0d1530 0px, #1d2a52 ${y}px, ${suelo ?? '#4a3426'} ${y}px, #22170f 4000px)` }}>
          <svg width={720} height={4000} style={{ position: 'absolute' }}>
            {Array.from({ length: 22 }, (_, k) => <circle key={k} cx={(k * 137) % 720} cy={(k * 71) % Math.max(60, y - 40)} r={k % 3 ? 1.5 : 2.5} fill="#fff8d8" opacity={0.4 + 0.4 * Math.sin(f / 9 + k)} />)}
            {Array.from({ length: 60 }, (_, k) => <ellipse key={k} cx={(k * 211) % 720} cy={y + 60 + ((k * 157) % 3800)} rx={10 + (k % 4) * 6} ry={6 + (k % 3) * 4} fill="rgba(0,0,0,.18)" />)}
            <rect x={-5} y={y - 10} width={730} height={14} fill="#4f8a3c" stroke={TRAZO} strokeWidth={4} />
          </svg>
        </div>
      </AbsoluteFill>
    );
  }
  if (tipo === 'interior') {
    return (
      <AbsoluteFill style={{ background: `linear-gradient(${pared} 0%, ${pared} ${horizonte}%, ${suelo ?? '#d2a679'} ${horizonte}%)` }}>
        <svg width={720} height={1280} style={{ position: 'absolute' }}>
          {[0, 1, 2, 3, 4, 5, 6].map((k) => <line key={k} x1={k * 140 - 60} y1={y} x2={k * 200 - 240} y2={1280} stroke="rgba(0,0,0,.10)" strokeWidth={4} />)}
          <rect x={-10} y={y - 24} width={740} height={24} fill="#fff8ea" stroke={TRAZO} strokeWidth={5} />
        </svg>
      </AbsoluteFill>
    );
  }
  const nube = (x: number, yy: number, s: number) => (
    <g transform={`translate(${((x + f * 0.6) % 900) - 120} ${yy}) scale(${s})`} fill="white" stroke="#9ab" strokeWidth={2}>
      <ellipse cx={0} cy={0} rx={50} ry={26} /><ellipse cx={40} cy={-14} rx={40} ry={28} /><ellipse cx={80} cy={0} rx={46} ry={24} />
    </g>
  );
  const s = suelo ?? '#c4c4c4';
  return (
    <AbsoluteFill style={{ background: `linear-gradient(${cielo} 0%, #d4efff ${horizonte}%, ${s} ${horizonte}%, ${s} 100%)` }}>
      <svg width={720} height={1280} style={{ position: 'absolute' }}>{nube(60, 240, 1)}{nube(480, 330, 0.8)}</svg>
    </AbsoluteFill>
  );
};

// ── Monito ─────────────────────────────────────────────────────────────────────────────────────────
type P = [number, number];
interface Cuerpo { bi: [P, P]; bd: [P, P]; pi: [P, P]; pd: [P, P]; hombros: number }
const DE_PIE = { pi: [[-15, 145], [-22, 180]] as [P, P], pd: [[15, 145], [22, 180]] as [P, P] };
const SENTADO = { pi: [[-32, 128], [-30, 180]] as [P, P], pd: [[32, 128], [30, 180]] as [P, P] };
/** Codo y mano de cada brazo (desde los hombros en ±22, 62) y rodilla y pie de cada pierna (desde la cadera ±10, 110). */
const POSES: Record<Exclude<Pose, 'senala'>, Cuerpo> = {
  parado: { bi: [[-36, 92], [-48, 122]], bd: [[36, 92], [48, 122]], ...DE_PIE, hombros: 0 },
  desesperado: { bi: [[-66, 34], [-38, -26]], bd: [[66, 34], [38, -26]], ...DE_PIE, hombros: -4 },
  piensa: { bi: [[-30, 106], [14, 104]], bd: [[48, 98], [18, 34]], ...DE_PIE, hombros: 0 },
  celebra: { bi: [[-56, 20], [-68, -46]], bd: [[56, 20], [68, -46]], ...DE_PIE, hombros: -6 },
  encoge: { bi: [[-54, 86], [-80, 56]], bd: [[54, 86], [80, 56]], ...DE_PIE, hombros: -8 },
  sentado: { bi: [[-36, 94], [-28, 124]], bd: [[36, 94], [28, 124]], ...SENTADO, hombros: 0 },
  escribe: { bi: [[-42, 100], [-20, 124]], bd: [[42, 100], [20, 124]], ...SENTADO, hombros: 2 },
  celular: { bi: [[-36, 92], [-48, 122]], bd: [[60, 96], [50, 54]], ...DE_PIE, hombros: 0 },
};
const senala = (x: number, y: number, a: { x: number; y: number } | undefined, escala: number): Cuerpo => {
  const lado = a && a.x < x ? -1 : 1;
  const dx = a ? (a.x - x) / escala - 22 * lado : 1;
  const dy = a ? (a.y - y) / escala - 62 : -0.3;
  const n = Math.hypot(dx, dy) || 1;
  const h: P = [22 * lado, 62];
  const brazo: [P, P] = [[h[0] + (dx / n) * 38, h[1] + (dy / n) * 38], [h[0] + (dx / n) * 80, h[1] + (dy / n) * 80]];
  return lado < 0 ? { ...POSES.parado, bi: brazo } : { ...POSES.parado, bd: brazo };
};
const mezcla = (a: Cuerpo, b: Cuerpo, t: number): Cuerpo => {
  const m = (p: P, q: P): P => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t];
  const par = (p: [P, P], q: [P, P]): [P, P] => [m(p[0], q[0]), m(p[1], q[1])];
  return { bi: par(a.bi, b.bi), bd: par(a.bd, b.bd), pi: par(a.pi, b.pi), pd: par(a.pd, b.pd), hombros: a.hombros + (b.hombros - a.hombros) * t };
};

const MarcaDibujo: React.FC<{ marca: Marca; f: number }> = ({ marca, f }) => {
  const late = 1 + Math.sin(f / 4) * 0.06;
  switch (marca) {
    case 'sudor': return <path d={`M46 -44 q-11 ${20 + Math.sin(f / 5) * 2} 0 26 q11 -6 0 -26 Z`} fill="#5ab4ff" stroke={TRAZO} strokeWidth={3} />;
    case 'exclama': return <text x={-12} y={-62} fontFamily={LETRA_MANO} fontWeight={700} fontSize={64} fill={ROJO} stroke={TRAZO} strokeWidth={2} transform={`scale(${late})`}>!</text>;
    case 'pregunta': return <text x={-16} y={-60} fontFamily={LETRA_MANO} fontWeight={700} fontSize={60} fill="#3a86ff" stroke={TRAZO} strokeWidth={2} transform={`rotate(${Math.sin(f / 6) * 8})`}>?</text>;
    case 'idea': return (
      <g transform={`translate(0 -98) scale(${late})`}>
        {[-60, -30, 0, 30, 60].map((g) => { const r = (g * Math.PI) / 180; return <line key={g} x1={Math.sin(r) * 34} y1={-Math.cos(r) * 34} x2={Math.sin(r) * 46} y2={-Math.cos(r) * 46} {...L} strokeWidth={4} stroke="#f4b400" />; })}
        <circle cx={0} cy={0} r={22} fill="#ffd43b" stroke={TRAZO} strokeWidth={4} />
        <rect x={-10} y={20} width={20} height={12} rx={3} fill="#bbb" stroke={TRAZO} strokeWidth={3} />
      </g>
    );
    case 'zzz': return <text x={36} y={-50 - (f % 24)} fontFamily={LETRA_MANO} fontWeight={700} fontSize={34} fill={TRAZO} opacity={1 - (f % 24) / 30}>z z</text>;
    case 'enojo': return <g transform={`translate(42 -46) scale(${late})`} stroke={ROJO} strokeWidth={5} strokeLinecap="round"><path d="M-12 -4 q6 0 6 -8 M4 -12 q0 6 8 6 M12 4 q-6 0 -6 8 M-4 12 q0 -6 -8 -6" fill="none" /></g>;
  }
};

/** `afuera` = 1 dobla el codo hacia la izquierda de la pantalla, -1 hacia la derecha. El cuerpo en la fase t (0..1) de una acción que se repite, mirando a la derecha (mira = -1 lo refleja). */
const codo = (h: P, m: P, afuera: number): P => {
  const mx = (h[0] + m[0]) / 2, my = (h[1] + m[1]) / 2;
  const dx = m[0] - h[0], dy = m[1] - h[1], n = Math.hypot(dx, dy) || 1;
  const largo = 38; // ponytail: brazo de 2 × 38; si la mano queda más lejos, el codo queda recto
  const sobra = Math.sqrt(Math.max(0, largo * largo - (n / 2) ** 2));
  return [mx - (dy / n) * sobra * afuera, my + (dx / n) * sobra * afuera];
};
const brazoA = (h: P, m: P, afuera: number): [P, P] => [codo(h, m, afuera), m];
const enAccion = (a: Accion, t: number): { c: Cuerpo; herramienta?: [P, P]; inclina: number; sube: number } => {
  const ida = (Math.sin(t * Math.PI * 2 - Math.PI / 2) + 1) / 2; // 0 → 1 → 0, suave
  const L2 = (u: P, v: P, k: number): P => [u[0] + (v[0] - u[0]) * k, u[1] + (v[1] - u[1]) * k];
  if (a === 'cavar') {
    // Clava (manos abajo, pala en el suelo) y levanta la tierra (manos arriba, pala hacia atrás).
    const arriba = L2([4, 62], [42, 118], 1 - ida), abajo = L2([44, 40], [60, 112], 1 - ida);
    const d: P = [abajo[0] - arriba[0], abajo[1] - arriba[1]];
    const n = Math.hypot(d[0], d[1]) || 1;
    const hoja: P = [abajo[0] + (d[0] / n) * 72, abajo[1] + (d[1] / n) * 72];
    return {
      c: { bi: brazoA([-22, 62], arriba, 1), bd: brazoA([22, 62], abajo, -1), pi: [[-20, 146], [-32, 180]], pd: [[26, 140], [36, 180]], hombros: 2 },
      herramienta: [arriba, hoja], inclina: 4 + 10 * (1 - ida), sube: 0,
    };
  }
  if (a === 'caminar') {
    // De frente: una rodilla sube mientras la otra pierna apoya; los brazos acompañan al revés.
    const s = Math.sin(t * Math.PI * 2);
    const pierna = (lado: number): [P, P] => {
      const alza = Math.max(0, s * lado);
      return [[lado * (15 + alza * 6), 145 - alza * 16], [lado * 22, 180 - alza * 20]];
    };
    const mano = (lado: number): P => [lado * 44, 118 + s * lado * 12];
    return { c: { bi: brazoA([-22, 62], mano(-1), 1), bd: brazoA([22, 62], mano(1), -1), pi: pierna(-1), pd: pierna(1), hombros: 0 }, inclina: 0, sube: Math.abs(s) * 6 };
  }
  if (a === 'martillar') {
    const golpe = t < 0.7 ? t / 0.7 : 1 - (t - 0.7) / 0.3; // sube lento, baja de golpe
    const m = L2([58, 120], [44, 0], golpe);
    const d: P = [m[0] - 22, m[1] - 62], n = Math.hypot(d[0], d[1]) || 1;
    return { c: { ...POSES.parado, bd: brazoA([22, 62], m, -1) }, herramienta: [m, [m[0] + (d[0] / n) * 50, m[1] + (d[1] / n) * 50]], inclina: 2, sube: 0 };
  }
  const k = Math.sin(t * Math.PI * 2) * 4;
  return { c: { ...POSES.escribe, bi: brazoA([-22, 62], [-20, 124 + k], 1), bd: brazoA([22, 62], [20, 124 - k], -1) }, inclina: 4, sube: 0 };
};

const Gorro: React.FC<{ tipo: 'gorra' | 'casco'; color: string; f: number }> = ({ tipo, color, f }) =>
  tipo === 'gorra' ? (
    <g><path d="M-42 -14 Q-40 -50 0 -50 Q40 -50 42 -14 Z" fill={color} stroke={TRAZO} strokeWidth={5} /><path d="M20 -16 Q52 -20 66 -10" fill="none" stroke={TRAZO} strokeWidth={8} strokeLinecap="round" /><path d="M20 -16 Q52 -20 66 -10" fill="none" stroke={color} strokeWidth={3} strokeLinecap="round" /></g>
  ) : (
    <g>
      <path d="M-48 -10 Q-46 -56 0 -56 Q46 -56 48 -10 Z" fill={color} stroke={TRAZO} strokeWidth={5} />
      <rect x={-54} y={-14} width={108} height={10} rx={5} fill={color} stroke={TRAZO} strokeWidth={4} />
      <circle cx={0} cy={-36} r={9} fill="#fff6b0" stroke={TRAZO} strokeWidth={3} />
      <circle cx={0} cy={-36} r={18 + Math.sin(f / 6) * 2} fill="rgba(255,240,150,.25)" />
    </g>
  );

interface Paso { desde: number; pose?: Pose; cara?: Cara; marca?: Marca | null; accion?: Accion | null }
/** Un monito de palitos (va dentro de un <svg> de 720×1280): `x, y` es el centro de la cabeza; los pies quedan en y + 180. */
export const Monito: React.FC<{ x: number; y: number; color: string; cara?: Cara; pose?: Pose; marca?: Marca; accion?: Accion; gorro?: 'gorra' | 'casco'; colorGorro?: string; mira?: 1 | -1; figura?: 'humana' | 'palito'; piel?: string; pantalon?: string; guion?: Paso[]; apunta?: { x: number; y: number }; celular?: number; salto?: number; parpadea?: boolean; escala?: number }> = ({ x, y, color, cara = 'normal', pose = 'parado', marca, accion, gorro, colorGorro = '#e63946', mira = 1, figura = 'humana', piel = '#f3e9d6', pantalon, guion, apunta, celular = 0, salto = 0, parpadea, escala = 1 }) => {
  const f = useCurrentFrame();
  // El estado vigente según el guion (cada cambio cae en su palabra) y la pose anterior, para pasar sin saltos.
  const pasos: Paso[] = [{ desde: -9999, pose, cara, marca, accion }, ...[...(guion ?? [])].sort((a, b) => a.desde - b.desde)];
  let i = 0;
  pasos.forEach((p, k) => { if (f >= p.desde) i = k; });
  const estado = (hasta: number) => pasos.slice(0, hasta + 1).reduce<{ pose: Pose; cara: Cara; marca?: Marca | null; accion?: Accion | null }>((acc, p) => ({ pose: p.pose ?? acc.pose, cara: p.cara ?? acc.cara, marca: p.marca === undefined ? acc.marca : p.marca, accion: p.accion === undefined ? acc.accion : p.accion }), { pose, cara, marca, accion });
  const vigente = estado(i);
  const antes = i > 0 ? estado(i - 1).pose : vigente.pose;
  const cuerpoDe = (p: Pose) => (p === 'senala' ? senala(x, y, apunta, escala) : POSES[p]);
  const t = i > 0 ? interpolate(f, [pasos[i].desde, pasos[i].desde + 6], [0, 1], { ...clamp, easing: Easing.out(Easing.cubic) }) : 1;
  let c = mezcla(cuerpoDe(antes), cuerpoDe(vigente.pose), t);
  if (celular > 0) c = mezcla(c, POSES.celular, celular);
  // Una acción que se repite manda sobre la pose; al empezar o terminar, el cuerpo pasa en 6 cuadros.
  const ac = vigente.accion ?? (i > 0 ? estado(i - 1).accion : null);
  const mov = ac ? enAccion(ac, (Math.max(0, f) % CICLO[ac]) / CICLO[ac]) : null;
  const peso = vigente.accion ? t : ac ? 1 - t : 0;
  if (mov) c = mezcla(c, mov.c, peso);
  const conCelular = vigente.pose === 'celular' || celular > 0.05;
  const ojo = parpadea || (f + Math.round(x)) % 80 < 3 ? 1 : 7;
  const cv = vigente.cara;
  const boca: Record<Cara, React.ReactNode> = {
    normal: <line x1={-12} y1={22} x2={12} y2={22} stroke={TRAZO} strokeWidth={4} strokeLinecap="round" />,
    triste: <path d="M-14 28 Q0 16 14 28" stroke={TRAZO} strokeWidth={4} fill="none" strokeLinecap="round" />,
    llora: <ellipse cx={0} cy={26} rx={14} ry={12} fill={TRAZO} />,
    sorpresa: <ellipse cx={0} cy={24} rx={8} ry={10} fill={TRAZO} />,
    feliz: <path d="M-16 16 Q0 36 16 16 Z" fill={TRAZO} />,
    enojado: <path d="M-14 27 Q0 19 14 27" stroke={TRAZO} strokeWidth={5} fill="none" strokeLinecap="round" />,
  };
  // Cada brazo y pierna lleva un borde claro debajo (como sticker): se lee también sobre fondos oscuros.
  const linea = (h: P, [codo, mano]: [P, P]) => {
    const d = `M${h[0]} ${h[1]} L${codo[0]} ${codo[1]} L${mano[0]} ${mano[1]}`;
    return <><path d={d} {...L} stroke="rgba(255,255,255,.85)" strokeWidth={11} /><path d={d} {...L} /></>;
  };
  const hy = 62 + c.hombros;
  const lagrima = 14 + (f % 12);
  const transform = `translate(${x} ${y - salto - (mov ? mov.sube * peso : 0)}) scale(${escala * mira} ${escala}) rotate(${mov ? mov.inclina * peso : 0} 0 180)`;
  const herramienta = mov?.herramienta && peso > 0.5 && (
    <g>
      <line x1={mov.herramienta[0][0]} y1={mov.herramienta[0][1]} x2={mov.herramienta[1][0]} y2={mov.herramienta[1][1]} stroke="#8a5a33" strokeWidth={7} strokeLinecap="round" />
      {ac === 'cavar' && <path d={`M${mov.herramienta[1][0] - 14} ${mov.herramienta[1][1] - 6} l28 0 l-4 26 q-10 8 -20 0 Z`} fill="#b8c0cc" stroke={TRAZO} strokeWidth={4} transform={`rotate(${(Math.atan2(mov.herramienta[1][1] - mov.herramienta[0][1], mov.herramienta[1][0] - mov.herramienta[0][0]) * 180) / Math.PI - 90} ${mov.herramienta[1][0]} ${mov.herramienta[1][1]})`} />}
      {ac === 'martillar' && <rect x={mov.herramienta[1][0] - 18} y={mov.herramienta[1][1] - 10} width={36} height={20} rx={3} fill="#666" stroke={TRAZO} strokeWidth={4} />}
    </g>
  );

  if (figura === 'humana') {
    // Figura humana (como una persona de caricatura): extremidades gruesas color piel con contorno fino, manos redondas,
    // zapatos, camiseta sin mangas del color del personaje y la cara mirando un poco hacia donde va (tres cuartos).
    const perna = pantalon ?? piel;
    const miembro = (h: P, [m1, m2]: [P, P], relleno: string, grosor = 13) => {
      const d = `M${h[0]} ${h[1]} L${m1[0]} ${m1[1]} L${m2[0]} ${m2[1]}`;
      return <><path d={d} {...L} strokeWidth={grosor + 6} /><path d={d} {...L} stroke={relleno} strokeWidth={grosor} /></>;
    };
    const mano = (p: P) => <circle cx={p[0]} cy={p[1]} r={8} fill={piel} stroke={TRAZO} strokeWidth={3.5} />;
    const zapato = (p: P) => <ellipse cx={p[0] + 7} cy={p[1] + 2} rx={15} ry={8} fill="#2b2f3a" stroke={TRAZO} strokeWidth={3} />;
    const hh = 54 + c.hombros; // hombros de la figura humana
    const cabeza = 2; // la cara mira un poco hacia adelante
    return (
      <g transform={transform}>
        {miembro([-9, 112], c.pi, perna, 14)}
        {zapato(c.pi[1])}
        {miembro([-16, hh], c.bi, piel)}
        {mano(c.bi[1])}
        {miembro([9, 112], c.pd, perna, 14)}
        {zapato(c.pd[1])}
        <line x1={0} y1={34} x2={0} y2={hh} stroke={TRAZO} strokeWidth={14} strokeLinecap="round" />
        <line x1={0} y1={34} x2={0} y2={hh} stroke={piel} strokeWidth={8} strokeLinecap="round" />
        <path d={`M-21 ${hh - 2} Q0 ${hh - 8} 21 ${hh - 2} L18 116 Q0 122 -18 116 Z`} fill={color} stroke={TRAZO} strokeWidth={4} strokeLinejoin="round" />
        <path d={`M-9 ${hh - 4} Q0 ${hh + 8} 9 ${hh - 4}`} fill="none" stroke={TRAZO} strokeWidth={3} />
        {herramienta}
        {herramienta && mano(c.bi[1])}
        {miembro([16, hh], c.bd, piel)}
        {mano(c.bd[1])}
        {conCelular && <rect x={c.bd[1][0] - 12} y={c.bd[1][1] - 36} width={24} height={42} rx={4} fill="#222" stroke={TRAZO} strokeWidth={3} />}
        <g transform={`translate(${cabeza} 8) scale(0.76)`}>
          <circle cx={0} cy={0} r={44} fill={piel} stroke={TRAZO} strokeWidth={5.5} />
          <g transform="translate(7 2) scale(0.85)">
            <ellipse cx={-15} cy={-6} rx={5} ry={ojo === 1 ? 1 : 6} fill={TRAZO} />
            <ellipse cx={15} cy={-6} rx={5} ry={ojo === 1 ? 1 : 6} fill={TRAZO} />
            {(cv === 'triste' || cv === 'llora') && <><line x1={-24} y1={-20} x2={-8} y2={-25} stroke={TRAZO} strokeWidth={4} strokeLinecap="round" /><line x1={24} y1={-20} x2={8} y2={-25} stroke={TRAZO} strokeWidth={4} strokeLinecap="round" /></>}
            {cv === 'enojado' && <><line x1={-26} y1={-26} x2={-6} y2={-16} stroke={TRAZO} strokeWidth={5} strokeLinecap="round" /><line x1={26} y1={-26} x2={6} y2={-16} stroke={TRAZO} strokeWidth={5} strokeLinecap="round" /></>}
            {cv === 'sorpresa' && <><path d="M-24 -24 Q-15 -32 -6 -24" stroke={TRAZO} strokeWidth={4} fill="none" /><path d="M24 -24 Q15 -32 6 -24" stroke={TRAZO} strokeWidth={4} fill="none" /></>}
            {boca[cv]}
            {cv === 'llora' && <path d={`M-20 4 q-4 ${lagrima} 0 ${lagrima + 4} q4 -4 0 -${lagrima + 4}`} fill="#5ab4ff" />}
          </g>
          {gorro && <Gorro tipo={gorro} color={colorGorro} f={f} />}
        </g>
        {vigente.marca && <g transform={`scale(${mira} 1) translate(0 16)`}><MarcaDibujo marca={vigente.marca} f={f} /></g>}
      </g>
    );
  }
  return (
    <g transform={transform}>
      {linea([-10, 110], c.pi)}
      {linea([10, 110], c.pd)}
      <ellipse cx={0} cy={85} rx={30} ry={42} fill={color} stroke={TRAZO} strokeWidth={5} />
      {linea([-22, hy], c.bi)}
      {linea([22, hy], c.bd)}
      <circle cx={0} cy={0} r={44} fill="white" stroke={TRAZO} strokeWidth={5} />
      <ellipse cx={-15} cy={-6} rx={6} ry={ojo} fill={TRAZO} />
      <ellipse cx={15} cy={-6} rx={6} ry={ojo} fill={TRAZO} />
      {(cv === 'triste' || cv === 'llora') && (
        <>
          <line x1={-24} y1={-20} x2={-8} y2={-26} stroke={TRAZO} strokeWidth={4} strokeLinecap="round" />
          <line x1={24} y1={-20} x2={8} y2={-26} stroke={TRAZO} strokeWidth={4} strokeLinecap="round" />
        </>
      )}
      {cv === 'enojado' && (
        <>
          <line x1={-26} y1={-27} x2={-6} y2={-17} stroke={TRAZO} strokeWidth={5} strokeLinecap="round" />
          <line x1={26} y1={-27} x2={6} y2={-17} stroke={TRAZO} strokeWidth={5} strokeLinecap="round" />
        </>
      )}
      {cv === 'sorpresa' && (
        <>
          <path d="M-24 -26 Q-15 -34 -6 -26" stroke={TRAZO} strokeWidth={4} fill="none" />
          <path d="M24 -26 Q15 -34 6 -26" stroke={TRAZO} strokeWidth={4} fill="none" />
        </>
      )}
      {boca[cv]}
      {cv === 'llora' && <path d={`M-20 4 q-4 ${lagrima} 0 ${lagrima + 4} q4 -4 0 -${lagrima + 4}`} fill="#5ab4ff" />}
      {conCelular && <rect x={c.bd[1][0] - 12} y={c.bd[1][1] - 36} width={26} height={44} rx={4} fill="#222" stroke={TRAZO} strokeWidth={3} />}
      {gorro && <Gorro tipo={gorro} color={colorGorro} f={f} />}
      {herramienta}
      {vigente.marca && <g transform={`scale(${mira} 1)`}><MarcaDibujo marca={vigente.marca} f={f} /></g>}
    </g>
  );
};

export const saltito = (frame: number, desde: number, retraso = 0) =>
  frame > desde ? Math.abs(Math.sin((frame - desde - retraso) / 5)) * 26 * interpolate(frame, [desde, desde + 8], [0, 1], clamp) : 0;

// ── Contar más: A contra B, profundidad y el final ─────────────────────────────────────────────────
/** Media pantalla con su propia escena: lo de adentro se arma en 720 de ancho y se ve su franja central (x 180 a 540). */
export const Mitad: React.FC<{ lado: 'izq' | 'der'; children: React.ReactNode }> = ({ lado, children }) => (
  <div style={{ position: 'absolute', top: 0, bottom: 0, left: lado === 'izq' ? 0 : 360, width: 360, overflow: 'hidden', borderLeft: lado === 'der' ? `5px solid ${TRAZO}` : undefined, boxSizing: 'border-box' }}>
    <div style={{ position: 'absolute', top: 0, bottom: 0, left: -180, width: 720 }}>{children}</div>
  </div>
);

/** El hoyo en corte: desde el suelo (y) hacia abajo, `profundidad` px; con tierra suelta en los bordes. */
export const Hoyo: React.FC<{ x: number; ancho?: number; suelo: number; profundidad: number }> = ({ x, ancho = 130, suelo, profundidad }) => (
  profundidad <= 0 ? null : (
    <g>
      <path d={`M${x - ancho / 2} ${suelo} L${x - ancho / 2 + 6} ${suelo + profundidad} Q${x} ${suelo + profundidad + 14} ${x + ancho / 2 - 6} ${suelo + profundidad} L${x + ancho / 2} ${suelo} Z`} fill="#140d09" stroke="#0a0604" strokeWidth={4} />
      <path d={`M${x - ancho / 2 - 40} ${suelo + 2} q20 -18 40 0 M${x + ancho / 2} ${suelo + 2} q20 -18 40 0`} fill="#6b4a33" stroke={TRAZO} strokeWidth={3} />
    </g>
  )
);

/** La regla de profundidad: una marca cada `paso` unidades desde el suelo, con su número. Va dentro del grupo de la cámara. */
export const Regla: React.FC<{ x: number; suelo: number; de?: number; a: number; paso?: number; porUnidad: number; unidad?: string; color?: string }> = ({ x, suelo, de = 0, a, paso = 10, porUnidad, unidad = '', color = '#f2d58a' }) => (
  <g>
    {Array.from({ length: Math.floor((a - de) / paso) + 1 }, (_, k) => de + k * paso).map((v) => (
      <g key={v}>
        <line x1={x} y1={suelo + v * porUnidad} x2={x + 22} y2={suelo + v * porUnidad} stroke={color} strokeWidth={3} />
        <text x={x + 30} y={suelo + v * porUnidad + 8} fontFamily={FONT} fontWeight={800} fontSize={22} fill={color}>{v}{unidad}</text>
      </g>
    ))}
  </g>
);

/** El rótulo con su número que sube (va fuera del svg): «MISMO LUGAR» y debajo «36 m». */
export const Contador: React.FC<{ etiqueta: string; de?: number; a?: number; desde?: number; hasta?: number; valor?: number; x: number; y: number; sufijo?: string; color?: string; ancho?: number }> = ({ etiqueta, de = 0, a = 0, desde = 0, hasta = 1, valor, x, y, sufijo = '', color = '#ff6b6b', ancho = 320 }) => {
  const f = useCurrentFrame();
  const v = Math.round(valor ?? interpolate(f, [desde, hasta], [de, a], clamp));
  return (
    <div style={{ position: 'absolute', left: x, top: y, width: ancho, textAlign: 'center', fontFamily: FONT, fontWeight: 900, color: 'white', textShadow: '0 3px 0 rgba(0,0,0,.45)' }}>
      <div style={{ fontSize: 26, color, letterSpacing: 1 }}>{etiqueta}</div>
      <div style={{ fontSize: 60, lineHeight: 1, fontVariantNumeric: 'tabular-nums' }}>{v}{sufijo}</div>
    </div>
  );
};

/** Tierra (o chispas, papeles) que salta en cada repetición: `cada` = CICLO de la acción, desde el primer golpe. */
export const Particulas: React.FC<{ x: number; y: number; desde: number; hasta?: number; cada?: number; color?: string; hacia?: 1 | -1 }> = ({ x, y, desde, hasta = Infinity, cada = 18, color = '#8a6142', hacia = 1 }) => {
  const f = useCurrentFrame();
  if (f < desde || f > hasta + 14) return null;
  const t = (f - desde) % cada;
  const ronda = Math.floor((f - desde) / cada);
  if (t > 14 || f - t > hasta) return null;
  return (
    <g>
      {Array.from({ length: 7 }, (_, k) => {
        const ang = (-70 - k * 9 + ((ronda * 13) % 20)) * (Math.PI / 180);
        const v = 9 + (k % 3) * 3;
        const px = x + Math.cos(ang) * v * t * hacia;
        const py = y + Math.sin(ang) * v * t + 0.9 * t * t;
        return <circle key={k} cx={px} cy={py} r={4 + (k % 3) * 2} fill={color} stroke={TRAZO} strokeWidth={2} opacity={1 - t / 15} />;
      })}
    </g>
  );
};

/** El pago de la historia: un chorro que sube desde (x, y) con destello y gotas (agua por defecto; dale otro color para otro logro). */
export const Revelacion: React.FC<{ x: number; y: number; desde: number; color?: string; alto?: number; ancho?: number }> = ({ x, y, desde, color = '#4cc9f0', alto = 700, ancho = 90 }) => {
  const f = useCurrentFrame();
  if (f < desde) return null;
  const t = f - desde;
  const h = interpolate(t, [0, 10], [0, alto], { ...clamp, easing: Easing.out(Easing.cubic) });
  const destello = interpolate(t, [0, 2, 8], [0, 1, 0], clamp);
  const id = `destello-${Math.round(x)}-${Math.round(y)}-${desde}`;
  return (
    <g>
      <defs><radialGradient id={id}><stop offset="0%" stopColor="white" stopOpacity={1} /><stop offset="45%" stopColor={color} stopOpacity={0.5} /><stop offset="100%" stopColor={color} stopOpacity={0} /></radialGradient></defs>
      {destello > 0 && <circle cx={x} cy={y} r={90 + t * 22} fill={`url(#${id})`} opacity={destello} />}
      <rect x={x - ancho / 2} y={y - h} width={ancho} height={h} fill={color} opacity={0.92} />
      <rect x={x - ancho / 6} y={y - h} width={ancho / 6} height={h} fill="white" opacity={0.45} />
      {Array.from({ length: 12 }, (_, k) => {
        const lado = k % 2 ? 1 : -1;
        const vt = (t + k * 2) % 18;
        return <circle key={k} cx={x + lado * (ancho / 2 + vt * (4 + (k % 4)))} cy={y - h + 20 + vt * vt * 0.9 - vt * 8} r={6 + (k % 3) * 3} fill={color} opacity={h > 50 ? 1 - vt / 20 : 0} />;
      })}
    </g>
  );
};

// ── Objetos ────────────────────────────────────────────────────────────────────────────────────────
export type TipoObjeto = 'celular' | 'laptop' | 'reloj' | 'caja' | 'billete' | 'mesa' | 'silla' | 'mostrador' | 'puerta' | 'calendario' | 'taza';
/** Un objeto reconocible con el trazo del estilo. `x, y` es su base (donde se apoya), al centro. `hora` mueve las agujas del reloj (19.75 = 7:45). */
export const Objeto: React.FC<{ tipo: TipoObjeto; x: number; y: number; escala?: number; color?: string; hora?: number; pantalla?: React.ReactNode }> = ({ tipo, x, y, escala = 1, color, hora = 0, pantalla }) => {
  const T = { stroke: TRAZO, strokeWidth: 5, strokeLinejoin: 'round' as const, strokeLinecap: 'round' as const };
  const rad = (g: number) => (g * Math.PI) / 180;
  const ah = rad((hora % 12) * 30);
  const am = rad((hora % 1) * 360);
  const dibujo: Record<TipoObjeto, React.ReactNode> = {
    celular: <><rect x={-32} y={-120} width={64} height={120} rx={10} fill="#222" {...T} /><rect x={-25} y={-108} width={50} height={92} rx={4} fill={color ?? '#e8f4ff'} />{pantalla}<circle cx={0} cy={-8} r={3} fill="#777" /></>,
    laptop: <><rect x={-80} y={-110} width={160} height={100} rx={8} fill="#444" {...T} /><rect x={-70} y={-100} width={140} height={80} fill={color ?? '#e8f4ff'} />{pantalla}<path d="M-100 -10 H100 L90 0 H-90 Z" fill="#999" {...T} /></>,
    reloj: (
      <>
        <circle cx={0} cy={-46} r={42} fill="white" {...T} strokeWidth={6} />
        {[0, 90, 180, 270].map((g) => <line key={g} x1={Math.sin(rad(g)) * 31} y1={-46 - Math.cos(rad(g)) * 31} x2={Math.sin(rad(g)) * 37} y2={-46 - Math.cos(rad(g)) * 37} {...T} strokeWidth={4} />)}
        <line x1={0} y1={-46} x2={Math.sin(ah) * 20} y2={-46 - Math.cos(ah) * 20} {...T} strokeWidth={6} />
        <line x1={0} y1={-46} x2={Math.sin(am) * 30} y2={-46 - Math.cos(am) * 30} {...T} strokeWidth={4} stroke={ROJO} />
      </>
    ),
    caja: <><path d="M-60 -90 L-40 -110 H80 L60 -90 Z M60 0 L80 -20 V-110 L60 -90 Z" fill={color ?? '#c88b52'} {...T} /><path d="M-60 -90 H60 V0 H-60 Z" fill={color ?? '#d9a066'} {...T} /><line x1={-10} y1={-90} x2={-10} y2={-50} {...T} strokeWidth={4} /></>,
    billete: <><rect x={-70} y={-44} width={140} height={44} rx={4} fill={color ?? '#7bd389'} {...T} /><circle cx={0} cy={-22} r={13} fill="none" {...T} strokeWidth={4} /><text x={-6} y={-14} fontFamily={FONT} fontWeight={900} fontSize={22} fill={TRAZO}>$</text></>,
    mesa: <><line x1={-120} y1={-92} x2={-120} y2={0} {...T} strokeWidth={8} /><line x1={120} y1={-92} x2={120} y2={0} {...T} strokeWidth={8} /><rect x={-140} y={-110} width={280} height={18} rx={4} fill={color ?? '#b07a4a'} {...T} /></>,
    silla: <><path d="M-40 -150 V0 M40 -60 V0 M-40 -150 H-24 V-60" fill="none" {...T} strokeWidth={7} /><rect x={-44} y={-68} width={88} height={12} rx={3} fill={color ?? '#c58b5a'} {...T} /></>,
    mostrador: <><rect x={-200} y={-150} width={400} height={150} fill={color ?? '#f28c38'} {...T} /><line x1={-200} y1={-90} x2={200} y2={-90} {...T} strokeWidth={4} /><rect x={-215} y={-166} width={430} height={20} rx={4} fill="#fff3e0" {...T} /></>,
    puerta: <><rect x={-70} y={-260} width={140} height={260} fill={color ?? '#8d5a3b'} {...T} /><rect x={-50} y={-235} width={100} height={90} fill="#bfe3ff" {...T} strokeWidth={4} /><circle cx={44} cy={-120} r={7} fill="#ffd43b" {...T} strokeWidth={3} /></>,
    calendario: <><rect x={-60} y={-120} width={120} height={120} rx={6} fill="white" {...T} /><rect x={-60} y={-120} width={120} height={32} rx={6} fill={color ?? ROJO} {...T} />{[0, 1, 2].map((r) => [0, 1, 2].map((k) => <rect key={`${r}${k}`} x={-44 + k * 32} y={-78 + r * 26} width={22} height={16} fill="#eee" stroke={TRAZO} strokeWidth={2} />))}</>,
    taza: <><path d="M28 -48 q22 0 18 20 q-4 14 -22 12" fill="none" {...T} /><path d="M-28 -60 H28 L22 0 H-22 Z" fill={color ?? 'white'} {...T} /></>,
  };
  return <g transform={`translate(${x} ${y}) scale(${escala})`}>{dibujo[tipo]}</g>;
};

// ── Guiar la mirada ────────────────────────────────────────────────────────────────────────────────
/** La flecha a mano: se dibuja en 10 cuadros desde (x1, y1) y su punta cae justo en (x2, y2). */
export const Flecha: React.FC<{ x1: number; y1: number; x2: number; y2: number; desde: number; color?: string }> = ({ x1, y1, x2, y2, desde, color = ROJO }) => {
  const f = useCurrentFrame();
  const p = interpolate(f, [desde, desde + 10], [0, 1], { ...clamp, easing: Easing.out(Easing.quad) });
  if (p <= 0) return null;
  const mx = (x1 + x2) / 2 - (y2 - y1) * 0.25;
  const my = (y1 + y2) / 2 + (x2 - x1) * 0.25;
  const a = Math.atan2(y2 - my, x2 - mx);
  const punta = (s: number) => `${x2 - 30 * Math.cos(a + s)} ${y2 - 30 * Math.sin(a + s)}`;
  const q = interpolate(f, [desde + 9, desde + 13], [0, 1], clamp);
  return (
    <g>
      <path d={`M${x1} ${y1} Q${mx} ${my} ${x2} ${y2}`} pathLength={1} strokeDasharray={1} strokeDashoffset={1 - p} fill="none" stroke={color} strokeWidth={7} strokeLinecap="round" />
      {q > 0 && <path d={`M${punta(0.5)} L${x2} ${y2} L${punta(-0.5)}`} fill="none" stroke={color} strokeWidth={7} strokeLinecap="round" strokeLinejoin="round" opacity={q} />}
    </g>
  );
};

/** Título a mano (va fuera del svg): `clave` es la parte del texto que va en rojo con subrayado de plumón amarillo. */
export const Titulo: React.FC<{ texto: string; clave?: string; desde: number; y?: number; tam?: number }> = ({ texto, clave, desde, y = 130, tam = 58 }) => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  const s = spring({ frame: f - desde, fps, config: { damping: 14 } });
  if (f < desde) return null;
  const k = clave ? texto.indexOf(clave) : -1;
  const subraya = interpolate(f, [desde + 8, desde + 16], [0, 100], clamp);
  return (
    <div style={{ position: 'absolute', left: 40, right: 40, top: y, textAlign: 'center', fontFamily: LETRA_MANO, fontWeight: 700, fontSize: tam, lineHeight: 1.15, color: TRAZO, opacity: s, transform: `translateY(${(1 - s) * 20}px)` }}>
      {k < 0 ? texto : (
        <>
          {texto.slice(0, k)}
          <span style={{ color: ROJO, backgroundImage: 'linear-gradient(transparent 62%, rgba(255,212,59,.85) 62%, rgba(255,212,59,.85) 92%, transparent 92%)', backgroundSize: `${subraya}% 100%`, backgroundRepeat: 'no-repeat' }}>{clave}</span>
          {texto.slice(k + (clave?.length ?? 0))}
        </>
      )}
    </div>
  );
};

/** La hora que avanza de `de` a `a` entre `desde` y `hasta` («19:00» → «19:45»): el tiempo que pasa (va fuera del svg). */
export const Hora: React.FC<{ de: string; a: string; desde: number; hasta: number; x: number; y: number; color?: string }> = ({ de, a, desde, hasta, x, y, color = TRAZO }) => {
  const f = useCurrentFrame();
  const min = (h: string) => { const [hh, mm] = h.split(':').map(Number); return hh * 60 + mm; };
  const m = Math.round(interpolate(f, [desde, hasta], [min(de), min(a)], clamp));
  const tiembla = f > desde && f < hasta ? Math.sin(f * 2) * 1.5 : 0;
  return (
    <div style={{ position: 'absolute', left: x, top: y, fontFamily: FONT, fontWeight: 900, fontSize: 40, color: 'white', background: color, borderRadius: 14, padding: '8px 20px', border: `4px solid ${TRAZO}`, transform: `rotate(${tiembla}deg)`, fontVariantNumeric: 'tabular-nums' }}>
      {String(Math.floor(m / 60) % 24).padStart(2, '0')}:{String(m % 60).padStart(2, '0')}
    </div>
  );
};

export const Burbuja: React.FC<{ x: number; y: number; texto: string; desde: number; hasta?: number; fondo?: string }> = ({ x, y, texto, desde, hasta, fondo = 'white' }) => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  const s = spring({ frame: f - desde, fps, config: { damping: 11 } });
  const sale = hasta === undefined ? 1 : interpolate(f, [hasta, hasta + 5], [1, 0], clamp);
  return (
    <div style={{ position: 'absolute', left: x, top: y, fontFamily: FONT, fontWeight: 900, fontSize: 30, padding: '12px 18px', borderRadius: 16, border: `4px solid ${TRAZO}`, background: fondo, transform: `scale(${s * sale})`, transformOrigin: 'bottom left', whiteSpace: 'nowrap' }}>
      {texto}
    </div>
  );
};
