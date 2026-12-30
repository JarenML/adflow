/**
 * Estilo Mascota (§24 del playbook): Robly chibi presenta sobre un escritorio oscuro, con objetos de interfaz neón.
 *   <FondoEscritorio />                          el escritorio oscuro con lámpara cálida, desenfocado (igual en todo el video)
 *   <RoblyChibi pose x y tam? desde? />          pose: cruzado | pulgar | senala | saluda. Salta al aparecer y respira
 *   <TituloDoble chico grande color desde? />    palabra chica en itálica serif + palabra grande condensada de color
 *   <Pastilla texto color x y desde />           etiqueta con borde neón («RESPONDE EN 30 s»)
 *   <CajasMisterio abierta? abiertas? desde? />  las tres cajas «?3 ?2 ?1»; a `abierta` (3, 2 o 1) le salta la tapa; `abiertas`, ya sin tapa
 *   <CelularChat x y desde color mensajes />     celular con burbujas que llegan (la del medio es la respuesta)
 *   <TarjetaProducto nombre ruta? color desde?>…</TarjetaProducto>   pantalla completa: nombre con brillo + lo que hace
 *   COLOR_PUESTO[3|2|1]                          azul, verde y ámbar: el color de cada puesto, en su título, caja y pastillas
 */
import React from 'react';
import { AbsoluteFill, Img, interpolate, spring, useCurrentFrame, useVideoConfig } from 'remotion';
import { loadFont as barlow } from '@remotion/google-fonts/BarlowCondensed';
import { loadFont as playfair } from '@remotion/google-fonts/PlayfairDisplay';
import fondo from './mascota/fondo.jpg';
import cruzado from './mascota/cruzado.png';
import pulgar from './mascota/pulgar.png';
import senala from './mascota/senala.png';
import saluda from './mascota/saluda.png';

const clamp = { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' } as const;
export const CONDENSADA = barlow('normal', { weights: ['600', '800'] }).fontFamily;
export const SERIF = playfair('italic', { weights: ['400'] }).fontFamily;
export const COLOR_PUESTO: Record<1 | 2 | 3, string> = { 3: '#60a5fa', 2: '#4ade80', 1: '#fbbf24' };
const POSES = { cruzado, pulgar, senala, saluda };
export type Pose = keyof typeof POSES;

export const FondoEscritorio: React.FC<{ src?: string }> = ({ src }) => {
  const f = useCurrentFrame();
  return (
    <AbsoluteFill style={{ overflow: 'hidden', background: '#050914' }}>
      <Img src={src ?? fondo} style={{ width: '100%', height: '100%', objectFit: 'cover', filter: 'blur(5px) brightness(0.8)', transform: `scale(${1.08 + Math.sin(f / 60) * 0.01}) translateX(${Math.sin(f / 80) * 6}px)` }} />
      <AbsoluteFill style={{ background: 'radial-gradient(ellipse at 50% 75%, transparent 30%, rgba(3,6,20,0.65) 85%)' }} />
    </AbsoluteFill>
  );
};

export const RoblyChibi: React.FC<{ pose: Pose; x: number; y: number; tam?: number; desde?: number }> = ({ pose, x, y, tam = 330, desde = 0 }) => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  const s = spring({ frame: f - desde, fps, config: { damping: 9, stiffness: 180 } });
  const salto = Math.sin(Math.max(0, Math.min(1, (f - desde) / 8)) * Math.PI) * 26;
  const respira = Math.sin(f / 9) * 0.012;
  const borde = 'drop-shadow(4px 0 0 white) drop-shadow(-4px 0 0 white) drop-shadow(0 4px 0 white) drop-shadow(0 -4px 0 white) drop-shadow(0 10px 18px rgba(0,0,0,0.5))';
  return (
    <>
      <div style={{ position: 'absolute', left: x - tam * 0.32, top: y + tam * 0.44, width: tam * 0.64, height: tam * 0.1, borderRadius: '50%', background: 'rgba(0,0,0,0.45)', filter: 'blur(8px)' }} />
      <Img src={POSES[pose]} style={{ position: 'absolute', left: x - tam / 2, top: y - tam / 2 - salto, width: tam, height: tam, filter: borde, transform: `scale(${0.85 + 0.15 * s + respira}, ${0.85 + 0.15 * s - respira})`, transformOrigin: '50% 90%' }} />
    </>
  );
};

export const TituloDoble: React.FC<{ chico: string; grande: string; color: string; desde?: number; top?: number }> = ({ chico, grande, color, desde = 0, top = 150 }) => {
  const f = useCurrentFrame() - desde;
  const { fps } = useVideoConfig();
  const a = spring({ frame: f, fps, config: { damping: 14 } });
  const b = spring({ frame: f - 4, fps, config: { damping: 10 } });
  return (
    <div style={{ position: 'absolute', left: 0, right: 0, top, textAlign: 'center' }}>
      <div style={{ fontFamily: SERIF, fontStyle: 'italic', fontSize: 46, color: '#f5ead6', opacity: a, transform: `translateY(${(1 - a) * 14}px)` }}>{chico}</div>
      <div style={{ fontFamily: CONDENSADA, fontWeight: 800, fontSize: 118, lineHeight: 0.95, color, letterSpacing: 1, textShadow: `0 0 28px ${color}66, 0 6px 0 rgba(0,0,0,0.35)`, transform: `scale(${0.6 + 0.4 * b})`, opacity: b }}>{grande}</div>
    </div>
  );
};

