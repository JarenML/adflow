/**
 * Estilo Plano (§32 del playbook): un plano técnico azul. Líneas blancas que se trazan solas sobre una
 * cuadrícula, cotas con flechas, notas numeradas con su línea guía y el rótulo del plano en la esquina.
 *   <Lamina w? h?>…</Lamina>               el papel azul con cuadrícula fina y gruesa; los hijos son SVG
 *   <Trazo d desde dur? grosor? punteado? /> cualquier ruta que se dibuja sola (contornos, flechas, flujos)
 *   <Caja x y w h desde r? etiqueta? />     un rectángulo que se traza (un equipo, un celular, una pantalla);
 *                                            etiqueta: el nombre en mayúsculas dentro
 *   <Cota x1 y1 x2 y2 texto desde lado? />  la línea de medida con sus topes y el valor al medio
 *                                            («24 h», «3 pasos», «S/ 0»); lado: hacia dónde se separa
 *   <Nota n texto x y a desde />            la nota numerada: círculo con el número sobre la pieza (a = [x, y]),
 *                                            línea guía hasta el texto a mano, que empieza en (x, y)
 *   <Flujo puntos desde dur? />             la flecha de recorrido por varios puntos, con una luz que corre
 *   <Rotulo titulo sub? hoja? desde />      el cuadro de datos del plano (abajo a la derecha); sub = el nombre de la marca
 *   <Lapiz x y desde />                     el eje de centro (cruz punteada) donde nace el dibujo
 *   AZUL · LINEA · TENUE_P                  los colores; trazos blancos, nada de relleno salvo el azul
 */
import React from 'react';
import { Easing, interpolate, useCurrentFrame } from 'remotion';
import { loadFont as cargaMano } from '@remotion/google-fonts/ArchitectsDaughter';
import { loadFont as cargaMono } from '@remotion/google-fonts/IBMPlexMono';

