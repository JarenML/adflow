import React from 'react';
import { AbsoluteFill, Composition, Freeze, OffthreadVideo, interpolate, staticFile, useCurrentFrame } from 'remotion';
import { TransitionSeries, linearTiming } from '@remotion/transitions';
import { fade } from '@remotion/transitions/fade';
import { slide } from '@remotion/transitions/slide';
import { FEED_H, FPS, H, Recreacion, Stage, W, feedOffset, type Formato } from './common';
import { EscenaFinal, ESCENA_FINAL_DURACION_S } from './EscenaFinal';
import { Ejemplo } from './scenes/Ejemplo';
import { SceneVoice } from './voz';
import { Music, SceneSfx } from './audio';

// Project template for a new episode. The timeline below is an EXAMPLE that renders without material:
// replace it with the scenes of escenas.json. Pieces: common.tsx (Still, project, Plate, LogoFull, MARCA),
// ui.tsx (Scene, StepChip, Title, Caption, Persona, Cursor, BrowserLight, Tile, Arrow, Icon), flat.tsx
// (Mascota, Browser, Step), voz.tsx (takes and subtitles) and audio.tsx (effects and music).

/** Clip de IA aprobado: video en silencio (su voz va nivelada desde voz.tsx). */
export const aiClip = (name: string, trimBefore = 0): React.FC => () => (
  <AbsoluteFill style={{ backgroundColor: 'black' }}>
    <OffthreadVideo src={staticFile(`clips/${name}.mp4`)} muted trimBefore={trimBefore} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
    <Recreacion />
  </AbsoluteFill>
);

/** Escena final estándar encima del último cuadro congelado de la escena anterior. */
const Final = (Prev: React.FC, prevFrames: number): React.FC => () => (
  <AbsoluteFill>
    <Freeze frame={prevFrames - 1}><Prev /></Freeze>
    <EscenaFinal />
  </AbsoluteFill>
);

type Out = 'fade' | 'slide' | null; // transición hacia la escena siguiente (null = corte)
// feedY (opcional): centro de interés de la escena en px de 720×1280 para el 4:5 (por defecto, el
// centro de la zona segura). Úsalo solo si en `feed-<id>` queda cortado lo importante.
const SCENES: { id: string; s: number; C: React.FC; out?: Out; feedY?: number }[] = [
  { id: 'a1', s: 4, C: Ejemplo },
  { id: 'end', s: ESCENA_FINAL_DURACION_S, C: Final(Ejemplo, 4 * FPS) },
];

const frames = (s: number) => Math.round(s * FPS);

const WithVoice: React.FC<{ id: string; C: React.FC }> = ({ id, C }) => (
  <AbsoluteFill>
    <C />
    <SceneVoice scene={id} subtitles={id !== 'end'} />
    <SceneSfx scene={id} />
  </AbsoluteFill>
);

// La escena que sale se alarga T cuadros para cubrir la transición: cada escena sigue empezando
// donde la voz y la música la esperan y el total no cambia.
const T = 8;
const PRESENT = { fade: () => fade(), slide: () => slide({ direction: 'from-right' }) };

const STARTS = SCENES.map((_, i) => SCENES.slice(0, i).reduce((a, x) => a + frames(x.s), 0));

/** The 4:5 window follows each scene's feedY, gliding over 8 frames at each change. */
const FeedStage: React.FC<{ formato: Formato; children: React.ReactNode }> = ({ formato, children }) => {
  const frame = useCurrentFrame();
  let i = 0;
  while (i + 1 < SCENES.length && frame >= STARTS[i + 1]) i++;
  const here = feedOffset(SCENES[i].feedY);
  const before = i > 0 ? feedOffset(SCENES[i - 1].feedY) : here;
  const offset = interpolate(frame, [STARTS[i], STARTS[i] + 8], [before, here], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
  return <Stage formato={formato} offset={offset}>{children}</Stage>;
};

const Video: React.FC<{ formato?: Formato }> = ({ formato = '9x16' }) => (
  <>
    <Music scenes={SCENES} />
    <FeedStage formato={formato}>
    <TransitionSeries>
      {SCENES.map(({ id, s, C, out }) => (
        <React.Fragment key={id}>
          <TransitionSeries.Sequence durationInFrames={frames(s) + (out ? T : 0)}><WithVoice id={id} C={C} /></TransitionSeries.Sequence>
          {out && <TransitionSeries.Transition presentation={PRESENT[out]()} timing={linearTiming({ durationInFrames: T })} />}
        </React.Fragment>
      ))}
    </TransitionSeries>
    </FeedStage>
  </>
);

export const Root: React.FC = () => (
  <>
    {/* 9:16 (1080×1920 con --scale=1.5) y 4:5 (1080×1350): la misma línea de tiempo. */}
    <Composition id="Video" component={Video} durationInFrames={SCENES.reduce((a, x) => a + frames(x.s), 0)} fps={FPS} width={W} height={H} defaultProps={{ formato: '9x16' as Formato }} />
    <Composition id="Feed" component={Video} durationInFrames={SCENES.reduce((a, x) => a + frames(x.s), 0)} fps={FPS} width={W} height={FEED_H} defaultProps={{ formato: '4x5' as Formato }} />
    {/* Una composición por escena y formato: npx remotion still src/index.ts escena-<id> out.png --frame=N (y feed-<id>) */}
    {SCENES.map(({ id, s, C }) => (
      <Composition key={id} id={`escena-${id}`} component={() => <WithVoice id={id} C={C} />} durationInFrames={frames(s)} fps={FPS} width={W} height={H} />
    ))}
    {SCENES.map(({ id, s, C, feedY }) => (
      <Composition key={`feed-${id}`} id={`feed-${id}`} component={() => <Stage formato="4x5" offset={feedOffset(feedY)}><WithVoice id={id} C={C} /></Stage>} durationInFrames={frames(s)} fps={FPS} width={W} height={FEED_H} />
    ))}
  </>
);
