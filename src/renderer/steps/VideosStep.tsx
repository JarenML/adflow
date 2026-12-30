import { useEffect, useState } from 'react';
import { ExternalLink, Eye, ImageIcon, Info, Loader2, MessageSquare, RotateCcw, Timer, Upload, Volume2, VolumeX, Wand2 } from 'lucide-react';
import type { ClipItem, EpisodeState, ProviderInfo, VideoClipConfig } from '@shared/types';
import { api, useLive } from '../lib/api';
import type { ChatTarget } from '../components/BrainPanel';
import { Button, Card, cx, Field, SectionTitle, Select, Tag, Tooltip } from '../components/ui';
import { Carousel } from '../components/Carousel';
import { billingTag, planTag, providerLabel } from './PrepStep';
import { SceneModal } from '../components/SceneModal';
import { ApproveButton } from '../components/ApproveButton';
import { isTalkingStyle } from '@shared/cast';
import { isClipScene, type Scene } from '@shared/schemas';
import { CLIP_S, clipCredits, clipDuration, DEFAULT_VIDEO_MODEL, videoModel, videoModelFor, videoModelsFor } from '@shared/videoModels';

const DEFAULT_CFG: VideoClipConfig = {
  provider: 'manual',
  model: DEFAULT_VIDEO_MODEL,
  durationS: CLIP_S,
  resolution: '1080p',
};

