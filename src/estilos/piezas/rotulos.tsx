/**
 * Rótulos sobre la imagen (§1-F del playbook): piezas que se ponen encima de cualquier estilo con imágenes
 * (Caricatura 3D, Ilustrado, 3D realista, Cómic, Afiche…). Cada una aparece en el frame `desde`, que va en la
 * palabra que la nombra.
 *   <Lista items x y desde? ancho? />        la tarjeta de pasos o ingredientes; cada item { texto, sub?, en }
 *                                             se marca con un check en su frame `en` (los pendientes van tenues)
 *   <Rotulo nombre cargo? x y desde />        nombre y cargo bajo quien aparece («Dra. Pérez / Dentista»)
 *   <Placa texto sub? x y desde />            la placa de lugar o fecha colgada en la escena («1908» / «Alemania»)
 *   <Precio texto x y desde color? />         la etiqueta de precio colgando de un hilo, que se mece y se calma
 *   <Hueco x y ancho alto desde>icono</Hueco>  el contorno punteado rojo que late donde algo falta todavía
 * x, y: el centro de arriba de la pieza (Lista: la esquina de arriba a la izquierda). El emoji del subtítulo
 * va en EMOJIS_CLAVE de voz.tsx.
 */
import React from 'react';
import { Easing, interpolate, spring, useCurrentFrame, useVideoConfig } from 'remotion';
import { FONT } from '../common';

const clamp = { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' } as const;
const CREMA = '#fbf3e4';
const NARANJA = '#f08a24';
const VERDE = '#2fb36b';
const ROJO = '#ef3b3b';

const usePop = (desde: number) => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  return { f, s: spring({ frame: f - desde, fps, config: { damping: 14 } }) };
};

const Check: React.FC<{ hecho: number }> = ({ hecho }) => (
  <svg width={30} height={30} viewBox="0 0 30 30" style={{ flex: 'none' }}>
    <circle cx={15} cy={15} r={12} fill={hecho > 0 ? VERDE : 'none'} stroke={hecho > 0 ? VERDE : '#b9ad99'} strokeWidth={2.5} transform={`rotate(-90 15 15)`} />
    <path d="M9 15.5 L13.5 20 L21.5 11" fill="none" stroke="white" strokeWidth={3.2} strokeLinecap="round" strokeLinejoin="round" pathLength={1} strokeDasharray={1} strokeDashoffset={1 - hecho} />
  </svg>
);

export const Lista: React.FC<{ items: { texto: string; sub?: string; en: number }[]; x: number; y: number; desde?: number; ancho?: number }> = ({ items, x, y, desde = 0, ancho = 560 }) => {
  const { f, s } = usePop(desde);
  if (f < desde) return null;
  return (
    <div style={{ position: 'absolute', left: x, top: y, width: ancho, padding: 12, borderRadius: 22, background: CREMA, boxShadow: '0 14px 34px rgba(0,0,0,0.35)', display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, fontFamily: FONT, transform: `translateY(${(1 - s) * 60}px) scale(${0.9 + 0.1 * s})`, opacity: s, transformOrigin: 'bottom center' }}>
      {items.map((it, i) => {
        const hecho = interpolate(f, [it.en, it.en + 8], [0, 1], { ...clamp, easing: Easing.out(Easing.cubic) });
        const brillo = interpolate(f, [it.en, it.en + 4, it.en + 30], [0, 1, 0.35], clamp);
        return (
          <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '10px 14px', borderRadius: 14, background: `rgba(255,196,120,${0.55 * brillo})`, transform: `scale(${1 + 0.06 * Math.sin(Math.PI * Math.min(1, hecho))})` }}>
            <Check hecho={hecho} />
            <div style={{ lineHeight: 1.05, opacity: 0.45 + 0.55 * hecho }}>
              <div style={{ fontSize: 30, fontWeight: 800, color: NARANJA }}>{it.texto}</div>
              {it.sub && <div style={{ fontSize: 19, fontWeight: 600, color: '#3b3226' }}>{it.sub}</div>}
            </div>
          </div>
        );
      })}
    </div>
  );
};

export const Rotulo: React.FC<{ nombre: string; cargo?: string; x: number; y: number; desde: number }> = ({ nombre, cargo, x, y, desde }) => {
  const { f, s } = usePop(desde);
  if (f < desde) return null;
  return (
    <div style={{ position: 'absolute', left: x, top: y, transform: `translate(-50%, ${(1 - s) * 30}px)`, opacity: s, padding: '12px 26px 10px', borderRadius: 16, background: 'rgba(28,24,22,0.82)', border: '2px solid rgba(255,255,255,0.18)', textAlign: 'center', fontFamily: FONT, whiteSpace: 'nowrap' }}>
      <div style={{ fontSize: 36, fontWeight: 800, color: 'white', lineHeight: 1.05 }}>{nombre}</div>
      {cargo && <div style={{ fontSize: 22, fontWeight: 700, color: '#ffc861', marginTop: 2 }}>{cargo}</div>}
    </div>
  );
};

