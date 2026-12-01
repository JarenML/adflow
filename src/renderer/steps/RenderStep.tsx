import { useRef, useState, type ReactNode } from 'react';
import { CheckCircle2, Circle, CircleAlert, Clock, Film, Flag, FolderOpen, HardDrive, MessageSquare, Mic, Plus, RefreshCw, Volume2, Wand2 } from 'lucide-react';
import { formatMark, type EpisodeState } from '@shared/types';
import type { ChatTarget } from '../components/BrainPanel';
import { api, useLive } from '../lib/api';
import { Button, Card, cx, SectionTitle, Tag } from '../components/ui';
import { ApproveButton } from '../components/ApproveButton';

// Checklist §6 of the playbook. Duration and size are measured; the rest is for the person to check.
const CHECKLIST = [
  'Acción real desde el primer fotograma y problema claro a los 3 s',
  'Ningún tramo quieto de más de 0,4 s',
  'Logo 2,50 s y escena final 6,36 s',
  'Textos en zonas seguras y subtítulos sincronizados',
  'Sin artefactos de IA en los tramos usados',
  'Último cuadro limpio (miniatura)',
  'Frases verificadas con la transcripción del video final',
];

/** One measured check of the final video: its value, the target and whether it passes. */
function Metric({ ok, icon, label, value, target }: { ok: boolean; icon: ReactNode; label: string; value: string; target: string }) {
  return (
    <div className={cx('rounded-xl border px-4 py-3', ok ? 'border-line bg-panel-2/40' : 'border-warn/30 bg-warn/5')}>
      <div className="flex items-center justify-between text-faint">
        <span className="flex items-center gap-1.5 text-[11px] uppercase tracking-wide">
          {icon}
          {label}
        </span>
        {ok ? <CheckCircle2 className="size-4 text-ok" /> : <CircleAlert className="size-4 text-warn" />}
      </div>
      <p className={cx('mt-1.5 text-lg font-semibold', !ok && 'text-warn')}>{value}</p>
      <p className="truncate text-[11.5px] text-faint" title={target}>
        {target}
      </p>
    </div>
  );
}

