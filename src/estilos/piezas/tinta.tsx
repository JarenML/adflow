/**
 * Estilo Tinta (§30 del playbook): dibujo a tinta fina sobre papel cálido, fachadas de frente llenas de
 * detalle, figuras sin cara que caminan de verdad y una calle que pasa de la tarde a la noche (la tinta se
 * invierte y las ventanas se encienden). Todo se dibuja aquí: sin imágenes.
 *   <Hoja tau w? h?>…</Hoja>          el lienzo SVG: cielo del momento del día, tinta y papel del momento;
 *                                      los hijos son elementos SVG y heredan la tinta (currentColor)
 *   <Cielo tau w? h? />               degradado, sol bajando, estrellas y luna (va primero dentro de Hoja)
 *   <Calle y w? />                    vereda, sardinel y pista
 *   <Fachada x suelo ancho tau letrero acento? luz? cierra? pisos? />
 *                                      un local de barrio de frente: toldo, vitrina, puerta, letrero, piso
 *                                      de arriba; sus ventanas se encienden con la noche (luz: umbral 0–1) y,
 *                                      con cierra (un tau), baja la persiana y se apaga
 *   <Farol x suelo tau />             el poste de luz que se enciende
 *   <Caminante x0 suelo desde tau dir? escala? ropa? cabeza? lleva? para? />
 *                                      la figura que camina sin patinar (bombin | gorra | pelo | moño;
 *                                      lleva: maletin | bolsa | nada); para: frame en que se detiene
 *   <Letra texto x y desde tau tam? /> el texto escrito a mano en tinta (HTML, encima de Hoja)
 *   tiempo(frame, de, a, dur)         el tau del frame: 0 medianoche · 0.5 mediodía · 0.75 atardecer
 * Trazo, caminata y paleta portados de line-art-animation (JDhruv14, licencia MIT), en versión por frame.
 */
import React from 'react';
import { AbsoluteFill, interpolate, useCurrentFrame, useVideoConfig } from 'remotion';
import { loadFont } from '@remotion/google-fonts/Kalam';

export const MANO_TINTA = loadFont('normal', { weights: ['400', '700'], subsets: ['latin', 'latin-ext'] }).fontFamily;
const PEN = 1.35;
const PAPEL = { fill: 'var(--papel)' };
const sm = (e0: number, e1: number, x: number) => { const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0))); return t * t * (3 - 2 * t); };
const n2 = (n: number) => n.toFixed(2);
type V = [number, number];
const P2 = (p: readonly number[]) => `${n2(p[0])} ${n2(p[1])}`;

// --- Paleta del día (daynight.ts) -----------------------------------------------------------------
type RGB = [number, number, number];
type Ramp = [number, string][];
const toRGB = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)) as RGB;
const rgb = (c: RGB) => `rgb(${c.map((v) => Math.round(v)).join(',')})`;
const mix = (a: RGB, b: RGB, t: number) => a.map((v, i) => v + (b[i] - v) * t) as RGB;
const lum = (c: RGB) => (0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]) / 255;
const ramp = (keys: Ramp, u: number): RGB => {
  u = ((u % 1) + 1) % 1;
  let i = keys.length - 1;
  keys.forEach(([p], j) => { if (p <= u) i = j; });
  const [p0, c0] = keys[i], [p1, c1] = keys[(i + 1) % keys.length];
  const span = (i + 1 < keys.length ? p1 : p1 + 1) - p0;
  let x = u - p0; if (x < 0) x += 1;
  return mix(toRGB(c0), toRGB(c1), sm(0, 1, x / span));
};
const SKY_TOP: Ramp = [[0, '#0d1222'], [0.19, '#131a30'], [0.235, '#3d4066'], [0.27, '#cfd8e2'], [0.33, '#f3f2ee'], [0.5, '#f6f5f1'], [0.68, '#f3eee4'], [0.735, '#e3c6a6'], [0.762, '#5a5279'], [0.8, '#1b2140'], [0.86, '#0d1222']];
const SKY_BOTTOM: Ramp = [[0, '#1a2240'], [0.19, '#283050'], [0.235, '#d49884'], [0.27, '#f3d0b3'], [0.33, '#faf6ee'], [0.5, '#fcfbf7'], [0.68, '#f9efdc'], [0.735, '#f0a379'], [0.762, '#d47f68'], [0.8, '#383a60'], [0.86, '#1a2240']];
const PAPERS: Ramp = [[0, '#1a2036'], [0.19, '#1f263e'], [0.235, '#4a4561'], [0.27, '#ede4d8'], [0.33, '#fbf8f1'], [0.5, '#fdfcf8'], [0.68, '#faf4e8'], [0.735, '#f0dbc4'], [0.756, '#5d5571'], [0.8, '#262c48'], [0.86, '#1a2036']];
export const paleta = (tau: number) => {
  const top = ramp(SKY_TOP, tau), bottom = ramp(SKY_BOTTOM, tau), paper = ramp(PAPERS, tau);
  const L = lum(paper);
  const inkT = sm(0.56, 0.36, L);
  return { top, bottom, paper, inkT, ink: mix(toRGB('#1c1c1c'), toRGB('#efe6cf'), inkT), lamp: sm(0.78, 0.4, L), night: sm(0.42, 0.1, lum(top)) };
};
type Paleta = ReturnType<typeof paleta>;
/** Un color plano oscurecido hacia la noche, para que viva en la paleta invertida. */
export const deNoche = (c: string, P: Paleta, k = 0.55) => rgb(mix(toRGB(c), mix(toRGB(c), [12, 16, 30], 0.6), P.inkT * k));
export const tiempo = (frame: number, de: number, a: number, dur: number) => interpolate(frame, [0, dur], [de, a], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });

// --- Trazo (ink.ts) ---------------------------------------------------------------------------------
/** Extremidad: dos trazos abiertos a cada lado de una curva por las articulaciones, papel entre ellos. */
const Extremidad: React.FC<{ j: readonly V[]; ancho: number; corte?: [number, number]; relleno?: string }> = ({ j, ancho, corte = [0.4, 0.9], relleno }) => {
  const s = j[0], e = j[j.length - 1];
  let c: V = [(s[0] + e[0]) / 2, (s[1] + e[1]) / 2];
  if (j.length === 3) { const m = j[1]; c = [m[0] + 0.55 * (m[0] - c[0]), m[1] + 0.55 * (m[1] - c[1])]; }
  const P: V[] = Array.from({ length: 17 }, (_, i) => { const t = i / 16, u = 1 - t; return [u * u * s[0] + 2 * u * t * c[0] + t * t * e[0], u * u * s[1] + 2 * u * t * c[1] + t * t * e[1]]; });
  const half = (ancho - PEN) / 2;
  const lado = (g: number) => P.map((p, i): V => { const q = P[Math.min(16, i + 1)], o = P[Math.max(0, i - 1)]; const dx = q[0] - o[0], dy = q[1] - o[1], l = Math.hypot(dx, dy) || 1; return [p[0] - (dy / l) * half * g, p[1] + (dx / l) * half * g]; });
  const L = lado(1), R = lado(-1);
  const cut = (a: V[], gap: number) => a.slice(0, a.length - Math.round(gap * 2));
  return (
    <g>
      <path d={'M' + L.map(P2).join('L') + 'L' + R.slice().reverse().map(P2).join('L') + 'Z'} style={relleno ? { fill: relleno } : PAPEL} />
      <path d={'M' + cut(L, corte[0]).map(P2).join('L')} fill="none" stroke="currentColor" strokeWidth={PEN} strokeLinecap="round" />
      <path d={'M' + cut(R, corte[1]).map(P2).join('L')} fill="none" stroke="currentColor" strokeWidth={PEN} strokeLinecap="round" />
    </g>
  );
};
const zapato = (a: V, toe: number) => {
  const r = (toe * Math.PI) / 180, c = Math.cos(r), s = Math.sin(r);
  const S = (x: number, y: number): V => [a[0] + x * c - y * s, a[1] + x * s + y * c];
  return `M${P2(S(-1.6, -0.6))} L${P2(S(4.6, -0.2))} Q${P2(S(6.6, 0.4))} ${P2(S(5.6, 1.6))} L${P2(S(-1.4, 1.5))} Q${P2(S(-2.2, 0.5))} ${P2(S(-1.6, -0.6))}Z`;
};

