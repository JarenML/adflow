/**
 * Estilo Pizarra (§26 del playbook): la clase en la pizarra verde, todo dibujado y escrito con tiza.
 *   <FondoPizarra marco?> … </FondoPizarra>       la pizarra con polvo de tiza; adentro va un <svg> de 720×1280:
 *                                                  todas las piezas de abajo son elementos de ese svg
 *   <TituloClase texto desde? sub? />             el título de la clase arriba («Citas 101»), subrayado
 *   <Tiza x y texto desde tam? color? dur? />      texto a mano que se escribe solo, de izquierda a derecha
 *   <Trazo d desde dur? color? grosor? />          cualquier dibujo (un path) que se traza solo: la figura, la casa, el celular
 *   <Flecha x1 y1 x2 y2 desde color? />            la flecha que se dibuja y apunta
 *   <Circulo x y rx ry? desde color? />            el círculo que encierra una palabra o un número
 *   <Monigote x y desde escala? />                 la persona dibujada a tiza (x, y = la cabeza)
 *   <Borrado desde dur? />                         el borrador pasa y limpia la pizarra (el corte entre escenas)
 *   anchoTiza(texto, tam)                          el ancho aproximado de un texto, para centrarlo o encerrarlo
 *   TIZA.blanco | amarillo | rosa | celeste        los colores de tiza: blanco para todo, un color para lo importante
 * Todo aparece trazado en la palabra de la voz que lo nombra; nada aparece de golpe.
 */
import React from 'react';
import { AbsoluteFill, interpolate, useCurrentFrame } from 'remotion';
import { loadFont } from '@remotion/google-fonts/Kalam';