export function VideosStep({ episode, onTarget }: { episode: EpisodeState; onTarget: (t: ChatTarget) => void }) {
  const [clips] = useLive(() => api.clips(episode.id), [episode.id], episode.id);
  const [scriptData] = useLive(() => api.script(episode.id), [episode.id, episode.updatedAt], episode.id);
  const [images] = useLive(() => api.images(episode.id), [episode.id], episode.id);
  const sceneOf = (sceneId: string): Scene | undefined => scriptData?.script?.escenas.find((x) => x.id === sceneId);
  const [viewing, setViewing] = useState<string>();
  const [providers, setProviders] = useState<ProviderInfo[]>([]);
  const saved = {
    ...DEFAULT_CFG,
    provider: episode.providers.video,
    ...episode.videoConfig,
    durationS: CLIP_S,
  };
  const cfg = {
    ...saved,
    model: videoModelFor(saved.provider, saved.model).id,
  };
  const st = episode.steps.videos.status;
  const list = clips ?? [];
  const prov = providers.find((p) => p.id === cfg.provider);
  const canGenerate = !!prov?.implemented && prov.billing !== 'manual';

  useEffect(() => {
    api.providers().then((p) => setProviders(p.filter((x) => x.capability === 'video')));
  }, []);
  const model = videoModel(cfg.model);
  const perClip = clipCredits(model.id);
  // The clip scenes the script decided: they are known before their prompts exist.
  const clipScenes = (scriptData?.script?.escenas ?? []).filter((s) => isClipScene(s) && !!s.imagen);
  const clipSceneIds = clipScenes.map((s) => s.id);
  const clipCount = list.length || clipSceneIds.length;
  const isCredits = cfg.provider === 'elevenlabs-mcp' || cfg.provider === 'elevenlabs-video';
  const costRows: [string, number][] = [
    ['Por segundo', model.creditsPerSecond],
    [`Por clip de ${clipDuration(model.id, CLIP_S)} s`, perClip],
    [`Total · ${clipCount} clip${clipCount === 1 ? '' : 's'}`, perClip * clipCount],
  ];

  const setCfg = (patch: Partial<VideoClipConfig>) => {
    const next = { ...cfg, ...patch };
    void api.patchEpisode(episode.id, {
      videoConfig: next,
      providers: { ...episode.providers, video: next.provider },
    });
  };

  const config = (
    <Card className="p-5">
      <SectionTitle
        title="1 · Modelo de los clips"
        hint="No se generará nada hasta que pulses Generar."
        right={
          prov && (
            <div className="flex gap-1">
              {planTag(prov)}
              {billingTag(prov)}
            </div>
          )
        }
      />
      <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,170px),1fr))] gap-4">
        <Field label="Generar con">
          <Select
            value={cfg.provider}
            onChange={(v) => setCfg({ provider: v })}
            options={providers.map((p) => ({
              value: p.id,
              label: providerLabel(p),
            }))}
          />
        </Field>
        <Field label="Modelo">
          <Select
            value={cfg.model}
            onChange={(v) => setCfg({ model: v })}
            options={videoModelsFor(cfg.provider).map((m) => ({
              value: m.id,
              label: m.label,
            }))}
          />
        </Field>
        <Field label="Resolución">
          <Select
            value={cfg.resolution}
            onChange={(v) => setCfg({ resolution: v as VideoClipConfig['resolution'] })}
            options={[
              { value: '1080p', label: '1080p · 9:16' },
              { value: '720p', label: '720p · 9:16' },
            ]}
          />
        </Field>
      </div>
      {/* One line of facts: the fixed clip length, and the cost with its breakdown in the tooltip. */}
      <div className="mt-3 flex flex-wrap items-center gap-x-2 gap-y-1 text-[12.5px] text-mute">
        <Tooltip content="Fija: el guion reparte sus tiempos para que el gancho y cada diálogo quepan en un clip de 4 s.">
          <span className="inline-flex items-center gap-1.5">
            <Timer className="size-3.5" /> Clips de {CLIP_S} s
          </span>
        </Tooltip>
        {isCredits ? (
          <>
            <span className="text-faint">·</span>
            <Tooltip
              content={
                <div className="space-y-1 tabular-nums">
                  {costRows.map(([label, n]) => (
                    <div key={label} className="flex justify-between gap-6">
                      <span>{label}</span>
                      <span className="text-ink">≈ {n.toLocaleString('es-PE')} créditos</span>
                    </div>
                  ))}
                </div>
              }
            >
              <span tabIndex={0} className="inline-flex cursor-help items-center gap-1.5 outline-none">
                ≈ <span className="font-medium text-ink tabular-nums">{(perClip * clipCount).toLocaleString('es-PE')}</span> créditos en total
                <Info className="size-3.5 text-faint" />
              </span>
            </Tooltip>
          </>
        ) : (
          prov?.costNote && (
            <>
              <span className="text-faint">·</span>
              <Tooltip content={prov.costNote}>
                <span tabIndex={0} className="inline-flex cursor-help items-center gap-1.5 outline-none">
                  Costo <Info className="size-3.5 text-faint" />
                </span>
              </Tooltip>
            </>
          )
        )}
      </div>
    </Card>
  );

  const busy = st === 'working';

  // The scene open in the detail modal: a clip of the script.
  const viewClip = viewing ? list.find((c) => c.sceneId === viewing) : undefined;
  const viewScene = viewing ? sceneOf(viewing) : undefined;
  const modal = viewing && viewClip && (
    <SceneModal
      sceneId={viewing}
      scene={viewScene}
      imageUrl={viewClip.imageUrl}
      videoUrl={viewClip.url}
      prompt={viewClip.prompt}
      promptLabel="Prompt del clip"
      tags={
        <Tag tone={viewClip.audio ? 'cyan' : 'default'}>
          {viewClip.audio ? <Volume2 className="size-3" /> : <VolumeX className="size-3" />}
          {viewClip.audio ? 'Con diálogo' : 'Sin audio'}
        </Tag>
      }
      onClose={() => setViewing(undefined)}
    />
  );

  // The script has no clip scenes: nothing to generate, the step can be approved as is.
  if (!list.length && !busy && scriptData?.script && !clipSceneIds.length) {
    return (
      <div className="space-y-5">
        {config}
        <Card className="p-5">
          <SectionTitle title="2 · Clips" hint="Este guion no lleva clips de video: todas las escenas se mostrarán como imagen con movimiento." right={<ApproveButton episode={episode} step="videos" />} />
        </Card>
      </div>
    );
  }

  // Before the first run the clips are the script's clip scenes, shown with their first frame. Their
  // prompts are written (for the chosen model) when the person presses Generar.
  const items: ClipItem[] = list.length
    ? list
    : clipScenes.map((s) => ({
        sceneId: s.id,
        image: s.imagen ?? '',
        imageUrl: images?.find((i) => i.sceneId === s.id)?.url,
        prompt: '',
        audio: !isTalkingStyle(episode.visualStyle) && !!(s as { dialogo?: { texto?: string } | null }).dialogo?.texto?.trim(),
        durationS: CLIP_S,
        file: '',
        exists: false,
        status: busy ? 'working' : 'pending',
      }));
  const drafts = !list.length;
  const ready = list.filter((c) => c.exists).length;
  const missing = items.filter((c) => !c.exists);
  const n = items.length;
  const err = episode.steps.videos.error;

  const generate = () =>
    api.act(episode.id, {
      step: 'videos',
      type: 'generate',
      sceneIds: drafts ? [] : missing.map((c) => c.sceneId),
    });
  // One action at a time: generate while clips are missing; approving opens once every clip exists.
  const allReady = n > 0 && ready === n;
  const mainAction = canGenerate
    ? missing.length > 0 && (
        <Button size="sm" variant="primary" icon={<Wand2 className="size-3.5" />} loading={busy} disabled={st === 'approved'} onClick={generate}>
          {busy ? 'Generando…' : ready === 0 ? `Generar ${n} clip${n === 1 ? '' : 's'}` : `Generar restantes (${missing.length})`}
        </Button>
      )
    : // A manual provider: the prompts are still needed, to generate the clips elsewhere and upload them.
      drafts && (
        <Button size="sm" variant="primary" icon={<Wand2 className="size-3.5" />} loading={busy} onClick={() => api.act(episode.id, { step: 'videos', type: 'prepare' })}>
          Preparar prompts
        </Button>
      );
  const status = busy
    ? drafts
      ? `Preparando los clips para ${model.label}…`
      : `Generando con ${model.label}…`
    : allReady
      ? 'Todos los clips están listos.'
      : `${ready} de ${n} clip${n === 1 ? '' : 's'} ${canGenerate ? 'generado' : 'subido'}${n === 1 ? '' : 's'} · Aprobar se activa cuando estén todos.`;

  return (
    <div className="space-y-5">
      {config}
      <Card className="p-5">
        <SectionTitle
          title={`2 · Clips del guion (${n})`}
          hint={canGenerate ? 'Escenas que el guion eligió como clip.' : 'Escenas que el guion eligió como clip. Genéralas con tu herramienta usando el prompt de cada una y súbelas aquí.'}
        />
        {/* One row that scrolls sideways, like the images. */}
        <Carousel count={n} fade="from-panel">
          {items.map((c) => (
            <ClipCard
              key={c.sceneId}
              c={c}
              draft={drafts}
              onView={() => setViewing(c.sceneId)}
              canGenerate={canGenerate}
              locked={busy}
              onGenerate={() => {
                // An approved step can still redo one clip (e.g. a line that came out cut): it asks first,
                // since it spends credits and Videos goes back to review.
                if (st === 'approved' && !confirm(`¿Regenerar el clip de ${c.sceneId}? Gasta créditos y Videos vuelve a revisión hasta que lo apruebes otra vez.`)) return;
                void api.act(episode.id, { step: 'videos', type: 'generate', sceneIds: [c.sceneId] });
              }}
              onImport={() =>
                api.act(episode.id, {
                  step: 'videos',
                  type: 'import',
                  sceneId: c.sceneId,
                })
              }
              onAsk={() => onTarget({ sceneId: c.sceneId, label: `clip ${c.sceneId}` })}
            />
          ))}
        </Carousel>
        {err && <p className="selectable mt-3 text-[12px] text-bad">{err}</p>}
        <div className="mt-5 flex items-center justify-between gap-4 border-t border-line pt-4">
          <p className={cx('text-[12.5px]', allReady ? 'text-ok' : 'text-mute')}>{status}</p>
          <div className="flex shrink-0 gap-2">
            {mainAction}
            <ApproveButton episode={episode} step="videos" disabled={busy || !allReady} />
          </div>
        </div>
      </Card>
      {modal}
    </div>
  );
}

