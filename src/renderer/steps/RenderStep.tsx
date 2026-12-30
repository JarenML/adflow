// Render final. With a video, two columns: on the left the video (9:16 / 4:5) and the tool to flag a
// moment for Claude, staying in view; on the right what decides the approval, in reading order: the
// video's header with «Aprobar y seguir», changes the video does not have yet, the automatic checks,
// the manual review (checkable) and the material used. Without a video, the material and the button
// that builds and renders it.
import { useRef, useState, type ReactNode } from 'react';
import {
  Activity,
  CheckCircle2,
  CircleAlert,
  Clapperboard,
  Clock,
  Film,
  Flag,
  FolderOpen,
  HardDrive,
  ImageIcon,
  Info,
  MessageSquare,
  Mic,
  LocateFixed,
  Plus,
  RefreshCw,
  Video,
  Volume2,
  Wand2,
  X,
} from 'lucide-react';
import { formatMark, type EpisodeState } from '@shared/types';
import { isClipScene, sceneDuration, sceneKind, type Scene } from '@shared/schemas';
import type { ChatTarget } from '../components/BrainPanel';
import { api, useActivity, useLive } from '../lib/api';
import { RenderProgress } from '../components/RenderProgress';
import { Button, Card, cx, Tag, Tooltip } from '../components/ui';
import { ApproveButton } from '../components/ApproveButton';
import { FormatSwitch } from '../components/FormatSwitch';
import { StyleChooser } from '../components/StyleChooser';
import { EPISODE_STYLES, stylesFor } from '@shared/visualStyles';
import { DEFAULT_FORMAT } from '@shared/playbookConfig';

/** Height of the player: as tall as the window allows, so the left column stays fully in view. */
const PLAYER_H = 'clamp(240px, calc(100vh - 450px), 620px)';

