/**
 * Estilo Manguera (§35 del playbook): dibujo animado de los años 30 en blanco y negro. Brazos y piernas
 * de manguera sin codos, guantes blancos, ojos de «pastel», todo rebotando al ritmo, con grano, rayones y
 * parpadeo de película vieja. El protagonista es Robly en versión años 30 (nunca personajes conocidos de
 * esa época). Todo se dibuja aquí: sin imágenes.
 *   <Pelicula>…</Pelicula>               el acabado: blanco y negro, grano, rayones, polvo, parpadeo,
 *                                        temblor de proyector y viñeta (envuelve toda la escena)
 *   <Escena fondo? />                    el decorado con líneas que «hierven»: cuarto | telon | campo
 *   <Personaje x suelo desde? pose? cabeza? escala? a? hasta? bpm? />
 *                                        robly | sombrero | moño, con pose baila | camina | saluda |
 *                                        sorpresa | parado; con a y hasta camina de x a a; todo va al ritmo
 *   <Baila x y desde? bpm?>…</Baila>     cualquier objeto (un emoji: 📱 ☎️ 💰) que rebota al ritmo
 *   <Golpe x y desde />                  el estallido de estrellas y líneas de un golpe o una sorpresa
 *   <Cartel titulo sub? desde hasta? />  el intertítulo de cine mudo: fondo negro y marco adornado
 *   <Iris x y desde dur? abre? />        el cierre (o apertura) en círculo negro de los cortos de época
 *   pulso(frame, bpm?)                   el rebote del ritmo, 0 … 1, para sincronizar cualquier cosa
 */
import React from 'react';
import { AbsoluteFill, interpolate, useCurrentFrame, useVideoConfig } from 'remotion';
import { loadFont } from '@remotion/google-fonts/Limelight';

export const EPOCA = loadFont('normal', { weights: ['400'], subsets: ['latin', 'latin-ext'] }).fontFamily;
const N = '#111';
const B = '#f4f1ea';
const clamp = { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' } as const;
const hash = (n: number) => { const x = Math.sin(n * 12.9898) * 43758.5453; return x - Math.floor(x); };
const dos = (f: number) => Math.floor(f / 2) * 2;
export const pulso = (f: number, bpm = 120, fps = 24) => Math.abs(Math.sin((Math.PI * f * bpm) / (60 * fps)));
const trazo = { stroke: N, strokeWidth: 5, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };

export const Pelicula: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const f = useCurrentFrame();
  const g = dos(f);
  const parpadeo = 0.92 + 0.08 * hash(g);
  return (
    <AbsoluteFill style={{ background: '#000', overflow: 'hidden' }}>
      <AbsoluteFill style={{ filter: `grayscale(1) sepia(0.18) contrast(1.12) brightness(${parpadeo})`, transform: `translate(${(hash(g + 1) - 0.5) * 3}px, ${(hash(g + 2) - 0.5) * 4}px)` }}>
        {children}
      </AbsoluteFill>
      <svg width="100%" height="100%" style={{ position: 'absolute', inset: 0, mixBlendMode: 'multiply', opacity: 0.35 }}>
        <filter id="mg-grano"><feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves={2} seed={g % 17} /><feColorMatrix values="0 0 0 0 0.5  0 0 0 0 0.5  0 0 0 0 0.5  0 0 0 1.6 -0.4" /></filter>
        <rect width="100%" height="100%" filter="url(#mg-grano)" />
      </svg>
      <svg width="100%" height="100%" style={{ position: 'absolute', inset: 0 }}>
        {[0, 1, 2].map((i) => hash(g * 3 + i) > 0.55 && <line key={i} x1={`${hash(g + i * 7) * 100}%`} y1="0" x2={`${hash(g + i * 7) * 100 + (hash(i + g) - 0.5) * 2}%`} y2="100%" stroke="#000" strokeWidth={1 + hash(i) * 1.5} opacity={0.35} />)}
        {Array.from({ length: 6 }, (_, i) => hash(g * 5 + i * 3) > 0.6 && <circle key={i} cx={`${hash(g + i * 11) * 100}%`} cy={`${hash(g * 2 + i) * 100}%`} r={1 + hash(i + g) * 3} fill={i % 2 ? '#000' : '#fff'} opacity={0.6} />)}
      </svg>
      <AbsoluteFill style={{ background: 'radial-gradient(ellipse at 50% 50%, transparent 50%, rgba(0,0,0,0.75) 100%)' }} />
    </AbsoluteFill>
  );
};

