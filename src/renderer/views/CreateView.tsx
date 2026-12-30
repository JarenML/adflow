// Crear: start a video right at step 1 of 7. Pick a pending episode of the source, check what Claude
// will read about it, choose how it is produced, and go on to the script.
import { useCallback, useEffect, useMemo, useState } from 'react';
import { ArrowRight, ChevronDown, ChevronUp, CircleAlert, Clapperboard, FileText, Film, Library, Plus, RefreshCw, Settings as SettingsIcon } from 'lucide-react';
import type { EpisodeState, LibraryItem, ProviderInfo, Settings, StepId } from '@shared/types';
import { STEP_IDS } from '@shared/types';
import { api } from '../lib/api';
import { Timeline } from '../components/Timeline';
import { Button, Card, cx, Empty, SectionTitle, Select, Tag, Updated } from '../components/ui';
import { defaultChoice, PrepOptions, type PrepChoice } from '../components/PrepOptions';
import { CreatePlaybook } from '../components/OwnPlaybook';
import { NewEpisodeModal } from '../components/NewEpisodeModal';
import { StartSummary } from '../components/StartSummary';

const clean = (err: unknown) => String((err as Error)?.message ?? err).replace(/^Error invoking remote method '[^']+': (Error: )?/, '');

/** The stepper before an episode exists: step 1 waiting for you, the rest locked. */
const PREVIEW = {
  steps: Object.fromEntries(STEP_IDS.map((id, i) => [id, { status: i === 0 ? 'review' : 'locked' }])),
} as unknown as EpisodeState;

