/**
 * Estilo Silueta (§33 del playbook): figuras negras recortadas contra un atardecer, como sombras chinescas.
 * Sin caras: todo se cuenta con la pose, el contorno y la luz. Todo se dibuja aquí: sin imágenes.
 *   <Atardecer tono? sol? w? h?>…</Atardecer>  el cielo (atardecer | amanecer | noche) con el sol y sus anillos
 *                                                (sol: 0 en el horizonte … 1 alto); los hijos son SVG
 *   <Horizonte y tipo? />                        el suelo en negro: campo (lomas y pasto) | ciudad (edificios
 *                                                con ventanas encendidas) | mar (olas y el reflejo del sol)
 *   <Figura x suelo desde? pose? escala? dir? a? hasta? cabeza? lleva? />
 *                                                la persona en silueta: parado | camina | saluda | celebra |
 *                                                señala | cabizbajo; con a y hasta camina de x a a
 *   <Objeto tipo x suelo escala? luz? letrero? /> arbol (se mece) | farol | tienda (ventana y letrero que
 *                                                brillan) | banca | cartel
 *   <Aves desde y? />                            una bandada que cruza aleteando
 *   <Frase texto y desde tam? />                 la frase en letras claras, palabra por palabra (HTML, encima)
 *   <Destello />                                 el brillo del sol y la viñeta (va al final)
 *   SOMBRA                                       el negro de todas las siluetas
 */
import React from 'react';
import { AbsoluteFill, Easing, interpolate, useCurrentFrame, useVideoConfig } from 'remotion';
import { loadFont } from '@remotion/google-fonts/DMSerifDisplay';
import { caminata, VELOCIDAD_PASO } from './tinta';