// --- Caminata (gait.ts, preset walk) ------------------------------------------------------------------
const G = { period: 1.0, duty: 0.62, stride: 24, lift: 3.4, heelOff: 15, thigh: 23, shin: 23, ankleY: 118.4, ground: 120, toe: 4.2 };
const SPEED = G.stride / (G.duty * G.period);
const minJerk = (s: number) => s * s * s * (10 - 15 * s + 6 * s * s);
const rodilla = (hip: V, ank: V): V => {
  const dx = ank[0] - hip[0], dy = ank[1] - hip[1];
  const d = Math.min(Math.hypot(dx, dy), G.thigh + G.shin - 0.01), th = Math.atan2(dy, dx);
  const al = Math.acos(Math.max(-1, Math.min(1, (G.thigh ** 2 + d * d - G.shin ** 2) / (2 * G.thigh * d))));
  const c1: V = [hip[0] + G.thigh * Math.cos(th - al), hip[1] + G.thigh * Math.sin(th - al)];
  const c2: V = [hip[0] + G.thigh * Math.cos(th + al), hip[1] + G.thigh * Math.sin(th + al)];
  return c1[0] > c2[0] ? c1 : c2;
};
const pie = (u: number) => {
  u = ((u % 1) + 1) % 1;
  if (u < G.duty) {
    const x = 40 + G.stride / 2 - (G.stride * u) / G.duty;
    const peel = sm(G.duty - 0.14, G.duty, u), th = (G.heelOff * peel * Math.PI) / 180;
    const ox = -G.toe, oy = G.ankleY - G.ground;
    return { ankle: [x + G.toe + ox * Math.cos(th) - oy * Math.sin(th), G.ground + ox * Math.sin(th) + oy * Math.cos(th)] as V, pitch: G.heelOff * peel, stance: true };
  }
  const s = (u - G.duty) / (1 - G.duty);
  return { ankle: [40 - G.stride / 2 + G.stride * minJerk(s), G.ankleY - G.lift * Math.pow(Math.sin(Math.PI * s), 1.2)] as V, pitch: G.heelOff * Math.pow(1 - sm(0, 0.55, s), 1.4), stance: false };
};
const pose = (phase: number, go: number) => {
  const reach = (G.thigh + G.shin) * 0.983, rest = G.ankleY - reach;
  const raw = [pie(phase), pie(phase + 0.5)].map((fo, i) => {
    if (go >= 1) return fo;
    const r = 40 + (i ? -2 : 2);
    return { ankle: [r + (fo.ankle[0] - r) * go, G.ankleY + (fo.ankle[1] - G.ankleY) * go] as V, pitch: fo.pitch * go, stance: true };
  });
  let hy = rest;
  for (const fo of raw) if (fo.stance) hy = Math.max(hy, fo.ankle[1] - Math.sqrt(Math.max(1, reach * reach - (fo.ankle[0] - 40) ** 2)));
  const hip: V = [40, hy];
  const feet = raw.map((fo) => ({ ...fo, knee: rodilla(hip, fo.ankle) }));
  return { hip, feet, front: feet[0].ankle[0] >= feet[1].ankle[0] ? 0 : 1, bob: hy - rest };
};

/** La caminata por frame (cadera, rodillas, tobillos en espacio de figura: pies en y = 120, ~95 de alto) y su velocidad, para otros estilos (Silueta). */
export const caminata = pose;
export const VELOCIDAD_PASO = SPEED;

// --- Piezas ------------------------------------------------------------------------------------------
export const Hoja: React.FC<{ tau: number; w?: number; h?: number; children: React.ReactNode }> = ({ tau, w = 720, h = 1280, children }) => {
  const P = paleta(tau);
  return (
    <AbsoluteFill>
      <svg viewBox={`0 0 ${w} ${h}`} width="100%" height="100%" style={{ color: rgb(P.ink), ['--papel' as string]: rgb(P.paper) } as React.CSSProperties}>
        <defs>
          <filter id="tinta" filterUnits="userSpaceOnUse" x={0} y={0} width={w} height={h}>
            <feTurbulence type="fractalNoise" baseFrequency="0.35" numOctaves={1} seed={7} result="n" />
            <feDisplacementMap in="SourceGraphic" in2="n" scale={1.4} xChannelSelector="R" yChannelSelector="G" result="d" />
            <feGaussianBlur in="d" stdDeviation={0.25} />
          </filter>
          <radialGradient id="tinta-luz"><stop offset="0" stopColor="#ffd98a" stopOpacity={0.85} /><stop offset="1" stopColor="#ffb347" stopOpacity={0} /></radialGradient>
        </defs>
        {children}
      </svg>
    </AbsoluteFill>
  );
};

