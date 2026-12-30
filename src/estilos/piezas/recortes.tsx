/**
 * Estilo Recortes (§34 del playbook): piezas de papel y cartón recortadas, con borde blanco y sombra,
 * sobre un papel tapiz, que se mueven a saltos como stop-motion. Todo se dibuja aquí: sin imágenes.
 *   <Escenario fondo? piso?>…</Escenario>      el fondo: tapiz (verde azulado con flores) | carton | cielo;
 *                                              piso: la y donde empieza el piso de madera (sin piso: no hay)
 *   <Recorte x y desde emoji? tam? rot? entra?>…</Recorte>
 *                                              cualquier cosa recortada: un emoji (🪴 📱 💬 ✅ ☕) o hijos HTML/SVG,
 *                                              con borde blanco y sombra; entra a saltos (abajo | izquierda |
 *                                              derecha | cae) y tiembla un poco, como si alguien la moviera
 *   <Muneco x suelo desde ropa? piel? pelo? pose? a? hasta? escala? />
 *                                              el muñeco de papel con chinches en las articulaciones: parado |
 *                                              camina | saluda | celebra; con a y hasta camina de x a a
 *   <Letras texto x y desde tam? />            el título con cada letra recortada en un color, que entra de a una
 *   paso(frame)                                el frame de stop-motion (de a 2): úsalo en todo lo que se mueva
 */
import React from 'react';
import { AbsoluteFill, Easing, interpolate, useCurrentFrame } from 'remotion';
import { loadFont } from '@remotion/google-fonts/Chewy';

