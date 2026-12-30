/**
 * Estilo Cómic (§27 del playbook): la historia en viñetas de cómic pop, con globos, cartelas y onomatopeyas.
 *   <Papel />                                         la hoja del cómic: crema con puntos de trama
 *   <Vineta src x? y? w? h? desde? giro? acercar? />   una viñeta: la imagen con borde negro grueso, entra de golpe;
 *                                                       sin x, y, w, h ocupa la página entera (un panel grande)
 *   <Globo texto x y desde cola? tipo? ancho? />       el globo: dialogo (cola hacia `cola`), pensamiento (burbujitas)
 *                                                       o grito (borde en picos); crece desde la cola
 *   <Cartela texto desde x? y? />                      la caja amarilla del narrador («MIENTRAS TANTO…»)
 *   <Onomatopeya texto x y desde color? giro? tam? />  «¡PUM!», «¡DING!», «¡ZAS!» en una estrella que estalla
 *   <Trama color? />                                    puntos de trama encima de una zona (sombra o brillo de cómic)
 *   COMIC.rojo | amarillo | cian | azul | negro        la paleta: la misma de las imágenes
 * Las imágenes no traen texto ni globos: todo lo que se lee lo pone el montaje, en la palabra que lo nombra.
 */
import React from 'react';
import { AbsoluteFill, Img, interpolate, spring, staticFile, useCurrentFrame, useVideoConfig } from 'remotion';
import { loadFont as bangers } from '@remotion/google-fonts/Bangers';
import { loadFont as comicNeue } from '@remotion/google-fonts/ComicNeue';

const clamp = { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' } as const;
export const TITULAR = bangers('normal', { weights: ['400'], subsets: ['latin', 'latin-ext'] }).fontFamily;
export const DIALOGO = comicNeue('normal', { weights: ['700'], subsets: ['latin'] }).fontFamily;
export const COMIC = { rojo: '#e8202a', amarillo: '#ffd60a', cian: '#19b5e8', azul: '#1d3a8a', negro: '#111', crema: '#fff6dc' } as const;
const tinta = `6px solid ${COMIC.negro}`;
const golpe = (f: number, fps: number, desde: number) => spring({ frame: f - desde, fps, config: { damping: 9, stiffness: 180 } });

export const Papel: React.FC = () => (
  <AbsoluteFill style={{ background: COMIC.crema, backgroundImage: `radial-gradient(${COMIC.negro}22 1.6px, transparent 1.8px)`, backgroundSize: '12px 12px' }} />
);

export const Trama: React.FC<{ color?: string; style?: React.CSSProperties }> = ({ color = COMIC.negro, style }) => (
  <AbsoluteFill style={{ backgroundImage: `radial-gradient(${color} 2.2px, transparent 2.6px)`, backgroundSize: '10px 10px', opacity: 0.35, mixBlendMode: 'multiply', pointerEvents: 'none', ...style }} />
);

export const Vineta: React.FC<{ src: string; x?: number; y?: number; w?: number; h?: number; desde?: number; giro?: number; acercar?: number; posicion?: string }> = ({ src, x = 22, y = 22, w = 676, h = 1236, desde = 0, giro = 0, acercar = 1.08, posicion = 'center' }) => {
  const f = useCurrentFrame();
  const { fps, durationInFrames } = useVideoConfig();
  const s = golpe(f, fps, desde);
  if (f < desde) return null;
  const tiembla = f - desde < 6 ? Math.sin((f - desde) * 3) * (6 - (f - desde)) : 0;
  const zoom = interpolate(f, [desde, durationInFrames], [1, acercar], clamp);
  return (
    <div style={{ position: 'absolute', left: x, top: y, width: w, height: h, border: tinta, background: 'white', overflow: 'hidden', boxShadow: `10px 10px 0 ${COMIC.negro}`, transform: `rotate(${giro}deg) translate(${tiembla}px, ${-tiembla}px) scale(${1.25 - 0.25 * s})`, opacity: Math.min(1, s * 2) }}>
      <Img src={src.startsWith('http') || src.startsWith('data:') ? src : staticFile(src)} style={{ width: '100%', height: '100%', objectFit: 'cover', objectPosition: posicion, transform: `scale(${zoom})` }} />
    </div>
  );
};

type Tipo = 'dialogo' | 'pensamiento' | 'grito';
/** El globo de texto. `cola` es el punto (en px del video) al que apunta: la boca o la cabeza de quien habla. */
export const Globo: React.FC<{ texto: string; x: number; y: number; desde: number; cola?: { x: number; y: number }; tipo?: Tipo; ancho?: number; tam?: number }> = ({ texto, x, y, desde, cola, tipo = 'dialogo', ancho = 380, tam = 34 }) => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  const s = golpe(f, fps, desde);
  if (f < desde) return null;
  const grito = tipo === 'grito';
  const letra = grito ? tam * 1.25 : tam;
  const relleno = grito ? 70 : 34;
  const lineas = Math.max(1, Math.ceil((texto.length * letra * 0.55) / (ancho - relleno * 2)));
  const alto = lineas * letra * 1.12 + relleno * 1.6;
  const cx = x + ancho / 2;
  const cy = y + alto / 2;
  const picos = Array.from({ length: 26 }, (_, k) => { const a = (k / 26) * Math.PI * 2; const r = k % 2 ? 0.4 : 0.5; return `${cx + Math.cos(a) * ancho * r},${cy + Math.sin(a) * alto * r * 1.15}`; }).join(' ');
  return (
    <div style={{ position: 'absolute', left: 0, top: 0, width: 720, height: 1280, transform: `scale(${s})`, transformOrigin: cola ? `${cola.x}px ${cola.y}px` : `${cx}px ${cy}px`, pointerEvents: 'none', zIndex: 30 }}>
      <svg width={720} height={1280} style={{ position: 'absolute' }}>
        {cola && tipo === 'dialogo' && <path d={`M${cx - 30} ${cy} L${cola.x} ${cola.y} L${cx + 30} ${cy} Z`} fill="white" stroke={COMIC.negro} strokeWidth={6} strokeLinejoin="round" />}
        {cola && tipo === 'pensamiento' && [0.4, 0.65, 0.86].map((t, k) => <circle key={k} cx={cx + (cola.x - cx) * t} cy={cy + (cola.y - cy) * t} r={18 - k * 5} fill="white" stroke={COMIC.negro} strokeWidth={5} />)}
        {grito ? <polygon points={picos} fill="white" stroke={COMIC.negro} strokeWidth={6} strokeLinejoin="round" /> : <ellipse cx={cx} cy={cy} rx={ancho / 2} ry={alto / 2} fill="white" stroke={COMIC.negro} strokeWidth={6} />}
        {cola && tipo === 'dialogo' && <path d={`M${cx - 24} ${cy} L${cola.x} ${cola.y} L${cx + 24} ${cy} Z`} fill="white" />}
      </svg>
      <div style={{ position: 'absolute', left: x + relleno, top: y, width: ancho - relleno * 2, height: alto, display: 'flex', alignItems: 'center', justifyContent: 'center', textAlign: 'center', fontFamily: grito ? TITULAR : DIALOGO, fontWeight: 700, fontSize: letra, lineHeight: 1.12, color: COMIC.negro, textTransform: 'uppercase' }}>
        {texto}
      </div>
    </div>
  );
};

