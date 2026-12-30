/**
 * Estilo Minimalista (§18 del playbook): fondo negro, un punto de luz y líneas finas. Nada más.
 *   <FondoNegro />                         negro con un polvo de estrellas muy tenue
 *   <PuntoLuz x y tam? />                  el punto blanco con halo (la protagonista del estilo)
 *   <Escalones desde? pasos? />            el punto baja una escalera de líneas en perspectiva
 *   <Flujo nodos={[{x,y,nombre}]} desde? /> los puntos se conectan con líneas y cada uno lleva su nombre
 *   <Curva datos={[12,14,19,33,48]} etiquetas titulo sufijo? />   el punto dibuja la gráfica con los números
 * Todo en blanco sobre negro; el único color permitido es el verde del resultado (#4ade80).
 */
import React from 'react';
import { AbsoluteFill, Easing, interpolate, spring, useCurrentFrame, useVideoConfig } from 'remotion';
import { FONT } from '../common';

const clamp = { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' } as const;
export const MONO = 'Consolas, "Cascadia Mono", monospace';

export const FondoNegro: React.FC = () => {
  const f = useCurrentFrame();
  return (
    <AbsoluteFill style={{ background: '#000' }}>
      {Array.from({ length: 50 }, (_, k) => (
        <div key={k} style={{ position: 'absolute', left: (k * 137) % 720, top: (k * 271) % 1280, width: 2, height: 2, borderRadius: 1, background: `rgba(255,255,255,${0.12 + 0.12 * Math.sin(f / 10 + k)})` }} />
      ))}
    </AbsoluteFill>
  );
};

export const PuntoLuz: React.FC<{ x: number; y: number; tam?: number }> = ({ x, y, tam = 26 }) => (
  <div style={{ position: 'absolute', left: x - tam / 2, top: y - tam / 2, width: tam, height: tam, borderRadius: '50%', background: 'white', boxShadow: `0 0 ${tam * 1.1}px ${tam / 3}px rgba(255,255,255,0.65)` }} />
);

/** El punto baja una escalera de líneas que se abren hacia abajo; cada escalón se ilumina al tocarlo. */
export const Escalones: React.FC<{ desde?: number; pasos?: number; arriba?: number; abajo?: number }> = ({ desde = 0, pasos = 14, arriba = 430, abajo = 1190 }) => {
  const f = useCurrentFrame() - desde;
  const ys = Array.from({ length: pasos }, (_, i) => arriba + (abajo - arriba) * Math.pow(i / (pasos - 1), 1.6));
  const ritmo = 5;
  const i = Math.max(0, Math.min(pasos - 1, Math.floor(f / ritmo)));
  const t = (Math.max(0, f) % ritmo) / ritmo;
  const y = ys[i] - 26 + (i + 1 < pasos && f < pasos * ritmo ? (ys[i + 1] - ys[i]) * t - Math.sin(t * Math.PI) * 18 : 0);
  return (
    <AbsoluteFill>
      {ys.map((yy, k) => {
        const w = 120 + (yy - arriba) * 0.75;
        const luz = k === i ? 1 : k < i ? 0.45 : 0.28;
        return <div key={k} style={{ position: 'absolute', left: 360 - w / 2, top: yy, width: w, height: 2, background: `rgba(255,255,255,${luz})`, boxShadow: k === i ? '0 0 14px white' : undefined }} />;
      })}
      <PuntoLuz x={360} y={y + 14} tam={28} />
    </AbsoluteFill>
  );
};

/** Los puntos aparecen desde el centro, se conectan en orden con líneas finas y muestran su nombre. */
export const Flujo: React.FC<{ nodos: { x: number; y: number; nombre?: string }[]; desde?: number; cerrado?: boolean }> = ({ nodos, desde = 0, cerrado }) => {
  const f = useCurrentFrame() - desde;
  const { fps } = useVideoConfig();
  const s = spring({ frame: f, fps, config: { damping: 14 } });
  const pares = nodos.slice(0, cerrado ? nodos.length : nodos.length - 1).map((_, k) => [k, (k + 1) % nodos.length]);
  return (
    <AbsoluteFill>
      <svg width={720} height={1280} style={{ position: 'absolute' }}>
        {pares.map(([a, b], k) => {
          const p = interpolate(f, [12 + k * 6, 28 + k * 6], [0, 1], clamp);
          return <line key={k} x1={nodos[a].x} y1={nodos[a].y} x2={nodos[a].x + (nodos[b].x - nodos[a].x) * p} y2={nodos[a].y + (nodos[b].y - nodos[a].y) * p} stroke="rgba(255,255,255,0.6)" strokeWidth={2} />;
        })}
      </svg>
      {nodos.map((n, k) => {
        const x = 360 + (n.x - 360) * s;
        const y = 640 + (n.y - 640) * s;
        return (
          <React.Fragment key={k}>
            <PuntoLuz x={x} y={y} />
            {n.nombre && <div style={{ position: 'absolute', left: x - 120, width: 240, top: y + 26, textAlign: 'center', fontFamily: MONO, fontSize: 24, color: 'rgba(255,255,255,0.78)', opacity: interpolate(f, [28, 38], [0, 1], clamp) }}>{n.nombre}</div>}
          </React.Fragment>
        );
      })}
    </AbsoluteFill>
  );
};

/** El punto dibuja la curva por los datos; arriba, el título y el número que va subiendo; al final, el resultado. */
export const Curva: React.FC<{ datos: number[]; etiquetas?: string[]; titulo?: string; resultado?: string; desde?: number; dura?: number }> = ({ datos, etiquetas = [], titulo, resultado, desde = 10, dura = 100 }) => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  const max = Math.max(...datos) * 1.05;
  const paso = 500 / Math.max(1, datos.length - 1);
  const pts = datos.map((v, i) => [110 + i * paso, 1010 - (v / max) * 620] as const);
  const d = pts.reduce((acc, [x, y], i) => {
    if (i === 0) return `M${x} ${y}`;
    const [px, py] = pts[i - 1];
    const mx = (px + x) / 2;
    return `${acc} C${mx} ${py} ${mx} ${y} ${x} ${y}`;
  }, '');
  const p = interpolate(f, [desde, desde + dura], [0, 1], { ...clamp, easing: Easing.inOut(Easing.quad) });
  const n = datos.length - 1;
  const idx = Math.min(n, Math.floor(p * n + 0.0001));
  const fr = p * n - idx;
  const sig = Math.min(idx + 1, n);
  const tx = pts[idx][0] + (pts[sig][0] - pts[idx][0]) * fr;
  const ty = pts[idx][1] + (pts[sig][1] - pts[idx][1]) * (fr * fr * (3 - 2 * fr));
  const valor = Math.round(datos[idx] + (datos[sig] - datos[idx]) * fr);
  const fin = spring({ frame: f - desde - dura - 2, fps, config: { damping: 12 } });
  return (
    <AbsoluteFill>
      <svg width={720} height={1280} style={{ position: 'absolute' }}>
        <path d={d} pathLength={1} stroke="white" strokeWidth={4} fill="none" strokeDasharray="1" strokeDashoffset={1 - p} style={{ filter: 'drop-shadow(0 0 6px rgba(255,255,255,0.7))' }} />
        {pts.map(([x], i) => etiquetas[i] && <text key={i} x={x} y={1060} fill="rgba(255,255,255,0.5)" fontFamily={MONO} fontSize={20} textAnchor="middle" opacity={p * n >= i - 0.1 ? 1 : 0}>{etiquetas[i]}</text>)}
      </svg>
      <PuntoLuz x={tx} y={ty} />
      <div style={{ position: 'absolute', left: 0, right: 0, top: 190, textAlign: 'center', fontFamily: FONT, color: 'white' }}>
        {titulo && <div style={{ fontSize: 26, opacity: 0.6, fontFamily: MONO }}>{titulo}</div>}
        <div style={{ fontSize: 110, fontWeight: 800, lineHeight: 1.1 }}>{valor}</div>
        {resultado && <div style={{ fontSize: 40, fontWeight: 800, color: '#4ade80', transform: `scale(${fin})` }}>{resultado}</div>}
      </div>
    </AbsoluteFill>
  );
};