/** One clip of the script, as a card of the carousel: the clip (or its first frame), its tags and actions. */
function ClipCard({
  c,
  draft,
  canGenerate,
  locked,
  onGenerate,
  onImport,
  onAsk,
  onView,
}: {
  c: ClipItem;
  /** Not prepared yet (no prompt): only the scene's first frame, no actions. */
  draft?: boolean;
  onView: () => void;
  canGenerate: boolean;
  locked: boolean;
  onGenerate: () => void;
  onImport: () => void;
  onAsk: () => void;
}) {
  const working = c.status === 'working';
  return (
    <div data-scene={c.sceneId} className="group w-[180px] shrink-0 snap-start overflow-hidden rounded-xl border border-line bg-panel-2/40">
      <div className="relative aspect-[9/16] w-full bg-[#0a0c11]">
        {c.url && !working ? (
          <video src={c.url} poster={c.imageUrl} className="absolute inset-0 size-full object-cover" controls />
        ) : c.imageUrl ? (
          <img src={c.imageUrl} className={cx('absolute inset-0 size-full object-cover', !working && 'opacity-60')} alt="" />
        ) : (
          <ImageIcon className="absolute inset-0 m-auto size-5 text-faint" />
        )}
        {working ? (
          <div className="shimmer absolute inset-0 grid place-items-center">
            <span className="flex items-center gap-1.5 rounded-full bg-black/60 px-2.5 py-1 text-[11px] text-mute">
              <Loader2 className="size-3 animate-spin" /> Generando…
            </span>
          </div>
        ) : (
          !c.url && (!canGenerate && !draft ? (
            <span className="absolute inset-x-0 bottom-3 flex justify-center">
              <Button size="sm" variant="primary" icon={<Upload className="size-3.5" />} onClick={onImport}>
                Subir clip
              </Button>
            </span>
          ) : <span title={c.error} className={cx("absolute inset-x-0 bottom-3 mx-auto w-fit rounded-full bg-black/60 px-2.5 py-1 text-[11px] transition-opacity", c.status === "error" ? "text-bad" : "text-mute")}>{c.status === 'error' ? 'Error al generar' : 'Sin generar'}</span>)
        )}
        <div className="pointer-events-none absolute inset-x-0 top-0 flex items-center gap-1 bg-gradient-to-b from-black/70 to-transparent p-2">
          <span className="rounded-md bg-black/60 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-white">{c.sceneId}</span>
          <span title={c.audio ? 'Con diálogo' : 'Sin audio'} className="rounded-md bg-black/60 p-1 text-white/80">
            {c.audio ? <Volume2 className="size-3" /> : <VolumeX className="size-3" />}
          </span>
          <span className="whitespace-nowrap rounded-md bg-black/60 px-1.5 py-0.5 text-[11px] text-white/80">{c.durationS} s</span>
          <span className="ml-auto">
            {c.status === 'done' && (c.speechProblem ? <span className="pointer-events-auto" title={c.speechProblem}><Tag tone="warn">Posible corte</Tag></span> : <Tag tone="ok">Listo</Tag>)}
            {c.status === 'error' && <Tag tone="bad">Error</Tag>}
          </span>
          {!draft && <EyeButton onClick={onView} inline />}
        </div>
        {c.speechProblem && !working && (
          <p className="pointer-events-none absolute inset-x-2 bottom-12 rounded-lg bg-black/75 px-2.5 py-1.5 text-[11px] leading-snug text-warn">{c.speechProblem}</p>
        )}
        {!draft && (
          // Actions over the frame on hover, in a column on the right: clear of the tags and the video controls.
          <div className="absolute right-2 top-1/2 flex -translate-y-1/2 flex-col gap-1.5 opacity-0 transition-opacity group-hover:opacity-100">
            {canGenerate && (c.exists || c.status === 'error') && <ClipAction icon={<RotateCcw />} label="Volver a generar este clip" disabled={working || locked} onClick={onGenerate} />}
            <ClipAction icon={<Upload />} label={c.exists ? 'Reemplazar con un clip tuyo' : 'Subir un clip propio'} disabled={working} onClick={onImport} />
            <ClipAction icon={<MessageSquare />} label="Corregir el prompt con Claude" onClick={onAsk} />
            {c.flowUrl && <ClipAction icon={<ExternalLink />} label="Abrir en ElevenLabs" onClick={() => api.openPath(c.flowUrl!)} />}
          </div>
        )}
      </div>
    </div>
  );
}

/** Opens the scene's detail (image, script and prompt). */
function EyeButton({ onClick, inline }: { onClick: () => void; inline?: boolean }) {
  return (
    <button
      className={cx('no-drag pointer-events-auto rounded-md bg-black/60 p-1 text-white/85 backdrop-blur-sm hover:bg-black/80 hover:text-white', !inline && 'absolute right-2 top-2 z-10')}
      onClick={onClick}
      title="Ver la escena y su prompt"
      aria-label="Ver la escena"
    >
      <Eye className="size-3.5" />
    </button>
  );
}

/** A round icon button over a clip's frame. */
function ClipAction({ icon, label, disabled, onClick }: { icon: React.ReactElement<{ className?: string }>; label: string; disabled?: boolean; onClick: () => void }) {
  return (
    <button type="button" title={label} aria-label={label} disabled={disabled} onClick={onClick} className="no-drag grid size-7 place-items-center rounded-full bg-black/60 text-white/85 hover:bg-black/80 hover:text-white disabled:pointer-events-none disabled:opacity-40 [&>svg]:size-3.5">
      {icon}
    </button>
  );
}