export const Cartela: React.FC<{ texto: string; desde: number; x?: number; y?: number; ancho?: number }> = ({ texto, desde, x = 40, y = 40, ancho = 420 }) => {
  const f = useCurrentFrame();
  const abre = interpolate(f, [desde, desde + 6], [0, 1], clamp);
  if (abre <= 0) return null;
  return (
    <div style={{ position: 'absolute', left: x, top: y, width: ancho, background: COMIC.amarillo, border: tinta, boxShadow: `6px 6px 0 ${COMIC.negro}`, padding: '14px 20px', fontFamily: DIALOGO, fontWeight: 700, fontSize: 28, color: COMIC.negro, textTransform: 'uppercase', clipPath: `inset(0 ${100 - abre * 100}% 0 0)`, zIndex: 30 }}>
      {texto}
    </div>
  );
};

export const Onomatopeya: React.FC<{ texto: string; x: number; y: number; desde: number; color?: string; giro?: number; tam?: number }> = ({ texto, x, y, desde, color = COMIC.amarillo, giro = -10, tam = 96 }) => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  const s = golpe(f, fps, desde);
  if (f < desde) return null;
  const r = tam * 1.6;
  const pico = Array.from({ length: 24 }, (_, k) => { const a = (k / 24) * Math.PI * 2; const d = k % 2 ? r * 0.62 : r; return `${r + Math.cos(a) * d},${r + Math.sin(a) * d}`; }).join(' ');
  return (
    <div style={{ position: 'absolute', left: x - r, top: y - r, width: r * 2, height: r * 2, transform: `rotate(${giro + (1 - s) * 30}deg) scale(${s})`, zIndex: 31 }}>
      <svg width={r * 2} height={r * 2} style={{ position: 'absolute' }}>
        <polygon points={pico} fill={COMIC.rojo} stroke={COMIC.negro} strokeWidth={6} strokeLinejoin="round" />
      </svg>
      <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', fontFamily: TITULAR, fontSize: tam, color, WebkitTextStroke: `5px ${COMIC.negro}`, paintOrder: 'stroke fill', textShadow: `5px 5px 0 ${COMIC.negro}`, letterSpacing: 2 }}>
        {texto}
      </div>
    </div>
  );
};
