/**
 * Formato Explicador isométrico (§15 del playbook): una maqueta isométrica que crece capítulo a capítulo.
 * Sin imágenes ni 3D: todo es SVG, así que se ve nítido y renderiza rápido.
 *
 * Todo se dibuja en un lienzo de 1080×1920 que se ajusta solo al escenario (720×1280). El mundo se
 * mide en unidades de suelo (x, y) y altura (z); 1 unidad ≈ 46 px a zoom 1.
 *
 *   <Maqueta camara={[...]}> ...piezas del mundo... </Maqueta>   fondo, suelo, cámara que se mueve
 *   <Caja/>  <Persona/>  <Gente/>  <Camino/>  <Chip/>             piezas del mundo (dentro de Maqueta)
 *   <Cabecera/>  <Leyenda/>                                       textos fijos encima (fuera de Maqueta)
 *
 * La maqueta es UN componente que dura todo el video (cuadros contados desde su inicio). En Root.tsx
 * cada escena del guion es un tramo de ese mismo componente, con cortes secos (sin transición), así la
 * cámara y los puntos de luz siguen sin saltos y cada escena conserva su toma de voz:
 *   { id: 'e1', s: 5.2, C: tramo(Explicador, STARTS_DE_e1) }, { id: 'e2', s: 6.0, C: tramo(Explicador, …) } …
 */
import React from 'react';
import { AbsoluteFill, Easing, Sequence, interpolate, spring, useCurrentFrame, useVideoConfig } from 'remotion';
import { FONT, H, LogoFull, W, useSafeTop } from '../common';

export const ISO = {
  rojo: '#ff4d6d',
  verde: '#3ddc97',
  morado: '#7c6cff',
  teal: '#2ec4d6',
  ambar: '#ffb547',
  rosa: '#ff6fb5',
  azul: '#5eb8ff',
  gris: '#8b93a7',
  fondo: '#080b14',
  texto: '#c9cfdd',
} as const;

const U = 46;
const LW = 1080;
const LH = 1920;
const K = W / LW;
const C30 = Math.cos(Math.PI / 6);
export type P3 = [number, number, number?];
const clamp = { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' } as const;

/** Punto del mundo (x, y, z) a px del lienzo 1080 (antes de la cámara). */
export const iso = ([x, y, z = 0]: P3): [number, number] => [(x - y) * C30 * U, (x + y) * 0.5 * U - z * U];
const pts = (ps: P3[]) => ps.map((p) => iso(p).join(',')).join(' ');

/** La escena que muestra el componente `C` desde su cuadro `desde`: dentro, useCurrentFrame cuenta desde el inicio de C. */
export const tramo = (C: React.FC, desde: number): React.FC => () => (
  <Sequence from={-desde}>
    <C />
  </Sequence>
);

/** 0 → 1 con rebote desde el cuadro `desde`: para que algo caiga, crezca o aparezca. */
export const useEntra = (desde: number, damping = 13) => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  return spring({ frame: f - desde, fps, config: { damping } });
};

/** Capa de 1080×1920 ajustada al escenario de 720×1280. */
const Lienzo: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <div style={{ position: 'absolute', left: 0, top: 0, width: LW, height: LH, transform: `scale(${K})`, transformOrigin: '0 0', fontFamily: FONT }}>{children}</div>
);

/** Una toma de cámara: en el cuadro `f` mira al punto (x, y) del mundo con `zoom`; `pantallaY` es dónde queda ese punto (px de 1080). */
export interface Toma { f: number; x: number; y: number; zoom: number; pantallaY?: number }

/** Fondo, suelo con cuadrícula y la cámara que pasa de toma en toma (con suavizado). */
export const Maqueta: React.FC<{ camara: Toma[]; children: React.ReactNode }> = ({ camara, children }) => {
  const f = useCurrentFrame();
  const ks = camara.map((t) => t.f);
  const at = (v: (t: Toma) => number) => (camara.length > 1 ? interpolate(f, ks, camara.map(v), { ...clamp, easing: Easing.inOut(Easing.cubic) }) : v(camara[0]));
  const [fx, fy] = iso([at((t) => t.x), at((t) => t.y)]);
  const zoom = at((t) => t.zoom);
  const sy = at((t) => t.pantallaY ?? 1180);
  return (
    <AbsoluteFill style={{ background: `radial-gradient(circle at 50% 55%, #161c2e, ${ISO.fondo} 75%)` }}>
      <Lienzo>
        <svg width={LW} height={LH} style={{ position: 'absolute' }}>
          <defs>
            <filter id="iso-blur" x="-50%" y="-50%" width="200%" height="200%">
              <feGaussianBlur stdDeviation={8} />
            </filter>
          </defs>
          <g transform={`translate(${LW / 2},${sy}) scale(${zoom}) translate(${-fx},${-fy})`}>
            {Array.from({ length: 31 }, (_, i) => {
              const a = iso([i - 8, -8]), b = iso([i - 8, 22]), c = iso([-8, i - 8]), d = iso([22, i - 8]);
              return (
                <g key={i} stroke="#1a2033" strokeWidth={1.5}>
                  <line x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} />
                  <line x1={c[0]} y1={c[1]} x2={d[0]} y2={d[1]} />
                </g>
              );
            })}
            {children}
          </g>
        </svg>
        {/* oscurece arriba (donde va la Cabecera) y abajo */}
        <div style={{ position: 'absolute', inset: 0, background: `linear-gradient(${ISO.fondo} 0%, ${ISO.fondo}cc 30%, transparent 44%, transparent 80%, ${ISO.fondo} 100%)` }} />
      </Lienzo>
    </AbsoluteFill>
  );
};

