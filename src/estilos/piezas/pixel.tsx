/**
 * Estilo Pixel (§25 del playbook): videojuego de 8 bits. Todo en bloques, colores planos y movimiento a saltos.
 *   <FondoPixel hora? suelo? />                     cielo en franjas (dia | atardecer | noche), nubes o estrellas y suelo de bloques
 *   <Sprite filas paleta x y px? />                  dibuja cualquier objeto en pixel art: cada letra de `filas` es un color de `paleta`
 *   SPRITES.corazon | moneda | estrella | celular | reloj | check | sobre    objetos listos para <Sprite filas={SPRITES.x} />
 *   <Personaje x y color? cara? camina? salto? px? />  la persona en pixel art (cara: normal | feliz | triste); x, y = sus pies
 *   <HUD puntos? vidas? nivel? desde? />             la barra de arriba: puntos que suben, corazones y el nivel
 *   <Moneda x y desde texto? />                       la moneda que salta y suma («+100», «+1 cita»)
 *   <Barra x y valor etiqueta desde color? />         la barra de energía en 10 bloques que se llena (un dato, un avance)
 *   <Dialogo texto desde quien? />                    la caja de diálogo de abajo, con el texto que se escribe letra a letra
 *   <Nivel titulo texto? desde? />                    la pantalla «NIVEL 2» a pantalla completa (para abrir un capítulo)
 *   <Scanlines />                                     las líneas de pantalla vieja: va al final, encima de todo
 *   paso(frame, n?)                                   el cuadro redondeado a saltos de n (el movimiento de 8 bits)
 * Todo se mueve a saltos (paso) y las posiciones caen en la grilla de pixeles.
 */
import React from 'react';
import { AbsoluteFill, interpolate, useCurrentFrame } from 'remotion';
import { loadFont } from '@remotion/google-fonts/PressStart2P';

