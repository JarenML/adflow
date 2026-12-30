/**
 * Estilo Afiche (§28 del playbook): ilustración plana de afiche, pocos colores, formas grandes y títulos enormes.
 *   <Lamina src desde? acercar? posicion? />          la imagen a pantalla completa, con un empuje lento y recto
 *   <TituloAfiche lineas desde color? fondo? top? />  el título enorme en mayúsculas, una palabra o dos por línea;
 *                                                      cada línea entra deslizando detrás de su bloque de color
 *   <Bloque color desde dur? direccion? />            el corte: un bloque plano de color cubre la pantalla y se va
 *                                                      (la escena siguiente aparece detrás); direccion: arriba | izquierda | derecha
 *   <Forma tipo x y tam color desde />                circulo | semicirculo | franja | anillo: el adorno geométrico que entra
 *   <Dato numero texto x y desde color? />            el número grande en un círculo de color, con su texto debajo
 *   <Etiqueta texto x y desde color? />               la pastilla plana con 1 a 3 palabras que nombra algo de la imagen
 *   <Grano />                                         el grano de risografía encima de todo (va al final)
 *   AFICHE.verde | coral | mostaza | marino | crema   la paleta: la misma de las imágenes, nada fuera de ella
 * Sin contornos ni sombras: todo es color plano. Movimientos rectos con frenado suave, sin rebotes.
 */
import React from 'react';
import { AbsoluteFill, Easing, Img, interpolate, staticFile, useCurrentFrame, useVideoConfig } from 'remotion';
import { loadFont } from '@remotion/google-fonts/Anton';

