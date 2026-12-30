import React from 'react';
import { Audio, Sequence, staticFile, useCurrentFrame, useVideoConfig } from 'remotion';
import { CYAN, FONT, useSafeTop } from './common';

// Voces del episodio: importa aquí el .json de cada toma (public/voz/<id>.json, con {id, text, words:[{w,t}], file?, duration?})
// y regístrala en TAKES. Ejemplo:
//   import n01 from '../public/voz/n01.json';
//   export const TAKES = { n01 } as Record<string, Take>;
type Take = { id: string; text: string; file?: string; words: { w: string; t: number }[] };
export const TAKES: Record<string, Take> = {};

/** Which take plays in which scene, seconds after the scene starts, and its speed (≤ 1.15 per the prompt). */
export const VOICE_BY_SCENE: Record<string, { take: string; delay: number; rate?: number }> = {
  // s01: { take: 'n01', delay: 0.1, rate: 1.08 },
};

/**
 * Palabras clave que se pintan de un color cuando se dicen: la palabra sin
 * tildes ni signos, en minúsculas → color. Ej.: { mensajes: '#ffd43b' }.
 */
export const PALABRAS_CLAVE: Record<string, string> = {};

/**
 * Palabras clave que se encierran en una caja de selección (borde azul y puntos en las esquinas, como texto
 * seleccionado en un editor) cuando se dicen (estilo Ilustrado, §17; sirve en cualquier estilo): la palabra
 * sin tildes ni signos, en minúsculas. Ej.: ['contesta'].
 */
export const CAJAS_CLAVE: string[] = [];
const AZUL_CAJA = '#4f8cff';

/**
 * Emoji que entra antes de una palabra clave cuando se dice («los 💊 antibióticos», §1-F; sirve en cualquier
 * estilo): la palabra sin tildes ni signos, en minúsculas → emoji. Ej.: { zanahoria: '🥕', precio: '💰' }.
 */
export const EMOJIS_CLAVE: Record<string, string> = {};

const norm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-zñ0-9]/g, '');

/** Display tokens with their start time. */
export const timedTokens = (take: Take) => {
  const tokens = take.text.split(/\s+/).filter(Boolean);
  const ev = take.words.filter((w) => norm(w.w));
  let k = 0;
  return tokens.map((tok) => {
    const key = norm(tok);
    while (k < ev.length && norm(ev[k].w) !== key && !norm(ev[k].w).startsWith(key)) k++;
    const t = k < ev.length ? ev[k].t : ev[ev.length - 1]?.t ?? 0;
    k++;
    return { w: tok, t };
  });
};

/** Splits into lines of up to 3 words, breaking after punctuation. */
const chunk = (toks: { w: string; t: number }[]) => {
  const out: { w: string; t: number }[][] = [];
  let cur: { w: string; t: number }[] = [];
  for (const tk of toks) {
    cur.push(tk);
    if (cur.length === 3 || /[.,;:!?…]$/.test(tk.w)) { out.push(cur); cur = []; }
  }
  if (cur.length) out.push(cur);
  return out;
};

/** Word-by-word subtitles: whole line laid out from the start, unsaid words at opacity 0, active word in cyan. */
export const Subtitles: React.FC<{ take: Take; top?: number; rate?: number }> = ({ take, top = 915, rate = 1 }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const now = (frame / fps) * rate;
  // Two lines of 44 px at most: same place in 9:16, moved up only if the 4:5 window would cut them.
  const y = useSafeTop(top, 110);
  const lines = chunk(timedTokens(take));
  const idx = lines.findIndex((l, i) => now >= l[0].t - 0.03 && (i === lines.length - 1 || now < lines[i + 1][0].t - 0.03));
  if (idx < 0) return null;
  const line = lines[idx];
  const end = take.words[take.words.length - 1].t + 0.9;
  if (now > end) return null;
  return (
    <div style={{ position: 'absolute', left: 66, right: 66, top: y, display: 'flex', justifyContent: 'center', flexWrap: 'wrap', columnGap: 12, textAlign: 'center', fontFamily: FONT, fontWeight: 800, fontSize: 44, lineHeight: 1.15, zIndex: 30 }}>
      {line.map((tk, i) => {
        const said = now >= tk.t - 0.03;
        const active = said && (i === line.length - 1 || now < line[i + 1].t - 0.03);
        const clave = PALABRAS_CLAVE[norm(tk.w)];
        const caja = said && CAJAS_CLAVE.includes(norm(tk.w));
        return (
          <span key={i} style={{ position: 'relative', opacity: said ? 1 : 0, color: clave ?? (active ? CYAN : 'white'), WebkitTextStroke: '7px #0b1530', paintOrder: 'stroke fill', textShadow: '0 4px 12px rgba(0,0,0,0.5)', transform: `scale(${active ? 1.06 : 1})`, padding: caja ? '0 6px' : undefined }}>
            {caja && (
              <span style={{ position: 'absolute', inset: '2px -2px', border: `2.5px solid ${AZUL_CAJA}`, borderRadius: 4, background: 'rgba(79,140,255,0.2)', zIndex: -1 }}>
                {([[0, 0], [0, 1], [1, 0], [1, 1]] as const).map(([v, h], k) => (
                  <span key={k} style={{ position: 'absolute', width: 10, height: 10, borderRadius: '50%', background: 'white', border: `2px solid ${AZUL_CAJA}`, [v ? 'bottom' : 'top']: -6, [h ? 'right' : 'left']: -6 }} />
                ))}
              </span>
            )}
            {EMOJIS_CLAVE[norm(tk.w)] && <span style={{ display: 'inline-block', WebkitTextStroke: 0, marginRight: 8, transform: `scale(${said ? 1 : 0})` }}>{EMOJIS_CLAVE[norm(tk.w)]}</span>}
            {tk.w}
          </span>
        );
      })}
    </div>
  );
};

/** Voice + subtitles for one scene. */
export const SceneVoice: React.FC<{ scene: string; subtitles?: boolean }> = ({ scene, subtitles = true }) => {
  const { fps } = useVideoConfig();
  const v = VOICE_BY_SCENE[scene];
  if (!v) return null;
  const take = TAKES[v.take];
  return (
    <Sequence from={Math.round(v.delay * fps)} layout="none">
      <Audio src={staticFile(take.file?.includes('/') ? take.file : `voz/${take.file ?? `${v.take}.wav`}`)} playbackRate={v.rate ?? 1} />
      {subtitles && <Subtitles take={take} rate={v.rate ?? 1} />}
    </Sequence>
  );
};