/**
 * Edificio o bloque: caras sombreadas del `color` y un halo en el suelo. `sube` lo levanta (úsalo con
 * useEntra para que caiga: sube={(1 - e) * 6}); `texto` va pintado encima (p. ej. «IA»).
 */
export const Caja: React.FC<{ x: number; y: number; w?: number; d?: number; h?: number; color: string; brillo?: number; sube?: number; rayas?: boolean; texto?: string; opacity?: number }> = ({
  x, y, w = 2, d = 2, h = 1.6, color, brillo = 0.7, sube = 0, rayas = true, texto, opacity = 1,
}) => {
  const z = sube;
  const top = pts([[x, y, z + h], [x + w, y, z + h], [x + w, y + d, z + h], [x, y + d, z + h]]);
  const izq = pts([[x, y + d, z], [x + w, y + d, z], [x + w, y + d, z + h], [x, y + d, z + h]]);
  const der = pts([[x + w, y, z], [x + w, y + d, z], [x + w, y + d, z + h], [x + w, y, z + h]]);
  const suelo = pts([[x - 0.35, y - 0.35], [x + w + 0.35, y - 0.35], [x + w + 0.35, y + d + 0.35], [x - 0.35, y + d + 0.35]]);
  const [tx, ty] = iso([x + w / 2, y + d / 2, z + h]);
  return (
    <g opacity={opacity}>
      <polygon points={suelo} fill={color} opacity={0.16 * brillo} stroke={color} strokeOpacity={0.7 * brillo} strokeWidth={2} />
      <polygon points={suelo} fill="none" stroke={color} strokeWidth={6} opacity={0.5 * brillo} filter="url(#iso-blur)" />
      <polygon points={izq} fill="#2a3044" />
      <polygon points={der} fill="#1b2031" />
      <polygon points={izq} fill={color} opacity={0.32} />
      <polygon points={der} fill={color} opacity={0.18} />
      {rayas &&
        [0.25, 0.45, 0.65].map((t) => {
          const zz = z + h * (1 - t);
          const [a, b] = [iso([x + 0.2, y + d, zz]), iso([x + w - 0.2, y + d, zz])];
          return <line key={t} x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} stroke="#0b0f1a" strokeWidth={5} strokeLinecap="round" opacity={0.55} />;
        })}
      <polygon points={top} fill="#3a4157" />
      <polygon points={top} fill={color} opacity={0.55} />
      <polygon points={top} fill="none" stroke="white" strokeOpacity={0.35} strokeWidth={1.5} />
      {texto && (
        <text transform={`matrix(${C30},0.5,${-C30},0.5,${tx},${ty})`} textAnchor="middle" dominantBaseline="central" fontFamily={FONT} fontWeight={900} fontSize={Math.min(w, d) * 28} fill="white">
          {texto}
        </text>
      )}
    </g>
  );
};

/** Una persona (cuerpo del `color` y cabeza); `salto` en unidades la levanta. */
export const Persona: React.FC<{ x: number; y: number; color: string; salto?: number; opacity?: number }> = ({ x, y, color, salto = 0, opacity = 1 }) => {
  const [sx, sy] = iso([x, y, salto]);
  return (
    <g transform={`translate(${sx},${sy})`} opacity={opacity}>
      <ellipse cx={0} cy={2} rx={13} ry={6} fill="black" opacity={0.35} />
      <rect x={-12} y={-30} width={24} height={30} rx={11} fill={color} />
      <circle cx={0} cy={-40} r={10} fill="#f3c9a8" />
      <path d="M-10,-43 a10,10 0 0 1 20,0 z" fill="#3b2a24" />
    </g>
  );
};

const COLORES_GENTE = ['#f78c6b', '#5eb8ff', '#ffd166', '#9b8cff', '#06d6a0', '#ef476f'];

