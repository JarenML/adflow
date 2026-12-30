/**
 * Estilo visual Cinemático (AdFlow lo copia desde el playbook en cada render; no lo edites en el proyecto).
 *
 * Piezas:
 *   <Destello desde={f} duracion={18} />   destello de luz de lente sobre un corte (Sequence propio; semilla distinta en cada corte).
 *   <Grano />                              grano de película fino y animado, encima de todo.
 *   <Vineta />                             bordes apenas oscurecidos.
 *   <Gradacion>…</Gradacion>               contraste y color de cine para todo lo que envuelve.
 *   <Barrido>…</Barrido>                   desenfoque de movimiento (CameraMotionBlur): solo en movimientos rápidos, es caro.
 */
import React from 'react';
import { AbsoluteFill, useCurrentFrame } from 'remotion';
import { LightLeak } from '@remotion/light-leaks';
import { CameraMotionBlur } from '@remotion/motion-blur';

/** La luz se suma a la imagen (modo pantalla): ilumina el corte sin taparlo. */
export const Destello: React.FC<{ desde: number; duracion?: number; semilla?: number; tono?: number; fuerza?: number }> = ({ desde, duracion = 18, semilla, tono = 0, fuerza = 0.7 }) => (
  <AbsoluteFill style={{ mixBlendMode: 'screen', opacity: fuerza, pointerEvents: 'none', zIndex: 80 }}>
    <LightLeak from={Math.max(0, desde - Math.round(duracion / 2))} durationInFrames={duracion} seed={semilla ?? desde} hueShift={tono} />
  </AbsoluteFill>
);

export const Grano: React.FC<{ intensidad?: number }> = ({ intensidad = 0.07 }) => {
  const frame = useCurrentFrame();
  return (
    <AbsoluteFill style={{ pointerEvents: 'none', mixBlendMode: 'overlay', opacity: intensidad * 4, zIndex: 90 }}>
      <svg width="100%" height="100%">
        <filter id={`grano-${frame}`}>
          <feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="2" seed={frame % 97} stitchTiles="stitch" />
          <feColorMatrix type="saturate" values="0" />
        </filter>
        <rect width="100%" height="100%" filter={`url(#grano-${frame})`} />
      </svg>
    </AbsoluteFill>
  );
};

export const Vineta: React.FC<{ fuerza?: number }> = ({ fuerza = 0.45 }) => (
  <AbsoluteFill style={{ pointerEvents: 'none', zIndex: 89, background: `radial-gradient(ellipse at center, transparent 55%, rgba(0,0,0,${fuerza}) 100%)` }} />
);

export const Gradacion: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <AbsoluteFill style={{ filter: 'contrast(1.08) saturate(1.1) brightness(0.98)' }}>{children}</AbsoluteFill>
);

export const Barrido: React.FC<{ children: React.ReactNode; muestras?: number }> = ({ children, muestras = 6 }) => (
  <CameraMotionBlur shutterAngle={180} samples={muestras}>
    {children}
  </CameraMotionBlur>
);