export const MANUAL = loadFont('normal', { weights: ['400'], subsets: ['latin'] }).fontFamily;
export const PAPELES = ['#e8553b', '#f2b632', '#3aa1d8', '#7cc576', '#b57edc'];
const clamp = { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' } as const;
const hash = (n: number) => { const x = Math.sin(n * 78.233) * 43758.5453; return x - Math.floor(x); };
export const paso = (f: number) => Math.floor(f / 2) * 2;
const BORDE: React.CSSProperties = { filter: 'url(#rc-borde)' };

const FONDOS = {
  tapiz: 'radial-gradient(circle at 10px 10px, #f3e6c4 2.2px, transparent 3px) 0 0 / 40px 40px, radial-gradient(circle at 30px 30px, #e9876b 3px, transparent 3.6px) 0 0 / 40px 40px, #2f7f86',
  carton: 'repeating-linear-gradient(90deg, rgba(90,55,20,0.10) 0 3px, transparent 3px 14px), #c79a62',
  cielo: 'radial-gradient(circle at 20px 20px, rgba(255,255,255,0.35) 2px, transparent 3px) 0 0 / 46px 46px, #8fd0ee',
};

export const Escenario: React.FC<{ fondo?: keyof typeof FONDOS; piso?: number; children: React.ReactNode }> = ({ fondo = 'tapiz', piso, children }) => (
  <AbsoluteFill style={{ background: FONDOS[fondo], overflow: 'hidden' }}>
    <svg width={0} height={0} style={{ position: 'absolute' }}>
      <filter id="rc-borde" x="-25%" y="-25%" width="150%" height="150%">
        <feMorphology in="SourceAlpha" operator="dilate" radius={6} result="d" />
        <feFlood floodColor="#fffaf0" />
        <feComposite in2="d" operator="in" result="borde" />
        <feGaussianBlur in="d" stdDeviation={3} result="b" />
        <feOffset in="b" dx={5} dy={8} result="o" />
        <feFlood floodColor="rgba(30,20,10,0.38)" />
        <feComposite in2="o" operator="in" result="sombra" />
        <feMerge><feMergeNode in="sombra" /><feMergeNode in="borde" /><feMergeNode in="SourceGraphic" /></feMerge>
      </filter>
    </svg>
    {piso !== undefined && (
      <div style={{ position: 'absolute', left: 0, right: 0, top: piso, bottom: 0, background: 'repeating-linear-gradient(90deg, #c98a4b 0 118px, #b97a3e 118px 122px), #c98a4b', boxShadow: 'inset 0 10px 0 #a86a32, inset 0 14px 18px rgba(0,0,0,0.25)' }}>
        <div style={{ position: 'absolute', inset: 0, background: 'repeating-linear-gradient(0deg, transparent 0 46px, rgba(90,50,20,0.35) 46px 49px)' }} />
      </div>
    )}
    {children}
    <AbsoluteFill style={{ pointerEvents: 'none', background: 'radial-gradient(ellipse at 50% 45%, transparent 55%, rgba(40,20,0,0.35) 100%)' }} />
  </AbsoluteFill>
);

/** Small per-step wobble: the piece was moved by hand between photos. */
const temblor = (s: number, semilla: number) => ({ x: (hash(s * 3.1 + semilla) - 0.5) * 2.4, y: (hash(s * 5.7 + semilla) - 0.5) * 2.4, r: (hash(s * 2.3 + semilla) - 0.5) * 1.6 });

export const Recorte: React.FC<{ x: number; y: number; desde: number; emoji?: string; tam?: number; rot?: number; entra?: 'abajo' | 'izquierda' | 'derecha' | 'cae'; children?: React.ReactNode }> = ({ x, y, desde, emoji, tam = 120, rot = 0, entra = 'abajo', children }) => {
  const f = paso(useCurrentFrame());
  if (f < desde) return null;
  const p = interpolate(f, [desde, desde + 10], [0, 1], { ...clamp, easing: Easing.out(Easing.back(1.8)) });
  const lejos = 1 - p;
  const d = { abajo: [0, 260], izquierda: [-460, 0], derecha: [460, 0], cae: [0, -520] }[entra];
  const j = temblor(f, x + y);
  return (
    <div style={{ position: 'absolute', left: x, top: y, transform: `translate(-50%, -50%) translate(${d[0] * lejos + j.x}px, ${d[1] * lejos + j.y}px) rotate(${rot + j.r + lejos * (entra === 'cae' ? 25 : 10)}deg)`, ...BORDE }}>
      {emoji ? <div style={{ fontSize: tam, lineHeight: 1 }}>{emoji}</div> : children}
    </div>
  );
};

export const Muneco: React.FC<{ x: number; suelo: number; desde: number; ropa?: string; piel?: string; pelo?: string; pose?: 'parado' | 'camina' | 'saluda' | 'celebra'; a?: number; hasta?: number; escala?: number }> = ({ x, suelo, desde, ropa = '#e8553b', piel = '#f4c99b', pelo = '#4a2c1a', pose = 'parado', a, hasta, escala = 1 }) => {
  const f = paso(useCurrentFrame());
  if (f < desde) return null;
  const anda = a !== undefined && hasta !== undefined && f < hasta;
  const px = a !== undefined && hasta !== undefined ? interpolate(f, [desde, hasta], [x, a], clamp) : x;
  const modo = anda ? 'camina' : pose;
  const t = (f - desde) / 24;
  const sw = modo === 'camina' ? Math.sin(t * 9) : 0;
  const salto = modo === 'celebra' ? -Math.abs(Math.sin(t * 7)) * 26 : modo === 'camina' ? -Math.abs(sw) * 6 : 0;
  const brazoD = modo === 'saluda' ? -150 + Math.sin(t * 10) * 22 : modo === 'celebra' ? -155 : -sw * 26;
  const brazoI = modo === 'celebra' ? 155 : sw * 26;
  const j = temblor(f, x);
  const chinche = (cx: number, cy: number) => <circle cx={cx} cy={cy} r={4} fill="#c9c2b4" stroke="#8b8478" strokeWidth={1.5} />;
  const dir = a !== undefined && a < x ? -1 : 1;
  return (
    <div style={{ position: 'absolute', left: px, top: suelo, transform: `translate(-50%, -100%) translate(${j.x}px, ${salto + j.y}px) rotate(${j.r}deg) scale(${escala * dir}, ${escala})`, transformOrigin: '50% 100%', ...BORDE }}>
      <svg width={160} height={260} viewBox="-80 -250 160 260" style={{ overflow: 'visible', display: 'block' }}>
        <g transform={`rotate(${sw * 22} -14 -70)`}><rect x={-23} y={-74} width={18} height={74} rx={6} fill="#3b4a6b" /><rect x={-27} y={-8} width={26} height={10} rx={4} fill="#222" /></g>
        <g transform={`rotate(${-sw * 22} 14 -70)`}><rect x={5} y={-74} width={18} height={74} rx={6} fill="#3b4a6b" /><rect x={3} y={-8} width={26} height={10} rx={4} fill="#222" /></g>
        <g transform={`rotate(${brazoI} -32 -142)`}><rect x={-40} y={-146} width={16} height={64} rx={7} fill={ropa} /><circle cx={-32} cy={-80} r={9} fill={piel} /></g>
        <rect x={-32} y={-152} width={64} height={86} rx={14} fill={ropa} />
        <rect x={-32} y={-84} width={64} height={18} rx={6} fill="#3b4a6b" />
        <rect x={-9} y={-166} width={18} height={18} fill={piel} />
        <circle cx={0} cy={-190} r={30} fill={piel} />
        <path d="M-31 -192 Q-30 -228 0 -226 Q30 -228 31 -192 Q16 -210 -31 -192 Z" fill={pelo} />
        <circle cx={-10} cy={-188} r={3.4} fill="#222" /><circle cx={11} cy={-188} r={3.4} fill="#222" />
        <path d={modo === 'celebra' ? 'M-12 -176 Q0 -162 12 -176 Z' : 'M-10 -176 Q0 -168 10 -176'} fill={modo === 'celebra' ? '#a3302a' : 'none'} stroke="#222" strokeWidth={2.5} strokeLinecap="round" />
        <circle cx={-18} cy={-180} r={5} fill="#f08a7a" opacity={0.6} /><circle cx={19} cy={-180} r={5} fill="#f08a7a" opacity={0.6} />
        <g transform={`rotate(${brazoD} 32 -142)`}><rect x={24} y={-146} width={16} height={64} rx={7} fill={ropa} /><circle cx={32} cy={-80} r={9} fill={piel} /></g>
        {chinche(-32, -142)}{chinche(32, -142)}{chinche(-14, -70)}{chinche(14, -70)}
      </svg>
    </div>
  );
};

export const Letras: React.FC<{ texto: string; x: number; y: number; desde: number; tam?: number; ancho?: number }> = ({ texto, x, y, desde, tam = 72, ancho = 640 }) => {
  const f = paso(useCurrentFrame());
  if (f < desde) return null;
  let n = 0;
  return (
    <div style={{ position: 'absolute', left: x - ancho / 2, top: y, width: ancho, display: 'flex', flexWrap: 'wrap', justifyContent: 'center', rowGap: 6, fontFamily: MANUAL, fontSize: tam, lineHeight: 1 }}>
      {texto.split(' ').map((palabra, w) => (
        <span key={w} style={{ display: 'flex', marginRight: tam * 0.3 }}>
          {Array.from(palabra).map((ch) => {
            const i = n++;
            const t = f - desde - i * 2;
            if (t < 0) return <span key={i} style={{ opacity: 0 }}>{ch}</span>;
            const s = interpolate(t, [0, 6], [1.6, 1], { ...clamp, easing: Easing.out(Easing.back(2)) });
            const j = temblor(f, i * 11);
            return <span key={i} style={{ display: 'inline-block', color: PAPELES[i % PAPELES.length], transform: `scale(${s}) rotate(${(i % 2 ? 5 : -5) + j.r * 2}deg) translateY(${j.y}px)`, ...BORDE }}>{ch}</span>;
          })}
        </span>
      ))}
    </div>
  );
};
