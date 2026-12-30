/**
 * Estilo Caricatura 2D (§29 del playbook): un sketch de comedia en dibujo animado plano (caras blancas, ojos
 * grandes, ropa de color, fondos detallados). Las imágenes y los clips de IA ponen a los personajes; esto
 * pone el diálogo, las marcas y el golpe del remate.
 *   <Plano src desde? acercar? x? y? video? />   la imagen (o el clip, con video) a pantalla completa, con un
 *                                                 empuje lento y un leve vaivén de cámara de mano
 *   <Dice texto x y cola desde color? grito? />  el globo de lo que dice un personaje: blanco con borde negro,
 *                                                 la cola hacia su boca (cola = x de la boca), las palabras
 *                                                 entran de a una; grito: borde de picos, rojo y temblando
 *   <Marca tipo x y desde />                     sudor | exclama | pregunta | vapor: la marca de dibujo animado
 *                                                 junto a la cabeza
 *   <Reaccion src desde />                       el remate: corte con destello blanco, zoom de golpe y temblor
 *                                                 fuerte que se calma; la imagen es el primer plano de la cara
 * Todo con borde negro grueso y colores planos, como el dibujo.
 */
import React from 'react';
import { AbsoluteFill, Easing, Img, interpolate, OffthreadVideo, spring, staticFile, useCurrentFrame, useVideoConfig } from 'remotion';
import { FONT } from '../common';

const clamp = { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' } as const;
const TINTA = '#141414';

export const Plano: React.FC<{ src: string; desde?: number; acercar?: number; x?: number; y?: number; video?: boolean }> = ({ src, desde = 0, acercar = 0.08, x = 50, y = 50, video }) => {
  const f = useCurrentFrame() - desde;
  const { durationInFrames } = useVideoConfig();
  const s = 1.02 + acercar * interpolate(f, [0, durationInFrames], [0, 1], clamp);
  const mano = `translate(${Math.sin(f / 23) * 4}px, ${Math.sin(f / 17) * 3}px) rotate(${Math.sin(f / 29) * 0.3}deg)`;
  const style: React.CSSProperties = { width: '100%', height: '100%', objectFit: 'cover', objectPosition: `${x}% ${y}%`, transform: `${mano} scale(${s})`, transformOrigin: `${x}% ${y}%` };
  return <AbsoluteFill>{video ? <OffthreadVideo src={staticFile(src)} muted style={style} /> : <Img src={staticFile(src)} style={style} />}</AbsoluteFill>;
};

export const Dice: React.FC<{ texto: string; x: number; y: number; cola: number; desde: number; color?: string; grito?: boolean }> = ({ texto, x, y, cola, desde, color = TINTA, grito }) => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  if (f < desde) return null;
  const s = spring({ frame: f - desde, fps, config: { damping: 11, stiffness: 180 } });
  const palabras = texto.split(' ');
  const dichas = Math.floor((f - desde) / 3) + 1;
  const tiembla = grito ? `translate(${Math.sin(f * 2.1) * 3}px, ${Math.cos(f * 2.7) * 3}px)` : '';
  const dx = Math.max(-90, Math.min(90, cola - x));
  return (
    <div style={{ position: 'absolute', left: x, top: y, transform: `translateX(-50%) ${tiembla} scale(${s})`, transformOrigin: `${50 + (dx / 3)}% 120%`, zIndex: 20 }}>
      <div style={{ position: 'relative', width: 'max-content', maxWidth: grito ? 560 : 320, padding: grito ? '26px 34px' : '14px 24px', background: 'white', border: `5px solid ${TINTA}`, borderRadius: grito ? 10 : 34, clipPath: grito ? 'polygon(0 12%, 8% 0, 22% 10%, 38% 0, 52% 9%, 68% 0, 82% 10%, 100% 4%, 94% 30%, 100% 52%, 93% 72%, 100% 96%, 78% 90%, 62% 100%, 46% 91%, 30% 100%, 16% 90%, 0 98%, 6% 70%, 0 48%, 6% 28%)' : undefined, fontFamily: FONT, fontWeight: 900, fontSize: grito ? 46 : 36, lineHeight: 1.1, color: grito ? '#e02424' : color, textAlign: 'center' }}>
        {palabras.map((p, i) => <span key={i} style={{ opacity: i < dichas ? 1 : 0 }}>{p}{i < palabras.length - 1 ? ' ' : ''}</span>)}
      </div>
      {!grito && (
        <svg width={60} height={44} style={{ position: 'absolute', left: `calc(50% + ${dx}px - 30px)`, top: '100%', marginTop: -6, overflow: 'visible' }}>
          <path d={`M14 0 L${30 + Math.sign(dx) * 22} 40 L44 0`} fill="white" stroke={TINTA} strokeWidth={5} strokeLinejoin="round" />
          <rect x={8} y={-1} width={44} height={8} fill="white" />
        </svg>
      )}
    </div>
  );
};