export const SERIF = loadFont('normal', { weights: ['400'], subsets: ['latin', 'latin-ext'] }).fontFamily;
export const SOMBRA = '#120d14';
const CALIDO = '#ffcf6b';
const clamp = { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' } as const;
const hash = (n: number) => { const x = Math.sin(n * 91.7) * 43758.5453; return x - Math.floor(x); };
const TONOS = {
  atardecer: ['#2a1747', '#7a2a5c', '#d9475a', '#f47c35', '#ffc65a'],
  amanecer: ['#3b4f8f', '#8a7bb8', '#f0a0a0', '#ffc59a', '#fff0c2'],
  noche: ['#05081a', '#0d1433', '#1d2a5c', '#2f3f7a', '#4a5a96'],
};

export const Atardecer: React.FC<{ tono?: keyof typeof TONOS; sol?: number; w?: number; h?: number; children?: React.ReactNode }> = ({ tono = 'atardecer', sol = 0.35, w = 720, h = 1280, children }) => {
  const f = useCurrentFrame();
  const c = TONOS[tono];
  const sy = h * (0.72 - sol * 0.4), r = w * 0.2;
  return (
    <svg viewBox={`0 0 ${w} ${h}`} width="100%" height="100%" style={{ position: 'absolute', inset: 0 }}>
      <defs>
        <linearGradient id="si-cielo" x1="0" y1="0" x2="0" y2="1">{c.map((k, i) => <stop key={i} offset={[0, 0.3, 0.5, 0.65, 0.78][i]} stopColor={k} />)}</linearGradient>
        <radialGradient id="si-sol"><stop offset="0" stopColor={tono === 'noche' ? '#f4f1e0' : '#fff6d0'} /><stop offset="0.7" stopColor={tono === 'noche' ? '#e6e2c8' : '#ffd66b'} /><stop offset="1" stopColor={tono === 'noche' ? '#cfc9a8' : '#ffb84a'} /></radialGradient>
      </defs>
      <rect width={w} height={h} fill="url(#si-cielo)" />
      {tono === 'noche' && Array.from({ length: 50 }, (_, i) => <circle key={i} cx={hash(i) * w} cy={hash(i + 99) * h * 0.55} r={hash(i + 7) > 0.85 ? 1.8 : 1} fill="#fff" opacity={0.4 + 0.6 * Math.abs(Math.sin(f / 11 + i))} />)}
      {[3, 2.4, 1.8, 1.35].map((k, i) => <circle key={i} cx={w / 2} cy={sy} r={r * (k + 0.04 * Math.sin(f / 14 + i))} fill="none" stroke={tono === 'noche' ? '#cfd6ff' : '#ffe2a0'} strokeWidth={r * 0.1} opacity={0.08 + i * 0.04} />)}
      <circle cx={w / 2} cy={sy} r={r} fill="url(#si-sol)" />
      {children}
    </svg>
  );
};

export const Horizonte: React.FC<{ y: number; tipo?: 'campo' | 'ciudad' | 'mar'; w?: number; h?: number }> = ({ y, tipo = 'campo', w = 720, h = 1280 }) => {
  const f = useCurrentFrame();
  if (tipo === 'ciudad') {
    const edif = Array.from({ length: 11 }, (_, i) => ({ x: i * 68 - 10, ancho: 50 + hash(i) * 40, alto: 80 + hash(i + 3) * 220 }));
    return (
      <g>
        {edif.map((e, i) => (
          <g key={i}>
            <rect x={e.x} y={y - e.alto} width={e.ancho} height={e.alto + 4} fill={SOMBRA} />
            {Array.from({ length: Math.floor(e.alto / 34) * 2 }, (_, k) => hash(i * 50 + k) > 0.62 && (
              <rect key={k} x={e.x + 10 + (k % 2) * (e.ancho / 2 - 4)} y={y - e.alto + 16 + Math.floor(k / 2) * 34} width={10} height={14} fill={CALIDO} opacity={0.75} />
            ))}
          </g>
        ))}
        <rect x={0} y={y} width={w} height={h - y} fill={SOMBRA} />
      </g>
    );
  }
  if (tipo === 'mar') {
    return (
      <g>
        <rect x={0} y={y} width={w} height={h - y} fill={SOMBRA} />
        {Array.from({ length: 14 }, (_, i) => {
          const yy = y + 12 + i * i * 2.2, ancho = 30 + (14 - i) * 9;
          return <rect key={i} x={w / 2 - ancho / 2 + Math.sin(f / 8 + i) * 10} y={yy} width={ancho} height={3 + i * 0.3} rx={2} fill={CALIDO} opacity={0.75 - i * 0.04} />;
        })}
      </g>
    );
  }
  const pasto = Array.from({ length: 70 }, (_, i) => {
    const x = (i / 70) * w + hash(i) * 8, alto = 8 + hash(i + 5) * 16, mece = Math.sin(f / 10 + i * 0.7) * 3;
    return `M${x} ${y + 2} q${mece / 2} ${-alto / 2} ${mece} ${-alto}`;
  }).join(' ');
  return (
    <g>
      <path d={`M0 ${y + 6} Q${w * 0.25} ${y - 26} ${w * 0.5} ${y} T${w} ${y - 8} V${h} H0 Z`} fill={SOMBRA} />
      <path d={pasto} stroke={SOMBRA} strokeWidth={3} strokeLinecap="round" fill="none" />
    </g>
  );
};

type Pose = 'parado' | 'camina' | 'saluda' | 'celebra' | 'señala' | 'cabizbajo';
/** Arm angles in degrees from straight down (positive = forward), [far, near], and elbow bend. */
const brazos = (pose: Pose, t: number, swing: number): [number, number, number, number] => {
  switch (pose) {
    case 'saluda': return [6, 150 + Math.sin(t * 9) * 18, 0, 30];
    case 'celebra': return [-150 - Math.sin(t * 8) * 8, 150 + Math.sin(t * 8) * 8, -20, 20];
    case 'señala': return [4, 88, 0, 4];
    case 'cabizbajo': return [2, 4, 6, 6];
    default: return [-swing * 18, swing * 16, 10, 12];
  }
};

export const Figura: React.FC<{ x: number; suelo: number; desde?: number; pose?: Pose; escala?: number; dir?: 1 | -1; a?: number; hasta?: number; cabeza?: 'pelo' | 'moño' | 'sombrero' | 'gorra'; lleva?: 'nada' | 'maleta' | 'bolsa' }> = ({ x, suelo, desde = 0, pose = 'parado', escala = 2.2, dir = 1, a, hasta, cabeza = 'pelo', lleva = 'nada' }) => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  const t = Math.max(0, (f - desde) / fps);
  // Walking from x to a between desde and hasta, at the gait's real speed (so the feet stay planted).
  const anda = a !== undefined && hasta !== undefined && f >= desde && f < hasta;
  const px = a !== undefined && hasta !== undefined ? interpolate(f, [desde, hasta], [x, a], clamp) : x;
  const dist = Math.abs(px - x) / escala;
  const p = caminata(anda || pose === 'camina' ? dist / VELOCIDAD_PASO + (pose === 'camina' && !anda ? t : 0) : 0, anda || pose === 'camina' ? 1 : 0);
  const b = p.bob + (pose === 'celebra' ? -Math.abs(Math.sin(t * 8)) * 6 : 0) + Math.sin(t * 2.2) * 0.3;
  const baja = pose === 'cabizbajo' ? 3 : 0;
  const swing = (p.feet[0].ankle[0] - 40) / 12;
  const [aF, aN, cF, cN] = brazos(anda ? 'camina' : pose, t, anda || pose === 'camina' ? swing : 0);
  const sh: [number, number] = [41, 44 + b + baja * 0.5];
  const brazo = (ang: number, codo: number) => {
    const r = (ang * Math.PI) / 180, r2 = ((ang + codo) * Math.PI) / 180;
    const e = [sh[0] + 17 * Math.sin(r), sh[1] + 17 * Math.cos(r)], m = [e[0] + 16 * Math.sin(r2), e[1] + 16 * Math.cos(r2)];
    return { d: `M${sh[0]} ${sh[1]} L${e[0]} ${e[1]} L${m[0]} ${m[1]}`, mano: m };
  };
  const bf = brazo(aF, cF), bn = brazo(aN, cN);
  const hc = [42.5 + baja, 30 + b + baja];
  const linea = { stroke: SOMBRA, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const, fill: 'none' };
  const sentido = a !== undefined && a < x ? -1 : dir;
  return (
    <g transform={`translate(${px} ${suelo}) scale(${sentido * escala} ${escala}) translate(-40 -120)`}>
      <path d={bf.d} {...linea} strokeWidth={5.5} />
      {p.feet.map((fo, i) => (
        <g key={i}>
          <path d={`M${p.hip[0]} ${p.hip[1]} L${fo.knee[0]} ${fo.knee[1]} L${fo.ankle[0]} ${fo.ankle[1]}`} {...linea} strokeWidth={7} />
          <ellipse cx={fo.ankle[0] + 2.4} cy={fo.ankle[1] + 0.6} rx={4.6} ry={2.2} fill={SOMBRA} transform={`rotate(${fo.pitch} ${fo.ankle[0]} ${fo.ankle[1]})`} />
        </g>
      ))}
      <path d={`M${sh[0] - 8} ${sh[1] - 1} Q${sh[0]} ${sh[1] - 4} ${sh[0] + 8} ${sh[1] - 1} L${p.hip[0] + 6} ${p.hip[1] + 2} L${p.hip[0] - 6} ${p.hip[1] + 2} Z`} fill={SOMBRA} stroke={SOMBRA} strokeWidth={3} strokeLinejoin="round" />
      <path d={`M${sh[0] + 0.5} ${sh[1] - 2} L${hc[0] - 0.5} ${hc[1] + 6}`} {...linea} strokeWidth={4} />
      <circle cx={hc[0]} cy={hc[1]} r={7.2} fill={SOMBRA} />
      {cabeza === 'moño' && <circle cx={hc[0] - 6} cy={hc[1] - 5} r={3.6} fill={SOMBRA} />}
      {cabeza === 'sombrero' && <path d={`M${hc[0] - 12} ${hc[1] - 4} H${hc[0] + 12} L${hc[0] + 6} ${hc[1] - 6} L${hc[0] + 5} ${hc[1] - 14} H${hc[0] - 5} L${hc[0] - 6} ${hc[1] - 6} Z`} fill={SOMBRA} />}
      {cabeza === 'gorra' && <path d={`M${hc[0] - 7} ${hc[1] - 2} Q${hc[0]} ${hc[1] - 12} ${hc[0] + 7} ${hc[1] - 2} L${hc[0] + 14} ${hc[1] - 1} L${hc[0] + 6} ${hc[1]} Z`} fill={SOMBRA} />}
      {cabeza === 'pelo' && <path d={`M${hc[0] - 7} ${hc[1] - 1} Q${hc[0] - 8} ${hc[1] - 10} ${hc[0]} ${hc[1] - 9} Q${hc[0] + 6} ${hc[1] - 10} ${hc[0] + 8} ${hc[1] - 5} Q${hc[0] + 2} ${hc[1] - 6} ${hc[0] - 7} ${hc[1] - 1} Z`} fill={SOMBRA} />}
      <path d={bn.d} {...linea} strokeWidth={5.5} />
      {lleva !== 'nada' && (lleva === 'maleta'
        ? <rect x={bn.mano[0] - 8} y={bn.mano[1] + 1} width={16} height={12} rx={1.5} fill={SOMBRA} />
        : <path d={`M${bn.mano[0] - 6} ${bn.mano[1] + 2} H${bn.mano[0] + 6} L${bn.mano[0] + 8} ${bn.mano[1] + 17} H${bn.mano[0] - 8} Z`} fill={SOMBRA} />)}
    </g>
  );
};