/** Line «boil»: every 3 frames the drawing shifts a hair, like redrawn by hand. */
const hierve = (f: number, k: number) => (hash(Math.floor(f / 3) * 7 + k) - 0.5) * 2;

export const Escena: React.FC<{ fondo?: 'cuarto' | 'telon' | 'campo'; w?: number; h?: number; suelo?: number }> = ({ fondo = 'cuarto', w = 720, h = 1280, suelo = h * 0.78 }) => {
  const f = useCurrentFrame();
  const j = (k: number) => hierve(f, k);
  return (
    <svg viewBox={`0 0 ${w} ${h}`} width="100%" height="100%" style={{ position: 'absolute', inset: 0 }}>
      {fondo === 'cuarto' && (
        <g {...trazo} strokeWidth={4}>
          <rect width={w} height={suelo} fill="#d9d4c8" stroke="none" />
          {Array.from({ length: 12 }, (_, i) => <rect key={i} x={i * 64} y={0} width={30} height={suelo} fill="#c8c2b4" stroke="none" />)}
          <rect x={0} y={suelo} width={w} height={h - suelo} fill="#9c9689" stroke="none" />
          <path d={`M0 ${suelo + j(1)} H${w}`} />
          {Array.from({ length: 9 }, (_, i) => <path key={i} d={`M${w / 2 + (i - 4) * 50} ${suelo} L${w / 2 + (i - 4) * 160} ${h}`} strokeWidth={2.5} opacity={0.6} />)}
          <rect x={80 + j(2)} y={suelo * 0.28} width={190} height={210} rx={6} fill="#eef0f2" />
          <path d={`M175 ${suelo * 0.28} V${suelo * 0.28 + 210} M80 ${suelo * 0.28 + 105} H270`} strokeWidth={3} />
          <path d={`M60 ${suelo * 0.25} Q90 ${suelo * 0.38} 70 ${suelo * 0.28 + 240} L60 ${suelo * 0.28 + 240} Z M290 ${suelo * 0.25} Q260 ${suelo * 0.38} 280 ${suelo * 0.28 + 240} L290 ${suelo * 0.28 + 240} Z`} fill="#6f6a60" />
          <rect x={480 + j(3)} y={suelo * 0.3} width={140} height={110} fill="#bdb6a6" />
          <circle cx={550} cy={suelo * 0.3 + 55} r={30} fill={B} />
        </g>
      )}
      {fondo === 'telon' && (
        <g {...trazo} strokeWidth={4}>
          <rect width={w} height={h} fill="#2b2925" stroke="none" />
          <ellipse cx={w / 2} cy={suelo} rx={w * 0.42} ry={60} fill="#e8e2d2" stroke="none" opacity={0.9} />
          <path d={`M0 0 H${w * 0.24} Q${w * 0.2} ${h * 0.4} ${w * 0.26} ${suelo} H0 Z M${w} 0 H${w * 0.76} Q${w * 0.8} ${h * 0.4} ${w * 0.74} ${suelo} H${w} Z`} fill="#5a554b" />
          {[0.06, 0.12, 0.18, 0.82, 0.88, 0.94].map((k, i) => <path key={i} d={`M${w * k + j(i)} 0 Q${w * k + 10} ${h * 0.4} ${w * k} ${suelo}`} strokeWidth={3} />)}
          <path d={`M0 0 H${w} V60 Q${w * 0.75} 100 ${w / 2} 60 Q${w * 0.25} 100 0 60 Z`} fill="#5a554b" />
          <rect x={0} y={suelo} width={w} height={h - suelo} fill="#4a463e" />
        </g>
      )}
      {fondo === 'campo' && (
        <g {...trazo} strokeWidth={4}>
          <rect width={w} height={h} fill="#e4e0d4" stroke="none" />
          <circle cx={w * 0.78} cy={h * 0.18} r={60} fill={B} />
          {[0, 1].map((i) => <path key={i} d={`M${120 + i * 300 + j(i)} ${h * 0.2 + i * 60} q20 -40 60 -20 q30 -30 60 0 q40 0 30 30 h-150 q-20 -10 0 -10 Z`} fill={B} />)}
          <path d={`M0 ${suelo - 40 + j(4)} Q${w * 0.3} ${suelo - 120} ${w * 0.6} ${suelo - 50} T${w} ${suelo - 70} V${h} H0 Z`} fill="#b8b2a2" />
          <path d={`M0 ${suelo + j(5)} Q${w * 0.5} ${suelo - 40} ${w} ${suelo} V${h} H0 Z`} fill="#9c9689" />
        </g>
      )}
    </svg>
  );
};

