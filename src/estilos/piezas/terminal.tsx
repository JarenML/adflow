/**
 * Estilo Terminal (§31 del playbook): todo hecho de caracteres verdes sobre negro, como una consola. Las
 * figuras se arman con letras, los textos se escriben con cursor y los datos salen como un registro.
 *   <Pantalla>…</Pantalla>                  el fondo: negro, brillo de fósforo, líneas de barrido y viñeta
 *   <Escribe texto x y desde vel? tam? color? prompt? />
 *                                            una línea que se escribe letra a letra con cursor parpadeante;
 *                                            prompt: el «$ » del comienzo (por defecto, sí)
 *   <Ascii de x y desde ancho? tam? color? />  cualquier emoji o palabra rehecha con caracteres (🤖, 📱, «24/7»):
 *                                            entra descifrándose (letras al azar que se asientan)
 *   <Registro lineas x y desde cada? tam? /> líneas de log que aparecen una tras otra: «[ok] 23:14 cita
 *                                            agendada» ([ok] verde, [!] ámbar, [x] rojo)
 *   <Barra etiqueta x y desde hasta pct? ancho? />  la barra de progreso [██████······] que se llena hasta pct
 *   <Caja x y ancho alto titulo? desde />   un marco hecho con ┌─┐│└┘ que se dibuja
 *   <Glitch desde dur? />                   el corte: franjas que se desplazan unos frames (va encima de todo)
 *   VERDE · AMBAR · ROJO · TENUE            los colores; nada fuera de ellos
 */
import React, { useMemo } from 'react';
import { AbsoluteFill, interpolate, useCurrentFrame } from 'remotion';
import { loadFont } from '@remotion/google-fonts/JetBrainsMono';

export const MONO = loadFont('normal', { weights: ['400', '700'], subsets: ['latin', 'latin-ext'] }).fontFamily;
export const VERDE = '#39ff7a';
export const AMBAR = '#ffc23d';
export const ROJO = '#ff5a5a';
export const TENUE = '#1f7a45';
const brillo = (c: string) => `0 0 6px ${c}aa, 0 0 18px ${c}55`;
const RAMPA = ' .:-=+*#%@';
const AZAR = '01$#%&*+=<>/\\|{}[]ABCDEFGHJKLMNPRSTUVXYZ';
const hash = (n: number) => { const x = Math.sin(n * 127.1) * 43758.5453; return x - Math.floor(x); };

export const Pantalla: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const f = useCurrentFrame();
  return (
    <AbsoluteFill style={{ background: 'radial-gradient(ellipse at 50% 45%, #04140b 0%, #010603 70%, #000 100%)', fontFamily: MONO, opacity: 0.96 + 0.04 * hash(Math.floor(f / 2)) }}>
      {children}
      <AbsoluteFill style={{ background: 'repeating-linear-gradient(0deg, rgba(0,0,0,0.28) 0px, rgba(0,0,0,0.28) 1px, transparent 1px, transparent 4px)', pointerEvents: 'none' }} />
      <AbsoluteFill style={{ background: `linear-gradient(transparent ${(f * 7) % 140 - 20}%, rgba(57,255,122,0.05) ${(f * 7) % 140 - 12}%, transparent ${(f * 7) % 140 - 4}%)` }} />
      <AbsoluteFill style={{ boxShadow: 'inset 0 0 160px rgba(0,0,0,0.9)' }} />
    </AbsoluteFill>
  );
};

export const Escribe: React.FC<{ texto: string; x: number; y: number; desde: number; vel?: number; tam?: number; color?: string; prompt?: boolean }> = ({ texto, x, y, desde, vel = 1.6, tam = 30, color = VERDE, prompt = true }) => {
  const f = useCurrentFrame();
  if (f < desde) return null;
  const n = Math.min(texto.length, Math.floor((f - desde) * vel));
  const cursor = n < texto.length || Math.floor(f / 12) % 2 === 0;
  return (
    <div style={{ position: 'absolute', left: x, top: y, fontFamily: MONO, fontSize: tam, color, textShadow: brillo(color), whiteSpace: 'pre' }}>
      {prompt && <span style={{ color: TENUE }}>$ </span>}{texto.slice(0, n)}
      <span style={{ display: 'inline-block', width: tam * 0.6, height: tam * 1.05, verticalAlign: 'text-bottom', background: cursor ? color : 'transparent', boxShadow: cursor ? brillo(color) : undefined }} />
    </div>
  );
};

/** Text or emoji → rows of characters by brightness (drawn once on a canvas, read back). */
const aCaracteres = (de: string, ancho: number): string[] => {
  // Drawn on a square canvas; a character cell is ~0.6 as wide as tall, so read 0.6 rows per column.
  const lado = ancho, alto = Math.round(ancho * 0.6);
  const c = document.createElement('canvas');
  c.width = lado; c.height = lado;
  const g = c.getContext('2d')!;
  g.fillStyle = '#000'; g.fillRect(0, 0, lado, lado);
  g.textAlign = 'center'; g.textBaseline = 'middle';
  const emoji = /\p{Extended_Pictographic}/u.test(de);
  const t = emoji ? lado * 0.86 : Math.min(lado * 0.8, (lado * 1.5) / Math.max(1, de.length));
  g.font = `900 ${t}px "Segoe UI Emoji", "Noto Color Emoji", Arial, sans-serif`;
  g.fillStyle = '#fff';
  g.fillText(de, lado / 2, lado / 2 + t * 0.04);
  const px = g.getImageData(0, 0, lado, lado).data;
  return Array.from({ length: alto }, (_, r) => {
    const yy = Math.min(lado - 1, Math.floor(((r + 0.5) / alto) * lado));
    return Array.from({ length: lado }, (_, xx) => {
      const i = (yy * lado + xx) * 4, a = px[i + 3] / 255;
      const l = ((0.3 * px[i] + 0.59 * px[i + 1] + 0.11 * px[i + 2]) / 255) * a;
      return RAMPA[Math.min(RAMPA.length - 1, Math.floor(Math.pow(l, 0.8) * RAMPA.length))];
    }).join('');
  });
};

