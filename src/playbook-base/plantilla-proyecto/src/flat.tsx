import React from 'react';
import { Img, interpolate, spring, staticFile, useCurrentFrame, useVideoConfig } from 'remotion';
import { CYAN, FONT, MARCA } from './common';

export const clamp = { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' } as const;
export const NIGHT = 'radial-gradient(circle at 50% 35%, #1e2a5e 0%, #0b1530 60%, #050914 100%)';
/** Browser window frame. */
export const Browser: React.FC<{ width: number; children: React.ReactNode; url?: string }> = ({ width, children, url = MARCA.web }) => (
  <div style={{ width, borderRadius: 18, background: '#0f1b3d', boxShadow: '0 24px 60px rgba(0,0,0,0.5), 0 0 0 2px rgba(148,163,184,0.25)', overflow: 'hidden' }}>
    <div style={{ height: 38, display: 'flex', alignItems: 'center', gap: 8, padding: '0 14px', background: '#16244f' }}>
      {['#ef4444', '#f59e0b', '#22c55e'].map((c) => <div key={c} style={{ width: 11, height: 11, borderRadius: '50%', background: c }} />)}
      <div style={{ marginLeft: 10, flex: 1, height: 20, borderRadius: 10, background: 'rgba(255,255,255,0.1)', color: 'rgba(255,255,255,0.7)', fontFamily: FONT, fontSize: 12, lineHeight: '20px', paddingLeft: 10 }}>{url}</div>
    </div>
    <div style={{ padding: 0 }}>{children}</div>
  </div>
);

export const CameraIcon: React.FC<{ size: number; on: number }> = ({ size, on }) => (
  <svg width={size} height={size * 0.7} viewBox="0 0 100 70">
    <rect x="70" y="10" width="26" height="12" rx="3" fill="#94a3b8" />
    <rect x="4" y="14" width="74" height="40" rx="10" fill="#e2e8f0" />
    <circle cx="22" cy="34" r="13" fill="#0f172a" />
    <circle cx="22" cy="34" r="7" fill={`rgba(34,211,238,${0.35 + 0.65 * on})`} />
    <circle cx="66" cy="24" r="4" fill={on > 0.5 ? '#22d3ee' : '#475569'} />
  </svg>
);

export const Cloud: React.FC<{ size: number }> = ({ size }) => (
  <svg width={size} height={size * 0.65} viewBox="0 0 100 65">
    <path d="M25 60 Q5 60 5 44 Q5 28 22 28 Q26 8 48 8 Q68 8 74 26 Q95 26 95 44 Q95 60 76 60 Z" fill="#e2e8f0" opacity="0.9" />
  </svg>
);

/** The brand's mascot (its own image), bobbing. Nothing when the brand has none. */
export const Mascota: React.FC<{ size: number; delay?: number }> = ({ size, delay = 0 }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const s = spring({ frame: frame - delay, fps, config: { damping: 11 } });
  if (!MARCA.mascota) return null;
  return <Img src={staticFile('marca/mascota.png')} style={{ width: size, height: size, objectFit: 'contain', opacity: s, transform: `translateY(${Math.sin(frame * 0.18) * 5 + (1 - s) * 40}px) scale(${0.7 + 0.3 * s})` }} />;
};

/** Small step chip, lights up when active. */
export const Step: React.FC<{ n: number; label: string; active: number }> = ({ n, label, active }) => (
  <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '7px 14px 7px 8px', borderRadius: 999, fontFamily: FONT, fontSize: 19, fontWeight: 700, color: 'white', background: `rgba(34,211,238,${0.12 + 0.3 * active})`, border: `2px solid rgba(34,211,238,${0.3 + 0.7 * active})`, opacity: 0.45 + 0.55 * active, transform: `scale(${0.94 + 0.06 * active})` }}>
    <span style={{ width: 26, height: 26, borderRadius: '50%', background: active > 0.5 ? CYAN : 'rgba(255,255,255,0.2)', color: '#0b1530', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 15, fontWeight: 900 }}>{n}</span>
    {label}
  </div>
);

export const useEnter = (delay = 0) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  return spring({ frame: frame - delay, fps, config: { damping: 14 } });
};

export const lerp = (frame: number, a: number, b: number, from: number, to: number) => interpolate(frame, [a, b], [from, to], clamp);