const Guante: React.FC<{ x: number; y: number; ang: number; abierto?: boolean }> = ({ x, y, ang, abierto }) => (
  <g transform={`translate(${x} ${y}) rotate(${ang})`}>
    <path d="M-10 -14 h20 v10 h-20 Z" fill={B} {...trazo} strokeWidth={3.5} />
    {abierto
      ? <path d="M-14 -4 Q-20 10 -12 22 Q-10 30 -4 24 Q-2 34 4 28 Q8 34 12 24 Q20 22 16 8 Q24 0 18 -6 Q12 -6 12 0 L12 -4 Z" fill={B} {...trazo} strokeWidth={3.5} />
      : <path d="M-13 -4 Q-20 8 -12 20 Q0 28 12 20 Q20 8 13 -4 Z M-4 12 Q0 16 4 12" fill={B} {...trazo} strokeWidth={3.5} />}
  </g>
);

export const Personaje: React.FC<{ x: number; suelo: number; desde?: number; pose?: 'baila' | 'camina' | 'saluda' | 'sorpresa' | 'parado'; cabeza?: 'robly' | 'sombrero' | 'moño'; escala?: number; a?: number; hasta?: number; bpm?: number }> = ({ x, suelo, desde = 0, pose = 'parado', cabeza = 'robly', escala = 1, a, hasta, bpm = 120 }) => {
  const fr = useCurrentFrame();
  const { fps } = useVideoConfig();
  const f = dos(fr);
  const anda = a !== undefined && hasta !== undefined && f >= desde && f < hasta;
  const px = a !== undefined && hasta !== undefined ? interpolate(f, [desde, hasta], [x, a], clamp) : x;
  const modo = anda ? 'camina' : pose;
  const ph = (Math.PI * f * bpm) / (60 * fps); // beat phase
  const b = pulso(f, bpm, fps);
  const t = Math.max(0, f - desde);
  const susto = modo === 'sorpresa' ? interpolate(t, [0, 4, 10], [0, 1, 0.8], clamp) : 0;
  const estira = 1 + 0.07 * (modo === 'parado' ? b * 0.6 : b) + susto * 0.25;
  const salto = modo === 'sorpresa' ? -susto * 60 : modo === 'baila' ? -b * 18 : modo === 'camina' ? -b * 8 : 0;
  const s = Math.sin(ph);
  // Hose limbs: a cubic from the shoulder/hip to the hand/foot, bent the other way at the middle; no elbows.
  const manguera = (x0: number, y0: number, x1: number, y1: number, curva: number) => {
    const mx = (x0 + x1) / 2, my = (y0 + y1) / 2, dx = y1 - y0, dy = x0 - x1, l = Math.hypot(dx, dy) || 1;
    return `M${x0} ${y0} Q${mx + (dx / l) * curva} ${my + (dy / l) * curva} ${x1} ${y1}`;
  };
  const brazo = (lado: number): [number, number, number, boolean] => {
    if (modo === 'baila') return [lado * 70, -150 - (lado * s > 0 ? 70 : -20), lado * 20, true];
    if (modo === 'saluda' && lado > 0) return [70, -230 + Math.sin(ph * 2) * 12, 20 + Math.sin(ph * 2) * 25, true];
    if (modo === 'sorpresa') return [lado * 80, -250, lado * 10, true];
    if (modo === 'camina') return [lado * 44 + lado * s * 20 * lado, -82, 0, false];
    return [lado * 52, -86 + b * 4 * lado, 0, false];
  };
  const pierna = (lado: number): [number, number] => {
    if (modo === 'camina') return [lado * 18 + s * 26 * lado, -(Math.max(0, s * lado)) * 18];
    if (modo === 'baila') return [lado * 30 + (lado * s > 0 ? lado * 18 : 0), -(lado * s > 0 ? 26 : 0)];
    if (modo === 'sorpresa') return [lado * 14, 0];
    return [lado * 22, 0];
  };
  const dir = a !== undefined && a < x ? -1 : 1;
  const ojo = (cx: number) => (
    <g>
      <ellipse cx={cx} cy={-218} rx={9 + susto * 4} ry={17 + susto * 6} fill={N} />
      <path d={`M${cx} -224 L${cx + 6} -236 L${cx + 10} -224 Z`} fill={B} />
    </g>
  );
  return (
    <g transform={`translate(${px} ${suelo}) scale(${dir * escala} ${escala})`}>
      <ellipse cx={0} cy={4} rx={60 - (salto < 0 ? -salto * 0.3 : 0)} ry={10} fill="#000" opacity={0.25} />
      <g transform={`translate(0 ${salto}) scale(${1 / Math.sqrt(estira)} ${estira})`}>
        {[-1, 1].map((lado) => {
          const [fx, fy] = pierna(lado);
          return (
            <g key={lado}>
              <path d={manguera(lado * 14, -70, fx, fy - 10, lado * 10)} fill="none" {...trazo} strokeWidth={11} />
              <ellipse cx={fx + lado * 10} cy={fy - 6} rx={24} ry={12} fill={N} />
              <ellipse cx={fx + lado * 16} cy={fy - 10} rx={7} ry={3} fill={B} />
            </g>
          );
        })}
        <path d="M-40 -150 Q-48 -100 -36 -70 Q0 -56 36 -70 Q48 -100 40 -150 Z" fill={N} {...trazo} />
        <circle cx={0} cy={-112} r={15} fill={B} {...trazo} strokeWidth={3} />
        <text x={0} y={-104} textAnchor="middle" fontFamily={EPOCA} fontSize={22} fill={N}>R</text>
        {[-1, 1].map((lado) => {
          const [hx, hy, ang, abierto] = brazo(lado);
          return (
            <g key={lado}>
              <path d={manguera(lado * 36, -140, hx, hy + 10, -lado * 22)} fill="none" {...trazo} strokeWidth={10} />
              <Guante x={hx} y={hy} ang={ang} abierto={abierto} />
            </g>
          );
        })}
        <g transform={`rotate(${modo === 'baila' ? s * 6 : 0} 0 -160)`}>
          {cabeza === 'robly' ? (
            <g>
              <path d={`M0 -262 V${-288 - b * 8}`} {...trazo} strokeWidth={4} />
              <circle cx={0} cy={-292 - b * 10} r={9} fill={N} />
              <rect x={-52} y={-262} width={104} height={100} rx={30} fill={B} {...trazo} />
              <rect x={-60} y={-228} width={10} height={30} rx={4} fill={N} />
              <rect x={50} y={-228} width={10} height={30} rx={4} fill={N} />
            </g>
          ) : (
            <g>
              <circle cx={0} cy={-212} r={50} fill={B} {...trazo} />
              {cabeza === 'sombrero' && <path d="M-60 -250 H60 M-34 -252 V-292 Q0 -300 34 -292 V-252" fill={N} {...trazo} strokeWidth={7} />}
              {cabeza === 'moño' && <g fill={N}><circle cx={-34} cy={-256} r={18} /><circle cx={0} cy={-264} r={22} /><circle cx={34} cy={-256} r={18} /></g>}
              <ellipse cx={0} cy={-200} rx={7} ry={5} fill={N} />
            </g>
          )}
          {ojo(-20)}{ojo(20)}
          <path d={modo === 'sorpresa' ? 'M-14 -186 Q0 -160 14 -186 Q0 -196 -14 -186 Z' : 'M-30 -192 Q0 -160 30 -192 Q0 -176 -30 -192 Z'} fill={N} {...trazo} strokeWidth={3} />
        </g>
      </g>
    </g>
  );
};