export const Pastilla: React.FC<{ texto: string; color: string; x: number; y: number; desde?: number }> = ({ texto, color, x, y, desde = 0 }) => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  const s = spring({ frame: f - desde, fps, config: { damping: 11 } });
  return (
    <div style={{ position: 'absolute', left: x, top: y, fontFamily: CONDENSADA, fontWeight: 800, fontSize: 32, color: 'white', padding: '8px 18px', borderRadius: 12, border: `3px solid ${color}`, background: 'rgba(6,12,30,0.85)', boxShadow: `0 0 18px ${color}88, inset 0 0 10px ${color}44`, transform: `scale(${s})`, whiteSpace: 'nowrap' }}>{texto}</div>
  );
};

export const CajasMisterio: React.FC<{ abierta?: 1 | 2 | 3; abiertas?: (1 | 2 | 3)[]; desde?: number; top?: number }> = ({ abierta, abiertas = [], desde = 0, top = 880 }) => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  return (
    <>
      {([3, 2, 1] as const).map((n, i) => {
        const col = COLOR_PUESTO[n];
        const e = spring({ frame: f - i * 4, fps, config: { damping: 12 } });
        const abre = abiertas.includes(n) ? 1 : abierta === n ? spring({ frame: f - desde, fps, config: { damping: 10 } }) : 0;
        return (
          <div key={n} style={{ position: 'absolute', left: 110 + i * 180, top, width: 150, height: 120, transform: `translateY(${(1 - e) * 80}px)`, opacity: e }}>
            <div style={{ position: 'absolute', inset: 0, top: 14, borderRadius: 10, background: '#0b1226', border: '3px solid #1e293b', boxShadow: '0 12px 24px rgba(0,0,0,0.5)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <span style={{ fontFamily: CONDENSADA, fontWeight: 800, fontSize: 48, color: 'white', border: `3px solid ${col}`, borderRadius: 8, padding: '0 10px' }}>?<span style={{ fontSize: 30, color: col }}>{n}</span></span>
            </div>
            <div style={{ position: 'absolute', left: -6, right: -6, top: 0, height: 22, borderRadius: 6, background: col, boxShadow: `0 0 16px ${col}aa`, transform: `translateY(${-abre * 60}px) rotate(${-abre * 18}deg)`, transformOrigin: 'left', opacity: abiertas.includes(n) ? 0 : 1 }} />
          </div>
        );
      })}
    </>
  );
};

export const CelularChat: React.FC<{ x: number; y: number; color: string; mensajes: string[]; desde?: number }> = ({ x, y, color, mensajes, desde = 0 }) => {
  const f = useCurrentFrame() - desde;
  const { fps } = useVideoConfig();
  const s = spring({ frame: f, fps, config: { damping: 12 } });
  return (
    <div style={{ position: 'absolute', left: x, top: y, width: 230, height: 420, borderRadius: 32, border: `3px solid ${color}`, background: 'rgba(6,12,30,0.92)', boxShadow: `0 0 26px ${color}66`, transform: `scale(${s}) rotate(${(1 - s) * 8}deg)`, padding: '40px 14px', display: 'flex', flexDirection: 'column', gap: 12 }}>
      {mensajes.map((m, i) => {
        const e = interpolate(f, [12 + i * 14, 20 + i * 14], [0, 1], clamp);
        const mio = i % 2 === 1;
        return <div key={i} style={{ alignSelf: mio ? 'flex-end' : 'flex-start', maxWidth: 170, fontFamily: CONDENSADA, fontWeight: 600, fontSize: 22, color: 'white', background: mio ? color : '#1e293b', borderRadius: 12, padding: '8px 12px', opacity: e, transform: `translateY(${(1 - e) * 12}px)` }}>{m}</div>;
      })}
    </div>
  );
};

export const TarjetaProducto: React.FC<{ nombre: string; ruta?: string; color: string; desde?: number; children?: React.ReactNode }> = ({ nombre, ruta, color, desde = 0, children }) => {
  const f = useCurrentFrame() - desde;
  const { fps } = useVideoConfig();
  const s = spring({ frame: f, fps, config: { damping: 13 } });
  return (
    <AbsoluteFill style={{ background: 'rgba(3,6,20,0.78)', alignItems: 'center', justifyContent: 'center', opacity: s }}>
      {ruta && <div style={{ fontFamily: 'Consolas, monospace', fontSize: 18, color: '#64748b', marginBottom: 10 }}>{ruta}</div>}
      <div style={{ fontFamily: CONDENSADA, fontWeight: 800, fontSize: 84, color: 'white', textShadow: `0 0 30px ${color}`, transform: `scale(${0.7 + 0.3 * s})` }}>{nombre}</div>
      {children && <div style={{ marginTop: 24, padding: 22, borderRadius: 20, border: `3px solid ${color}`, background: '#0b1226', boxShadow: `0 0 40px ${color}66` }}>{children}</div>}
    </AbsoluteFill>
  );
};