export const Objeto: React.FC<{ tipo: 'arbol' | 'farol' | 'tienda' | 'banca' | 'cartel'; x: number; suelo: number; escala?: number; luz?: number; letrero?: string }> = ({ tipo, x, suelo, escala = 1, luz = 1, letrero }) => {
  const f = useCurrentFrame();
  const g = (children: React.ReactNode) => <g transform={`translate(${x} ${suelo}) scale(${escala})`}>{children}</g>;
  if (tipo === 'arbol') {
    const m = Math.sin(f / 18) * 2.5;
    return g(<g fill={SOMBRA}>
      <path d="M-10 0 L-5 -130 L5 -130 L10 0 Z M-4 -110 L-36 -150 M4 -120 L30 -165" stroke={SOMBRA} strokeWidth={8} strokeLinecap="round" />
      <g transform={`rotate(${m} 0 -120)`}>{[[-50, -170, 50], [10, -210, 62], [55, -160, 46], [-10, -150, 52], [-40, -220, 40], [40, -240, 38]].map(([cx, cy, r], i) => <circle key={i} cx={cx} cy={cy} r={r} />)}</g>
    </g>);
  }
  if (tipo === 'farol') {
    return g(<g>
      <rect x={-4} y={-260} width={8} height={260} fill={SOMBRA} />
      <path d="M-18 -260 H18 L12 -290 H-12 Z" fill={SOMBRA} />
      <circle cx={0} cy={-250} r={60} fill={CALIDO} opacity={0.25 * luz} />
      <rect x={-10} y={-284} width={20} height={20} fill={CALIDO} opacity={luz} />
    </g>);
  }
  if (tipo === 'banca') return g(<path d="M-60 -40 H60 V-34 H-60 Z M-60 -70 H60 V-62 H-60 Z M-52 -34 V0 M52 -34 V0 M-50 -62 V-40 M50 -62 V-40" fill={SOMBRA} stroke={SOMBRA} strokeWidth={6} />);
  if (tipo === 'cartel') return g(<g fill={SOMBRA}><rect x={-4} y={-160} width={8} height={160} /><path d="M-70 -170 H60 L80 -150 L60 -130 H-70 Z" /></g>);
  // tienda: a small shop, its window and sign glow when the light is on
  return g(<g>
    <path d="M-150 0 V-200 L0 -290 L150 -200 V0 Z" fill={SOMBRA} />
    <path d="M-160 -196 H160 L150 -176 H-150 Z" fill={SOMBRA} />
    <rect x={-120} y={-150} width={130} height={100} fill={CALIDO} opacity={0.9 * luz} />
    <path d="M-55 -150 V-50 M-120 -100 H10" stroke={SOMBRA} strokeWidth={6} />
    <rect x={34} y={-192} width={84} height={192} fill={CALIDO} opacity={0.8 * luz} />
    {letrero && <text x={0} y={-212} textAnchor="middle" fontFamily={SERIF} fontSize={30} fill={CALIDO} opacity={0.4 + 0.6 * luz}>{letrero}</text>}
    <ellipse cx={-55} cy={4} rx={150 * luz} ry={14} fill={CALIDO} opacity={0.22 * luz} />
  </g>);
};