export const Baila: React.FC<{ x: number; y: number; desde?: number; bpm?: number; children: React.ReactNode }> = ({ x, y, desde = 0, bpm = 120, children }) => {
  const fr = useCurrentFrame();
  const { fps } = useVideoConfig();
  if (fr < desde) return null;
  const f = dos(fr);
  const b = pulso(f, bpm, fps);
  const entra = interpolate(f, [desde, desde + 6], [0, 1], clamp);
  return (
    <div style={{ position: 'absolute', left: x, top: y, transform: `translate(-50%, -100%) translateY(${-b * 14}px) scale(${entra * (1 + 0.08 * b)}, ${entra * (1 - 0.06 * b + 0.06)}) rotate(${Math.sin((Math.PI * f * bpm) / (60 * fps)) * 6}deg)`, transformOrigin: '50% 100%' }}>{children}</div>
  );
};

export const Golpe: React.FC<{ x: number; y: number; desde: number }> = ({ x, y, desde }) => {
  const f = useCurrentFrame();
  const t = f - desde;
  if (t < 0 || t > 16) return null;
  const k = interpolate(t, [0, 5, 16], [0.3, 1, 1.1]), o = interpolate(t, [10, 16], [1, 0], clamp);
  return (
    <svg width={300} height={300} viewBox="-150 -150 300 300" style={{ position: 'absolute', left: x - 150, top: y - 150, opacity: o, overflow: 'visible' }}>
      {Array.from({ length: 10 }, (_, i) => { const r = (i / 10) * Math.PI * 2; return <line key={i} x1={Math.cos(r) * 40 * k} y1={Math.sin(r) * 40 * k} x2={Math.cos(r) * 110 * k} y2={Math.sin(r) * 110 * k} {...trazo} strokeWidth={6} />; })}
      {[0, 1, 2].map((i) => { const r = i * 2.1 + t * 0.2; return <path key={i} transform={`translate(${Math.cos(r) * 80 * k} ${Math.sin(r) * 80 * k}) scale(${k})`} d="M0 -16 L5 -5 L16 -4 L7 3 L10 15 L0 8 L-10 15 L-7 3 L-16 -4 L-5 -5 Z" fill={B} {...trazo} strokeWidth={3} />; })}
    </svg>
  );
};