/** Un grupo de `n` personas en una cuadrícula desde (x, y), dando saltitos (vivas). */
export const Gente: React.FC<{ x: number; y: number; n?: number; columnas?: number; opacity?: number }> = ({ x, y, n = 9, columnas = 3, opacity = 1 }) => {
  const f = useCurrentFrame();
  return (
    <g opacity={opacity}>
      {Array.from({ length: n }, (_, i) => {
        const c = i % columnas, r = Math.floor(i / columnas);
        return <Persona key={i} x={x + c + (r % 2) * 0.3} y={y + r * 1.05 + (c % 2) * 0.25} color={COLORES_GENTE[i % COLORES_GENTE.length]} salto={Math.max(0, Math.sin((f + i * 9) / 6)) * 0.12} />;
      })}
    </g>
  );
};

const largo = (ps: P3[]) => ps.slice(1).reduce((s, p, i) => s + Math.hypot(p[0] - ps[i][0], p[1] - ps[i][1]), 0);
const puntoEn = (ps: P3[], t: number): P3 => {
  let rest = t * largo(ps);
  for (let i = 1; i < ps.length; i++) {
    const seg = Math.hypot(ps[i][0] - ps[i - 1][0], ps[i][1] - ps[i - 1][1]);
    if (rest <= seg) {
      const k = seg ? rest / seg : 0;
      return [ps[i - 1][0] + (ps[i][0] - ps[i - 1][0]) * k, ps[i - 1][1] + (ps[i][1] - ps[i - 1][1]) * k];
    }
    rest -= seg;
  }
  return ps[ps.length - 1];
};

/**
 * Un camino en el suelo por los puntos `ps` (tramos rectos, mejor paralelos a x o y). Por él corren
 * puntos de luz del `color`: `flujo` 0 → 1 es cuántos (0,25 = uno de cada cuatro: poco tráfico).
 * `visible` lo hace aparecer o irse.
 */
export const Camino: React.FC<{ ps: P3[]; color: string; flujo?: number; visible?: number; vel?: number }> = ({ ps, color, flujo = 1, visible = 1, vel = 0.11 }) => {
  const f = useCurrentFrame();
  const L = largo(ps);
  const n = Math.max(1, Math.floor(L / 0.55));
  const salto = Math.max(1, Math.round(1 / Math.max(flujo, 0.01)));
  const pista = pts(ps);
  if (visible <= 0) return null;
  return (
    <g opacity={visible}>
      <polyline points={pista} fill="none" stroke="#11151f" strokeWidth={34} strokeLinejoin="round" strokeLinecap="round" />
      <polyline points={pista} fill="none" stroke="#262c3d" strokeWidth={26} strokeLinejoin="round" strokeLinecap="round" />
      {Array.from({ length: n }, (_, i) => {
        if (i % salto) return null;
        const t = ((f * vel) / L + i / n) % 1;
        const op = Math.min(1, flujo * salto) * interpolate(t, [0, 0.06, 0.94, 1], [0, 1, 1, 0]);
        const [x, y] = iso(puntoEn(ps, t));
        return (
          <g key={i} opacity={op}>
            <circle cx={x} cy={y - 6} r={11} fill={color} opacity={0.35} filter="url(#iso-blur)" />
            <circle cx={x} cy={y - 6} r={6} fill={color} />
          </g>
        );
      })}
    </g>
  );
};

/** Etiqueta tipo chip anclada a un punto del mundo (el chip queda encima del punto). 1 a 3 palabras, en MAYÚSCULAS. */
export const Chip: React.FC<{ en: P3; texto: string; color: string; opacity?: number; grande?: boolean }> = ({ en, texto, color, opacity = 1, grande }) => {
  const [x, y] = iso(en);
  const fs = grande ? 26 : 21;
  const w = texto.length * fs * 0.64 + 28;
  if (opacity <= 0) return null;
  return (
    <g transform={`translate(${x},${y})`} opacity={opacity}>
      <rect x={-w / 2} y={-fs - 14} width={w} height={fs + 18} rx={9} fill={color} />
      <rect x={-w / 2} y={-fs - 14} width={w} height={fs + 18} rx={9} fill="none" stroke="white" strokeOpacity={0.4} />
      <text x={0} y={-11} textAnchor="middle" fontFamily={FONT} fontWeight={800} fontSize={fs} fill="#0b0f1a" letterSpacing={0.5}>
        {texto}
      </text>
    </g>
  );
};

export interface Capitulo { n: number; titulo: string; sub: string; color: string; desde: number; subColor?: string }
export interface Contador { titulo: string; valor: string; color?: string }

/**
 * Arriba, fija: marca, título del video, barra de capítulos, el capítulo actual (número, título y
 * subtítulo: rojo si es el problema, verde si es la solución) y hasta 2 contadores. Desde `final.desde`
 * muestra la frase de cierre en lugar del capítulo.
 */