export const Aves: React.FC<{ desde: number; y?: number; w?: number }> = ({ desde, y = 300, w = 720 }) => {
  const f = useCurrentFrame();
  if (f < desde) return null;
  const t = f - desde;
  return (
    <g fill="none" stroke={SOMBRA} strokeWidth={3} strokeLinecap="round">
      {[0, 1, 2, 3, 4].map((i) => {
        const x = -60 + t * (3.2 + i * 0.3) + i * 38, yy = y + Math.sin(t / 14 + i) * 8 + (i % 2) * 26 - i * 6;
        const ala = Math.sin(t / 2.2 + i * 1.3) * 8;
        return x < w + 40 ? <path key={i} d={`M${x - 14} ${yy - ala} Q${x - 6} ${yy - 4 - ala * 0.3} ${x} ${yy} Q${x + 6} ${yy - 4 - ala * 0.3} ${x + 14} ${yy - ala}`} /> : null;
      })}
    </g>
  );
};

export const Frase: React.FC<{ texto: string; y: number; desde: number; tam?: number; hasta?: number }> = ({ texto, y, desde, tam = 58, hasta }) => {
  const f = useCurrentFrame();
  if (f < desde || (hasta !== undefined && f >= hasta)) return null;
  const sale = hasta === undefined ? 1 : interpolate(f, [hasta - 8, hasta], [1, 0], clamp);
  return (
    <div style={{ position: 'absolute', left: 50, right: 50, top: y, textAlign: 'center', fontFamily: SERIF, fontSize: tam, lineHeight: 1.12, color: '#fff3dc', textShadow: '0 2px 18px rgba(80,20,40,0.55)', opacity: sale }}>
      {texto.split(' ').map((p, i) => {
        const o = interpolate(f, [desde + i * 4, desde + i * 4 + 10], [0, 1], { ...clamp, easing: Easing.out(Easing.cubic) });
        return <span key={i} style={{ display: 'inline-block', opacity: o, transform: `translateY(${(1 - o) * 14}px)`, marginRight: tam * 0.25 }}>{p}</span>;
      })}
    </div>
  );
};

export const Destello: React.FC = () => (
  <AbsoluteFill style={{ pointerEvents: 'none', background: 'radial-gradient(ellipse at 50% 55%, rgba(255,220,150,0.18) 0%, transparent 45%), radial-gradient(ellipse at 50% 50%, transparent 55%, rgba(20,5,20,0.55) 100%)' }} />
);