const clamp = { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' } as const;
export const PIXEL_FONT = loadFont('normal', { weights: ['400'], subsets: ['latin', 'latin-ext'] }).fontFamily;
export const paso = (frame: number, n = 3) => Math.floor(frame / n) * n;
const NEGRO = '#14142b';

const HORAS = {
  dia: { cielo: ['#3d8bfd', '#5aa3ff', '#7fbcff', '#a8d4ff'], nube: '#ffffff' },
  atardecer: { cielo: ['#3b2a6b', '#8c3f7a', '#e0656a', '#ffb267'], nube: '#ffd3a8' },
  noche: { cielo: ['#0b0b24', '#12123a', '#1b1b4f', '#26265f'], nube: '#3a3a78' },
} as const;

/** Cualquier objeto en pixel art: `filas` de letras, cada letra un color de `paleta` ('.' o ' ' = vacío). */
export const Sprite: React.FC<{ filas: readonly string[]; paleta: Record<string, string>; x: number; y: number; px?: number; style?: React.CSSProperties }> = ({ filas, paleta, x, y, px = 8, style }) => {
  const w = Math.max(...filas.map((f) => f.length));
  return (
    <svg width={w * px} height={filas.length * px} shapeRendering="crispEdges" style={{ position: 'absolute', left: Math.round(x / px) * px, top: Math.round(y / px) * px, ...style }}>
      {filas.flatMap((fila, j) => {
        const out: React.ReactNode[] = [];
        let i = 0;
        while (i < fila.length) {
          const c = fila[i];
          let k = i;
          while (k < fila.length && fila[k] === c) k++;
          if (paleta[c]) out.push(<rect key={`${j}-${i}`} x={i * px} y={j * px} width={(k - i) * px} height={px} fill={paleta[c]} />);
          i = k;
        }
        return out;
      })}
    </svg>
  );
};

const P_OBJ = { k: NEGRO, r: '#e83b4f', R: '#ff8a9a', y: '#ffcc33', Y: '#fff2a0', o: '#d98a1c', w: '#ffffff', g: '#3ccf5c', b: '#3d8bfd', s: '#9aa3c7' };
export const SPRITES = {
  corazon: ['.kk...kk.', 'krRk.krrk', 'kRrrkrrrk', 'krrrrrrrk', '.krrrrrk.', '..krrrk..', '...krk...', '....k....'],
  moneda: ['..kkkk..', '.kyYyyk.', 'kyYyyyok', 'kyYyyyok', 'kyYyyyok', 'kyyyyyok', '.kyoook.', '..kkkk..'],
  estrella: ['....k....', '...kyk...', '...kyk...', 'kkkkYkkkk', '.kyYyyyk.', '..kyyyk..', '.kyykyyk.', '.kk...kk.'],
  celular: ['kkkkkkk', 'kbbbbbk', 'kbwwwbk', 'kbbbbbk', 'kbwwbbk', 'kbbbbbk', 'kbgggbk', 'kbbbbbk', 'kkkwkkk', 'kkkkkkk'],
  reloj: ['..kkkkk..', '.kwwwwwk.', 'kwwwkwwwk', 'kwwwkwwwk', 'kwwwkkkwk', 'kwwwwwwwk', 'kwwwwwwwk', '.kwwwwwk.', '..kkkkk..'],
  check: ['.......kk', '......kgk', '.....kgk.', 'kk..kgk..', 'kgkkgk...', '.kggk....', '..kk.....'],
  sobre: ['kkkkkkkkkk', 'kwkwwwwkwk', 'kwwkwwkwwk', 'kwwwkkwwwk', 'kwwwwwwwwk', 'kwwwwwwwwk', 'kkkkkkkkkk'],
} as const;
export const PALETA_OBJETOS = P_OBJ;

export const FondoPixel: React.FC<{ hora?: keyof typeof HORAS; suelo?: string; horizonte?: number }> = ({ hora = 'dia', suelo = '#3ccf5c', horizonte = 900 }) => {
  const f = paso(useCurrentFrame(), 4);
  const { cielo, nube } = HORAS[hora];
  const banda = horizonte / cielo.length;
  const nubeBloques = ['..nnnn....', '.nnnnnnn..', 'nnnnnnnnnn'];
  return (
    <AbsoluteFill style={{ background: NEGRO }}>
      {cielo.map((c, i) => <div key={c} style={{ position: 'absolute', left: 0, top: i * banda, width: 720, height: banda + 1, background: c }} />)}
      {hora === 'noche'
        ? Array.from({ length: 24 }, (_, k) => ((f / 4 + k) % 6 < 4 ? <div key={k} style={{ position: 'absolute', left: Math.round(((k * 157) % 700) / 8) * 8, top: Math.round(((k * 89) % (horizonte - 120)) / 8) * 8, width: 8, height: 8, background: '#fff8c4' }} /> : null))
        : [0, 1, 2].map((k) => <Sprite key={k} filas={nubeBloques} paleta={{ n: nube }} px={12} x={((k * 300 + f * 1.5) % 960) - 160} y={140 + k * 150} />)}
      <div style={{ position: 'absolute', left: 0, top: horizonte, width: 720, height: 24, background: suelo }} />
      <div style={{ position: 'absolute', left: 0, top: horizonte + 24, width: 720, height: 1280 - horizonte - 24, background: '#b0622f', backgroundImage: 'linear-gradient(#7a3d17 4px, transparent 4px), linear-gradient(90deg, #7a3d17 4px, transparent 4px)', backgroundSize: '48px 48px' }} />
    </AbsoluteFill>
  );
};

const CARA = {
  normal: ['..ssssssss..', '..sssmmsss..'],
  feliz: ['..smssssms..', '..ssmmmmss..'],
  triste: ['..ssmmmmss..', '..smssssms..'],
} as const;
const PIERNAS = [
  ['...pppppp...', '...pp..pp...', '...pp..pp...', '..kkk..kkk..'],
  ['...pppppp...', '..pp....pp..', '..pp....pp..', '.kkk....kkk.'],
];
/** La persona en pixel art (12 × 15 bloques). `x, y` son sus pies; `camina` alterna las piernas. */
export const Personaje: React.FC<{ x: number; y: number; color?: string; pelo?: string; cara?: keyof typeof CARA; camina?: boolean; salto?: number; px?: number }> = ({ x, y, color = '#e83b4f', pelo = '#3b2417', cara = 'normal', camina, salto = 0, px = 12 }) => {
  const f = useCurrentFrame();
  const filas = [
    '...hhhhhh...', '..hhhhhhhh..', '..hssssssh..', '..sesssses..', ...CARA[cara], '...ssssss...',
    '..cccccccc..', '.cccccccccc.', '.sccccccccs.', '.s.cccccc.s.', ...PIERNAS[camina ? Math.floor(f / 6) % 2 : 0],
  ];
  return <Sprite filas={filas} paleta={{ h: pelo, s: '#f2c49b', e: NEGRO, m: '#c8504a', c: color, p: '#2b3a67', k: NEGRO }} px={px} x={x - 6 * px} y={y - filas.length * px - paso(salto, px)} />;
};

const Texto: React.FC<{ children: React.ReactNode; tam?: number; color?: string; style?: React.CSSProperties }> = ({ children, tam = 22, color = 'white', style }) => (
  <div style={{ fontFamily: PIXEL_FONT, fontSize: tam, color, lineHeight: 1.5, textShadow: `${tam / 6}px ${tam / 6}px 0 ${NEGRO}`, ...style }}>{children}</div>
);

export const HUD: React.FC<{ puntos?: number; vidas?: number; nivel?: string; desde?: number }> = ({ puntos = 0, vidas = 3, nivel = '1-1', desde = 0 }) => {
  const f = useCurrentFrame();
  const n = Math.round(interpolate(paso(f, 2), [desde, desde + 30], [0, puntos], clamp) / 10) * 10;
  return (
    <div style={{ position: 'absolute', left: 0, top: 0, width: 720, height: 96, background: NEGRO, borderBottom: '6px solid white', display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '0 28px', boxSizing: 'border-box' }}>
      <Texto tam={18}>PUNTOS<br />{String(n).padStart(6, '0')}</Texto>
      <div style={{ position: 'relative', width: 3 * 84, height: 64 }}>
        {Array.from({ length: 3 }, (_, k) => <Sprite key={k} filas={SPRITES.corazon} paleta={k < vidas ? P_OBJ : { ...P_OBJ, r: '#44446a', R: '#5a5a85' }} px={8} x={k * 84} y={0} />)}
      </div>
      <Texto tam={18} style={{ textAlign: 'right' }}>NIVEL<br />{nivel}</Texto>
    </div>
  );
};

export const Moneda: React.FC<{ x: number; y: number; desde: number; texto?: string }> = ({ x, y, desde, texto = '+100' }) => {
  const t = paso(useCurrentFrame(), 2) - desde;
  if (t < 0 || t > 30) return null;
  const sube = Math.min(t, 12) * 8;
  const giro = [1, 0.6, 0.15, 0.6][Math.floor(t / 2) % 4];
  return (
    <>
      <Sprite filas={SPRITES.moneda} paleta={P_OBJ} px={8} x={x} y={y - sube} style={{ transform: `scaleX(${giro})`, opacity: t > 16 ? 0 : 1 }} />
      {t > 8 && <Texto tam={24} color="#ffcc33" style={{ position: 'absolute', left: x - 16, top: y - sube - 40 - (t - 8) * 2 }}>{texto}</Texto>}
    </>
  );
};

export const Barra: React.FC<{ x: number; y: number; valor: number; etiqueta: string; desde: number; color?: string }> = ({ x, y, valor, etiqueta, desde, color = '#3ccf5c' }) => {
  const llenos = Math.round(interpolate(paso(useCurrentFrame(), 3), [desde, desde + 30], [0, Math.max(0, Math.min(1, valor)) * 10], clamp));
  return (
    <div style={{ position: 'absolute', left: x, top: y }}>
      <Texto tam={18} style={{ marginBottom: 10 }}>{etiqueta}</Texto>
      <div style={{ display: 'flex', gap: 6, padding: 6, background: NEGRO, border: '6px solid white' }}>
        {Array.from({ length: 10 }, (_, k) => <div key={k} style={{ width: 36, height: 36, background: k < llenos ? color : '#2a2a4a' }} />)}
      </div>
    </div>
  );
};

export const Dialogo: React.FC<{ texto: string; desde: number; quien?: string; top?: number }> = ({ texto, desde, quien, top = 930 }) => {
  const f = useCurrentFrame() - desde;
  if (f < 0) return null;
  const letras = Math.floor(f * 1.2);
  return (
    <div style={{ position: 'absolute', left: 30, top, width: 660, minHeight: 190, background: NEGRO, border: '6px solid white', boxShadow: `0 0 0 6px ${NEGRO}`, padding: '28px 30px', boxSizing: 'border-box' }}>
      {quien && <Texto tam={16} color="#ffcc33" style={{ position: 'absolute', top: -26, left: 24, background: NEGRO, border: '6px solid white', padding: '6px 12px' }}>{quien}</Texto>}
      <Texto tam={22}>{texto.slice(0, letras)}</Texto>
      {letras >= texto.length && Math.floor(f / 8) % 2 === 0 && <Texto tam={18} style={{ position: 'absolute', right: 22, bottom: 14 }}>▼</Texto>}
    </div>
  );
};

export const Nivel: React.FC<{ titulo: string; texto?: string; desde?: number }> = ({ titulo, texto, desde = 0 }) => {
  const f = useCurrentFrame() - desde;
  if (f < 0) return null;
  const ancho = Math.min(1, paso(f, 3) / 12);
  return (
    <AbsoluteFill style={{ background: NEGRO, alignItems: 'center', justifyContent: 'center', gap: 40 }}>
      <div style={{ overflow: 'hidden', width: 680 * ancho, display: 'flex', justifyContent: 'center' }}><Texto tam={56} color="#ffcc33" style={{ whiteSpace: 'nowrap' }}>{titulo}</Texto></div>
      {texto && f > 14 && <Texto tam={24} style={{ textAlign: 'center', maxWidth: 600 }}>{texto}</Texto>}
    </AbsoluteFill>
  );
};

export const Scanlines: React.FC = () => (
  <AbsoluteFill style={{ pointerEvents: 'none', backgroundImage: 'repeating-linear-gradient(rgba(0,0,0,0.16) 0 2px, transparent 2px 4px)', boxShadow: 'inset 0 0 120px rgba(0,0,0,0.45)' }} />
);
