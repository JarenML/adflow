/**
 * Estilo 3D realista (§22 del playbook): explicativo en CGI realista, como una animación médica o de
 * ingeniería: el objeto real en corte, macro, con luz de estudio, y rótulos finos que nombran las partes.
 *   <Rotulo texto="Bacterias" x={410} y={590} lado={1} desde={26} />   punto + línea + nombre (lado 1 = a la derecha)
 * Las imágenes van con Still (o el clip con OffthreadVideo) a pantalla completa; los subtítulos de voz.tsx.
 */
import React from 'react';
import { Easing, interpolate, useCurrentFrame } from 'remotion';
import { FONT } from '../common';

const clamp = { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' } as const;

export const Rotulo: React.FC<{ texto: string; x: number; y: number; lado?: 1 | -1; desde?: number; largo?: number }> = ({ texto, x, y, lado = 1, desde = 0, largo = 110 }) => {
  const f = useCurrentFrame();
  const p = interpolate(f, [desde, desde + 10], [0, 1], { ...clamp, easing: Easing.out(Easing.cubic) });
  const l = largo * p;
  return (
    <>
      <div style={{ position: 'absolute', left: x - 7, top: y - 7, width: 14, height: 14, borderRadius: '50%', background: 'white', boxShadow: '0 0 10px rgba(0,0,0,0.5)', opacity: p }} />
      <div style={{ position: 'absolute', left: lado > 0 ? x : x - l, top: y - 1, width: l, height: 3, background: 'white', boxShadow: '0 0 6px rgba(0,0,0,0.4)' }} />
      <div style={{ position: 'absolute', top: y - 24, ...(lado > 0 ? { left: x + largo + 10 } : { right: 720 - x + largo + 10 }), fontFamily: FONT, fontWeight: 800, fontSize: 32, color: 'white', textShadow: '0 2px 10px rgba(0,0,0,0.7)', opacity: interpolate(f, [desde + 6, desde + 12], [0, 1], clamp), whiteSpace: 'nowrap' }}>
        {texto}
      </div>
    </>
  );
};