const clamp = { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' } as const;
export const MANO = loadFont('normal', { weights: ['400', '700'], subsets: ['latin', 'latin-ext'] }).fontFamily;
export const TIZA = { blanco: '#f4f1e8', amarillo: '#f7e07a', rosa: '#f4a3b8', celeste: '#9fd6f2' } as const;
/** Ancho aproximado de un texto en la letra a mano (Kalam: ~0,45 del tamaño por letra). */
export const anchoTiza = (texto: string, tam: number) => texto.length * tam * 0.45;
const avance = (f: number, desde: number, dur: number) => interpolate(f, [desde, desde + dur], [0, 1], clamp);

export const FondoPizarra: React.FC<{ marco?: boolean; children?: React.ReactNode }> = ({ marco = true, children }) => (
  <AbsoluteFill style={{ background: 'radial-gradient(ellipse at 40% 35%, #3a6b5a 0%, #2b5547 55%, #1f4036 100%)' }}>
    {[[160, 300, 260], [520, 760, 300], [260, 1080, 220]].map(([x, y, r], k) => (
      <div key={k} style={{ position: 'absolute', left: x - r, top: y - r, width: r * 2, height: r * 0.8, borderRadius: '50%', background: 'rgba(255,255,255,0.05)', filter: 'blur(30px)', transform: `rotate(${k * 17 - 12}deg)` }} />
    ))}
    <svg width={720} height={1280} style={{ position: 'absolute' }}>
      <defs>
        <filter id="tiza" filterUnits="userSpaceOnUse" x={0} y={0} width={720} height={1280}>
          <feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves={2} seed={3} result="ruido" />
          <feDisplacementMap in="SourceGraphic" in2="ruido" scale={2.5} result="movido" />
          <feComponentTransfer in="ruido" result="grano"><feFuncA type="discrete" tableValues="0 1 1 1 0.6 1" /></feComponentTransfer>
          <feComposite in="movido" in2="grano" operator="in" />
        </filter>
      </defs>
      {children}
    </svg>
    {marco && <AbsoluteFill style={{ border: '18px solid #8a5a33', boxShadow: 'inset 0 0 0 4px #5e3c20, inset 0 0 60px rgba(0,0,0,0.5)' }} />}
  </AbsoluteFill>
);

export const Tiza: React.FC<{ x: number; y: number; texto: string; desde: number; tam?: number; color?: string; dur?: number; negrita?: boolean }> = ({ x, y, texto, desde, tam = 44, color = TIZA.blanco, dur, negrita }) => {
  const f = useCurrentFrame();
  const ancho = anchoTiza(texto, tam) * 1.15;
  const p = avance(f, desde, dur ?? Math.max(8, texto.length * 1.2));
  const id = `t-${x}-${y}-${desde}`;
  if (p <= 0) return null;
  return (
    <g filter="url(#tiza)">
      <clipPath id={id}><rect x={x - 10} y={y - tam * 1.2} width={(ancho + 20) * p} height={tam * 1.7} /></clipPath>
      <text x={x} y={y} clipPath={`url(#${id})`} fill={color} fontFamily={MANO} fontWeight={negrita ? 700 : 400} fontSize={tam}>{texto}</text>
    </g>
  );
};

export const Trazo: React.FC<{ d: string; desde: number; dur?: number; color?: string; grosor?: number; relleno?: string }> = ({ d, desde, dur = 15, color = TIZA.blanco, grosor = 5, relleno }) => {
  const p = avance(useCurrentFrame(), desde, dur);
  if (p <= 0) return null;
  return (
    <g filter="url(#tiza)">
      {relleno && <path d={d} fill={relleno} opacity={0.35 * p} />}
      <path d={d} pathLength={1} strokeDasharray={1} strokeDashoffset={1 - p} fill="none" stroke={color} strokeWidth={grosor} strokeLinecap="round" strokeLinejoin="round" />
    </g>
  );
};

export const TituloClase: React.FC<{ texto: string; desde?: number; sub?: string }> = ({ texto, desde = 0, sub }) => {
  const fin = desde + Math.max(8, texto.length * 1.2);
  const ancho = anchoTiza(texto, 64);
  return (
    <>
      <Tiza x={360 - ancho / 2} y={150} texto={texto} desde={desde} tam={64} negrita />
      <Trazo d={`M${360 - ancho / 2 - 10} 178 Q360 ${170} ${360 + ancho / 2 + 10} 182`} desde={fin} dur={8} color={TIZA.amarillo} />
      {sub && <Tiza x={360 - anchoTiza(sub, 30) / 2} y={230} texto={sub} desde={fin + 6} tam={30} color={TIZA.celeste} />}
    </>
  );
};

export const Flecha: React.FC<{ x1: number; y1: number; x2: number; y2: number; desde: number; color?: string }> = ({ x1, y1, x2, y2, desde, color = TIZA.amarillo }) => {
  const a = Math.atan2(y2 - y1, x2 - x1);
  const punta = (s: number) => `${x2 - 28 * Math.cos(a + s)} ${y2 - 28 * Math.sin(a + s)}`;
  const mx = (x1 + x2) / 2 - (y2 - y1) * 0.12;
  const my = (y1 + y2) / 2 + (x2 - x1) * 0.12;
  return (
    <>
      <Trazo d={`M${x1} ${y1} Q${mx} ${my} ${x2} ${y2}`} desde={desde} dur={10} color={color} />
      <Trazo d={`M${punta(0.5)} L${x2} ${y2} L${punta(-0.5)}`} desde={desde + 10} dur={5} color={color} />
    </>
  );
};

export const Circulo: React.FC<{ x: number; y: number; rx: number; ry?: number; desde: number; color?: string }> = ({ x, y, rx, ry = rx * 0.6, desde, color = TIZA.rosa }) => (
  <Trazo d={`M${x + rx} ${y} A${rx} ${ry} 0 0 1 ${x - rx} ${y} A${rx} ${ry} 0 0 1 ${x + rx * 0.95} ${y - ry * 0.31} L${x + rx * 1.1} ${y - ry * 0.5}`} desde={desde} dur={14} color={color} />
);

export const Monigote: React.FC<{ x: number; y: number; desde: number; escala?: number; color?: string }> = ({ x, y, desde, escala = 1, color = TIZA.blanco }) => {
  const s = (v: number) => v * escala;
  return (
    <>
      <Trazo d={`M${x + s(30)} ${y} A${s(30)} ${s(30)} 0 1 1 ${x + s(29.9)} ${y - s(2)}`} desde={desde} dur={8} color={color} />
      <Trazo d={`M${x} ${y + s(30)} L${x} ${y + s(140)}`} desde={desde + 6} dur={6} color={color} />
      <Trazo d={`M${x - s(50)} ${y + s(90)} L${x} ${y + s(60)} L${x + s(50)} ${y + s(90)}`} desde={desde + 10} dur={6} color={color} />
      <Trazo d={`M${x - s(40)} ${y + s(220)} L${x} ${y + s(140)} L${x + s(40)} ${y + s(220)}`} desde={desde + 14} dur={6} color={color} />
    </>
  );
};

/** El borrador barre la pizarra en zigzag y deja el verde con un velo de polvo: el corte entre escenas. */
export const Borrado: React.FC<{ desde: number; dur?: number }> = ({ desde, dur = 14 }) => {
  const p = avance(useCurrentFrame(), desde, dur);
  if (p <= 0) return null;
  const y = interpolate(p, [0, 1], [-200, 1400]);
  const x = 360 + Math.sin(p * Math.PI * 6) * 260;
  return (
    <>
      <rect x={0} y={0} width={720} height={Math.max(0, y)} fill="#2b5547" opacity={0.97} />
      <rect x={0} y={y - 120} width={720} height={120} fill="rgba(244,241,232,0.08)" />
      <g transform={`translate(${x} ${y}) rotate(-8)`}>
        <rect x={-110} y={-40} width={220} height={60} rx={8} fill="#c98b4a" />
        <rect x={-110} y={10} width={220} height={24} rx={4} fill="#3b3b3b" />
      </g>
    </>
  );
};