export const Marca: React.FC<{ tipo: 'sudor' | 'exclama' | 'pregunta' | 'vapor'; x: number; y: number; desde: number }> = ({ tipo, x, y, desde }) => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  if (f < desde) return null;
  const t = f - desde;
  const s = spring({ frame: t, fps, config: { damping: 9 } });
  const trazo = { stroke: TINTA, strokeWidth: 5, strokeLinejoin: 'round' as const, strokeLinecap: 'round' as const };
  let dibujo: React.ReactNode;
  if (tipo === 'sudor') {
    const cae = (t % 30) * 1.6;
    dibujo = <path d="M0 -24 C10 -6 16 4 16 12 A16 16 0 0 1 -16 12 C-16 4 -10 -6 0 -24 Z" fill="#8fd3ff" {...trazo} transform={`translate(0 ${cae})`} opacity={1 - (t % 30) / 40} />;
  } else if (tipo === 'vapor') {
    dibujo = [0, 1, 2].map((i) => {
      const k = ((t + i * 9) % 27) / 27;
      return <g key={i} transform={`translate(${(i - 1) * 38 + Math.sin(k * 6) * 6} ${-k * 70}) scale(${0.5 + k})`} opacity={1 - k}>
        <path d="M-22 6 A12 12 0 0 1 -12 -12 A14 14 0 0 1 12 -14 A12 12 0 0 1 24 4 A10 10 0 0 1 10 16 L-12 16 A10 10 0 0 1 -22 6 Z" fill="white" {...trazo} />
      </g>;
    });
  } else {
    const ch = tipo === 'exclama' ? '!' : '?';
    dibujo = <text x={0} y={22} textAnchor="middle" fontFamily={FONT} fontWeight={900} fontSize={72} fill={tipo === 'exclama' ? '#ff3b30' : '#ffcc00'} stroke={TINTA} strokeWidth={5} paintOrder="stroke" transform={`rotate(${Math.sin(t / 4) * 8})`}>{ch}</text>;
  }
  return (
    <svg width={200} height={200} viewBox="-100 -100 200 200" style={{ position: 'absolute', left: x - 100, top: y - 100, overflow: 'visible', transform: `scale(${s})`, zIndex: 15 }}>{dibujo}</svg>
  );
};

export const Reaccion: React.FC<{ src: string; desde: number; x?: number; y?: number }> = ({ src, desde, x = 50, y = 40 }) => {
  const f = useCurrentFrame() - desde;
  if (f < 0) return null;
  const golpe = interpolate(f, [0, 6], [1.35, 1.04], { ...clamp, easing: Easing.out(Easing.back(2)) });
  const fuerza = 18 * Math.exp(-f / 10);
  const destello = interpolate(f, [0, 5], [1, 0], clamp);
  return (
    <AbsoluteFill style={{ overflow: 'hidden' }}>
      <Img src={staticFile(src)} style={{ width: '100%', height: '100%', objectFit: 'cover', objectPosition: `${x}% ${y}%`, transform: `translate(${Math.sin(f * 2.3) * fuerza}px, ${Math.cos(f * 3.1) * fuerza}px) scale(${golpe + 0.03 * Math.sin(f / 6)})` }} />
      <AbsoluteFill style={{ background: 'white', opacity: destello }} />
    </AbsoluteFill>
  );
};