const clamp = { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' } as const;
export const DISPLAY = loadFont('normal', { weights: ['400'], subsets: ['latin', 'latin-ext'] }).fontFamily;
export const AFICHE = { verde: '#1f5f5b', coral: '#ef6f5e', mostaza: '#f2b544', marino: '#1d2b4f', crema: '#f6ecd9' } as const;
const suave = Easing.bezier(0.22, 1, 0.36, 1);
const entra = (f: number, desde: number, dur = 12) => interpolate(f, [desde, desde + dur], [0, 1], { ...clamp, easing: suave });
const ruta = (src: string) => (src.startsWith('http') || src.startsWith('data:') ? src : staticFile(src));

export const Lamina: React.FC<{ src: string; desde?: number; acercar?: number; posicion?: string }> = ({ src, desde = 0, acercar = 1.06, posicion = 'center' }) => {
  const f = useCurrentFrame();
  const { durationInFrames } = useVideoConfig();
  const z = interpolate(f, [desde, durationInFrames], [1, acercar], clamp);
  return (
    <AbsoluteFill style={{ background: AFICHE.crema, overflow: 'hidden' }}>
      <Img src={ruta(src)} style={{ width: '100%', height: '100%', objectFit: 'cover', objectPosition: posicion, transform: `scale(${z})` }} />
    </AbsoluteFill>
  );
};

export const TituloAfiche: React.FC<{ lineas: string[]; desde: number; color?: string; fondo?: string; top?: number; tam?: number }> = ({ lineas, desde, color = AFICHE.crema, fondo = AFICHE.marino, top = 120, tam = 112 }) => {
  const f = useCurrentFrame();
  return (
    <div style={{ position: 'absolute', left: 40, top, display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: 8, zIndex: 20 }}>
      {lineas.map((l, k) => {
        const p = entra(f, desde + k * 5);
        return (
          <div key={k} style={{ background: fondo, padding: '4px 22px 0', clipPath: `inset(0 ${100 - p * 100}% 0 0)` }}>
            <div style={{ fontFamily: DISPLAY, fontSize: tam, lineHeight: 1.05, color, textTransform: 'uppercase', transform: `translateY(${(1 - p) * 40}px)` }}>{l}</div>
          </div>
        );
      })}
    </div>
  );
};

/** Cubre la pantalla con un color plano y se va por el otro lado: ponlo al final de una escena y al inicio de la siguiente (con salir). */
export const Bloque: React.FC<{ color?: string; desde: number; dur?: number; direccion?: 'arriba' | 'izquierda' | 'derecha'; salir?: boolean }> = ({ color = AFICHE.coral, desde, dur = 10, direccion = 'izquierda', salir }) => {
  const p = entra(useCurrentFrame(), desde, dur);
  const pos = salir ? p * 100 : (p - 1) * 100;
  const t = direccion === 'arriba' ? `translateY(${-pos}%)` : direccion === 'derecha' ? `translateX(${pos}%)` : `translateX(${-pos}%)`;
  // Al cubrir del todo se quita: desde ahí lo sostiene el Bloque con salir de la escena siguiente.
  if (salir ? p >= 1 : p <= 0 || p >= 1) return null;
  return <AbsoluteFill style={{ background: color, transform: t, zIndex: 40 }} />;
};

export const Forma: React.FC<{ tipo: 'circulo' | 'semicirculo' | 'franja' | 'anillo'; x: number; y: number; tam: number; color: string; desde: number; giro?: number }> = ({ tipo, x, y, tam, color, desde, giro = 0 }) => {
  const p = entra(useCurrentFrame(), desde, 14);
  if (p <= 0) return null;
  const base: React.CSSProperties = { position: 'absolute', left: x - tam / 2, top: y - tam / 2, width: tam, height: tam, transform: `rotate(${giro}deg) scale(${tipo === 'franja' ? 1 : p})`, zIndex: 10 };
  if (tipo === 'franja') return <div style={{ ...base, height: tam / 5, top: y - tam / 10, background: color, clipPath: `inset(0 ${100 - p * 100}% 0 0)` }} />;
  if (tipo === 'anillo') return <div style={{ ...base, borderRadius: '50%', border: `${tam / 9}px solid ${color}`, boxSizing: 'border-box' }} />;
  return <div style={{ ...base, background: color, borderRadius: tipo === 'circulo' ? '50%' : `${tam}px ${tam}px 0 0`, height: tipo === 'semicirculo' ? tam / 2 : tam }} />;
};

export const Dato: React.FC<{ numero: string; texto: string; x: number; y: number; desde: number; color?: string; tam?: number }> = ({ numero, texto, x, y, desde, color = AFICHE.mostaza, tam = 300 }) => {
  const f = useCurrentFrame();
  const p = entra(f, desde, 14);
  if (p <= 0) return null;
  return (
    <div style={{ position: 'absolute', left: x - tam / 2, top: y - tam / 2, width: tam, zIndex: 20, textAlign: 'center' }}>
      <div style={{ width: tam, height: tam, borderRadius: '50%', background: color, display: 'flex', alignItems: 'center', justifyContent: 'center', transform: `scale(${p})` }}>
        <div style={{ fontFamily: DISPLAY, fontSize: tam * Math.min(0.42, 1.25 / Math.max(1, numero.length)), color: AFICHE.marino }}>{numero}</div>
      </div>
      <div style={{ marginTop: 14, fontFamily: DISPLAY, fontSize: 40, color: AFICHE.marino, textTransform: 'uppercase', opacity: entra(f, desde + 8), background: AFICHE.crema, display: 'inline-block', padding: '2px 14px', whiteSpace: 'nowrap', transform: 'translateX(-50%)', marginLeft: '50%' }}>{texto}</div>
    </div>
  );
};

export const Etiqueta: React.FC<{ texto: string; x: number; y: number; desde: number; color?: string; tinta?: string }> = ({ texto, x, y, desde, color = AFICHE.mostaza, tinta = AFICHE.marino }) => {
  const p = entra(useCurrentFrame(), desde, 10);
  if (p <= 0) return null;
  return (
    <div style={{ position: 'absolute', left: x, top: y, background: color, color: tinta, fontFamily: DISPLAY, fontSize: 38, textTransform: 'uppercase', padding: '6px 22px', borderRadius: 999, transform: `translateY(${(1 - p) * 24}px)`, opacity: p, zIndex: 20 }}>
      {texto}
    </div>
  );
};

export const Grano: React.FC = () => (
  <AbsoluteFill style={{ pointerEvents: 'none', zIndex: 50, mixBlendMode: 'multiply', opacity: 0.22 }}>
    <svg width={720} height={1280}>
      <filter id="grano-afiche"><feTurbulence type="fractalNoise" baseFrequency="1.1" numOctaves={2} seed={7} /><feColorMatrix type="saturate" values="0" /></filter>
      <rect width={720} height={1280} filter="url(#grano-afiche)" />
    </svg>
  </AbsoluteFill>
);
