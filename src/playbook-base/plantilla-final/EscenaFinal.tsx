import React from 'react';
import { AbsoluteFill, Audio, Easing, interpolate, useCurrentFrame, useVideoConfig } from 'remotion';
import { FONT, LogoFull, MARCA } from './common';

export const ESCENA_FINAL_DURACION_S = 6.36;

const clamp = { extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: Easing.bezier(0.22, 1, 0.36, 1) } as const;

/**
 * The closing scene: only what the brand has (its logo or name, its phrase and its web). It is transparent and
 * blurs what is under it (the last frame of the scene before). `frase`: this video's own, when the brand has none.
 */
export const EscenaFinal: React.FC<{ frase?: string; audio?: string }> = ({ frase = MARCA.frase, audio = '' }) => {
  const frame = useCurrentFrame();
  const { fps, width } = useVideoConfig();
  const t = frame / fps;
  const px = (v: number) => (v * width) / 1080;
  const enter = (at: number) => {
    const p = interpolate(t, [at, at + 0.45], [0, 1], clamp);
    return { opacity: p, transform: `translateY(${(1 - p) * px(26)}px)` };
  };
  const palabras = frase.split(/\s+/).filter(Boolean);
  const paso = Math.min(0.22, 2 / Math.max(1, palabras.length));
  return (
    <AbsoluteFill style={{ fontFamily: FONT, color: 'white' }}>
      <AbsoluteFill style={{ backdropFilter: `blur(${px(40)}px) brightness(0.45)` }} />
      <AbsoluteFill style={{ background: `radial-gradient(ellipse 80% 45% at 50% 45%, color-mix(in srgb, ${MARCA.color1} 45%, transparent), transparent 75%)`, transform: `scale(${1 + t * 0.03})` }} />
      <div style={{ position: 'absolute', left: px(120), right: px(120), top: px(250), height: px(1220), display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: px(90), textAlign: 'center' }}>
        {(MARCA.logo || MARCA.nombre) && <div style={enter(0.15)}><LogoFull height={px(150)} style={{ maxWidth: px(820), objectFit: 'contain' }} /></div>}
        {palabras.length > 0 && (
          <div style={{ fontSize: px(74), fontWeight: 800, lineHeight: 1.18 }}>
            {palabras.map((w, i) => <span key={i} style={{ display: 'inline-block', marginRight: '0.26em', ...enter(0.9 + i * paso) }}>{w}</span>)}
          </div>
        )}
        {MARCA.web && (
          <div style={{ padding: `${px(28)}px ${px(64)}px`, borderRadius: 999, background: MARCA.color2, color: '#0b0f19', fontSize: px(48), fontWeight: 800, ...enter(3.4) }}>{MARCA.web}</div>
        )}
      </div>
      {audio && <Audio src={audio} />}
    </AbsoluteFill>
  );
};