export const Cartel: React.FC<{ titulo: string; sub?: string; desde: number; hasta?: number }> = ({ titulo, sub, desde, hasta }) => {
  const f = useCurrentFrame();
  if (f < desde || (hasta !== undefined && f >= hasta)) return null;
  return (
    <AbsoluteFill style={{ background: '#0b0b0b', alignItems: 'center', justifyContent: 'center' }}>
      <div style={{ position: 'absolute', inset: 46, border: `4px solid ${B}`, borderRadius: 18, boxShadow: `inset 0 0 0 10px #0b0b0b, inset 0 0 0 13px ${B}` }} />
      {[[60, 60], [660, 60], [60, 900], [660, 900]].map(([cx, cy], i) => <div key={i} style={{ position: 'absolute', left: cx - 14, top: cy - 14, width: 28, height: 28, transform: 'rotate(45deg)', border: `3px solid ${B}` }} />)}
      <div style={{ fontFamily: EPOCA, color: B, fontSize: 66, textAlign: 'center', lineHeight: 1.1, padding: '0 90px' }}>{titulo}</div>
      {sub && <div style={{ fontFamily: EPOCA, color: B, fontSize: 32, marginTop: 24, opacity: 0.85, textAlign: 'center', padding: '0 90px' }}>{sub}</div>}
    </AbsoluteFill>
  );
};

export const Iris: React.FC<{ x: number; y: number; desde: number; dur?: number; abre?: boolean }> = ({ x, y, desde, dur = 14, abre }) => {
  const f = useCurrentFrame();
  if (f < desde && !abre) return null;
  const p = interpolate(f, [desde, desde + dur], abre ? [0, 1] : [1, 0], clamp);
  if (abre && p >= 1) return null;
  const r = p * 1100;
  return <AbsoluteFill style={{ background: `radial-gradient(circle at ${x}px ${y}px, transparent ${r}px, #000 ${r + 2}px)` }} />;
};
