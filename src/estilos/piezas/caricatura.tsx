/**
 * Formato Caricatura 3D (§16 del playbook): imágenes de juguete 3D en corte transversal con Robly 3D.
 *   <CabeceraCaricatura titulo="¿PIERDES PACIENTES?" sub="POR WHATSAPP SIN RESPONDER" />  arriba, por escena
 *   <EntraConEmpuje>…</EntraConEmpuje>   el corte: la escena entra acercándose con un destello blanco breve
 * Las imágenes van con Still (common.tsx) y los subtítulos de voz.tsx, con PALABRAS_CLAVE en color.
 */
import React from 'react';
import { AbsoluteFill, Easing, interpolate, spring, useCurrentFrame, useVideoConfig } from 'remotion';
import { FONT, useSafeTop } from '../common';

const clamp = { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' } as const;
export const CONTORNO = { WebkitTextStroke: '9px #10131c', paintOrder: 'stroke fill' } as const;

/** Título blanco grande (1 a 4 palabras, MAYÚSCULAS) + subtítulo amarillo, con contorno oscuro; entra con rebote. */
export const CabeceraCaricatura: React.FC<{ titulo: string; sub?: string; color?: string }> = ({ titulo, sub, color = '#ffd43b' }) => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  const s = spring({ frame: f, fps, config: { damping: 11 } });
  const top = useSafeTop(150, 120);
  return (
    <div style={{ position: 'absolute', left: 30, right: 30, top, textAlign: 'center', fontFamily: FONT, fontWeight: 900, transform: `scale(${0.6 + 0.4 * s})`, opacity: s, zIndex: 20 }}>
      <div style={{ fontSize: 60, color: 'white', lineHeight: 1.05, ...CONTORNO }}>{titulo}</div>
      {sub && <div style={{ fontSize: 31, color, marginTop: 6, ...CONTORNO, WebkitTextStroke: '7px #10131c' }}>{sub}</div>}
    </div>
  );
};

/** La escena entra con un empuje (1,25 → 1 en 8 cuadros) y un destello blanco breve: el corte del formato. */
export const EntraConEmpuje: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const f = useCurrentFrame();
  const z = interpolate(f, [0, 8], [1.25, 1], { ...clamp, easing: Easing.out(Easing.cubic) });
  const flash = interpolate(f, [0, 6], [0.7, 0], clamp);
  return (
    <AbsoluteFill style={{ transform: `scale(${z})` }}>
      {children}
      <AbsoluteFill style={{ background: 'white', opacity: flash }} />
    </AbsoluteFill>
  );
};