const shortDate = (iso: string) => new Date(iso).toLocaleString('es-PE', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

/** A small «i» that explains something on hover or focus. */
function InfoTip({ children, label }: { children: ReactNode; label: string }) {
  return (
    <Tooltip content={children}>
      <button type="button" className="no-drag grid size-5 place-items-center rounded-full text-faint hover:text-ink focus-visible:text-ink focus-visible:outline-none" aria-label={label}>
        <Info className="size-3.5" />
      </button>
    </Tooltip>
  );
}

/** The title of a section inside the right column, with an optional note on the right. */
/** «Estilo visual» in Render final: changeable before and after a render (then «Renderizar con los cambios» brings it in). */
function StyleCard({ episode, rendered }: { episode: EpisodeState; rendered: boolean }) {
  // After Preparación only the montage styles change; a format without images, or a style that wrote the script, keeps its look.
  const shape = { skipSteps: (['images', 'videos'] as const).filter((s) => episode.steps[s].skipped), ...((episode.format ?? DEFAULT_FORMAT) === DEFAULT_FORMAT && { only: EPISODE_STYLES }) };
  const offer = stylesFor(shape, { locked: true, current: episode.visualStyle });
  if (offer.length < 2) return null;
  return (
    <Card className="p-5">
      <SectionHead
        title="Estilo visual"
        info={rendered ? 'Si lo cambias, el video actual queda igual hasta que pulses «Renderizar con los cambios».' : 'Se aplica al armar el video. 2.5D, 3D y Cinemático tardan un poco más en renderizar.'}
      />
      <div className="mt-3">
        <StyleChooser value={episode.visualStyle} shape={shape} offer={offer} min={130} onChange={(visualStyle) => void api.patchEpisode(episode.id, { visualStyle })} />
      </div>
    </Card>
  );
}

function SectionHead({ title, right, info }: { title: string; right?: ReactNode; info?: ReactNode }) {
  return (
    <div className="mb-3 flex items-center justify-between gap-3">
      <div className="flex items-center gap-1">
        <h3 className="text-[14px] font-semibold text-ink">{title}</h3>
        {info && <InfoTip label={`Sobre ${title.toLowerCase()}`}>{info}</InfoTip>}
      </div>
      {right}
    </div>
  );
}

/** One measured check of the final video, as a row: what, the value, the target and whether it passes. */
function CheckRow({ ok, icon, label, value, target, action }: { ok: boolean; icon: ReactNode; label: string; value: string; target: string; action?: ReactNode }) {
  return (
    <li className="flex items-center gap-3 px-4 py-3">
      <span className={cx('grid size-8 shrink-0 place-items-center rounded-lg', ok ? 'bg-ok/10 text-ok' : 'bg-warn/10 text-warn')} aria-hidden="true">
        {icon}
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-[12.5px] text-mute">{label}</p>
        <p className="truncate text-[11.5px] text-faint" title={target}>
          {target}
        </p>
      </div>
      {action ?? (
        <span className={cx('shrink-0 text-right text-[14px] font-semibold tabular-nums', ok ? 'text-ink' : 'text-warn')}>
          {value}
        </span>
      )}
      {ok ? <CheckCircle2 className="size-4 shrink-0 text-ok" aria-label="Cumple" /> : <CircleAlert className="size-4 shrink-0 text-warn" aria-label="No cumple" />}
    </li>
  );
}

/** The material of the episode, as compact counters (scenes, images, clips, voice lines). */
const KIND_LABEL = { logo: 'Logo', final: 'Cierre', '2d': '2D', real: 'Imagen', other: 'Escena' } as const;

/** The scenes in order, as the video will run: what Claude is going to assemble. */
function Storyboard({ scenes, imgs, clips, totalS }: { scenes: Scene[]; imgs: { sceneId: string; url?: string; exists: boolean }[]; clips: { sceneId: string; url?: string; imageUrl?: string; exists: boolean }[]; totalS: number }) {
  if (!scenes.length) return null;
  return (
    <Card className="p-5">
      <SectionHead title="Guion visual" right={<span className="text-[12px] text-faint">{scenes.length} escenas · ≈ {Math.round(totalS)} s</span>} />
      <ol className="flex gap-2 overflow-x-auto pb-2">
        {scenes.map((sc) => {
          const clip = isClipScene(sc) ? clips.find((c) => c.sceneId === sc.id) : undefined;
          const img = imgs.find((i) => i.sceneId === sc.id && i.exists);
          const thumb = clip?.imageUrl ?? img?.url;
          const kind = clip ? 'Clip' : KIND_LABEL[sceneKind(sc.tipo)];
          const lacks = clip ? !clip.exists : sceneKind(sc.tipo) === 'real' && !img;
          return (
            <li key={sc.id} className="w-[84px] shrink-0">
              <div className={cx('relative aspect-[9/16] overflow-hidden rounded-lg border bg-[#0a0c11]', lacks ? 'border-warn/40' : 'border-line')}>
                {thumb ? (
                  <img src={thumb} alt="" className="absolute inset-0 size-full object-cover" loading="lazy" />
                ) : (
                  <span className="absolute inset-0 grid place-items-center text-faint">{sceneKind(sc.tipo) === 'logo' || sceneKind(sc.tipo) === 'final' ? <Film className="size-4" /> : <ImageIcon className="size-4" />}</span>
                )}
                {clip && <Video className="absolute right-1 top-1 size-3.5 text-white drop-shadow" aria-hidden="true" />}
                <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 to-transparent px-1.5 pb-1 pt-4 text-[10px] text-white/85">{sceneDuration(sc).toFixed(1).replace('.0', '')} s</span>
              </div>
              <p className="mt-1 flex items-center justify-between gap-1 text-[10.5px]">
                <span className="font-mono font-semibold text-mute">{sc.id}</span>
                <span className={cx('truncate', lacks ? 'text-warn' : 'text-faint')}>{lacks ? 'Falta' : kind}</span>
              </p>
            </li>
          );
        })}
      </ol>
    </Card>
  );
}

function MaterialRow({ assets }: { assets: { label: string; icon: ReactNode; have: number; total: number }[] }) {
  return (
    <ul className="grid grid-cols-2 gap-2 @lg:grid-cols-4">
      {assets.map((a) => {
        const short = a.have < a.total;
        return (
          <li key={a.label} className={cx('flex items-center gap-2.5 rounded-xl border px-3 py-2.5', short ? 'border-warn/30 bg-warn/5' : 'border-line bg-panel-2/40')}>
            <span className={cx('shrink-0', short ? 'text-warn' : 'text-faint')} aria-hidden="true">
              {a.icon}
            </span>
            <div className="min-w-0">
              <p className="truncate text-[11px] text-faint">{a.label}</p>
              <p className={cx('text-[14px] font-semibold tabular-nums', short ? 'text-warn' : 'text-ink')}>
                {a.have}
                <span className="text-[12px] font-normal text-faint"> / {a.total}</span>
              </p>
            </div>
          </li>
        );
      })}
    </ul>
  );
}

export function RenderStep({ episode, target, onTarget }: { episode: EpisodeState; target?: ChatTarget; onTarget?: (t?: ChatTarget) => void }) {
  const [data] = useLive(
    async () => {
      const [s, imgs, clips, lines, video, feed, report, ownProject] = await Promise.all([
        api.script(episode.id),
        api.images(episode.id),
        api.clips(episode.id),
        api.narration(episode.id),
        api.finalVideo(episode.id),
        api.feedVideo(episode.id),
        api.renderReport(episode.id),
        api.hasProject(episode.id),
      ]);
      return { scenes: s.script?.escenas.length ?? 0, sceneList: s.script?.escenas ?? [], imgs, clips, lines, video, feed, report, ownProject };
    },
    [episode.id],
    episode.id,
  );
  const st = episode.steps.render.status;
  const working = st === 'working';
  // This run's activity (since the step went to «working»), for the progress on the page.
  const activity = useActivity(episode.id);
  const since = Date.parse(episode.steps.render.updatedAt ?? '') || Date.now();
  const runEvents = working ? activity.filter((a) => a.step === 'render' && Date.parse(a.at) >= since - 1000) : [];
  const [showFeed, setShowFeed] = useState(false);
  // The video on screen (9:16 or 4:5) and its length, to flag a moment of it for Claude.
  const player = useRef<HTMLVideoElement | null>(null);
  const [duration, setDuration] = useState(0);
  // A jump asked for the other format: done once its video has loaded.
  const [pendingSeek, setPendingSeek] = useState<number | null>(null);
  const isFeed = showFeed && Boolean(data?.feed);
  const format = isFeed ? ('feed' as const) : ('reels' as const);
  const mark = target?.mark;
  const flag = () => {
    const v = player.current;
    if (!v || !onTarget) return;
    v.pause();
    const at = Math.round(v.currentTime * 100) / 100;
    onTarget({ mark: { at, format }, label: `Video final · ${formatMark(at)} (${format === 'feed' ? '4:5' : '9:16'})` });
  };
  const goToMark = () => {
    if (!mark) return;
    const feedMark = mark.format === 'feed';
    if (feedMark !== isFeed) {
      setPendingSeek(mark.at);
      setShowFeed(feedMark);
    } else if (player.current) {
      player.current.currentTime = mark.at;
      player.current.pause();
    }
  };
  const [cropping, setCropping] = useState(false);
  const [cropError, setCropError] = useState<string | null>(null);
  const crop = async () => {
    setCropping(true);
    setCropError(null);
    try {
      await api.cropFeed(episode.id);
    } catch (err) {
      setCropError(String((err as Error).message ?? err).replace(/^.*?Error: /, ''));
    } finally {
      setCropping(false);
    }
  };
  const report = data?.report;
  const assets = [
    { label: 'Escenas', icon: <Clapperboard className="size-4" />, have: data?.scenes ?? 0, total: data?.scenes ?? 0 },
    { label: 'Imágenes', icon: <ImageIcon className="size-4" />, have: data?.imgs.filter((i) => i.exists).length ?? 0, total: data?.imgs.length ?? 0 },
    { label: 'Clips', icon: <Video className="size-4" />, have: data?.clips.filter((c) => c.exists).length ?? 0, total: data?.clips.length ?? 0 },
    { label: 'Frases de voz', icon: <Mic className="size-4" />, have: data?.lines.filter((l) => l.url).length ?? 0, total: data?.lines.length ?? 0 },
  ];
  const missing = assets.filter((a) => a.have < a.total).map((a) => a.label.toLowerCase());
  // What the project has that the video does not: a new narrator voice and the changes asked in the chat.
  const pending = [
    ...(episode.steps.render.outdated ? [{ voice: true, upstream: false, text: 'Voz del narrador nueva (cambió una frase del guion)' }] : []),
    ...(episode.steps.render.upstream ?? []).map((text) => ({ voice: false, upstream: true, text })),
    ...(episode.steps.render.unrendered ?? []).map((text) => ({ voice: false, upstream: false, text })),
  ];
  const durationOk = report?.durationS != null && report.durationS >= 40 && report.durationS <= 50;
  const sizeOk = report ? report.sizeMB < 100 : false;
  // Turned off on purpose in Preparación: not a failure.
  const feedOk = Boolean(data?.feed) || episode.feed45 === false;
  // Ritmo del montaje: only for renders made since it is measured.
  const rhythm = report?.rhythm;
  const rhythmOk = rhythm ? rhythm.warnings.length === 0 : null;
  const checks = [durationOk, sizeOk, !!report?.mastered, feedOk, ...(rhythmOk === null ? [] : [rhythmOk])];
  const [showSheet, setShowSheet] = useState(false);
  const askRhythm = () => rhythm?.ask && api.act(episode.id, { step: 'render', type: 'feedback', message: rhythm.ask });
  const rerender = () => api.act(episode.id, { step: 'render', type: 'rerender' });

  // Why there is no 4:5, and what can be done about it.
  const feedNote = data?.feed
    ? null
    : episode.feed45 === false
      ? 'Apagado en Preparación'
      : data?.ownProject === false
        ? 'Episodio armado fuera de AdFlow: se saca recortando el 9:16 a la zona segura'
        : report?.feedNote
          ? report.feedNote
          : 'Todavía no se ha creado';
  const canMakeFeed = !data?.feed && episode.feed45 !== false && (data?.ownProject === false || !report?.feedNote);

  if (!data) return <div className="shimmer h-[420px] rounded-2xl" aria-busy="true" />;

  const progress = working && (
    <RenderProgress
      events={runEvents}
      feed45={episode.feed45 !== false}
      since={since}
      thumbs={data.imgs.filter((i) => i.exists && i.url).map((i) => i.url!)}
    />
  );

  const totalS = data.sceneList.reduce((t, sc) => t + sceneDuration(sc), 0);

  // ── No video yet: the material, and the button that builds and renders it ──
  if (!data.video)
    return (
      <div className="@container space-y-5">
        <Card className="relative overflow-hidden p-6">
          <div className="absolute -right-16 -top-16 size-64 rounded-full brand-gradient opacity-10 blur-3xl" aria-hidden="true" />
          <div className="relative flex items-start gap-4">
            <div className="grid size-11 shrink-0 place-items-center rounded-xl brand-gradient text-white">
              <Film className={cx('size-5', working && 'animate-pulse')} />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2">
                <h3 className="text-[15px] font-semibold">{working ? 'Montando y renderizando…' : 'Montaje con Remotion'}</h3>
                {working && <Tag tone="brand">En curso</Tag>}
                <InfoTip label="Cómo se arma el video">
                  AdFlow prepara el proyecto con la plantilla del playbook y el material del episodio. Claude monta las escenas (2D, logo, cierre, voces, subtítulos y efectos) y AdFlow renderiza a
                  1080×1920, masteriza el audio a −14 LUFS y guarda el MP4 en la carpeta del episodio. La primera vez se instala Remotion y tarda unos minutos más.
                </InfoTip>
              </div>
              <p className="mt-1 max-w-xl text-[13px] leading-relaxed text-mute">
                {working
                  ? 'Claude monta las escenas y AdFlow renderiza el video. Puedes seguir el avance en el panel de Claude.'
                  : 'Claude monta las escenas con el material de abajo y AdFlow renderiza el video final (9:16 y 4:5) con el audio masterizado.'}
              </p>
              {progress && <div className="mt-4">{progress}</div>}
              {episode.steps.render.error && (
                <p className="selectable mt-3 rounded-lg border border-bad/30 bg-bad/5 px-3 py-2 text-[12.5px] text-bad" role="alert">
                  {episode.steps.render.error}
                </p>
              )}
              {!working && (
                <Button className="mt-4" variant="primary" size="lg" icon={<Wand2 className="size-4" />} onClick={() => api.act(episode.id, { step: 'render', type: 'build' })}>
                  {episode.steps.render.error ? 'Intentar de nuevo' : 'Armar y renderizar'}
                </Button>
              )}
            </div>
          </div>
          {!working && (
            <ul className="relative mt-5 flex flex-wrap gap-2 border-t border-line pt-4 text-[12px]">
              {[
                ['Formatos', episode.feed45 === false ? '9:16 · 1080×1920 (4:5 apagado)' : '9:16 · 1080×1920 y 4:5 · 1080×1350'],
                ['Duración', `≈ ${Math.round(totalS)} s · objetivo 40–50 s`],
                ['Audio', 'Masterizado a −14 LUFS'],
                ['Voz', episode.voice?.voiceName ?? 'Sin elegir'],
              ].map(([k, v]) => (
                <li key={k} className="rounded-lg border border-line bg-panel-2/50 px-2.5 py-1.5">
                  <span className="text-faint">{k} </span>
                  <span className={cx(k === 'Duración' && (totalS < 40 || totalS > 50) ? 'text-warn' : 'text-ink')}>{v}</span>
                </li>
              ))}
            </ul>
          )}
        </Card>
        {!working && <StyleCard episode={episode} rendered={false} />}
        {!working && <Storyboard scenes={data.sceneList} imgs={data.imgs} clips={data.clips} totalS={totalS} />}
        <Card className="p-5">
          <SectionHead
            title="Material del episodio"
            right={
              <Button size="sm" variant="ghost" icon={<FolderOpen className="size-3.5" />} onClick={() => api.openPath(episode.dir)}>
                Abrir carpeta
              </Button>
            }
          />
          <MaterialRow assets={assets} />
          {missing.length > 0 && (
            <p className="mt-3 flex items-start gap-1.5 text-[12px] leading-snug text-warn">
              <CircleAlert className="mt-px size-3.5 shrink-0" /> Falta material ({missing.join(', ')}): Claude arma esas escenas con lo que haya.
            </p>
          )}
        </Card>
      </div>
    );

  const shown = isFeed && data.feed ? data.feed : data.video;
  const markHere = mark && mark.format === format;

  // ── With a video ──
  return (
    <div className="@container">
      <div className="grid items-start gap-5 @xl:grid-cols-[260px_minmax(0,1fr)] @3xl:grid-cols-[300px_minmax(0,1fr)] @5xl:grid-cols-[360px_minmax(0,1fr)]">
        {/* Left: the video and the tool to flag a moment; stays in view while the right side scrolls. */}
        <div className="[overflow-anchor:none] @xl:sticky @xl:top-4">
          <Card className="overflow-hidden">
            <div className="p-2.5">
              <FormatSwitch id="render" feed={isFeed} onChange={setShowFeed} className="text-[12px]" feedMissing={data.feed ? undefined : `4:5 no disponible: ${feedNote}`} />
            </div>
            {/* Fixed stage, as wide as the widest format, so switching never moves anything. */}
            {/* Flex, not grid: an auto grid track grows to the stage's width and max-w-full stops clipping it. */}
            <div className="flex items-center justify-center border-t border-line bg-[#0a0c11] p-3">
              {/* Its height follows its width, so in a narrow column the stage shrinks with the video. */}
              <div className="grid max-w-full grid-cols-[minmax(0,1fr)] place-items-center" style={{ width: `calc(${PLAYER_H} * ${data.feed ? 0.8 : 0.5625})`, aspectRatio: data.feed ? '4 / 5' : '9 / 16' }}>
                <video
                  ref={player}
                  key={shown.url}
                  src={shown.url}
                  controls
                  controlsList="noremoteplayback"
                  disablePictureInPicture
                  onLoadedMetadata={(e) => {
                    setDuration(e.currentTarget.duration);
                    if (pendingSeek != null) {
                      e.currentTarget.currentTime = pendingSeek;
                      setPendingSeek(null);
                    }
                  }}
                  className="h-full max-w-full rounded-lg bg-black object-contain"
                  style={{ aspectRatio: isFeed ? '4 / 5' : '9 / 16' }}
                />
              </div>
            </div>

          {/* Flag a moment for Claude: pause, mark it, write in the chat what to change there. */}
          {onTarget && (
            <div className="border-t border-line p-3">
              {mark ? (
                <div className="space-y-2.5">
                  <div className="flex items-center gap-2">
                    <Tooltip content={markHere ? 'Ir a ese momento' : `Ver el ${mark.format === 'feed' ? '4:5' : '9:16'} en ese momento`}>
                      <button
                        type="button"
                        className="no-drag inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border border-brand-2/40 bg-brand-2/10 px-2.5 py-1 text-[12px] font-semibold tabular-nums text-brand-2 transition-colors hover:bg-brand-2/20"
                        onClick={goToMark}
                      >
                        <Flag className="size-3.5 fill-current" aria-hidden="true" />
                        {formatMark(mark.at)}
                        <span className="font-normal opacity-80">· {mark.format === 'feed' ? '4:5' : '9:16'}</span>
                      </button>
                    </Tooltip>
                    <div className="ml-auto flex shrink-0 items-center">
                      <Tooltip content="Mover la marca al momento actual del video">
                        <Button size="sm" variant="ghost" className="px-2" icon={<LocateFixed className="size-4" />} onClick={flag} aria-label="Mover la marca aquí" />
                      </Tooltip>
                      <Tooltip content="Quitar la marca">
                        <Button size="sm" variant="ghost" className="px-2" icon={<X className="size-4" />} onClick={() => onTarget(undefined)} aria-label="Quitar la marca" />
                      </Tooltip>
                    </div>
                  </div>
                  {/* Where the mark is in the video; only for the format on screen. */}
                  {markHere && duration > 0 && (
                    <div className="relative mx-1 h-1 rounded-full bg-line" aria-hidden="true">
                      <div className="absolute inset-y-0 left-0 rounded-full bg-brand-2/40" style={{ width: `${Math.min(100, (mark.at / duration) * 100)}%` }} />
                      <span className="absolute top-1/2 size-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-brand-2 ring-2 ring-panel" style={{ left: `${Math.min(100, (mark.at / duration) * 100)}%` }} />
                    </div>
                  )}
                  <p className="flex items-start gap-1.5 text-[11.5px] leading-snug text-mute">
                    <MessageSquare className="mt-px size-3.5 shrink-0 text-brand-2" aria-hidden="true" /> Escribe en el chat de Claude qué cambiar en ese momento.
                  </p>
                </div>
              ) : (
                <div className="space-y-2">
                  <Button className="w-full" icon={<Flag className="size-3.5" />} onClick={flag}>
                    Marcar este momento
                  </Button>
                  <p className="text-[11.5px] leading-snug text-faint">Pausa donde quieras un cambio, márcalo y pídeselo a Claude en el chat.</p>
                </div>
              )}
            </div>
          )}
          </Card>
        </div>

        {/* Right: what decides the approval, in reading order. */}
        <div className="min-w-0 space-y-5">
          <StyleCard episode={episode} rendered />
          <Card className="@container p-5">
            {/* Header: the file, when it was rendered, and the primary action. */}
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0 flex-1">
                <h3 className="text-[15px] font-semibold text-ink">Video final</h3>
                <p className="mt-0.5 truncate font-mono text-[11.5px] text-faint" title={report?.file ?? data.video.file}>
                  {report?.file ?? data.video.file}
                </p>
                {report?.at && <p className="text-[11.5px] text-faint">Renderizado el {shortDate(report.at)}</p>}
              </div>
              <div className="flex shrink-0 items-center gap-1.5">
                <Tooltip content="Abrir la carpeta del episodio">
                  <Button size="sm" variant="ghost" icon={<FolderOpen className="size-4" />} onClick={() => api.openPath(episode.dir)} aria-label="Abrir carpeta" />
                </Tooltip>
                <ApproveButton episode={episode} step="render" disabled={working} variant={pending.length > 0 ? 'secondary' : 'primary'} />
              </div>
            </div>

            {progress && (
              <div className="mt-4 rounded-xl border border-brand-2/25 bg-brand-2/[0.04] p-3.5">
                <p className="mb-3 text-[12px] text-mute">Renderizando: el video de la izquierda se reemplaza al terminar.</p>
                {progress}
              </div>
            )}

            {/* Only when the project has something the video does not (a new voice, changes asked in
                the chat): the button lists exactly what the new render will bring. */}
            {pending.length > 0 && (
              <div className="mt-4 rounded-xl border border-warn/30 bg-warn/5 p-3.5">
                <p className="flex items-center gap-2 text-[12.5px] font-semibold text-warn">
                  <RefreshCw className="size-4 shrink-0" aria-hidden="true" />
                  {pending.length === 1 ? '1 cambio que el video aún no tiene' : `${pending.length} cambios que el video aún no tiene`}
                </p>
                <ul className="mt-2.5 space-y-1.5 pl-6">
                  {pending.map((p, i) => (
                    <li key={i} className="flex items-start gap-2 text-[12px] leading-snug text-mute">
                      {p.voice ? <Mic className="mt-0.5 size-3.5 shrink-0 text-faint" aria-hidden="true" /> : p.upstream ? <Video className="mt-0.5 size-3.5 shrink-0 text-faint" aria-hidden="true" /> : <MessageSquare className="mt-0.5 size-3.5 shrink-0 text-faint" aria-hidden="true" />}
                      <span className="selectable min-w-0 break-words">{p.text}</span>
                    </li>
                  ))}
                </ul>
                <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-warn/20 pt-3">
                  <p className="text-[11.5px] text-faint">Revisa y aprueba el video cuando los tenga.</p>
                  <Button size="sm" variant="primary" icon={<RefreshCw className="size-3.5" />} loading={working} onClick={rerender}>
                    Renderizar con los cambios
                  </Button>
                </div>
              </div>
            )}
          </Card>

          <Card className="p-5">
            <SectionHead
              title="Control automático"
              info="AdFlow mide el video al renderizarlo."
              right={
                <span className={cx('text-[12px] font-medium', checks.every(Boolean) ? 'text-ok' : 'text-warn')}>
                  {checks.filter(Boolean).length} de {checks.length} cumplen
                </span>
              }
            />
            <ul className="divide-y divide-line overflow-hidden rounded-xl border border-line bg-panel-2/30">
              <CheckRow ok={durationOk} icon={<Clock className="size-4" />} label="Duración" value={`${report?.durationS?.toFixed(1) ?? '?'} s`} target="Entre 40 y 50 s" />
              <CheckRow ok={sizeOk} icon={<HardDrive className="size-4" />} label="Tamaño" value={`${report?.sizeMB ?? '?'} MB`} target="Menos de 100 MB" />
              <CheckRow
                ok={!!report?.mastered}
                icon={<Volume2 className="size-4" />}
                label="Audio"
                value={report?.mastered ? '−14 LUFS' : 'Sin masterizar'}
                target={report?.note ?? 'Masterizado a −14 LUFS'}
              />
              <CheckRow
                ok={feedOk}
                icon={<Film className="size-4" />}
                label="Formatos"
                value={data.feed ? '9:16 + 4:5' : 'Solo 9:16'}
                target={data.feed ? '1080 × 1920 y 1080 × 1350' : (feedNote ?? '')}
                action={
                  canMakeFeed ? (
                    <Button size="sm" icon={<Plus className="size-3.5" />} loading={working || cropping} onClick={() => (data.ownProject === false ? void crop() : rerender())}>
                      {data.ownProject === false ? 'Recortar a 4:5' : 'Crear 4:5'}
                    </Button>
                  ) : undefined
                }
              />
              {rhythm && (
                <CheckRow
                  ok={rhythm.warnings.length === 0}
                  icon={<Activity className="size-4" />}
                  label="Ritmo del montaje"
                  value={`${rhythm.quietPct} % quieto`}
                  target={rhythm.holdScene ? `Pausa más larga ${rhythm.holdS.toFixed(1).replace('.', ',')} s en ${rhythm.holdScene} · que no parezca diapositivas` : 'Que no parezca diapositivas'}
                />
              )}
            </ul>
            {rhythm && (rhythm.warnings.length > 0 || rhythm.sheetUrl) && (
              <div className={cx('mt-3 rounded-xl border p-3.5', rhythm.warnings.length ? 'border-warn/30 bg-warn/5' : 'border-line bg-panel-2/30')}>
                {rhythm.warnings.length > 0 && (
                  <ul className="space-y-1">
                    {rhythm.warnings.map((w) => (
                      <li key={w} className="flex items-start gap-1.5 text-[12px] leading-snug text-mute">
                        <CircleAlert className="mt-px size-3.5 shrink-0 text-warn" aria-hidden="true" />
                        <span className="selectable">{w}</span>
                      </li>
                    ))}
                  </ul>
                )}
                <div className={cx('flex flex-wrap items-center justify-between gap-2', rhythm.warnings.length > 0 && 'mt-3 border-t border-warn/20 pt-3')}>
                  {rhythm.sheetUrl ? (
                    <Button size="sm" variant="ghost" icon={<ImageIcon className="size-3.5" />} onClick={() => setShowSheet((v) => !v)} aria-expanded={showSheet}>
                      {showSheet ? 'Ocultar cuadros' : 'Ver cuadros del video'}
                    </Button>
                  ) : (
                    <span />
                  )}
                  {rhythm.ask && (
                    <Button size="sm" variant="primary" icon={<Wand2 className="size-3.5" />} disabled={working} onClick={askRhythm}>
                      Pedir a Claude que lo corrija
                    </Button>
                  )}
                </div>
                {showSheet && rhythm.sheetUrl && (
                  <img src={rhythm.sheetUrl} alt="Un cuadro del video cada 1,5 segundos, de izquierda a derecha y de arriba abajo" className="mt-3 w-full rounded-lg border border-line" />
                )}
              </div>
            )}
            {cropError && (
              <p className="selectable mt-2 text-[11.5px] leading-snug text-bad" role="alert">
                No se pudo crear el 4:5: {cropError.replace(/^No se pudo crear el 4:5: /, '')}
              </p>
            )}
          </Card>

          <Card className="@container p-5">
            <SectionHead title="Material usado" info="Archivos del episodio que entran en el montaje." />
            <MaterialRow assets={assets} />
            {missing.length > 0 && (
              <p className="mt-3 flex items-start gap-1.5 text-[12px] leading-snug text-warn">
                <CircleAlert className="mt-px size-3.5 shrink-0" /> Falta material ({missing.join(', ')}): Claude armó esas escenas con lo que había.
              </p>
            )}
          </Card>
        </div>
      </div>
    </div>
  );
}