export function CreateView({
  onOpen,
  onLibrary,
  onSettings,
  initialPick = '',
}: {
  onOpen: (id: string, step?: StepId) => void;
  onLibrary: () => void;
  onSettings: () => void;
  /** An episode of the source to start with already chosen. */
  initialPick?: string;
}) {
  const [items, setItems] = useState<LibraryItem[]>();
  const [loadError, setLoadError] = useState('');
  const [loading, setLoading] = useState(false);
  const [at, setAt] = useState<number>();
  const [settings, setSettings] = useState<Settings>();
  const [providers, setProviders] = useState<ProviderInfo[]>([]);
  const [choice, setChoice] = useState<PrepChoice>();
  const [picked, setPicked] = useState(initialPick);
  const [brief, setBrief] = useState<{ id: string; text?: string; error?: string }>();
  const [showBrief, setShowBrief] = useState(false);
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState('');
  /** «Nuevo episodio» (a business's case) or «Nuevo video» (Presentador, Reto, Informativo…). */
  const [creatingNew, setCreatingNew] = useState<'episode' | 'video' | null>(null);
  /** The summary to accept before the script. */
  const [confirming, setConfirming] = useState(false);

  const reload = useCallback(async () => {
    setLoading(true);
    try {
      const list = await api.library();
      setItems(list);
      setAt(Date.now());
      setLoadError('');
      return list;
    } catch (err) {
      setLoadError(clean(err));
      setItems((prev) => prev ?? []);
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => {
    void reload();
    api.providers().then(setProviders);
    api.getSettings().then((s) => {
      setSettings(s);
      setChoice(defaultChoice(s));
    });
  }, [reload]);

  // Only what nobody has started: pending in the source, not in AdFlow yet, not taken by someone else.
  const team = settings?.episodeSource === 'produccion-redes';
  const own = settings?.episodeSource === 'local';
  const none = settings && !own && !settings.team?.userName && !settings.team?.url;
  const me = team ? settings?.team?.userName : undefined;
  const pending = useMemo(
    () =>
      (items ?? [])
        .filter((i) => i.status === 'pendiente' && !i.episodeId && !(i.assignee && me && i.assignee !== me))
        .sort((a, b) => a.businessType.localeCompare(b.businessType) || (a.caseNumber ?? 0) - (b.caseNumber ?? 0)),
    [items, me],
  );
  const item = pending.find((i) => i.id === picked);

  // The brief is fetched when the episode is chosen, so the person sees what Claude will read.
  useEffect(() => {
    setShowBrief(false);
    if (!picked) return setBrief(undefined);
    setBrief({ id: picked });
    api
      .sourceBrief(picked)
      .then((text) => setBrief((b) => (b?.id === picked ? { id: picked, text } : b)))
      .catch((err) => setBrief((b) => (b?.id === picked ? { id: picked, error: clean(err) } : b)));
  }, [picked]);

  const next = async () => {
    if (!item || !choice) return;
    setStarting(true);
    setError('');
    try {
      const e = await api.createEpisode(item.id);
      await api.patchEpisode(e.id, {
        providers: choice.providers,
        brain: { ...e.brain, account: choice.account, model: choice.model },
      });
      // An episode whose script someone already approved opens at its review; otherwise Claude starts it.
      if (e.steps.prep.status !== 'approved') {
        await api.act(e.id, { step: 'prep', type: 'approve' });
        await api.act(e.id, { step: 'script', type: 'generate' });
      }
      onOpen(e.id, 'script');
    } catch (err) {
      setError(clean(err));
      void reload();
    } finally {
      setStarting(false);
      setConfirming(false);
    }
  };

  return (
    <>
      <div className="@container">
        <div className="px-4 pb-28 pt-5 @min-[64rem]:px-8 @min-[64rem]:pt-8">
          <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
            <div>
              <h1 className="text-2xl font-semibold tracking-tight">Crear</h1>
              <p className="mt-1 text-[13px] text-mute">Elige un episodio y configura su producción. Después, Claude escribirá el guion.</p>
            </div>
            <div className="flex items-center gap-2">
              <Updated at={at} />
              <Button variant="ghost" icon={<RefreshCw className={cx('size-4', loading && 'animate-spin')} />} onClick={() => void reload()}>
                Actualizar
              </Button>
            </div>
          </div>

          <Card className="mb-6 overflow-hidden">
            <Timeline episode={PREVIEW} selected="prep" onSelect={() => {}} />
          </Card>

          <div className={cx('grid items-start gap-6', choice && '@min-[84rem]:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]')}>
            <Card className="min-w-0 p-5">
              <SectionTitle title="Episodio o video" hint="Los episodios y videos pendientes de producción." right={<Tag tone="brand">Paso 1 de 7 · Preparación</Tag>} />

              {none ? (
                <CreatePlaybook connect={onSettings} onDone={() => { void api.getSettings().then(setSettings); window.dispatchEvent(new Event('focus')); void reload(); }} />
              ) : loadError ? (
                <div className="flex items-start gap-3 rounded-xl border border-bad/30 bg-bad/5 px-4 py-3">
                  <CircleAlert className="mt-0.5 size-4 shrink-0 text-bad" />
                  <div className="flex-1 text-[12.5px]">
                    <p className="font-medium text-bad">No se pudo leer la lista de episodios</p>
                    <p className="mt-0.5 text-mute">{loadError}</p>
                  </div>
                  <Button size="sm" icon={<SettingsIcon className="size-4" />} onClick={onSettings}>
                    Revisar Ajustes
                  </Button>
                </div>
              ) : items && !pending.length ? (
                <Empty
                  icon={<Library className="size-5" />}
                  title="No hay episodios pendientes"
                  hint={own ? 'Crea el primero: un episodio cuenta el caso de un negocio, y un video explica un tema o hace un ranking.' : 'Todos los episodios están asignados. Crea uno nuevo: se registra como pendiente en Producción de redes.'}
                  action={
                    <div className="flex flex-wrap justify-center gap-2">
                      <Button variant="primary" icon={<Plus className="size-4" />} onClick={() => setCreatingNew('episode')}>
                          Nuevo episodio
                        </Button>
                      <Button variant="primary" icon={<Film className="size-4" />} onClick={() => setCreatingNew('video')}>
                          Nuevo video
                        </Button>
                      <Button icon={<Library className="size-4" />} onClick={onLibrary}>
                        Ver la biblioteca
                      </Button>
                    </div>
                  }
                />
              ) : (
                <>
                  <Select
                    value={picked}
                    onChange={setPicked}
                    options={[
                      { value: '', label: items ? `Elige un episodio o video pendiente (${pending.length})` : 'Cargando episodios…', disabled: true },
                      ...pending.map((i) => ({
                        value: i.id,
                        label: i.format
                          ? `Video · ${i.businessType} ${String(i.number ?? '').padStart(2, '0')} · «${i.title}»`
                          : `${i.businessType} · ${i.caseNumber ? `#${i.caseNumber} ` : ''}«${i.title}»${i.solution ? ` — ${i.solution}` : ''}`,
                      })),
                    ]}
                  />
                  {item && (
                    <div className="mt-4 rounded-xl border border-line bg-panel-2/40 p-4">
                      <div className="flex flex-wrap items-center gap-2">
                        <Clapperboard className="size-4 text-brand-2" />
                        <p className="text-[14px] font-semibold">«{item.title}»</p>
                        {item.caseNumber && <Tag>Caso #{item.caseNumber}</Tag>}
                        <Tag tone="cyan">{item.format ? `Video · ${item.businessType}` : item.businessType}</Tag>
                        {item.solution && <Tag tone="brand">{item.solution}</Tag>}
                      </div>
                      {item.summary && <p className="selectable mt-2 text-[13px] leading-relaxed text-mute">{item.summary}</p>}
                      <button
                        type="button"
                        onClick={() => setShowBrief((v) => !v)}
                        className="no-drag mt-3 flex items-center gap-1.5 text-[12.5px] font-medium text-brand-2 hover:underline"
                      >
                        <FileText className="size-3.5" />
                        Información del episodio para Claude
                        {showBrief ? <ChevronUp className="size-3.5" /> : <ChevronDown className="size-3.5" />}
                      </button>
                      {showBrief && (
                        <div className="selectable mt-2 max-h-72 overflow-y-auto whitespace-pre-wrap break-words rounded-lg border border-line bg-panel px-3.5 py-3 text-[12px] leading-relaxed text-mute">
                          {brief?.error ? <span className="text-bad">{brief.error}</span> : (brief?.text ?? 'Cargando…') || 'Este episodio no tiene brief. Claude usará el título y completará el resto.'}
                        </div>
                      )}
                    </div>
                  )}
                  {/* Right under the list: a new episode or video is registered in the panel and comes back here, chosen. */}
                  {(
                    <div className="mt-4 grid grid-cols-1 gap-2 @min-[40rem]:grid-cols-2">
                      {([
                        ['episode', <Plus key="i" className="size-4" />, 'Nuevo episodio', 'El caso de un tipo de negocio'],
                        ['video', <Film key="i" className="size-4" />, 'Nuevo video', own ? 'Informativo o ranking' : 'Presentador, reto, informativo…'],
                      ] as const).map(([k, icon, name, hint]) => (
                        <button
                          key={k}
                          type="button"
                          disabled={!items}
                          onClick={() => setCreatingNew(k)}
                          className="no-drag flex flex-col items-center justify-center gap-0.5 rounded-xl border border-dashed border-brand/40 bg-brand/[0.04] px-4 py-3 text-[13px] font-medium text-brand-2 transition-colors hover:border-brand/70 hover:bg-brand/[0.08] disabled:cursor-not-allowed disabled:opacity-50"
                        >
                          <span className="flex items-center gap-2">{icon}{name}</span>
                          <span className="text-[11.5px] font-normal text-faint">{hint}</span>
                        </button>
                      ))}
                      <p className="text-center text-[11.5px] text-faint @min-[40rem]:col-span-2">{own ? 'Se guardan en esta computadora.' : 'Se crean aquí y se sincronizan con Producción de redes.'}</p>
                    </div>
                  )}
                </>
              )}
            </Card>

            {choice && (
              <div className="min-w-0 space-y-6">
                <PrepOptions value={choice} onChange={(p) => setChoice((c) => (c ? { ...c, ...p } : c))} providers={providers} settings={settings} />
              </div>
            )}
          </div>
        </div>
      </div>

      {creatingNew && items && (
        <NewEpisodeModal
          kind={creatingNew}
          own={own}
          episodes={items}
          onClose={() => setCreatingNew(null)}
          onCreated={(id) => {
            setCreatingNew(null);
            // The new episode appears among the pending ones, already chosen.
            void reload().then(() => setPicked(id));
          }}
        />
      )}

      {confirming && item && choice && (
        <StartSummary video={{ ...item, style: item.visualStyle ?? 'normal' }} choice={choice} providers={providers} settings={settings} busy={starting} onAccept={() => void next()} onClose={() => setConfirming(false)} />
      )}

      {/* A bar fixed at the bottom with what is chosen and the way on, like SparkClip's Create. */}
      <div className="@container fixed bottom-0 left-[216px] right-0 z-20 border-t border-line bg-[#0b0d12]/95 backdrop-blur">
        <div className="flex items-center justify-between gap-4 px-4 py-3.5 @min-[64rem]:px-8">
          <p className="min-w-0 truncate text-[12.5px] text-mute">
            {error ? <span className="text-bad">{error}</span> : item ? <>Listo para empezar: <span className="font-medium text-ink">«{item.title}»</span> · {item.businessType}</> : 'Elige un episodio para continuar.'}
          </p>
          <Button variant="primary" size="lg" disabled={!item || !choice} loading={starting} onClick={() => setConfirming(true)}>
            Siguiente: Guion <ArrowRight className="size-4" />
          </Button>
        </div>
      </div>
    </>
  );
}