export const Ascii: React.FC<{ de: string; x: number; y: number; desde: number; ancho?: number; tam?: number; color?: string }> = ({ de, x, y, desde, ancho = 48, tam = 12, color = VERDE }) => {
  const f = useCurrentFrame();
  const filas = useMemo(() => aCaracteres(de, ancho), [de, ancho]);
  if (f < desde) return null;
  const t = f - desde;
  return (
    <pre style={{ position: 'absolute', left: x, top: y, margin: 0, fontFamily: MONO, fontWeight: 700, fontSize: tam, lineHeight: 1, letterSpacing: 0, color, textShadow: brillo(color) }}>
      {filas.map((fila, r) => Array.from(fila, (ch, k) => {
        if (ch === ' ') return ' ';
        const llega = 4 + hash(r * 131 + k) * 18; // each character settles at its own frame
        if (t >= llega) return Math.floor((f + r + k) / 3) % 17 === 0 && hash(r + k * 7 + f) > 0.9 ? AZAR[Math.floor(hash(f + k) * AZAR.length)] : ch;
        return t < llega * 0.3 ? ' ' : AZAR[Math.floor(hash(r * 31 + k * 17 + f) * AZAR.length)];
      }).join('')).join('\n')}
    </pre>
  );
};

export const Registro: React.FC<{ lineas: string[]; x: number; y: number; desde: number; cada?: number; tam?: number }> = ({ lineas, x, y, desde, cada = 10, tam = 24 }) => {
  const f = useCurrentFrame();
  if (f < desde) return null;
  const tono = (l: string) => (l.startsWith('[x]') ? ROJO : l.startsWith('[!]') ? AMBAR : VERDE);
  return (
    <div style={{ position: 'absolute', left: x, top: y, fontFamily: MONO, fontSize: tam, lineHeight: 1.5, whiteSpace: 'pre' }}>
      {lineas.map((l, i) => {
        const t = f - desde - i * cada;
        if (t < 0) return null;
        const etiqueta = l.match(/^\[[^\]]*\]/)?.[0] ?? '';
        const resto = l.slice(etiqueta.length).slice(0, Math.max(0, Math.floor(t * 2.4)));
        return (
          <div key={i}>
            <span style={{ color: tono(l), textShadow: brillo(tono(l)), fontWeight: 700 }}>{etiqueta}</span>
            <span style={{ color: VERDE, textShadow: brillo(VERDE), opacity: 0.85 }}>{resto}</span>
          </div>
        );
      })}
    </div>
  );
};

export const Barra: React.FC<{ etiqueta: string; x: number; y: number; desde: number; hasta: number; pct?: number; ancho?: number; tam?: number }> = ({ etiqueta, x, y, desde, hasta, pct = 100, ancho = 20, tam = 24 }) => {
  const f = useCurrentFrame();
  if (f < desde) return null;
  const p = interpolate(f, [desde, hasta], [0, pct], { extrapolateRight: 'clamp' });
  const llenos = Math.round((p / 100) * ancho);
  const color = p >= 100 ? VERDE : AMBAR;
  return (
    <div style={{ position: 'absolute', left: x, top: y, fontFamily: MONO, fontSize: tam, color, textShadow: brillo(color), whiteSpace: 'pre' }}>
      {etiqueta} [{'█'.repeat(llenos)}<span style={{ color: TENUE, textShadow: 'none' }}>{'·'.repeat(ancho - llenos)}</span>] {String(Math.round(p)).padStart(3)}%
    </div>
  );
};

export const Caja: React.FC<{ x: number; y: number; ancho: number; alto: number; titulo?: string; desde: number; tam?: number; color?: string }> = ({ x, y, ancho, alto, titulo, desde, tam = 22, color = TENUE }) => {
  const f = useCurrentFrame();
  if (f < desde) return null;
  const p = interpolate(f, [desde, desde + 10], [0, 1], { extrapolateRight: 'clamp' });
  const w = Math.max(2, Math.round(ancho * p)), cab = titulo ? `┤ ${titulo} ├` : '';
  const arriba = '┌' + (cab + '─'.repeat(Math.max(0, w - 2 - cab.length))).slice(0, w - 2) + '┐';
  const filas = [arriba, ...Array.from({ length: Math.round((alto - 2) * p) }, () => '│' + ' '.repeat(w - 2) + '│'), '└' + '─'.repeat(w - 2) + '┘'];
  return <pre style={{ position: 'absolute', left: x, top: y, margin: 0, fontFamily: MONO, fontSize: tam, lineHeight: 1.15, color, textShadow: brillo(color) }}>{filas.join('\n')}</pre>;
};

export const Glitch: React.FC<{ desde: number; dur?: number }> = ({ desde, dur = 6 }) => {
  const f = useCurrentFrame();
  if (f < desde || f >= desde + dur) return null;
  return (
    <AbsoluteFill style={{ pointerEvents: 'none' }}>
      {Array.from({ length: 7 }, (_, i) => (
        <div key={i} style={{ position: 'absolute', left: 0, right: 0, top: `${hash(f * 9 + i) * 100}%`, height: 6 + hash(i + f) * 40, background: hash(i * 3 + f) > 0.5 ? 'rgba(57,255,122,0.35)' : 'rgba(0,0,0,0.85)', transform: `translateX(${(hash(f + i * 5) - 0.5) * 80}px)` }} />
      ))}
    </AbsoluteFill>
  );
};