/** Swing that settles: a damped pendulum in degrees. */
const vaiven = (f: number, desde: number, amp: number) => {
  const t = Math.max(0, f - desde);
  return amp * Math.exp(-t / 14) * Math.cos(t / 3.2);
};

export const Placa: React.FC<{ texto: string; sub?: string; x: number; y: number; desde: number }> = ({ texto, sub, x, y, desde }) => {
  const { f, s } = usePop(desde);
  if (f < desde) return null;
  return (
    <div style={{ position: 'absolute', left: x, top: y, transform: `translateX(-50%) scale(${s}) rotate(${vaiven(f, desde, 8)}deg)`, transformOrigin: 'top center', padding: '10px 22px 8px', borderRadius: 8, background: 'linear-gradient(#3a2618, #24170e)', border: '5px solid #c99a4a', boxShadow: '0 10px 22px rgba(0,0,0,0.45), inset 0 0 0 2px #5b3b20', textAlign: 'center', fontFamily: FONT, whiteSpace: 'nowrap' }}>
      <div style={{ fontSize: 46, fontWeight: 900, color: '#f6e3b4', letterSpacing: 1, lineHeight: 1 }}>{texto}</div>
      {sub && <div style={{ fontSize: 15, fontWeight: 800, color: '#d9b878', letterSpacing: 3, marginTop: 4, textTransform: 'uppercase' }}>{sub}</div>}
    </div>
  );
};

export const Precio: React.FC<{ texto: string; x: number; y: number; desde: number; color?: string }> = ({ texto, x, y, desde, color = '#ffc83d' }) => {
  const { f, s } = usePop(desde);
  if (f < desde) return null;
  const hilo = 46;
  return (
    <div style={{ position: 'absolute', left: x, top: y, transform: `rotate(${vaiven(f, desde, 22) - 8}deg)`, transformOrigin: '0 0' }}>
      <div style={{ position: 'absolute', left: -1.5, top: 0, width: 3, height: hilo * s, background: '#3b2a1a', borderRadius: 2 }} />
      <div style={{ position: 'absolute', left: 0, top: hilo, transform: `translateX(-50%) scale(${s})`, transformOrigin: 'top center', padding: '26px 22px 12px', background: color, borderRadius: '10px 10px 14px 14px', clipPath: 'polygon(50% 0, 100% 18px, 100% 100%, 0 100%, 0 18px)', boxShadow: '0 8px 18px rgba(0,0,0,0.35)', fontFamily: FONT, fontSize: 44, fontWeight: 900, color: '#2a1d0b', whiteSpace: 'nowrap' }}>
        <div style={{ position: 'absolute', left: '50%', top: 12, width: 12, height: 12, marginLeft: -6, borderRadius: '50%', background: '#3b2a1a' }} />
        {texto}
      </div>
    </div>
  );
};

export const Hueco: React.FC<{ x: number; y: number; ancho: number; alto: number; desde: number; children?: React.ReactNode }> = ({ x, y, ancho, alto, desde, children }) => {
  const { f, s } = usePop(desde);
  if (f < desde) return null;
  const traza = interpolate(f, [desde, desde + 14], [0, 1], { ...clamp, easing: Easing.out(Easing.cubic) });
  const late = 0.5 + 0.5 * Math.sin((f - desde) / 5);
  return (
    <div style={{ position: 'absolute', left: x - ancho / 2, top: y, width: ancho, height: alto }}>
      <div style={{ position: 'absolute', inset: 0, borderRadius: 22, background: `radial-gradient(closest-side, rgba(239,59,59,${0.22 + 0.18 * late}), rgba(239,59,59,0))`, opacity: traza }} />
      <svg width={ancho} height={alto} style={{ position: 'absolute', inset: 0, overflow: 'visible' }}>
        <rect x={3} y={3} width={ancho - 6} height={alto - 6} rx={20} fill="none" stroke={ROJO} strokeWidth={6} strokeLinecap="round" strokeDasharray="14 12" strokeDashoffset={-(f - desde) * 1.2}
          style={{ filter: `drop-shadow(0 0 ${6 + 6 * late}px rgba(239,59,59,0.8))`, clipPath: `inset(-20px ${(1 - traza) * 100}% -20px -20px)` }} />
      </svg>
      <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: Math.min(ancho, alto) * 0.42, transform: `scale(${s}) rotate(${-20 + 20 * s}deg)` }}>{children}</div>
    </div>
  );
};