export const Cielo: React.FC<{ tau: number; w?: number; h?: number }> = ({ tau, w = 720, h = 1280 }) => {
  const P = paleta(tau);
  const f = useCurrentFrame();
  const solY = interpolate(tau, [0.6, 0.76], [h * 0.25, h * 0.5], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
  return (
    <g>
      <defs><linearGradient id="tinta-cielo" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={rgb(P.top)} /><stop offset="1" stopColor={rgb(P.bottom)} /></linearGradient></defs>
      <rect width={w} height={h} fill="url(#tinta-cielo)" />
      {Array.from({ length: 40 }, (_, i) => {
        const x = (i * 137.5) % w, y = ((i * 89.3) % (h * 0.45)) + 20;
        return <circle key={i} cx={x} cy={y} r={i % 5 ? 1.1 : 1.8} fill="#efe6cf" opacity={P.night * (0.5 + 0.5 * Math.sin(f / 9 + i))} />;
      })}
      <circle cx={w * 0.78} cy={solY} r={30} fill="#e9a46a" stroke="currentColor" strokeWidth={1.6} opacity={1 - P.night} />
      <g opacity={P.night} transform={`translate(${w * 0.84} ${h * 0.24})`}>
        <circle r={60} fill="url(#tinta-luz)" opacity={0.35} />
        <path d="M0 -22 A22 22 0 0 0 0 22 A13 22 0 0 1 0 -22 Z" fill="#efe6cf" />
      </g>
      {[0, 1, 2].map((i) => <path key={i} d={`M${60 + i * 210} ${h * 0.2 + i * 30} q 30 -10 60 0 t 60 0`} fill="none" stroke="currentColor" strokeWidth={1} opacity={0.5 * (1 - P.night)} transform={`translate(${(f * 0.3) % 40} 0)`} />)}
    </g>
  );
};

export const Calle: React.FC<{ y: number; w?: number }> = ({ y, w = 720 }) => (
  <g filter="url(#tinta)" fill="none" stroke="currentColor" strokeLinecap="round">
    <rect x={0} y={y} width={w} height={2000} style={PAPEL} stroke="none" />
    <path d={`M0 ${y + 70} H${w}`} strokeWidth={1.4} />
    <path d={Array.from({ length: 24 }, (_, i) => `M${(i * 97) % w} ${y + 90 + (i % 4) * 26} h${14 + (i % 3) * 8}`).join(' ')} strokeWidth={1} opacity={0.5} />
    <path d={`M0 ${y} H${w} M0 ${y + 14} H${w}`} strokeWidth={2} />
    <path d={Array.from({ length: 13 }, (_, i) => `M${i * 60 + 20} ${y} v14`).join(' ')} strokeWidth={1} />
    <path d={Array.from({ length: 8 }, (_, i) => `M${i * 100 + 30} ${y + 38} h40`).join(' ')} strokeWidth={1} opacity={0.6} />
  </g>
);

const Luz: React.FC<{ x: number; y: number; r: number; o: number }> = ({ x, y, r, o }) => (o > 0.01 ? <ellipse cx={x} cy={y} rx={r} ry={r * 0.8} fill="url(#tinta-luz)" opacity={o} style={{ mixBlendMode: 'screen' }} /> : null);

export const Fachada: React.FC<{ x: number; suelo: number; ancho: number; tau: number; letrero: string; acento?: string; luz?: number; cierra?: number; pisos?: 1 | 2 }> = ({ x, suelo, ancho: w, tau, letrero, acento = '#b3412d', luz = 0.55, cierra, pisos = 2 }) => {
  const P = paleta(tau);
  const cerrado = cierra === undefined ? 0 : sm(cierra, cierra + 0.025, tau);
  const on = sm(luz - 0.15, luz, P.lamp) * (1 - cerrado);
  const h1 = 210, h2 = 150, top = suelo - h1 - (pisos === 2 ? h2 : 0) - 26;
  const vit = { x: x + 16, y: suelo - h1 + 70, w: w * 0.58, h: h1 - 84 };
  const pu = { x: x + w * 0.66 + 8, y: suelo - h1 + 56, w: w * 0.26, h: h1 - 56 };
  const tono = deNoche(acento, P);
  const calido = `rgba(255,205,120,${on})`;
  const ond = Array.from({ length: 7 }, (_, i) => `Q${n2(vit.x - 6 + (i + 0.5) * ((vit.w + 12) / 7))} ${suelo - h1 + 66} ${n2(vit.x - 6 + (i + 1) * ((vit.w + 12) / 7))} ${suelo - h1 + 56}`).join(' ');
  return (
    <g>
      <g filter="url(#tinta)" stroke="currentColor" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round">
        {/* cuerpo y cornisa */}
        <rect x={x} y={top + 26} width={w} height={suelo - top - 26} style={PAPEL} />
        <path d={`M${x - 6} ${top + 26} H${x + w + 6} V${top + 14} H${x - 6} Z`} style={PAPEL} />
        <path d={`M${x + 4} ${top + 14} V${top} H${x + w - 4} V${top + 14}`} style={PAPEL} />
        <path d={Array.from({ length: Math.floor(w / 14) }, (_, i) => `M${x + 10 + i * 14} ${top + 18} v6`).join(' ')} strokeWidth={1} fill="none" />
        {/* piso de arriba */}
        {pisos === 2 && [0, 1].map((k) => {
          const wx = x + w * (k ? 0.58 : 0.14), wy = top + 52, ww = w * 0.28, wh = 86;
          const enc = sm(luz - 0.1 + k * 0.08, luz + k * 0.08, P.lamp) * (1 - cerrado * 0.7);
          return (
            <g key={k}>
              <rect x={wx} y={wy} width={ww} height={wh} style={{ fill: `rgba(255,205,120,${enc})` }} />
              <rect x={wx} y={wy} width={ww} height={wh} fill="none" />
              <path d={`M${wx + ww / 2} ${wy} V${wy + wh} M${wx} ${wy + wh * 0.45} H${wx + ww}`} strokeWidth={1.2} fill="none" />
              <path d={`M${wx - 6} ${wy + wh} H${wx + ww + 6} V${wy + wh + 7} H${wx - 6} Z`} style={PAPEL} />
              {k === 0 && <path d={`M${wx + 8} ${wy + wh} q4 -16 10 -2 q6 -18 10 0 q6 -12 8 2`} fill="none" strokeWidth={1.4} />}
            </g>
          );
        })}
        {pisos === 2 && <path d={`M${x} ${suelo - h1} H${x + w}`} fill="none" />}
        {/* letrero */}
        <rect x={x + 14} y={suelo - h1 + 10} width={w - 28} height={34} rx={3} style={PAPEL} />
        {/* vitrina y puerta */}
        <rect x={vit.x} y={vit.y} width={vit.w} height={vit.h} style={{ fill: on > 0 ? calido : 'var(--papel)' }} />
        <rect x={vit.x} y={vit.y} width={vit.w} height={vit.h} fill="none" />
        <path d={`M${vit.x + vit.w / 3} ${vit.y} V${vit.y + vit.h} M${vit.x + (2 * vit.w) / 3} ${vit.y} V${vit.y + vit.h} M${vit.x} ${vit.y + vit.h - 34} H${vit.x + vit.w}`} strokeWidth={1.1} fill="none" />
        {[0.18, 0.5, 0.82].map((k, i) => <path key={i} d={`M${vit.x + vit.w * k - 12} ${vit.y + vit.h - 34} q12 -26 24 0`} strokeWidth={1.3} style={PAPEL} />)}
        <rect x={pu.x} y={pu.y} width={pu.w} height={pu.h} style={{ fill: on > 0 ? calido : 'var(--papel)' }} />
        <rect x={pu.x} y={pu.y} width={pu.w} height={pu.h} fill="none" />
        <path d={`M${pu.x + 8} ${pu.y + 10} h${pu.w - 16} v${pu.h * 0.45} h-${pu.w - 16} Z`} strokeWidth={1.1} fill="none" />
        <circle cx={pu.x + pu.w - 9} cy={pu.y + pu.h * 0.6} r={2} fill="currentColor" />
        {/* toldo: franjas del color de acento y borde ondulado */}
        <path d={`M${vit.x - 6} ${suelo - h1 + 56} ${ond} L${vit.x + vit.w + 6} ${suelo - h1 + 44} L${vit.x - 6} ${suelo - h1 + 44} Z`} style={{ fill: tono }} />
        <path d={Array.from({ length: 6 }, (_, i) => `M${n2(vit.x - 6 + (i + 1) * ((vit.w + 12) / 7))} ${suelo - h1 + 44} v12`).join(' ')} strokeWidth={1.1} fill="none" />
        {/* persiana que baja al cerrar */}
        {cerrado > 0 && (
          <g>
            <rect x={vit.x - 2} y={pu.y - 2} width={pu.x + pu.w - vit.x + 4} height={(suelo - pu.y + 2) * cerrado} style={PAPEL} />
            <path d={Array.from({ length: Math.floor(((suelo - pu.y) * cerrado) / 9) }, (_, i) => `M${vit.x} ${pu.y + 6 + i * 9} H${pu.x + pu.w}`).join(' ')} strokeWidth={1} fill="none" />
          </g>
        )}
        <path d={`M${x + w - 8} ${top + 26} V${suelo}`} strokeWidth={1.2} fill="none" />
      </g>
      <text x={x + w / 2} y={suelo - h1 + 35} textAnchor="middle" fontFamily={MANO_TINTA} fontWeight={700} fontSize={22} fill="currentColor">{letrero}</text>
      <Luz x={vit.x + vit.w / 2} y={vit.y + vit.h / 2} r={vit.w * 0.75} o={on * 0.7} />
      <Luz x={pu.x + pu.w / 2} y={suelo - 10} r={pu.w * 1.2} o={on * 0.5} />
    </g>
  );
};

export const Farol: React.FC<{ x: number; suelo: number; tau: number; alto?: number }> = ({ x, suelo, tau, alto = 300 }) => {
  const on = sm(0.45, 0.6, paleta(tau).lamp);
  const y = suelo - alto;
  return (
    <g>
      <g filter="url(#tinta)" stroke="currentColor" strokeWidth={2} strokeLinejoin="round">
        <path d={`M${x - 4} ${suelo} L${x - 2} ${y} L${x + 2} ${y} L${x + 4} ${suelo} Z`} style={PAPEL} />
        <path d={`M${x - 14} ${y} L${x + 14} ${y} L${x + 10} ${y - 18} L${x - 10} ${y - 18} Z`} style={{ fill: `rgba(255,214,140,${0.15 + 0.85 * on})` }} />
        <path d={`M${x} ${y - 18} v-8`} fill="none" />
      </g>
      <Luz x={x} y={y - 6} r={70} o={on} />
      <ellipse cx={x} cy={suelo + 4} rx={60 * on} ry={10 * on} fill="url(#tinta-luz)" opacity={0.6 * on} />
    </g>
  );
};

/** Distance walked in seconds of «go» time: walks until `para`, then slows to a stop in 0.4 s. */
const andado = (t: number, para: number) => {
  const r = 0.4;
  if (t <= para) return t;
  if (t <= para + r) { const u = t - para; return para + u - (u * u) / (2 * r); }
  return para + r / 2;
};

export const Caminante: React.FC<{ x0: number; suelo: number; desde: number; tau: number; dir?: 1 | -1; escala?: number; ropa?: string; cabeza?: 'bombin' | 'gorra' | 'pelo' | 'moño'; lleva?: 'maletin' | 'bolsa' | 'nada'; bufanda?: string; para?: number }> = ({ x0, suelo, desde, tau, dir = 1, escala = 1.6, ropa, cabeza = 'pelo', lleva = 'nada', bufanda, para }) => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  const P = paleta(tau);
  const t = Math.max(0, (f - desde) / fps);
  const tp = para === undefined ? Infinity : Math.max(0, (para - desde) / fps);
  const d = andado(t, tp);
  const go = t <= tp ? 1 : Math.max(0, 1 - (t - tp) / 0.4);
  const x = x0 + dir * SPEED * escala * d;
  const phase = d / G.period;
  const p = pose(phase, go);
  const b = p.bob + Math.sin(t * 2.4) * 0.35 * (1 - go);
  const back = 1 - p.front;
  const sh: V = [41, 41 + b];
  const kF = p.feet[p.front].knee, aF = p.feet[p.front].ankle;
  const fx = Math.max(kF[0] + 2.4, 46.4), hemY = 92;
  const legSwing = (p.feet[0].ankle[0] - 40) / (G.stride / 2);
  const farA = (-legSwing * 16 * go * Math.PI) / 180, nearA = (legSwing * 14 * go * Math.PI) / 180;
  const shF: V = [sh[0] - 1, sh[1] + 2], shN: V = [sh[0] + 1.6, sh[1] + 2.4];
  const elbF: V = [shF[0] + 17 * Math.sin(farA), shF[1] + 17 * Math.cos(farA)];
  const elbN: V = [shN[0] + 17 * Math.sin(nearA), shN[1] + 17 * Math.cos(nearA)];
  const hand: V = [elbN[0] + 16 * Math.sin(nearA + 0.1), elbN[1] + 16 * Math.cos(nearA + 0.1)];
  const hc: V = [42.6, 31.6 + b];
  const ca = (Math.sin(2 * Math.PI * phase * 2 - 1.2) * 0.14 * go) * 57.3;
  const tela = ropa ? { fill: deNoche(ropa, P) } : PAPEL;
  const trazo = { stroke: 'currentColor', strokeWidth: PEN, strokeLinejoin: 'round' as const, strokeLinecap: 'round' as const };
  const pierna = (i: number) => <g key={i}><Extremidad j={[p.hip, p.feet[i].knee, p.feet[i].ankle]} ancho={4.2} corte={[0.3, 0.8]} /><path d={zapato(p.feet[i].ankle, p.feet[i].pitch)} fill="currentColor" /></g>;
  return (
    <g filter="url(#tinta)" transform={`translate(${n2(x)} ${suelo}) scale(${dir * escala} ${escala}) translate(-40 -120)`}>
      <Extremidad j={[shF, elbF, [elbF[0] + 16 * Math.sin(farA + 0.25), elbF[1] + 16 * Math.cos(farA + 0.25)]]} ancho={3.6} corte={[0.2, 0.5]} />
      {pierna(back)}
      {pierna(p.front)}
      <path d={`M${n2(sh[0] - 6)} ${n2(sh[1] + 1)} Q${n2(sh[0] - 1)} ${n2(sh[1] - 2.4)} ${n2(sh[0] + 5)} ${n2(sh[1] + 1)} L${n2(fx - 0.6)} ${n2(70 + b)} Q${n2(fx)} ${n2(82 + b * 0.5)} ${n2(Math.max(fx, aF[0] - 4))} ${hemY} L30.6 ${hemY + 1} L33.2 ${n2(70 + b)}Z`} style={tela} {...trazo} />
      <path d={`M${n2(sh[0] + 2.6)} ${n2(sh[1] + 4)} L${n2(sh[0] + 3.8)} ${n2(66 + b)}`} fill="none" {...trazo} strokeWidth={PEN * 0.6} />
      <ellipse cx={hc[0]} cy={hc[1]} rx={3.6} ry={4.6} style={PAPEL} {...trazo} />
      {cabeza === 'bombin' && <path d={`M${n2(hc[0] - 6.4)} ${n2(hc[1] - 3.6)} L${n2(hc[0] + 6.6)} ${n2(hc[1] - 3.6)} Q${n2(hc[0] + 4.4)} ${n2(hc[1] - 5)} ${n2(hc[0] + 4)} ${n2(hc[1] - 8)} Q${n2(hc[0])} ${n2(hc[1] - 11)} ${n2(hc[0] - 3.8)} ${n2(hc[1] - 8)} Q${n2(hc[0] - 4.2)} ${n2(hc[1] - 5)} ${n2(hc[0] - 6.4)} ${n2(hc[1] - 3.6)}Z`} fill="currentColor" />}
      {cabeza === 'gorra' && <path d={`M${n2(hc[0] - 3.9)} ${n2(hc[1] - 1.5)} Q${n2(hc[0] - 3.6)} ${n2(hc[1] - 6.4)} ${n2(hc[0] + 0.4)} ${n2(hc[1] - 6.2)} Q${n2(hc[0] + 3.8)} ${n2(hc[1] - 6)} ${n2(hc[0] + 3.9)} ${n2(hc[1] - 2.4)} L${n2(hc[0] + 7.8)} ${n2(hc[1] - 2)} L${n2(hc[0] + 3.6)} ${n2(hc[1] - 1)}Z`} fill="currentColor" />}
      {(cabeza === 'pelo' || cabeza === 'moño') && <path d={`M${n2(hc[0] - 3.8)} ${n2(hc[1] - 0.6)} Q${n2(hc[0] - 4.2)} ${n2(hc[1] - 5.8)} ${n2(hc[0])} ${n2(hc[1] - 5.6)} Q${n2(hc[0] + 4.2)} ${n2(hc[1] - 5.4)} ${n2(hc[0] + 3.8)} ${n2(hc[1] - 1.8)} Q${n2(hc[0])} ${n2(hc[1] - 3.6)} ${n2(hc[0] - 3.8)} ${n2(hc[1] - 0.6)}Z`} fill="currentColor" />}
      {cabeza === 'moño' && <circle cx={hc[0] - 3.4} cy={hc[1] - 4.4} r={2.3} fill="currentColor" />}
      {bufanda && <path d={`M${n2(hc[0] - 4.6)} ${n2(hc[1] + 4.6)} Q${n2(hc[0])} ${n2(hc[1] + 8.4)} ${n2(hc[0] + 4)} ${n2(hc[1] + 4.8)} L${n2(hc[0] + 4.4)} ${n2(hc[1] + 7.6)} Q${n2(hc[0])} ${n2(hc[1] + 11)} ${n2(hc[0] - 4.8)} ${n2(hc[1] + 7.4)}Z M${n2(hc[0] - 3.6)} ${n2(hc[1] + 6)} Q${n2(hc[0] - 9)} ${n2(hc[1] + 9)} ${n2(hc[0] - 10)} ${n2(hc[1] + 15 + Math.sin(t * 9) * 0.8)} L${n2(hc[0] - 7)} ${n2(hc[1] + 15.6)} Q${n2(hc[0] - 5)} ${n2(hc[1] + 10)} ${n2(hc[0] - 0.8)} ${n2(hc[1] + 7.4)}Z`} style={{ fill: deNoche(bufanda, P) }} {...trazo} strokeWidth={PEN * 0.8} />}
      <Extremidad j={[shN, elbN, hand]} ancho={3.6} corte={[0.2, 0.4]} />
      {lleva !== 'nada' && (
        <g transform={`rotate(${n2(ca)} ${P2(hand)})`}>
          <path d={`M${n2(hand[0] - 2.4)} ${n2(hand[1] + 2.4)} Q${P2(hand)} ${n2(hand[0] + 2.4)} ${n2(hand[1] + 2.4)}`} fill="none" {...trazo} strokeWidth={PEN * 0.7} />
          {lleva === 'maletin'
            ? <path d={`M${n2(hand[0] - 8)} ${n2(hand[1] + 2.4)} H${n2(hand[0] + 8)} V${n2(hand[1] + 13)} H${n2(hand[0] - 8)}Z`} style={{ fill: deNoche('#6b4a32', P) }} {...trazo} strokeWidth={PEN * 0.8} />
            : <path d={`M${n2(hand[0] - 6)} ${n2(hand[1] + 2.4)} H${n2(hand[0] + 6)} L${n2(hand[0] + 7.5)} ${n2(hand[1] + 16)} H${n2(hand[0] - 7.5)}Z`} style={PAPEL} {...trazo} strokeWidth={PEN * 0.8} />}
        </g>
      )}
    </g>
  );
};

export const Letra: React.FC<{ texto: string; x: number; y: number; desde: number; tau: number; tam?: number; hasta?: number }> = ({ texto, x, y, desde, tau, tam = 52, hasta }) => {
  const f = useCurrentFrame();
  if (f < desde || (hasta !== undefined && f >= hasta)) return null;
  const P = paleta(tau);
  const p = interpolate(f, [desde, desde + texto.length * 0.7 + 4], [0, 100], { extrapolateRight: 'clamp' });
  const sale = hasta === undefined ? 1 : interpolate(f, [hasta - 6, hasta], [1, 0], { extrapolateLeft: 'clamp' });
  return (
    <div style={{ position: 'absolute', left: 0, right: 0, top: y, transform: `translateX(${x - 360}px)`, textAlign: 'center', fontFamily: MANO_TINTA, fontWeight: 700, fontSize: tam, lineHeight: 1.1, color: rgb(P.ink), clipPath: `inset(-20% ${100 - p}% -20% 0)`, opacity: sale }}>{texto}</div>
  );
};