/** One output format of the final video, with what to do when it is missing. */
function FormatRow({ label, detail, ok, action }: { label: string; detail: string; ok: boolean; action?: ReactNode }) {
  return (
    <div className="flex items-center gap-3 px-4 py-2.5">
      {ok ? <CheckCircle2 className="size-4 shrink-0 text-ok" /> : <Circle className="size-4 shrink-0 text-faint" />}
      <div className="min-w-0 flex-1">
        <p className="text-[12.5px] font-semibold text-ink">{label}</p>
        <p className="text-[11.5px] leading-snug text-faint">{detail}</p>
      </div>
      {action}
    </div>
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
      return { scenes: s.script?.escenas.length ?? 0, imgs, clips, lines, video, feed, report, ownProject };
    },
    [episode.id],
    episode.id,
  );
  const st = episode.steps.render.status;
  const working = st === 'working';
  const [showFeed, setShowFeed] = useState(false);
  // The video on screen (9:16 or 4:5) and its length, to flag a moment of it for Claude.
  const player = useRef<HTMLVideoElement | null>(null);
  const [duration, setDuration] = useState(0);
  const format = showFeed ? ('feed' as const) : ('reels' as const);
  const mark = target?.mark;
  const flag = () => {
    const v = player.current;
    if (!v || !onTarget) return;
    v.pause();
    const at = Math.round(v.currentTime * 100) / 100;
    onTarget({ mark: { at, format }, label: `Video final · ${formatMark(at)} (${format === 'feed' ? '4:5' : '9:16'})` });
  };
  const seek = (at: number) => {
    if (!player.current) return;
    player.current.currentTime = at;
    player.current.pause();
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
    ['Escenas', data?.scenes ?? 0, data?.scenes ?? 0],
    ['Imágenes', data?.imgs.filter((i) => i.exists).length ?? 0, data?.imgs.length ?? 0],
    ['Clips', data?.clips.filter((c) => c.exists).length ?? 0, data?.clips.length ?? 0],
    ['Frases de voz', data?.lines.filter((l) => l.url).length ?? 0, data?.lines.length ?? 0],
  ] as const;
  const missing = assets.filter(([, have, total]) => have < total).map(([label]) => label.toLowerCase());
  // What the project has that the video does not: a new narrator voice and the changes asked in the chat.
  const pending = [
    ...(episode.steps.render.outdated ? [{ voice: true, text: 'Voz del narrador nueva (cambió una frase del guion)' }] : []),
    ...(episode.steps.render.unrendered ?? []).map((text) => ({ voice: false, text })),
  ];
  const durationOk =report?.durationS != null && report.durationS >= 40 && report.durationS <= 50;
  const sizeOk = report ? report.sizeMB < 100 : false;

  return (
    <div className="space-y-5">
      <Card className="p-5">
        <SectionTitle
          title="Material del episodio"
          hint="Archivos que se usan en el montaje."
          right={
            <Button size="sm" variant="ghost" icon={<FolderOpen className="size-4" />} onClick={() => api.openPath(episode.dir)}>
              Abrir carpeta
            </Button>
          }
        />
        <div className="grid grid-cols-4 gap-3">
          {assets.map(([label, have, total]) => (
            <div key={label} className="rounded-xl border border-line bg-panel-2/40 px-4 py-3">
              <p className="text-[11px] uppercase tracking-wide text-faint">{label}</p>
              <p className={cx('mt-1 text-xl font-semibold', have < total && 'text-warn')}>
                {have}
                <span className="text-sm text-faint"> / {total}</span>
              </p>
            </div>
          ))}
        </div>
        {missing.length > 0 && <p className="mt-3 text-[12px] text-warn">Falta material ({missing.join(', ')}): Claude arma esas escenas con lo que haya.</p>}
      </Card>

      {data?.video ? (
        <Card className="p-5">
          <SectionTitle title="Video final" hint={report?.file ?? data.video.file} right={<ApproveButton episode={episode} step="render" disabled={working} />} />
          <div className="grid grid-cols-[300px_1fr] gap-6">
            <div className="space-y-2">
              {data.feed && (
                <div className="flex gap-1 rounded-lg border border-line bg-panel-2/40 p-1 text-[12px]">
                  {[false, true].map((f) => (
                    <button key={String(f)} className={cx('no-drag flex-1 rounded-md px-2 py-1', showFeed === f ? 'bg-panel-2 font-semibold text-ink' : 'text-mute hover:text-ink')} onClick={() => setShowFeed(f)}>
                      {f ? '4:5 · feed' : '9:16 · Reels'}
                    </button>
                  ))}
                </div>
              )}
              {showFeed && data.feed ? (
                <video ref={player} key={data.feed.url} src={data.feed.url} controls onLoadedMetadata={(e) => setDuration(e.currentTarget.duration)} className="aspect-[4/5] w-full rounded-xl border border-line bg-black" />
              ) : (
                <video ref={player} key={data.video.url} src={data.video.url} controls onLoadedMetadata={(e) => setDuration(e.currentTarget.duration)} className="aspect-[9/16] w-full rounded-xl border border-line bg-black" />
              )}
              {onTarget && (
                <div className="space-y-2 rounded-xl border border-line bg-panel-2/30 p-3">
                  {/* Where the flagged moment is in the video; clicking the flag goes back to it. */}
                  <div className="relative h-1.5 rounded-full bg-line">
                    {mark && mark.format === format && duration > 0 && (
                      <button
                        className="no-drag absolute -top-[18px] -translate-x-1/2 text-brand-2 hover:text-ink"
                        style={{ left: `${Math.min(100, (mark.at / duration) * 100)}%` }}
                        title={`Ir a ${formatMark(mark.at)}`}
                        onClick={() => seek(mark.at)}
                      >
                        <Flag className="size-3.5 fill-current" />
                      </button>
                    )}
                  </div>
                  <Button size="sm" className="w-full" icon={<Flag className="size-3.5" />} onClick={flag}>
                    {mark ? 'Mover la marca aquí' : 'Marcar este momento'}
                  </Button>
                  <p className="text-[11.5px] leading-snug text-faint">
                    {mark
                      ? `Marcado ${formatMark(mark.at)}${mark.format === 'feed' ? ' del 4:5' : ''}: escribe en el chat de Claude qué cambiar ahí.`
                      : 'Pausa donde algo no te gusta, márcalo y dile a Claude en el chat qué cambiar en esa parte.'}
                  </p>
                </div>
              )}
            </div>

            <div className="min-w-0 space-y-5">
              {/* Only when the project has something the video does not (a new voice, changes asked in
                  the chat): the button lists exactly what the new render will bring. */}
              {pending.length > 0 && (
                <div className="rounded-xl border border-warn/30 bg-warn/5 px-4 py-3">
                  <div className="flex flex-wrap items-center gap-3">
                    <RefreshCw className="size-4 shrink-0 text-warn" />
                    <p className="min-w-0 flex-1 text-[12.5px] font-semibold text-warn">
                      {pending.length === 1 ? 'Hay 1 cambio que el video aún no tiene' : `Hay ${pending.length} cambios que el video aún no tiene`}
                    </p>
                    <Button size="sm" variant="primary" icon={<RefreshCw className="size-3.5" />} loading={working} onClick={() => api.act(episode.id, { step: 'render', type: 'rerender' })}>
                      Renderizar con los cambios
                    </Button>
                  </div>
                  <ul className="mt-2 space-y-1 pl-7">
                    {pending.map((p, i) => (
                      <li key={i} className="flex items-start gap-2 text-[12px] leading-snug text-mute">
                        {p.voice ? <Mic className="mt-0.5 size-3.5 shrink-0 text-faint" /> : <MessageSquare className="mt-0.5 size-3.5 shrink-0 text-faint" />}
                        <span className="selectable min-w-0 break-words">{p.text}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              <section>
                <p className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-faint">Controles automáticos</p>
                <div className="grid grid-cols-3 gap-3">
                  <Metric ok={durationOk} icon={<Clock className="size-4" />} label="Duración" value={`${report?.durationS?.toFixed(1) ?? '?'} s`} target="Entre 40 y 50 s" />
                  <Metric ok={sizeOk} icon={<HardDrive className="size-4" />} label="Tamaño" value={`${report?.sizeMB ?? '?'} MB`} target="Menos de 100 MB" />
                  <Metric ok={!!report?.mastered} icon={<Volume2 className="size-4" />} label="Audio" value={report?.mastered ? '−14 LUFS' : 'Sin masterizar'} target={report?.note ?? 'Masterizado a −14 LUFS'} />
                </div>
              </section>

              <section>
                <p className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-faint">Formatos</p>
                <div className="divide-y divide-line rounded-xl border border-line bg-panel-2/30">
                  <FormatRow label="9:16 · Reels" detail="1080 × 1920" ok />
                  <FormatRow
                    label="4:5 · feed"
                    ok={!!data.feed}
                    detail={
                      data.feed
                        ? '1080 × 1350'
                        : episode.feed45 === false
                          ? 'Apagado en Preparación'
                          : data.ownProject === false
                            ? 'Episodio armado fuera de AdFlow: se saca recortando el 9:16 a la zona segura'
                            : report?.feedNote
                              ? report.feedNote
                              : 'Todavía no se ha creado'
                    }
                    action={
                      !data.feed && episode.feed45 !== false && (data.ownProject === false || !report?.feedNote) ? (
                        <Button
                          size="sm"
                          icon={<Plus className="size-3.5" />}
                          loading={working || cropping}
                          onClick={() => (data.ownProject === false ? void crop() : api.act(episode.id, { step: 'render', type: 'rerender' }))}
                        >
                          {data.ownProject === false ? 'Recortar a 4:5' : 'Crear 4:5'}
                        </Button>
                      ) : undefined
                    }
                  />
                </div>
                {cropError && (
                  <p className="mt-2 text-[11.5px] leading-snug text-bad" role="alert">
                    No se pudo crear el 4:5: {cropError.replace(/^No se pudo crear el 4:5: /, '')}
                  </p>
                )}
              </section>

              <div className="flex items-start gap-3 rounded-xl border border-line bg-panel-2/30 px-4 py-3">
                <MessageSquare className="mt-0.5 size-4 shrink-0 text-brand-2" />
                <p className="text-[12.5px] leading-relaxed text-mute">
                  <span className="font-semibold text-ink">¿Necesitas cambios?</span> Pídelos a Claude en el chat lateral (puedes marcar el momento en el video). Claude corrige el proyecto y te avisa; cuando quieras verlos, pulsa «Renderizar con los cambios».
                </p>
              </div>
            </div>
          </div>
        </Card>
      ) : (
        <Card className="relative overflow-hidden p-6">
          <div className="absolute -right-16 -top-16 size-64 rounded-full brand-gradient opacity-10 blur-3xl" />
          <div className="relative flex items-start gap-4">
            <div className="grid size-11 place-items-center rounded-xl brand-gradient text-white">
              <Film className="size-5" />
            </div>
            <div className="flex-1">
              <div className="flex items-center gap-2">
                <h3 className="text-[15px] font-semibold">Montaje con Remotion</h3>
                {working && <Tag tone="brand">En curso</Tag>}
              </div>
              <p className="mt-1 max-w-2xl text-[13px] leading-relaxed text-mute">
                AdFlow prepara el proyecto con la plantilla del playbook y el material del episodio. Claude monta las escenas (2D, logo, cierre,
                voces, subtítulos y efectos) y AdFlow renderiza a 1080×1920, masteriza el audio a −14 LUFS y guarda el MP4 en la carpeta del
                episodio. La primera vez se instala Remotion y tarda unos minutos más.
              </p>
              {episode.steps.render.error && <p className="mt-2 text-[12.5px] text-bad">{episode.steps.render.error}</p>}
              <Button className="mt-4" variant="primary" icon={<Wand2 className="size-4" />} loading={working} onClick={() => api.act(episode.id, { step: 'render', type: 'build' })}>
                {episode.steps.render.error ? 'Intentar de nuevo' : 'Armar y renderizar'}
              </Button>
            </div>
          </div>
        </Card>
      )}

      <Card className="p-5">
        <SectionTitle title="Checklist antes de entregar" hint="Verifica cada punto en el video final antes de aprobar." />
        <ul className="grid grid-cols-2 gap-2">
          {CHECKLIST.map((c) => (
            <li key={c} className="flex items-start gap-2 rounded-lg border border-line bg-panel-2/30 px-3 py-2 text-[12.5px] text-mute">
              {st === 'approved' ? <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-ok" /> : <Circle className="mt-0.5 size-4 shrink-0 text-faint" />}
              {c}
            </li>
          ))}
        </ul>
      </Card>
    </div>
  );
}
