/**
 * Estilo Ilustrado (§17 del playbook): cuento pintado con una protagonista fija.
 *   <SaltoEscala>…</SaltoEscala>      la escena entra desde muy cerca (después de que la anterior se metió en un punto)
 *   <VeloSuperior />                  sombra suave arriba para que subtítulos y logo se lean sobre paredes claras
 *   <Motas />                         lucecitas que suben despacio: dan vida a la ilustración
 *   <DatoEnEscena numero={7} texto="de 10 no vuelven" />   el dato aparece contando, dentro de la escena
 *   <MarcaEsquina />                  logo fijo arriba a la derecha, en una píldora
 *   <CierreComparte cuadros={['escenas/01.png', 'escenas/04.png']} />   celulares con la historia + avión de enviar
 * Las imágenes van con Still (common.tsx); los subtítulos de voz.tsx, con la palabra clave en CAJAS_CLAVE.
 */
import React from 'react';
import { AbsoluteFill, Easing, Img, interpolate, spring, staticFile, useCurrentFrame, useVideoConfig } from 'remotion';
import { FONT, LogoFull, useSafeTop } from '../common';

const clamp = { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' } as const;

export const SaltoEscala: React.FC<{ children: React.ReactNode; cuadros?: number }> = ({ children, cuadros = 8 }) => {
  const f = useCurrentFrame();
  const z = interpolate(f, [0, cuadros], [1.8, 1], { ...clamp, easing: Easing.out(Easing.cubic) });
  const o = interpolate(f, [0, cuadros * 0.6], [0, 1], clamp);
  return <AbsoluteFill style={{ transform: `scale(${z})`, opacity: o, filter: o < 1 ? `blur(${(1 - o) * 10}px)` : undefined }}>{children}</AbsoluteFill>;
};

export const VeloSuperior: React.FC = () => (
  <AbsoluteFill style={{ background: 'linear-gradient(rgba(10,8,20,0.62), rgba(10,8,20,0.25) 22%, transparent 34%)', pointerEvents: 'none' }} />
);

export const Motas: React.FC<{ color?: string; n?: number }> = ({ color = '255,220,150', n = 26 }) => {
  const f = useCurrentFrame();
  return (
    <AbsoluteFill style={{ pointerEvents: 'none' }}>
      {Array.from({ length: n }, (_, i) => {
        const vel = 0.6 + ((i * 53) % 10) / 10;
        const y = 1280 - ((f * vel * 2 + i * 97) % 1400);
        const r = 2 + ((i * 31) % 5);
        const o = 0.35 + 0.35 * Math.sin(f / 9 + i);
        return <div key={i} style={{ position: 'absolute', left: ((i * 137.5) % 720) + Math.sin(f / 15 + i) * 12, top: y, width: r * 2, height: r * 2, borderRadius: '50%', background: `rgba(${color},${o})`, boxShadow: `0 0 ${r * 4}px rgba(${color},${o})` }} />;
      })}
    </AbsoluteFill>
  );
};

export const DatoEnEscena: React.FC<{ numero: number; texto: string; top?: number; desde?: number; color?: string }> = ({ numero, texto, top = 360, desde = 12, color = '#ff4fa3' }) => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  const y = useSafeTop(top, 110);
  const s = spring({ frame: f - desde, fps, config: { damping: 12 } });
  const n = Math.round(interpolate(f, [desde, desde + 22], [0, numero], clamp));
  return (
    <div style={{ position: 'absolute', left: 0, right: 0, top: y, display: 'flex', justifyContent: 'center', opacity: s, transform: `scale(${0.6 + 0.4 * s})` }}>
      <div style={{ fontFamily: FONT, fontWeight: 900, color: 'white', background: 'rgba(30,14,40,0.72)', border: `2px solid ${color}`, boxShadow: `0 0 40px ${color}b3`, borderRadius: 18, padding: '10px 26px', display: 'flex', alignItems: 'baseline', gap: 10 }}>
        <span style={{ fontSize: 64, color }}>{n}</span>
        <span style={{ fontSize: 30 }}>{texto}</span>
      </div>
    </div>
  );
};

export const MarcaEsquina: React.FC = () => (
  <div style={{ position: 'absolute', right: 30, top: useSafeTop(44, 50), padding: '9px 14px', borderRadius: 14, background: 'rgba(10,12,30,0.55)', zIndex: 40 }}>
    <LogoFull height={30} />
  </div>
);

const Celular: React.FC<{ src: string; x: number; y: number; giro: number; s: number }> = ({ src, x, y, giro, s }) => (
  <div style={{ position: 'absolute', left: x, top: y, width: 250, height: 520, borderRadius: 38, background: '#111', padding: 10, boxShadow: '0 30px 60px rgba(0,0,0,0.5)', transform: `rotate(${giro}deg) scale(${s})`, opacity: s }}>
    <Img src={staticFile(src)} style={{ width: '100%', height: '100%', objectFit: 'cover', borderRadius: 30 }} />
    <div style={{ position: 'absolute', top: 18, left: '50%', width: 70, height: 18, marginLeft: -35, borderRadius: 9, background: '#111' }} />
  </div>
);

/** Cierre para compartir: fondo desenfocado, dos celulares con cuadros de la historia, un avión de enviar y el logo. */
export const CierreComparte: React.FC<{ cuadros: [string, string]; fondo?: string }> = ({ cuadros, fondo }) => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  const a = spring({ frame: f - 2, fps, config: { damping: 14 } });
  const b = spring({ frame: f - 10, fps, config: { damping: 14 } });
  const avion = interpolate(f, [24, 50], [0, 1], { ...clamp, easing: Easing.out(Easing.cubic) });
  return (
    <AbsoluteFill style={{ background: '#1b1410' }}>
      <AbsoluteFill style={{ filter: 'blur(14px) brightness(0.55)', transform: 'scale(1.1)' }}>
        <Img src={staticFile(fondo ?? cuadros[1])} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
      </AbsoluteFill>
      <Celular src={cuadros[0]} x={70} y={520} giro={-8} s={a} />
      <Celular src={cuadros[1]} x={400} y={480} giro={7} s={b} />
      <svg width="90" height="90" viewBox="0 0 24 24" style={{ position: 'absolute', left: 310 + avion * 300, top: 480 - avion * 260, opacity: avion > 0 && avion < 1 ? 1 : 0, transform: `rotate(${-20 + avion * 10}deg)` }}>
        <path d="M2 11 22 2l-7 20-3-8-10-3Z" fill="white" stroke="#4f8cff" strokeWidth="1.2" strokeLinejoin="round" />
      </svg>
      <div style={{ position: 'absolute', left: 0, right: 0, bottom: 90, display: 'flex', justifyContent: 'center', opacity: interpolate(f, [30, 42], [0, 1], clamp) }}>
        <LogoFull height={58} />
      </div>
    </AbsoluteFill>
  );
};