export const MANO_PLANO = cargaMano('normal', { weights: ['400'], subsets: ['latin', 'latin-ext'] }).fontFamily;
export const MONO_PLANO = cargaMono('normal', { weights: ['400', '600'], subsets: ['latin', 'latin-ext'] }).fontFamily;
export const AZUL = '#1b4fa3';
export const LINEA = '#eef5ff';
export const TENUE_P = 'rgba(220,235,255,0.55)';
const clamp = { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' } as const;
const avance = (f: number, desde: number, dur: number) => interpolate(f, [desde, desde + dur], [0, 1], { ...clamp, easing: Easing.inOut(Easing.quad) });

export const Lamina: React.FC<{ w?: number; h?: number; children: React.ReactNode }> = ({ w = 720, h = 1280, children }) => (
  <svg viewBox={`0 0 ${w} ${h}`} width="100%" height="100%" style={{ position: 'absolute', inset: 0 }}>
    <defs>
      <pattern id="pl-fina" width={20} height={20} patternUnits="userSpaceOnUse"><path d="M20 0H0V20" fill="none" stroke="rgba(200,225,255,0.13)" strokeWidth={1} /></pattern>
      <pattern id="pl-gruesa" width={100} height={100} patternUnits="userSpaceOnUse"><path d="M100 0H0V100" fill="none" stroke="rgba(200,225,255,0.26)" strokeWidth={1.4} /></pattern>
      <radialGradient id="pl-luz" cx="50%" cy="40%" r="75%"><stop offset="0" stopColor="#2560bf" /><stop offset="1" stopColor="#123a7c" /></radialGradient>
      <filter id="pl-brillo"><feGaussianBlur stdDeviation={1.6} result="b" /><feMerge><feMergeNode in="b" /><feMergeNode in="SourceGraphic" /></feMerge></filter>
    </defs>
    <rect width={w} height={h} fill="url(#pl-luz)" />
    <rect width={w} height={h} fill="url(#pl-fina)" />
    <rect width={w} height={h} fill="url(#pl-gruesa)" />
    <rect x={18} y={18} width={w - 36} height={h - 36} fill="none" stroke={TENUE_P} strokeWidth={2} />
    <g filter="url(#pl-brillo)" stroke={LINEA} fill="none" strokeLinecap="round" strokeLinejoin="round">{children}</g>
  </svg>
);

export const Trazo: React.FC<{ d: string; desde: number; dur?: number; grosor?: number; punteado?: boolean }> = ({ d, desde, dur = 18, grosor = 2.6, punteado }) => {
  const f = useCurrentFrame();
  if (f < desde) return null;
  const p = avance(f, desde, dur);
  return punteado
    ? <path d={d} strokeWidth={grosor * 0.6} strokeDasharray="10 7" opacity={p} />
    : <path d={d} strokeWidth={grosor} pathLength={1} strokeDasharray={1} strokeDashoffset={1 - p} />;
};

const Texto: React.FC<{ x: number; y: number; t: string; tam?: number; ancla?: 'start' | 'middle' | 'end'; o?: number; mono?: boolean }> = ({ x, y, t, tam = 24, ancla = 'middle', o = 1, mono }) => (
  <text x={x} y={y} textAnchor={ancla} fontFamily={mono ? MONO_PLANO : MANO_PLANO} fontSize={tam} fill={LINEA} stroke="none" opacity={o}>{t}</text>
);

export const Caja: React.FC<{ x: number; y: number; w: number; h: number; desde: number; r?: number; etiqueta?: string }> = ({ x, y, w, h, desde, r = 8, etiqueta }) => {
  const f = useCurrentFrame();
  return (
    <g>
      <Trazo d={`M${x + r} ${y} H${x + w - r} Q${x + w} ${y} ${x + w} ${y + r} V${y + h - r} Q${x + w} ${y + h} ${x + w - r} ${y + h} H${x + r} Q${x} ${y + h} ${x} ${y + h - r} V${y + r} Q${x} ${y} ${x + r} ${y} Z`} desde={desde} />
      {etiqueta && <Texto x={x + w / 2} y={y + h / 2 + 8} t={etiqueta.toUpperCase()} tam={22} o={avance(f, desde + 12, 8)} mono />}
    </g>
  );
};

export const Cota: React.FC<{ x1: number; y1: number; x2: number; y2: number; texto: string; desde: number; lado?: number }> = ({ x1, y1, x2, y2, texto, desde, lado = 30 }) => {
  const f = useCurrentFrame();
  if (f < desde) return null;
  const dx = x2 - x1, dy = y2 - y1, l = Math.hypot(dx, dy) || 1;
  const nx = (-dy / l) * lado, ny = (dx / l) * lado;
  const a = [x1 + nx, y1 + ny], b = [x2 + nx, y2 + ny];
  const p = avance(f, desde, 14);
  const ux = dx / l, uy = dy / l, k = 10;
  const tope = (q: number[], s: number) => `M${q[0] + s * ux * k - uy * 5} ${q[1] + s * uy * k + ux * 5} L${q[0]} ${q[1]} L${q[0] + s * ux * k + uy * 5} ${q[1] + s * uy * k - ux * 5}`;
  const ang = (Math.atan2(dy, dx) * 180) / Math.PI;
  const mx = (a[0] + b[0]) / 2 + (nx / Math.abs(lado)) * 18, my = (a[1] + b[1]) / 2 + (ny / Math.abs(lado)) * 18;
  return (
    <g strokeWidth={1.4}>
      <path d={`M${x1 + nx * 0.2} ${y1 + ny * 0.2} L${x1 + nx * 1.25} ${y1 + ny * 1.25} M${x2 + nx * 0.2} ${y2 + ny * 0.2} L${x2 + nx * 1.25} ${y2 + ny * 1.25}`} opacity={p} />
      <path d={`M${a[0]} ${a[1]} L${b[0]} ${b[1]}`} pathLength={1} strokeDasharray={1} strokeDashoffset={1 - p} />
      <path d={tope(a, 1) + tope(b, -1)} opacity={p} />
      <g transform={`rotate(${Math.abs(ang) > 90 ? ang + 180 : ang} ${mx} ${my})`}>
        <Texto x={mx} y={my + 8} t={texto} tam={26} o={avance(f, desde + 10, 6)} />
      </g>
    </g>
  );
};

export const Nota: React.FC<{ n: number; texto: string; x: number; y: number; a: [number, number]; desde: number; tam?: number }> = ({ n, texto, x, y, a, desde, tam = 26 }) => {
  const f = useCurrentFrame();
  if (f < desde) return null;
  const p = avance(f, desde, 12);
  const codo: [number, number] = [x - 14, y - 8];
  const fin = x + texto.length * tam * 0.46;
  return (
    <g>
      <circle cx={a[0]} cy={a[1]} r={15 * Math.min(1, p * 2)} strokeWidth={2} />
      <Texto x={a[0]} y={a[1] + 6} t={String(n)} tam={17} o={p} mono />
      <path d={`M${a[0] + (codo[0] - a[0]) * 0.1} ${a[1] + (codo[1] - a[1]) * 0.1} L${codo[0]} ${codo[1]} L${fin} ${codo[1]}`} strokeWidth={1.4} pathLength={1} strokeDasharray={1} strokeDashoffset={1 - p} />
      <Texto x={x} y={y - 16} t={`${n}. ${texto}`} tam={tam} ancla="start" o={avance(f, desde + 8, 8)} />
    </g>
  );
};

export const Flujo: React.FC<{ puntos: [number, number][]; desde: number; dur?: number }> = ({ puntos, desde, dur = 24 }) => {
  const f = useCurrentFrame();
  if (f < desde) return null;
  const d = 'M' + puntos.map((q) => q.join(' ')).join(' L');
  const p = avance(f, desde, dur);
  const [ax, ay] = puntos[puntos.length - 2], [bx, by] = puntos[puntos.length - 1];
  const ang = Math.atan2(by - ay, bx - ax);
  const punta = `M${bx - 16 * Math.cos(ang - 0.45)} ${by - 16 * Math.sin(ang - 0.45)} L${bx} ${by} L${bx - 16 * Math.cos(ang + 0.45)} ${by - 16 * Math.sin(ang + 0.45)}`;
  const corre = ((f - desde - dur) % 30) / 30;
  return (
    <g>
      <path d={d} strokeWidth={2.2} strokeDasharray="12 8" pathLength={1000} style={{ strokeDashoffset: -(f - desde) * 3 }} opacity={p} />
      <path d={d} strokeWidth={2.2} pathLength={1} strokeDasharray={1} strokeDashoffset={1 - p} opacity={0.35} />
      {p >= 1 && <path d={d} strokeWidth={6} pathLength={1} strokeDasharray="0.06 1" strokeDashoffset={-corre} stroke="#9fe8ff" />}
      <path d={punta} strokeWidth={2.4} opacity={p >= 1 ? 1 : 0} />
    </g>
  );
};

export const Rotulo: React.FC<{ titulo: string; sub?: string; hoja?: string; desde: number; w?: number; h?: number }> = ({ titulo, sub = '', hoja = '1/1', desde, w = 720, h = 1280 }) => {
  const f = useCurrentFrame();
  if (f < desde) return null;
  const o = avance(f, desde, 10);
  const x = w - 18 - 330, y = h - 18 - 110;
  return (
    <g opacity={o} strokeWidth={1.6}>
      <rect x={x} y={y} width={330} height={110} fill="rgba(18,58,124,0.85)" />
      <path d={`M${x} ${y + 46} H${x + 330} M${x + 220} ${y + 46} V${y + 110} M${x} ${y + 78} H${x + 220}`} />
      <Texto x={x + 14} y={y + 33} t={titulo.toUpperCase()} tam={24} ancla="start" mono />
      <Texto x={x + 14} y={y + 69} t={sub} tam={15} ancla="start" mono o={0.8} />
      <Texto x={x + 14} y={y + 101} t="ESC. 1:1 · REV. A" tam={15} ancla="start" mono o={0.8} />
      <Texto x={x + 275} y={y + 75} t="HOJA" tam={14} mono o={0.8} />
      <Texto x={x + 275} y={y + 100} t={hoja} tam={20} mono />
    </g>
  );
};

export const Lapiz: React.FC<{ x: number; y: number; desde: number; largo?: number }> = ({ x, y, desde, largo = 120 }) => (
  <g strokeWidth={1.2} opacity={0.7}>
    <Trazo d={`M${x - largo} ${y} H${x + largo}`} desde={desde} dur={10} punteado />
    <Trazo d={`M${x} ${y - largo} V${y + largo}`} desde={desde} dur={10} punteado />
  </g>
);