export const Cabecera: React.FC<{ titulo: React.ReactNode; capitulos: Capitulo[]; contadores?: Contador[]; final?: { desde: number; texto: React.ReactNode } }> = ({ titulo, capitulos, contadores = [], final }) => {
  const f = useCurrentFrame();
  const top = useSafeTop(70, 230) / K;
  const cap = [...capitulos].reverse().find((c) => f >= c.desde) ?? capitulos[0];
  const enFinal = final && f >= final.desde;
  const entra = interpolate(f - cap.desde, [0, 10], [0, 1], clamp);
  return (
    <AbsoluteFill style={{ pointerEvents: 'none' }}>
      <Lienzo>
        <div style={{ position: 'absolute', left: 64, right: 64, top, color: 'white' }}>
          <div style={{ fontSize: 50, fontWeight: 900, letterSpacing: -0.5 }}>{titulo}</div>
          <div style={{ display: 'flex', gap: 8, marginTop: 14 }}>
            {capitulos.map((c, i) => {
              const fin = capitulos[i + 1]?.desde ?? final?.desde ?? c.desde + 150;
              return (
                <div key={c.n} style={{ flex: 1, height: 7, borderRadius: 4, background: '#232a3c', overflow: 'hidden' }}>
                  <div style={{ height: '100%', background: c.color, width: `${interpolate(f, [c.desde, fin], [0, 100], clamp)}%` }} />
                </div>
              );
            })}
          </div>
          {!enFinal ? (
            <div style={{ opacity: entra, transform: `translateY(${(1 - entra) * 16}px)` }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 16, marginTop: 40 }}>
                <span style={{ display: 'grid', placeItems: 'center', width: 58, height: 58, borderRadius: 12, background: cap.color, fontSize: 36, fontWeight: 900, color: '#0b0f1a' }}>{cap.n}</span>
                <span style={{ fontSize: 58, fontWeight: 900 }}>{cap.titulo}</span>
              </div>
              <div style={{ fontSize: 32, fontWeight: 700, color: cap.subColor ?? ISO.verde, marginTop: 14 }}>{cap.sub}</div>
              {contadores.length > 0 && (
                <div style={{ display: 'flex', gap: 14, marginTop: 26 }}>
                  {contadores.slice(0, 2).map((c) => (
                    <div key={c.titulo} style={{ flex: 1, display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '14px 20px', borderRadius: 14, border: '2px solid #2a3147', background: '#121725' }}>
                      <span style={{ fontSize: 20, fontWeight: 700, color: '#7d869c', letterSpacing: 1 }}>{c.titulo}</span>
                      <span style={{ fontSize: 34, fontWeight: 800, color: c.color ?? 'white', fontVariantNumeric: 'tabular-nums' }}>{c.valor}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ) : (
            <div style={{ marginTop: 40, fontSize: 54, fontWeight: 900, lineHeight: 1.1, opacity: interpolate(f, [final.desde, final.desde + 12], [0, 1], clamp) }}>{final.texto}</div>
          )}
        </div>
      </Lienzo>
    </AbsoluteFill>
  );
};

/** Abajo, desde `desde`: el resumen (máximo 4 filas) y el logo oficial. Va con la maqueta entera a la vista. */
export const Leyenda: React.FC<{ desde: number; items: { titulo: string; detalle: string; color: string }[] }> = ({ desde, items }) => {
  const f = useCurrentFrame();
  const alto = items.length * 84 + 110;
  const top = useSafeTop(H - 80 - alto * K, alto * K) / K;
  if (f < desde) return null;
  return (
    <AbsoluteFill style={{ pointerEvents: 'none' }}>
      <Lienzo>
        <div style={{ position: 'absolute', left: 64, right: 64, top }}>
          <div style={{ display: 'grid', gap: 14 }}>
            {items.map(({ titulo, detalle, color }, i) => {
              const o = interpolate(f, [desde + i * 6, desde + 12 + i * 6], [0, 1], clamp);
              return (
                <div key={titulo} style={{ opacity: o, transform: `translateY(${(1 - o) * 14}px)`, display: 'flex', alignItems: 'center', gap: 18, padding: '16px 22px', borderRadius: 16, background: '#121725', border: '2px solid #232a3c' }}>
                  <span style={{ width: 16, height: 16, borderRadius: 5, background: color, boxShadow: `0 0 16px ${color}` }} />
                  <span style={{ fontSize: 30, fontWeight: 800, color: 'white' }}>{titulo}</span>
                  <span style={{ fontSize: 24, color: ISO.gris, marginLeft: 'auto' }}>{detalle}</span>
                </div>
              );
            })}
          </div>
          <div style={{ display: 'flex', justifyContent: 'center', marginTop: 36, opacity: interpolate(f, [desde + 30, desde + 42], [0, 1], clamp) }}>
            <LogoFull height={84} on="dark" />
          </div>
        </div>
      </Lienzo>
    </AbsoluteFill>
  );
};
